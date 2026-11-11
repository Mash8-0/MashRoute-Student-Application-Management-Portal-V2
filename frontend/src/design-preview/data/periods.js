// Period presets resolve to the same `from` / `to` parameters the live report endpoint already accepts.
import { TODAY, addDays } from './ledger.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n) => String(n).padStart(2, '0');
const parts = (date) => { const [y, m, d] = date.split('-').map(Number); return { y, m, d }; };
const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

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

export function resolveRange(id, from, to) {
  const t = parts(TODAY);
  const monthStart = `${t.y}-${pad(t.m)}-01`;
  let range;
  if (id === 'last-month') {
    const end = addDays(monthStart, -1), p = parts(end);
    range = { value: id, from: `${p.y}-${pad(p.m)}-01`, to: end, title: `${MONTHS[p.m - 1]} ${p.y}`, note: 'Full month' };
  } else if (id === 'this-quarter') {
    const quarter = Math.floor((t.m - 1) / 3);
    range = { value: id, from: `${t.y}-${pad(quarter * 3 + 1)}-01`, to: TODAY, title: `Q${quarter + 1} ${t.y}`, note: 'Quarter to date' };
  } else if (id === 'ytd') {
    range = { value: id, from: `${t.y}-01-01`, to: TODAY, title: String(t.y), note: 'Year to date' };
  } else if (id === 'custom' && isDate(from) && isDate(to) && from <= to && to <= TODAY) {
    range = { value: id, from, to, title: 'Custom range', note: 'Custom dates' };
  } else {
    range = { value: 'this-month', from: monthStart, to: TODAY, title: `${MONTHS[t.m - 1]} ${t.y}`, note: 'Month to date' };
  }
  return { ...range, label: rangeLabel(range.from, range.to) };
}
