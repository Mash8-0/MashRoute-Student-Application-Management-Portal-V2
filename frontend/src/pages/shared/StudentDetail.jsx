import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { applicationAPI, documentAPI, studentAPI } from '../../api/endpoints';
import { useAuthStore } from '../../store/authStore';
import { useQueryParams } from '../../hooks/useQueryParams';
import { toast } from '../../components/ui/toast';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '../../components/ui/dialog';
import { LoadingState } from '../../components/ui/loading';
import StatusBadge from '../../components/common/StatusBadge';
import ErrorState from '../../components/common/ErrorState';
import SectionTabs from '../../components/common/SectionTabs';
import StudentHeader from '../../components/students/StudentHeader';
import StudentProfilePanel from '../../components/students/StudentProfilePanel';
import StudentCommunication from '../../components/workspace/StudentCommunication';
import WorkspaceOverview from '../../components/workspace/WorkspaceOverview';
import EducationEditor from '../../components/workspace/EducationEditor';
import EmgsPaymentCard from '../../components/payments/EmgsPaymentCard';
import ApplicationPaymentSections from '../../components/payments/ApplicationPaymentSections';
import { formatDate } from '../../lib/utils';

// A person's record. The sections are addresses (?tab=), so Back and links land on the right one; the header holds identity and the
// few things you can do with the student; everything else lives in its section.
const SECTIONS = [
  ['overview', 'Overview'], ['profile', 'Profile'], ['education and english', 'Education and English'], ['applications', 'Applications'],
  ['documents', 'Documents'], ['payment', 'Payment'], ['communication', 'Communication'], ['activity', 'Activity'],
];
const WORKFLOW_FILES = ['offerLetterUrl', 'paymentProofUrl', 'emgsApprovalUrl', 'evalApprovalUrl', 'evisaUrl', 'flightTicketUrl', 'tuitionProofUrl'];
const NOT_ACTIVE = ['WITHDRAWN', 'REJECTED', 'OFFER_DECLINED'];

function DeleteStudent({ student, onDeleted }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const remove = async () => {
    setBusy(true);
    setError('');
    try {
      await studentAPI.delete(student.id);
      toast.success('Student deleted');
      onDeleted();
    } catch (failure) {
      setError(failure.response?.data?.message || 'The student could not be deleted. Nothing was changed.');
      setBusy(false);
    }
  };
  return <Dialog open={open} onOpenChange={(next) => { if (!busy) { setOpen(next); setError(''); } }}>
    <DialogTrigger asChild><Button variant="outline" size="sm" className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-4 w-4" aria-hidden="true" />Delete</Button></DialogTrigger>
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle className="break-words">Delete {student.fullName}?</DialogTitle>
        <DialogDescription>Their applications and documents leave the active lists. An administrator can restore them later from Restore.</DialogDescription>
      </DialogHeader>
      {error && <ErrorState compact title={error} />}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>Keep student</Button>
        <Button variant="destructive" onClick={remove} loading={busy} loadingText="Deleting…">Delete student</Button>
      </div>
    </DialogContent>
  </Dialog>;
}

