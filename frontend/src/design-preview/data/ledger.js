// Synthetic ledger for the Finance concept previews. Nothing here is a real record.
// Report/workspace builders return the same shapes as /finance/ledger/report and /finance/ledger/workspace
// so the chosen concept can later swap these fixtures for the real fetchers.
// Where the preview needs a field the live payload does not carry, it is marked  // DEPENDENCY:
import { decimalAmount, minorUnits } from '../../lib/financeDashboard.js';

export const NOW = '2026-11-11T08:00:00.000Z';
export const TODAY = '2026-11-11';
export const CURRENCIES = ['MYR', 'BDT'];

const M = minorUnits;
const D = decimalAmount;
const stamp = (date) => `${date}T04:00:00.000Z`;
const pad = (n) => String(n).padStart(2, '0');
const total = (rows, pick) => rows.reduce((sum, row) => sum + pick(row), 0n);
const inRange = (date, from, to) => date >= from && date <= to;

export const addDays = (date, n) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
export const previousRange = (from, to) => {
  const length = daysBetween(from, to) + 1;
  return { from: addDays(from, -length), to: addDays(from, -1) };
};

/* ───────────────────────────── master data ───────────────────────────── */

export const UNIVERSITIES = [
  { id: 'u-siust', name: 'Selangor International University of Science & Technology' },
  { id: 'u-npumt', name: 'Northern Peninsula University of Technology and Management' },
  { id: 'u-bhuc', name: 'Borneo Heritage University College' },
  { id: 'u-pcadm', name: 'Penang Creative Arts and Digital Media University' },
];

const app = (id, referenceNo, universityId, fullName, program, intake, intakeStart, extra = {}) =>
  ({ id, referenceNo, universityId, student: { fullName, ...extra }, program, intake, intakeStart, agent: 'Daniel Preview' });

export const APPLICATIONS = [
  app('a-01', 'MR-K7F3-QD2X', 'u-siust', 'Tasnim Jahan Mim', 'Bachelor of Science (Honours) in Computer Science with a specialisation in Artificial Intelligence and Data Analytics', 'September 2026', '2026-09-14'),
  app('a-02', 'MR-P4N8-ZL6A', 'u-siust', 'মোহাম্মদ আব্দুল্লাহ আল মামুন চৌধুরী', 'Master of Business Administration (Corporate Strategy and Innovation Management)', 'September 2026', '2026-09-14', { latinName: 'Mohammad Abdullah Al Mamun Chowdhury', nameLang: 'bn' }),
  app('a-03', 'MR-T2V9-HC5B', 'u-siust', 'Nusrat Sultana Priya', 'Diploma in Hotel and Tourism Management', 'May 2026', '2026-05-18'),
  app('a-04', 'MR-Q8D1-WE3M', 'u-npumt', 'Syed Tanvir Ahmed Rahman', 'Bachelor of Engineering (Honours) in Electrical and Electronic Engineering', 'September 2026', '2026-09-21'),
  app('a-05', 'MR-L6R2-YB7K', 'u-npumt', 'Fahim Ahsan Khan', 'Foundation in Science and Technology', 'September 2026', '2026-09-21'),
  app('a-06', 'MR-X3J5-NF4C', 'u-bhuc', 'Rafiqul Islam Sarker', 'Doctor of Philosophy in Sustainable Energy Systems', 'January 2026', '2026-01-19'),
  app('a-07', 'MR-B9H4-RT8D', 'u-bhuc', 'সুমাইয়া আক্তার লিজা', 'Bachelor of Education (Honours) in Teaching English to Speakers of Other Languages', 'September 2026', '2026-09-14', { latinName: 'Sumaiya Akter Liza', nameLang: 'bn' }),
  app('a-08', 'MR-G1M7-PS2E', 'u-pcadm', 'Mehedi Hasan Shuvo', 'Bachelor of Design (Honours) in Digital Media and Animation', 'September 2026', '2026-09-28'),
  app('a-09', 'MR-W5C6-KA9F', 'u-pcadm', 'Farzana Yeasmin Ripa', 'Diploma in Creative Multimedia', 'May 2026', '2026-05-25'),
  app('a-10', 'MR-D7Z3-VU1G', 'u-npumt', 'Imtiaz Mahmud Chowdhury', 'Master of Science in Data Science and Business Analytics', 'May 2026', '2026-05-18'),
  app('a-11', 'MR-F2S8-LN6H', 'u-siust', 'Anika Tabassum Oyshee', 'Bachelor of Engineering (Honours) in Mechatronics', 'September 2026', '2026-09-14'),
  app('a-12', 'MR-V4E1-JT3J', 'u-pcadm', 'Jahidul Karim Bhuiyan', 'Bachelor of Accountancy (Honours)', 'September 2026', '2026-09-28'),
];

