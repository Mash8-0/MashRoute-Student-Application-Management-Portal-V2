import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, AlertCircle, CheckCircle2, ClipboardCheck, Download, Eye, FileText } from 'lucide-react';
import api from '../../api/axios';
import { ApplicationJourney } from './ApplicationWorkspace';
import EmgsProgress from './EmgsProgress';
import { documentAPI } from '../../api/endpoints';
import { applicationProcess, applicationStageLabel } from '../../lib/applicationFlow';
import { useAuthStore } from '../../store/authStore';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { LoadingState } from '../ui/loading';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../ui/dialog';
import PrivatePreview from '../common/PrivateFile';
import ApplicationEvidenceUpload from './ApplicationEvidenceUpload';
import OperationsPanel from './OperationsPanel';
import TasksPanel from './TasksPanel';
import RequirementsEditor from './RequirementsEditor';
import EmgsPaymentCard from '../payments/EmgsPaymentCard';
import { useConfirm } from '../ui/confirm';
const transitions = {
  DRAFT: ["INTERNAL_REVIEW", "WITHDRAWN"],
  ACTION_REQUIRED: ["INTERNAL_REVIEW", "WITHDRAWN"],
  INTERNAL_REVIEW: ["ACTION_REQUIRED", "READY_TO_SUBMIT", "REJECTED", "WITHDRAWN"],
  READY_TO_SUBMIT: ["ACTION_REQUIRED", "SUBMITTED_TO_UNIVERSITY", "WITHDRAWN"],
  SUBMITTED_TO_UNIVERSITY: [
    "ACTION_REQUIRED",
    "UNDER_UNIVERSITY_REVIEW",
    "CONDITIONAL_OFFER",
    "FULL_OFFER_ISSUED",
    "REJECTED",
    "WITHDRAWN",
    "DEFERRED",
  ],
  UNDER_UNIVERSITY_REVIEW: [
    "ACTION_REQUIRED",
    "CONDITIONAL_OFFER",
    "FULL_OFFER_ISSUED",
    "REJECTED",
    "WITHDRAWN",
    "DEFERRED",
  ],
  CONDITIONAL_OFFER: ["FULL_OFFER_ISSUED", "REJECTED", "WITHDRAWN", "DEFERRED"],
  FULL_OFFER_ISSUED: [
    "OFFER_ACCEPTED",
    "OFFER_DECLINED",
    "DEFERRED",
    "WITHDRAWN",
  ],
  OFFER_ACCEPTED: ["WITHDRAWN", "DEFERRED"],
  DEFERRED: ["DRAFT", "WITHDRAWN"],
};
const label = value => value?.replaceAll('_', ' ').toLowerCase().replace(/^./, c => c.toUpperCase());
const actionLabels = {
  ACTION_REQUIRED: 'Request corrections', WITHDRAWN: 'Withdraw application', DEFERRED: 'Defer application',
  REJECTED: 'Record rejection', CONDITIONAL_OFFER: 'Record conditional offer', FULL_OFFER_ISSUED: 'Record offer letter',
  OFFER_DECLINED: 'Decline offer', OFFER_ACCEPTED: 'Accept offer', DRAFT: 'Reopen draft',
  INTERNAL_REVIEW: 'Submit application', READY_TO_SUBMIT: 'Accept application',
  SUBMITTED_TO_UNIVERSITY: 'Mark as sent to university', UNDER_UNIVERSITY_REVIEW: 'Move to awaiting offer letter',
};
const reasonStages = ['ACTION_REQUIRED', 'REJECTED', 'WITHDRAWN', 'DEFERRED', 'OFFER_DECLINED'];
const offerStages = ['CONDITIONAL_OFFER', 'FULL_OFFER_ISSUED'];
const blankAction = () => ({ stage: '', reason: '', evidenceDocumentId: '', condition: '', dueAt: '' });

