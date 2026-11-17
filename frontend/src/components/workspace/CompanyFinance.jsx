import { useCallback, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useScopedQuery } from '../../hooks/useScopedQuery';
import FinanceControls, { ApprovalDetails, FINANCE_CONTROL_ACTIONS, financePermissionFor } from './FinanceControls';
import FinanceOverview from './FinanceOverview';
import { financeDate, reportingPeriod } from '../../lib/financeDashboard';
import { Link } from 'react-router-dom';
import { useQueryParams } from '../../hooks/useQueryParams';
import FinanceContextBar from '../finance/FinanceContextBar';
import RecordsDrawer from '../finance/RecordsDrawer';
import { Disclosure, Empty, LedgerRow, Section } from '../finance/sections';
import ErrorState from '../common/ErrorState';
import { CheckCircle2 } from 'lucide-react';
import { decimalAmount, minorUnits, money as formatMoneyExact, plural } from '../../lib/financeFormat';
import { formatStatusLabel } from '../../lib/utils';
import { resolveRange } from '../finance/periods';
import api from '../../api/axios';
import { useAuthStore } from '../../store/authStore';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { LoadingState, RocketLoader, LaunchProgress } from '../ui/loading';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '../ui/dialog';
const titles = {
  VERIFY_STUDENT_PAYMENT: 'Verify student payment',
  REVERSE_STUDENT_PAYMENT: 'Reverse student payment',
  CHANGE_ENTITLEMENT: 'Review agent or staff earning',
  POST_LEGACY_MOVEMENT: 'Review recorded transaction',
  RECORD_LEGACY_REVENUE: 'Review revenue allocation',
  ADJUST_LEGACY_REVENUE: 'Review revenue adjustment',
  REVERSE_JOURNAL: 'Reverse this posting',
  CONFIGURE_POLICY: 'Configure second approval',
  SET_PERMISSION: 'Delegate finance permission',
  LOCK_PERIOD: 'Lock a completed period',
  UNLOCK_PERIOD: 'Unlock a posting period',
  APPROVE_REQUEST: 'Approve and post financial action',
  REJECT_REQUEST: 'Reject financial action',
  CREATE_DOCUMENT: 'Create receipt or adjustment document',
  EXPENSE_TEMPLATE: 'Save recurring template',
  HOLD_EXPENSE: 'Hold expense',
  LINK_RETAINED_INCOME: 'Link existing retained income',
  CREATE_ACCOUNT: 'Add cash or bank account',
  CONTRACT: 'Add contract version',
  ASSIGN_CONTRACT: 'Assign contract to application',
  RECOGNIZE: 'Recognize earned commission',
  CLAIM_ELIGIBILITY: 'Confirm claim eligibility',
  CREATE_CLAIM: 'Create university claim',
  CLAIM_STATUS: 'Update claim',
  RETENTION: 'Retain earned commission',
  RECEIPT: 'Record bank receipt',
  ALLOCATE_RECEIPT: 'Allocate receipt to claim',
  EXPENSE: 'Record expense',
  APPROVE_EXPENSE: 'Approve expense',
  PAY_EXPENSE: 'Pay expense',
  REMIT: 'Remit university funds',
  TRANSFER: 'Transfer between accounts',
  OPENING_BALANCE: 'Record opening balance',
  CREDIT_COMMISSION: 'Credit or claw back commission',
  REFUND_FUNDS: 'Refund student funds',
  OWNER_WITHDRAWAL: 'Record owner withdrawal',
  RECONCILE_RECEIPT: 'Reconcile bank receipt',
};
const definitions = {
  REVERSE_JOURNAL: ['journalId'],
  CONFIGURE_POLICY: ['MYRThreshold', 'BDTThreshold'],
  SET_PERMISSION: ['userId', 'action', 'enabled'],
  LOCK_PERIOD: ['currency', 'lockedThrough'],
  UNLOCK_PERIOD: ['currency'],
  APPROVE_REQUEST: [],
  REJECT_REQUEST: [],
  CREATE_DOCUMENT: ['journalId', 'documentType', 'recipientName'],
  EXPENSE_TEMPLATE: ['name', 'cadence'],
  HOLD_EXPENSE: ['expenseId'],
  LINK_RETAINED_INCOME: ['componentId', 'journalId', 'amount'],
  CREATE_ACCOUNT: ['name', 'currency'],
  CONTRACT: [
    'universityId',
    'name',
    'currency',
    'effectiveFrom',
    'programme',
    'intake',
  ],
  ASSIGN_CONTRACT: ['applicationId', 'contractId', 'eligibleBase'],
  RECOGNIZE: ['componentId', 'amount', 'conditional'],
  CLAIM_ELIGIBILITY: ['componentId'],
  CREATE_CLAIM: ['universityId', 'currency', 'dueDate'],
  CLAIM_STATUS: ['claimId', 'status'],
  RETENTION: ['componentId', 'amount'],
  RECEIPT: [
    'kind',
    'universityId',
    'applicationId',
    'componentId',
    'accountId',
    'currency',
    'amount',
    'bankCharges',
    'withholding',
  ],
  ALLOCATE_RECEIPT: ['receiptId', 'claimLineId', 'amount'],
  EXPENSE: [
    'applicationId',
    'classification',
    'category',
    'payee',
    'currency',
    'amount',
    'dueDate',
  ],
  APPROVE_EXPENSE: ['expenseId'],
  PAY_EXPENSE: ['expenseId', 'accountId', 'amount'],
  REMIT: ['applicationId', 'accountId', 'currency', 'amount'],
  TRANSFER: ['fromAccountId', 'toAccountId', 'currency', 'amount'],
  OPENING_BALANCE: ['accountId', 'currency', 'amount'],
  CREDIT_COMMISSION: ['componentId', 'amount'],
  REFUND_FUNDS: [
    'applicationId',
    'liability',
    'accountId',
    'currency',
    'amount',
  ],
  OWNER_WITHDRAWAL: ['accountId', 'currency', 'amount'],
  RECONCILE_RECEIPT: ['receiptId'],
};
const labels = {
  MYRThreshold: 'MYR threshold (blank disables)',
  BDTThreshold: 'BDT threshold (blank disables)',
  userId: 'Staff member',
  action: 'Permission',
  enabled: 'Permission enabled',
  lockedThrough: 'Lock through date',
  companyRevenue: 'Earned revenue',
  netOperatingProfit: 'Net operating profit',
  totalRecognizedExpenses: 'Recognized expenses',
  commissionReceivable: 'Outstanding university commissions',
  earnedUnbilled: 'Earned, awaiting claim',
  operatingExpenses: 'Operating expenses',
  directCosts: 'Direct costs',
  cashBalance: 'Recorded cash',
  name: 'Name',
  universityId: 'University',
  applicationId: 'Application',
  contractId: 'Contract version',
  componentId: 'Commission component',
  accountId: 'Bank / cash account',
  fromAccountId: 'From account',
  toAccountId: 'To account',
  expenseId: 'Expense',
  claimId: 'Claim',
  claimLineId: 'Approved claim line',
  receiptId: 'Bank receipt',
  effectiveAt: 'Transaction / decision date',
  effectiveFrom: 'Contract starts',
  dueDate: 'Due date',
  evidenceId: 'Supporting file',
  eligibleBase: 'Eligible tuition base',
  conditional: 'Entitlement still has contractual conditions',
  bankCharges: 'Bank charges',
  withholding: 'Withholding recoverable',
};
const label = (k) =>
  labels[k] ||
  k.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase());