const comp = (id, applicationId, currency, label, contract, earned, extra = {}) => ({
  id, applicationId, currency, label, contract, earned, advances: [], eligibleOn: earned.at(-1).date, reason: '', ...extra,
  universityId: APPLICATIONS.find((row) => row.id === applicationId).universityId,
});

export const COMPONENTS = [
  comp('c-01', 'a-01', 'MYR', 'Registration commission', '2400.00', [{ date: '2026-10-28', amount: '2400.00' }], { reason: 'Registration confirmed by the university on 28 Oct 2026; offer letter and visa copy are on file.' }),
  comp('c-02', 'a-02', 'MYR', 'Registration commission', '3150.00', [{ date: '2026-10-30', amount: '3150.00' }], { reason: 'Registration confirmed by the university on 30 Oct 2026; orientation attendance verified.' }),
  comp('c-03', 'a-03', 'MYR', 'Tuition commission · Semester 2', '1260.75', [{ date: '2026-11-06', amount: '1260.75' }], { reason: 'Semester 2 tuition verified as paid to the university on 6 Nov 2026.' }),
  comp('c-04', 'a-04', 'MYR', 'Registration commission', '2850.00', [{ date: '2026-11-03', amount: '2850.00' }], { reason: 'Registration confirmed by the university on 3 Nov 2026.' }),
  comp('c-05', 'a-05', 'MYR', 'Registration commission', '1725.50', [{ date: '2026-11-02', amount: '1725.50' }], { reason: 'Registration confirmed on 2 Nov 2026; foundation placement letter on file.' }),
  comp('c-06', 'a-06', 'MYR', 'Tuition commission · Semester 2', '5000.00',
    [{ date: '2026-10-09', amount: '2500.00', advanceApplied: '1000.00', note: 'Semester 2 enrolment confirmed' }, { date: '2026-11-05', amount: '1350.00', note: 'Census date passed; enrolment still active' }],
    { advances: [{ date: '2026-09-18', amount: '1000.00', ref: 'ADV-2026-014', note: 'Advance paid by the university before enrolment' }], eligibleOn: '2026-11-05', reason: 'Semester 2 census date passed on 5 Nov 2026; enrolment still active.' }),
  comp('c-07', 'a-07', 'MYR', 'Registration commission', '1980.00', [{ date: '2026-11-06', amount: '1980.00' }], { reason: 'Registration confirmed by the university on 6 Nov 2026.' }),
  comp('c-08', 'a-08', 'MYR', 'Registration commission', '2200.00', [{ date: '2026-11-05', amount: '2200.00' }], { reason: 'Registration confirmed on 5 Nov 2026; portfolio review completed.' }),
  comp('c-09', 'a-09', 'MYR', 'Tuition commission · Semester 1', '1100.00', [{ date: '2026-11-09', amount: '1100.00' }], { reason: 'Semester 1 tuition verified as paid to the university on 9 Nov 2026.' }),
  // Already on a claim — not in the ready queue.
  comp('c-10', 'a-11', 'MYR', 'Registration commission', '2050.00', [{ date: '2026-10-20', amount: '2050.00' }]),
  comp('c-11', 'a-10', 'MYR', 'Tuition commission · Semester 1', '3200.00', [{ date: '2026-09-30', amount: '3200.00' }]),
  comp('c-12', 'a-12', 'MYR', 'Registration commission', '2600.00', [{ date: '2026-10-12', amount: '2600.00' }]),
  // BDT commissions (large balances)
  comp('d-01', 'a-02', 'BDT', 'Registration commission', '68400.00', [{ date: '2026-11-02', amount: '68400.00' }], { reason: 'Registration confirmed by the university on 2 Nov 2026.' }),
  comp('d-02', 'a-04', 'BDT', 'Registration commission', '91250.00', [{ date: '2026-11-04', amount: '91250.00' }], { reason: 'Registration confirmed by the university on 4 Nov 2026.' }),
  comp('d-03', 'a-05', 'BDT', 'Volume bonus · September 2026 intake', '1284500.50', [{ date: '2026-11-08', amount: '1284500.50' }], { reason: 'Intake enrolment target reached; the university confirmed the bonus tier on 8 Nov 2026.' }),
  comp('d-04', 'a-06', 'BDT', 'Tuition commission · Semester 1', '412000.00', [{ date: '2026-09-28', amount: '412000.00' }]),
];

