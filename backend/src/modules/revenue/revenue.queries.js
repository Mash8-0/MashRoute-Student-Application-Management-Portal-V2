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
  const where = { tenantId, currency: filters.currency || 'MYR', status: { notIn: ['CANCELLED','REFUNDED'] } };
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
async function getOutstanding(tenantId, viewer) {
  if (viewer.studentIds && !viewer.studentIds.length) return 0;
  const studentWhere = viewer.studentIds ? { in: viewer.studentIds } : undefined;
  const [emgsFees, sections, payments] = await Promise.all([
    prisma.emgsFeeItem.findMany({ where: { tenantId, status: { in: ['PAYMENT_PENDING', 'PARTIALLY_PAID'] }, ...(studentWhere && { studentId: studentWhere }) }, select: { amount: true } }),
    prisma.paymentFeeSection.findMany({ where: { tenantId, status: { in: ['PAYMENT_PENDING', 'PARTIALLY_PAID'] }, ...(studentWhere && { studentId: studentWhere }) }, include: { lines: { select: { finalAmount: true } } } }),
    prisma.payment.findMany({ where: { tenantId, status: { in: ['PENDING', 'PARTIAL'] }, ...(studentWhere && { studentId: studentWhere }) }, select: { amount: true } }),
  ]);
  let cents = 0n;
  for (const fee of emgsFees) cents += toCents(fee.amount);
  for (const section of sections) for (const line of section.lines) cents += toCents(line.finalAmount);
  for (const payment of payments) cents += toCents(payment.amount);
  return Number(fromCents(cents));
}

// ─── KPI summary ──────────────────────────────────────────────────────────────
async function getSummary(tenantId, user, filters = {}) {
  const viewer = await resolveViewer(tenantId, user);
  const range = filters.dateFrom || filters.dateTo ? filters : { ...filters, ...defaultMonthRange() };
  const where = scopedWhere(tenantId, viewer, range);
  const isAdmin = ['TENANT_ADMIN', 'SUPER_ADMIN'].includes(viewer.role);
  const [agg, outstanding] = await Promise.all([
    prisma.revenueEntry.aggregate({ where, _sum: { amountReceived: true, grossRevenue: true, agentCommission: true, staffIncentive: true, otherExpense: true, refundAmount: true, netRevenue: true } }),
    getOutstanding(tenantId, viewer),
  ]);
  const num = (v) => Number(v || 0);
  const summary = { totalCollected: num(agg._sum.amountReceived), grossRevenue: num(agg._sum.grossRevenue), outstandingRevenue: outstanding };
  if (isAdmin) {
    Object.assign(summary, {
      agentCommission: num(agg._sum.agentCommission), staffIncentive: num(agg._sum.staffIncentive),
      otherExpenses: num(agg._sum.otherExpense), refunds: num(agg._sum.refundAmount), netRevenue: num(agg._sum.netRevenue),
    });
  }
  if (viewer.agentId) {
    const mine = await prisma.revenueEntry.aggregate({ where: { ...where, agentId: viewer.agentId }, _sum: { agentCommission: true } });
    summary.myCommission = num(mine._sum.agentCommission);
  }
  if (viewer.role === 'STAFF') {
    const mine = await prisma.revenueEntry.aggregate({ where: { ...where, staffId: viewer.userId }, _sum: { staffIncentive: true } });
    summary.myIncentive = num(mine._sum.staffIncentive);
  }
  return summary;
}

