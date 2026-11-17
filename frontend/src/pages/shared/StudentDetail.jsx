import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { applicationAPI, documentAPI, studentAPI } from '../../api/endpoints';
import { useAuthStore } from '../../store/authStore';
import { useQueryParams } from '../../hooks/useQueryParams';
import { useStaticMotion } from '../../hooks/useStaticMotion';
import { toast } from '../../components/ui/toast';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '../../components/ui/dialog';
import StatusBadge from '../../components/common/StatusBadge';
import ErrorState from '../../components/common/ErrorState';
import SectionTabs from '../../components/common/SectionTabs';
import StudentHeader from '../../components/students/StudentHeader';
import StudentProfilePanel from '../../components/students/StudentProfilePanel';
import StudentFinanceCard from '../../components/students/StudentFinanceCard';
import StudentCommunication from '../../components/workspace/StudentCommunication';
import WorkspaceOverview from '../../components/workspace/WorkspaceOverview';
import EducationEditor from '../../components/workspace/EducationEditor';
import EmgsPaymentCard from '../../components/payments/EmgsPaymentCard';
import ApplicationPaymentSections from '../../components/payments/ApplicationPaymentSections';
import { formatDate } from '../../lib/utils';

// A person's record. The sections are addresses (?tab=), so Back and links land on the right one; the header holds identity and the
// few things you can do with the student; everything else lives in its section.
const SECTIONS = [
  ['overview', 'Overview'],
  ['profile', 'Profile'],
  ['education and english', 'Education and English'],
  ['applications', 'Applications'],
  ['documents', 'Documents'],
  ['payment', 'Payment'],
  ['communication', 'Communication'],
  ['activity', 'Activity'],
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
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!busy) { setOpen(next); setError(''); } }}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive">
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          Delete
        </Button>
      </DialogTrigger>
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
    </Dialog>
  );
}

function StudentDetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading student profile">
      <div className="skeleton-line h-4 w-24" />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <div className="h-16 w-16 rounded-full bg-muted animate-pulse shrink-0" />
          <div className="space-y-2">
            <div className="skeleton-heading h-7 w-64 max-w-full" />
            <div className="skeleton-line h-4 w-36" />
            <div className="flex flex-wrap gap-4 pt-1">
              <div className="skeleton-line h-4 w-28" />
              <div className="skeleton-line h-4 w-24" />
              <div className="skeleton-line h-4 w-32" />
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-28 rounded-md bg-muted animate-pulse" />
          <div className="h-9 w-24 rounded-md bg-muted animate-pulse" />
        </div>
      </div>
      <div className="flex gap-4 border-b border-border pb-3 pt-2">
        <div className="skeleton-line h-5 w-20" />
        <div className="skeleton-line h-5 w-16" />
        <div className="skeleton-line h-5 w-36" />
        <div className="skeleton-line h-5 w-24" />
        <div className="skeleton-line h-5 w-20" />
        <div className="skeleton-line h-5 w-20" />
      </div>
      <div className="rounded-xl border border-border bg-card p-5 shadow-card space-y-4">
        <div className="skeleton-heading h-5 w-48" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-lg border border-border p-4 space-y-2">
            <div className="skeleton-line h-3 w-16" />
            <div className="skeleton-line h-6 w-24" />
          </div>
          <div className="rounded-lg border border-border p-4 space-y-2">
            <div className="skeleton-line h-3 w-16" />
            <div className="skeleton-line h-6 w-24" />
          </div>
          <div className="rounded-lg border border-border p-4 space-y-2">
            <div className="skeleton-line h-3 w-20" />
            <div className="skeleton-line h-6 w-24" />
          </div>
          <div className="rounded-lg border border-border p-4 space-y-2">
            <div className="skeleton-line h-3 w-20" />
            <div className="skeleton-line h-6 w-24" />
          </div>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 shadow-card space-y-3">
          <div className="skeleton-line h-4 w-32" />
          <div className="skeleton-heading h-8 w-16" />
          <div className="skeleton-line h-2 w-full rounded-full" />
        </div>
        <div className="rounded-xl border border-border bg-card p-5 shadow-card space-y-3">
          <div className="skeleton-line h-4 w-32" />
          <div className="skeleton-heading h-8 w-12" />
          <div className="skeleton-line h-4 w-24" />
        </div>
        <div className="rounded-xl border border-border bg-card p-5 shadow-card space-y-3">
          <div className="skeleton-line h-4 w-28" />
          <div className="skeleton-heading h-6 w-40" />
          <div className="skeleton-line h-4 w-20" />
        </div>
      </div>
    </div>
  );
}

