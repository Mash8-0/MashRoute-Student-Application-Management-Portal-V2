import { useRef } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import Drawer from '../ui/Drawer';
import { recognizedExpenses } from '../../lib/financeDashboard';
import { amountOnly, decimalAmount, financeDate, minorUnits, money, plural } from '../../lib/financeFormat';

// The posted records behind a headline figure. Each line's effect on the figure is shown, and the total is compared with the
// figure on the page, so a total can always be traced and checked.
const TITLES = {
  netOperatingProfit: 'Net operating profit', companyRevenue: 'Earned revenue', totalRecognizedExpenses: 'Recognized expenses', operatingExpenses: 'Operating expenses',
  directCosts: 'Direct costs', commissionReceivable: 'Outstanding university commissions', earnedUnbilled: 'Earned, awaiting claim', conditionalEarned: 'Conditionally earned',
  universityRemittancePayable: 'University remittance payable', cashBalance: 'Cash balance', cashMovement: 'Cash movement', forecastCommission: 'Forecast commission',
};
const ACCOUNTS = {
  companyRevenue: ['REVENUE_COMMISSION', 'REVENUE_FEE'],
  netOperatingProfit: ['REVENUE_COMMISSION', 'REVENUE_FEE', 'DIRECT_COST', 'OPERATING_EXPENSE'],
  totalRecognizedExpenses: ['DIRECT_COST', 'OPERATING_EXPENSE'],
  operatingExpenses: ['OPERATING_EXPENSE'], directCosts: ['DIRECT_COST'],
  commissionReceivable: ['COMMISSION_RECEIVABLE'], earnedUnbilled: ['COMMISSION_UNBILLED'],
  conditionalEarned: ['COMMISSION_CONDITIONAL'], universityRemittancePayable: ['UNIVERSITY_PAYABLE'],
};
const BALANCES = ['cashBalance', 'commissionReceivable', 'earnedUnbilled', 'conditionalEarned', 'universityRemittancePayable'];
const LIMIT = 100;

// Revenue and profit are credit-natured (credit − debit); expenses, assets and cash are debit-natured; liabilities credit-natured.
const effect = (metric, line) => {
  const debit = minorUnits(line.debit), credit = minorUnits(line.credit);
  return ['netOperatingProfit', 'companyRevenue', 'universityRemittancePayable'].includes(metric) ? credit - debit : debit - credit;
};
const isCash = (metric) => metric === 'cashBalance' || metric === 'cashMovement';
const accountLabel = (account) => account.replace(/^CASH:.*/, 'Cash').replaceAll('_', ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase());

export default function RecordsDrawer({ metric: requested, report, filters, onClose }) {
  const last = useRef(requested);
  if (requested) last.current = requested;
  const metric = requested || last.current; // keep the content while the drawer animates out
  const open = !!requested;
  const balance = BALANCES.includes(metric);
  const journals = (balance ? report?.balanceJournals : report?.journals) || [];
  const rows = journals.map((journal) => {
    const lines = (journal.lines || []).filter((line) => (isCash(metric) ? line.account.startsWith('CASH:') : ACCOUNTS[metric]?.includes(line.account)));
    return { journal, lines, total: lines.reduce((sum, line) => sum + effect(metric, line), 0n) };
  }).filter((row) => row.lines.length).sort((a, b) => String(b.journal.effectiveAt).localeCompare(String(a.journal.effectiveAt)));
  const total = rows.reduce((sum, row) => sum + row.total, 0n);
  const bucket = report?.currencies?.find((row) => row.currency === filters.currency);
  const figure = metric === 'totalRecognizedExpenses' ? recognizedExpenses(bucket) : bucket?.[metric];
  const matches = figure != null && minorUnits(figure) === total;
  const shown = rows.slice(0, LIMIT), rest = rows.slice(LIMIT);
  const c = filters.currency;

  return <Drawer open={open} onOpenChange={(next) => !next && onClose()} title={metric ? (TITLES[metric] || 'Financial records') : 'Financial records'}
    description={`${c} · ${balance ? 'All postings' : filters.from || 'Beginning'} through ${filters.to || 'today'}. ${metric === 'forecastCommission' ? 'Contract value still to be earned.' : 'Posted records contributing to this figure.'}`}
    footer={metric !== 'forecastCommission' && <div className="space-y-1.5 text-sm" data-testid="records-total">
      <div className="flex justify-between gap-3 font-semibold"><span>{plural(rows.length, 'record')} total</span><span className="financial-value tabular-nums">{money(decimalAmount(total), c)}</span></div>
      {figure != null && <p className={`flex items-center gap-1.5 text-xs ${matches ? 'text-emerald-700 dark:text-emerald-300' : 'font-medium text-red-700 dark:text-red-300'}`}>{matches ? <CheckCircle2 size={14} aria-hidden="true" /> : <AlertCircle size={14} aria-hidden="true" />}{matches ? `Matches the ${TITLES[metric]?.toLowerCase()} on the page (${money(figure, c)}).` : `Does not match the figure on the page (${money(figure, c)}). Report this.`}</p>}
    </div>}>
    {metric === 'forecastCommission'
      ? <div className="space-y-2 p-5">{report?.forecastComponents?.length ? report.forecastComponents.map((component) => <article key={component.id} className="space-y-2 rounded-lg border border-border p-3 text-sm"><p className="font-semibold">{component.label}</p><p>Still to earn: {money(component.forecastAmount, component.currency)}</p><Link className="text-primary hover:underline" to={`/applications/${component.applicationId}`}>Open application</Link></article>) : <p className="text-sm text-muted-foreground">No unearned contract value for this selection.</p>}</div>
      : rows.length ? <ul className="divide-y divide-border text-sm" data-testid="records-list">
        {shown.map(({ journal, lines, total: own }) => <li key={journal.id} className="space-y-1 px-5 py-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><p className="break-words font-medium">{journal.reference} · {String(journal.kind || '').replaceAll('_', ' ').toLowerCase()}</p><p className="text-xs text-muted-foreground">{financeDate(journal.effectiveAt)}{journal.reason ? ` · ${journal.reason}` : ''}</p></div>
            <span className="financial-value shrink-0 font-semibold tabular-nums">{money(decimalAmount(own), c)}</span>
          </div>
          {lines.map((line) => <p key={line.id || `${line.account}-${line.debit}-${line.credit}`} className="flex justify-between gap-3 text-xs text-muted-foreground"><span>{accountLabel(line.account)}</span><span className="financial-value tabular-nums">Debit {amountOnly(line.debit)} · Credit {amountOnly(line.credit)} {c}</span></p>)}
        </li>)}
        {rest.length > 0 && <li className="flex justify-between gap-3 px-5 py-3 text-muted-foreground"><span>{plural(rest.length, 'earlier record')}</span><span className="financial-value tabular-nums">{money(decimalAmount(rest.reduce((sum, row) => sum + row.total, 0n)), c)}</span></li>}
      </ul> : <p className="px-5 py-8 text-sm text-muted-foreground">No posted records for this selection.</p>}
  </Drawer>;
}