export const CLAIMS = [
  { id: 'cl-0029', reference: 'CLM-2026-0029', universityId: 'u-bhuc', currency: 'MYR', status: 'SUBMITTED', issueDate: '2026-10-21', submittedAt: '2026-10-22', dueDate: '2026-11-21', lines: [{ componentId: 'c-06', applicationId: 'a-06', amount: '1500.00' }] },
  { id: 'cl-0031', reference: 'CLM-2026-0031', universityId: 'u-npumt', currency: 'MYR', status: 'SUBMITTED', issueDate: '2026-10-01', submittedAt: '2026-10-01', dueDate: '2026-10-29', lines: [{ componentId: 'c-11', applicationId: 'a-10', amount: '3200.00' }] },
  { id: 'cl-0033', reference: 'CLM-2026-0033', universityId: 'u-pcadm', currency: 'MYR', status: 'SUBMITTED', issueDate: '2026-10-28', submittedAt: '2026-10-28', dueDate: '2026-11-27', lines: [{ componentId: 'c-12', applicationId: 'a-12', amount: '2600.00' }] },
  { id: 'cl-0036', reference: 'CLM-2026-0036', universityId: 'u-siust', currency: 'MYR', status: 'DRAFT', issueDate: '2026-11-09', submittedAt: null, dueDate: '2026-12-09', lines: [{ componentId: 'c-10', applicationId: 'a-11', amount: '2050.00' }] },
  { id: 'cl-b-0007', reference: 'CLM-2026-B007', universityId: 'u-bhuc', currency: 'BDT', status: 'SUBMITTED', issueDate: '2026-10-05', submittedAt: '2026-10-05', dueDate: '2026-10-25', lines: [{ componentId: 'd-04', applicationId: 'a-06', amount: '412000.00' }] },
];

// DEPENDENCY: the live workspace payload lists receipts without their allocations.
export const RECEIPTS = [
  { id: 'rc-01', reference: 'UNI-RCT-88104', universityId: 'u-bhuc', currency: 'MYR', receivedAt: '2026-11-06', gross: '900.00', allocations: [{ claimId: 'cl-0029', componentId: 'c-06', amount: '900.00' }], reconciledAt: '2026-11-07' },
  { id: 'rc-02', reference: 'UNI-RCT-88120', universityId: 'u-siust', currency: 'MYR', receivedAt: '2026-11-07', gross: '4500.00', allocations: [], reconciledAt: null },
];

export const APPROVALS = [
  { id: 'ap-1', kind: 'PAY_ENTITLEMENT', title: 'Pay agent commission', detail: 'Rafiq Hossain · requested by Daniel Preview', requestedAt: '2026-11-09', amount: '2100.00', currency: 'MYR', actionLabel: 'Review payment' },
  { id: 'ap-2', kind: 'EXPENSE', title: 'Office rent — November', detail: 'Requested by Daniel Preview', requestedAt: '2026-11-10', amount: '6500.00', currency: 'MYR', actionLabel: 'Review expense' },
  { id: 'ap-3', kind: 'CLAIM_STATUS', title: 'Mark CLM-2026-0033 as approved', detail: 'University approval letter attached', requestedAt: '2026-11-10', amount: '2600.00', currency: 'MYR', actionLabel: 'Review claim status' },
];

/* ───────────────────────────── derived balances ───────────────────────────── */

const claimsOf = (componentId) => CLAIMS.flatMap((claim) => claim.lines.filter((line) => line.componentId === componentId).map((line) => ({ claim, line })));
const earnedBefore = (c, date) => c.earned.filter((e) => e.date <= date);
const earnedOf = (c, date) => total(earnedBefore(c, date), (e) => M(e.amount));

