// Display helpers on top of the exact-decimal arithmetic in financeDashboard.js (decimal strings ⇄ integer minor units).
import { decimalAmount, financeDate, formatAmount, formatMoney, minorUnits } from './financeDashboard';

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

// The accounting day is the Kuala Lumpur calendar day (docs/FINANCIAL_DEFINITIONS.md).
const kualaLumpurDays = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
export const kualaLumpurDay = (value) => (value ? kualaLumpurDays.format(new Date(value)) : null);
export const kualaLumpurToday = () => kualaLumpurDays.format(new Date());
export const daysBetween = (from, to) => Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / 86400000);
