// Cents-based arithmetic for revenue calculations. Mirrors the pattern used in
// emgsPayment.service.js / studentPayment.service.js — Decimal columns in the DB,
// BigInt cents for calculation so nothing goes through JS floating point.

function toCents(value, field = 'amount') {
  const raw = String(value ?? '0').trim();
  if (!/^-?\d{1,12}(?:\.\d{1,2})?$/.test(raw)) {
    throw { statusCode: 400, message: `${field} must be a valid amount with at most 2 decimal places` };
  }
  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const [whole, fraction = ''] = unsigned.split('.');
  const magnitude = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0').slice(0, 2));
  return negative ? -magnitude : magnitude;
}

function fromCents(cents) {
  const negative = cents < 0n;
  const magnitude = negative ? -cents : cents;
  return `${negative ? '-' : ''}${magnitude / 100n}.${String(magnitude % 100n).padStart(2, '0')}`;
}

function nonNegative(cents, field) {
  if (cents < 0n) throw { statusCode: 400, message: `${field} cannot be negative` };
  return cents;
}

module.exports = { toCents, fromCents, nonNegative };
