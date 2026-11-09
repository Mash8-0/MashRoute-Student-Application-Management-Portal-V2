// Extensions of the existing Invoice model, numbering and PDF service. No synthetic student/payment records.
const C = require('../finance/ledger/core');
const { randomUUID } = require('node:crypto');
async function create(actor, tenantId, key, body) {
  return C.operation(
    actor,
    tenantId,
    key,
    'FINANCIAL_DOCUMENT',
    body,
    async (tx, ctx) => {
      let claim = null,
        journal = null,
        recipient = {},
        items = [],
        currency,
        reference;
      if (body.claimId) {
        claim = await C.owned(
          tx,
          'companyCommissionClaim',
          tenantId,
          body.claimId,
        );
        if (['DRAFT', 'CANCELLED'].includes(claim.status))
          C.fail('Submit the claim before issuing its invoice', 409);
        const existing = await tx.invoice.findFirst({
          where: { tenantId, claimId: claim.id },
        });
        if (existing) return existing;
        const university = await C.access.university(
          actor,
          tenantId,
          claim.universityId,
          { db: tx },
        );
        recipient = {
          name: university.name,
          address: university.address || '',
          type: 'UNIVERSITY',
        };
        const lines = await tx.companyCommissionClaimLine.findMany({
          where: { tenantId, claimId: claim.id },
        });
        for (const row of lines) {
          const app = await C.access.application(
            actor,
            tenantId,
            row.applicationId,
            tx,
          );
          items.push({
            description: `${app.referenceNo} · ${row.snapshot.term?.label || 'Contract commission'} · ${row.snapshot.programme || app.program}`,
            quantity: '1.00',
            unitPrice: String(row.amount),
            amount: String(row.amount),
          });
        }
        currency = claim.currency;
        reference = claim.reference;
      } else {
        journal = await C.owned(tx, 'financeJournal', tenantId, body.journalId);
        if (
          !['RECEIPT', 'CREDIT_NOTE', 'DEBIT_NOTE'].includes(body.documentType)
        )
          C.fail('Choose receipt, credit note or debit note', 400);
        const existing = await tx.invoice.findFirst({
          where: {
            tenantId,
            sourceJournalId: journal.id,
            invoiceType: body.documentType,
          },
        });
        if (existing) return existing;
        const rows = await tx.financeJournalLine.findMany({
          where: { tenantId, journalId: journal.id },
        });
        if (
          body.documentType === 'RECEIPT' &&
          !rows.some(
            (r) => r.account.startsWith('CASH:') && C.cents(r.debit) > 0n,
          )
        )
          C.fail('A receipt requires a verified cash receipt journal', 409);
        if (
          body.documentType === 'CREDIT_NOTE' &&
          !rows.some(
            (r) => r.account.startsWith('REVENUE') && C.cents(r.debit) > 0n,
          )
        )
          C.fail('Credit note requires a posted income credit', 409);
        if (
          body.documentType === 'DEBIT_NOTE' &&
          !rows.some(
            (r) => r.account.startsWith('REVENUE') && C.cents(r.credit) > 0n,
          )
        )
          C.fail('Debit note requires a posted income charge', 409);
        const n = rows.reduce((n, r) => n + C.cents(r.debit), 0n);
        items = [
          {
            description: journal.reason,
            quantity: '1.00',
            unitPrice: C.decimal(n),
            amount: C.decimal(n),
          },
        ];
        currency = journal.currency;
        reference = journal.reference;
        recipient = {
          name: C.text(body.recipientName, 'Recipient name'),
          type: 'COUNTERPARTY',
        };
      }
      const total = C.decimal(
        items.reduce((n, r) => n + C.cents(r.amount), 0n),
      );
      const tenant = await tx.tenant.findUnique({ where: { id: tenantId } });
      let bank = null;
      if (body.destinationAccountId) {
        const account = await tx.paymentDestinationAccount.findFirst({
          where: {
            id: body.destinationAccountId,
            tenantId,
            accountType: 'TENANT_ACCOUNT',
            currency,
            isActive: true,
          },
        });
        if (!account) C.fail('Choose a matching company bank account', 400);
        bank = require('../payments/emgsPayment.service').snapshot(account);
      }
      const row = await tx.invoice.create({
        data: {
          id: randomUUID(),
          tenantId,
          billToType: claim ? 'UNIVERSITY' : 'COUNTERPARTY',
          billToSnapshot: recipient,
          claimId: claim?.id || null,
          sourceJournalId: journal?.id || null,
          invoiceType: claim ? 'COMMISSION_CLAIM' : body.documentType,
          amount: total,
          subtotal: total,
          grandTotal: total,
          currency,
          referenceNo: reference,
          status: 'DRAFT',
          issueDate: C.date(body.effectiveAt),
          dueDate: claim?.dueDate || C.date(body.effectiveAt),
          notes: body.terms || null,
          paymentAccountSnapshot: bank || undefined,
          createdById: actor.id,
          updatedAt: new Date(),
          tenantName: tenant.name,
          InvoiceItem: {
            create: items.map((r, i) => ({
              ...r,
              id: randomUUID(),
              sortOrder: i,
              updatedAt: new Date(),
            })),
          },
        },
      });
      await tx.invoiceAuditLog.create({
        data: {
          id: randomUUID(),
          tenantId,
          userId: actor.id,
          entityType: 'Invoice',
          entityId: row.id,
          action: 'DRAFT_CREATED',
          newValue: {
            billToType: row.billToType,
            claimId: row.claimId,
            sourceJournalId: row.sourceJournalId,
          },
        },
      });
      return row;
    },
  );
}
async function settlement(row, db = C.prisma) {
  if (!row.claimId) return null;
  const lines = await db.financeJournalLine.findMany({
    where: {
      tenantId: row.tenantId,
      claimId: row.claimId,
      account: 'COMMISSION_RECEIVABLE',
    },
  });
  const open = lines.reduce(
    (n, r) => n + C.cents(r.debit) - C.cents(r.credit),
    0n,
  );
  const paid = await db.companyReceiptAllocation.findMany({
    where: { tenantId: row.tenantId, claimId: row.claimId },
  });
  const credits = await db.financeJournalLine.findMany({
    where: {
      tenantId: row.tenantId,
      claimId: row.claimId,
      account: 'REVENUE_COMMISSION',
    },
  });
  return {
    creditAmount: C.decimal(
      credits.reduce((n, r) => n + C.cents(r.debit) - C.cents(r.credit), 0n),
    ),
    amountPaid: C.decimal(paid.reduce((n, r) => n + C.cents(r.amount), 0n)),
    outstanding: C.decimal(open > 0n ? open : 0n),
    collectionStatus:
      open <= 0n
        ? 'SETTLED'
        : row.dueDate < new Date()
          ? 'OVERDUE'
          : paid.length
            ? 'PARTIALLY_PAID'
            : 'UNPAID',
  };
}
module.exports = { create, settlement };