// Posted claims (submitted) reduce the ledger's unbilled balance; drafts do not.
export function unbilledOf(c, date) {
  const earned = earnedOf(c, date);
  const advance = total(earnedBefore(c, date), (e) => M(e.advanceApplied || '0'));
  const posted = total(claimsOf(c.id).filter(({ claim }) => claim.status !== 'DRAFT' && claim.submittedAt && claim.submittedAt <= date), ({ line }) => M(line.amount));
  return earned - advance - posted;
}

function outstandingOf(claim, date) {
  if (claim.status === 'DRAFT' || !claim.submittedAt || claim.submittedAt > date) return 0n;
  const billed = total(claim.lines, (line) => M(line.amount));
  const paid = total(RECEIPTS.flatMap((r) => r.receivedAt <= date ? r.allocations.filter((a) => a.claimId === claim.id) : []), (a) => M(a.amount));
  return billed - paid;
}

/* ───────────────────────────── generated history (seeded) ───────────────────────────── */

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function history({ seed, scale, retained, claimBased }) {
  const rand = rng(seed);
  const major = (min, span, boost) => BigInt(Math.round((min + rand() * span) * boost * scale)) * 100n + BigInt(Math.floor(rand() * 100));
  const revenue = [], expenses = [], cash = [];
  for (let month = 1; month <= 10; month++) {
    const mm = pad(month);
    const last = new Date(Date.UTC(2026, month, 0)).getUTCDate();
    const boost = month >= 9 ? 1.35 : month >= 6 ? 1.12 : 1;
    const anyDay = () => `2026-${mm}-${pad(1 + Math.floor(rand() * last))}`;
    for (let i = 0; i < retained; i++) {
      const date = anyDay(), amount = major(1800, 4400, boost);
      revenue.push({ date, amount, source: 'Retained commission' });
      cash.push({ date, in: amount, out: 0n, note: 'Retained commission' });
    }
    if (month <= 9) for (let i = 0; i < claimBased; i++) {
      const date = anyDay(), amount = major(1500, 3200, boost), paidOn = addDays(date, 20 + Math.floor(rand() * 11));
      revenue.push({ date, amount, source: 'University commission', paidOn });
      cash.push({ date: paidOn, in: amount, out: 0n, note: 'University receipt' });
    }
    const fixed = [[1, 'Salaries', 'OPERATING', 9800], [5, 'Office rent', 'OPERATING', 6500], [8, 'Software subscriptions', 'OPERATING', 640], [12, 'Utilities', 'OPERATING', 950], [18, 'Courier & documents', 'OPERATING', 230]];
    const spend = [...fixed.map(([day, category, classification, amount]) => [`2026-${mm}-${pad(day)}`, category, classification, BigInt(Math.round(amount * scale)) * 100n]),
      [anyDay(), 'Marketing — social ads', 'OPERATING', major(1800, 1500, 1)],
      [anyDay(), 'Agent commissions', 'DIRECT', major(2000, 1800, boost)], [anyDay(), 'Agent commissions', 'DIRECT', major(2000, 1800, boost)]];
    for (const [date, category, classification, amount] of spend) {
      expenses.push({ date, amount, classification, category });
      cash.push({ date, in: 0n, out: amount, note: category });
    }
  }
  return { revenue, expenses, cash };
}

const HAND = {
  MYR: {
    retained: [['2026-10-23', '4120.60'], ['2026-10-27', '4215.40'], ['2026-10-30', '3576.20'], ['2026-11-03', '4820.40'], ['2026-11-04', '5236.90'], ['2026-11-06', '3905.25'], ['2026-11-08', '6148.00'], ['2026-11-10', '4290.30']],
    expenses: [['2026-11-01', 'Salaries', 'OPERATING', '9800.00'], ['2026-11-03', 'Marketing — social ads', 'OPERATING', '2350.00'], ['2026-11-04', 'Agent commissions', 'DIRECT', '3620.00'], ['2026-11-05', 'Software subscriptions', 'OPERATING', '640.00'], ['2026-11-07', 'Courier & documents', 'OPERATING', '215.40'], ['2026-11-08', 'Utilities', 'OPERATING', '980.60'], ['2026-11-09', 'Agent commissions', 'DIRECT', '2480.00']],
    // Rent for November is awaiting approval, so it is not a recognised expense yet.
  },
  BDT: {
    retained: [['2026-11-03', '148200.00'], ['2026-11-07', '96750.50']],
    expenses: [],
  },
};

