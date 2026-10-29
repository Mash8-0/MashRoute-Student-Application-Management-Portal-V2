import StudentProfilePanel from '../../components/students/StudentProfilePanel';
import StudentCommunication from '../../components/workspace/StudentCommunication';
import WorkspaceOverview from '../../components/workspace/WorkspaceOverview';
import EducationEditor from '../../components/workspace/EducationEditor';
import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Edit, Plus, FileText, Loader2, Trash2, Receipt, CheckCircle2, CreditCard, Upload, Eye, ShieldCheck } from 'lucide-react';
import DocumentUploadSection from '../../components/documents/DocumentUploadSection';
import DocumentTimeline from '../../components/documents/DocumentTimeline';
import EmgsPaymentCard from '../../components/payments/EmgsPaymentCard';
import ApplicationPaymentSections from '../../components/payments/ApplicationPaymentSections';
import StudentAvatar from '../../components/common/StudentAvatar';
import { studentAPI, applicationAPI, documentAPI, userAPI } from '../../api/endpoints';
import { useAuthStore } from '../../store/authStore';
import { toast } from '../../components/ui/toast';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import StatusBadge from '../../components/common/StatusBadge';
import { formatDate, getStatusColor, DOCUMENT_TYPES, studentUniqueId } from '../../lib/utils';

const docLabel = (type) => DOCUMENT_TYPES.find((d) => d.value === type)?.label || type;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function AcademicRow({ label, institution, grade, year }) {
  if (!institution && !grade && !year) return null;
  return (
    <div className="rounded-lg border border-border bg-muted/20 p-3">
      <p className="text-xs font-semibold text-primary mb-1">{label}</p>
      <div className="grid grid-cols-3 gap-2 text-sm">
        <div>
          <p className="text-[10px] text-muted-foreground">Institution</p>
          <p className="font-medium text-xs">{institution || '—'}</p>
        </div>
        <div>
          <p className="text-[10px] text-muted-foreground">Grade / GPA</p>
          <p className="font-medium text-xs">{grade || '—'}</p>
        </div>
        <div>
          <p className="text-[10px] text-muted-foreground">Year</p>
          <p className="font-medium text-xs">{year || '—'}</p>
        </div>
      </div>
    </div>
  );
}