export default function AdmissionsPanel({ applicationId, onChange, onNavigate, onWorkflowAction, revisionKey, universityName, arrivalContent }) {
  const ask = useConfirm();
  const admin = ['TENANT_ADMIN', 'SUPER_ADMIN'].includes(useAuthStore(s => s.user?.role));
  const [data, setData] = useState(null);
  const [education, setEducation] = useState(null);
  const [choices, setChoices] = useState([]);
  const [selection, setSelection] = useState({ qualificationIds: [], englishAttemptIds: [], requirementVersionId: '' });
  const [action, setAction] = useState(blankAction);
  const [offerFile, setOfferFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState(null);
  const actionForm = useRef(null);
  const offerInput = useRef(null);
  const offerUploadKey = useRef(null);
  const recordsPanel = useRef(null);
  const nextWork = useRef(null);
  const toolsPanel = useRef(null);
  const checklistEditor = useRef(null);
  const loadSequence = useRef(0);

  const load = async () => {
    const sequence = ++loadSequence.current;
    const response = await api.get(`/workspace/applications/${applicationId}`);
    const result = response.data.data;
    const [records, configured] = await Promise.all([
      api.get(`/workspace/students/${result.application.studentId}`),
      result.application.universityId ? api.get(`/workspace/requirements/${result.application.universityId}`, { params: {
        campusId: result.application.campusId, programmeId: result.application.programmeId, intakeId: result.application.intakeId,
      } }) : Promise.resolve({ data: { data: [] } }),
    ]);
    if (sequence !== loadSequence.current) return;
    setData(result);
    setEducation(records.data.data);
    setChoices(configured.data.data || []);
    setSelection({ qualificationIds: result.application.qualificationIds || [], englishAttemptIds: result.application.englishAttemptIds || [], requirementVersionId: result.application.requirementVersionId || '' });
  };
  useEffect(() => { let active = true; load().catch(err => { if (active) setError(err.response?.data?.message || 'The application process could not load.'); }); return () => { active = false; loadSequence.current += 1; }; }, [applicationId, revisionKey]);
  useEffect(() => { if (action.stage) { actionForm.current?.scrollIntoView({ block: 'nearest' }); actionForm.current?.querySelector('input, select, textarea')?.focus({ preventScroll: true }); } }, [action.stage]);

  const run = async (fn, message) => {
    if (busy) return false;
    setBusy(true); setError(''); setNotice('');
    try {
      await fn();
      await load();
      await onChange?.();
      if (message) setNotice(message);
      return true;
    } catch (err) {
      if (err.response?.data?.code === 'STALE_VERSION') {
        try { await load(); await onChange?.(); setAction(blankAction()); } catch { /* Keep the original error visible if refreshing fails. */ }
      }
      setError(err.response?.data?.message || 'The action could not be saved. Please try again.'); return false;
    }
    finally { setBusy(false); }
  };
  const download = async version => {
    const response = await api.get(`/workspace/applications/${applicationId}/${version ? `versions/${version}/pack` : 'pack'}`, { responseType: 'blob' });
    const url = URL.createObjectURL(response.data);
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${data.application.referenceNo}.zip`; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  if (!data) return error ? <div role="alert" className="application-empty"><p>{error}</p><Button className="mt-4" variant="outline" onClick={() => { setError(''); load().catch(() => setError('The application process could not load.')); }}>Try again</Button></div> : <LoadingState label="Loading application process…" variant="form" />;

  const app = data.application;
  const flow = applicationProcess(app);
  const editable = ['DRAFT', 'ACTION_REQUIRED'].includes(app.admissionStage);
  const canSelect = editable || (admin && app.admissionStage === 'INTERNAL_REVIEW');
  const reviewing = flow.step <= 1 && !flow.paused;
  const checklistSaved = Boolean(app.requirementVersionId && data.requirements);
  const missing = data.readiness.missing || [];
  const review = data.readiness.review || [];
  const selectionDirty = selection.requirementVersionId !== (app.requirementVersionId || '') || ['qualificationIds', 'englishAttemptIds'].some(key => JSON.stringify([...selection[key]].sort()) !== JSON.stringify([...(app[key] || [])].sort()));
  const submissionMissing = data.submissionReadiness?.missing || (!app.universityId || !app.program ? ['Select a university and course.'] : []);
  const relevantMissing = flow.next === 'INTERNAL_REVIEW' ? submissionMissing : missing;
  const blocked = ['INTERNAL_REVIEW', 'READY_TO_SUBMIT', 'SUBMITTED_TO_UNIVERSITY'].includes(flow.next) && (relevantMissing.length > 0 || selectionDirty);
  const checklistComplete = checklistSaved && !selectionDirty && !missing.length && !review.length;
  const checklistStatus = !checklistSaved ? 'Admin review' : selectionDirty ? 'Changes not saved' : missing.length ? `${missing.length} to complete` : review.length ? 'Assessment needed' : 'Complete';
  const canAdvance = !flow.admin || admin;
  const available = (transitions[app.admissionStage] || []).filter(stage => admin || ['INTERNAL_REVIEW', 'WITHDRAWN', 'DEFERRED', 'OFFER_ACCEPTED', 'OFFER_DECLINED', 'DRAFT'].includes(stage));
  const otherActions = available.filter(stage => stage !== flow.next && stage !== 'UNDER_UNIVERSITY_REVIEW' && !(['SUBMITTED_TO_UNIVERSITY', 'UNDER_UNIVERSITY_REVIEW'].includes(app.admissionStage) && stage === 'CONDITIONAL_OFFER'));
  const requireReason = reasonStages.includes(action.stage) || (action.stage === 'READY_TO_SUBMIT' && review.length > 0);
  const offerAction = ['FULL_OFFER_ISSUED', 'CONDITIONAL_OFFER'].includes(action.stage);
  const evidence = data.documents.filter(doc => doc.applicationId === applicationId && doc.isActive !== false && (!offerAction || doc.type === 'OFFER_LETTER'));
  const set = (key, value) => setAction(current => ({ ...current, [key]: value }));
  const toggle = (key, id) => setSelection(current => ({ ...current, [key]: current[key].includes(id) ? current[key].filter(value => value !== id) : [...current[key], id] }));

  const commit = async (stage, values = {}) => {
    const saved = await run(async () => {
      let documentId = values.evidenceDocumentId || undefined;
      if (offerStages.includes(stage) && offerFile) {
        const body = new FormData();
        body.append('studentId', app.studentId);
        body.append('applicationId', applicationId);
        body.append('type', 'OFFER_LETTER');
        body.append('file', offerFile);
        body.append('uploadKey', offerUploadKey.current || (offerUploadKey.current = crypto.randomUUID()));
        const uploaded = (await documentAPI.upload(body)).data.data;
        documentId = uploaded.id;
        setAction(current => ({ ...current, evidenceDocumentId: documentId }));
        setOfferFile(null);
        if (offerInput.current) offerInput.current.value = '';
        // Keep the uploaded letter available if saving its stage needs a retry.
        await load();
      }
      await api.post(`/workspace/applications/${applicationId}/stage`, {
        stage, version: app.admissionVersion, reason: values.reason || '',
        ...(documentId && { evidenceDocumentId: documentId }),
        ...(stage === 'READY_TO_SUBMIT' && { reviewConfirmed: true }),
        ...(stage === 'CONDITIONAL_OFFER' && { conditions: [{ description: values.condition, dueAt: values.dueAt }] }),
      });
    }, `${actionLabels[stage] || label(stage)} — saved.`);
    if (saved) { setAction(blankAction()); setOfferFile(null); }
  };
  const startEmgs = () => run(() => app.emgsSubmission ? api.post(`/workspace/applications/${applicationId}/workflow-stage`, { stage: 'EMGS_PROCESSING', version: app.admissionVersion }) : api.post(`/workspace/applications/${applicationId}/emgs-submission`, {}), 'EMGS processing started.');
  const openNextWork = () => {
    nextWork.current?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    nextWork.current?.querySelector('button, input')?.focus({ preventScroll: true });
  };
  const configureChecklist = () => {
    if (toolsPanel.current) toolsPanel.current.open = true;
    const editor = checklistEditor.current?.querySelector('details');
    if (editor) editor.open = true;
    checklistEditor.current?.scrollIntoView({ block: 'start' });
    editor?.querySelector('input')?.focus({ preventScroll: true });
  };
  const begin = stage => {
    setError(''); setNotice('');
    setOfferFile(null);
    if (offerStages.includes(stage) || reasonStages.includes(stage) || (stage === 'READY_TO_SUBMIT' && review.length > 0)) setAction({ ...blankAction(), stage });
    else commit(stage);
  };

  return <div className="application-process-panel">
    <section className="process-current" aria-label="Current action">
      <span className="process-current-icon"><ClipboardCheck size={23} /></span>
      <div className="process-current-copy"><span className="application-kicker">{flow.paused ? 'APPLICATION UPDATE' : 'CURRENT STEP'}</span><h2>{flow.title}</h2><p>{flow.description}</p>{flow.owner && <span className="process-owner">Responsible: {flow.owner}</span>}
        {!canAdvance && <p className="process-permission">Your tenant admin completes this step. You can view progress and upload supporting documents.</p>}
        {blocked && <p className="process-blocked">{selectionDirty ? 'Save the optional checklist changes below to continue.' : relevantMissing.join(' ')}</p>}
      </div>
      {flow.action && canAdvance && !action.stage && <Button type="button" loading={busy} loadingText="Saving…" disabled={blocked} onClick={() => flow.command ? (flow.command === 'payment' ? openNextWork() : flow.command === 'submission' ? startEmgs() : onWorkflowAction?.(flow.command)) : begin(flow.next)}>{flow.action}<ArrowRight size={16} /></Button>}
    </section>
    {data.reviewNote && app.admissionStage === 'ACTION_REQUIRED' && <div className="process-checklist-setup"><h4>Changes requested by tenant admin</h4><p>{data.reviewNote}</p></div>}
    {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</p>}
    {notice && <p role="status" className="process-success"><CheckCircle2 size={16} />{notice}</p>}

    {action.stage && <section ref={actionForm} className="process-action-form" aria-label="Action details">
      <div className="mb-5 flex items-start justify-between gap-3"><div><h3>{actionLabels[action.stage]}</h3><p className="application-section-help">{offerAction ? 'Choose the offer letter and save. The upload and status update happen together.' : action.stage === 'READY_TO_SUBMIT' ? 'Confirm your review to accept the application for university submission.' : 'Add the reason for this change.'}</p></div><Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setAction(blankAction())}>Cancel</Button></div>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={event => { event.preventDefault(); commit(action.stage, action); }}>
        {offerAction && available.includes('CONDITIONAL_OFFER') && <label className="text-sm sm:col-span-2">Offer type<select aria-label="Offer type" className="mt-2 w-full rounded border bg-background p-2" value={action.stage} onChange={event => set('stage', event.target.value)}><option value="FULL_OFFER_ISSUED">Full offer letter</option><option value="CONDITIONAL_OFFER">Conditional offer letter</option></select></label>}
        {offerAction && <div className="space-y-4 sm:col-span-2">
          <label className="block text-sm">Offer letter<input ref={offerInput} type="file" aria-label="Offer letter file" required={!action.evidenceDocumentId && !offerFile} accept=".pdf,.jpg,.jpeg,.png,.webp" disabled={busy} className="mt-2 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-2" onChange={event => { setOfferFile(event.target.files?.[0] || null); offerUploadKey.current = crypto.randomUUID(); set('evidenceDocumentId', ''); }} /></label>
          {evidence.length > 0 && <label className="block text-sm">Or use an uploaded offer letter<select aria-label="Uploaded offer letter" disabled={busy || !!offerFile} className="mt-2 w-full rounded border bg-background p-2" value={action.evidenceDocumentId} onChange={event => set('evidenceDocumentId', event.target.value)}><option value="">Choose an existing letter</option>{evidence.map(doc => <option key={doc.id} value={doc.id}>{doc.originalName}</option>)}</select></label>}
        </div>}
        {action.stage === 'CONDITIONAL_OFFER' && <>
          <label className="text-sm">Offer condition<Input required className="mt-2" value={action.condition} onChange={event => set('condition', event.target.value)} /></label>
          <label className="text-sm">Condition due date<Input required className="mt-2" type="date" value={action.dueAt} onChange={event => set('dueAt', event.target.value)} /></label>
        </>}
        <label className="text-sm sm:col-span-2">{requireReason ? 'Reason / review assessment' : 'Notes (optional)'}<textarea required={requireReason} rows={3} value={action.reason} onChange={event => set('reason', event.target.value)} className="mt-2 w-full rounded-lg border border-input bg-background p-3 text-sm" /></label>
        <div className="flex flex-wrap gap-2 sm:col-span-2"><Button type="submit" loading={busy} loadingText="Saving…">{actionLabels[action.stage]}</Button><Button type="button" variant="outline" disabled={busy} onClick={() => setAction(blankAction())}>Cancel</Button></div>
      </form>
    </section>}

    <div className="process-work-grid">
      <div className="space-y-5">
      {reviewing && <section className="process-review-card">
        <div className="process-section-heading"><div><span className="application-kicker">BEFORE UNIVERSITY SUBMISSION</span><h3>{app.admissionStage === 'INTERNAL_REVIEW' ? 'Review student & documents' : 'Application details'}</h3></div><span className="process-count">{app.admissionStage === 'INTERNAL_REVIEW' ? 'Awaiting admin decision' : 'Ready to prepare'}</span></div>
        <p className="application-section-help">{admin && app.admissionStage === 'INTERNAL_REVIEW' ? 'Review the student profile and documents below, then accept or request corrections.' : 'Submit the application when the student and study details are ready. Your tenant admin checks the documents and makes the acceptance decision.'}</p>
        {missing.length > 0 && <ul className="process-checklist">{missing.map((message, index) => <li key={index}><AlertCircle size={15} /><span>{message.replaceAll('_', ' ')}</span></li>)}</ul>}
        {checklistComplete && <p className="process-success"><CheckCircle2 size={16} />The required checklist items are complete.</p>}
        {review.length > 0 && app.admissionStage === 'INTERNAL_REVIEW' && <details className="process-compact-details" open><summary>Items for reviewer assessment · {review.length}</summary><ul className="process-checklist">{review.map((message, index) => <li key={index}><AlertCircle size={15} /><span>{message}</span></li>)}</ul></details>}
        <div className="process-review-links"><Link to={`/students/${app.studentId}`}>Open student profile <ArrowRight size={13} /></Link><Link to={`/students/${app.studentId}?tab=documents`}>Open student documents <ArrowRight size={13} /></Link>{editable && <Link to={`/applications/${applicationId}/edit`}>Edit application <ArrowRight size={13} /></Link>}</div>
        {admin && canSelect && <details ref={recordsPanel} className="process-compact-details">
          <summary>Optional university checklist & record selection</summary>
          <div className="space-y-5 pt-4">
            <p className="text-xs text-muted-foreground">Use a saved checklist for additional university rules when needed. <span>{checklistStatus}</span></p>
            <label className="block text-sm">University checklist<select aria-label="University checklist" className="mt-2 w-full rounded border bg-background p-2" value={selection.requirementVersionId} onChange={event => setSelection(current => ({ ...current, requirementVersionId: event.target.value }))}><option value="">Use direct admin review</option>{choices.map(choice => <option key={choice.id} value={choice.id}>{choice.title} · v{choice.version}</option>)}</select></label>
            {!choices.length && <p className="text-xs text-muted-foreground">{app.universityId ? 'No saved checklist. Direct admin review is available.' : 'Select a university in Edit application to load its checklist.'}</p>}
            {app.universityId && <Button type="button" variant="ghost" size="sm" onClick={configureChecklist}>Set up university checklist</Button>}
            <fieldset><legend className="mb-2 text-xs font-semibold">Academic records</legend>{!education?.qualifications?.length && <p className="text-xs text-muted-foreground">Add an academic record to the student profile.</p>}{education?.qualifications?.map(record => <label className="process-record-choice" key={record.id}><input type="checkbox" checked={selection.qualificationIds.includes(record.id)} onChange={() => toggle('qualificationIds', record.id)} /><span>{record.name}<small>{label(record.status)}</small></span></label>)}</fieldset>
            <fieldset><legend className="mb-2 text-xs font-semibold">English records</legend>{!education?.englishAttempts?.length && <p className="text-xs text-muted-foreground">No English records on file. Check whether the university requires one.</p>}{education?.englishAttempts?.map(record => <label className="process-record-choice" key={record.id}><input type="checkbox" checked={selection.englishAttemptIds.includes(record.id)} onChange={() => toggle('englishAttemptIds', record.id)} /><span>{record.testType}<small>{record.overallScore || label(record.status)}</small></span></label>)}</fieldset>
            <Button type="button" variant="outline" disabled={busy || !selectionDirty} onClick={() => run(() => api.put(`/workspace/applications/${applicationId}/selections`, { ...selection, version: app.admissionVersion }), 'Checklist saved.')}>Save checklist</Button>
          </div>
        </details>}
        {admin && <details className="process-compact-details" open={app.admissionStage === 'INTERNAL_REVIEW'}><summary>Review uploaded documents · {data.documents.length}</summary><div className="space-y-3 pt-4">
          {!data.documents.length && <p className="text-xs text-muted-foreground">Upload the student documents before reviewing them.</p>}
          {data.documents.map(doc => <div key={doc.id} className="process-document"><div><FileText size={17} /><span>{doc.originalName || label(doc.type)}<small>{label(data.reviews.find(item => item.documentId === doc.id)?.status || doc.type)}</small></span></div><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" size="sm" onClick={() => setPreview(doc)}><Eye size={13} />View</Button>{checklistSaved && ['ACCEPTED', 'REJECTED'].map(status => <Button type="button" key={status} size="sm" variant="outline" disabled={busy} onClick={async () => { const reason = status === 'REJECTED' ? await ask({ title: 'Request a correction', inputLabel: 'Explain the correction required', required: true, confirmLabel: 'Request correction', tone: 'danger' }) : ''; if (status === 'REJECTED' && !reason) return; run(() => api.post(`/workspace/applications/${applicationId}/reviews`, { documentId: doc.id, status, reason }), 'Document review saved.'); }}>{status === 'ACCEPTED' ? 'Accept document' : 'Request correction'}</Button>)}</div></div>)}
        </div></details>}
      </section>}
      {flow.step === 4 && <section ref={nextWork} aria-label="EMGS payment"><EmgsPaymentCard application={app} canVerify={admin} onChanged={async () => { await load(); await onChange?.(); }} /></section>}
      {flow.step === 5 && !app.emgsSubmission && <section className="process-review-card"><h3>Ready for EMGS</h3><p className="application-section-help">Payment is cleared. {admin ? 'Use Start EMGS processing above when processing begins.' : 'Your tenant admin will start EMGS processing.'}</p></section>}
      {app.emgsSubmission && flow.step >= 5 && flow.command !== 'submission' && <section className="process-review-card"><EmgsProgress pct={app.emgsPercentage || 0} />{admin && flow.command !== 'emgs' && <Button className="mt-5" variant="outline" onClick={() => onWorkflowAction?.('emgs')}>Update EMGS progress</Button>}{app.emgsSubmission.reference && <p className="application-section-help">EMGS number: {app.emgsSubmission.reference}</p>}{flow.step === 7 && app.postEvalStatus === 'ARRIVAL_COMPLETED' && <p className="process-success"><CheckCircle2 size={16} />Arrival confirmed. Continue with the remaining EMGS updates.</p>}</section>}
      {flow.step === 6 && <div id="arrival-workspace" className="space-y-5">{arrivalContent}</div>}
      {flow.step >= 2 && flow.step <= 3 && <section className="process-review-card"><h3>{flow.step === 2 ? 'Accepted by tenant admin' : 'With the university'}</h3><p className="application-section-help">{flow.step === 2 ? 'The review is complete. Download the application pack and send it using the university’s submission channel.' : 'Follow up with the university and record the offer letter when received.'}</p><div className="process-review-links"><Link to={`/students/${app.studentId}?tab=documents`}>Open student documents <ArrowRight size={13} /></Link><button type="button" onClick={() => onNavigate?.('activity')}>View application history <ArrowRight size={13} /></button></div>{app.offerConditions?.length > 0 && <ul className="process-checklist">{app.offerConditions.map((condition, index) => <li key={index}><AlertCircle size={15} /><span>{condition.description} · due {new Date(condition.dueAt).toLocaleDateString()}</span></li>)}</ul>}</section>}
      <section className="process-review-card"><div className="process-section-heading"><h3>Student information</h3><Link className="process-profile-link" to={`/students/${app.studentId}`}>View profile <ArrowRight size={13} /></Link></div><dl className="process-student-details">{[['Full name', data.student?.fullName], ['Passport no.', data.student?.passportNumber], ['Nationality', data.student?.nationality], ['Email', data.student?.email]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl></section>
      <section className="process-summary"><span className="application-kicker">AT A GLANCE</span><h3>{applicationStageLabel(app)}</h3><dl><div><dt>University</dt><dd>{universityName || app.university?.name || 'Not selected'}</dd></div><div><dt>Course</dt><dd>{app.program || 'Not selected'}</dd></div><div><dt>Intake</dt><dd>{app.intake || app.intakeYear || 'Not selected'}</dd></div>{app.isAccepted && app.acceptedAt && <div><dt>Accepted</dt><dd>{new Date(app.acceptedAt).toLocaleDateString()}</dd></div>}{app.submittedAt && <div><dt>Sent to university</dt><dd>{new Date(app.submittedAt).toLocaleDateString()}</dd></div>}</dl><Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => run(() => download())}><Download size={14} />Download application pack</Button>
        {data.versions.length > 0 && <details className="process-compact-details"><summary>Submission history · {data.versions.length}</summary>{data.versions.map(version => <div key={version.id} className="mt-3 text-xs"><p>{version.reference || 'Sent to university'}</p><p className="my-2 text-muted-foreground">{new Date(version.submittedAt).toLocaleString()}</p><Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => run(() => download(version.version))}>Download version {version.version}</Button></div>)}</details>}
      </section>
      </div>
      <aside><ApplicationJourney application={app} /></aside>
    </div>

    {otherActions.length > 0 && <details className="process-tools"><summary>Other actions</summary><div className="mt-4 flex flex-wrap gap-2">{otherActions.map(stage => <Button type="button" variant="outline" size="sm" disabled={busy} key={stage} onClick={() => begin(stage)}>{actionLabels[stage] || label(stage)}</Button>)}</div></details>}
    <details ref={toolsPanel} className="process-tools"><summary>More tools & follow-up</summary><div className="mt-5 space-y-5">
      <details><summary>Add an optional document</summary><ApplicationEvidenceUpload studentId={app.studentId} applicationId={applicationId} onSaved={load} /></details>
      {admin && <div ref={checklistEditor}><RequirementsEditor application={app} current={data.requirements} onSaved={load} /></div>}
      {admin && app.postEvalStatus === 'ARRIVAL_COMPLETED' && <OperationsPanel application={app} onSaved={load} />}
      <details><summary>Follow-up tasks & due dates</summary><TasksPanel applicationId={applicationId} /></details>
    </div></details>
    <Dialog open={!!preview} onOpenChange={open => { if (!open) setPreview(null); }}><DialogContent className="max-w-4xl"><DialogHeader><DialogTitle>{preview?.originalName || 'Document preview'}</DialogTitle><DialogDescription>Review the document before recording your decision.</DialogDescription></DialogHeader>{preview && <PrivatePreview src={preview.fileUrl} title={preview.originalName} className="h-[65vh] w-full border-0" />}</DialogContent></Dialog>
  </div>;
}
