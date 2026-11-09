const C = require('./core');
const { balances } = require('./earningBalances');
async function byEarner(actor, tenantId, filters = {}, db = C.prisma) {
  C.scope(actor, tenantId);
  const currency = C.currency(filters.currency || 'MYR');
  const { from, to } = require('./reports').period({
    from: filters.dateFrom,
    to: filters.dateTo,
  });
  const [agents, staff, report] = await Promise.all([
    db.agentCommission.findMany({
      where: { tenantId, currency, createdAt: { lte: to } },
    }),
    db.staffIncentive.findMany({
      where: { tenantId, currency, createdAt: { lte: to } },
    }),
    require('./reports').report(
      actor,
      tenantId,
      { currency, from: filters.dateFrom, to: filters.dateTo },
      db,
    ),
  ]);
  const groups = new Map();
  for (const [type, rows] of [
    ['AgentCommission', agents],
    ['StaffIncentive', staff],
  ]) {
    const amounts = await balances(tenantId, rows, type, db);
    for (const row of rows) {
      if (from && row.createdAt < from) continue;
      const id = type === 'AgentCommission' ? row.agentId : row.staffUserId;
      const key = `${type}:${id}`;
      if (!groups.has(key))
        groups.set(key, {
          id,
          role: type === 'AgentCommission' ? 'Agent' : 'Staff',
          applications: new Set(),
          students: new Set(),
          commission: 0n,
          paidEarnings: 0n,
          pendingEarnings: 0n,
        });
      const g = groups.get(key),
        a = amounts.get(row.id);
      if (row.applicationId) g.applications.add(row.applicationId);
      g.students.add(row.studentId);
      g.commission += a.paid + a.pending;
      g.paidEarnings += a.paid;
      g.pendingEarnings += a.pending;
    }
  }
  const output = [];
  for (const g of groups.values()) {
    const person =
      g.role === 'Agent'
        ? await db.agent.findFirst({
            where: { tenantId, id: g.id },
            select: { displayName: true },
          })
        : await db.user.findFirst({
            where: { tenantId, id: g.id },
            select: { firstName: true, lastName: true },
          });
    const attributed = report.profitByApplication.filter((row) =>
      g.applications.has(row.applicationId),
    );
    output.push({
      id: g.id,
      role: g.role,
      name:
        person?.displayName ||
        [person?.firstName, person?.lastName].filter(Boolean).join(' ') ||
        'Archived earner',
      currency,
      students: g.students.size,
      applications: g.applications.size,
      revenueGenerated: C.decimal(
        attributed.reduce((n, r) => n + C.cents(r.revenue), 0n),
      ),
      companyNet: C.decimal(
        attributed.reduce((n, r) => n + C.cents(r.netProfit), 0n),
      ),
      commission: C.decimal(g.commission),
      paidEarnings: C.decimal(g.paidEarnings),
      pendingEarnings: C.decimal(g.pendingEarnings),
      basis:
        'Canonical application profit for attributed earnings. Shared applications can appear for both agent and staff; do not sum people as company totals.',
    });
  }
  return output;
}
module.exports = { byEarner };