export default function StudentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams,setSearchParams] = useSearchParams();
  const { user } = useAuthStore();
  const [student, setStudent] = useState(null);
  const [applications, setApplications] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'overview');
  const [selectedPaymentApplicationId, setSelectedPaymentApplicationId] = useState(searchParams.get('tuitionApp') || '');
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [deletingDoc, setDeletingDoc] = useState(null);
  const [deletingStudent, setDeletingStudent] = useState(false);
  const [staff, setStaff] = useState([]);
  const [transferTo, setTransferTo] = useState('');
  const [transferring, setTransferring] = useState(false);

  const canEdit = ['TENANT_ADMIN', 'STAFF', 'SUPER_ADMIN', 'REGISTERED_AGENT'].includes(user?.role);
  const canDelete = ['TENANT_ADMIN', 'SUPER_ADMIN'].includes(user?.role);
  const canTransfer = ['TENANT_ADMIN', 'SUPER_ADMIN'].includes(user?.role);
  const canVerifyPayment = ['TENANT_ADMIN', 'SUPER_ADMIN'].includes(user?.role);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const sRes = await studentAPI.get(id);
      setStudent(sRes.data.data);

      const [aRes, dRes] = await Promise.allSettled([
        applicationAPI.list({ studentId: id, limit: 50 }),
        documentAPI.list(id),
      ]);

      if (aRes.status === 'fulfilled') {
        setApplications(aRes.value.data.data || []);
      } else {
        setApplications([]);
        toast.error('Failed to load student applications');
      }

      if (dRes.status === 'fulfilled') {
        setDocuments(dRes.value.data.data || []);
      } else {
        setDocuments([]);
        toast.error('Failed to load student documents');
      }
    } catch (err) {
      const status = err.response?.status;
      toast.error(status === 401 ? 'Session expired. Please log in again.' : 'Failed to load student data');
      navigate(-1);
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => { fetchAll(); }, [fetchAll]);
  useEffect(() => {
    if (!applications.length) return;
    if (!applications.some((row) => row.id === selectedPaymentApplicationId)) setSelectedPaymentApplicationId(applications[0].id);
  }, [applications, selectedPaymentApplicationId]);

  useEffect(() => {
    if (!canTransfer) return;
    userAPI.list({ role: 'STAFF', limit: 200 })
      .then((res) => setStaff(res.data.data || []))
      .catch(() => setStaff([]));
  }, [canTransfer]);

  const handleTransfer = async () => {
    if (!transferTo) return;
    setTransferring(true);
    try {
      await studentAPI.transfer(id, transferTo);
      toast.success('Student ownership transferred');
      setTransferTo('');
      await fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Transfer failed');
    } finally {
      setTransferring(false);
    }
  };

  const handleDocumentUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const docType = prompt(
      'Select document type:\nPASSPORT, SSC_CERTIFICATE, HSC_CERTIFICATE, DIPLOMA, BACHELOR_DEGREE,\nMASTERS_DEGREE, TRANSCRIPT, BANK_STATEMENT, IELTS_CERTIFICATE,\nPTE_CERTIFICATE, MOI_CERTIFICATE, PHOTO, OFFER_LETTER, ADDITIONAL',
      'ADDITIONAL'
    );
    if (!docType) return;
    setUploadingDoc(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('studentId', id);
      form.append('type', docType.toUpperCase().trim()); // backend expects `type` not `documentType`
      await documentAPI.upload(form);
      toast.success('Document uploaded');
      const dRes = await documentAPI.list(id);
      setDocuments(dRes.data.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Upload failed');
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
    }
  };

  const handleDeleteDoc = async (docId) => {
    if (!confirm('Delete this document?')) return;
    setDeletingDoc(docId);
    try {
      await documentAPI.delete(docId);
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      toast.success('Document deleted');
    } catch {
      toast.error('Failed to delete document');
    } finally {
      setDeletingDoc(null);
    }
  };

  const handleDeleteStudent = async () => {
    if (!confirm(`Delete student "${student.fullName}"? This will also remove their applications and documents from active lists. This cannot be undone.`)) return;
    setDeletingStudent(true);
    try {
      await studentAPI.delete(id);
      toast.success('Student deleted');
      navigate('/students');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete student');
      setDeletingStudent(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!student) return null;

  const tabs = ['overview', 'profile', 'education and english', 'applications', 'documents', 'payment', 'communication', 'activity'];

  // Workflow documents uploaded against this student's applications (offer letter,
  // payment, EMGS/eVAL approvals, eVisa, flight ticket, tuition proof).
  const WF_DOC_DEFS = [
    ['offerLetterUrl', 'Offer Letter', 'offer-letter'],
    ['paymentProofUrl', 'EMGS Payment Proof', 'payment-proof'],
    ['emgsApprovalUrl', 'EMGS Approval Letter', 'emgs-approval'],
    ['evalApprovalUrl', 'eVAL Approval Letter', 'eval-approval'],
    ['evisaUrl', 'eVisa', 'evisa'],
    ['flightTicketUrl', 'Flight Ticket'],
    ['tuitionProofUrl', 'Tuition Payment Proof'],
  ];
  const appDocs = applications.flatMap((a) =>
    WF_DOC_DEFS.filter(([field]) => a[field]).map(([field, label, deleteKind]) => ({
      key: `${a.id}-${field}`, label, url: a[field], subtitle: a.referenceNo, appId: a.id, deleteKind,
    }))
  );
  const totalDocCount = documents.length + appDocs.length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate(-1)} className="h-9 w-9 flex-shrink-0">
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <StudentAvatar student={student} documents={documents} size="lg" />
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-bold truncate">{student.fullName}</h1>
          <p className="text-sm text-muted-foreground">
            {student.passportNumber || 'No passport'} · {student.nationality || 'Unknown nationality'}
          </p>
          <p className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
            {studentUniqueId(student)}
          </p><p className="mt-1 text-xs text-muted-foreground">Source: {student.sourceAgent?.displayName||student.sourceType?.replaceAll('_',' ')||'Needs review'} · Counsellor: {student.assignedStaff?`${student.assignedStaff.firstName} ${student.assignedStaff.lastName}`:'Unassigned'} · {applications.filter(a=>!['WITHDRAWN','REJECTED','OFFER_DECLINED'].includes(a.admissionStage)).length} active applications</p>
        </div>
        {canEdit && (
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => navigate(`/students/${id}/edit`)}>
              <Edit className="h-4 w-4" /> Edit
            </Button>
            <Button size="sm" onClick={() => navigate(`/applications/new?studentId=${id}`)}>
              <Plus className="h-4 w-4" /> New Application
            </Button>
            {canDelete && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleDeleteStudent}
                disabled={deletingStudent}
                className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                {deletingStudent ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                Delete
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-border">
        {tabs.map((tab) => (
          <button
            key={tab}
            onClick={() => {setActiveTab(tab);setSearchParams(p=>{p.set('tab',tab);return p;});}}
            className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium capitalize transition-colors border-b-2 -mb-px ${
              activeTab === tab ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            {tab}
            {tab === 'applications' && applications.length > 0 && (
              <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">{applications.length}</span>
            )}
            {tab === 'documents' && totalDocCount > 0 && (
              <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">{totalDocCount}</span>
            )}
          </button>
        ))}
      </div>

      {/* ── Overview Tab ── */}
      {activeTab === 'overview' && <WorkspaceOverview studentId={id}/>}
      {activeTab === 'activity' && <WorkspaceOverview studentId={id} section="activity"/>}
      {activeTab === 'education and english' && <div className="space-y-8"><EducationEditor studentId={id}/><EducationEditor studentId={id} kind="english"/></div>}
      {activeTab === 'communication' && <StudentCommunication studentId={id}/>}
      {activeTab === 'profile' && <StudentProfilePanel student={student} canEdit={canEdit}/>}

      {/* ── Applications Tab ── */}
      {activeTab === 'applications' && (
        <div className="space-y-3">
          {canEdit && (
            <div className="flex justify-end">
              <Button size="sm" onClick={() => navigate(`/applications/new?studentId=${id}`)}>
                <Plus className="h-4 w-4" /> New Application
              </Button>
            </div>
          )}
          {applications.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-sm text-muted-foreground">No applications yet.</CardContent>
            </Card>
          ) : (
            applications.map((app) => (
              <Card
                key={app.id}
                className="hover:shadow-md transition-shadow cursor-pointer"
                onClick={() => navigate(`/applications/${app.id}`)}
              >
                <CardContent className="flex items-center justify-between p-4">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold text-primary">{app.referenceNo}</p>
                    <p className="text-sm font-medium truncate">{app.university?.name || '—'}</p>
                    <p className="text-xs text-muted-foreground">{app.program || 'No program'} · {app.intake} {app.intakeYear}</p>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    <StatusBadge status={app.status} />
                    <span className="text-xs text-muted-foreground">{formatDate(app.createdAt)}</span>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {/* ── Payment Tab ── */}
      {activeTab === 'payment' && (
        <div className="space-y-3">
          {applications.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-sm text-muted-foreground">No applications yet.</CardContent>
            </Card>
          ) : (() => {
            const app = applications.find((row) => row.id === selectedPaymentApplicationId) || applications[0];
            return <div className="space-y-4">
              <Card><CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="min-w-0 flex-1"><p className="text-xs font-medium text-muted-foreground">Application payment ledger</p><select className="mt-1 h-10 w-full max-w-xl rounded-lg border border-input bg-background px-3 text-sm font-semibold" value={app.id} onChange={(event) => setSelectedPaymentApplicationId(event.target.value)}>{applications.map((row) => <option key={row.id} value={row.id}>{row.university?.name || 'University'} · {row.referenceNo} · {row.program || 'Programme'} · {row.intake || 'Intake'}</option>)}</select><p className="mt-2 text-xs text-muted-foreground">{app.campus || 'Campus not specified'} · {app.status} · Offer Letter {app.offerLetterUrl ? 'Issued' : 'Pending'}</p></div><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => navigate(`/applications/${app.id}`)}>View Application</Button>{canVerifyPayment && <Button size="sm" variant="outline" onClick={() => navigate('/settings?section=payment-accounts')}>Payment Settings</Button>}</div>
              </CardContent></Card>
              <EmgsPaymentCard application={app} canVerify={canVerifyPayment} onChanged={fetchAll} />
              <ApplicationPaymentSections application={app} canManage={canVerifyPayment} />
            </div>;
          })()}
            {/* Legacy payment card retained below only for source history.
            applications.map((app) => {
              const paymentDone = !!app.paymentProofUrl;
              const verified = !!app.paymentVerifiedAt;
              const invoiced = !!app.invoiceIssuedAt;
              const chip = (ok, label) => (
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  ok ? 'bg-emerald-100 text-emerald-700' : 'bg-muted text-muted-foreground'
                }`}>
                  {ok && <CheckCircle2 className="h-3 w-3" />} {label}
                </span>
              );
              return (
                <Card key={app.id}>
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-primary/10">
                          <CreditCard className="h-4 w-4 text-primary" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">
                            {app.university?.name || app.program || 'Application'}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">{app.referenceNo}</p>
                        </div>
                      </div>
                      <Button variant="ghost" size="sm" className="h-8 text-xs flex-shrink-0" onClick={() => navigate(`/applications/${app.id}`)}>
                        Open
                      </Button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {chip(paymentDone, paymentDone ? 'Payment proof uploaded' : 'No payment proof')}
                      {chip(verified, verified ? 'Payment verified' : 'Not verified')}
                      {chip(invoiced, invoiced ? 'Invoice issued' : 'No invoice')}
                    </div>
                    <div className="border-t border-border pt-3">
                      {!app.offerLetterUrl ? (
                        <div className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-border bg-muted/20 px-3 py-2.5">
                          <div>
                            <p className="text-xs font-medium text-foreground">Payment upload locked</p>
                            <p className="text-[11px] text-muted-foreground">Upload the Offer Letter first to enable payment proof.</p>
                          </div>
                          <Button size="sm" variant="outline" disabled className="gap-1.5 flex-shrink-0">
                            <Upload className="h-3.5 w-3.5" /> Upload Proof
                          </Button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/20 bg-primary/[0.04] px-3 py-2.5">
                          <div>
                            <p className="text-xs font-semibold text-foreground">
                              {paymentDone ? 'Payment proof received' : 'Offer letter ready — payment action available'}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {paymentDone ? 'Review the uploaded proof and verify when confirmed.' : 'Upload the student’s payment proof directly from this tab.'}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {paymentDone ? (
                              <>
                                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => window.open(app.paymentProofUrl, '_blank', 'noopener,noreferrer')}>
                                  <Eye className="h-3.5 w-3.5" /> View Proof
                                </Button>
                                {canVerifyPayment && !verified && (
                                  <Button size="sm" className="gap-1.5" disabled={paymentAction === `verify-${app.id}`} onClick={() => handlePaymentVerification(app.id)}>
                                    {paymentAction === `verify-${app.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                                    Verify Payment
                                  </Button>
                                )}
                              </>
                            ) : (
                              <>
                                <input
                                  id={`payment-proof-${app.id}`}
                                  type="file"
                                  accept="image/*,.pdf"
                                  className="hidden"
                                  onChange={(e) => {
                                    handlePaymentProofUpload(app.id, e.target.files?.[0]);
                                    e.target.value = '';
                                  }}
                                />
                                <Button
                                  size="sm"
                                  className="gap-1.5"
                                  disabled={paymentAction === `upload-${app.id}`}
                                  onClick={() => document.getElementById(`payment-proof-${app.id}`)?.click()}
                                >
                                  {paymentAction === `upload-${app.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                                  Upload Payment Proof
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                      <div className="mt-3 flex items-center gap-2">
                        <Button size="sm" variant="outline" disabled className="gap-1.5">
                          <Receipt className="h-3.5 w-3.5" /> Generate Invoice
                        </Button>
                        <span className="text-[11px] text-muted-foreground">Invoice generation coming soon.</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            }) */}
        </div>
      )}

      {/* ── Documents Tab ── */}
      {activeTab === 'documents' && (
        <div className="space-y-4">

          <StudentProfilePanel student={student} mode="documents" canEdit={canEdit} onRefresh={fetchAll}/>
        </div>
      )}
    </div>
  );
}
