const prisma = require('../../config/database');
const { toCents, fromCents } = require('./revenue.money');

function defaultMonthRange() {
  const now = new Date();
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  return { dateFrom: from.toISOString(), dateTo: now.toISOString() };
}

// ─── Role scoping ─────────────────────────────────────────────────────────────
async function resolveViewer(tenantId, user) {
  if (['TENANT_ADMIN', 'SUPER_ADMIN'].includes(user.role)) return { role: user.role, userId: user.id, agentId: null, studentIds: null };
  if (user.role === 'STAFF') {
    const students = await prisma.student.findMany({ where: { tenantId, assignedStaffId: user.id }, select: { id: true } });
    return { role: 'STAFF', userId: user.id, agentId: null, studentIds: students.map((s) => s.id) };
  }
  if (user.role === 'REGISTERED_AGENT') {
    const agent = await prisma.agent.findFirst({ where: { tenantId, linkedUserId: user.id, type: 'REGISTERED_AGENT', status: 'ACTIVE' } });
    if (!agent) throw { statusCode: 403, message: 'Agent portal access is unavailable' };
    const students = await prisma.student.findMany({ where: { tenantId, sourceAgentId: agent.id }, select: { id: true } });
    return { role: 'REGISTERED_AGENT', userId: user.id, agentId: agent.id, studentIds: students.map((s) => s.id) };
  }
  throw { statusCode: 403, message: 'Insufficient permissions' };
}

function scopedWhere(tenantId, viewer, filters = {}) {
  const where = { tenantId, currency: filters.currency || 'MYR', status: { notIn: ['CANCELLED','PENDING'] } };
  if (viewer.studentIds) where.studentId = { in: viewer.studentIds.length ? viewer.studentIds : ['__none__'] };
  if (filters.dateFrom || filters.dateTo) where.revenueDate = { ...(filters.dateFrom && { gte: new Date(filters.dateFrom) }), ...(filters.dateTo && { lte: new Date(filters.dateTo) }) };
  if (filters.universityId) where.universityId = filters.universityId;
  if (filters.agentId) where.agentId = filters.agentId;
  if (filters.staffId) where.staffId = filters.staffId;
  if (filters.paymentCategory) where.paymentCategory = filters.paymentCategory;
  if (filters.status) where.status = filters.status;
  return where;
}

function maskStudentName(fullName) {
  return String(fullName || '').split(/\s+/).map((part) => (part.length < 2 ? '*' : `${part[0]}${'*'.repeat(Math.min(part.length - 1, 6))}`)).join(' ');
}

function sanitizeEntry(entry, viewer) {
  if (['TENANT_ADMIN', 'SUPER_ADMIN'].includes(viewer.role)) return entry;
  const isOwnAgent = Boolean(viewer.agentId && entry.agentId === viewer.agentId);
  const isOwnStaff = viewer.role === 'STAFF' && entry.staffId === viewer.userId;
  const { universityPayable, directCost, netRevenue, ...rest } = entry;
  return {
    ...rest,
    agentCommission: isOwnAgent ? entry.agentCommission : undefined,
    staffIncentive: isOwnStaff ? entry.staffIncentive : undefined,
    student: viewer.role === 'REGISTERED_AGENT' && entry.student ? { id: entry.student.id, fullName: maskStudentName(entry.student.fullName) } : entry.student,
  };
}

async function enrichEntries(rows) {
  const studentIds = [...new Set(rows.map((r) => r.studentId))];
  const universityIds = [...new Set(rows.map((r) => r.universityId).filter(Boolean))];
  const agentIds = [...new Set(rows.map((r) => r.agentId).filter(Boolean))];
  const staffIds = [...new Set(rows.map((r) => r.staffId).filter(Boolean))];
  const [students, universities, agents, staff] = await Promise.all([
    studentIds.length ? prisma.student.findMany({ where: { id: { in: studentIds } }, select: { id: true, fullName: true, passportNumber: true } }) : [],
    universityIds.length ? prisma.university.findMany({ where: { id: { in: universityIds } }, select: { id: true, name: true } }) : [],
    agentIds.length ? prisma.agent.findMany({ where: { id: { in: agentIds } }, select: { id: true, displayName: true } }) : [],
    staffIds.length ? prisma.user.findMany({ where: { id: { in: staffIds } }, select: { id: true, firstName: true, lastName: true } }) : [],
  ]);
  const studentMap = Object.fromEntries(students.map((s) => [s.id, s]));
  const universityMap = Object.fromEntries(universities.map((u) => [u.id, u.name]));
  const agentMap = Object.fromEntries(agents.map((a) => [a.id, a.displayName]));
  const staffMap = Object.fromEntries(staff.map((s) => [s.id, `${s.firstName} ${s.lastName}`]));
  return rows.map((row) => ({
    ...row,
    student: studentMap[row.studentId] || null,
    university: row.universityId ? { id: row.universityId, name: universityMap[row.universityId] || null } : null,
    agent: row.agentId ? { id: row.agentId, name: agentMap[row.agentId] || null } : null,
    staff: row.staffId ? { id: row.staffId, name: staffMap[row.staffId] || null } : null,
  }));
}

