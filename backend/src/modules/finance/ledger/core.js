const crypto = require('node:crypto');
const prisma = require('../../../config/database');
const access = require('../../../security/access');
const {
  toCents: cents,
  fromCents: decimal,
} = require('../../revenue/revenue.money');
const fail = access.fail;
const currencies = ['MYR', 'BDT'];
const accounts = [
  'COMMISSION_UNBILLED',
  'COMMISSION_CONDITIONAL',
  'COMMISSION_RECEIVABLE',
  'UNIVERSITY_PAYABLE',
  'STUDENT_CREDIT',
  'STUDENT_DEPOSIT',
  'DEFERRED_COMMISSION',
  'UNALLOCATED_RECEIPTS',
  'REVENUE_COMMISSION',
  'REVENUE_FEE',
  'DIRECT_COST',
  'OPERATING_EXPENSE',
  'EXPENSE_PAYABLE',
  'AGENT_PAYABLE',
  'STAFF_PAYABLE',
  'OWNER_CAPITAL',
  'OWNER_DRAWINGS',
  'LOAN',
  'OPENING_EQUITY',
  'WITHHOLDING_RECOVERABLE',
];
function amount(value, allowZero = false) {
  const result = cents(value);
  if (result < 0n || (!allowZero && result === 0n))
    fail('Amount must be positive', 400);
  return result;
}
function currency(value) {
  if (!currencies.includes(value))
    fail('Choose MYR or BDT; currencies are reported separately', 400);
  return value;
}
function date(value, name = 'date') {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    const day = value.slice(0, 10), [year, month, dateOfMonth] = day.split('-').map(Number);
    if (new Date(Date.UTC(year, month - 1, dateOfMonth)).toISOString().slice(0, 10) !== day)
      fail(`Valid ${name} required`, 400);
  }
  const parsed = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? `${value}T00:00:00+08:00` : value,
  );
  if (Number.isNaN(parsed.getTime())) fail(`Valid ${name} required`, 400);
  return parsed;
}
// Forms supply accounting days, while imported/source records may have times.
// Compare a day against the full Kuala Lumpur day; explicit timestamps stay exact.
function asOfDate(value) {
  const parsed = date(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value || '')) parsed.setTime(parsed.getTime() + 86400000 - 1);
  return parsed;
}
function text(value, name = 'reference') {
  if (typeof value !== 'string' || !value.trim() || value.length > 1000)
    fail(`${name} is required`, 400);
  return value.trim();
}
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((k) => [k, canonical(value[k])]),
    );
  return value;
}
const hash = (value) =>
  crypto
    .createHash('sha256')
    .update(JSON.stringify(canonical(value)))
    .digest('hex');