const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(
    new Date(),
  );
const sourceActions = new Set(['VERIFY_STUDENT_PAYMENT', 'REVERSE_STUDENT_PAYMENT', 'CHANGE_ENTITLEMENT', 'POST_LEGACY_MOVEMENT', 'RECORD_LEGACY_REVENUE', 'ADJUST_LEGACY_REVENUE']);
const blankTerm = () => ({
  key: crypto.randomUUID(),
  label: '',
  method: 'FIXED',
  amount: '',
  rate: '',
  baseName: 'Eligible tuition',
  earningCondition: '',
  claimCondition: '',
  settlementMethod: 'CLAIM',
});
export default function CompanyFinance({ section = 'Overview', actionSlot = null }) {
  const user = useAuthStore(s => s.user);
  return <CompanyFinanceWorkspace key={`${user?.tenantId}:${user?.id}`} section={section} actionSlot={actionSlot} />;
}

function CompanyFinanceWorkspace({ section, actionSlot }) {
  const user = useAuthStore((s) => s.user),
    storageKey = `finance-operation:${user?.tenantId || 'platform'}:${user?.id}`;
  const [params, changeFilters] = useQueryParams();
  const range = useMemo(() => resolveRange(params.get('period'), params.get('from'), params.get('to')), [params]);
  const filters = useMemo(() => ({
    currency: params.get('currency') === 'BDT' ? 'BDT' : 'MYR', from: range.from, to: range.to, compare: true,
    ...(params.get('universityId') ? { universityId: params.get('universityId') } : {}),
    ...(params.get('applicationId') ? { applicationId: params.get('applicationId') } : {}),
    ...(params.get('intake') ? { intake: params.get('intake') } : {}),
  }), [params, range]);
  const [error, setError] = useState(''),
    [action, setAction] = useState(''),
    [form, setForm] = useState({}),
    [terms, setTerms] = useState([blankTerm()]),
    [selected, setSelected] = useState([]),
    [busy, setBusy] = useState(false),
    [pending, setPending] = useState(() => {
      try {
        return JSON.parse(sessionStorage.getItem(storageKey));
      } catch {
        return null;
      }
    }),
    [progress, setProgress] = useState(null),
    [message, setMessage] = useState(''),
    [approvalRequired, setApprovalRequired] = useState(false),
    [editingApproval, setEditingApproval] = useState(null),
    [drilldown, setDrilldown] = useState(null);
  const drilldownTrigger = useRef(null);
  const actionTrigger = useRef(null);
  const actionHeading = useRef(null);
  const showDrilldown = metric => { drilldownTrigger.current = document.activeElement; setDrilldown(metric); };
  const fetchWorkspace = useCallback(async signal => (await api.get('/finance/ledger/workspace', { signal })).data.data, []);
  const fetchReport = useCallback(async signal => (await api.get('/finance/ledger/report', { params: filters, signal })).data.data, [filters]);
  const identity = JSON.stringify([user?.tenantId, user?.id]);
  const workspaceQuery = useScopedQuery(identity, fetchWorkspace, { cache: true });
  const reportQuery = useScopedQuery(`${identity}:${JSON.stringify(filters)}`, fetchReport, { cache: true });
  const workspace = workspaceQuery.data, report = reportQuery.data;
  const loading = workspaceQuery.loading || reportQuery.loading;
  const loadError = workspaceQuery.error || reportQuery.error;
  const load = () => Promise.all([workspaceQuery.reload(), reportQuery.reload()]);
  const open = (kind, preset = {}, approval = null, returnTarget = document.activeElement) => {
    actionTrigger.current = returnTarget;
    setEditingApproval(approval);
    setApprovalRequired(false);
    setAction(kind);
    setForm(sourceActions.has(kind) ? { ...preset } : {
      currency: filters.currency,
      effectiveAt: today(),
      effectiveFrom: today(),
      dueDate: today(),
      kind: 'UNIVERSITY',
      classification: 'DIRECT',
      status: 'SUBMITTED',
      bankCharges: '0',
      withholding: '0',
      ...preset,
    });
    setTerms([blankTerm()]);
    setSelected(preset.componentIds || []);
    setError('');
  };
  const finish = async (job) => {
    sessionStorage.removeItem(storageKey);
    setPending(null);
    setAction('');
    setMessage(job?.kind === 'REQUEST_APPROVAL' ? 'Submitted for a second approval. No financial posting has been made.' : job?.kind === 'EDIT_APPROVAL' ? 'Pending request updated. The new revision requires review.' : 'Saved. Financial balances have been updated.');
    await load();
  };
  const commit = async (job) => {
    setBusy(true);
    setError('');
    try {
      await api.post(
        job.kind === 'CREATE_DOCUMENT'
          ? '/invoices/company'
          : `/finance/ledger/actions/${job.kind}`,
        job.body,
        { headers: { 'Idempotency-Key': job.key }, timeout: 25000 },
      );
      await finish(job);
    } catch (e) {
      if (e.response && e.response.status < 500) {
        sessionStorage.removeItem(storageKey);
        setPending(null);
        setError(e.response.data?.message || 'Check the values and try again');
        if (e.response.status === 409 && e.response.data?.message?.includes('Second approval required')) setApprovalRequired(true);
      } else {
        setError(
          'The result is unconfirmed. Check the operation before retrying.',
        );
      }
    } finally {
      setBusy(false);
    }
  };
  const submit = async (event) => {
    event.preventDefault();
    if (busy || pending) return;
    let body = { ...form };
    for (const key of Object.keys(body)) if (body[key] === '') delete body[key];
    if (action === 'CONTRACT')
      body.terms = {
        components: terms.map((t) => ({
          ...t,
          ...(t.method === 'PERCENTAGE'
            ? { amount: undefined }
            : { rate: undefined, baseName: undefined }),
        })),
      };
    if (action === 'ASSIGN_CONTRACT') {
      const contract = workspace.contracts.find(
        (c) => c.id === form.contractId,
      );
      body.eligibleBases = Object.fromEntries(
        (contract?.terms.components || [])
          .filter((t) => t.method === 'PERCENTAGE')
          .map((t) => [t.baseName, form.eligibleBase]),
      );
      delete body.eligibleBase;
    }
    if (action === 'CREATE_CLAIM') body.componentIds = selected;
    if (action === 'ALLOCATE_RECEIPT') {
      body.allocations = [
        { claimLineId: form.claimLineId, amount: form.amount },
      ];
      delete body.claimLineId;
      delete body.amount;
    }
    if (action === 'CONFIGURE_POLICY') {
      body = { expectedVersion: form.expectedVersion, reason: form.reason, thresholds: { MYR: form.MYRThreshold || null, BDT: form.BDTThreshold || null } };
    }
    const job = { key: crypto.randomUUID(), kind: editingApproval ? 'EDIT_APPROVAL' : approvalRequired ? 'REQUEST_APPROVAL' : action,
      body: editingApproval ? { approvalId: editingApproval.id, revision: editingApproval.revision, payload: body } : approvalRequired ? { kind: action, payload: body } : body };
    sessionStorage.setItem(storageKey, JSON.stringify(job));
    setPending(job);
    await commit(job);
  };
  const reconcile = async () => {
    if (!pending || busy) return;
    setBusy(true);
    try {
      await api.get(`/finance/ledger/operations/${pending.key}`);
      await finish(pending);
    } catch (e) {
      if (e.response?.status === 404) {
        setBusy(false);
        await commit(pending);
        return;
      }
      setError(
        'Could not confirm the operation. Keep this ID and try checking again.',
      );
    } finally {
      setBusy(false);
    }
  };
  const options = (key) => {
    const w = workspace || {};
    const staticValues = {
      action: ['READ', 'RECORD', 'APPROVE', 'PAY', 'REVERSE'],
      documentType: ['RECEIPT', 'CREDIT_NOTE', 'DEBIT_NOTE'],
      cadence: ['MONTHLY', 'QUARTERLY', 'YEARLY'],
      currency: ['MYR', 'BDT'],
      kind: ['UNIVERSITY', 'ADVANCE', 'CAPITAL', 'LOAN', 'STUDENT_DEPOSIT'],
      classification: ['DIRECT', 'OPERATING'],
      status: [
        'SUBMITTED',
        'ACKNOWLEDGED',
        'APPROVED',
        'PARTIALLY_APPROVED',
        'DISPUTED',
        'REJECTED',
        'CANCELLED',
      ],
      liability: ['STUDENT_CREDIT', 'STUDENT_DEPOSIT', 'UNIVERSITY_PAYABLE'],
    };
    if (key === 'journalId')
      return (report?.journals || []).map((r) => [
        r.id,
        `${r.reference} · ${r.kind.replaceAll('_', ' ')}`,
      ]);
    if (staticValues[key])
      return staticValues[key].map((v) => [v, v.replaceAll('_', ' ')]);
    const model = {
      userId: 'staff',
      universityId: 'universities',
      applicationId: 'applications',
      contractId: 'contracts',
      componentId: 'components',
      accountId: 'accounts',
      fromAccountId: 'accounts',
      toAccountId: 'accounts',
      claimId: 'claims',
      expenseId: 'expenses',
      receiptId: 'receipts',
    }[key];
    if (key === 'claimLineId')
      return (w.claims || [])
        .filter((c) => ['APPROVED', 'PARTIALLY_APPROVED'].includes(c.status))
        .flatMap((c) =>
          c.lines.map((l) => [
            l.id,
            `${c.reference} · ${w.components.find((p) => p.id === l.componentId)?.label || 'Commission'} · ${l.amount} ${c.currency}`,
          ]),
        );
    return model
      ? (w[model] || []).map((r) => [
          r.id,
          [
            r.name || (r.firstName ? `${r.firstName} ${r.lastName}` : '') || r.referenceNo || r.reference || r.label || r.payee,
            r.version ? `v${r.version}` : '',
            r.amount || r.expectedAmount || r.grossAmount || '',
            r.currency || '',
            r.status || '',
          ]
            .filter(Boolean)
            .join(' · '),
        ])
      : null;
  };
  const field = (key, required = false) => {
    const opts = options(key);
    return (
      <label key={key} className="block space-y-1.5 text-sm">
        <span>
          {label(key)}
          {!required && key !== 'conditional' ? ' (optional)' : ''}
        </span>
        {['conditional', 'enabled'].includes(key) ? (
          <input
            type="checkbox"
            checked={!!form[key]}
            onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
          />
        ) : opts ? (
          <select
            required={required}
            className="w-full rounded-lg border bg-background p-2.5"
            value={form[key] || ''}
            onChange={(e) => {
              setForm({ ...form, [key]: e.target.value });
              if (action === 'CREATE_CLAIM' && ['currency', 'universityId'].includes(key)) setSelected([]);
            }}
          >
            <option value="">Choose {label(key).toLowerCase()}</option>
            {opts.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        ) : (
          <>
            <Input
              required={required}
              type={
                /At$|Date$|effectiveFrom|lockedThrough/.test(key)
                  ? 'date'
                  : /amount|Charges|withholding|eligibleBase|Threshold/i.test(key)
                    ? 'number'
                    : 'text'
              }
              step="0.01"
              min="0"
              list={key === 'category' ? 'expense-categories-list' : undefined}
              placeholder={key === 'category' ? 'e.g. Facebook ad, Office rent, Staff salary' : undefined}
              value={form[key] || ''}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
            />
            {key === 'category' && (
              <datalist id="expense-categories-list">
                <option value="Facebook ad" />
                <option value="Airport pickup" />
                <option value="Staff salary" />
                <option value="Office rent" />
                <option value="Electricity bills" />
                <option value="Air ticket subsidy" />
                <option value="Accommodation deposit" />
                <option value="EMGS / visa waiver fee" />
                <option value="Marketing & promotions" />
                <option value="Office supplies & utilities" />
                <option value="Internet & telecom" />
              </datalist>
            )}
          </>
        )}
      </label>
    );
  };
  const download = async (ext) => {
    setBusy(true);
    try {
      const r = await api.get(`/finance/ledger/report.${ext}`, {
          params: filters,
          responseType: 'blob',
        }),
        url = URL.createObjectURL(r.data),
        a = document.createElement('a');
      a.href = url;
      a.download = `company-finance.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError('Report could not be generated. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const statementDownload = async (format) => {
    if (!filters.universityId) return;
    setBusy(true);
    try {
      const r = await api.get(
          `/invoices/statement/university/${filters.universityId}`,
          { params: { ...filters, format }, responseType: 'blob' },
        ),
        url = URL.createObjectURL(r.data),
        a = document.createElement('a');
      a.href = url;
      a.download = `university-statement.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e.response?.data?.message || 'Statement could not load');
    } finally {
      setBusy(false);
    }
  };
  // Exact decimal formatting with grouping; an unexpected value is shown as received rather than hiding the whole page.
  const money = (value, ccy = filters.currency) => { try { return formatMoneyExact(value || '0.00', ccy); } catch { return `${ccy} ${value}`; } };
  const issueClaimInvoice = async (claim) => {
    setBusy(true);
    try {
      const draft = await api.post('/invoices/company', { claimId: claim.id, effectiveAt: today() }, { headers: { 'Idempotency-Key': `claim-invoice:${claim.id}` } });
      await api.post(`/invoices/${draft.data.data.id}/generate`);
      setMessage('Claim invoice issued. Open Invoices/folios to download it.');
    } catch (e) {
      setError(e.response?.data?.message || 'Invoice generation failed; retry uses the existing claim invoice');
    } finally {
      setBusy(false);
    }
  };
  const canIssueDocuments = ['TENANT_ADMIN', 'SUPER_ADMIN'].includes(user?.role);
  const primaryAction = { Overview: { kind: 'CREATE_CLAIM', label: 'Create claim' }, 'University commissions/claims': { kind: 'CREATE_CLAIM', label: titles.CREATE_CLAIM }, Expenses: { kind: 'EXPENSE', label: titles.EXPENSE } }[section];
  const canAction = kind => (kind !== 'CREATE_DOCUMENT' || canIssueDocuments) && (workspace?.controls?.permissions || (canIssueDocuments ? ['READ', 'RECORD', 'APPROVE', 'PAY', 'REVERSE', 'CONFIGURE'] : [])).includes(financePermissionFor(kind));
  const quick = (kind, preset = {}) => canAction(kind) && (
    <Button
      size="sm"
      variant="outline"
      disabled={!!pending}
      onClick={() => open(kind, preset)}
    >
      {titles[kind]}
    </Button>
  );
  if (!workspace && !loadError && !error)
    return (
      <LoadingState label="Loading company finance…" variant="cards" rows={6} />
    );
  return (
    <div className="space-y-5">
      {loadError && <ErrorState compact title={loadError.response?.data?.message || 'Finance could not load. Try again.'} message={report ? 'Showing the last successful figures for this selection.' : undefined}
        onRetry={load} retryLabel="Retry finance" retrying={loading} />}
      {error && <ErrorState compact title={error} />}
      {message && <p role="status" className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-sm font-medium text-emerald-700 dark:text-emerald-300"><CheckCircle2 size={16} aria-hidden="true" />{message}</p>}
      {pending && (
        <div className="rounded-xl border bg-muted p-4 text-sm">
          <p>
            A financial operation needs confirmation. Operation {pending.key}
          </p>
          <Button className="mt-2" disabled={busy} onClick={reconcile}>
            {busy ? 'Checking…' : 'Check result / safely resume'}
          </Button>
        </div>
      )}
      {/* Each section has at most one primary action, and it lives in the page header. */}
      {actionSlot && primaryAction && canAction(primaryAction.kind) && createPortal(
        <Button disabled={!!pending} onClick={() => open(primaryAction.kind)}>{primaryAction.label}</Button>, actionSlot)}
      {['Overview', 'Reports'].includes(section) && (
        <>
          <FinanceContextBar filters={filters} range={range} onChange={changeFilters} loading={reportQuery.loading} updating={reportQuery.updating || workspaceQuery.updating} asOf={workspace?.asOf} onRefresh={load}>
            {section === 'Reports' && <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4">

                <label className="text-sm">
                  University
                  <select
                    className="ml-2 rounded border bg-background p-2"
                    value={filters.universityId || ''}
                    onChange={(e) =>
                      changeFilters({ universityId: e.target.value })
                    }
                  >
                    <option value="">All universities</option>
                    {workspace?.universities.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm">
                  Application
                  <select aria-label="Application filter" className="ml-2 rounded border bg-background p-2" value={filters.applicationId || ''} onChange={event => changeFilters({ applicationId: event.target.value })}>
                    <option value="">All applications</option>
                    {workspace?.applications.map(application => <option key={application.id} value={application.id}>{application.referenceNo}</option>)}
                  </select>
                </label>
                <label className="text-sm">
                  Intake
                  <Input
                    value={filters.intake || ''}
                    onChange={(e) =>
                      changeFilters({ intake: e.target.value })
                    }
                    placeholder="Exact intake name"
                  />
                </label>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => download('csv')}
                >
                  Export CSV
                </Button>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => download('pdf')}
                >
                  Export PDF
                </Button>

            </div>}
          </FinanceContextBar>
          {!report && <p role="status" className="text-sm text-muted-foreground">{loading ? "Loading figures for this selection…" : "Figures are unavailable for this selection."}</p>}
          {section === 'Overview' ? <FinanceOverview
            report={report} workspace={workspace} filters={filters} range={range} queries={{ report: reportQuery, workspace: workspaceQuery }}
            onRecords={showDrilldown} onAction={(kind, preset, trigger) => open(kind, preset, null, trigger)} onEdit={(request, trigger) => open(request.kind, request.payload, request, trigger)}
            canAction={canAction} pending={!!pending} userId={user?.id}
          /> : <>
            <p className="text-xs text-muted-foreground">{report?.basis}. Profit reflects the selected period; balance accounts are as of the end date.</p>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {['netOperatingProfit', 'companyRevenue', 'totalRecognizedExpenses', 'cashBalance', 'cashMovement', 'commissionReceivable', 'forecastCommission', 'earnedUnbilled', 'conditionalEarned', 'universityRemittancePayable'].map(key => <article key={key} className="rounded-xl border bg-card p-5">
                <p className="text-sm text-muted-foreground">{label(key)}</p>
                <p className="financial-value mt-2 text-2xl font-semibold tabular-nums">{report ? money(report.currencies[0]?.[key]) : '—'}</p>
                {report && <Button size="sm" variant="link" className="mt-2 h-auto p-0" onClick={() => showDrilldown(key)}>View records<span className="sr-only"> for {label(key)}</span></Button>}
              </article>)}
            </div>
          </>}
          {section === 'Reports' && (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                {Object.entries(report?.currencies[0] || {})
                  .filter(
                    ([k]) =>
                      ![
                        'currency',
                        'companyRevenue',
                        'netOperatingProfit',
                      ].includes(k),
                  )
                  .map(([k, v]) => (
                    <div className="rounded-lg border p-3" key={k}>
                      <p className="text-xs text-muted-foreground">
                        {label(k)}
                      </p>
                      <p className="mt-1 font-medium">{money(v)}</p>
                    </div>
                  ))}
              </div>
              {report?.comparison && (
                <div className="rounded-xl border p-4">
                  <h3 className="font-semibold">
                    Compared with previous period
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {new Date(report.comparison.from).toLocaleDateString()} –{' '}
                    {new Date(report.comparison.to).toLocaleDateString()}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-6">
                    {[
                      'companyRevenue',
                      'netOperatingProfit',
                      'cashMovement',
                    ].map((k) => (
                      <div key={k}>
                        <p className="text-xs text-muted-foreground">
                          {label(k)} change
                        </p>
                        <strong>
                          {money(report.comparison.deltas[0]?.[k])}
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {filters.universityId && (
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => statementDownload('pdf')}
                  >
                    University statement PDF
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => statementDownload('csv')}
                  >
                    University statement CSV
                  </Button>
                </div>
              )}
              <h3 className="font-semibold">Profit by application</h3>
              {report?.profitByApplication.map((r, i) => (
                <div
                  key={`${r.applicationId}-${i}`}
                  className="flex flex-wrap justify-between gap-3 rounded border p-3"
                >
                  <span>
                    {workspace?.applications.find(
                      (a) => a.id === r.applicationId,
                    )?.referenceNo || 'General company costs'}{' '}
                    ·{' '}
                    {workspace?.universities.find(
                      (u) => u.id === r.universityId,
                    )?.name || 'Company'}
                  </span>
                  <span>
                    Revenue {money(r.revenue, r.currency)} · Net profit{' '}
                    {money(r.netProfit, r.currency)}
                  </span>
                </div>
              ))}
              <h3 className="font-semibold">University claim aging</h3>
              {report?.aging.length ? (
                report.aging.map((r) => (
                  <div
                    key={r.id}
                    className="flex justify-between gap-3 rounded border p-3"
                  >
                    <span>
                      {r.reference} · {r.bucket} days
                    </span>
                    <strong>{money(r.outstanding, r.currency)}</strong>
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">
                  No outstanding claims in this period.
                </p>
              )}
              <h3 className="font-semibold">Posting history</h3>
              {report?.journals.map((r) => (
                <details key={r.id} className="rounded-lg border p-3">
                  <summary className="cursor-pointer text-sm">
                    {new Date(r.effectiveAt).toLocaleDateString()} ·{' '}
                    {r.reference} · {r.kind.replaceAll('_', ' ')}
                  </summary>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {r.reason}
                  </p>
                  <div className="mt-3">
                    {quick('CREATE_DOCUMENT', { journalId: r.id })}
                    {quick('REVERSE_JOURNAL', { journalId: r.id })}
                  </div>
                </details>
              ))}
            </>
          )}
        </>
      )}
      {section === 'University commissions/claims' && (
        <>
          <div role="group" aria-label="More claim actions" className="flex flex-wrap items-center gap-2">
            {['RECEIPT', 'ALLOCATE_RECEIPT', 'ASSIGN_CONTRACT', 'CONTRACT', 'REMIT'].map((k) => <span key={k}>{quick(k)}</span>)}
          </div>
          <p className="text-sm text-muted-foreground">
            Expected amounts become income only after an authorized recognition decision. Claims and receipts settle that income.
          </p>
          <Section title="Application commission schedule" description="What each application is expected to earn, and where it stands.">
            {workspace?.components.map((r) => {
              const application = workspace.applications.find((a) => a.id === r.applicationId);
              const owing = Number(r.unbilledAmount) > 0 || Number(r.receivableAmount) > 0;
              return <LedgerRow key={r.id} title={r.label} amount={money(r.expectedAmount, r.currency)} status={r.recognitionState}
                meta={[application?.referenceNo, application?.program, r.snapshot?.version != null && `Contract v${r.snapshot.version}`].filter(Boolean).join(' · ')}
                note={owing ? `${money(r.unbilledAmount, r.currency)} earned and not yet claimed · ${money(r.receivableAmount, r.currency)} claimed and unpaid` : undefined}
                actions={<>
                  {quick('RECOGNIZE', { componentId: r.id, amount: r.expectedAmount })}
                  {!r.claimEligible && quick('CLAIM_ELIGIBILITY', { componentId: r.id })}
                  {r.snapshot?.term?.settlementMethod === 'RETENTION' && quick('RETENTION', { componentId: r.id })}
                  {r.snapshot?.term?.settlementMethod === 'RETENTION' && quick('LINK_RETAINED_INCOME', { componentId: r.id })}
                  {quick('CREDIT_COMMISSION', { componentId: r.id })}
                </>} />;
            })}
            {!workspace?.components.length && <Empty title="No commission schedule yet" description="Add a university contract, then assign it to an application to build its commission schedule." />}
          </Section>
          <Section title="University claims" description="Claims sent to universities, newest first.">
            {workspace?.claims.map((r) => {
              const claimed = r.lines.reduce((sum, line) => sum + minorUnits(line.amount), 0n);
              const overdue = r.dueDate && !['APPROVED', 'PARTIALLY_APPROVED', 'SETTLED', 'CANCELLED', 'REJECTED'].includes(r.status) && Date.parse(r.dueDate) < Date.now();
              const waitingForSubmission = r.status === 'DRAFT';
              return <LedgerRow key={r.id} title={r.reference} amount={money(decimalAmount(claimed), r.currency)} status={r.status}
                meta={`Due ${financeDate(r.dueDate)}${overdue ? ' · overdue' : ''} · ${plural(r.lines.length, 'application line')}`}
                actions={<>
                  {quick('CLAIM_STATUS', { claimId: r.id })}
                  {canIssueDocuments && <Button variant="outline" size="sm" disabled={busy || waitingForSubmission} aria-describedby={waitingForSubmission ? `invoice-hint-${r.id}` : undefined}
                    onClick={() => issueClaimInvoice(r)}>Issue claim invoice</Button>}
                  {canIssueDocuments && waitingForSubmission && <span id={`invoice-hint-${r.id}`} className="text-xs text-muted-foreground">Submit the claim before issuing its invoice.</span>}
                </>}>
                <Disclosure label={`Show ${plural(r.lines.length, 'application line')}`}>
                  <ul className="divide-y divide-border rounded-lg border border-border text-sm">
                    {r.lines.map((line) => {
                      const application = workspace.applications.find((a) => a.id === line.applicationId);
                      return <li key={line.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-3 py-2">
                        <span className="min-w-0"><span className="font-medium">{application?.referenceNo || 'Application'}</span><span className="block text-xs text-muted-foreground">{[line.snapshot?.term?.label, line.snapshot?.programme, line.snapshot?.intake].filter(Boolean).join(' · ')}</span></span>
                        <span className="text-right"><span className="financial-value block">{money(line.amount, r.currency)}</span>{line.approvedAmount != null && <span className="financial-value block text-xs text-muted-foreground">{money(line.approvedAmount, r.currency)} approved</span>}</span>
                      </li>;
                    })}
                  </ul>
                </Disclosure>
              </LedgerRow>;
            })}
            {!workspace?.claims.length && <Empty title="No university claims yet" description="Commission that is earned and eligible appears under Ready to claim on the Overview, where a claim can be created." />}
          </Section>
        </>
      )}
      {section === 'Expenses' && (
        <>
          <p className="text-sm text-muted-foreground">
            Approve an incurred expense once. Partial payments reduce its payable without reducing profit again.
          </p>
          <Section title="Expenses" description="Direct costs and operating expenses, newest first.">
            {workspace?.expenses.map((r) => (
              <LedgerRow key={r.id} title={`${r.category} · ${r.payee}`} amount={money(r.amount, r.currency)} status={r.status}
                meta={[formatStatusLabel(r.classification), r.dueDate && `Due ${financeDate(r.dueDate)}`].filter(Boolean).join(' · ')}
                note={['APPROVED', 'PARTIALLY_PAID', 'PAID'].includes(r.status) && r.payableAmount != null
                  ? `${money(decimalAmount(minorUnits(r.amount) - minorUnits(r.payableAmount)), r.currency)} paid · ${money(r.payableAmount, r.currency)} still payable` : undefined}
                actions={<>
                  {['DRAFT', 'HELD'].includes(r.status) ? quick('APPROVE_EXPENSE', { expenseId: r.id })
                    : ['APPROVED', 'PARTIALLY_PAID'].includes(r.status) ? quick('PAY_EXPENSE', { expenseId: r.id }) : null}
                  {r.status === 'DRAFT' && quick('HOLD_EXPENSE', { expenseId: r.id })}
                  {['DIRECT', 'OPERATING'].includes(r.classification) && quick('EXPENSE_TEMPLATE', {
                    name: r.category,
                    template: { classification: r.classification, category: r.category, payee: r.payee, currency: r.currency, amount: r.amount, applicationId: r.applicationId },
                  })}
                </>} />
            ))}
            {!workspace?.expenses.length && <Empty title="No expenses recorded" description="Record your first direct cost or operating expense." />}
          </Section>
          {!!workspace?.templates.length && (
            <Section title="Recurring templates" description="Create a draft only when a real bill is incurred, then attach its evidence.">
              {workspace.templates.map((t) => <LedgerRow key={t.id} title={t.name} meta={formatStatusLabel(t.cadence)} actions={quick('EXPENSE', t.template)} />)}
            </Section>
          )}
        </>
      )}
      {section === 'Accounts/reconciliation' && (
        <>
          <div role="group" aria-label="Account actions" className="flex flex-wrap items-center gap-2">
            {['CREATE_ACCOUNT', 'OPENING_BALANCE', 'TRANSFER', 'RECEIPT', 'REFUND_FUNDS', 'OWNER_WITHDRAWAL'].map((k) => <span key={k}>{quick(k)}</span>)}
          </div>
          <Section title="Cash and bank accounts">
            <div className="grid gap-3 sm:grid-cols-2">
              {workspace?.accounts.map((r) => <LedgerRow key={r.id} title={r.name} amount={money(r.balance || '0.00', r.currency)} status={r.active ? 'ACTIVE' : 'ARCHIVED'} meta={`${r.currency} account`} />)}
            </div>
            {!workspace?.accounts.length && <Empty title="No accounts yet" description="Add a cash or bank account to start recording receipts and payments." />}
          </Section>
          <Section title="Bank receipts" description="Money received, and whether it has been matched to the bank statement.">
            {workspace?.receipts.map((r) => <LedgerRow key={r.id} title={r.reference} amount={money(r.grossAmount, r.currency)}
              status={r.reconciledAt ? 'RECONCILED' : 'AWAITING_BANK_MATCH'} statusLabel={r.reconciledAt ? 'Reconciled' : 'Awaiting bank match'}
              meta={`${formatStatusLabel(r.kind)} · Received ${financeDate(r.receivedAt)}`}
              actions={!r.reconciledAt ? quick('RECONCILE_RECEIPT', { receiptId: r.id }) : null} />)}
            {!workspace?.receipts.length && <Empty title="No bank receipts yet" description="Receipts you record appear here until they are matched to the bank statement." />}
          </Section>
          {!!workspace?.exceptions.filter((r) => r.status === 'EXCEPTION').length && <Section title="Historical records needing review" description="Older records that could not be placed in the ledger automatically.">
            {workspace.exceptions.filter((r) => r.status === 'EXCEPTION').map((r) => <LedgerRow key={r.id} title={`${r.sourceType} · ${r.sourceId}`} status="EXCEPTION" statusLabel="Needs review" note={r.explanation} />)}
          </Section>}
        </>
      )}
      {section === 'Accounts/reconciliation' && <FinanceControls configuration controls={workspace?.controls} staff={workspace?.staff} userId={user?.id} onAction={open} onEdit={request => open(request.kind, request.payload, request)} />}
      <RecordsDrawer metric={drilldown} report={report} filters={filters} onClose={() => setDrilldown(null)} />
      <Dialog
        open={!!action}
        onOpenChange={(v) => {
          if (!v && !busy) setAction('');
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto data-[state=closed]:animate-none sm:max-w-2xl" overlayClassName="data-[state=closed]:animate-none"
          onKeyDownCapture={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (!busy) setAction(''); } }}
          onOpenAutoFocus={event => { event.preventDefault(); actionHeading.current?.focus(); }}
          onCloseAutoFocus={event => { event.preventDefault(); const target = actionTrigger.current?.isConnected ? actionTrigger.current : document.querySelector('nav[aria-label="Finance sections"] button[aria-pressed="true"]'); target?.focus(); }}>

          <DialogHeader>
            <DialogTitle ref={actionHeading} tabIndex={-1} className="outline-none">{editingApproval ? `Edit pending request: ${titles[action]}` : titles[action]}</DialogTitle>
            <DialogDescription>
              Record the business decision and its supporting details. Amounts
              use the selected currency.
            </DialogDescription>
          </DialogHeader>
          {['APPROVE_REQUEST', 'REJECT_REQUEST'].includes(action) && workspace?.controls?.approvals?.find(request => request.id === form.approvalId) && <ApprovalDetails request={workspace.controls.approvals.find(request => request.id === form.approvalId)} />}
          {editingApproval && sourceActions.has(action) && <ApprovalDetails request={editingApproval} />}
          <form onSubmit={submit} className="space-y-5">
            <fieldset
              disabled={busy || !!pending}
              className="grid gap-4 sm:grid-cols-2"
            >
              {(definitions[action] || []).map((k) =>
                field(
                  k,
                  ![
                    'programme',
                    'intake',
                    'applicationId',
                    'componentId',
                    'universityId',
                    'eligibleBase',
                    'bankCharges',
                    'withholding',
                    'conditional',
                    'MYRThreshold',
                    'BDTThreshold',
                  ].includes(k),
                ),
              )}
              {action !== 'CREATE_ACCOUNT' && !FINANCE_CONTROL_ACTIONS.has(action) && !sourceActions.has(action) && field('effectiveAt', true)}
              {!FINANCE_CONTROL_ACTIONS.has(action) && !sourceActions.has(action) && !['CREATE_ACCOUNT', 'CONTRACT', 'ASSIGN_CONTRACT'].includes(
                action,
              ) && field('reference', true)}
              {![
                'CREATE_ACCOUNT',
                'CONTRACT',
                'ASSIGN_CONTRACT',
                'CREATE_CLAIM',
                'APPROVE_REQUEST',
              ].includes(action) && field('reason', true)}
            </fieldset>
            {action === 'CONTRACT' &&
              terms.map((term, index) => (
                <fieldset
                  disabled={busy || !!pending}
                  key={term.key}
                  className="rounded-lg border p-4 grid gap-3 sm:grid-cols-2"
                >
                  <legend className="px-2 text-sm font-medium">
                    Component {index + 1}
                  </legend>
                  {[
                    'label',
                    'method',
                    'amount',
                    'rate',
                    'baseName',
                    'earningCondition',
                    'claimCondition',
                    'settlementMethod',
                  ]
                    .filter((k) =>
                      term.method === 'PERCENTAGE'
                        ? k !== 'amount'
                        : !['rate', 'baseName'].includes(k),
                    )
                    .map((k) => (
                      <label className="text-sm space-y-1" key={k}>
                        <span>{label(k)}</span>
                        {['method', 'settlementMethod'].includes(k) ? (
                          <select
                            className="w-full rounded border bg-background p-2"
                            value={term[k]}
                            onChange={(e) =>
                              setTerms(
                                terms.map((t, i) =>
                                  i === index
                                    ? { ...t, [k]: e.target.value }
                                    : t,
                                ),
                              )
                            }
                          >
                            {(k === 'method'
                              ? ['FIXED', 'PERCENTAGE', 'NEGOTIATED', 'BONUS']
                              : ['CLAIM', 'RETENTION', 'ADVANCE']
                            ).map((v) => (
                              <option key={v}>{v}</option>
                            ))}
                          </select>
                        ) : (
                          <Input
                            required
                            value={term[k]}
                            onChange={(e) =>
                              setTerms(
                                terms.map((t, i) =>
                                  i === index
                                    ? { ...t, [k]: e.target.value }
                                    : t,
                                ),
                              )
                            }
                          />
                        )}
                      </label>
                    ))}
                </fieldset>
              ))}
            {action === 'CONTRACT' && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setTerms([...terms, blankTerm()])}
              >
                Add installment / component
              </Button>
            )}
            {action === 'CLAIM_STATUS' &&
              form.status === 'PARTIALLY_APPROVED' &&
              workspace?.claims
                .find((c) => c.id === form.claimId)
                ?.lines.map((line) => (
                  <label key={line.id} className="block text-sm">
                    Approved amount for{' '}
                    {
                      workspace.components.find(
                        (c) => c.id === line.componentId,
                      )?.label
                    }
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      max={line.amount}
                      value={form.approvals?.[line.id] || '0'}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          approvals: {
                            ...(form.approvals || {}),
                            [line.id]: e.target.value,
                          },
                        })
                      }
                    />
                  </label>
                ))}
            {action === 'CREATE_CLAIM' && (
              <fieldset className="space-y-2">
                <legend className="mb-2 text-sm font-medium">
                  Eligible components
                </legend>
                {workspace?.components
                  .filter(
                    (r) =>
                      workspace.readyToClaim?.some(item => item.componentId === r.id) &&
                      r.universityId === form.universityId &&
                      r.currency === form.currency,
                  )
                  .map((r) => (
                    <label
                      key={r.id}
                      className="flex gap-2 rounded border p-3 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={selected.includes(r.id)}
                        onChange={(e) =>
                          setSelected(
                            e.target.checked
                              ? [...selected, r.id]
                              : selected.filter((id) => id !== r.id),
                          )
                        }
                      />
                      {r.label} · Unbilled {money(r.unbilledAmount, r.currency)}
                    </label>
                  ))}
              </fieldset>
            )}
            {!FINANCE_CONTROL_ACTIONS.has(action) && !sourceActions.has(action) && ![
              'CREATE_ACCOUNT',
              'ASSIGN_CONTRACT',
              'CREATE_CLAIM',
              'ALLOCATE_RECEIPT',
              'CREATE_DOCUMENT',
              'EXPENSE_TEMPLATE',
              'HOLD_EXPENSE',
            ].includes(action) && (
              <label className="block space-y-2 text-sm">
                <span>Supporting document</span>
                <Input
                  type="file"
                  disabled={busy || !!pending}
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setBusy(true);
                    setProgress({ loaded: 0, total: file.size });
                    try {
                      const data = new FormData();
                      data.append('file', file);
                      const r = await api.post('/finance/evidence', data, {
                        headers: { 'Content-Type': 'multipart/form-data' },
                        onUploadProgress: (e) =>
                          setProgress({ loaded: e.loaded, total: e.total }),
                      });
                      setForm((f) => ({ ...f, evidenceId: r.data.data.id }));
                      setProgress(null);
                    } catch {
                      setError('File was not saved. Try uploading again.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
                {form.evidenceId && (
                  <span className="text-emerald-600">
                    Supporting document saved privately
                  </span>
                )}
                {progress && (
                  <LaunchProgress
                    {...progress}
                    processing={progress.loaded === progress.total}
                  />
                )}
              </label>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            {pending && (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={reconcile}
              >
                Check result / safely resume
              </Button>
            )}
            <div className="flex justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setAction('')}
              >
                {pending ? 'Close' : 'Cancel'}
              </Button>
              <Button disabled={busy || !!pending} type="submit">
                {busy ? <RocketLoader label="Saving…" /> : approvalRequired ? 'Submit for second approval' : action === 'APPROVE_REQUEST' ? 'Approve and post' : editingApproval ? 'Save revision for review' : 'Save'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