// ─── Outstanding (expected but not yet collected) across all 3 systems ──────
async function getOutstanding(tenantId, viewer, currency = 'MYR') {
  const report=await require('../finance/finance.service').paymentOverview({id:viewer.userId,role:viewer.role,tenantId},tenantId);
  return report.currencies.find(row=>row.currency===currency)?.outstanding || '0.00';
}

// ─── KPI summary ──────────────────────────────────────────────────────────────
async function getSummary(tenantId,user,filters={}) {
 const result=await require('../finance/ledger/reports').report(user,tenantId,{currency:filters.currency||'MYR',from:filters.dateFrom,to:filters.dateTo,universityId:filters.universityId});
 const row=result.currencies[0];return {...row,grossRevenue:row.companyRevenue,netRevenue:row.netOperatingProfit,outstandingRevenue:await getOutstanding(tenantId,{userId:user.id,role:user.role},filters.currency||'MYR'),basis:result.basis};
}

// ─── Trend (daily/weekly/monthly gross vs net) ───────────────────────────────
async function getTrend(tenantId,user,filters={}) {
 if (!['TENANT_ADMIN', 'SUPER_ADMIN'].includes(user.role)) throw { statusCode: 403, message: 'Not authorized to view revenue trend' };
 const C=require('../finance/ledger/core'),R=require('../finance/ledger/reports');C.scope(user,tenantId);const {from,to}=R.period({from:filters.dateFrom,to:filters.dateTo});const rows=await prisma.financeJournalLine.findMany({where:{tenantId,journal:{currency:C.currency(filters.currency||'MYR'),effectiveAt:{...(from?{gte:from}:{}),lte:to}}},include:{journal:true}}),groups={};
 for(const row of rows){let key=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur'}).format(row.journal.effectiveAt);if(filters.granularity==='MONTHLY')key=key.slice(0,7);const g=groups[key]||={period:key,grossRevenue:0n,netRevenue:0n};const delta=toCents(row.credit)-toCents(row.debit);if(row.account.startsWith('REVENUE_')){g.grossRevenue+=delta;g.netRevenue+=delta;}if(['DIRECT_COST','OPERATING_EXPENSE'].includes(row.account))g.netRevenue+=delta;}
 return Object.values(groups).map(g=>({...g,grossRevenue:fromCents(g.grossRevenue),netRevenue:fromCents(g.netRevenue)})).sort((a,b)=>a.period.localeCompare(b.period));
}
async function getByUniversity(tenantId,user,filters={}) {
 if (!['TENANT_ADMIN', 'SUPER_ADMIN'].includes(user.role)) throw { statusCode: 403, message: 'Not authorized to view revenue by university' };
 const data=await require('../finance/ledger/reports').report(user,tenantId,{currency:filters.currency||'MYR',from:filters.dateFrom,to:filters.dateTo}),groups={};for(const row of data.profitByApplication){if(!row.universityId)continue;const g=groups[row.universityId]||={universityId:row.universityId,students:0,grossRevenue:0n,netRevenue:0n};g.students++;g.grossRevenue+=toCents(row.revenue);g.netRevenue+=toCents(row.netProfit);}
 const universities=await prisma.university.findMany({where:{id:{in:Object.keys(groups)}},select:{id:true,name:true}});return Object.values(groups).map(g=>({...g,universityName:universities.find(u=>u.id===g.universityId)?.name||'University',grossRevenue:fromCents(g.grossRevenue),netRevenue:fromCents(g.netRevenue)}));
}

// ─── Staff & agent performance ────────────────────────────────────────────────
async function getByEarner(tenantId, user, filters = {}) {
  const viewer = await resolveViewer(tenantId, user);
  if (!['TENANT_ADMIN', 'SUPER_ADMIN'].includes(viewer.role)) throw { statusCode: 403, message: 'Not authorized to view staff/agent performance' };
  return require('../finance/ledger/earnerReports').byEarner(user, tenantId, filters);
}

async function getEarnerProfile(tenantId, user, earnerType, earnerId, filters = {}) {
  require('../finance/ledger/core').scope(user, tenantId);
  if (!['agent', 'staff'].includes(earnerType)) throw { statusCode: 400, message: 'Choose agent or staff' };
  const rows = await getByEarner(tenantId, user, filters);
  const row = rows.find(r => r.id === earnerId && r.role === (earnerType === 'agent' ? 'Agent' : 'Staff'));
  if (!row) throw { statusCode: 404, message: 'No earnings in this period and currency' };
  return { ...row, totalEarnings: row.commission, transactions: [] };
}

// ─── Transaction table (list) ────────────────────────────────────────────────
async function listEntries(tenantId, user, filters = {}) {
  const viewer = await resolveViewer(tenantId, user);
  if (viewer.studentIds && !viewer.studentIds.length) return { rows: [], total: 0, page: 1, limit: 15, totalPages: 0 };
  const page = Math.max(parseInt(filters.page) || 1, 1);
  const limit = Math.min(parseInt(filters.limit) || 15, 50);
  const where = scopedWhere(tenantId, viewer, filters);
  if (filters.search) {
    const term = String(filters.search).trim();
    const students = await prisma.student.findMany({ where: { tenantId, OR: [{ fullName: { contains: term, mode: 'insensitive' } }, { passportNumber: { contains: term, mode: 'insensitive' } }] }, select: { id: true } });
    const matchedIds = students.map((s) => s.id);
    const restricted = viewer.studentIds ? matchedIds.filter((id) => viewer.studentIds.includes(id)) : matchedIds;
    where.studentId = { in: restricted.length ? restricted : ['__none__'] };
  }
  const [rows, total] = await Promise.all([
    prisma.revenueEntry.findMany({ where, orderBy: { revenueDate: 'desc' }, skip: (page - 1) * limit, take: limit }),
    prisma.revenueEntry.count({ where }),
  ]);
  const enriched = await enrichEntries(rows);
  return { rows: enriched.map((e) => sanitizeEntry(e, viewer)), total, page, limit, totalPages: Math.ceil(total / limit) };
}

async function getEntryDetail(tenantId, user, id) {
  const viewer = await resolveViewer(tenantId, user);
  const entry = await prisma.revenueEntry.findFirst({ where: { id, tenantId } });
  if (!entry) throw { statusCode: 404, message: 'Revenue entry not found' };
  if (viewer.studentIds && !viewer.studentIds.includes(entry.studentId)) throw { statusCode: 403, message: 'Not authorized to view this record' };
  const [enriched] = await enrichEntries([entry]);
  const auditHistory = await prisma.financialAuditLog.findMany({ where: { tenantId, entityType: 'REVENUE_ENTRY', entityId: id }, orderBy: { createdAt: 'desc' } });
  return { ...sanitizeEntry(enriched, viewer), auditHistory: ['TENANT_ADMIN', 'SUPER_ADMIN'].includes(viewer.role) ? auditHistory : undefined };
}

async function listUnrecordedTransactions(tenantId) {
  const [emgsVerified, sectionVerified, paid] = await Promise.all([
    prisma.emgsPaymentTransaction.findMany({ where: { tenantId, status: 'VERIFIED' }, select: { id: true, amount: true, currency: true, paymentDate: true, studentId: true } }),
    prisma.paymentSectionTransaction.findMany({ where: { tenantId, status: 'VERIFIED' }, select: { id: true, amount: true, currency: true, paymentDate: true, studentId: true } }),
    prisma.payment.findMany({ where: { tenantId, status: 'PAID' }, select: { id: true, amount: true, currency: true, paidAt: true, studentId: true } }),
  ]);
  const recorded = new Set((await prisma.revenueEntry.findMany({ where: { tenantId }, select: { sourceType: true, sourceId: true } })).map((r) => `${r.sourceType}:${r.sourceId}`));
  const rows = [
    ...emgsVerified.filter((r) => !recorded.has(`EMGS_TRANSACTION:${r.id}`)).map((r) => ({ sourceType: 'EMGS_TRANSACTION', sourceId: r.id, amount: r.amount, currency: r.currency, date: r.paymentDate, studentId: r.studentId })),
    ...sectionVerified.filter((r) => !recorded.has(`SECTION_TRANSACTION:${r.id}`)).map((r) => ({ sourceType: 'SECTION_TRANSACTION', sourceId: r.id, amount: r.amount, currency: r.currency, date: r.paymentDate, studentId: r.studentId })),
    ...paid.filter((r) => !recorded.has(`PAYMENT:${r.id}`)).map((r) => ({ sourceType: 'PAYMENT', sourceId: r.id, amount: r.amount, currency: r.currency, date: r.paidAt, studentId: r.studentId })),
  ];
  const students = await prisma.student.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.studentId))] } }, select: { id: true, fullName: true } });
  const studentMap = Object.fromEntries(students.map((s) => [s.id, s.fullName]));
  return rows.map((r) => ({ ...r, studentName: studentMap[r.studentId] || null })).sort((a, b) => new Date(b.date) - new Date(a.date));
}

module.exports = { resolveViewer, defaultMonthRange, getSummary, getTrend, getByUniversity, getByEarner, getEarnerProfile, listEntries, getEntryDetail, listUnrecordedTransactions };
