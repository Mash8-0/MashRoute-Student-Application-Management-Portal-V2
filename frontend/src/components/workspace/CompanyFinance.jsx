import { useEffect, useState } from 'react';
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
export default function CompanyFinance({ section = 'Overview' }) {
  const user = useAuthStore((s) => s.user),
    storageKey = `finance-operation:${user?.tenantId || 'platform'}:${user?.id}`;
  const [workspace, setWorkspace] = useState(null),
    [report, setReport] = useState(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true),
    [filters, setFilters] = useState({
      currency: 'MYR',
      from: '',
      to: '',
      compare: true,
    }),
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
    [message, setMessage] = useState('');
  const load = async () => {
    setLoading(true);
    try {
      const [w, r] = await Promise.all([
        api.get('/finance/ledger/workspace'),
        api.get('/finance/ledger/report', { params: filters }),
      ]);
      setWorkspace(w.data.data);
      setReport(r.data.data);
      setError('');
    } catch (e) {
      setError(e.response?.data?.message || 'Finance could not load');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, [
    filters.currency,
    filters.from,
    filters.to,
    filters.applicationId,
    filters.universityId,
    filters.intake,
  ]);
  const open = (kind, preset = {}) => {
    setAction(kind);
    setForm({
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
    setSelected([]);
    setError('');
  };
  const finish = async () => {
    sessionStorage.removeItem(storageKey);
    setPending(null);
    setAction('');
    setMessage('Saved. Financial balances have been updated.');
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
      await finish();
    } catch (e) {
      if (e.response && e.response.status < 500) {
        sessionStorage.removeItem(storageKey);
        setPending(null);
        setError(e.response.data?.message || 'Check the values and try again');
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
    const job = { key: crypto.randomUUID(), kind: action, body };
    sessionStorage.setItem(storageKey, JSON.stringify(job));
    setPending(job);
    await commit(job);
  };
  const reconcile = async () => {
    if (!pending || busy) return;
    setBusy(true);
    try {
      await api.get(`/finance/ledger/operations/${pending.key}`);
      await finish();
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
            r.name || r.referenceNo || r.reference || r.label || r.payee,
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
        {key === 'conditional' ? (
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
            onChange={(e) => setForm({ ...form, [key]: e.target.value })}
          >
            <option value="">Choose {label(key).toLowerCase()}</option>
            {opts.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        ) : (
          <Input
            required={required}
            type={
              /At$|Date$|effectiveFrom/.test(key)
                ? 'date'
                : /amount|Charges|withholding|eligibleBase/i.test(key)
                  ? 'number'
                  : 'text'
            }
            step="0.01"
            min="0"
            value={form[key] || ''}
            onChange={(e) => setForm({ ...form, [key]: e.target.value })}
          />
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
  const money = (value, ccy = filters.currency) => `${ccy} ${value || '0.00'}`;
  const quick = (kind, preset = {}) => (
    <Button
      size="sm"
      variant="outline"
      disabled={!!pending}
      onClick={() => open(kind, preset)}
    >
      {titles[kind]}
    </Button>
  );
  if (!workspace && !error)
    return (
      <LoadingState label="Loading company finance…" variant="cards" rows={6} />
    );
  return (
    <div className="space-y-5">
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm text-emerald-600">
          {message}
        </p>
      )}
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
      {['Overview', 'Reports'].includes(section) && (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm">
              Currency
              <select
                className="ml-2 rounded border bg-background p-2"
                value={filters.currency}
                onChange={(e) =>
                  setFilters({ ...filters, currency: e.target.value })
                }
              >
                <option>MYR</option>
                <option>BDT</option>
              </select>
            </label>
            {['from', 'to'].map((k) => (
              <label key={k} className="text-sm">
                {k === 'from' ? 'From' : 'Through'}
                <Input
                  type="date"
                  value={filters[k]}
                  onChange={(e) =>
                    setFilters({ ...filters, [k]: e.target.value })
                  }
                />
              </label>
            ))}
            {section === 'Reports' && (
              <>
                <label className="text-sm">
                  University
                  <select
                    className="ml-2 rounded border bg-background p-2"
                    value={filters.universityId || ''}
                    onChange={(e) =>
                      setFilters({ ...filters, universityId: e.target.value })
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
                  Intake
                  <Input
                    value={filters.intake || ''}
                    onChange={(e) =>
                      setFilters({ ...filters, intake: e.target.value })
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
              </>
            )}
            {loading && <RocketLoader label="Refreshing balances…" />}
          </div>
          <p className="text-xs text-muted-foreground">
            {report?.basis}. Profit reflects the selected period; balance
            accounts are as of the end date.
          </p>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              'companyRevenue',
              'netOperatingProfit',
              'cashMovement',
              'commissionReceivable',
              'forecastCommission',
              'earnedUnbilled',
              'conditionalEarned',
              'universityRemittancePayable',
            ].map((key) => (
              <article key={key} className="rounded-xl border bg-card p-5">
                <p className="text-sm text-muted-foreground">{label(key)}</p>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {money(report?.currencies[0]?.[key])}
                </p>
              </article>
            ))}
          </div>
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
                  </div>
                </details>
              ))}
            </>
          )}
        </>
      )}
      {section === 'University commissions/claims' && (
        <>
          <div className="flex flex-wrap gap-2">
            {[
              'CONTRACT',
              'ASSIGN_CONTRACT',
              'CREATE_CLAIM',
              'RECEIPT',
              'ALLOCATE_RECEIPT',
              'REMIT',
            ].map((k) => (
              <span key={k}>{quick(k)}</span>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            Expected amounts become income only after an authorized recognition
            decision. Claims and receipts settle that income.
          </p>
          <h3 className="font-semibold">Application commission schedule</h3>
          {workspace?.components.map((r) => (
            <article key={r.id} className="rounded-xl border bg-card p-4">
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <h4 className="font-medium">{r.label}</h4>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {
                      workspace.applications.find(
                        (a) => a.id === r.applicationId,
                      )?.referenceNo
                    }{' '}
                    · Contract v{r.snapshot.version} ·{' '}
                    {r.recognitionState.replaceAll('_', ' ')}
                  </p>
                </div>
                <strong>{money(r.expectedAmount, r.currency)}</strong>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {quick('RECOGNIZE', {
                  componentId: r.id,
                  amount: r.expectedAmount,
                })}
                {!r.claimEligible &&
                  quick('CLAIM_ELIGIBILITY', { componentId: r.id })}
                {r.snapshot.term.settlementMethod === 'RETENTION' &&
                  quick('RETENTION', { componentId: r.id })}
                {r.snapshot.term.settlementMethod === 'RETENTION' &&
                  quick('LINK_RETAINED_INCOME', { componentId: r.id })}
                {quick('CREDIT_COMMISSION', { componentId: r.id })}
              </div>
            </article>
          ))}
          {!workspace?.components.length && (
            <Empty text="Add a university contract, then assign it to an application to build its commission schedule." />
          )}
          <h3 className="font-semibold">University claims</h3>
          {workspace?.claims.map((r) => (
            <article key={r.id} className="rounded-xl border p-4">
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <h4 className="font-medium">{r.reference}</h4>
                  <p className="text-sm text-muted-foreground">
                    {r.status.replaceAll('_', ' ')} · Due{' '}
                    {new Date(r.dueDate).toLocaleDateString()} ·{' '}
                    {r.lines.length} application lines
                  </p>
                </div>
                {quick('CLAIM_STATUS', { claimId: r.id })}
              </div>
              <Button
                variant="link"
                disabled={busy || r.status === 'DRAFT'}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const draft = await api.post(
                      '/invoices/company',
                      { claimId: r.id, effectiveAt: today() },
                      {
                        headers: { 'Idempotency-Key': `claim-invoice:${r.id}` },
                      },
                    );
                    await api.post(`/invoices/${draft.data.data.id}/generate`);
                    setMessage(
                      'Claim invoice issued. Open Invoices/folios to download it.',
                    );
                  } catch (e) {
                    setError(
                      e.response?.data?.message ||
                        'Invoice generation failed; retry uses the existing claim invoice',
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Issue claim invoice
              </Button>
            </article>
          ))}
        </>
      )}
      {section === 'Expenses' && (
        <>
          <div className="flex gap-2">{quick('EXPENSE')}</div>
          <p className="text-sm text-muted-foreground">
            Approve an incurred expense once. Partial payments reduce its
            payable without reducing profit again.
          </p>
          {workspace?.expenses.map((r) => (
            <article className="rounded-xl border p-4" key={r.id}>
              <div className="flex justify-between">
                <div>
                  <h3 className="font-medium">
                    {r.category} · {r.payee}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {r.classification} · {r.status.replaceAll('_', ' ')}
                  </p>
                </div>
                <strong>{money(r.amount, r.currency)}</strong>
              </div>
              <div className="mt-3 flex gap-2">
                {['DRAFT', 'HELD'].includes(r.status)
                  ? quick('APPROVE_EXPENSE', { expenseId: r.id })
                  : ['APPROVED', 'PARTIALLY_PAID'].includes(r.status)
                    ? quick('PAY_EXPENSE', { expenseId: r.id })
                    : null}
                {r.status === 'DRAFT' &&
                  quick('HOLD_EXPENSE', { expenseId: r.id })}
                {['DIRECT', 'OPERATING'].includes(r.classification) &&
                  quick('EXPENSE_TEMPLATE', {
                    name: r.category,
                    template: {
                      classification: r.classification,
                      category: r.category,
                      payee: r.payee,
                      currency: r.currency,
                      amount: r.amount,
                      applicationId: r.applicationId,
                    },
                  })}
              </div>
            </article>
          ))}
          {!workspace?.expenses.length && (
            <Empty text="Record your first direct cost or operating expense." />
          )}
          {!!workspace?.templates.length && (
            <>
              <h3 className="font-semibold">Recurring templates</h3>
              <p className="text-sm text-muted-foreground">
                Create a draft only when a real bill is incurred, then attach
                its evidence.
              </p>
              {workspace.templates.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-wrap justify-between gap-3 rounded border p-3"
                >
                  <span>
                    {t.name} · {t.cadence}
                  </span>
                  {quick('EXPENSE', t.template)}
                </div>
              ))}
            </>
          )}
        </>
      )}
      {section === 'Accounts/reconciliation' && (
        <>
          <div className="flex flex-wrap gap-2">
            {[
              'CREATE_ACCOUNT',
              'OPENING_BALANCE',
              'TRANSFER',
              'RECEIPT',
              'REFUND_FUNDS',
              'OWNER_WITHDRAWAL',
            ].map((k) => (
              <span key={k}>{quick(k)}</span>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {workspace?.accounts.map((r) => (
              <div key={r.id} className="rounded-xl border p-4">
                <h3>{r.name}</h3>
                <p className="text-sm text-muted-foreground">
                  {r.currency} · {r.active ? 'Active' : 'Archived'} · Balance{' '}
                  {r.balance || '0.00'}
                </p>
              </div>
            ))}
          </div>
          <h3 className="font-semibold">Bank receipts</h3>
          {workspace?.receipts.map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
            >
              <div>
                <strong>{r.reference}</strong>
                <p className="text-sm text-muted-foreground">
                  {money(r.grossAmount, r.currency)} ·{' '}
                  {r.reconciledAt ? 'Reconciled' : 'Awaiting bank match'}
                </p>
              </div>
              {!r.reconciledAt &&
                quick('RECONCILE_RECEIPT', { receiptId: r.id })}
            </div>
          ))}
          <h3 className="font-semibold">Historical records needing review</h3>
          {workspace?.exceptions
            .filter((r) => r.status === 'EXCEPTION')
            .map((r) => (
              <p className="rounded border p-3 text-sm" key={r.id}>
                {r.sourceType} · {r.sourceId}
                <br />
                {r.explanation}
              </p>
            ))}
        </>
      )}
      <Dialog
        open={!!action}
        onOpenChange={(v) => {
          if (!v && !busy) setAction('');
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{titles[action]}</DialogTitle>
            <DialogDescription>
              Record the business decision and its supporting details. Amounts
              use the selected currency.
            </DialogDescription>
          </DialogHeader>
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
                  ].includes(k),
                ),
              )}
              {action !== 'CREATE_ACCOUNT' && field('effectiveAt', true)}
              {!['CREATE_ACCOUNT', 'CONTRACT', 'ASSIGN_CONTRACT'].includes(
                action,
              ) && field('reference', true)}
              {![
                'CREATE_ACCOUNT',
                'CONTRACT',
                'ASSIGN_CONTRACT',
                'CREATE_CLAIM',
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
                      r.claimEligible &&
                      r.universityId === form.universityId &&
                      r.currency === form.currency &&
                      !workspace.claims.some((c) =>
                        c.lines.some((l) => l.componentId === r.id),
                      ),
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
            {![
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
                {busy ? <RocketLoader label="Saving…" /> : 'Save'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
function Empty({ text }) {
  return (
    <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
      {text}
    </p>
  );
}
