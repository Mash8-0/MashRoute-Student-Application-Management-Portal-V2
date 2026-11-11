// Period presets resolve to the `from` / `to` parameters the report endpoint already accepts (date-only, Kuala Lumpur days).
import { kualaLumpurToday } from '../../lib/financeFormat';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n) => String(n).padStart(2, '0');
const parts = (date) => { const [y, m, d] = date.split('-').map(Number); return { y, m, d }; };
const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
const addDays = (date, n) => { const { y, m, d } = parts(date); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };

export const PERIODS = [
  { value: 'this-month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: 'this-quarter', label: 'Quarter' },
  { value: 'ytd', label: 'YTD' },
];

export function rangeLabel(from, to) {
  const a = parts(from), b = parts(to);
  if (a.y === b.y && a.m === b.m) return a.d === b.d ? `${a.d} ${MONTHS[a.m - 1]} ${a.y}` : `${a.d}–${b.d} ${MONTHS[a.m - 1]} ${a.y}`;
  if (a.y === b.y) return `${a.d} ${MONTHS[a.m - 1]} – ${b.d} ${MONTHS[b.m - 1]} ${b.y}`;
  return `${a.d} ${MONTHS[a.m - 1]} ${a.y} – ${b.d} ${MONTHS[b.m - 1]} ${b.y}`;
}

export function resolveRange(id, from, to, today = kualaLumpurToday()) {
  const t = parts(today);
  const monthStart = `${t.y}-${pad(t.m)}-01`;
  let range;
  if (id === 'last-month') {
    const end = addDays(monthStart, -1), p = parts(end);
    range = { value: id, from: `${p.y}-${pad(p.m)}-01`, to: end, title: `${MONTHS[p.m - 1]} ${p.y}`, note: 'Full month' };
  } else if (id === 'this-quarter') {
    const quarter = Math.floor((t.m - 1) / 3);
    range = { value: id, from: `${t.y}-${pad(quarter * 3 + 1)}-01`, to: today, title: `Q${quarter + 1} ${t.y}`, note: 'Quarter to date' };
  } else if (id === 'ytd') {
    range = { value: id, from: `${t.y}-01-01`, to: today, title: String(t.y), note: 'Year to date' };
  } else if (id === 'all') {
    range = { value: id, from: '', to: today, title: 'All time', note: 'Through today' };
  } else if (id === 'custom' && isDate(from) && isDate(to) && from <= to) {
    range = { value: id, from, to, title: 'Custom range', note: 'Custom dates' };
  } else {
    range = { value: 'this-month', from: monthStart, to: today, title: `${MONTHS[t.m - 1]} ${t.y}`, note: 'Month to date' };
  }
  return { ...range, label: range.from ? rangeLabel(range.from, range.to) : `All time · through ${rangeLabel(range.to, range.to)}` };
}
