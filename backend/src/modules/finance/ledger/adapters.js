const C = require('./core');
const { cents, decimal, pair, line, post, hash } = C;
const sourceHash = (row) =>
  hash({
    amount: String(row.amount || row.amountReceived),
    currency: row.currency,
    status: row.status,
    paymentDate: row.paymentDate?.toISOString?.() || null,
    destinationAccountId: row.destinationAccountId || null,
    applicationId: row.applicationId || null,
    paymentSectionId: row.paymentSectionId || null,
    emgsFeeItemId: row.emgsFeeItemId || null,
  });
async function mapping(tx, row, type, status, explanation, journalId) {
  return tx.financeLegacyMapping.upsert({
    where: {
      tenantId_sourceType_sourceId: {
        tenantId: row.tenantId,
        sourceType: type,
        sourceId: row.id,
      },
    },
    create: {
      tenantId: row.tenantId,
      sourceType: type,
      sourceId: row.id,
      sourceHash: sourceHash(row),
      status,
      explanation,
      journalId,
    },
    update: {
      status,
      explanation,
      sourceHash: sourceHash(row),
      ...(journalId ? { journalId } : {}),
    },
  });
}
async function collect(tx, row, type, actorId, credit = '0', reviewContext = {}) {
  if (!['MYR', 'BDT'].includes(row.currency)) {
    await mapping(
      tx,
      row,
      type,
      'EXCEPTION',
      'Currency requires an explicitly configured minor-unit policy before company posting. Verified source remains preserved.',
    );
    return null;
  }
  const sourceKey = `${type}:${row.id}:verified`;
  const existing = await tx.financeJournal.findUnique({
    where: { tenantId_sourceKey: { tenantId: row.tenantId, sourceKey } },
  });
  if (existing) return existing;
  if (row.destinationType !== 'TENANT_ACCOUNT') {
    await mapping(
      tx,
      row,
      type,
      'THIRD_PARTY',
      'Verified third-party payment settles student fees; no company cash.',
    );
    return null;
  }
  if (!row.destinationAccountId || !row.paymentDate) {
    await mapping(
      tx,
      row,
      type,
      'EXCEPTION',
      'Missing destination account or actual payment date.',
    );
    return null;
  }
  const destination = await tx.paymentDestinationAccount.findFirst({
    where: { id: row.destinationAccountId, tenantId: row.tenantId },
  });
  if (!destination) {
    await mapping(
      tx,
      row,
      type,
      'EXCEPTION',
      'Destination account requires reconciliation.',
    );
    return null;
  }
  const account = await tx.companyCashAccount.upsert({
    where: { destinationAccountId: destination.id },
    create: {
      tenantId: row.tenantId,
      name: `Collections · ${destination.id}`,
      currency: row.currency,
      destinationAccountId: destination.id,
    },
    update: {},
  });
  const app = await tx.application.findFirst({
    where: { id: row.applicationId, tenantId: row.tenantId },
  });
  if (!app) {
    await mapping(tx, row, type, 'EXCEPTION', 'Application unavailable.');
    return null;
  }
  const d = { applicationId: app.id, universityId: app.universityId },
    n = cents(row.amount),
    extra = cents(credit),
    entries = [line(`CASH:${account.id}`, n, 0n, d)];
  if (n > extra) entries.push(line('UNIVERSITY_PAYABLE', 0n, n - extra, d));
  if (extra > 0n) entries.push(line('STUDENT_CREDIT', 0n, extra, d));
  const ctx = {
    ...reviewContext,
    tenantId: row.tenantId,
    actor: { id: reviewContext.actor?.id || row.submittedByUserId || actorId },
    sourceReview: { requestedById: row.submittedByUserId, reviewedById: reviewContext.approval?.reviewedById || actorId },
    key: sourceKey,
    kind: 'STUDENT_COLLECTION',
  };
  const journal = await post(
    tx,
    ctx,
    {
      currency: row.currency,
      effectiveAt: row.paymentDate,
      reference: row.transactionReference || row.id,
      reason:
        'Verified student funds held for remittance; fee settlement remains in its source allocation ledger.',
    },
    entries,
  );
  await mapping(
    tx,
    row,
    type,
    'POSTED',
    'Canonical verified collection; not income.',
    journal.id,
  );
  return journal;
}
async function reverseCollection(tx, row, type, actorId, reason, reviewContext = {}) {
  if (row.destinationType !== 'TENANT_ACCOUNT')
    return mapping(tx, row, type, 'THIRD_PARTY', 'Reversed third-party verification; the student obligation reopens without company cash or income.');
  const journal = await tx.financeJournal.findUnique({
    where: {
      tenantId_sourceKey: {
        tenantId: row.tenantId,
        sourceKey: `${type}:${row.id}:verified`,
      },
    },
    include: { lines: true },
  });
  if (!journal)
    return mapping(
      tx,
      row,
      type,
      'EXCEPTION',
      'Historical reversed payment needs cash/liability reconciliation.',
    );
  const ctx = {
    ...reviewContext,
    tenantId: row.tenantId,
    actor: { id: actorId },
    key: `${type}:${row.id}:reversed`,
    kind: 'STUDENT_COLLECTION_REVERSAL',
  };
  return post(
    tx,
    ctx,
    {
      currency: journal.currency,
      effectiveAt: new Date(),
      reference: row.id,
      reason,
      reversalOfId: journal.id,
    },
    journal.lines.map((l) =>
      line(l.account, cents(l.credit), cents(l.debit), {
        applicationId: l.applicationId,
        universityId: l.universityId,
      }),
    ),
  );
}
async function revenue(tx, row, actorId, previous, reviewContext = {}) {
  const ctx = {
      ...reviewContext,
      tenantId: row.tenantId,
      actor: { id: actorId },
      key: `RevenueEntry:${row.id}`,
      kind: 'LEGACY_REVENUE_RECOGNITION',
    },
    d = { applicationId: row.applicationId, universityId: row.universityId };
  if (row.status === 'PENDING') {
    await mapping(
      tx,
      row,
      'RevenueEntry',
      'FORECAST',
      'Pending is not recognized income.',
    );
    return;
  }
  const existing = await tx.financeJournal.findUnique({
    where: {
      tenantId_sourceKey: { tenantId: row.tenantId, sourceKey: ctx.key },
    },
  });
  if (previous && existing && await tx.financeJournal.count({where:{tenantId:row.tenantId,kind:'LINK_RETAINED_INCOME',reference:existing.id}})) C.fail('This income is linked to commission components. Use their credit or clawback action to preserve the reconciliation.',409);
  if (!existing) {
    if (['CANCELLED', 'REFUNDED'].includes(row.status) && !previous) {
      await mapping(
        tx,
        row,
        'RevenueEntry',
        'EXCEPTION',
        'Historical cancellation/refund requires original recognition and reversal evidence.',
      );
      return;
    }
    const income = cents(row.amountReceived) - cents(row.universityPayable);
    const collection = await tx.financeJournal.findUnique({
      where: {
        tenantId_sourceKey: {
          tenantId: row.tenantId,
          sourceKey: `${row.sourceType}:${row.sourceId}:verified`,
        },
      },
    });
    if (!collection) {
      await mapping(
        tx,
        row,
        'RevenueEntry',
        'EXCEPTION',
        'Reconcile source cash and student-funds liability before recognizing historical retained income.',
      );
      return;
    }
    const payable = -(await C.balance(
      tx,
      row.tenantId,
      'UNIVERSITY_PAYABLE',
      row.currency,
      d,
    ));
    if (income < 0n || income > payable) {
      await mapping(
        tx,
        row,
        'RevenueEntry',
        'EXCEPTION',
        'Retained income does not reconcile with available student-funds liability.',
      );
      return;
    }
    const entries = [];
    if (income > 0n)
      entries.push(...pair('UNIVERSITY_PAYABLE', 'REVENUE_FEE', income, d));
    if (cents(row.directCost) > 0n)
      entries.push(
        ...pair('DIRECT_COST', 'EXPENSE_PAYABLE', cents(row.directCost), d),
      );
    if (cents(row.otherExpense) > 0n)
      entries.push(
        ...pair(
          'OPERATING_EXPENSE',
          'EXPENSE_PAYABLE',
          cents(row.otherExpense),
          d,
        ),
      );
    if (entries.length) {
      const journal = await post(
        tx,
        ctx,
        {
          currency: row.currency,
          effectiveAt: row.revenueDate,
          reference: row.id,
          reason:
            'Explicit legacy income allocation; direct costs remain separate.',
        },
        entries,
      );
      await mapping(
        tx,
        row,
        'RevenueEntry',
        'POSTED',
        'Linked once to the canonical journal.',
        journal.id,
      );
    }
  }
  const refund =
    cents(row.refundAmount) - (previous ? cents(previous.refundAmount) : 0n);
  if (refund !== 0n) {
    await post(
      tx,
      {
        ...ctx,
        key: `RevenueEntry:${row.id}:refund:${row.refundAmount}`,
        kind: 'REVENUE_CREDIT',
      },
      {
        currency: row.currency,
        effectiveAt: new Date(),
        reference: row.id,
        reason: 'Audited change in cumulative company income refund.',
      },
      refund > 0n
        ? pair('REVENUE_FEE', 'STUDENT_CREDIT', refund, d)
        : pair('STUDENT_CREDIT', 'REVENUE_FEE', -refund, d),
    );
  }
  const expense = previous
    ? cents(row.otherExpense) - cents(previous.otherExpense)
    : 0n;
  if (expense !== 0n)
    await post(
      tx,
      {
        ...ctx,
        key: `RevenueEntry:${row.id}:expense:${row.otherExpense}`,
        kind: 'EXPENSE_ADJUSTMENT',
      },
      {
        currency: row.currency,
        effectiveAt: new Date(),
        reference: row.id,
        reason: 'Audited expense adjustment.',
      },
      expense > 0n
        ? pair('OPERATING_EXPENSE', 'EXPENSE_PAYABLE', expense, d)
        : pair('EXPENSE_PAYABLE', 'OPERATING_EXPENSE', -expense, d),
    );
}
module.exports = { collect, reverseCollection, revenue, mapping, sourceHash };
async function entitlement(tx, row, type, actorId, reviewContext = {}) {
  const sourceKey = `${type}:${row.id}`;
  const old = await tx.companyExpense.findUnique({ where: { sourceKey } });
  if (old) return old;
  const n =
    type === 'AgentCommission'
      ? cents(row.agentCommission) + cents(row.bonusAmount)
      : cents(row.incentiveAmount);
  if (n <= 0n) return null;
  const evidenceId = row.calculationSnapshot?.evidenceDocumentId;
  if (!evidenceId) {
    await mapping(
      tx,
      { ...row, amount: decimal(n) },
      type,
      'EXCEPTION',
      'Approved historical payout needs evidence and incurred-date reconciliation.',
    );
    return null;
  }
  const expense = await tx.companyExpense.create({
    data: {
      tenantId: row.tenantId,
      applicationId: row.applicationId,
      universityId: row.universityId,
      currency: row.currency,
      amount: decimal(n),
      classification: type === 'AgentCommission' ? 'AGENT' : 'STAFF',
      category:
        type === 'AgentCommission' ? 'Agent commission' : 'Staff incentive',
      payee: row.agentId || row.staffUserId,
      incurredAt: new Date(),
      dueDate: new Date(),
      evidenceId,
      status: 'APPROVED',
      sourceKey,
      policySnapshot: {
        calculation: row.calculationSnapshot,
        attribution: row.attributionSnapshot,
      },
      createdById: actorId,
    },
  });
  await post(
    tx,
    {
      ...reviewContext,
      tenantId: row.tenantId,
      actor: { id: actorId },
      key: sourceKey,
      kind: 'ENTITLEMENT_RECOGNITION',
    },
    {
      currency: row.currency,
      effectiveAt: expense.incurredAt,
      reference: row.id,
      reason: 'Approved earning expense; payment will settle the payable.',
      evidenceId,
    },
    pair(
      'DIRECT_COST',
      type === 'AgentCommission' ? 'AGENT_PAYABLE' : 'STAFF_PAYABLE',
      n,
      {
        applicationId: row.applicationId,
        universityId: row.universityId,
        expenseId: expense.id,
      },
    ),
  );
  return expense;
}
async function movement(tx, row, body, actor, reviewContext = {}) {
  const ctx = {
    ...reviewContext,
    tenantId: row.tenantId,
    actor,
    key: `FinanceMovement:${row.id}`,
    kind: row.kind,
  };
  const app = row.applicationId
    ? await tx.application.findFirst({
        where: { id: row.applicationId, tenantId: row.tenantId },
      })
    : null;
  const d = {
    applicationId: row.applicationId,
    universityId: app?.universityId,
  };
  if (
    [
      'REVERSAL',
      'COMMISSION_PAYOUT_REVERSAL',
      'INCENTIVE_PAYOUT_REVERSAL',
    ].includes(row.kind)
  ) {
    const original = row.reversesMovementId
      ? await tx.financeMovement.findFirst({
          where: { id: row.reversesMovementId, tenantId: row.tenantId },
        })
      : await tx.financeMovement.findFirst({
          where: {
            tenantId: row.tenantId,
            entitlementId: row.entitlementId,
            kind: row.kind.replace('_REVERSAL', ''),
          },
        });
    const journal = original
      ? await tx.financeJournal.findUnique({
          where: {
            tenantId_sourceKey: {
              tenantId: row.tenantId,
              sourceKey: `FinanceMovement:${original.id}`,
            },
          },
          include: { lines: true },
        })
      : null;
    if (!journal)
      C.fail('Reconcile the original journal before reversing', 409);
    if (C.asOfDate(body.occurredAt) < journal.effectiveAt)
      C.fail('A movement reversal cannot precede its original posting date', 400);
    return post(
      tx,
      ctx,
      {
        currency: row.currency,
        effectiveAt: row.occurredAt,
        reference: row.reference,
        reason: row.reason,
        reversalOfId: journal.id,
        evidenceId: row.evidenceDocumentId,
      },
      journal.lines.map((l) =>
        line(l.account, cents(l.credit), cents(l.debit), {
          applicationId: l.applicationId,
          universityId: l.universityId,
          expenseId: l.expenseId,
        }),
      ),
    );
  }
  if (row.kind === 'EARNED_UNIVERSITY_COMMISSION')
    C.fail(
      'Recognize a contracted commission component in University commissions',
      422,
    );
  const cash = await C.cashAccount(tx, ctx, body.accountId, row.currency),
    n = cents(row.amount);
  let debit, credit;
  if (row.kind === 'EXPENSE') {
    debit = app ? 'DIRECT_COST' : 'OPERATING_EXPENSE';
    credit = cash;
  }
  if (
    row.kind === 'UNIVERSITY_SETTLEMENT' ||
    row.kind === 'STUDENT_FUNDS_REFUND'
  ) {
    debit = 'UNIVERSITY_PAYABLE';
    credit = cash;
    if (n > -(await C.balance(tx, row.tenantId, debit, row.currency, d)) ||
        n > -(await C.balance(tx, row.tenantId, debit, row.currency, d, body.occurredAt)))
      C.fail('Payment exceeds funds held for this application', 409);
  }
  if (row.kind === 'COMPANY_INCOME_RECEIPT') {
    debit = cash;
    credit = 'UNALLOCATED_RECEIPTS';
  }
  if (row.kind === 'REFUND') {
    C.fail(
      'Use an income credit or student-funds refund with its liability classification',
      422,
    );
  }
  if (row.kind === 'COMMISSION_PAYOUT' || row.kind === 'INCENTIVE_PAYOUT') {
    const expense = await tx.companyExpense.findUnique({
      where: {
        sourceKey: `${row.kind === 'COMMISSION_PAYOUT' ? 'AgentCommission' : 'StaffIncentive'}:${row.entitlementId}`,
      },
    });
    if (!expense)
      C.fail('Approve and reconcile this entitlement before paying', 422);
    d.expenseId = expense.id;
    debit =
      row.kind === 'COMMISSION_PAYOUT' ? 'AGENT_PAYABLE' : 'STAFF_PAYABLE';
    credit = cash;
    if (
      n >
      -(await C.balance(tx, row.tenantId, debit, row.currency, {
        expenseId: expense.id,
      }))
    )
      C.fail('Payout exceeds remaining payable', 409);
    await tx.companyExpense.update({
      where: { id: expense.id },
      data: { status: 'PAID' },
    });
  }
  if (!debit || !credit) C.fail('Use the corresponding finance action', 422);
  return post(
    tx,
    ctx,
    {
      currency: row.currency,
      effectiveAt: row.occurredAt,
      reference: row.reference,
      reason: row.reason,
      evidenceId: row.evidenceDocumentId,
    },
    pair(debit, credit, n, d),
  );
}
module.exports.entitlement = entitlement;
module.exports.movement = movement;
