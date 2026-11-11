import { useRef, useState } from 'react';
import { Button } from '../../components/ui/button';
import { addDays, TODAY } from '../data/ledger.js';
import { recordsFor } from '../data/ledger.js';
import Drawer from './Drawer';
import { AttentionItem, CATEGORIES, attentionRecords } from './Attention';
import { Amount } from './Money';
import Segmented from './Segmented';
import { money, plural, shortDate, sumAmounts } from './format';

// Keeps the last open request while the drawer animates out, so closing never snaps.
function useLastRequest(request) {
  const last = useRef(request);
  if (request) last.current = request;
  return last.current;
}

/* ───────── Create claim (preview only — posts nothing) ───────── */

export function ClaimDrawer({ request, onClose, view, onConfirm }) {
  const current = useLastRequest(request);
  return current ? <ClaimDrawerInner key={current.nonce} open={!!request} request={current} onClose={onClose} view={view} onConfirm={onConfirm} /> : null;
}

function ClaimDrawerInner({ open, request, onClose, view, onConfirm }) {
  const { ready, currency } = view;
  const universities = [...new Map(ready.map((row) => [row.universityId, row.universityName])).entries()];
  const [universityId, setUniversityId] = useState(request.universityId ?? universities[0]?.[0]);
  const rows = ready.filter((row) => row.universityId === universityId);
  const [selected, setSelected] = useState(() => new Set(request.componentIds ?? rows.map((row) => row.componentId)));
  const [due, setDue] = useState(addDays(TODAY, 30));
  const chosen = rows.filter((row) => selected.has(row.componentId));
  const total = sumAmounts(chosen, (row) => row.amount);

  const changeUniversity = (id) => { setUniversityId(id); setSelected(new Set(ready.filter((row) => row.universityId === id).map((row) => row.componentId))); };
  const toggle = (id) => setSelected((previous) => { const next = new Set(previous); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  return <Drawer open={open} onOpenChange={(next) => !next && onClose()} title="Create university claim" description="Preview only — this drawer never posts to the ledger."
    footer={<div className="space-y-3">
      <div className="flex items-baseline justify-between gap-3 text-sm"><span className="text-muted-foreground">{plural(chosen.length, 'commission')} selected</span><Amount value={total} currency={currency} className="text-base font-semibold" /></div>
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!chosen.length} onClick={() => onConfirm({ count: chosen.length, total, currency })}>Create claim</Button></div>
    </div>}>
    <div className="space-y-5 p-5">
      <label className="block text-sm font-medium">University
        <select value={universityId} onChange={(event) => changeUniversity(event.target.value)} className="mt-1.5 block h-10 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {universities.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Commissions to include</legend>
        <ul className="divide-y divide-border rounded-xl border border-border">
          {rows.map((row) => <li key={row.componentId}>
            <label className="flex cursor-pointer items-start gap-3 p-3 text-sm">
              <input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={selected.has(row.componentId)} onChange={() => toggle(row.componentId)} />
              <span className="min-w-0 flex-1"><span className="block break-words font-medium"><span lang={row.studentLatinName ? 'bn' : undefined}>{row.studentName}</span></span><span className="block break-words text-xs text-muted-foreground">{row.applicationReference} · {row.componentLabel}</span></span>
              <Amount value={row.amount} currency={row.currency} className="shrink-0 font-medium" />
            </label>
          </li>)}
        </ul>
      </fieldset>
      <label className="block text-sm font-medium">Payment due date
        <input type="date" min={TODAY} value={due} onChange={(event) => setDue(event.target.value)} className="mt-1.5 block h-10 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
      </label>
    </div>
  </Drawer>;
}

/* ───────── Records behind a headline figure ───────── */

const TITLES = { companyRevenue: 'Earned revenue', totalRecognizedExpenses: 'Recognized expenses', netOperatingProfit: 'Net operating profit' };
const LIMIT = 30;

function RecordList({ metric, view }) {
  const rows = recordsFor(metric, { currency: view.currency, from: view.range.from, to: view.range.to });
  const shown = rows.slice(0, LIMIT), rest = rows.slice(LIMIT);
  return <div>
    <ul className="divide-y divide-border text-sm" data-testid="record-list">
      {shown.map((row, index) => <li key={`${row.date}-${index}`} className="flex items-start justify-between gap-3 px-5 py-2.5">
        <div className="min-w-0"><p className="break-words">{row.label}</p><p className="text-xs text-muted-foreground">{shortDate(row.date)}</p></div>
        <Amount value={row.amount} currency={view.currency} className="shrink-0" />
      </li>)}
      {rest.length > 0 && <li className="flex items-start justify-between gap-3 px-5 py-2.5 text-muted-foreground"><span>{plural(rest.length, 'earlier record')}</span><Amount value={sumAmounts(rest, (row) => row.amount)} currency={view.currency} className="shrink-0" /></li>}
      {!rows.length && <li className="px-5 py-6 text-sm text-muted-foreground">No records in this period.</li>}
    </ul>
  </div>;
}

export function RecordsDrawer({ metric, view, onClose }) {
  const current = useLastRequest(metric);
  if (!current || !view.bucket) return null;
  const profit = current === 'netOperatingProfit';
  const { currency, bucket, range } = view;
  return <Drawer open={!!metric} onOpenChange={(next) => !next && onClose()} title={`Records behind ${TITLES[current].toLowerCase()}`}
    description={`${currency} · ${range.label}. Every record below adds up to the figure on the page.`}
    footer={<div className="space-y-1 text-sm">
      {profit && <><div className="flex justify-between gap-3"><span className="text-muted-foreground">Earned revenue</span><Amount value={bucket.companyRevenue} currency={currency} /></div><div className="flex justify-between gap-3"><span className="text-muted-foreground">Recognized expenses</span><Amount value={bucket.totalRecognizedExpenses} currency={currency} /></div></>}
      <div className="flex justify-between gap-3 font-semibold"><span>{TITLES[current]}</span><Amount value={current === 'companyRevenue' ? bucket.companyRevenue : current === 'totalRecognizedExpenses' ? bucket.totalRecognizedExpenses : bucket.netOperatingProfit} currency={currency} /></div>
    </div>}>
    {profit ? <>
      <h3 className="bg-muted/40 px-5 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Earned revenue · {money(bucket.companyRevenue, currency)}</h3><RecordList metric="companyRevenue" view={view} />
      <h3 className="bg-muted/40 px-5 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recognized expenses · {money(bucket.totalRecognizedExpenses, currency)}</h3><RecordList metric="totalRecognizedExpenses" view={view} />
    </> : <RecordList metric={current} view={view} />}
  </Drawer>;
}

/* ───────── Follow-up queues (concept B opens these from the summary rail and university signals) ───────── */

export function FollowUpDrawer({ request, onClose, view, onAction, onOpenApplication }) {
  const current = useLastRequest(request);
  return current ? <FollowUpInner key={current.nonce} open={!!request} request={current} onClose={onClose} view={view} onAction={onAction} onOpenApplication={onOpenApplication} /> : null;
}

function FollowUpInner({ open, request, onClose, view, onAction, onOpenApplication }) {
  const [kind, setKind] = useState(request.kind ?? 'overdue');
  const records = attentionRecords(view);
  const options = CATEGORIES.map(({ key, title }) => ({ value: key, label: `${title.split(' ')[0]} ${records[key].length}` }));
  const rows = records[kind];
  const meta = CATEGORIES.find((category) => category.key === kind);
  return <Drawer open={open} onOpenChange={(next) => !next && onClose()} title="Follow-ups" description={`Current work in ${view.currency} — not limited by the reporting period.`}>
    <div className="space-y-4 p-5">
      <Segmented label="Follow-up queue" fill value={kind} options={options} onChange={setKind} />
      <p className="text-xs text-muted-foreground">{meta.title}: {meta.hint.toLowerCase()}.</p>
      <div className="space-y-3">
        {rows.length ? rows.map((record) => <AttentionItem key={record.id} record={record} highlighted={record.id === request.highlight} onAction={onAction} onOpenApplication={onOpenApplication} />) : <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Nothing in {view.currency}.</p>}
      </div>
    </div>
  </Drawer>;
}
