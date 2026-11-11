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
const accountingDay = value => Math.floor((new Date(value).getTime() + 8 * 60 * 60 * 1000) / 86400000);
const activityTitles = {
  ADVANCE_RECEIPT: 'Advance received', RECOGNIZE: 'Commission earned', CLAIM_STATUS: 'Claim submitted',
  ALLOCATE_RECEIPT: 'Receipt allocated', REVERSE_ALLOCATION: 'Receipt allocation reversed',
  REVERSE_JOURNAL: 'Journal reversed', CREDIT_COMMISSION: 'Commission credited',
  CLAIM_ELIGIBILITY: 'Commission made eligible', RETENTION: 'Commission retained', LINK_RETAINED_INCOME: 'Retained income linked',
};
function commissionActivity(journal, lines, applicationId) {
  const cash = lines.filter(line => line.account.startsWith('CASH:'))
    .reduce((total, line) => total + cents(line.debit) - cents(line.credit), 0n);
  const earned = -sum(lines, 'REVENUE_COMMISSION');
  const receivable = sum(lines, 'COMMISSION_RECEIVABLE');
  const amounts = {
    RECOGNIZE: earned, LINK_RETAINED_INCOME: earned, CREDIT_COMMISSION: -earned,
    ADVANCE_RECEIPT: cash, CLAIM_STATUS: receivable,
    ALLOCATE_RECEIPT: -receivable, REVERSE_ALLOCATION: receivable,
    CLAIM_ELIGIBILITY: sum(lines, 'COMMISSION_UNBILLED'), RETENTION: sum(lines, 'UNIVERSITY_PAYABLE'),
  };
  const event = {
    eventId: journal.id, journalId: journal.id, kind: journal.kind,
    title: activityTitles[journal.kind] || journal.kind,
    date: journal.effectiveAt, effectiveAt: journal.effectiveAt, recordedAt: journal.postedAt,
    applicationId, reference: journal.reference, reason: journal.reason, currency: journal.currency,
    amount: Object.hasOwn(amounts, journal.kind) ? decimal(amounts[journal.kind]) : null,
    cashMovement: decimal(cash), revenueEffect: decimal(earned - sum(lines, 'REVENUE_FEE')), isBreakdown: false,
    lines: lines.map(({ journal: _journal, ...line }) => line),
  };
  if (journal.kind === 'ADVANCE_RECEIPT') {
    event.advanceAmount = decimal(-sum(lines, 'DEFERRED_COMMISSION'));
    event.title = 'Advance cash received';
  }
  const applied = sum(lines, 'DEFERRED_COMMISSION');
  if (journal.kind !== 'RECOGNIZE' || applied <= 0n) return [event];
  return [event, { ...event, eventId: `${journal.id}:advance-applied`, parentEventId: event.eventId,
    kind: 'ADVANCE_APPLIED', title: 'Advance applied (included in earnings)', amount: decimal(applied),
    cashMovement: '0.00', revenueEffect: '0.00', isBreakdown: true }];
}
function claimAging(claims, rows, asOf) {
  // Current workflow status cannot remove a receivable posted before asOf.
  // Unposted drafts and cancelled drafts naturally have a zero ledger balance.
  return claims.filter(claim => claim.issueDate <= asOf)
    .map(claim => {
      const own = rows.filter(row => row.claimId === claim.id && row.journal.currency === claim.currency);
      const outstanding = sum(own, 'COMMISSION_RECEIVABLE');
      const daysOverdue = Math.max(0, accountingDay(asOf) - accountingDay(claim.dueDate));
      return { id: claim.id, reference: claim.reference, universityId: claim.universityId,
        applicationIds: [...new Set(own.map(row => row.applicationId).filter(Boolean))],
        currency: claim.currency, dueDate: claim.dueDate, outstanding: decimal(outstanding),
        daysOverdue, isOverdue: daysOverdue > 0,
        bucket: daysOverdue === 0 ? 'Current' : daysOverdue <= 30 ? '1–30' : daysOverdue <= 60 ? '31–60' : daysOverdue <= 90 ? '61–90' : '90+',
      };
    }).filter(row => cents(row.outstanding) > 0n);
}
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
        tenantId,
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
      totalRecognizedExpenses: direct + operating,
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
      issueDate: { lte: to },
    },
  });
  const aging = claimAging(claims, rows, to);
  for (const bucket of buckets) bucket.overdueCommissionReceivable = decimal(aging
    .filter(row => row.currency === bucket.currency && row.isOverdue)
    .reduce((total, row) => total + cents(row.outstanding), 0n));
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
    timeBasis: { timezone: 'Asia/Kuala_Lumpur', periodFrom: from, periodTo: to, balancesAsOf: to },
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
              'totalRecognizedExpenses',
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
  const asOf = new Date();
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
  const result = { asOf };
  for (const [name, model] of Object.entries(names))
    result[name] = await db[model].findMany({
      where: { tenantId },
      ...(name === 'claims' ? { include: { lines: true } } : {}),
    });
  const lines = await db.financeJournalLine.findMany({
    where: {
      tenantId,
      journal: { tenantId, effectiveAt: { lte: asOf } },
    },
    include: { journal: true },
    orderBy: [{ journal: { effectiveAt: 'asc' } }, { journal: { postedAt: 'asc' } }, { journalId: 'asc' }, { id: 'asc' }],
  });
  const [universities, applications] = await Promise.all([
    db.university.findMany({ where: { tenantId }, select: { id: true, name: true } }),
    db.application.findMany({ where: { tenantId }, select: { id: true, referenceNo: true, program: true, intake: true, student: { select: { fullName: true } } } }),
  ]);
  const universityNames = new Map(universities.map(row => [row.id, row.name]));
  const applicationNames = new Map(applications.map(row => [row.id, row]));
  result.controls = await controls.view(actor, tenantId, db);
  const allowed = action => result.controls.permissions.includes(action);
  for (const component of result.components) {
    const own = lines.filter(
      (l) =>
        l.componentId === component.id &&
        l.journal.currency === component.currency,
    );
    component.unbilledAmount = decimal(sum(own, 'COMMISSION_UNBILLED'));
    component.receivableAmount = decimal(sum(own, 'COMMISSION_RECEIVABLE'));
  }
  // What is still owed on each recognized expense, from its own journal lines (credit balance of its payable account). Approval
  // creates the payable and each payment reduces it, so a partly paid expense shows exactly what remains.
  for (const expense of result.expenses) {
    const payableAccount = expense.classification === 'AGENT' ? 'AGENT_PAYABLE' : expense.classification === 'STAFF' ? 'STAFF_PAYABLE' : 'EXPENSE_PAYABLE';
    expense.payableAmount = decimal(-sum(lines.filter((l) => l.expenseId === expense.id && l.journal.currency === expense.currency), payableAccount));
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
      universityName: universityNames.get(row.universityId) || null,
      applicationReference: applicationNames.get(row.applicationId)?.referenceNo || null,
      studentName: applicationNames.get(row.applicationId)?.student?.fullName || null,
      program: applicationNames.get(row.applicationId)?.program || null,
      intake: applicationNames.get(row.applicationId)?.intake || null,
      componentLabel: row.label, componentKey: row.componentKey, eligible: true, canCreateClaim: allowed('RECORD'),
      currency: row.currency, amount: row.unbilledAmount,
      reason: row.snapshot?.term?.claimCondition || 'Eligibility approved with supporting evidence', nextAction: 'CREATE_CLAIM',
      timeline: [...new Set(lines.filter(line => line.componentId === row.id).map(line => line.journalId))].flatMap(journalId => {
        const own = lines.filter(line => line.componentId === row.id && line.journalId === journalId);
        return commissionActivity(own[0].journal, own, row.applicationId);
      }).concat(result.claims.filter(claim => claim.issueDate <= asOf && claim.lines.some(line => line.componentId === row.id)).map(claim => ({
        eventId: `claim:${claim.id}:draft`, journalId: null, claimId: claim.id, kind: 'CLAIM_DRAFT', title: 'Claim draft created',
        date: claim.issueDate, effectiveAt: claim.issueDate, recordedAt: claim.createdAt, currentStatus: claim.status,
        applicationId: row.applicationId, reference: claim.reference, currency: claim.currency,
        amount: decimal(claim.lines.filter(line => line.componentId === row.id).reduce((total, line) => total + cents(line.amount), 0n)),
        lines: [], cashMovement: '0.00', revenueEffect: '0.00', isBreakdown: false,
      }))).sort((a, b) => new Date(a.effectiveAt) - new Date(b.effectiveAt) || new Date(a.recordedAt) - new Date(b.recordedAt)),
    }));
  result.needsAttention = {
    overdueClaims: claimAging(result.claims, lines, asOf).filter(row => row.isOverdue)
      .map(row => ({ ...row, universityName: universityNames.get(row.universityId) || null, canReview: allowed('APPROVE') })),
    pendingApprovals: result.controls.approvals
      .filter(row => allowed('APPROVE') || row.requestedById === actor.id)
      .map(row => ({ ...row, canReview: allowed('APPROVE') && row.requestedById !== actor.id, canEdit: row.requestedById === actor.id })),
    unmatchedPayments: result.receipts.filter(row => row.kind === 'UNIVERSITY').map(row => ({
      receiptId: row.id, universityId: row.universityId, universityName: universityNames.get(row.universityId) || null,
      applicationId: row.applicationId, reference: row.reference, receivedAt: row.receivedAt, currency: row.currency,
      grossAmount: decimal(cents(row.grossAmount)), bankCharges: decimal(cents(row.bankCharges)), withholding: decimal(cents(row.withholding)),
      reconciledAt: row.reconciledAt, canReconcile: allowed('RECORD') && !row.reconciledAt,
      amount: decimal(-sum(lines.filter(line => line.receiptId === row.id && line.journal.currency === row.currency), 'UNALLOCATED_RECEIPTS')),
      canAllocate: allowed('RECORD'),
    })).filter(row => cents(row.amount) > 0n).map(row => ({ ...row, unallocatedAmount: row.amount })),
  };
  return result;
}
module.exports = { report, workspace, csv, csvCell, period, sum };