const datasets = {};
function dataset(currency) {
  if (datasets[currency]) return datasets[currency];
  const base = currency === 'MYR' ? history({ seed: 2026, scale: 1, retained: 8, claimBased: 5 }) : history({ seed: 527, scale: 27, retained: 3, claimBased: 2 });
  const hand = HAND[currency];
  const revenue = [...base.revenue], expenses = [...base.expenses], cash = [...base.cash];
  for (const c of COMPONENTS.filter((row) => row.currency === currency)) {
    for (const e of c.earned) revenue.push({ date: e.date, amount: M(e.amount), source: `${c.label} · ${APPLICATIONS.find((a) => a.id === c.applicationId).referenceNo}`, componentId: c.id });
    for (const adv of c.advances) cash.push({ date: adv.date, in: M(adv.amount), out: 0n, note: `Advance received · ${adv.ref}` });
  }
  for (const [date, amount] of hand.retained) {
    revenue.push({ date, amount: M(amount), source: 'Retained commission' });
    cash.push({ date, in: M(amount), out: 0n, note: 'Retained commission' });
  }
  for (const [date, category, classification, amount] of hand.expenses) {
    expenses.push({ date, amount: M(amount), classification, category });
    cash.push({ date, in: 0n, out: M(amount), note: category });
  }
  for (const r of RECEIPTS.filter((row) => row.currency === currency)) cash.push({ date: r.receivedAt, in: M(r.gross), out: 0n, note: `University receipt · ${r.reference}` });
  datasets[currency] = { revenue, expenses, cash };
  return datasets[currency];
}

/* ───────────────────────────── report (API shape) ───────────────────────────── */

const ZERO_BUCKET = (currency) => Object.fromEntries(['companyRevenue', 'directCosts', 'operatingExpenses', 'totalRecognizedExpenses', 'netOperatingProfit', 'commissionReceivable', 'overdueCommissionReceivable', 'earnedUnbilled'].map((key) => [key, '0.00']).concat([['currency', currency]]));

function bucketFor(currency, from, to) {
  const set = dataset(currency);
  const revenue = total(set.revenue.filter((e) => inRange(e.date, from, to)), (e) => e.amount);
  const direct = total(set.expenses.filter((e) => e.classification === 'DIRECT' && inRange(e.date, from, to)), (e) => e.amount);
  const operating = total(set.expenses.filter((e) => e.classification === 'OPERATING' && inRange(e.date, from, to)), (e) => e.amount);
  const generated = total(set.revenue.filter((e) => e.paidOn && e.date <= to && e.paidOn > to), (e) => e.amount);
  const claims = CLAIMS.filter((claim) => claim.currency === currency);
  const receivable = generated + total(claims, (claim) => outstandingOf(claim, to));
  const overdue = total(claims.filter((claim) => claim.dueDate < to), (claim) => outstandingOf(claim, to));
  const unbilled = total(COMPONENTS.filter((c) => c.currency === currency), (c) => { const value = unbilledOf(c, to); return value > 0n ? value : 0n; });
  return {
    currency, companyRevenue: D(revenue), directCosts: D(direct), operatingExpenses: D(operating), totalRecognizedExpenses: D(direct + operating),
    netOperatingProfit: D(revenue - direct - operating), commissionReceivable: D(receivable), overdueCommissionReceivable: D(overdue), earnedUnbilled: D(unbilled),
  };
}

function cashFlowFor(currency, from, to) {
  const rows = new Map();
  for (const e of dataset(currency).cash.filter((row) => inRange(row.date, from, to))) {
    const row = rows.get(e.date) || { date: e.date, currency, cashIn: 0n, cashOut: 0n };
    row.cashIn += e.in; row.cashOut += e.out; rows.set(e.date, row);
  }
  return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date)).map((row) => ({ ...row, cashIn: D(row.cashIn), cashOut: D(row.cashOut) }));
}

export function buildReport({ currency, from, to, compare = true, empty = false }) {
  const report = { basis: 'Synthetic ledger · accrual basis', timeBasis: 'Kuala Lumpur calendar days', from: stamp(from), to: stamp(to), currencies: [empty ? ZERO_BUCKET(currency) : bucketFor(currency, from, to)], cashFlow: empty ? [] : cashFlowFor(currency, from, to) };
  if (compare) {
    const prior = previousRange(from, to);
    report.comparison = { from: prior.from, to: prior.to, currencies: [empty ? ZERO_BUCKET(currency) : bucketFor(currency, prior.from, prior.to)] };
  }
  return report;
}

