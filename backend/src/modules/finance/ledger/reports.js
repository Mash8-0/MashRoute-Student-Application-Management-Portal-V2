const C = require('./core');
const { prisma, cents, decimal, date, fail } = C;
const controls = require('./controls');
function period(filters = {}) {
  const from = filters.from ? date(filters.from) : null;
  const to = filters.to ? date(filters.to) : new Date();
  if (filters.to && /^\d{4}-\d{2}-\d{2}$/.test(filters.to))
    to.setTime(to.getTime() + 86400000 - 1);
  if (from && from > to) fail('Start date must precede end date', 400);
  return { from, to };
}
const sum = (rows, account) =>
  rows
    .filter((r) => r.account === account)
    .reduce((n, r) => n + cents(r.debit) - cents(r.credit), 0n);
async function report(actor, tenantId, filters = {}, db = prisma) {
  await controls.authorize(actor, tenantId, 'READ', db);
  const { from, to } = period(filters);
  if (filters.currency) C.currency(filters.currency);
  const applications = filters.intake
    ? await db.application.findMany({
        where: { tenantId, intake: filters.intake },
        select: { id: true },
      })
    : null;
  const dimension = {
    ...(filters.applicationId ? { applicationId: filters.applicationId } : {}),
    ...(filters.universityId ? { universityId: filters.universityId } : {}),
    ...(applications
      ? { applicationId: { in: applications.map((r) => r.id).filter(id => !filters.applicationId || id === filters.applicationId) } }
      : {}),
  };
  const rows = await db.financeJournalLine.findMany({
    where: {
      tenantId,
      ...dimension,
      journal: {
        effectiveAt: { lte: to },
        ...(filters.currency ? { currency: filters.currency } : {}),
      },
    },
    include: { journal: true },
    orderBy: { journal: { effectiveAt: 'asc' } },
  });
  const components = await db.companyCommissionComponent.findMany({
    where: {
      tenantId,
      ...dimension,
      createdAt: { lte: to },
      ...(filters.currency ? { currency: filters.currency } : {}),
      cancelledAt: null,
    },
  });
  const currencies = [
    ...new Set([
      ...rows.map((r) => r.journal.currency),
      ...components.map((r) => r.currency),
      ...(filters.currency ? [filters.currency] : ['MYR', 'BDT']),
    ]),
  ];
  const universityReceipts = new Set(rows.filter(row => row.journal.kind === 'UNIVERSITY_RECEIPT').map(row => row.journalId));
  const buckets = currencies.map((currency) => {
    const all = rows.filter((r) => r.journal.currency === currency),
      current = all.filter((r) => !from || r.journal.effectiveAt >= from);
    const earned = -sum(current, 'REVENUE_COMMISSION'),
      revenue = earned - sum(current, 'REVENUE_FEE'),
      direct = sum(current, 'DIRECT_COST'),
      operating = sum(current, 'OPERATING_EXPENSE');
    const forecast = components
      .filter((r) => r.currency === currency)
      .reduce((n, r) => {
        const recognized = all
            .filter(
              (l) =>
                l.componentId === r.id && l.account === 'REVENUE_COMMISSION',
            )
            .reduce((n, l) => n + cents(l.credit), 0n),
          remaining = cents(r.expectedAmount) - recognized;
        return n + (remaining > 0n ? remaining : 0n);
      }, 0n);
    const cashRows = current.filter((r) => r.account.startsWith('CASH:'));
    const cashNet = cashRows.reduce(
      (n, r) => n + cents(r.debit) - cents(r.credit),
      0n,
    );
    const cashBalance = all
      .filter((r) => r.account.startsWith('CASH:'))
      .reduce((n, r) => n + cents(r.debit) - cents(r.credit), 0n);
    const values = {
      forecastCommission: forecast,
      earnedCommission: earned,
      companyRevenue: revenue,
      directCosts: direct,
      grossProfit: revenue - direct,
      operatingExpenses: operating,
      netOperatingProfit: revenue - direct - operating,
      cashMovement: cashNet,
      cashBalance,
      commissionReceivable: sum(all, 'COMMISSION_RECEIVABLE'),
      earnedUnbilled: sum(all, 'COMMISSION_UNBILLED'),
      conditionalEarned: sum(all, 'COMMISSION_CONDITIONAL'),
      universityRemittancePayable: -sum(all, 'UNIVERSITY_PAYABLE'),
      agentPayable: -sum(all, 'AGENT_PAYABLE'),
      staffPayable: -sum(all, 'STAFF_PAYABLE'),
      expensePayable: -sum(all, 'EXPENSE_PAYABLE'),
      studentCredits: -sum(all, 'STUDENT_CREDIT'),
      studentDeposits: -sum(all, 'STUDENT_DEPOSIT'),
      deferredCommission: -sum(all, 'DEFERRED_COMMISSION'),
      unallocatedReceipts: -sum(all, 'UNALLOCATED_RECEIPTS'),
      commissionOffsets: current
        .filter(
          (r) =>
            (r.journal.kind === 'RETENTION' &&
              r.account === 'UNIVERSITY_PAYABLE') ||
            (r.journal.kind === 'LINK_RETAINED_INCOME' &&
              r.account === 'REVENUE_FEE'),
        )
        .reduce((n, r) => n + cents(r.debit), 0n),
      universityCommissionCash: cashRows
        .filter((r) => r.journal.kind === 'UNIVERSITY_RECEIPT' || universityReceipts.has(r.journal.reversalOfId))
        .reduce((n, r) => n + cents(r.debit) - cents(r.credit), 0n),
    };
    return {
      currency,
      ...Object.fromEntries(
        Object.entries(values).map(([k, v]) => [k, decimal(v)]),
      ),
    };
  });
  const groups = {};
  for (const row of rows.filter(
    (r) => !from || r.journal.effectiveAt >= from,
  )) {
    const key = [
      row.journal.currency,
      row.applicationId || 'general',
      row.universityId || 'general',
    ].join(':');
    const g = (groups[key] ||= {
      currency: row.journal.currency,
      applicationId: row.applicationId,
      universityId: row.universityId,
      revenue: 0n,
      directCosts: 0n,
      operatingExpenses: 0n,
    });
    if (['REVENUE_COMMISSION', 'REVENUE_FEE'].includes(row.account))
      g.revenue += cents(row.credit) - cents(row.debit);
    if (row.account === 'DIRECT_COST')
      g.directCosts += cents(row.debit) - cents(row.credit);
    if (row.account === 'OPERATING_EXPENSE')
      g.operatingExpenses += cents(row.debit) - cents(row.credit);
  }
  const claims = await db.companyCommissionClaim.findMany({
    where: {
      tenantId,
      ...(filters.universityId ? { universityId: filters.universityId } : {}),
      status: { notIn: ['DRAFT', 'CANCELLED'] },
      issueDate: { lte: to },
    },
  });
  const aging = claims
    .map((claim) => {
      const outstanding = sum(
        rows.filter((r) => r.claimId === claim.id),
        'COMMISSION_RECEIVABLE',
      );
      const days = Math.max(0, Math.floor((to - claim.dueDate) / 86400000));
      return {
        id: claim.id,
        reference: claim.reference,
        currency: claim.currency,
        dueDate: claim.dueDate,
        outstanding: decimal(outstanding),
        bucket:
          days === 0
            ? 'Current'
            : days <= 30
              ? '1–30'
              : days <= 60
                ? '31–60'
                : days <= 90
                  ? '61–90'
                  : '90+',
      };
    })
    .filter((r) => cents(r.outstanding) > 0n);
  const exceptions = await db.financeLegacyMapping.count({
    where: { tenantId, status: 'EXCEPTION' },
  });
  const byJournal = new Map();
  for (const row of rows) {
    if (!byJournal.has(row.journalId)) byJournal.set(row.journalId, { ...row.journal, lines: [] });
    const { journal: _journal, ...entry } = row;
    byJournal.get(row.journalId).lines.push(entry);
  }
  const balanceJournals = [...byJournal.values()];
  const journals = balanceJournals.filter(journal => !from || journal.effectiveAt >= from);
  const cashByDate = new Map();
  for (const journal of journals) {
    const netCash = journal.lines.filter(line => line.account.startsWith('CASH:'))
      .reduce((n, line) => n + cents(line.debit) - cents(line.credit), 0n);
    if (!netCash) continue;
    const day = new Date(journal.effectiveAt.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const key = `${day}:${journal.currency}`;
    if (!cashByDate.has(key)) cashByDate.set(key, { date: day, currency: journal.currency, cashIn: 0n, cashOut: 0n });
    cashByDate.get(key)[netCash > 0n ? 'cashIn' : 'cashOut'] += netCash > 0n ? netCash : -netCash;
  }
  const forecastComponents = components.map(component => {
    const recognized = rows.filter(row => row.componentId === component.id && row.account === 'REVENUE_COMMISSION')
      .reduce((n, row) => n + cents(row.credit), 0n);
    const remaining = cents(component.expectedAmount) - recognized;
    return { ...component, forecastAmount: decimal(remaining > 0n ? remaining : 0n) };
  });
  const result = {
    basis: 'Accrual profit; actual cash separately; Asia/Kuala_Lumpur dates',
    from,
    to,
    currencies: buckets,
    aging,
    exceptions,
    balanceJournals,
    forecastComponents,
    cashFlow: [...cashByDate.values()].map(row => ({ ...row, cashIn: decimal(row.cashIn), cashOut: decimal(row.cashOut) })),
    profitByApplication: Object.values(groups).map((g) => ({
      ...g,
      revenue: decimal(g.revenue),
      directCosts: decimal(g.directCosts),
      operatingExpenses: decimal(g.operatingExpenses),
      netProfit: decimal(g.revenue - g.directCosts - g.operatingExpenses),
    })),
    journals,
  };
  if (from && (filters.compare === true || filters.compare === 'true')) {
    const duration = to.getTime() - from.getTime() + 1,
      previousTo = new Date(from.getTime() - 1),
      previousFrom = new Date(from.getTime() - duration);
    const previous = await report(
      actor,
      tenantId,
      {
        ...filters,
        compare: false,
        from: previousFrom.toISOString(),
        to: previousTo.toISOString(),
      },
      db,
    );
    result.comparison = {
      from: previousFrom,
      to: previousTo,
      currencies: previous.currencies,
      deltas: result.currencies.map((current) => {
        const prior =
          previous.currencies.find((p) => p.currency === current.currency) ||
          {};
        return {
          currency: current.currency,
          ...Object.fromEntries(
            [
              'companyRevenue',
              'directCosts',
              'grossProfit',
              'operatingExpenses',
              'netOperatingProfit',
              'cashMovement',
            ].map((key) => [
              key,
              decimal(cents(current[key]) - cents(prior[key] || '0')),
            ]),
          ),
        };
      }),
    };
  }
  return result;
}
function csvCell(value) {
  let s = String(value ?? '');
  if (/^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}
function csv(rows, columns) {
  return (
    '\uFEFF' +
    [columns, ...rows.map((row) => columns.map((k) => row[k]))]
      .map((row) => row.map(csvCell).join(','))
      .join('\r\n')
  );
}
async function workspace(actor, tenantId, db = prisma) {
  await controls.authorize(actor, tenantId, 'READ', db);
  const names = {
    accounts: 'companyCashAccount',
    contracts: 'companyCommissionContract',
    components: 'companyCommissionComponent',
    claims: 'companyCommissionClaim',
    receipts: 'companyReceipt',
    expenses: 'companyExpense',
    templates: 'companyExpenseTemplate',
    exceptions: 'financeLegacyMapping',
  };
  const result = {};
  for (const [name, model] of Object.entries(names))
    result[name] = await db[model].findMany({
      where: { tenantId },
      ...(name === 'claims' ? { include: { lines: true } } : {}),
    });
  const lines = await db.financeJournalLine.findMany({
    where: {
      tenantId,
      OR: [
        { account: { in: ['COMMISSION_UNBILLED', 'COMMISSION_RECEIVABLE'] } },
        { account: { startsWith: 'CASH:' } },
      ],
    },
    include: { journal: { select: { currency: true } } },
  });
  for (const component of result.components) {
    const own = lines.filter(
      (l) =>
        l.componentId === component.id &&
        l.journal.currency === component.currency,
    );
    component.unbilledAmount = decimal(sum(own, 'COMMISSION_UNBILLED'));
    component.receivableAmount = decimal(sum(own, 'COMMISSION_RECEIVABLE'));
  }
  for (const account of result.accounts)
    account.balance = decimal(
      sum(
        lines.filter((l) => l.journal.currency === account.currency),
        `CASH:${account.id}`,
      ),
    );
  const claimed = new Set(result.claims.filter(claim => claim.status === 'DRAFT').flatMap(claim => claim.lines.map(item => item.componentId)));
  result.readyToClaim = result.components
    .filter(row => row.claimEligible && !row.cancelledAt && cents(row.unbilledAmount) > 0n && !claimed.has(row.id))
    .map(row => ({ componentId: row.id, applicationId: row.applicationId, universityId: row.universityId,
      currency: row.currency, amount: row.unbilledAmount,
      reason: row.snapshot?.term?.claimCondition || 'Eligibility approved with supporting evidence', nextAction: 'CREATE_CLAIM' }));
  result.controls = await controls.view(actor, tenantId, db);
  return result;
}
module.exports = { report, workspace, csv, csvCell, period, sum };