function scope(actor, tenantId) {
  if (!access.admin(actor))
    fail('Company finance requires administrator permission', 403);
  access.tenantScope(actor, tenantId);
  if (!tenantId) fail('Select a tenant', 400);
  return tenantId;
}
async function operation(
  actor,
  tenantId,
  key,
  kind,
  payload,
  action,
  db = prisma,
) {
  const controls = require('./controls');
  await controls.authorize(actor, tenantId, controls.actionFor(kind), db);
  if (!/^[\w:.\/-]{8,160}$/.test(key || ''))
    fail('A stable operation ID is required', 400);
  const payloadHash = hash({ kind, payload });
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await db.$transaction(
        async (tx) => {
          // Serialize tenant financial mutations across API processes; exact balances are checked under this lock.
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`finance:${tenantId}`}))`;
          await controls.authorize(actor, tenantId, controls.actionFor(kind), tx);
          const existing = await tx.financeOperation.findUnique({
            where: { tenantId_key: { tenantId, key } },
          });
          if (existing) {
            if (existing.payloadHash !== payloadHash)
              fail('Operation ID already used with different content', 409);
            return existing.result;
          }
          const result = JSON.parse(
            JSON.stringify(await action(tx, { actor, tenantId, key, kind, payloadHash })),
          );
          await tx.financeOperation.create({
            data: {
              tenantId,
              key,
              kind,
              payloadHash,
              result,
              actorId: actor.id,
            },
          });
          return result;
        },
        { isolationLevel: 'Serializable', timeout: 20000 },
      );
    } catch (err) {
      if (!['P2034', 'P2002'].includes(err.code) || attempt === 3) throw err;
    }
  }
}
async function owned(tx, model, tenantId, id) {
  if (typeof id !== 'string' || !id.trim()) fail('A record ID is required', 400);
  const row = await tx[model].findFirst({ where: { id, tenantId } });
  if (!row) fail();
  return row;
}
async function evidence(tx, ctx, id) {
  text(id, 'Evidence');
  const row = await tx.financeEvidence.findFirst({
    where: { id, tenantId: ctx.tenantId },
  });
  if (!row) {
    await access.document(ctx.actor, ctx.tenantId, id, tx);
  }
  return id;
}
async function cashAccount(tx, ctx, id, ccy) {
  const row = await owned(tx, 'companyCashAccount', ctx.tenantId, id);
  if (!row.active || row.currency !== ccy)
    fail('Cash account is inactive or uses another currency', 400);
  return `CASH:${id}`;
}
async function balance(tx, tenantId, account, ccy, filters = {}, asOf) {
  const rows = await tx.financeJournalLine.findMany({
    where: { tenantId, account, ...filters, journal: { currency: ccy, ...(asOf ? { effectiveAt: { lte: asOfDate(asOf) } } : {}) } },
  });
  return rows.reduce(
    (sum, row) => sum + cents(row.debit) - cents(row.credit),
    0n,
  );
}
function line(account, debit, credit, dimensions = {}) {
  return {
    account,
    debit: decimal(debit),
    credit: decimal(credit),
    ...dimensions,
  };
}
function pair(debit, credit, value, dimensions = {}) {
  const n = typeof value === 'bigint' ? value : amount(value);
  return [line(debit, n, 0n, dimensions), line(credit, 0n, n, dimensions)];
}
async function post(tx, ctx, data, lines) {
  if (date(data.effectiveAt) > new Date())
    fail('A posted transaction needs an actual date, not a future date', 400);
  if (lines.length < 2) fail('A journal needs balanced lines', 400);
  let total = 0n;
  for (const row of lines) {
    const d = cents(row.debit),
      c = cents(row.credit);
    if (
      d < 0n ||
      c < 0n ||
      (!d && !c) ||
      (d && c) ||
      (!accounts.includes(row.account) && !/^CASH:[\w-]+$/.test(row.account))
    )
      fail('Invalid journal line', 400);
    total += d - c;
  }
  if (total !== 0n) fail('Journal is not balanced', 400);
  await require('./controls').beforePost(tx, ctx, { ...data, effectiveAt: date(data.effectiveAt), currency: currency(data.currency) }, lines);
  return tx.financeJournal.create({
    data: {
      tenantId: ctx.tenantId,
      sourceKey: data.sourceKey || ctx.key,
      kind: data.kind || ctx.kind,
      currency: currency(data.currency),
      effectiveAt: date(data.effectiveAt),
      actorId: ctx.actor.id,
      approvedById: ctx.approval?.reviewedById || ctx.sourceReview?.reviewedById || ctx.actor.id,
      evidenceId: data.evidenceId || null,
      reference: text(data.reference),
      reason: text(data.reason, 'Reason'),
      reversalOfId: data.reversalOfId || null,
      lines: {
        create: lines.map((row) => ({ ...row, tenantId: ctx.tenantId })),
      },
    },
  });
}
async function financialContext(tx, ctx, body) {
  const dimensions = {};
  if (body.applicationId) {
    const app = await access.application(
      ctx.actor,
      ctx.tenantId,
      body.applicationId,
      tx,
    );
    dimensions.applicationId = app.id;
    dimensions.universityId = app.universityId;
  }
  if (body.universityId) {
    await access.university(ctx.actor, ctx.tenantId, body.universityId, {
      db: tx,
    });
    if (
      dimensions.universityId &&
      dimensions.universityId !== body.universityId
    )
      fail('Application and university do not match', 400);
    dimensions.universityId = body.universityId;
  }
  return dimensions;
}
module.exports = {
  prisma,
  access,
  fail,
  cents,
  decimal,
  amount,
  currency,
  date,
  asOfDate,
  text,
  hash,
  scope,
  operation,
  owned,
  evidence,
  cashAccount,
  balance,
  line,
  pair,
  post,
  financialContext,
};