// The records that add up to a headline figure (for the drill-down drawer).
export function recordsFor(metric, { currency, from, to }) {
  const set = dataset(currency);
  const pick = {
    companyRevenue: () => set.revenue.filter((e) => inRange(e.date, from, to)).map((e) => ({ date: e.date, label: e.source, amount: e.amount })),
    totalRecognizedExpenses: () => set.expenses.filter((e) => inRange(e.date, from, to)).map((e) => ({ date: e.date, label: `${e.category} · ${e.classification === 'DIRECT' ? 'Direct cost' : 'Operating'}`, amount: e.amount })),
  }[metric];
  const rows = (pick ? pick() : []).sort((a, b) => b.date.localeCompare(a.date) || (b.amount > a.amount ? 1 : -1));
  return rows.map((row) => ({ ...row, amount: D(row.amount) }));
}

/* ───────────────────────────── workspace (API shape) ───────────────────────────── */

const titles = { RECOGNIZE: 'Commission earned', ADVANCE_RECEIPT: 'Advance received', ADVANCE_APPLIED: 'Advance applied (included in earnings)', CLAIM_DRAFT: 'Claim draft created', CLAIM_STATUS: 'Claim submitted', ALLOCATE_RECEIPT: 'Receipt allocated', CLAIM_ELIGIBILITY: 'Commission made eligible' };

function timelineFor(c) {
  const events = [];
  const add = (order, event) => events.push({ order, journalId: null, currency: c.currency, cashMovement: '0.00', revenueEffect: '0.00', isBreakdown: false, lines: [], ...event, title: titles[event.kind] });
  c.advances.forEach((a, i) => add(1 + i, { eventId: `${c.id}:adv:${i}`, kind: 'ADVANCE_RECEIPT', effectiveAt: stamp(a.date), reference: a.ref, reason: a.note, amount: a.amount, advanceAmount: a.amount, cashMovement: a.amount }));
  c.earned.forEach((e, i) => {
    add(10 + i * 2, { eventId: `${c.id}:earn:${i}`, kind: 'RECOGNIZE', effectiveAt: stamp(e.date), reference: `EARN-${c.id.toUpperCase()}-${i + 1}`, reason: e.note, amount: e.amount, revenueEffect: e.amount });
    if (e.advanceApplied) add(11 + i * 2, { eventId: `${c.id}:earn:${i}:adv`, parentEventId: `${c.id}:earn:${i}`, kind: 'ADVANCE_APPLIED', effectiveAt: stamp(e.date), reference: `EARN-${c.id.toUpperCase()}-${i + 1}`, amount: e.advanceApplied, isBreakdown: true });
  });
  add(30, { eventId: `${c.id}:eligible`, kind: 'CLAIM_ELIGIBILITY', effectiveAt: stamp(c.eligibleOn), reference: `ELIG-${c.id.toUpperCase()}`, reason: c.reason, amount: null });
  for (const { claim, line } of claimsOf(c.id)) {
    add(40, { eventId: `claim:${claim.id}:draft`, claimId: claim.id, kind: 'CLAIM_DRAFT', effectiveAt: stamp(claim.issueDate), reference: claim.reference, amount: line.amount, currentStatus: claim.status });
    if (claim.submittedAt) add(41, { eventId: `claim:${claim.id}:submitted`, claimId: claim.id, kind: 'CLAIM_STATUS', effectiveAt: stamp(claim.submittedAt), reference: claim.reference, amount: line.amount });
    for (const r of RECEIPTS) for (const a of r.allocations.filter((x) => x.claimId === claim.id && x.componentId === c.id)) add(50, { eventId: `${r.id}:${c.id}`, kind: 'ALLOCATE_RECEIPT', effectiveAt: stamp(r.receivedAt), reference: r.reference, reason: 'Partial receipt', amount: a.amount });
  }
  return events.filter((e) => e.kind !== 'CLAIM_ELIGIBILITY' || e.effectiveAt <= stamp(TODAY)).sort((a, b) => a.effectiveAt.localeCompare(b.effectiveAt) || a.order - b.order).map(({ order: _order, ...event }) => event);
}

