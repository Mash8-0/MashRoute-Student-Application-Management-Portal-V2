const C = require('./core');
const {
  fail,
  cents,
  decimal,
  amount,
  currency,
  date,
  text,
  owned,
  evidence,
  cashAccount,
  balance,
  pair,
  line,
  post,
  financialContext,
} = C;
const commands = {};
const dims = (row) => ({
  applicationId: row.applicationId,
  universityId: row.universityId,
  componentId: row.id,
});
async function component(tx, ctx, id) {
  return owned(tx, 'companyCommissionComponent', ctx.tenantId, id);
}
async function remaining(tx, ctx, row, account, asOf) {
  return balance(tx, ctx.tenantId, account, row.currency, {
    componentId: row.id,
  }, asOf);
}
const posting = (body, row = {}) => ({
  currency: row.currency || body.currency,
  effectiveAt: body.effectiveAt,
  reference: body.reference,
  reason: body.reason,
  evidenceId: body.evidenceId,
});
commands.CREATE_ACCOUNT = async (tx, ctx, b) =>
  tx.companyCashAccount.create({
    data: {
      tenantId: ctx.tenantId,
      name: text(b.name, 'Account name'),
      currency: currency(b.currency),
    },
  });
commands.CONTRACT = async (tx, ctx, b) => {
  await C.access.university(ctx.actor, ctx.tenantId, b.universityId, {
    db: tx,
  });
  await evidence(tx, ctx, b.evidenceId);
  const terms = b.terms;
  if (!Array.isArray(terms?.components) || !terms.components.length)
    fail('At least one commission component is required', 400);
  const keys = new Set();
  for (const item of terms.components) {
    if (keys.has(item.key)) fail('Component keys must be unique', 400);
    keys.add(text(item.key, 'Component key'));
    text(item.label, 'Component label');
    if (!['FIXED', 'PERCENTAGE', 'NEGOTIATED', 'BONUS'].includes(item.method))
      fail('Invalid calculation method', 400);
    if (!['RETENTION', 'CLAIM', 'ADVANCE'].includes(item.settlementMethod))
      fail('Choose the settlement method independently of calculation', 400);
    text(item.earningCondition, 'Contract earning condition');
    text(item.claimCondition, 'Contract claim condition');
    if (item.method === 'PERCENTAGE') {
      const rate = amount(item.rate);
      if (rate > 10000n) fail('Percentage cannot exceed 100', 400);
      text(item.baseName, 'Eligible base name');
    } else amount(item.amount);
  }
  const last = await tx.companyCommissionContract.findFirst({
    where: {
      tenantId: ctx.tenantId,
      universityId: b.universityId,
      name: b.name,
    },
    orderBy: { version: 'desc' },
  });
  const from = date(b.effectiveFrom),
    to = b.effectiveTo ? date(b.effectiveTo) : null;
  if (to && to < from) fail('Effective end precedes start', 400);
  return tx.companyCommissionContract.create({
    data: {
      tenantId: ctx.tenantId,
      universityId: b.universityId,
      name: text(b.name, 'Contract name'),
      version: (last?.version || 0) + 1,
      programme: b.programme || null,
      intake: b.intake || null,
      category: b.category || null,
      effectiveFrom: from,
      effectiveTo: to,
      currency: currency(b.currency),
      terms,
      evidenceId: b.evidenceId,
      createdById: ctx.actor.id,
      approvedById: ctx.actor.id,
    },
  });
};
commands.ASSIGN_CONTRACT = async (tx, ctx, b) => {
  const contract = await owned(
      tx,
      'companyCommissionContract',
      ctx.tenantId,
      b.contractId,
    ),
    app = await C.access.application(
      ctx.actor,
      ctx.tenantId,
      b.applicationId,
      tx,
    );
  const student = await C.access.student(
    ctx.actor,
    ctx.tenantId,
    app.studentId,
    tx,
  );
  const at = date(b.effectiveAt);
  if (
    app.universityId !== contract.universityId ||
    at < contract.effectiveFrom ||
    (contract.effectiveTo && at > contract.effectiveTo) ||
    (contract.programme && contract.programme !== app.program) ||
    (contract.intake && contract.intake !== app.intake)
  )
    fail('Contract does not apply to this application or date', 400);
  const rows = [];
  for (const term of contract.terms.components) {
    const base =
      term.method === 'PERCENTAGE'
        ? amount(b.eligibleBases?.[term.baseName])
        : 0n;
    const expected =
      term.method === 'PERCENTAGE'
        ? (base * amount(term.rate) + 5000n) / 10000n
        : amount(term.amount);
    rows.push(
      await tx.companyCommissionComponent.create({
        data: {
          tenantId: ctx.tenantId,
          applicationId: app.id,
          universityId: app.universityId,
          contractId: contract.id,
          componentKey: term.key,
          label: term.label,
          currency: contract.currency,
          expectedAmount: decimal(expected),
          snapshot: {
            contractId: contract.id,
            version: contract.version,
            term,
            eligibleBase: decimal(base),
            intake: app.intake || '',
            programme: app.program,
            sourceAgentId: student.sourceAgentId || null,
            assignedStaffId: app.agentId || student.assignedStaffId || null,
            assignedAt: at.toISOString(),
          },
        },
      }),
    );
  }
  return rows;
};
commands.RECOGNIZE = async (tx, ctx, b) => {
  const row = await component(tx, ctx, b.componentId);
  if (row.snapshot.term.settlementMethod === 'RETENTION') {
    const legacy = await tx.financeJournalLine.count({
      where: {
        tenantId: ctx.tenantId,
        applicationId: row.applicationId,
        account: 'REVENUE_FEE',
        journal: { kind: 'LEGACY_REVENUE_RECOGNITION' },
      },
    });
    if (
      legacy &&
      -(await balance(tx, ctx.tenantId, 'REVENUE_FEE', row.currency, {
        applicationId: row.applicationId,
      })) > 0n
    )
      fail(
        'Link existing retained income to this component before recognizing additional retained commission',
        409,
      );
  }
  if (row.cancelledAt) fail('Component was cancelled', 409);
  await evidence(tx, ctx, b.evidenceId);
  text(b.reason, 'Recognition decision');
  const recognized = await tx.financeJournalLine.findMany({
    where: {
      tenantId: ctx.tenantId,
      componentId: row.id,
      account: 'REVENUE_COMMISSION',
    },
  });
  const already = recognized.reduce((n, l) => n + cents(l.credit), 0n);
  const n = amount(b.amount);
  if (already + n > cents(row.expectedAmount))
    fail('Recognition exceeds the remaining contracted amount', 409);
  const deferred = -(await remaining(tx, ctx, row, 'DEFERRED_COMMISSION'));
  const earnedFromAdvance = deferred < n ? deferred : n;
  const lines = [];
  if (earnedFromAdvance > 0n)
    lines.push(
      ...pair(
        'DEFERRED_COMMISSION',
        'REVENUE_COMMISSION',
        earnedFromAdvance,
        dims(row),
      ),
    );
  if (n > earnedFromAdvance)
    lines.push(
      ...pair(
        b.conditional === true
          ? 'COMMISSION_CONDITIONAL'
          : 'COMMISSION_UNBILLED',
        'REVENUE_COMMISSION',
        n - earnedFromAdvance,
        dims(row),
      ),
    );
  const journal = await post(tx, ctx, posting(b, row), lines);
  await tx.companyCommissionComponent.update({
    where: { id: row.id },
    data: {
      recognitionState:
        already + n === cents(row.expectedAmount)
          ? 'EARNED'
          : 'PARTIALLY_EARNED',
    },
  });
  return journal;
};
commands.LINK_RETAINED_INCOME = async (tx, ctx, b) => {
  const row = await component(tx, ctx, b.componentId),
    original = await owned(tx, 'financeJournal', ctx.tenantId, b.journalId);
  if (
    row.cancelledAt ||
    row.snapshot.term.settlementMethod !== 'RETENTION' ||
    original.kind !== 'LEGACY_REVENUE_RECOGNITION' ||
    original.currency !== row.currency
  )
    fail(
      'Choose an existing retained-income journal and a matching retention component',
      400,
    );
  await evidence(tx, ctx, b.evidenceId);
  const source = await tx.financeJournalLine.findMany({
    where: {
      tenantId: ctx.tenantId,
      journalId: original.id,
      applicationId: row.applicationId,
      account: 'REVENUE_FEE',
    },
  });
  const linked = await tx.financeJournalLine.findMany({
    where: {
      tenantId: ctx.tenantId,
      account: 'REVENUE_FEE',
      journal: { kind: 'LINK_RETAINED_INCOME', reference: original.id },
    },
  });
  const recognized = await tx.financeJournalLine.findMany({
    where: {
      tenantId: ctx.tenantId,
      componentId: row.id,
      account: 'REVENUE_COMMISSION',
    },
  });
  const already = recognized.reduce((n, l) => n + cents(l.credit), 0n),
    available =
      source.reduce((n, l) => n + cents(l.credit) - cents(l.debit), 0n) -
      linked.reduce((n, l) => n + cents(l.debit), 0n),
    n = amount(b.amount);
  if (
    n > available ||
    already + n > cents(row.expectedAmount) ||
    n >
      -(await balance(tx, ctx.tenantId, 'REVENUE_FEE', row.currency, {
        applicationId: row.applicationId,
      }))
  )
    fail(
      'Link exceeds existing net retained income or the remaining component amount',
      409,
    );
  const journal = await post(
    tx,
    ctx,
    {
      ...posting(b, row),
      effectiveAt: original.effectiveAt,
      reference: original.id,
    },
    pair('REVENUE_FEE', 'REVENUE_COMMISSION', n, dims(row)),
  );
  await tx.companyCommissionComponent.update({
    where: { id: row.id },
    data: {
      recognitionState:
        already + n === cents(row.expectedAmount)
          ? 'EARNED'
          : 'PARTIALLY_EARNED',
    },
  });
  return journal;
};
commands.CLAIM_ELIGIBILITY = async (tx, ctx, b) => {
  const row = await component(tx, ctx, b.componentId);
  if (row.cancelledAt) fail('Component was cancelled', 409);
  await evidence(tx, ctx, b.evidenceId);
  text(b.reason, 'Eligibility decision');
  const conditional = await remaining(tx, ctx, row, 'COMMISSION_CONDITIONAL');
  if (conditional > 0n)
    await post(
      tx,
      ctx,
      posting(b, row),
      pair(
        'COMMISSION_UNBILLED',
        'COMMISSION_CONDITIONAL',
        conditional,
        dims(row),
      ),
    );
  await tx.activityLog.create({
    data: {
      tenantId: ctx.tenantId,
      userId: ctx.actor.id,
      entity: 'CompanyCommissionComponent',
      entityId: row.id,
      action: 'CLAIM_ELIGIBLE',
      newValue: { reason: b.reason, evidenceId: b.evidenceId },
    },
  });
  return tx.companyCommissionComponent.update({
    where: { id: row.id },
    data: { claimEligible: true },
  });
};
commands.CREATE_CLAIM = async (tx, ctx, b) => {
  const ccy = currency(b.currency);
  await C.access.university(ctx.actor, ctx.tenantId, b.universityId, {
    db: tx,
  });
  if (
    !b.componentIds?.length ||
    new Set(b.componentIds).size !== b.componentIds.length
  )
    fail('Choose distinct eligible components', 400);
  const lines = [];
  for (const id of b.componentIds) {
    const row = await component(tx, ctx, id);
    if (
      row.universityId !== b.universityId ||
      row.currency !== ccy ||
      !row.claimEligible ||
      row.cancelledAt
    )
      fail(
        'Claim components must share university/currency and be eligible',
        400,
      );
    const open = await remaining(tx, ctx, row, 'COMMISSION_UNBILLED');
    if (open <= 0n) fail('Component has no unbilled earned balance', 409);
    if (await tx.companyCommissionClaimLine.findFirst({ where: { tenantId: ctx.tenantId, componentId: id, claim: { status: 'DRAFT' } } }))
      fail('This component already belongs to a draft claim; submit or cancel that draft first', 409);
    lines.push({
      tenantId: ctx.tenantId,
      componentId: id,
      applicationId: row.applicationId,
      amount: decimal(open),
      snapshot: row.snapshot,
    });
  }
  const issue = date(b.effectiveAt),
    due = date(b.dueDate);
  if (due < issue) fail('Due date cannot precede issue date', 400);
  return tx.companyCommissionClaim.create({
    data: {
      tenantId: ctx.tenantId,
      universityId: b.universityId,
      currency: ccy,
      reference: text(b.reference),
      issueDate: issue,
      dueDate: due,
      createdById: ctx.actor.id,
      lines: { create: lines },
    },
    include: { lines: true },
  });
};
commands.CLAIM_STATUS = async (tx, ctx, b) => {
  const claim = await owned(
    tx,
    'companyCommissionClaim',
    ctx.tenantId,
    b.claimId,
  );
  const lines = await tx.companyCommissionClaimLine.findMany({
    where: { claimId: claim.id, tenantId: ctx.tenantId },
  });
  const transitions = {
    DRAFT: ['SUBMITTED', 'CANCELLED'],
    SUBMITTED: [
      'ACKNOWLEDGED',
      'DISPUTED',
      'APPROVED',
      'PARTIALLY_APPROVED',
      'REJECTED',
    ],
    ACKNOWLEDGED: ['DISPUTED', 'APPROVED', 'PARTIALLY_APPROVED', 'REJECTED'],
    DISPUTED: ['ACKNOWLEDGED', 'APPROVED', 'PARTIALLY_APPROVED', 'REJECTED'],
    PARTIALLY_APPROVED: ['DISPUTED', 'APPROVED'],
  };
  if (!transitions[claim.status]?.includes(b.status))
    fail('This claim transition is unavailable', 409);
  text(b.reason, 'Claim decision');
  await evidence(tx, ctx, b.evidenceId);
  if (b.status === 'SUBMITTED') {
    if (C.asOfDate(b.effectiveAt) < claim.issueDate) fail('Claim submission cannot precede its issue date', 400);
    const entries = [];
    for (const item of lines) {
      const row = await component(tx, ctx, item.componentId);
      if (
        (await remaining(tx, ctx, row, 'COMMISSION_UNBILLED')) <
        cents(item.amount)
      )
        fail('Claim balance changed; review draft', 409);
      entries.push(
        ...pair(
          'COMMISSION_RECEIVABLE',
          'COMMISSION_UNBILLED',
          cents(item.amount),
          { ...dims(row), claimId: claim.id },
        ),
      );
    }
    await post(tx, ctx, posting(b, claim), entries);
  }
  if (['APPROVED', 'PARTIALLY_APPROVED'].includes(b.status))
    for (const item of lines) {
      const approved =
        b.status === 'APPROVED'
          ? cents(item.amount)
          : amount(b.approvals?.[item.id], true);
      if (approved > cents(item.amount))
        fail('Approval exceeds original claim', 400);
      const settled = await tx.companyReceiptAllocation.findMany({
        where: { tenantId: ctx.tenantId, claimLineId: item.id },
      });
      if (settled.reduce((n, r) => n + cents(r.amount), 0n) > approved)
        fail('Approval is below already allocated receipts', 409);
      await tx.companyCommissionClaimLine.update({
        where: { id: item.id },
        data: { approvedAmount: decimal(approved) },
      });
    }
  // Rejection is a disputed receivable, not automatic income cancellation. A credit/clawback requires its own decision.
  return tx.companyCommissionClaim.update({
    where: { id: claim.id },
    data: {
      status: b.status,
      reason: b.reason,
      ...(b.status === 'SUBMITTED' ? { submittedAt: date(b.effectiveAt) } : {}),
    },
  });
};
commands.RETENTION = async (tx, ctx, b) => {
  const row = await component(tx, ctx, b.componentId);
  if (row.snapshot.term.settlementMethod !== 'RETENTION')
    fail('Contract does not permit retention', 409);
  await evidence(tx, ctx, b.evidenceId);
  const n = amount(b.amount);
  const available = await remaining(tx, ctx, row, 'COMMISSION_UNBILLED', b.effectiveAt),
    payable = -(await balance(
      tx,
      ctx.tenantId,
      'UNIVERSITY_PAYABLE',
      row.currency,
      { applicationId: row.applicationId, universityId: row.universityId },
      b.effectiveAt,
    ));
  const currentAvailable = await remaining(tx, ctx, row, 'COMMISSION_UNBILLED');
  const currentPayable = -(await balance(tx, ctx.tenantId, 'UNIVERSITY_PAYABLE', row.currency, { applicationId: row.applicationId, universityId: row.universityId }));
  if (n > available || n > payable || n > currentAvailable || n > currentPayable)
    fail(
      'Retention exceeds earned commission or available university funds',
      409,
    );
  return post(
    tx,
    ctx,
    posting(b, row),
    pair('UNIVERSITY_PAYABLE', 'COMMISSION_UNBILLED', n, dims(row)),
  );
};
commands.RECEIPT = async (tx, ctx, b) => {
  const ccy = currency(b.currency),
    cash = await cashAccount(tx, ctx, b.accountId, ccy),
    n = amount(b.amount),
    charges = amount(b.bankCharges || '0', true),
    withholding = amount(b.withholding || '0', true);
  if (charges + withholding >= n)
    fail('Charges/withholding must be less than gross receipt', 400);
  await evidence(tx, ctx, b.evidenceId);
  const d = await financialContext(tx, ctx, b);
  if (
    !['UNIVERSITY', 'ADVANCE', 'CAPITAL', 'LOAN', 'STUDENT_DEPOSIT'].includes(
      b.kind,
    )
  )
    fail('Choose a receipt classification', 400);
  if (['UNIVERSITY', 'ADVANCE'].includes(b.kind) && !d.universityId)
    fail('University is required', 400);
  if (b.kind === 'ADVANCE') {
    const row = await component(tx, ctx, b.componentId);
    if (row.currency !== ccy || row.universityId !== d.universityId)
      fail('Advance component does not match', 400);
    if (b.applicationId && b.applicationId !== row.applicationId)
      fail('Advance component does not match the selected application', 400);
    const recognized = await tx.financeJournalLine.findMany({ where: { tenantId: ctx.tenantId, componentId: row.id, account: 'REVENUE_COMMISSION' } });
    const already = recognized.reduce((sum, line) => sum + cents(line.credit), 0n);
    const deferred = -(await remaining(tx, ctx, row, 'DEFERRED_COMMISSION'));
    if (row.cancelledAt || n > cents(row.expectedAmount) - already - deferred)
      fail('Advance exceeds the remaining unearned contracted commission', 409);
    Object.assign(d, dims(row));
  }
  if (b.kind === 'STUDENT_DEPOSIT' && !d.applicationId)
    fail('Application is required for a student deposit', 400);
  const row = await tx.companyReceipt.create({
    data: {
      tenantId: ctx.tenantId,
      universityId: d.universityId || null,
      applicationId: d.applicationId || null,
      currency: ccy,
      grossAmount: decimal(n),
      bankCharges: decimal(charges),
      withholding: decimal(withholding),
      accountId: b.accountId,
      reference: text(b.reference),
      receivedAt: date(b.effectiveAt),
      evidenceId: b.evidenceId,
      kind: b.kind,
    },
  });
  d.receiptId = row.id;
  const liability = {
    UNIVERSITY: 'UNALLOCATED_RECEIPTS',
    ADVANCE: 'DEFERRED_COMMISSION',
    CAPITAL: 'OWNER_CAPITAL',
    LOAN: 'LOAN',
    STUDENT_DEPOSIT: 'STUDENT_DEPOSIT',
  }[b.kind];
  const entries = [
    line(cash, n - charges - withholding, 0n, d),
    line(liability, 0n, n, d),
  ];
  if (charges) entries.push(line('OPERATING_EXPENSE', charges, 0n, d));
  if (withholding)
    entries.push(line('WITHHOLDING_RECOVERABLE', withholding, 0n, d));
  await post(
    tx,
    ctx,
    { ...posting(b, { currency: ccy }), kind: `${b.kind}_RECEIPT` },
    entries,
  );
  return row;
};
commands.ALLOCATE_RECEIPT = async (tx, ctx, b) => {
  const receipt = await owned(tx, 'companyReceipt', ctx.tenantId, b.receiptId);
  if (receipt.kind !== 'UNIVERSITY')
    fail('Only university receipts can settle claims', 400);
  if (C.asOfDate(b.effectiveAt) < receipt.receivedAt) fail('Allocation cannot precede the receipt date', 400);
  const free = -(await balance(
    tx,
    ctx.tenantId,
    'UNALLOCATED_RECEIPTS',
    receipt.currency,
    { receiptId: receipt.id },
  ));
  if (!Array.isArray(b.allocations) || !b.allocations.length) fail('Choose at least one claim line', 400);
  if (new Set(b.allocations.map(row => row.claimLineId)).size !== b.allocations.length)
    fail('Choose each claim line only once per allocation', 400);
  let total = 0n;
  const entries = [],
    records = [];
  for (const allocation of b.allocations) {
    const item = await owned(
      tx,
      'companyCommissionClaimLine',
      ctx.tenantId,
      allocation.claimLineId,
    );
    const claim = await owned(
      tx,
      'companyCommissionClaim',
      ctx.tenantId,
      item.claimId,
    );
    if (
      claim.universityId !== receipt.universityId ||
      claim.currency !== receipt.currency ||
      !['APPROVED', 'PARTIALLY_APPROVED'].includes(claim.status)
    )
      fail('Receipt can only settle approved matching claims', 400);
    const row = await component(tx, ctx, item.componentId),
      n = amount(allocation.amount);
    if (C.asOfDate(b.effectiveAt) < (claim.submittedAt || claim.issueDate))
      fail('Allocation cannot precede claim submission', 400);
    const previous = await tx.companyReceiptAllocation.findMany({
      where: { tenantId: ctx.tenantId, claimLineId: item.id },
    });
    const used =
      previous.reduce((s, r) => s + cents(r.amount), 0n) +
      records
        .filter((r) => r.claimLineId === item.id)
        .reduce((s, r) => s + cents(r.amount), 0n);
    if (
      n > cents(item.approvedAmount || '0') - used ||
      n > (await balance(tx, ctx.tenantId, 'COMMISSION_RECEIVABLE', row.currency, { componentId: row.id, claimId: claim.id }))
    )
      fail('Allocation exceeds approved/open claim balance', 409);
    total += n;
    records.push({
      tenantId: ctx.tenantId,
      receiptId: receipt.id,
      claimId: claim.id,
      claimLineId: item.id,
      amount: decimal(n),
      operationKey: ctx.key,
    });
    entries.push(
      ...pair('UNALLOCATED_RECEIPTS', 'COMMISSION_RECEIVABLE', n, {
        ...dims(row),
        claimId: claim.id,
        receiptId: receipt.id,
      }),
    );
  }
  if (total > free) fail('Allocation exceeds unallocated receipt', 409);
  await tx.companyReceiptAllocation.createMany({ data: records });
  return post(tx, ctx, posting(b, receipt), entries);
};
commands.EXPENSE = async (tx, ctx, b) => {
  const d = await financialContext(tx, ctx, b);
  if (!['DIRECT', 'OPERATING'].includes(b.classification))
    fail('Use Agent/staff earnings to approve attributed payouts', 400);
  if (b.classification === 'DIRECT' && !d.applicationId)
    fail('Direct costs need an application', 400);
  await evidence(tx, ctx, b.evidenceId);
  return tx.companyExpense.create({
    data: {
      tenantId: ctx.tenantId,
      ...d,
      currency: currency(b.currency),
      amount: decimal(amount(b.amount)),
      classification: b.classification,
      category: text(b.category, 'Category'),
      payee: text(b.payee, 'Supplier/payee'),
      incurredAt: date(b.effectiveAt),
      dueDate: date(b.dueDate),
      evidenceId: b.evidenceId,
      policySnapshot: b.policySnapshot || undefined,
      createdById: ctx.actor.id,
    },
  });
};
const expensePayable = (row) =>
  row.classification === 'AGENT'
    ? 'AGENT_PAYABLE'
    : row.classification === 'STAFF'
      ? 'STAFF_PAYABLE'
      : 'EXPENSE_PAYABLE';
