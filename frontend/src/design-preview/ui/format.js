// Money and date display built on the portal's exact-decimal helpers (decimal strings → integer minor units).
import { decimalAmount, financeDate, formatAmount, formatMoney, minorUnits } from '../../lib/financeDashboard.js';

export { decimalAmount, financeDate, minorUnits };

const MINUS = '−';
const signed = (text) => text.replace(/^([A-Z]{3}) -/, `$1 ${MINUS}`).replace(/^-/, MINUS);

export const money = (value, currency) => signed(formatMoney(value, currency));
export const amountOnly = (value) => signed(formatAmount(value));
export const isNegative = (value) => minorUnits(value) < 0n;
export const sumAmounts = (rows, pick) => decimalAmount(rows.reduce((sum, row) => sum + minorUnits(pick(row)), 0n));

export const shortDate = (value) => financeDate(value, { year: undefined });
export const weekdayDate = (value) => financeDate(value, { weekday: 'short' });
export const compactNumber = (value) => new Intl.NumberFormat('en-MY', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
export const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
