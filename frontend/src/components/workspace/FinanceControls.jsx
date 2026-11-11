import { Button } from '../ui/button';

export const FINANCE_CONTROL_ACTIONS = new Set(['CONFIGURE_POLICY', 'SET_PERMISSION', 'LOCK_PERIOD', 'UNLOCK_PERIOD', 'APPROVE_REQUEST', 'REJECT_REQUEST']);
export function financePermissionFor(kind) {
  if (['CONFIGURE_POLICY', 'SET_PERMISSION', 'LOCK_PERIOD', 'UNLOCK_PERIOD'].includes(kind)) return 'CONFIGURE';
  if (['APPROVE_REQUEST', 'REJECT_REQUEST', 'APPROVE_EXPENSE', 'CLAIM_ELIGIBILITY', 'CLAIM_STATUS'].includes(kind)) return 'APPROVE';
  if (/REVERSE|REVERSAL|CREDIT|CANCEL|REFUND/.test(kind)) return 'REVERSE';
  if (['PAY_EXPENSE', 'REMIT', 'TRANSFER', 'OWNER_WITHDRAWAL'].includes(kind)) return 'PAY';
  return 'RECORD';
}
function overdue(request) {
  const due = request.payload?.dueDate || request.result?.review?.expenseId?.dueDate || request.result?.review?.claimId?.dueDate;
  if (!due) return false;
  const deadline = new Date(due);
  if (Number.isNaN(deadline.getTime())) return false;
  const format = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
  return format.format(deadline) < format.format(new Date());
}
function ProposedValues({ values, depth = 0 }) {
  if (!values || typeof values !== 'object' || depth > 5) return null;
  return <dl className="grid gap-2 sm:grid-cols-2">{Object.entries(values)
    .filter(([key, value]) => value != null && !/id$|hash|protected|password|token/i.test(key))
    .map(([key, value]) => <div key={key} className={typeof value === 'object' ? 'sm:col-span-2' : ''}>
      <dt className="text-xs capitalize text-muted-foreground">{/^\d+$/.test(key) ? `Line ${Number(key) + 1}` : key.replace(/([A-Z])/g, ' $1')}</dt>
      <dd className="break-words font-medium">{typeof value === 'object' ? <div className="mt-1 rounded border p-2"><ProposedValues values={value} depth={depth + 1} /></div> : String(value)}</dd>
    </div>)}</dl>;
}

export function ApprovalDetails({ request }) {
  const payload = request.payload || {};
  const review = request.result?.review;
  return <div className="space-y-2 text-sm">
    <p>Requested {new Date(request.createdAt).toLocaleString()} · Revision {request.revision}</p>
    <ProposedValues values={payload} />
    {review && <details className="rounded border p-3"><summary className="cursor-pointer">Referenced record at submission</summary><div className="mt-2 space-y-3">{Object.entries(review).map(([key, value]) => <div key={key}><h5 className="font-medium capitalize">{key.replace(/Id$/, '').replace(/([A-Z])/g, ' $1')}</h5>{(Array.isArray(value) ? value : [value]).map((row, index) => <dl key={row.id || index} className="mt-2 grid gap-2 sm:grid-cols-2">{Object.entries(row).filter(([field, item]) => !/id$|hash|snapshot/i.test(field) && ['string', 'number', 'boolean'].includes(typeof item)).map(([field, item]) => <div key={field}><dt className="text-xs capitalize text-muted-foreground">{field.replace(/([A-Z])/g, ' $1')}</dt><dd className="break-words">{String(item)}</dd></div>)}</dl>)}</div>)}</div></details>}
    <p className="text-xs text-muted-foreground">Approval posts this revision. A material edit requires a fresh review.</p>
  </div>;
}

