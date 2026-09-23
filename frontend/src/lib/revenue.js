export const PAYMENT_CATEGORIES = ['EMGS', 'REGISTRATION', 'ADMINISTRATION', 'SECURITY_BOND', 'TUITION', 'SST', 'ACCOMMODATION', 'AIRPORT_PICKUP', 'VISA_PROCESSING', 'SERVICE_CHARGE', 'OTHER'];
export const COMPANY_REVENUE_CATEGORIES = ['UNIVERSITY_COMMISSION', 'SERVICE_CHARGE', 'PROCESSING_FEE', 'APPLICATION_FEE', 'CONSULTATION_FEE', 'ACCOMMODATION_MARGIN', 'AIRPORT_PICKUP_MARGIN', 'OTHER_INCOME'];
export const REVENUE_STATUSES = ['PENDING', 'CONFIRMED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'ADJUSTED', 'REFUNDED', 'CANCELLED'];
export const EARNING_STATUSES = ['PENDING', 'ELIGIBLE', 'APPROVED', 'PAID', 'CANCELLED'];

export const money = (value, currency = 'MYR') => {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('en-MY', { style: 'currency', currency }).format(Number(value));
};

export const label = (value) => String(value || '').replaceAll('_', ' ');

export function dateRangePreset(preset) {
  const now = new Date();
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const to = now;
  switch (preset) {
    case 'TODAY': return { dateFrom: startOfDay(now).toISOString(), dateTo: to.toISOString() };
    case 'THIS_WEEK': { const day = now.getDay() || 7; const from = new Date(now); from.setDate(now.getDate() - day + 1); return { dateFrom: startOfDay(from).toISOString(), dateTo: to.toISOString() }; }
    case 'THIS_MONTH': return { dateFrom: new Date(now.getFullYear(), now.getMonth(), 1).toISOString(), dateTo: to.toISOString() };
    case 'THIS_QUARTER': { const q = Math.floor(now.getMonth() / 3); return { dateFrom: new Date(now.getFullYear(), q * 3, 1).toISOString(), dateTo: to.toISOString() }; }
    case 'THIS_YEAR': return { dateFrom: new Date(now.getFullYear(), 0, 1).toISOString(), dateTo: to.toISOString() };
    default: return { dateFrom: new Date(now.getFullYear(), now.getMonth(), 1).toISOString(), dateTo: to.toISOString() };
  }
}

export const DATE_RANGE_OPTIONS = [
  { value: 'TODAY', label: 'Today' },
  { value: 'THIS_WEEK', label: 'This Week' },
  { value: 'THIS_MONTH', label: 'This Month' },
  { value: 'THIS_QUARTER', label: 'This Quarter' },
  { value: 'THIS_YEAR', label: 'This Year' },
  { value: 'CUSTOM', label: 'Custom' },
];