export default function StudentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, update] = useQueryParams();
  const user = useAuthStore((state) => state.user);
  const still = useStaticMotion();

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

  // Scroll section highlight state and refs
  const [activeSection, setActiveSection] = useState(tab);
  const sectionRefs = useRef({});
  const isUserScrolling = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailure(null);
    try {
      setStudent((await studentAPI.get(id)).data.data);
      const [applicationResult, documentResult] = await Promise.allSettled([
        applicationAPI.list({ studentId: id, limit: 50 }),
        documentAPI.list(id),
      ]);
      if (applicationResult.status === 'fulfilled') {
        setApplications(applicationResult.value.data.data || []);
      } else {
        setApplications([]);
        toast.error('Failed to load student applications');
      }
      if (documentResult.status === 'fulfilled') {
        setDocuments(documentResult.value.data.data || []);
      } else {
        setDocuments([]);
        toast.error('Failed to load student documents');
      }
    } catch (error) {
      setStudent(null);
      setFailure(error);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Sync activeSection with tab when tab parameter changes
  useEffect(() => {
    setActiveSection(tab);
    if (tab && sectionRefs.current[tab] && !isUserScrolling.current) {
      sectionRefs.current[tab]?.scrollIntoView({
        behavior: still ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  }, [tab, still]);

  // IntersectionObserver to highlight active section in sidebar/tab navigation while scrolling
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        // Find visible sections
        const visibleEntries = entries.filter((e) => e.isIntersecting);
        if (visibleEntries.length > 0) {
          // Sort by intersection ratio or proximity to top
          const topEntry = visibleEntries.reduce((prev, curr) =>
            curr.intersectionRatio > prev.intersectionRatio ? curr : prev
          );
          const sectionId = topEntry.target.dataset.section;
          if (sectionId) {
            isUserScrolling.current = true;
            setActiveSection(sectionId);
            // Allow URL sync after user scroll settles
            const timer = setTimeout(() => {
              isUserScrolling.current = false;
            }, 600);
            return () => clearTimeout(timer);
          }
        }
      },
      { rootMargin: '-20% 0px -60% 0px', threshold: [0, 0.2, 0.5, 0.8] }
    );

    const elements = Object.values(sectionRefs.current).filter(Boolean);
    elements.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, [student, loading]);

  const sections = useMemo(
    () =>
      SECTIONS.map(([key, label]) => ({
        key,
        label,
        count:
          key === 'applications'
            ? applications.length
            : key === 'documents'
              ? documents.length +
                applications.reduce(
                  (sum, row) =>
                    sum + WORKFLOW_FILES.filter((field) => row[field]).length,
                  0
                )
              : 0,
      })),
    [applications, documents]
  );

  if (loading && !student) {
    return <StudentDetailSkeleton />;
  }

  if (failure || !student) {
    const status = failure?.response?.status;
    return (
      <div className="mx-auto max-w-lg py-10">
        <ErrorState
          title={
            status === 404
              ? 'This student could not be found'
              : status === 403
                ? 'You do not have access to this student'
                : 'This student could not be loaded'
          }
          message={failure?.response?.data?.message || 'Check your connection and try again.'}
          onRetry={status === 404 || status === 403 ? undefined : load}
          retrying={loading}
        />
        <p className="mt-4 text-center text-sm">
          <Link to="/students" className="font-medium text-primary hover:underline dark:text-indigo-300">
            Back to all students
          </Link>
        </p>
      </div>
    );
  }

  const activeApplications = applications.filter((row) => !NOT_ACTIVE.includes(row.admissionStage)).length;
  const paymentApplication = applications.find((row) => row.id === selectedApplicationId) || applications[0];

  return (
    <div className="space-y-6">
      <StudentHeader
        student={student}
        documents={documents}
        activeApplications={activeApplications}
        canEdit={canEdit}
        deleteControl={canDelete && <DeleteStudent student={student} onDeleted={() => navigate('/students')} />}
      />

      {/* Sticky section navigation */}
      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur border-b border-border py-1">
        <SectionTabs
          label="Student sections"
          scope="student"
          tabs={sections}
          active={activeSection}
          to={(key) => `?${new URLSearchParams({ tab: key })}`}
        />
      </div>

      {/* Overview Section */}
      <div
        ref={(el) => (sectionRefs.current['overview'] = el)}
        data-section="overview"
        id="section-overview"
        className="scroll-mt-24 space-y-6"
      >
        <StudentFinanceCard student={student} applications={applications} />
        <WorkspaceOverview studentId={id} />
      </div>

      {/* Profile Section */}
      <div
        ref={(el) => (sectionRefs.current['profile'] = el)}
        data-section="profile"
        id="section-profile"
        className="scroll-mt-24 space-y-4 pt-8 border-t border-border"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">Profile Details</h2>
          {canEdit && (
            <Button asChild size="sm" variant="outline">
              <Link to={`/students/${id}/edit`}>Edit details</Link>
            </Button>
          )}
        </div>
        <StudentProfilePanel student={student} canEdit={canEdit} />
      </div>

      {/* Education & English Section */}
      <div
        ref={(el) => (sectionRefs.current['education and english'] = el)}
        data-section="education and english"
        id="section-education-and-english"
        className="scroll-mt-24 space-y-6 pt-8 border-t border-border"
      >
        <h2 className="text-lg font-semibold tracking-tight text-foreground">Education & English Proficiency</h2>
        <div className="space-y-8">
          <EducationEditor studentId={id} />
          <EducationEditor studentId={id} kind="english" />
        </div>
      </div>

      {/* Applications Section */}
      <div
        ref={(el) => (sectionRefs.current['applications'] = el)}
        data-section="applications"
        id="section-applications"
        className="scroll-mt-24 space-y-4 pt-8 border-t border-border"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Applications ({applications.length})
          </h2>
          {canEdit && (
            <Button asChild size="sm">
              <Link to={`/applications/new?studentId=${id}`}>Add application</Link>
            </Button>
          )}
        </div>
        {applications.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              No applications yet.
            </CardContent>
          </Card>
        ) : (
          <ul className="space-y-3">
            {applications.map((application) => (
              <li key={application.id}>
                <Link
                  to={`/applications/${application.id}`}
                  className="block rounded-xl border border-border bg-card p-4 shadow-card outline-none transition-colors hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                    <span className="min-w-0">
                      <span className="block font-mono text-xs font-semibold tabular-nums text-primary dark:text-indigo-300">
                        {application.referenceNo}
                      </span>
                      <span className="block break-words text-sm font-medium text-foreground">
                        {application.university?.name || 'University not chosen yet'}
                      </span>
                      <span className="block break-words text-xs text-muted-foreground">
                        {application.program || 'No programme'} · {[application.intake, application.intakeYear].filter(Boolean).join(' ') || 'No intake'}
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      <StatusBadge status={application.status} />
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {formatDate(application.createdAt)}
                      </span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Documents Section */}
      <div
        ref={(el) => (sectionRefs.current['documents'] = el)}
        data-section="documents"
        id="section-documents"
        className="scroll-mt-24 space-y-4 pt-8 border-t border-border"
      >
        <h2 className="text-lg font-semibold tracking-tight text-foreground">Documents</h2>
        <StudentProfilePanel student={student} mode="documents" canEdit={canEdit} onRefresh={load} />
      </div>

      {/* Payment Section */}
      <div
        ref={(el) => (sectionRefs.current['payment'] = el)}
        data-section="payment"
        id="section-payment"
        className="scroll-mt-24 space-y-4 pt-8 border-t border-border"
      >
        <h2 className="text-lg font-semibold tracking-tight text-foreground">Payments</h2>
        {applications.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              No applications yet, so there are no payments to show.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            <Card>
              <CardContent className="flex flex-wrap items-end justify-between gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <label htmlFor="payment-application" className="text-xs font-medium text-muted-foreground">
                    Application
                  </label>
                  <select
                    id="payment-application"
                    className="mt-1 h-10 w-full max-w-xl rounded-lg border border-input bg-background px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    value={paymentApplication.id}
                    onChange={(event) => update({ tuitionApp: event.target.value })}
                  >
                    {applications.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.university?.name || 'University'} · {row.referenceNo} · {row.program || 'Programme'} · {row.intake || 'Intake'}
                      </option>
                    ))}
                  </select>
                  <p className="mt-2 text-sm font-semibold" data-testid="payment-scope">
                    Payments for {paymentApplication.referenceNo} · {paymentApplication.university?.name || 'University not chosen'} · {paymentApplication.program || 'No programme'}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {paymentApplication.campus || 'Campus not specified'} · {paymentApplication.status} · Offer letter {paymentApplication.offerLetterUrl ? 'issued' : 'pending'}. Other applications for this student have their own payments.
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button asChild size="sm" variant="outline">
                    <Link to={`/applications/${paymentApplication.id}`}>View application</Link>
                  </Button>
                  {canVerifyPayment && (
                    <Button asChild size="sm" variant="outline">
                      <Link to="/settings?section=payment-accounts">Payment settings</Link>
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
            <EmgsPaymentCard
              key={paymentApplication.id}
              application={paymentApplication}
              canVerify={canVerifyPayment}
              onChanged={load}
            />
            <ApplicationPaymentSections
              key={`sections-${paymentApplication.id}`}
              application={paymentApplication}
              canManage={canVerifyPayment}
            />
          </div>
        )}
      </div>

      {/* Communication Section */}
      <div
        ref={(el) => (sectionRefs.current['communication'] = el)}
        data-section="communication"
        id="section-communication"
        className="scroll-mt-24 space-y-4 pt-8 border-t border-border"
      >
        <h2 className="text-lg font-semibold tracking-tight text-foreground">Communication</h2>
        <StudentCommunication studentId={id} />
      </div>

      {/* Activity History Section */}
      <div
        ref={(el) => (sectionRefs.current['activity'] = el)}
        data-section="activity"
        id="section-activity"
        className="scroll-mt-24 space-y-4 pt-8 border-t border-border"
      >
        <h2 className="text-lg font-semibold tracking-tight text-foreground">Activity History</h2>
        <WorkspaceOverview studentId={id} section="activity" />
      </div>
    </div>
  );
}