export function buildWorkspace({ empty = false } = {}) {
  const uni = (id) => UNIVERSITIES.find((row) => row.id === id);
  const application = (id) => APPLICATIONS.find((row) => row.id === id);
  const drafted = new Set(CLAIMS.filter((claim) => claim.status === 'DRAFT').flatMap((claim) => claim.lines.map((line) => line.componentId)));
  const readyToClaim = empty ? [] : COMPONENTS.filter((c) => unbilledOf(c, TODAY) > 0n && !drafted.has(c.id)).map((c) => ({
    componentId: c.id, applicationId: c.applicationId, universityId: c.universityId, universityName: uni(c.universityId).name,
    applicationReference: application(c.applicationId).referenceNo, program: application(c.applicationId).program, intake: application(c.applicationId).intake,
    studentName: application(c.applicationId).student.fullName, // DEPENDENCY: the live payload has no student name on ready rows.
    studentLatinName: application(c.applicationId).student.latinName || null,
    componentLabel: c.label, componentKey: c.id, eligible: true, canCreateClaim: true, currency: c.currency, amount: D(unbilledOf(c, TODAY)),
    reason: c.reason, eligibleOn: c.eligibleOn, nextAction: 'CREATE_CLAIM', timeline: timelineFor(c),
  }));
  const claims = empty ? [] : CLAIMS;
  const overdueClaims = claims.filter((claim) => claim.status !== 'DRAFT' && claim.dueDate < TODAY && outstandingOf(claim, TODAY) > 0n).map((claim) => ({
    id: claim.id, reference: claim.reference, universityId: claim.universityId, universityName: uni(claim.universityId).name, applicationIds: claim.lines.map((line) => line.applicationId),
    currency: claim.currency, dueDate: stamp(claim.dueDate), outstanding: D(outstandingOf(claim, TODAY)), daysOverdue: daysBetween(claim.dueDate, TODAY), isOverdue: true, canReview: true,
  }));
  const unmatchedPayments = (empty ? [] : RECEIPTS).filter((r) => r.allocations.length === 0).map((r) => ({
    receiptId: r.id, universityId: r.universityId, universityName: uni(r.universityId).name, reference: r.reference, receivedAt: stamp(r.receivedAt), currency: r.currency,
    unallocatedAmount: r.gross, reconciledAt: r.reconciledAt, canAllocate: true, canReconcile: !r.reconciledAt,
  }));
  return {
    asOf: NOW, universities: UNIVERSITIES, claims, receipts: empty ? [] : RECEIPTS, readyToClaim,
    applications: APPLICATIONS.map(({ id, referenceNo, universityId, program, intake, student }) => ({ id, referenceNo, universityId, program, intake, student })),
    components: COMPONENTS.map((c) => ({ id: c.id, applicationId: c.applicationId, universityId: c.universityId, label: c.label, currency: c.currency, expectedAmount: c.contract, claimEligible: true })),
    needsAttention: { overdueClaims, pendingApprovals: empty ? [] : APPROVALS.map((row) => ({ ...row, canReview: true })), unmatchedPayments },
    controls: { permissions: ['READ', 'RECORD', 'APPROVE', 'PAY', 'REVERSE', 'CONFIGURE'] },
  };
}

/* ───────────────────────────── application detail (mock destination) ───────────────────────────── */

export function applicationDetail(id) {
  const base = APPLICATIONS.find((row) => row.id === id);
  if (!base) return null;
  const start = base.intakeStart;
  const milestones = [
    ['Offer letter', addDays(start, -118), 'Unconditional offer issued'],
    ['Documents', addDays(start, -101), 'All required documents verified'],
    ['EMGS', addDays(start, -62), 'Visa approval letter received'],
    ['Fees', addDays(start, -44), 'Initial university fees paid and verified'],
    ['Arrival', addDays(start, -6), 'Arrival confirmed and reported'],
    ['Registration', addDays(start, 4), 'Registered with the university'],
  ].map(([label, date, detail]) => ({ label, date, detail, state: date <= TODAY ? 'done' : 'todo' }));
  return {
    ...base, university: UNIVERSITIES.find((row) => row.id === base.universityId), milestones,
    commissions: COMPONENTS.filter((c) => c.applicationId === id).map((c) => ({ id: c.id, label: c.label, currency: c.currency, contract: c.contract, unbilled: D(unbilledOf(c, TODAY)), claimStatus: claimsOf(c.id).at(-1)?.claim.status || null })),
  };
}