export default function FinanceControls({ controls, userId, staff = [], onAction, onEdit, configuration = false }) {
  if (!controls) return null;
  const permissions = controls.permissions || [], approvals = controls.approvals || [];
  const canApprove = permissions.includes('APPROVE');
  return <section className="space-y-4" aria-label="Financial approvals and controls">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="text-lg font-semibold">Approvals awaiting review</h3>
      <span className="rounded-full bg-warning/10 px-3 py-1 text-sm text-warning">{approvals.length} pending · {approvals.filter(overdue).length} overdue</span>
    </div>
    {!approvals.length && <p className="text-sm text-muted-foreground">No financial actions are waiting for a second approval.</p>}
    {approvals.map(request => <article key={request.id} className="space-y-3 rounded-xl border bg-card p-4">
      <h4 className="font-semibold">{request.kind.replaceAll('_', ' ')}</h4>
      {overdue(request) && <p className="text-sm font-medium text-destructive">Overdue obligation — approval is still pending</p>}
      <ApprovalDetails request={request} />
      <div className="flex flex-wrap gap-2">
        {request.requestedById === userId ? <><p className="w-full text-sm text-muted-foreground">Another authorized person must approve your request.</p><Button size="sm" variant="outline" onClick={() => onEdit(request)}>Edit pending request</Button></> : canApprove && <>
          <Button size="sm" onClick={() => onAction('APPROVE_REQUEST', { approvalId: request.id, revision: request.revision })}>Review and approve</Button>
          <Button size="sm" variant="outline" onClick={() => onAction('REJECT_REQUEST', { approvalId: request.id, revision: request.revision })}>Reject with reason</Button>
        </>}
      </div>
    </article>)}
    {configuration && permissions.includes('CONFIGURE') && <div className="space-y-4 rounded-xl border bg-card p-5">
      <h3 className="font-semibold">Posting controls</h3>
      <p className="text-sm text-muted-foreground">A second person must approve postings at or above the configured amount. Closed periods reject new and backdated postings.</p>
      <p className="text-sm text-muted-foreground">Delegate READ to allow company finance access, then grant each action separately. Personal earnings remain available without these grants. Invoice issuance stays with administrators.</p>
      <dl className="grid gap-3 sm:grid-cols-2">{['MYR', 'BDT'].map(currency => <div key={currency}><dt className="text-sm text-muted-foreground">{currency} approval threshold</dt><dd className="font-semibold">{controls.policy?.thresholds?.[currency] == null ? 'Not configured' : `${currency} ${controls.policy.thresholds[currency]}`}</dd></div>)}</dl>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => onAction('CONFIGURE_POLICY', { expectedVersion: controls.policy?.version || 0, MYRThreshold: controls.policy?.thresholds?.MYR ?? '', BDTThreshold: controls.policy?.thresholds?.BDT ?? '' })}>Configure second approval</Button>
        <Button variant="outline" size="sm" onClick={() => onAction('SET_PERMISSION', { enabled: true })}>Delegate finance permission</Button>
        <Button variant="outline" size="sm" onClick={() => onAction('LOCK_PERIOD')}>Lock a completed period</Button>
      </div>
      {(controls.locks || []).map(lock => <div key={lock.currency} className="flex flex-wrap items-center justify-between gap-3 rounded border p-3 text-sm"><span>{lock.currency} locked through {new Date(lock.lockedThrough).toLocaleDateString()}</span><Button variant="outline" size="sm" onClick={() => onAction('UNLOCK_PERIOD', { currency: lock.currency })}>Unlock with reason</Button></div>)}
      {!!controls.grants?.length && <details><summary className="cursor-pointer text-sm">Current delegated permissions ({controls.grants.length})</summary><ul className="mt-3 space-y-2 text-sm">{controls.grants.map(grant => { const member = staff.find(person => person.id === grant.userId); return <li key={`${grant.userId}:${grant.action}`} className="break-words">{member ? `${member.firstName} ${member.lastName}` : 'Inactive staff member'} · {grant.action}</li>; })}</ul></details>}
    </div>}
  </section>;
}