commands.APPROVE_EXPENSE = async (tx, ctx, b) => {
  const row = await owned(tx, 'companyExpense', ctx.tenantId, b.expenseId);
  if (!['DRAFT', 'HELD'].includes(row.status))
    fail('Expense already recognized', 409);
  await evidence(tx, ctx, row.evidenceId);
  const d = {
    applicationId: row.applicationId,
    universityId: row.universityId,
    expenseId: row.id,
  };
  await post(
    tx,
    ctx,
    {
      ...posting(b, row),
      effectiveAt: row.incurredAt,
      evidenceId: row.evidenceId,
    },
    pair(
      ['DIRECT', 'AGENT', 'STAFF'].includes(row.classification)
        ? 'DIRECT_COST'
        : 'OPERATING_EXPENSE',
      expensePayable(row),
      cents(row.amount),
      d,
    ),
  );
  return tx.companyExpense.update({
    where: { id: row.id },
    data: { status: 'APPROVED' },
  });
};
commands.PAY_EXPENSE = async (tx, ctx, b) => {
  const row = await owned(tx, 'companyExpense', ctx.tenantId, b.expenseId);
  if (C.asOfDate(b.effectiveAt) < row.incurredAt) fail('Expense payment cannot precede the incurred date', 400);
  if (row.sourceKey) {
    const [type, ...parts] = row.sourceKey.split(':');
    const model =
      type === 'AgentCommission'
        ? 'agentCommission'
        : type === 'StaffIncentive'
          ? 'staffIncentive'
          : null;
    if (model) {
      const entitlement = await owned(tx, model, ctx.tenantId, parts.join(':'));
      if (!['APPROVED', 'SCHEDULED'].includes(entitlement.status))
        fail(
          'The attributed entitlement is on hold or unavailable for payout',
          409,
        );
    }
  }
  if (!['APPROVED', 'PARTIALLY_PAID'].includes(row.status))
    fail('Expense must be approved and not held', 409);
  await evidence(tx, ctx, b.evidenceId);
  const payable = expensePayable(row),
    open = -(await balance(tx, ctx.tenantId, payable, row.currency, {
      expenseId: row.id,
    })),
    n = amount(b.amount);
  if (n > open) fail('Payment exceeds expense payable', 409);
  const cash = await cashAccount(tx, ctx, b.accountId, row.currency);
  await post(
    tx,
    ctx,
    posting(b, row),
    pair(payable, cash, n, {
      applicationId: row.applicationId,
      universityId: row.universityId,
      expenseId: row.id,
    }),
  );
  if (row.sourceKey) {
    const [type, ...parts] = row.sourceKey.split(':');
    const model =
      type === 'AgentCommission'
        ? 'agentCommission'
        : type === 'StaffIncentive'
          ? 'staffIncentive'
          : null;
    if (model)
      await tx[model].updateMany({
        where: { id: parts.join(':'), tenantId: ctx.tenantId },
        data: {
          status: n === open ? 'PAID' : 'SCHEDULED',
          ...(n === open ? { paidAt: date(b.effectiveAt) } : {}),
        },
      });
  }
  return tx.companyExpense.update({
    where: { id: row.id },
    data: { status: n === open ? 'PAID' : 'PARTIALLY_PAID' },
  });
};
commands.HOLD_EXPENSE = async (tx, ctx, b) => {
  const row = await owned(tx, 'companyExpense', ctx.tenantId, b.expenseId);
  if (!['DRAFT', 'HELD'].includes(row.status))
    fail('Only unapproved expenses can be held', 409);
  return tx.companyExpense.update({
    where: { id: row.id },
    data: { status: 'HELD' },
  });
};
commands.EXPENSE_TEMPLATE = async (tx, ctx, b) => {
  if (!['MONTHLY', 'QUARTERLY', 'YEARLY'].includes(b.cadence))
    fail('Choose a cadence', 400);
  return tx.companyExpenseTemplate.create({
    data: {
      tenantId: ctx.tenantId,
      name: text(b.name),
      cadence: b.cadence,
      template: b.template || {},
      createdById: ctx.actor.id,
    },
  });
};
commands.REMIT = async (tx, ctx, b) => {
  const d = await financialContext(tx, ctx, b);
  if (!d.applicationId) fail('Select an application', 400);
  await evidence(tx, ctx, b.evidenceId);
  const ccy = currency(b.currency),
    n = amount(b.amount),
    open = -(await balance(tx, ctx.tenantId, 'UNIVERSITY_PAYABLE', ccy, d)),
    availableAt = -(await balance(tx, ctx.tenantId, 'UNIVERSITY_PAYABLE', ccy, d, b.effectiveAt));
  if (n > open || n > availableAt) fail('Remittance exceeds available university funds at the posting date or currently', 409);
  return post(
    tx,
    ctx,
    posting(b),
    pair(
      'UNIVERSITY_PAYABLE',
      await cashAccount(tx, ctx, b.accountId, ccy),
      n,
      d,
    ),
  );
};
commands.TRANSFER = async (tx, ctx, b) => {
  await evidence(tx, ctx, b.evidenceId);
  const ccy = currency(b.currency);
  if (b.fromAccountId === b.toAccountId) fail('Choose different accounts', 400);
  return post(
    tx,
    ctx,
    posting(b),
    pair(
      await cashAccount(tx, ctx, b.toAccountId, ccy),
      await cashAccount(tx, ctx, b.fromAccountId, ccy),
      amount(b.amount),
    ),
  );
};
commands.OPENING_BALANCE = async (tx, ctx, b) => {
  await evidence(tx, ctx, b.evidenceId);
  const cash = await cashAccount(tx, ctx, b.accountId, currency(b.currency));
  if (
    await tx.financeJournalLine.count({
      where: { tenantId: ctx.tenantId, account: cash },
    })
  )
    fail('Opening balances must precede account activity', 409);
  return post(
    tx,
    ctx,
    posting(b),
    pair(cash, 'OPENING_EQUITY', amount(b.amount)),
  );
};
commands.RECONCILE_RECEIPT = async (tx, ctx, b) => {
  const row = await owned(tx, 'companyReceipt', ctx.tenantId, b.receiptId);
  await evidence(tx, ctx, b.evidenceId);
  text(b.reason);
  await tx.activityLog.create({
    data: {
      tenantId: ctx.tenantId,
      userId: ctx.actor.id,
      action: 'RECEIPT_RECONCILED',
      entity: 'CompanyReceipt',
      entityId: row.id,
      newValue: { evidenceId: b.evidenceId, reason: b.reason },
    },
  });
  return tx.companyReceipt.update({
    where: { id: row.id },
    data: { reconciledAt: date(b.effectiveAt) },
  });
};
commands.CREDIT_COMMISSION = async (tx, ctx, b) => {
  const row = await component(tx, ctx, b.componentId);
  await evidence(tx, ctx, b.evidenceId);
  const latest = await tx.financeJournalLine.findFirst({ where: { tenantId: ctx.tenantId, componentId: row.id },
    include: { journal: true }, orderBy: { journal: { effectiveAt: 'desc' } } });
  if (latest && C.asOfDate(b.effectiveAt) < latest.journal.effectiveAt)
    fail('A commission credit cannot precede its recorded recognition or settlement activity', 400);
  const n = amount(b.amount),
    earned = -(await remaining(tx, ctx, row, 'REVENUE_COMMISSION'));
  if (n > earned) fail('Credit exceeds net earned commission', 409);
  const dimensions = dims(row);
  let left = n;
  const entries = [];
  for (const account of [
    'COMMISSION_CONDITIONAL',
    'COMMISSION_UNBILLED',
  ]) {
    const open = await remaining(tx, ctx, row, account),
      part = open < left ? open : left;
    if (part > 0n) {
      entries.push(...pair('REVENUE_COMMISSION', account, part, dimensions));
      left -= part;
    }
  }
  // A component can earn and be claimed in installments. Credit each actual
  // receivable, preserving claim dimensions and the original claim history.
  const claimLines = await tx.companyCommissionClaimLine.findMany({
    where: { tenantId: ctx.tenantId, componentId: row.id, claim: { status: { notIn: ['DRAFT', 'CANCELLED'] } } },
    orderBy: [{ claim: { issueDate: 'asc' } }, { id: 'asc' }],
  });
  for (const item of claimLines) {
    const open = await balance(tx, ctx.tenantId, 'COMMISSION_RECEIVABLE', row.currency, { componentId: row.id, claimId: item.claimId });
    const part = open < left ? open : left;
    if (part > 0n) {
      entries.push(...pair('REVENUE_COMMISSION', 'COMMISSION_RECEIVABLE', part, { ...dimensions, claimId: item.claimId }));
      left -= part;
    }
  }
  // A clawback of previously settled commission creates a payable; cash refund is a separate remittance.
  if (left)
    entries.push(
      ...pair('REVENUE_COMMISSION', 'UNIVERSITY_PAYABLE', left, dimensions),
    );
  const journal = await post(tx, ctx, posting(b, row), entries);
  await tx.companyCommissionComponent.update({
    where: { id: row.id },
    data: {
      recognitionState: n === earned ? 'CREDITED' : 'PARTIALLY_CREDITED',
    },
  });
  return journal;
};
commands.CANCEL_COMPONENT = async (tx, ctx, b) => {
  const row = await component(tx, ctx, b.componentId);
  text(b.reason);
  if (-(await remaining(tx, ctx, row, 'REVENUE_COMMISSION')) > 0n)
    fail('Credit earned commission before cancelling', 409);
  return tx.companyCommissionComponent.update({
    where: { id: row.id },
    data: { cancelledAt: date(b.effectiveAt), recognitionState: 'CANCELLED' },
  });
};
commands.REFUND_FUNDS = async (tx, ctx, b) => {
  await evidence(tx, ctx, b.evidenceId);
  const d = await financialContext(tx, ctx, b);
  if (!d.applicationId) fail('Choose an application', 400);
  if (
    !['STUDENT_CREDIT', 'STUDENT_DEPOSIT', 'UNIVERSITY_PAYABLE'].includes(
      b.liability,
    )
  )
    fail('Choose the liability being refunded', 400);
  const n = amount(b.amount),
    ccy = currency(b.currency);
  if (n > -(await balance(tx, ctx.tenantId, b.liability, ccy, d)) ||
      n > -(await balance(tx, ctx.tenantId, b.liability, ccy, d, b.effectiveAt)))
    fail('Refund exceeds available liability', 409);
  return post(
    tx,
    ctx,
    posting(b),
    pair(b.liability, await cashAccount(tx, ctx, b.accountId, ccy), n, d),
  );
};
commands.OWNER_WITHDRAWAL = async (tx, ctx, b) => {
  await evidence(tx, ctx, b.evidenceId);
  return post(
    tx,
    ctx,
    posting(b),
    pair(
      'OWNER_DRAWINGS',
      await cashAccount(tx, ctx, b.accountId, currency(b.currency)),
      amount(b.amount),
    ),
  );
};
async function execute(actor, tenantId, key, kind, body, db) {
  if (!Object.hasOwn(commands, kind)) fail('Unknown finance action', 400);
  return C.operation(
    actor,
    tenantId,
    key,
    kind,
    body,
    (tx, ctx) => commands[kind](tx, ctx, body),
    db,
  );
}
module.exports = { execute, commands };
require('./controls').install(commands, C);
commands.REVERSE_ALLOCATION = async (tx, ctx, b) => {
  const item = await owned(
    tx,
    'companyReceiptAllocation',
    ctx.tenantId,
    b.allocationId,
  );
  if (cents(item.amount) <= 0n) fail('Select an original allocation', 400);
  const originalPosting = await tx.financeJournal.findUnique({ where: { tenantId_sourceKey: { tenantId: ctx.tenantId, sourceKey: item.operationKey } } });
  if (!originalPosting) fail('Reconcile the original allocation journal before reversing', 409);
  if (C.asOfDate(b.effectiveAt) < originalPosting.effectiveAt) fail('An allocation reversal cannot precede its original posting', 400);
  await evidence(tx, ctx, b.evidenceId);
  const key = `allocation-reverse:${item.id}`;
  if (
    await tx.companyReceiptAllocation.count({
      where: { tenantId: ctx.tenantId, operationKey: key },
    })
  )
    fail('Allocation already reversed', 409);
  const receipt = await owned(
      tx,
      'companyReceipt',
      ctx.tenantId,
      item.receiptId,
    ),
    claimLine = await owned(
      tx,
      'companyCommissionClaimLine',
      ctx.tenantId,
      item.claimLineId,
    ),
    row = await component(tx, ctx, claimLine.componentId);
  await tx.companyReceiptAllocation.create({
    data: {
      tenantId: ctx.tenantId,
      receiptId: item.receiptId,
      claimId: item.claimId,
      claimLineId: item.claimLineId,
      amount: decimal(-cents(item.amount)),
      operationKey: key,
    },
  });
  return post(
    tx,
    ctx,
    posting(b, receipt),
    pair('COMMISSION_RECEIVABLE', 'UNALLOCATED_RECEIPTS', cents(item.amount), {
      ...dims(row),
      receiptId: receipt.id,
      claimId: item.claimId,
    }),
  );
};
commands.REVERSE_JOURNAL = async (tx, ctx, b) => {
  const original = await owned(tx, 'financeJournal', ctx.tenantId, b.journalId);
  if (C.asOfDate(b.effectiveAt) < original.effectiveAt)
    fail('A reversal cannot precede the original posting date', 400);
  await evidence(tx, ctx, b.evidenceId);
  if (
    ![
      'PAY_EXPENSE',
      'APPROVE_EXPENSE',
      'TRANSFER',
      'OPENING_BALANCE',
      'CAPITAL_RECEIPT',
      'LOAN_RECEIPT',
      'UNIVERSITY_RECEIPT',
    ].includes(original.kind)
  )
    fail('Use the source-specific credit, refund or allocation reversal', 409);
  if (await tx.financeJournal.count({ where: { reversalOfId: original.id } }))
    fail('Journal already reversed', 409);
  const lines = await tx.financeJournalLine.findMany({
    where: { journalId: original.id, tenantId: ctx.tenantId },
  });
  const expenseId = lines.find((l) => l.expenseId)?.expenseId;
  if (original.kind === 'APPROVE_EXPENSE' && expenseId) {
    const expense = await owned(tx, 'companyExpense', ctx.tenantId, expenseId);
    const payable = -(await balance(
      tx,
      ctx.tenantId,
      expensePayable(expense),
      expense.currency,
      { expenseId },
    ));
    if (payable !== cents(expense.amount))
      fail('Reverse payments before reversing expense recognition', 409);
    await tx.companyExpense.update({
      where: { id: expenseId },
      data: { status: 'REVERSED' },
    });
  }
  if (original.kind === 'UNIVERSITY_RECEIPT') {
    const receiptId = lines.find((l) => l.receiptId)?.receiptId;
    const total = lines
      .filter((l) => l.account === 'UNALLOCATED_RECEIPTS')
      .reduce((n, l) => n + cents(l.credit), 0n);
    if (
      total !==
      -(await balance(
        tx,
        ctx.tenantId,
        'UNALLOCATED_RECEIPTS',
        original.currency,
        { receiptId },
      ))
    )
      fail('Reverse receipt allocations first', 409);
  }
  const journal = await post(
    tx,
    ctx,
    { ...posting(b, original), reversalOfId: original.id },
    lines.map((l) =>
      line(l.account, cents(l.credit), cents(l.debit), {
        applicationId: l.applicationId,
        universityId: l.universityId,
        componentId: l.componentId,
        claimId: l.claimId,
        expenseId: l.expenseId,
        receiptId: l.receiptId,
      }),
    ),
  );
  if (original.kind === 'PAY_EXPENSE' && expenseId) {
    const expense = await owned(tx, 'companyExpense', ctx.tenantId, expenseId);
    const remainingPayable = -(await balance(
      tx,
      ctx.tenantId,
      expensePayable(expense),
      expense.currency,
      { expenseId },
    ));
    await tx.companyExpense.update({
      where: { id: expenseId },
      data: {
        status:
          remainingPayable === cents(expense.amount)
            ? 'APPROVED'
            : 'PARTIALLY_PAID',
      },
    });
    if (
      expense.sourceKey &&
      ['AGENT', 'STAFF'].includes(expense.classification)
    )
      await tx[
        expense.classification === 'AGENT'
          ? 'agentCommission'
          : 'staffIncentive'
      ].update({
        where: { id: expense.sourceKey.split(':')[1] },
        data: {
          status:
            remainingPayable === cents(expense.amount)
              ? 'APPROVED'
              : 'SCHEDULED',
          paidAt: null,
        },
      });
  }
  return journal;
};
commands.REVERSE_STUDENT_PAYMENT = async (tx, ctx, b) => {
  C.scope(ctx.actor, ctx.tenantId);
  const service = b.paymentType === 'SECTION_TRANSACTION' ? 'studentPayment.service'
    : b.paymentType === 'EMGS_TRANSACTION' ? 'emgsPayment.service' : null;
  if (!service) fail('Choose the student payment source', 400);
  await owned(tx, b.paymentType === 'SECTION_TRANSACTION' ? 'paymentSectionTransaction' : 'emgsPaymentTransaction', ctx.tenantId, b.transactionId);
  return require(`../../payments/${service}`).reverse(b.transactionId, ctx.tenantId, ctx.actor.id, b, { tx, reviewContext: ctx });
};
commands.VERIFY_STUDENT_PAYMENT = async (tx, ctx, b) => {
  C.scope(ctx.actor, ctx.tenantId);
  const service = b.paymentType === 'SECTION_TRANSACTION' ? 'studentPayment.service'
    : b.paymentType === 'EMGS_TRANSACTION' ? 'emgsPayment.service' : null;
  if (!service) fail('Choose the student payment source', 400);
  await owned(tx, b.paymentType === 'SECTION_TRANSACTION' ? 'paymentSectionTransaction' : 'emgsPaymentTransaction', ctx.tenantId, b.transactionId);
  const verifierId = ctx.approval?.reviewedById || ctx.actor.id;
  return require(`../../payments/${service}`).verify(b.transactionId, ctx.tenantId, verifierId, b.input || {}, { tx, reviewContext: ctx });
};
commands.CHANGE_ENTITLEMENT = async (tx, ctx, b) => {
  C.scope(ctx.actor, ctx.tenantId);
  if (!['AGENT', 'STAFF'].includes(b.recipientType)) fail('Choose an entitlement recipient type', 400);
  await owned(tx, b.recipientType === 'STAFF' ? 'staffIncentive' : 'agentCommission', ctx.tenantId, b.entitlementId);
  return require('../entitlements').change(ctx.actor, ctx.tenantId, b.entitlementId, b, { tx, reviewContext: ctx });
};
commands.POST_LEGACY_MOVEMENT = async (tx, ctx, b) => {
  C.scope(ctx.actor, ctx.tenantId);
  return require('../finance.service').movement(ctx.actor, ctx.tenantId, b, { tx, reviewContext: ctx });
};
commands.RECORD_LEGACY_REVENUE = async (tx, ctx, b) => {
  C.scope(ctx.actor, ctx.tenantId);
  return require('../../revenue/revenue.service').recordRevenue({ tenantId: ctx.tenantId, actorId: ctx.actor.id,
    actorRole: ctx.actor.role, sourceType: b.sourceType, sourceId: b.sourceId, input: b.input || {} }, { tx, reviewContext: ctx });
};
commands.ADJUST_LEGACY_REVENUE = async (tx, ctx, b) => {
  C.scope(ctx.actor, ctx.tenantId);
  await owned(tx, 'revenueEntry', ctx.tenantId, b.revenueEntryId);
  return require('../../revenue/revenue.service').adjustEntry(ctx.tenantId, ctx.actor.id, ctx.actor.role,
    b.revenueEntryId, b.input || {}, { tx, reviewContext: ctx });
};