export default function StudentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, update] = useQueryParams();
  const user = useAuthStore((state) => state.user);
  const [student, setStudent] = useState(null);
  const [applications, setApplications] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState(null);

  const canEdit = ['TENANT_ADMIN', 'STAFF', 'SUPER_ADMIN', 'REGISTERED_AGENT'].includes(user?.role);
  const canDelete = ['TENANT_ADMIN', 'SUPER_ADMIN'].includes(user?.role);
  const canVerifyPayment = canDelete;
  const requested = params.get('tab');
  const tab = SECTIONS.some(([key]) => key === requested) ? requested : 'overview';
  const selectedApplicationId = params.get('tuitionApp') || '';

  const load = useCallback(async () => {
    setLoading(true);
    setFailure(null);
    try {
      setStudent((await studentAPI.get(id)).data.data);
      const [applicationResult, documentResult] = await Promise.allSettled([applicationAPI.list({ studentId: id, limit: 50 }), documentAPI.list(id)]);
      if (applicationResult.status === 'fulfilled') setApplications(applicationResult.value.data.data || []);
      else { setApplications([]); toast.error('Failed to load student applications'); }
      if (documentResult.status === 'fulfilled') setDocuments(documentResult.value.data.data || []);
      else { setDocuments([]); toast.error('Failed to load student documents'); }
    } catch (error) {
      setStudent(null);
      setFailure(error);
    } finally {
      setLoading(false);
    }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const sections = useMemo(() => SECTIONS.map(([key, label]) => ({
    key, label,
    count: key === 'applications' ? applications.length : key === 'documents' ? documents.length + applications.reduce((sum, row) => sum + WORKFLOW_FILES.filter((field) => row[field]).length, 0) : 0,
  })), [applications, documents]);

  if (loading && !student) return <LoadingState label="Loading student profile…" variant="form" />;
  if (failure || !student) {
    const status = failure?.response?.status;
    return <div className="mx-auto max-w-lg py-10"><ErrorState title={status === 404 ? 'This student could not be found' : status === 403 ? 'You do not have access to this student' : 'This student could not be loaded'}
      message={failure?.response?.data?.message || 'Check your connection and try again.'} onRetry={status === 404 || status === 403 ? undefined : load} retrying={loading} />
      <p className="mt-4 text-center text-sm"><Link to="/students" className="font-medium text-primary hover:underline dark:text-indigo-300">Back to all students</Link></p></div>;
  }

  const activeApplications = applications.filter((row) => !NOT_ACTIVE.includes(row.admissionStage)).length;
  const paymentApplication = applications.find((row) => row.id === selectedApplicationId) || applications[0];

  return <div className="space-y-6">
    <StudentHeader student={student} documents={documents} activeApplications={activeApplications} canEdit={canEdit}
      deleteControl={canDelete && <DeleteStudent student={student} onDeleted={() => navigate('/students')} />} />

    <SectionTabs label="Student sections" scope="student" tabs={sections} active={tab} to={(key) => `?${new URLSearchParams({ tab: key })}`} />

    {tab === 'overview' && <WorkspaceOverview studentId={id} />}
    {tab === 'activity' && <WorkspaceOverview studentId={id} section="activity" />}
    {tab === 'education and english' && <div className="space-y-8"><EducationEditor studentId={id} /><EducationEditor studentId={id} kind="english" /></div>}
    {tab === 'communication' && <StudentCommunication studentId={id} />}
    {tab === 'profile' && <StudentProfilePanel student={student} canEdit={canEdit} />}
    {tab === 'documents' && <StudentProfilePanel student={student} mode="documents" canEdit={canEdit} onRefresh={load} />}

    {tab === 'applications' && <div className="space-y-3">
      {canEdit && <div className="flex justify-end"><Button asChild size="sm"><Link to={`/applications/new?studentId=${id}`}>New application</Link></Button></div>}
      {applications.length === 0
        ? <Card><CardContent className="py-12 text-center text-sm text-muted-foreground">No applications yet.</CardContent></Card>
        : <ul className="space-y-3">{applications.map((application) => <li key={application.id}>
          <Link to={`/applications/${application.id}`} className="block rounded-xl border border-border bg-card p-4 shadow-card outline-none transition-colors hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring">
            <span className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
              <span className="min-w-0">
                <span className="block font-mono text-xs font-semibold tabular-nums text-primary dark:text-indigo-300">{application.referenceNo}</span>
                <span className="block break-words text-sm font-medium">{application.university?.name || 'University not chosen yet'}</span>
                <span className="block break-words text-xs text-muted-foreground">{application.program || 'No programme'} · {[application.intake, application.intakeYear].filter(Boolean).join(' ') || 'No intake'}</span>
              </span>
              <span className="flex items-center gap-3"><StatusBadge status={application.status} /><span className="text-xs tabular-nums text-muted-foreground">{formatDate(application.createdAt)}</span></span>
            </span>
          </Link>
        </li>)}</ul>}
    </div>}

    {tab === 'payment' && (applications.length === 0
      ? <Card><CardContent className="py-12 text-center text-sm text-muted-foreground">No applications yet, so there are no payments to show.</CardContent></Card>
      : <div className="space-y-4">
        <Card><CardContent className="flex flex-wrap items-end justify-between gap-4 p-4">
          <div className="min-w-0 flex-1">
            <label htmlFor="payment-application" className="text-xs font-medium text-muted-foreground">Application</label>
            <select id="payment-application" className="mt-1 h-10 w-full max-w-xl rounded-lg border border-input bg-background px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={paymentApplication.id} onChange={(event) => update({ tuitionApp: event.target.value })}>
              {applications.map((row) => <option key={row.id} value={row.id}>{row.university?.name || 'University'} · {row.referenceNo} · {row.program || 'Programme'} · {row.intake || 'Intake'}</option>)}
            </select>
            <p className="mt-2 text-sm font-semibold" data-testid="payment-scope">Payments for {paymentApplication.referenceNo} · {paymentApplication.university?.name || 'University not chosen'} · {paymentApplication.program || 'No programme'}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{paymentApplication.campus || 'Campus not specified'} · {paymentApplication.status} · Offer letter {paymentApplication.offerLetterUrl ? 'issued' : 'pending'}. Other applications for this student have their own payments.</p>
          </div>
          <div className="flex gap-2">
            <Button asChild size="sm" variant="outline"><Link to={`/applications/${paymentApplication.id}`}>View application</Link></Button>
            {canVerifyPayment && <Button asChild size="sm" variant="outline"><Link to="/settings?section=payment-accounts">Payment settings</Link></Button>}
          </div>
        </CardContent></Card>
        <EmgsPaymentCard key={paymentApplication.id} application={paymentApplication} canVerify={canVerifyPayment} onChanged={load} />
        <ApplicationPaymentSections key={`sections-${paymentApplication.id}`} application={paymentApplication} canManage={canVerifyPayment} />
      </div>)}
  </div>;
}
