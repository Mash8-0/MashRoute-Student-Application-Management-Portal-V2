import { applicationStageLabel, applicationProcess } from '../../lib/applicationFlow';
import SlidingTabIndicator from '../../components/ui/SlidingTabIndicator';
import { WorkspaceHeader } from '../../components/workspace/ApplicationWorkspace';
import { LayoutDashboard, ClipboardCheck, History, Building2, CalendarDays } from 'lucide-react';
import EmgsPaymentCard from '../../components/payments/EmgsPaymentCard';
import ApplicationPaymentSections from '../../components/payments/ApplicationPaymentSections';
import { LoadingState } from "../../components/ui/loading";
import PrivatePreview from '../../components/common/PrivateFile';
import WorkflowFileDelete from '../../components/workspace/WorkflowFileDelete';
import AdmissionsPanel from '../../components/workspace/AdmissionsPanel';
import WorkflowStatusControl from '../../components/workspace/WorkflowStatusControl';
import EmgsProgress from '../../components/workspace/EmgsProgress';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, Edit, Send, Loader2, Wifi, CheckCircle2, Clock,
  Upload, FileText, CreditCard, ChevronDown,
  Download, Eye, Trash2, AlertCircle, TrendingUp, X, PlaneLanding, Wallet, Mail,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { applicationAPI, documentAPI, loeAPI } from '../../api/endpoints';
import LOEActions from '../../components/loe/LOEActions';
import StudentAvatar from '../../components/common/StudentAvatar';
import ArrivalCard from '../../components/documents/ArrivalCard';
import EmgsPaymentSetupModal from '../../components/payments/EmgsPaymentSetupModal';
import { STAGES } from '../../lib/documentStages';
import { useAuthStore } from '../../store/authStore';
import { toast } from '../../components/ui/toast';
import { Button } from '../../components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../../components/ui/dialog';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import StatusBadge from '../../components/common/StatusBadge';
import {
  formatDate, formatStatusLabel, getInitials, studentUniqueId,
  WORKFLOW_STAGES, EMGS_STAGES, APPLICATION_STATUSES,
  POST_EVAL_UNLOCK_PCT, POST_EVAL_STAGES, postEvalIndex,
} from '../../lib/utils';
import { useConfirm } from '../../components/ui/confirm';
import { useModal } from '../../hooks/useModal';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const ADMIN_ROLES = ['TENANT_ADMIN', 'SUPER_ADMIN'];

function InfoRow({ label, value }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-medium text-sm application-info-value">{value || '—'}</p>
    </div>
  );
}

