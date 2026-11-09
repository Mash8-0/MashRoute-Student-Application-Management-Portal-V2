const C = require('../finance/ledger/core');
const accounts = [
  'COMMISSION_CONDITIONAL',
  'COMMISSION_UNBILLED',
  'COMMISSION_RECEIVABLE',
  'UNIVERSITY_PAYABLE',
  'DEFERRED_COMMISSION',
  'UNALLOCATED_RECEIPTS',
];
async function statement(
  actor,
  tenantId,
  universityId,
  filters = {},
  db = C.prisma,
) {
  C.scope(actor, tenantId);
  const university = await C.access.university(actor, tenantId, universityId, {
    db,
  });
  const currency = C.currency(filters.currency || 'MYR');
  const { from, to } = require('../finance/ledger/reports').period(filters);
  const lines = await db.financeJournalLine.findMany({
    where: {
      tenantId,
      universityId,
      account: { in: accounts },
      journal: { currency, effectiveAt: { lte: to } },
    },
    include: { journal: true },
    orderBy: [{ journal: { effectiveAt: 'asc' } }, { id: 'asc' }],
  });
  const running = Object.fromEntries(accounts.map((account) => [account, 0n])),
    opening = { ...running },
    rows = [];
  for (const line of lines) {
    running[line.account] += C.cents(line.debit) - C.cents(line.credit);
    if (from && line.journal.effectiveAt < from) {
      opening[line.account] = running[line.account];
      continue;
    }
    rows.push({
      date: line.journal.effectiveAt,
      reference: line.journal.reference,
      journalId: line.journalId,
      account: line.account,
      description: line.journal.reason,
      debit: String(line.debit),
      credit: String(line.credit),
      balance: C.decimal(running[line.account]),
    });
  }
  const tenant = await db.tenant.findUnique({ where: { id: tenantId } });
  return {
    universityId,
    universityName: university.name,
    currency,
    from,
    to,
    openingBalances: Object.fromEntries(
      Object.entries(opening).map(([k, v]) => [k, C.decimal(v)]),
    ),
    closingBalances: Object.fromEntries(
      Object.entries(running).map(([k, v]) => [k, C.decimal(v)]),
    ),
    rows,
    issuer: { name: tenant.name, address: tenant.address, email: tenant.email },
    policy:
      'Each account has its own running balance. Negative liability balances are funds owed or held; they are not netted against commission receivables.',
  };
}
async function pdf(data) {
  return require('../../services/invoicePdf').generateInvoicePdf({
    invoice: {
      id: data.universityId,
      invoiceNo: `STATEMENT-${data.currency}`,
      invoiceType: 'STATEMENT',
      status: 'ISSUED',
      billToSnapshot: { name: data.universityName },
      currency: data.currency,
      issueDate: data.to,
      notes: [
        data.policy,
        ...Object.entries(data.closingBalances).map(
          ([key, value]) =>
            `${key.replaceAll('_', ' ')}: ${data.currency} ${value}`,
        ),
      ].join('\n'),
      items: data.rows.map((row) => ({
        description: `${new Date(row.date).toLocaleDateString('en-GB', { timeZone: 'Asia/Kuala_Lumpur' })} · ${row.reference}\n${row.account.replaceAll('_', ' ')} · ${row.description}`,
        quantity: row.debit,
        unitPrice: row.credit,
        amount: row.balance,
      })),
      subtotal: '0',
      grandTotal: '0',
    },
    tenant: data.issuer,
  });
}
module.exports = { statement, pdf };
