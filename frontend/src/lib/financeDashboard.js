// Keep presentation arithmetic exact; chart coordinates alone may use Number.
export function minorUnits(value = '0') {
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(value ?? '0'));
  if (!match) throw new Error('Invalid monetary amount');
  return (match[1] ? -1n : 1n) * (BigInt(match[2]) * 100n + BigInt((match[3] || '').padEnd(2, '0')));
}

export function decimalAmount(value) {
  const absolute = value < 0n ? -value : value;
  return `${value < 0n ? '-' : ''}${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`;
}

export function formatAmount(value = '0') {
  const [whole, fraction] = decimalAmount(minorUnits(value)).split('.');
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${fraction}`;
}

export const formatMoney = (value, currency) => `${currency} ${formatAmount(value)}`;
export const recognizedExpenses = bucket => bucket?.totalRecognizedExpenses ?? decimalAmount(minorUnits(bucket?.directCosts) + minorUnits(bucket?.operatingExpenses));

export function approvalMatchesCurrency(request, currency) {
  const currencies = [request.currency, request.payload?.currency,
    ...Object.values(request.result?.review || {}).flat().map(record => record?.currency)].filter(Boolean);
  return !currencies.length || currencies.includes(currency);
}

export function percentageChange(current, previous) {
  if (previous == null || minorUnits(previous) <= 0n) return null;
  const change = (minorUnits(current) - minorUnits(previous)) * 1000n / minorUnits(previous);
  const absolute = change < 0n ? -change : change;
  return `${change > 0n ? '+' : change < 0n ? '-' : ''}${absolute / 10n}.${absolute % 10n}%`;
}

export function financeDate(value, options = {}) {
  if (!value) return 'Not dated';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur', ...options }).format(new Date(value));
}

export function reportingPeriod(filters, report) {
  const end = financeDate(filters.to || report?.to || new Date());
  return filters.from ? `${financeDate(filters.from)} – ${end}` : `All time · through ${end}`;
}