function SectionCard({ title, icon: Icon, children, className = '' }) {
  return (
    <Card className={className}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          {Icon && <Icon className="h-4 w-4 text-primary" />}
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

// ─── "I Want To" action menu ──────────────────────────────────────────────────

function IWantToMenu({ app, user, onAction }) {
  const [open, setOpen] = useState(false);
  const pendingAction = useRef(null);
  const trigger = useRef(null);
  const isAdmin = ADMIN_ROLES.includes(user?.role);
  const flow = applicationProcess(app);
  const actions = [
    ...(isAdmin ? [{ id: 'update-status', label: 'Update status', icon: CheckCircle2 }] : []),
    ...(isAdmin && app.emgsSubmission && ['EMGS_PROCESSING', 'COMPLETED'].includes(app.status) && !flow.paused ? [{ id: 'update-emgs', label: 'Update EMGS progress', icon: TrendingUp }] : []),
    { id: 'view-payments', label: 'View payments', icon: CreditCard },
    { id: 'view-documents', label: 'Documents & travel', icon: FileText },
    { id: 'view-activity', label: 'View activity', icon: History },
    ...(app.offerLetterUrl ? [{ id: 'view-ol', label: 'View offer letter', icon: Eye }] : []),
    ...(isAdmin && app.status === 'OFFER_LETTER_ISSUED' && !app.offerLetterUrl ? [{ id: 'upload-ol', label: 'Upload offer letter', icon: Upload }] : []),
    ...(isAdmin && app.status === 'OFFER_LETTER_ISSUED' && app.offerLetterUrl ? [{ id: 'retry-ol-email', label: 'Preview offer letter email', icon: Mail }] : []),
  ];
  return <DropdownMenu.Root open={open} onOpenChange={setOpen}>
    <DropdownMenu.Trigger asChild><Button ref={trigger} id="application-actions-trigger" type="button" variant="outline" size="sm">I Want To<ChevronDown size={15} className={`transition-transform ${open ? 'rotate-180' : ''}`} /></Button></DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content align="end" sideOffset={8} collisionPadding={12} className="profile-components application-intent-menu" aria-label="Application actions" onCloseAutoFocus={event => {
        const action = pendingAction.current;
        if (!action) return;
        pendingAction.current = null;
        event.preventDefault();
        trigger.current?.focus({ preventScroll: true });
        onAction(action);
      }}>
        <DropdownMenu.Label className="application-intent-label">APPLICATION ACTIONS</DropdownMenu.Label>
        {actions.map(({ id, label, icon: Icon }) => <DropdownMenu.Item key={id} className="application-intent-item" onSelect={() => { pendingAction.current = id; }}><Icon size={16} /><span>{label}</span></DropdownMenu.Item>)}
        {isAdmin && <><DropdownMenu.Separator className="application-intent-separator" /><DropdownMenu.Item className="application-intent-item is-destructive" onSelect={() => { pendingAction.current = 'delete'; }}><Trash2 size={16} /><span>Delete application</span></DropdownMenu.Item></>}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>;
}

// ─── Pre-EMGS Workflow Timeline ───────────────────────────────────────────────

function WorkflowTimeline({ app }) {
  const currentIdx = WORKFLOW_STAGES.findIndex((s) => s.status === app.status);
  const isRejected = app.status === 'REJECTED';

  return (
    <div className="space-y-0">
      {WORKFLOW_STAGES.map((stage, idx) => {
        const isDone = !isRejected && currentIdx >= idx;
        const isCurrent = !isRejected && currentIdx === idx;
        const isLast = idx === WORKFLOW_STAGES.length - 1;

        return (
          <div key={stage.status} className="flex gap-3">
            <div className="flex flex-col items-center">
              <div className={`flex h-7 w-7 items-center justify-center rounded-full border-2 flex-shrink-0 transition-colors
                ${isDone ? 'border-primary bg-primary' : isCurrent ? 'border-primary bg-primary/10' : 'border-muted bg-muted/30'}`}>
                {isDone
                  ? <CheckCircle2 className="h-3.5 w-3.5 text-white" />
                  : <div className={`h-2 w-2 rounded-full ${isCurrent ? 'bg-primary' : 'bg-muted-foreground/30'}`} />}
              </div>
              {!isLast && <div className={`w-0.5 flex-1 my-1 ${isDone ? 'bg-primary/40' : 'bg-border'}`} style={{ minHeight: 16 }} />}
            </div>
            <div className="pb-4 pt-1 min-w-0">
              <p className={`text-sm font-medium leading-tight ${isDone ? 'text-primary' : 'text-muted-foreground'}`}>
                {stage.label}
              </p>
            </div>
          </div>
        );
      })}

      {/* Offer Letter / Payment / Invoice micro-steps */}
      {currentIdx >= 5 && (
        <div className="mt-2 space-y-2 pl-10">
          {[
            { done: !!app.offerLetterUrl, label: 'Offer Letter Uploaded' },
            { done: !!app.paymentProofUrl, label: 'Payment Proof Submitted' },
            { done: !!app.paymentVerifiedAt, label: 'Payment Verified' },
            { done: !!app.invoiceIssuedAt, label: 'Invoice Issued' },
          ].map(({ done, label }) => (
            <div key={label} className="flex items-center gap-2">
              <div className={`h-4 w-4 rounded-full flex items-center justify-center border ${done ? 'border-emerald-500 bg-emerald-500' : 'border-muted-foreground/30'}`}>
                {done && <CheckCircle2 className="h-2.5 w-2.5 text-white" />}
              </div>
              <span className={`text-xs ${done ? 'text-emerald-700 font-medium' : 'text-muted-foreground'}`}>{label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── EMGS Progress ────────────────────────────────────────────────────────────

// ─── File upload modal ────────────────────────────────────────────────────────

function FileUploadModal({ title, onClose, onUpload, uploading }) {
  const modal = useModal({ onClose, label: title });
  const [file, setFile] = useState(null);

  const handleUpload = () => {
    if (!file) { toast.error('Please select a file'); return; }
    onUpload(file);
  };

  return (
    <div {...modal} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-sm rounded-xl bg-background shadow-2xl border border-border">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-sm font-semibold">{title}</h2>
        </div>
        <div className="p-5 space-y-4">
          <div
            className="rounded-lg border-2 border-dashed border-border p-6 text-center cursor-pointer hover:border-primary/50 transition-colors"
            onClick={() => document.getElementById('file-upload-input').click()}
          >
            <Upload className="mx-auto h-8 w-8 text-muted-foreground mb-2" />
            {file
              ? <p className="text-sm font-medium text-primary">{file.name}</p>
              : <p className="text-sm text-muted-foreground">Click to select file (PDF, JPEG, PNG — max 15MB)</p>}
          </div>
          <input
            id="file-upload-input"
            type="file"
            className="hidden"
            accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
            onChange={(e) => setFile(e.target.files[0] || null)}
          />
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-4">
          <Button variant="outline" size="sm" onClick={onClose} disabled={uploading}>Cancel</Button>
          <Button size="sm" onClick={handleUpload} disabled={uploading || !file}>
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {uploading ? 'Uploading...' : 'Upload'}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─── EMGS Update Modal ────────────────────────────────────────────────────────

function EmgsModal({ current, onClose, onUpdate, saving }) {
  const STEPS = EMGS_STAGES.map(stage => stage.pct);
  const [pct, setPct] = useState(STEPS.includes(current) ? current : STEPS[0]);
  const [notes, setNotes] = useState('');
  return <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
    <DialogContent className="max-w-sm">
      <DialogHeader><DialogTitle>Update EMGS progress</DialogTitle><DialogDescription>Choose the current milestone. Admins can move progress forward or back.</DialogDescription></DialogHeader>
      <form className="space-y-5" onSubmit={event => { event.preventDefault(); if (!saving) onUpdate(pct, notes); }}>
        <div><label htmlFor="emgs-progress" className="mb-2 block text-xs font-medium">Current EMGS progress</label>
          <select id="emgs-progress" disabled={saving} className="w-full min-w-0 rounded-md border border-input bg-background px-3 py-2.5 text-sm" value={pct} onChange={event => setPct(Number(event.target.value))}>
            {EMGS_STAGES.map(stage => <option key={stage.pct} value={stage.pct}>{stage.pct}% — {stage.label}</option>)}
          </select>
        </div>
        <div><label htmlFor="emgs-notes" className="mb-2 block text-xs font-medium">Notes (optional)</label><textarea id="emgs-notes" disabled={saving} className="min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={notes} onChange={event => setNotes(event.target.value)} placeholder="Add a short update…" /></div>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" loading={saving} loadingText="Saving…">Update Progress</Button></div>
      </form>
    </DialogContent>
  </Dialog>;
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function ApplicationDetail() {
  const ask = useConfirm();
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const sections = [['admissions', 'Process', ClipboardCheck], ['overview', 'Student details', LayoutDashboard], ['payments', 'Payments', CreditCard], ['documents', 'Documents & travel', FileText], ['activity', 'Activity', History]];
  const tab = sections.some(([key]) => key === params.get('tab')) ? params.get('tab') : 'admissions';
  const sectionNav = useRef(null);
  const changeTab = (value) => {
    setParams(previous => { const next = new URLSearchParams(previous); next.set('tab', value); return next; });
    sectionNav.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const { user } = useAuthStore();
  const [application, setApplication] = useState(null);
  const applicationRequest = useRef(0);
  const [loading, setLoading] = useState(true);
  const [liveUpdate, setLiveUpdate] = useState(false);

  // Action states
  const [newNote, setNewNote] = useState('');
  const [addingNote, setAddingNote] = useState(false);
  const [processing, setProcessing] = useState(false);

  const [loe, setLoe] = useState(null);
  const [appDocuments, setAppDocuments] = useState([]);

  // Modals
  const [showStatusControl, setShowStatusControl] = useState(false);
  const [showUploadOL, setShowUploadOL] = useState(false);
  const [showEmgsModal, setShowEmgsModal] = useState(false);
  const [editingPostEval, setEditingPostEval] = useState(false);
  const [previewFile, setPreviewFile] = useState(null); // { url, label }
  const fileModal = useModal({ open: !!previewFile, onClose: () => setPreviewFile(null), label: previewFile?.label || 'File preview' });
  const [emailPreview, setEmailPreview] = useState(null);
  const emailModal = useModal({ open: !!emailPreview, onClose: () => setEmailPreview(null), label: 'Offer letter email preview' });
  const [emailPreviewWidth, setEmailPreviewWidth] = useState('desktop');
  const [showEmgsPaymentSetup, setShowEmgsPaymentSetup] = useState(false);

  const isAdmin = ADMIN_ROLES.includes(user?.role);
  const isEmgsStage = !!application?.emgsSubmission;

  // Required docs (passport, photo, academic, etc.) are student-level (applicationId = null).
  // Show this application's own docs PLUS the student's global docs, but not other apps' docs.
  const fetchDocuments = useCallback(async (studentId) => {
    if (!studentId) return;
    try {
      const res = await documentAPI.list(studentId);
      const all = res.data.data || [];
      setAppDocuments(all.filter(d => !d.applicationId || d.applicationId === id));
    } catch {
      /* non-fatal */
    }
  }, [id]);

  const fetchApplication = useCallback(async (silent = false) => {
    const sequence = ++applicationRequest.current;
    if (!silent) setLoading(true);
    try {
      const res = await applicationAPI.get(id);
      if (sequence !== applicationRequest.current) return;
      setApplication(res.data.data);
      loeAPI.get(id).then(res => setLoe(res.data.data?.loe || null)).catch(() => {});
      fetchDocuments(res.data.data?.student?.id);
    } catch {
      if (sequence !== applicationRequest.current) return;
      toast.error('Application not found');
      navigate(-1);
    } finally {
      if (sequence === applicationRequest.current) setLoading(false);
    }
  }, [id, navigate, fetchDocuments]);

  useEffect(() => { fetchApplication(); return () => { applicationRequest.current += 1; }; }, [fetchApplication]);

  // Real-time updates
  useEffect(() => {
    const onStatusChange = (e) => {
      if (e.detail?.id === id) {
        setLiveUpdate(true);
        fetchApplication(true);
        setTimeout(() => setLiveUpdate(false), 2500);
      }
    };
    const onNoteAdded = (e) => { if (e.detail?.applicationId === id) fetchApplication(true); };
    window.addEventListener('mashroute:statusChanged', onStatusChange);
    window.addEventListener('mashroute:noteAdded', onNoteAdded);
    return () => {
      window.removeEventListener('mashroute:statusChanged', onStatusChange);
      window.removeEventListener('mashroute:noteAdded', onNoteAdded);
    };
  }, [id, fetchApplication]);

  useEffect(() => {
    if (!showStatusControl) return;
    const frame = requestAnimationFrame(() => {
      const field = document.getElementById('application-workflow-status');
      field?.scrollIntoView({ block: 'nearest' });
      field?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [showStatusControl]);
  const closeStatusControl = () => {
    setShowStatusControl(false);
    document.getElementById('application-actions-trigger')?.focus({ preventScroll: true });
  };

  // ─── Action handlers ───────────────────────────────────────────────────────

  const handleAction = (actionId) => {
    switch (actionId) {
      case 'accept': handleAccept(); break;
      case 'update-status': setShowStatusControl(true); break;
      case 'view-payments': changeTab('payments'); break;
      case 'view-documents': changeTab('documents'); break;
      case 'view-activity': changeTab('activity'); break;
      case 'upload-ol': setShowUploadOL(true); break;
      case 'view-ol':
        if (application.offerLetterUrl) setPreviewFile({ url: application.offerLetterUrl, label: 'Offer Letter' });
        break;
      case 'retry-ol-email': handleRetryOfferLetterEmail(); break;
      case 'update-emgs': setShowEmgsModal(true); break;
      case 'edit': navigate(`/applications/${id}/edit`); break;
      case 'delete': handleDelete(); break;
      default: break;
    }
  };

  const handleAccept = async () => {
    setProcessing(true);
    try {
      const res = await applicationAPI.accept(id);
      setApplication(res.data.data);
      toast.success('Application accepted');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to accept application');
    } finally {
      setProcessing(false);
    }
  };

  // Build & open a pre-filled offer-letter request email to the university.
  const emailUniversityForOfferLetter = (appData) => {
    const uni = appData?.university || {};
    const st = appData?.student || {};
    if (!uni.email) {
      toast.error("This university has no contact email. Add it in Universities → Edit, then try again.");
      return;
    }
    const subject = `Offer Letter Request — ${st.fullName || 'Student'} (${appData.referenceNo})`;
    const body = [
      `Dear ${uni.name || 'Admissions Office'},`,
      '',
      'We would like to request an offer letter for the following student:',
      '',
      `Student Name : ${st.fullName || '-'}`,
      `Passport No  : ${st.passportNumber || '-'}`,
      `Nationality  : ${st.nationality || '-'}`,
      `Program      : ${appData.program || '-'}`,
      `Intake       : ${[appData.intake, appData.intakeYear].filter(Boolean).join(' ') || '-'}`,
      `Application  : ${appData.referenceNo}`,
      '',
      "Kindly issue the offer letter at your earliest convenience. The student's supporting documents are available on request.",
      '',
      'Thank you,',
    ].join('\n');
    window.location.href =
      `mailto:${encodeURIComponent(uni.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    toast.success(`Offer-letter request email opened for ${uni.name || 'the university'}`);
  };

  const handleUploadOfferLetter = async (file) => {
    setProcessing(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await applicationAPI.uploadOfferLetter(id, fd);
      setApplication(res.data.data);
      setShowUploadOL(false);
      toast.success('Offer Letter uploaded successfully');
      try {
        await applicationAPI.retryOfferLetterIssuedEmail(id);
        toast.success('Offer Letter Issued notification sent');
      } catch (emailError) {
        toast.error(emailError.response?.data?.message || 'Offer Letter saved, but the notification could not be sent');
      }
      setShowEmgsPaymentSetup(true);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Upload failed');
    } finally {
      setProcessing(false);
    }
  };

  const handleRetryOfferLetterEmail = async () => {
    setProcessing(true);
    try {
      const preview = await applicationAPI.previewOfferLetterIssuedEmail(id);
      setEmailPreview(preview.data.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Offer Letter Issued email preview failed');
    } finally {
      setProcessing(false);
    }
  };

  const handleSendOfferLetterEmail = async () => {
    setProcessing(true);
    try {
      const res = await applicationAPI.retryOfferLetterIssuedEmail(id);
      const sent = (res.data.data?.results || []).filter((result) => result.status === 'SENT').length;
      setEmailPreview(null);
      toast.success(sent ? `Offer Letter Issued email sent to ${sent} recipient${sent === 1 ? '' : 's'}` : 'Offer Letter Issued email was already sent');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Offer Letter Issued email send failed');
    } finally {
      setProcessing(false);
    }
  };

  const handleUpdateEmgs = async (percentage, notes, evidence) => {
    setProcessing(true);
    try {
      const res = await applicationAPI.updateEmgs(id, percentage, notes, evidence);
      setApplication(res.data.data);
      setShowEmgsModal(false);
      await fetchApplication(true);
      toast.success(`EMGS progress updated to ${percentage}%`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update EMGS progress');
    } finally {
      setProcessing(false);
    }
  };

  const handleCommissionStatus = async (status) => {
    const verb = status === 'PAID' ? 'paid' : 'eligible';
    if (!(await ask({ title: `Mark commission as ${verb}?`, description: 'This notifies the agent or staff by WhatsApp when it is enabled.', confirmLabel: 'Confirm' }))) return;
    setProcessing(true);
    try {
      const res = await applicationAPI.setCommissionStatus(id, status);
      setApplication(res.data.data);
      await fetchApplication(true);
      toast.success(`Commission marked ${verb}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update commission status');
    } finally {
      setProcessing(false);
    }
  };

  const handleUpdatePostEval = async (status) => {
    setProcessing(true);
    try {
      const res = await applicationAPI.updatePostEval(id, status);
      setApplication(res.data.data);
      await fetchApplication(true);
      const label = POST_EVAL_STAGES.find((s) => s.value === status)?.label || status;
      toast.success(`Moved to: ${label}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update post-eVAL status');
    } finally {
      setProcessing(false);
    }
  };

  const handleUploadEvisa = async (file) => {
    if (!file) { toast.error('Please select a file'); return; }
    setProcessing(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await applicationAPI.uploadEvisa(id, fd);
      setApplication(res.data.data);
      await fetchApplication(true);
      toast.success('eVisa uploaded');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Upload failed');
    } finally {
      setProcessing(false);
    }
  };

  const handleUploadApproval = async (kind, file) => {
    if (!file) { toast.error('Please select a file'); return; }
    setProcessing(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = kind === 'emgs'
        ? await applicationAPI.uploadEmgsApproval(id, fd)
        : await applicationAPI.uploadEvalApproval(id, fd);
      setApplication(res.data.data);
      await fetchApplication(true);
      toast.success(kind === 'emgs' ? 'EMGS approval uploaded' : 'eVAL approval uploaded');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Upload failed');
    } finally {
      setProcessing(false);
    }
  };

  const handleUploadFlightTicket = async (file) => {
    if (!file) { toast.error('Please select a file'); return; }
    setProcessing(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await applicationAPI.updateArrival(id, fd);
      setApplication(res.data.data);
      await fetchApplication(true);
      toast.success('Flight ticket uploaded');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Upload failed');
    } finally {
      setProcessing(false);
    }
  };

  const handleAddNote = async () => {
    if (!newNote.trim()) return;
    setAddingNote(true);
    try {
      await applicationAPI.addNote(id, newNote, false);
      setNewNote('');
      await fetchApplication(true);
      toast.success('Note added');
    } catch {
      toast.error('Failed to add note');
    } finally {
      setAddingNote(false);
    }
  };

  const handleDelete = async () => {
    if (!(await ask({ title: 'Delete this application?', description: 'It can be restored from Restore.', confirmLabel: 'Delete', tone: 'danger' }))) return;
    setProcessing(true);
    try {
      await applicationAPI.delete(id);
      toast.success('Application deleted');
      navigate('/applications');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete');
    } finally {
      setProcessing(false);
    }
  };

  useEffect(() => { const nav = sectionNav.current; const active = nav?.querySelector('[aria-pressed=true]'); if (nav && active && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, active.offsetLeft - 12); }, [tab, loading]);

  // ─── Render ────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <LoadingState label="Loading application…" variant="form" />
    );
  }
  if (!application) return null;

  const app = application;
  const currentFlow = applicationProcess(app);
  const arrivalInProcess = tab === 'admissions' && currentFlow.step === 6;
  const workflowVisible = tab === 'documents' || arrivalInProcess;
  const isOfferLetterStage = ['OFFER_LETTER_ISSUED', 'EMGS_PROCESSING', 'COMPLETED'].includes(app.status);
  const canUploadProof = isOfferLetterStage && app.offerLetterUrl;

  // ── Post-eVAL workflow gating (separate from EMGS %) ──
  // The whole section unlocks once 70% eVAL Approved is reached. Within it,
  // visibility is driven by `postEvalStatus`, NOT by the percentage number.
  const emgsPct = app.emgsPercentage || 0;
  const isCompleted = app.status === 'COMPLETED';
  const canUpload = isAdmin || ['STAFF', 'REGISTERED_AGENT'].includes(user?.role);   // Staff/Agent + Admin can upload
  const postEvalStatus = app.postEvalStatus || null;
  const postIdx = postEvalIndex(postEvalStatus);          // -1 when not started
  // The post-eVAL workflow is the "active" focus between 70% and 80%, until
  // arrival is completed. While active the EMGS % progress card is hidden and
  // the post-eVAL section takes over; once Arrival Completed it flips back so
  // the admin continues the EMGS status (80 → 100).
  const postEvalActive =
    currentFlow.step === 6;
  const inAwaitingEvisa = postEvalStatus === 'AWAITING_EVISA';
  // eVisa upload only becomes available once the stage is "eVisa Approved".
  // (In "Awaiting for eVisa" only the EMGS + eVAL approval letters are uploaded.)
  const showEvisa = (!!app.emgsApprovalUrl && !!app.evalApprovalUrl) || postIdx >= postEvalIndex('EVISA_APPROVED') || !!app.evisaUrl;
  // Show arrival/tuition from "Under Arrival" onward (or data already exists).
  const showArrival =
    postIdx >= postEvalIndex('UNDER_ARRIVAL') || !!app.evisaUrl || !!app.flightTicketUrl || !!app.tuitionProofUrl || !!app.arrivalDate;
  // Derived tuition verification state (falls back for pre-existing rows)
  const tuitionStatus =
    app.tuitionVerificationStatus && app.tuitionVerificationStatus !== 'NONE'
      ? app.tuitionVerificationStatus
      : app.tuitionVerifiedAt ? 'VERIFIED' : app.tuitionProofUrl ? 'PENDING' : 'NONE';

  // Logical gating: which stage can be reached next, and what (if anything) blocks it.
  const nextPostEvalStage = POST_EVAL_STAGES[postIdx + 1] || null;
  const postEvalBlockReason = (target) => {
    if (!target) return null;
    // To mark "eVisa Approved", both approval letters must be uploaded first.
    if (target === 'EVISA_APPROVED' && (!app.emgsApprovalUrl || !app.evalApprovalUrl)) {
      return 'Upload the EMGS & eVAL approval letters first.';
    }
    // To move to "Under Arrival" (or complete), the eVisa must be uploaded.
    if (['EVISA_APPROVED', 'UNDER_ARRIVAL', 'ARRIVAL_COMPLETED'].includes(target) && !app.evisaUrl) {
      return 'Upload the eVisa document first.';
    }
    if (target === 'ARRIVAL_COMPLETED') {
      if (!app.flightTicketUrl) return 'Upload the flight ticket first.';
      if (!app.arrivalDate || new Date(app.arrivalDate).toISOString().slice(0, 10) > new Date().toISOString().slice(0, 10)) return 'Record the actual arrival date, on or before today.';
      if (app.operationsPolicy?.tuitionBeforeArrival !== false && !(app.operationsPolicy?.tuitionCleared ?? (tuitionStatus === 'VERIFIED'))) return 'Verify the tuition payment first.';
      if (app.operationsPolicy?.emgsPaymentTiming === 'BEFORE_ARRIVAL' && !['FULLY_PAID', 'OVERPAID', 'NOT_REQUIRED'].includes(app.emgsPaymentStatus)) return 'Verify the EMGS payment before confirming arrival.';
    }
    return null;
  };
  const nextStageBlock = postEvalBlockReason(nextPostEvalStage?.value);

  // All workflow documents that have been uploaded — for the Documents section
  // (view / download / replace). Only rows with a file are shown.
  const workflowDocs = [
    { key: 'offer', deleteKind: 'offer-letter', label: 'Offer Letter', url: app.offerLetterUrl, at: app.offerLetterUploadedAt, by: app.offerLetterUploadedBy, replace: handleUploadOfferLetter, adminOnly: true },
    { key: 'emgs', deleteKind: 'emgs-approval', label: 'EMGS Approval Letter', url: app.emgsApprovalUrl, at: app.emgsApprovalUploadedAt, replace: (f) => handleUploadApproval('emgs', f) },
    { key: 'eval', deleteKind: 'eval-approval', label: 'eVAL Approval Letter', url: app.evalApprovalUrl, at: app.evalApprovalUploadedAt, replace: (f) => handleUploadApproval('eval', f) },
    { key: 'evisa', deleteKind: 'evisa', label: 'eVisa', url: app.evisaUrl, at: app.evisaUploadedAt, by: app.evisaUploadedBy, replace: handleUploadEvisa },
    { key: 'flight', label: 'Flight Ticket', url: app.flightTicketUrl, replace: handleUploadFlightTicket },
  ].filter((d) => d.url);

  const arrivalContent = <>
          {/* ── Post-eVAL / eVisa & Arrival Process (active between 70% and arrival completion) ── */}
          {workflowVisible && postEvalActive && (
            <SectionCard title="Visa & arrival steps" icon={PlaneLanding}>
              <div className="space-y-2.5">
                {POST_EVAL_STAGES.map((stage, i) => {
                  const reached = postIdx >= i;
                  const isCurrent = postIdx === i;
                  return (
                    <div
                      key={stage.value}
                      className={`flex items-center gap-3 rounded-lg border p-3 transition-colors ${
                        isCurrent
                          ? 'border-primary/40 bg-primary/5'
                          : reached
                            ? 'border-emerald-200 bg-emerald-50/60 dark:bg-emerald-950/20'
                            : 'border-border bg-muted/20'
                      }`}
                    >
                      <div
                        className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          reached
                            ? 'bg-emerald-500 text-white'
                            : isCurrent
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {reached && !isCurrent ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-medium ${reached || isCurrent ? 'text-foreground' : 'text-muted-foreground'}`}>
                          {stage.label}
                        </p>
                        {isCurrent && <p className="text-[11px] text-primary">Current stage</p>}
                      </div>
                    </div>
                  );
                })}
              </div>

              {isAdmin && nextPostEvalStage ? <div className="mt-4 space-y-2"><Button size="sm" className="w-full" loading={processing} loadingText="Saving…" disabled={!!nextStageBlock} onClick={() => handleUpdatePostEval(nextPostEvalStage.value)}>{nextPostEvalStage.value === 'ARRIVAL_COMPLETED' ? 'Confirm arrival & continue EMGS' : `Confirm: ${nextPostEvalStage.label}`}</Button>{nextStageBlock && <p className="text-xs text-amber-600">{nextStageBlock}</p>}</div> : <p className="mt-4 text-xs text-muted-foreground">Your tenant admin confirms each step. Staff and agents can upload the documents and flight details.</p>}
            </SectionCard>
          )}

          {/* ── Post-eVAL documents: each upload animates away once done, revealing the next ── */}
          <AnimatePresence mode="popLayout" initial={false}>
            {/* Approval Letters — visible until BOTH letters are uploaded, then animates out */}
            {workflowVisible && postEvalActive && (!app.emgsApprovalUrl || !app.evalApprovalUrl) && (
              <motion.div
                key="approvals"
                layout
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.3, ease: 'easeInOut' }}
              >
                <SectionCard title="Approval Letters" icon={FileText}>
                  <p className="mb-3 text-xs text-muted-foreground">Upload both letters to unlock the eVisa step.</p>
                  <AnimatePresence mode="popLayout" initial={false}>
                    {[
                      { key: 'emgs', label: 'EMGS Approval Letter', url: app.emgsApprovalUrl },
                      { key: 'eval', label: 'eVAL Approval Letter', url: app.evalApprovalUrl },
                    ].filter((item) => !item.url).map((item) => (
                      <motion.div
                        key={item.key}
                        layout
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: 24 }}
                        transition={{ duration: 0.3, ease: 'easeInOut' }}
                        className="mb-3 rounded-lg border border-border bg-muted/20 p-3 last:mb-0"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-muted">
                              <FileText className="h-4 w-4 text-muted-foreground" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">{item.label}</p>
                              <p className="text-[11px] text-muted-foreground">Not uploaded yet</p>
                            </div>
                          </div>
                          {canUpload && (
                            <>
                              <input id={`approval-${item.key}`} type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png,.webp"
                                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleUploadApproval(item.key, f); }} />
                              <Button variant="ghost" size="sm" className="flex-shrink-0" onClick={() => document.getElementById(`approval-${item.key}`).click()} disabled={processing}>
                                <Upload className="h-3.5 w-3.5" /> Upload
                              </Button>
                            </>
                          )}
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </SectionCard>
              </motion.div>
            )}

            {/* eVisa — visible at "eVisa Approved" until uploaded, then animates out */}
            {workflowVisible && postEvalActive && showEvisa && !app.evisaUrl && (
              <motion.div
                key="evisa"
                layout
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.3, ease: 'easeInOut' }}
              >
                <SectionCard title="eVisa" icon={FileText}>
                  {canUpload ? (
                    <div className="rounded-lg border-2 border-dashed border-border p-6 text-center">
                      <FileText className="mx-auto h-8 w-8 text-muted-foreground mb-2" />
                      <p className="text-sm text-muted-foreground mb-3">Upload the approved eVisa document</p>
                      <input id="evisa-input" type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png,.webp"
                        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleUploadEvisa(f); }} />
                      <Button size="sm" onClick={() => document.getElementById('evisa-input').click()} disabled={processing}>
                        {processing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                        Upload eVisa
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 p-4 text-sm text-amber-700">
                      <AlertCircle className="h-4 w-4 flex-shrink-0" /> eVisa not yet uploaded
                    </div>
                  )}
                </SectionCard>
              </motion.div>
            )}

            {/* Arrival — Under Arrival: flight/arrival date + flight ticket (animates in) */}
            {workflowVisible && postEvalActive && showArrival && (
              <motion.div
                key="arrival"
                layout
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.3, ease: 'easeInOut' }}
              >
                <SectionCard title="Arrival" icon={PlaneLanding}>
                  {app.operationsPolicy?.tuitionBeforeArrival !== false && !app.operationsPolicy?.tuitionCleared && <div className="mb-4 rounded-lg border p-3 text-sm"><p>Verify the tuition payment in Payments before confirming arrival.</p><Button className="mt-3" size="sm" variant="outline" onClick={() => changeTab('payments')}>Open university payments</Button></div>}
                  <ArrivalCard application={app} canEdit={canUpload} onRefresh={() => fetchApplication(true)} />
                </SectionCard>
              </motion.div>
            )}

          </AnimatePresence>

  </>;

  return (
    <div className="application-workspace profile-components">
      {showEmgsPaymentSetup && application && (
        <EmgsPaymentSetupModal
          application={application}
          onClose={() => setShowEmgsPaymentSetup(false)}
          onConfigured={() => fetchApplication(true)}
        />
      )}
      {emailPreview && (
        <div {...emailModal} className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
              <div><p className="font-semibold">Offer Letter Issued Email Preview</p><p className="text-xs text-muted-foreground">{emailPreview.subject} · {emailPreview.recipient.type}: {emailPreview.recipient.email}</p></div>
              <div className="flex items-center gap-2"><Button variant="outline" size="sm" onClick={() => setEmailPreviewWidth(emailPreviewWidth === 'desktop' ? 'mobile' : 'desktop')}>{emailPreviewWidth === 'desktop' ? 'Mobile preview' : 'Desktop preview'}</Button><Button variant="outline" size="sm" onClick={() => setEmailPreview(null)}>Close</Button><Button size="sm" disabled={processing} onClick={handleSendOfferLetterEmail}>{processing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}Send Notification</Button></div>
            </div>
            <div className="grid min-h-0 flex-1 gap-4 overflow-auto bg-muted/30 p-4 lg:grid-cols-[1fr_280px]">
              <div className="mx-auto w-full overflow-hidden rounded-xl border bg-white transition-all" style={{ maxWidth: emailPreviewWidth === 'mobile' ? 390 : 760 }}><PrivatePreview title="Rendered Offer Letter email" srcDoc={emailPreview.html} className="h-[68vh] w-full border-0" sandbox="allow-popups" /></div>
              <aside className="space-y-4 rounded-xl border bg-background p-4 text-sm"><div><p className="font-semibold">Attachment</p><p className="text-muted-foreground">{emailPreview.attachmentIncluded ? 'Official PDF included' : 'Unavailable; email cannot be sent without the official PDF'}</p></div><div><p className="font-semibold">Plain-text preview</p><pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-3 text-xs">{emailPreview.text}</pre></div><p className="text-xs text-muted-foreground">Opening this preview does not send email or create an active access token.</p></aside>
            </div>
          </div>
        </div>
      )}
      {/* File Preview Modal */}
      {previewFile && (
        <div {...fileModal} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="flex w-full max-w-4xl flex-col rounded-2xl border border-border bg-background shadow-2xl overflow-hidden" style={{ height: '90vh' }}>
            <div className="flex items-center justify-between border-b border-border px-5 py-4 flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                  <FileText className="h-5 w-5 text-primary" />
                </div>
                <p className="font-semibold text-sm">{previewFile.label}</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewFile.url}
                  download
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </a>
                <button
                  onClick={() => setPreviewFile(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-muted transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-muted/30 overflow-hidden">
              <PrivatePreview
                src={previewFile.url}
                title={previewFile.label}
                className="h-full w-full border-0"
                allow="autoplay"
              />
            </div>
          </div>
        </div>
      )}

      <WorkspaceHeader back title={app.student?.fullName || 'Application'} eyebrow={null}
        avatar={<StudentAvatar student={app.student} documents={appDocuments} size="lg" />}
        badge={<StatusBadge status={app.status} label={applicationStageLabel(app)} />}
        description={`${app.referenceNo} · ${app.university?.name || 'University not selected'} · ${app.program || 'Course not selected'}`}
        actions={<><IWantToMenu app={app} user={user} onAction={handleAction} />{['DRAFT', 'ACTION_REQUIRED'].includes(app.admissionStage || 'DRAFT') && <Button variant="outline" size="sm" aria-label="Edit application" onClick={() => navigate(`/applications/${id}/edit`)}><Edit size={15} /> Edit</Button>}</>} />
      <div className="application-record-meta"><span><CalendarDays size={14} />{app.intake || app.intakeYear || 'Intake not selected'}</span><span><Clock size={14} />Created {formatDate(app.createdAt)}</span>{liveUpdate && <span role="status" className="flex items-center gap-1 text-xs text-emerald-600"><Wifi size={12} /> Updated live</span>}</div>
      {isAdmin && showStatusControl && <WorkflowStatusControl application={app} onChanged={() => fetchApplication(true)} onCancel={closeStatusControl} onSaved={message => { closeStatusControl(); toast.success(message); }} />}
      <nav ref={sectionNav} className="application-tabs" aria-label="Application sections">{sections.map(([key, title, Icon]) => <button key={key} type="button" className="relative" aria-pressed={tab === key} aria-controls={`application-${key}-panel`} onClick={() => changeTab(key)}><Icon size={15} />{title}{tab === key && <SlidingTabIndicator scope={`application-sections-${id}`} />}</button>)}</nav>
      <section id="application-admissions-panel" aria-label="Admissions" hidden={tab !== 'admissions'} className="application-pane"><AdmissionsPanel universityName={app.university?.name} applicationId={id} arrivalContent={arrivalContent} onChange={() => fetchApplication(true)} onNavigate={changeTab} revisionKey={`${app.workflowStage}:${app.admissionVersion}:${app.emgsPaymentStatus}:${app.emgsPercentage}:${app.postEvalStatus}:${app.emgsSubmission?.recordedAt}`} onWorkflowAction={command => command === 'emgs' ? setShowEmgsModal(true) : document.getElementById('arrival-workspace')?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })} /></section>
      {tab === 'payments' && <section id="application-payments-panel" aria-label="Payments" className="application-pane space-y-5"><EmgsPaymentCard application={app} canVerify={isAdmin} onChanged={fetchApplication} /><ApplicationPaymentSections application={app} canManage={isAdmin} onChanged={() => fetchApplication(true)} /></section>}
      <div hidden={['admissions', 'payments'].includes(tab)} id={['overview', 'documents', 'activity'].includes(tab) ? `application-${tab}-panel` : undefined} className="application-overview-grid application-pane grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* ── Left column ── */}
        <div className="space-y-6 lg:col-span-2">
          <div hidden={tab !== 'overview'} className="space-y-6">
          {/* Student info */}
          <SectionCard title="Student Information">
            <div className="grid grid-cols-2 gap-x-6 gap-y-3">
              <div className="col-span-2">
                <InfoRow label="Portal ID (Drive folder)" value={studentUniqueId(app.student)} />
              </div>
              <InfoRow label="Full Name" value={app.student?.fullName} />
              <InfoRow label="Passport No." value={app.student?.passportNumber} />
              <InfoRow label="Nationality" value={app.student?.nationality} />
              <InfoRow label="Email" value={app.student?.email} />
              <InfoRow label="Phone" value={app.student?.phone} />
              <InfoRow label="Date of Birth" value={formatDate(app.student?.dateOfBirth)} />
            </div>
          </SectionCard>

          {/* Application details */}
          <SectionCard title="Application Details">
            <div className="grid grid-cols-2 gap-x-6 gap-y-3">
              <InfoRow label="University" value={app.university?.name} />
              <InfoRow label="Country" value={app.country} />
              <InfoRow label="Campus" value={app.campus || app.intakeRecord?.campusName || app.campusCode} />
              <InfoRow label="Level" value={app.intakeRecord?.studyLevel} />
              <InfoRow label="Program" value={app.program} />
              <InfoRow label="Intake" value={app.intake || app.intakeYear?.toString()} />
              <InfoRow label="Priority" value={app.priority} />
              <InfoRow label="Agent" value={app.agent ? `${app.agent.firstName} ${app.agent.lastName}` : undefined} />
              <InfoRow label="Submitted" value={formatDate(app.submittedAt)} />
              <InfoRow label="Created" value={formatDate(app.createdAt)} />
            </div>
            {app.isAccepted && (
              <div className="mt-4 pt-4 border-t border-border grid grid-cols-2 gap-x-6 gap-y-3">
                <InfoRow
                  label="Accepted By"
                  value={app.acceptedBy ? `${app.acceptedBy.firstName} ${app.acceptedBy.lastName}` : undefined}
                />
                <InfoRow label="Accepted At" value={formatDate(app.acceptedAt)} />
              </div>
            )}
          </SectionCard>

          </div>
          <div hidden={tab !== 'documents'} className="space-y-6">
          <SectionCard title="Application files" icon={FileText}><p className="mb-4 text-sm text-muted-foreground">View student documents, offer letters and travel documents here.</p><div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={() => navigate(`/students/${app.studentId}?tab=documents`)}>Student documents</Button><Button variant="outline" size="sm" onClick={() => changeTab('admissions')}>Add optional document</Button>{isAdmin && ['SUBMITTED_TO_UNIVERSITY', 'UNDER_UNIVERSITY_REVIEW', 'CONDITIONAL_OFFER', 'FULL_OFFER_ISSUED'].includes(app.admissionStage) && <Button size="sm" onClick={() => setShowUploadOL(true)}><Upload size={14} />{app.offerLetterUrl ? 'Replace offer letter' : 'Upload offer letter'}</Button>}</div></SectionCard>
          {workflowDocs.length === 0 && <div className="application-empty"><FileText size={30} /><h3>No workflow files yet</h3><p>Offer letters and travel documents will appear here as you progress through the application.</p></div>}
          {/* Documents — all uploaded workflow files: view / download / replace */}
          {workflowDocs.length > 0 && (
            <SectionCard title="Documents" icon={FileText}>
              <div className="space-y-2.5">
                {workflowDocs.map((d) => {
                  const canReplace = d.adminOnly ? isAdmin : canUpload;
                  return (
                    <div key={d.key} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 p-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-emerald-500/10">
                          <FileText className="h-4 w-4 text-emerald-600" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{d.label}</p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {d.at ? `Uploaded ${formatDate(d.at)}` : 'Uploaded'}
                            {d.by ? ` · ${d.by.firstName} ${d.by.lastName}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <Button variant="ghost" size="sm" className="h-8 gap-1.5 text-xs" onClick={() => setPreviewFile({ url: d.url, label: d.label })}>
                          <Eye className="h-3.5 w-3.5" /> View
                        </Button>
                        <a href={d.url} download target="_blank" rel="noopener noreferrer">
                          <Button variant="ghost" size="sm" className="h-8 gap-1.5 text-xs">
                            <Download className="h-3.5 w-3.5" /> Download
                          </Button>
                        </a>
                        {canReplace && (
                          <>
                            <input id={`replace-${d.key}`} type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png,.webp"
                              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) d.replace(f); }} />
                            <Button variant="ghost" size="sm" className="h-8 gap-1.5 text-xs" onClick={() => document.getElementById(`replace-${d.key}`).click()} disabled={processing}>
                              <Upload className="h-3.5 w-3.5" /> Replace
                            </Button>
                          </>
                        )}
                        {isAdmin && d.deleteKind && <WorkflowFileDelete applicationId={app.id} kind={d.deleteKind} label={d.label} onDeleted={() => fetchApplication(true)} />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </SectionCard>
          )}

          </div>
          <div hidden={tab !== 'activity'}>
          {/* Notes */}
          <SectionCard title="Notes">
            <div className="space-y-4">
              <div className="flex gap-2">
                <textarea
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  aria-label="Application note"
                  placeholder="Add a note…"
                  rows={2}
                  className="flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm resize-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <Button
                  aria-label="Add note"
                  onClick={handleAddNote}
                  disabled={addingNote || !newNote.trim()}
                  size="icon"
                  className="self-end h-9 w-9 flex-shrink-0"
                >
                  {addingNote ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </Button>
              </div>
              <div className="space-y-3">
                {(app.notes || []).length === 0 ? (
                  <p className="py-4 text-center text-sm text-muted-foreground">No notes yet</p>
                ) : (
                  (app.notes || []).map((note) => (
                    <div key={note.id} className="flex gap-3">
                      <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">
                        {getInitials(`${note.author?.firstName} ${note.author?.lastName}`)}
                      </div>
                      <div className="flex-1 rounded-lg bg-muted/40 p-3">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-semibold">{note.author?.firstName} {note.author?.lastName}</span>
                          <span className="text-[10px] text-muted-foreground">{formatDate(note.createdAt, 'MMM d, h:mm a')}</span>
                        </div>
                        <p className="text-sm leading-relaxed">{note.content}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </SectionCard>
          </div>
        </div>

        {/* ── Right column ── */}
        <div className="space-y-6">
          {/* ── Progress Card — hidden while the post-eVAL workflow is active ── */}
          {['overview', 'documents'].includes(tab) && !postEvalActive && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  {isEmgsStage ? (
                    <><TrendingUp className="h-4 w-4 text-primary" /> EMGS Progress</>
                  ) : (
                    <><Clock className="h-4 w-4 text-primary" /> Application Workflow</>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {isEmgsStage ? (
                  <EmgsProgress pct={app.emgsPercentage || 0} />
                ) : (
                  <div className="space-y-4"><InfoRow label="Admissions" value={applicationStageLabel(app)} /><InfoRow label="EMGS fees" value={formatStatusLabel(app.emgsPaymentStatus || 'NOT_CONFIGURED')} /><InfoRow label="Case owner" value={app.agent ? `${app.agent.firstName} ${app.agent.lastName}` : 'Unassigned'} /><Button variant="outline" size="sm" onClick={() => changeTab('admissions')}>Open application process</Button></div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Admin: EMGS update quick button — hidden during the post-eVAL workflow */}
          {tab === 'documents' && isAdmin && isEmgsStage && app.status !== 'COMPLETED' && !postEvalActive && (
            <Card>
              <CardContent className="pt-4 pb-4">
                <Button size="sm" onClick={() => setShowEmgsModal(true)} className="w-full" variant="outline">
                  <TrendingUp className="h-4 w-4" /> Update EMGS Progress
                </Button>
              </CardContent>
            </Card>
          )}

          {tab === 'overview' && <SectionCard title="Application follow-up" icon={ClipboardCheck}><p className="mb-4 text-sm text-muted-foreground">Assign work and track due dates in Process.</p><Button variant="outline" size="sm" onClick={() => changeTab('admissions')}>Manage follow-up tasks</Button></SectionCard>}

          {tab === 'documents' && arrivalContent}

          <div hidden={tab !== 'activity'}>
          {/* Status Timeline */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Status History</CardTitle>
            </CardHeader>
            <CardContent>
              {(app.statusHistory || []).length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">No history yet</p>
              ) : (
                <div className="space-y-1">
                  {(app.statusHistory || []).map((h, i) => (
                    <div key={h.id} className="flex gap-3">
                      <div className="flex flex-col items-center">
                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/15 flex-shrink-0">
                          <div className="h-2 w-2 rounded-full bg-primary" />
                        </div>
                        {i < (app.statusHistory || []).length - 1 && (
                          <div className="w-px flex-1 bg-border my-1" style={{ minHeight: 12 }} />
                        )}
                      </div>
                      <div className="pb-3 min-w-0">
                        <p className="text-xs font-semibold">
                          {formatStatusLabel(h.toStatus)}
                          {h.emgsPercentage !== null && h.emgsPercentage !== undefined && (
                            <span className="ml-1 text-primary">({EMGS_STAGES.some(stage=>stage.pct===h.emgsPercentage)?`${h.emgsPercentage}%`:'Legacy internal stage'})</span>
                          )}
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          {h.changedBy ? `${h.changedBy.firstName} ${h.changedBy.lastName}` : 'System'} · {formatDate(h.createdAt, 'MMM d, h:mm a')}
                        </p>
                        {h.notes && <p className="text-xs text-muted-foreground mt-0.5 italic">"{h.notes}"</p>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          </div>
          <div hidden={tab !== 'documents'}>
          {/* Letter of Eligibility */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <FileText className="h-4 w-4 text-primary" />
                Letter of Eligibility
              </CardTitle>
            </CardHeader>
            <CardContent>
              <LOEActions
                application={application}
                loe={loe}
                userRole={user?.role}
                onRefresh={() => loeAPI.get(id).then(res => setLoe(res.data.data?.loe || null)).catch(() => {})}
              />
            </CardContent>
          </Card>
          </div>
        </div>
      </div>

      {/* ── Modals ── */}
      {showUploadOL && (
        <FileUploadModal
          title="Upload Offer Letter"
          onClose={() => setShowUploadOL(false)}
          onUpload={handleUploadOfferLetter}
          uploading={processing}
        />
      )}
      {showEmgsModal && (
        <EmgsModal
          current={app.emgsPercentage || 0}
          onClose={() => setShowEmgsModal(false)}
          onUpdate={handleUpdateEmgs}
          saving={processing}
        />
      )}
    </div>
  );
}