// ─── Trend (daily/weekly/monthly gross vs net) ───────────────────────────────
async function getTrend(tenantId, user, filters = {}) {
  const viewer = await resolveViewer(tenantId, user);
  if (!['TENANT_ADMIN', 'SUPER_ADMIN'].includes(viewer.role)) throw { statusCode: 403, message: 'Not authorized to view revenue trend' };
  const range = filters.dateFrom || filters.dateTo ? filters : { ...filters, ...defaultMonthRange() };
  const where = scopedWhere(tenantId, viewer, range);
  const rows = await prisma.revenueEntry.findMany({ where, select: { revenueDate: true, grossRevenue: true, netRevenue: true }, orderBy: { revenueDate: 'asc' } });
  const bucket = String(filters.granularity || 'DAILY').toUpperCase();
  const keyFor = (date) => {
    const d = new Date(date);
    if (bucket === 'MONTHLY') return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    if (bucket === 'WEEKLY') { const onejan = new Date(Date.UTC(d.getUTCFullYear(), 0, 1)); const week = Math.ceil(((d - onejan) / 86400000 + onejan.getUTCDay() + 1) / 7); return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`; }
    return d.toISOString().slice(0, 10);
  };
  const buckets = {};
  for (const row of rows) { const key = keyFor(row.revenueDate); buckets[key] ||= { period: key, grossRevenue: 0, netRevenue: 0 }; buckets[key].grossRevenue += Number(row.grossRevenue); buckets[key].netRevenue += Number(row.netRevenue); }
  return Object.values(buckets).sort((a, b) => a.period.localeCompare(b.period));
}

// ─── Revenue by university ────────────────────────────────────────────────────
async function getByUniversity(tenantId, user, filters = {}) {
  const viewer = await resolveViewer(tenantId, user);
  if (!['TENANT_ADMIN', 'SUPER_ADMIN'].includes(viewer.role)) throw { statusCode: 403, message: 'Not authorized to view revenue by university' };
  const range = filters.dateFrom || filters.dateTo ? filters : { ...filters, ...defaultMonthRange() };
  const where = scopedWhere(tenantId, viewer, range);
  const rows = await prisma.revenueEntry.groupBy({ by: ['universityId'], where: { ...where, universityId: { not: null } }, _sum: { amountReceived: true, grossRevenue: true, agentCommission: true, staffIncentive: true, netRevenue: true } });
  if (!rows.length) return [];
  const distinctStudents = await prisma.revenueEntry.findMany({ where: { ...where, universityId: { not: null } }, select: { universityId: true, studentId: true }, distinct: ['universityId', 'studentId'] });
  const studentCounts = {};
  for (const row of distinctStudents) studentCounts[row.universityId] = (studentCounts[row.universityId] || 0) + 1;
  const universities = await prisma.university.findMany({ where: { id: { in: rows.map((r) => r.universityId) } }, select: { id: true, name: true } });
  const universityMap = Object.fromEntries(universities.map((u) => [u.id, u.name]));
  return rows.map((row) => ({
    universityId: row.universityId, universityName: universityMap[row.universityId] || 'Unknown', students: studentCounts[row.universityId] || 0,
    totalCollected: Number(row._sum.amountReceived || 0), grossRevenue: Number(row._sum.grossRevenue || 0),
    commission: Number(row._sum.agentCommission || 0) + Number(row._sum.staffIncentive || 0), netRevenue: Number(row._sum.netRevenue || 0),
  })).sort((a, b) => b.grossRevenue - a.grossRevenue);
}

// ─── Staff & agent performance ────────────────────────────────────────────────
async function getByEarner(tenantId, user, filters = {}) {
  const viewer = await resolveViewer(tenantId, user);
  if (!['TENANT_ADMIN', 'SUPER_ADMIN'].includes(viewer.role)) throw { statusCode: 403, message: 'Not authorized to view staff/agent performance' };
  const range = filters.dateFrom || filters.dateTo ? filters : { ...filters, ...defaultMonthRange() };
  const where = scopedWhere(tenantId, viewer, range);

  const [agentRows, staffRows] = await Promise.all([
    prisma.revenueEntry.groupBy({ by: ['agentId'], where: { ...where, agentId: { not: null } }, _sum: { grossRevenue: true, agentCommission: true } }),
    prisma.revenueEntry.groupBy({ by: ['staffId'], where: { ...where, staffId: { not: null } }, _sum: { grossRevenue: true, staffIncentive: true } }),
  ]);
  const agentIds = agentRows.map((r) => r.agentId);
  const staffIds = staffRows.map((r) => r.staffId);

  const [agents, staffUsers, agentCommByAgent, incentiveByStaff, agentStudents, staffStudents] = await Promise.all([
    agentIds.length ? prisma.agent.findMany({ where: { id: { in: agentIds } }, select: { id: true, displayName: true } }) : [],
    staffIds.length ? prisma.user.findMany({ where: { id: { in: staffIds } }, select: { id: true, firstName: true, lastName: true } }) : [],
    agentIds.length ? prisma.agentCommission.findMany({ where: { tenantId, agentId: { in: agentIds } }, select: { agentId: true, agentCommission: true, bonusAmount: true, status: true } }) : [],
    staffIds.length ? prisma.staffIncentive.findMany({ where: { tenantId, staffUserId: { in: staffIds } }, select: { staffUserId: true, incentiveAmount: true, status: true } }) : [],
    agentIds.length ? prisma.revenueEntry.findMany({ where: { ...where, agentId: { in: agentIds } }, select: { agentId: true, studentId: true }, distinct: ['agentId', 'studentId'] }) : [],
    staffIds.length ? prisma.revenueEntry.findMany({ where: { ...where, staffId: { in: staffIds } }, select: { staffId: true, studentId: true }, distinct: ['staffId', 'studentId'] }) : [],
  ]);

  const paidPending = (rows, idField, amountField) => {
    const out = {};
    for (const row of rows) {
      const id = row[idField];
      out[id] ||= { paid: 0, pending: 0 };
      const amount = Number(row[amountField]) + Number(row.bonusAmount || 0);
      if (row.status === 'PAID') out[id].paid += amount; else if (!['REJECTED', 'CANCELLED', 'NOT_ELIGIBLE'].includes(row.status)) out[id].pending += amount;
    }
    return out;
  };
  const agentPaidPending = paidPending(agentCommByAgent, 'agentId', 'agentCommission');
  const staffPaidPending = paidPending(incentiveByStaff, 'staffUserId', 'incentiveAmount');
  const studentCount = (rows, idField) => { const out = {}; for (const row of rows) out[row[idField]] = (out[row[idField]] || 0) + 1; return out; };
  const agentStudentCounts = studentCount(agentStudents, 'agentId');
  const staffStudentCounts = studentCount(staffStudents, 'staffId');
  const agentMap = Object.fromEntries(agents.map((a) => [a.id, a.displayName]));
  const staffMap = Object.fromEntries(staffUsers.map((s) => [s.id, `${s.firstName} ${s.lastName}`]));

  const agentResults = agentRows.map((row) => ({
    id: row.agentId, name: agentMap[row.agentId] || 'Unknown', role: 'Agent', students: agentStudentCounts[row.agentId] || 0,
    revenueGenerated: Number(row._sum.grossRevenue || 0), commission: Number(row._sum.agentCommission || 0),
    paidEarnings: agentPaidPending[row.agentId]?.paid || 0, pendingEarnings: agentPaidPending[row.agentId]?.pending || 0,
  }));
  const staffResults = staffRows.map((row) => ({
    id: row.staffId, name: staffMap[row.staffId] || 'Unknown', role: 'Staff', students: staffStudentCounts[row.staffId] || 0,
    revenueGenerated: Number(row._sum.grossRevenue || 0), commission: Number(row._sum.staffIncentive || 0),
    paidEarnings: staffPaidPending[row.staffId]?.paid || 0, pendingEarnings: staffPaidPending[row.staffId]?.pending || 0,
  }));
  return [...agentResults, ...staffResults].map((row) => ({ ...row, companyNet: row.revenueGenerated - row.commission })).sort((a, b) => b.revenueGenerated - a.revenueGenerated);
}

// ─── Individual earner profile ────────────────────────────────────────────────
async function getEarnerProfile(tenantId, user, earnerType, earnerId, filters = {}) {
  const viewer = await resolveViewer(tenantId, user);
  const isAdmin = ['TENANT_ADMIN', 'SUPER_ADMIN'].includes(viewer.role);
  if (!isAdmin) {
    if (earnerType === 'agent' && viewer.agentId !== earnerId) throw { statusCode: 403, message: 'Not authorized to view this profile' };
    if (earnerType === 'staff' && viewer.userId !== earnerId) throw { statusCode: 403, message: 'Not authorized to view this profile' };
  }
  const where = earnerType === 'agent' ? { tenantId, agentId: earnerId } : { tenantId, staffId: earnerId };
  const entity = earnerType === 'agent'
    ? await prisma.agent.findFirst({ where: { id: earnerId, tenantId }, select: { id: true, displayName: true, agentCategory: true, _count: { select: { students: true } } } })
    : await prisma.user.findFirst({ where: { id: earnerId, tenantId }, select: { id: true, firstName: true, lastName: true, agentCategory: true } });
  if (!entity) throw { statusCode: 404, message: 'Not found' };

  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const [allTime, thisMonth, applications, entries] = await Promise.all([
    prisma.revenueEntry.aggregate({ where, _sum: { grossRevenue: true, agentCommission: true, staffIncentive: true } }),
    prisma.revenueEntry.aggregate({ where: { ...where, revenueDate: { gte: monthStart } }, _sum: { agentCommission: true, staffIncentive: true } }),
    prisma.application.count({ where: earnerType === 'agent' ? { tenantId, student: { sourceAgentId: earnerId } } : { tenantId, student: { assignedStaffId: earnerId } } }),
    prisma.revenueEntry.findMany({ where, orderBy: { revenueDate: 'desc' }, take: 50 }),
  ]);
  const earningRows = earnerType === 'agent'
    ? await prisma.agentCommission.findMany({ where: { tenantId, agentId: earnerId }, select: { agentCommission: true, bonusAmount: true, status: true } })
    : (await prisma.staffIncentive.findMany({ where: { tenantId, staffUserId: earnerId }, select: { incentiveAmount: true, status: true } })).map((r) => ({ agentCommission: r.incentiveAmount, bonusAmount: 0, status: r.status }));
  let paid = 0, pending = 0, lifetime = 0;
  for (const row of earningRows) { const amount = Number(row.agentCommission) + Number(row.bonusAmount || 0); lifetime += amount; if (row.status === 'PAID') paid += amount; else if (!['REJECTED', 'CANCELLED', 'NOT_ELIGIBLE'].includes(row.status)) pending += amount; }

  const enrichedEntries = await enrichEntries(entries);
  const paidStudents = new Set(entries.map((e) => e.studentId)).size;
  return {
    id: entity.id, name: earnerType === 'agent' ? entity.displayName : `${entity.firstName} ${entity.lastName}`,
    role: earnerType === 'agent' ? 'Agent' : 'Staff', category: entity.agentCategory,
    assignedStudents: earnerType === 'agent' ? entity._count.students : (await prisma.student.count({ where: { tenantId, assignedStaffId: earnerId } })),
    applications, paidStudents,
    revenueGenerated: Number(allTime._sum.grossRevenue || 0),
    totalEarnings: lifetime, paidEarnings: paid, pendingEarnings: pending,
    thisMonthEarnings: Number(thisMonth._sum.agentCommission || thisMonth._sum.staffIncentive || 0),
    lifetimeEarnings: lifetime,
    transactions: enrichedEntries.map((e) => sanitizeEntry(e, isAdmin ? viewer : { role: earnerType === 'agent' ? 'REGISTERED_AGENT' : 'STAFF', userId: viewer.userId, agentId: viewer.agentId })),
  };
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
