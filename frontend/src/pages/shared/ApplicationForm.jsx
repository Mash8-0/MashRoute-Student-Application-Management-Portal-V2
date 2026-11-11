import { WorkspaceHeader } from '../../components/workspace/ApplicationWorkspace';
import { ShieldCheck, UserRound, GraduationCap, Files } from 'lucide-react';
import { LoadingState } from "../../components/ui/loading";
import { Children, cloneElement, isValidElement, useId, useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { Save } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { applicationAPI, studentAPI, universityAPI, userAPI, documentAPI, intakeAPI } from '../../api/endpoints';
import { toast } from '../../components/ui/toast';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { COURSE_LEVELS, LEVEL_LABELS } from '../../lib/universityData';
import { CITY_CAMPUSES } from '../../lib/cityUniversity';
import { useAuthStore } from '../../store/authStore';
import DocumentUploadSection from '../../components/documents/DocumentUploadSection';
import CommissionCard from '../../components/commission/CommissionCard';

const REQUIRED_DOC_TYPES = ['PHOTO', 'PASSPORT', 'PASSPORT_FULL_SCAN', 'ACADEMIC_DOCUMENTS'];
const ENGLISH_PROFICIENCY_OPTIONS = [
  { value: 'NONE', label: 'None / Not Available' },
  { value: 'IELTS', label: 'IELTS' },
  { value: 'PTE', label: 'PTE' },
  { value: 'MOI', label: 'MOI' },
];

const schema = z.object({
  studentId: z.string().min(1, 'Student is required'),
  universityId: z.string().optional(),
  campusId: z.string().optional(),
  programmeId: z.string().optional(),
  intakeId: z.string().optional(),
  program: z.string().optional(),
  intake: z.string().optional(),
  intakeYear: z.string().optional(),
  country: z.string().optional(),
  agentId: z.string().optional(),
  englishProficiency: z.enum(['IELTS', 'PTE', 'MOI', 'NONE']).optional(),
  status: z.string().optional(),
  notes: z.string().optional(),
});

function Field({ label, error, children, required }) {
  const id = useId();
  const items = Children.toArray(children);
  const control = items.find(child => isValidElement(child) && child.type === 'select') || items.find(child => isValidElement(child) && child.props.type !== 'hidden');
  return <div className="min-w-0">
    <label htmlFor={id} className="mb-2 block text-xs font-semibold">{label}{required && <span aria-hidden="true" className="ml-1 text-destructive">*</span>}</label>
    {items.map(child => child === control ? cloneElement(child, { id, 'aria-required': required || undefined, 'aria-invalid': !!error, 'aria-describedby': error ? `${id}-error` : undefined }) : child)}
    {error && <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-destructive">{error}</p>}
  </div>;
}

export default function ApplicationForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuthStore();
  const isEdit = Boolean(id);

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [admissionVersion,setAdmissionVersion]=useState(1);
  const [students, setStudents] = useState([]);
  const [universities, setUniversities] = useState([]);
  const [agents, setAgents] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [universitySearch,setUniversitySearch]=useState('');
  const [programmeSearch,setProgrammeSearch]=useState('');
  const [studentDocs, setStudentDocs] = useState([]);
  const [commissions, setCommissions] = useState([]);
  const [policy, setPolicy] = useState(null);
  const [configuredIntakes, setConfiguredIntakes] = useState([]);

  const canUpdateStatus = ['TENANT_ADMIN', 'SUPER_ADMIN'].includes(user?.role);

  const [level, setLevel] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      status: 'DRAFT',
      englishProficiency: 'NONE',
      studentId: searchParams.get('studentId') || '',
    },
  });

  const selectedUnivId = watch('universityId');
  const selectedCampusId = watch('campusId');
  const selectedProgrammeId = watch('programmeId');
  const selectedIntakeId = watch('intakeId');
  const selectedStudentId = watch('studentId');
  const selectedAgentId = watch('agentId');
  const selectedProgram = watch('program');
  const selectedEnglishProficiency = watch('englishProficiency') || 'NONE';
  const selectedStudent = students.find((s) => s.id === selectedStudentId);
  const selectedUniv = universities.find((u) => u.id === selectedUnivId);
  const univCourses = Array.isArray(selectedUniv?.courses) ? selectedUniv.courses : [];
  const hasCourses = univCourses.length > 0;
  const hasIntakes = Array.isArray(selectedUniv?.intakes) && selectedUniv.intakes.length > 0;
  const hasConfiguredIntakes = configuredIntakes.length > 0;

  const configuredLevels = [...new Set(configuredIntakes.map((row) => row.studyLevel).filter(Boolean))];
  const campusOptions = [...new Map(configuredIntakes
    .filter((row) => !level || row.studyLevel === level)
    .map((row) => [row.campusId, {
    id: row.campusId,
    code: row.campusCode,
    name: row.campusName || row.campusCode || row.campusId,
  }])).values()];
  const selectedConfiguredCampus = campusOptions.find((campus) => campus.id === selectedCampusId);
  const selectedConfiguredCampusCode = String(selectedConfiguredCampus?.code || '').trim().toUpperCase();
  const campusIntakes = selectedCampusId
    ? configuredIntakes.filter((row) => {
        const rowCode = String(row.campusCode || '').trim().toUpperCase();
        return selectedConfiguredCampusCode && rowCode
          ? rowCode === selectedConfiguredCampusCode
          : row.campusId === selectedCampusId;
      })
    : [];
  const configuredProgrammes = [...new Map(
    campusIntakes
      .filter((row) => !level || row.studyLevel === level)
      .map((row) => [row.programmeName, { id: row.programmeId, name: row.programmeName }])
  ).values()];
  const programmeIntakes = campusIntakes.filter((row) => row.programmeId === selectedProgrammeId);

  // Levels this university actually offers; courses under the chosen level.
  const legacyCampusOptions = [...new Map(univCourses.filter((course) => !level || course.level === level).flatMap((course) => {
    const codes = Array.isArray(course.campusCodes) && course.campusCodes.length
      ? course.campusCodes
      : (Array.isArray(course.campuses) && course.campuses.length ? course.campuses : ['MAIN']);
    return codes.map((code, index) => [code, {
      id: `${selectedUnivId}:${code}`,
      code,
      name: course.campuses?.[index] || CITY_CAMPUSES[code] || (code === 'MAIN' ? selectedUniv?.city || 'Main Campus' : code),
    }]);
  })).values()];
  const courseMatchesLegacyCampus = (course) => {
    const selectedCode = String(selectedCampusId || '').split(':').at(-1).trim().toUpperCase();
    const campuses = Array.isArray(course.campusCodes) && course.campusCodes.length
      ? course.campusCodes
      : (Array.isArray(course.campuses) && course.campuses.length ? course.campuses : ['MAIN']);
    return Boolean(selectedCode) && campuses.some((code) => String(code).trim().toUpperCase() === selectedCode);
  };
  const availableLevels = COURSE_LEVELS.filter((lvl) => univCourses.some((c) => c.level === lvl));
  const levelCourses = level && selectedCampusId
    ? univCourses.filter((c) => c.level === level && courseMatchesLegacyCampus(c))
    : [];

  // Intake options: admin-set list, else a generated "Month Year" list.
  const availableIntakes = hasIntakes
    ? selectedUniv.intakes
    : ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
        .flatMap((m) => [0, 1, 2].map(offset => new Date().getFullYear() + offset).map((y) => `${m} ${y}`))
        .sort((a, b) => a.split(' ')[1] - b.split(' ')[1]);
  const intakeOptions = [...new Set([watch('intake'), ...availableIntakes].filter(Boolean))];

  // On edit, derive the level from the saved program once courses are loaded.
  useEffect(() => {
    if (level || !hasCourses) return;
    const prog = watch('program');
    const found = univCourses.find((c) => c.name === prog);
    if (found) setLevel(found.level);
  }, [hasCourses, selectedUnivId]);

  useEffect(() => {
    if (!selectedUnivId) {
      setConfiguredIntakes([]);
      return;
    }
    let active = true;
    setConfiguredIntakes([]);
    intakeAPI.available({ universityId: selectedUnivId })
      .then((res) => { if (active) setConfiguredIntakes(res.data.data || []); })
      .catch(() => { if (active) setConfiguredIntakes([]); });
    return () => { active = false; };
  }, [selectedUnivId]);

  // Keep the dependent selects in sync when editing an application. Older
  // applications may have stale campus/programme IDs, while intakeId still
  // points at the authoritative configured intake.
  useEffect(() => {
    const selectedIntake = configuredIntakes.find((row) => row.id === selectedIntakeId);
    if (!selectedIntake) return;

    if (level !== selectedIntake.studyLevel) setLevel(selectedIntake.studyLevel || '');
    if (selectedCampusId !== selectedIntake.campusId) setValue('campusId', selectedIntake.campusId);
    if (selectedProgrammeId !== selectedIntake.programmeId) setValue('programmeId', selectedIntake.programmeId);
    if (selectedProgram !== selectedIntake.programmeName) setValue('program', selectedIntake.programmeName);
  }, [configuredIntakes, selectedIntakeId, level, selectedCampusId, selectedProgrammeId, selectedProgram, setValue]);

  // Whose commission applies: the assigned agent's tier, else the current user's (if staff).
  const selectedAgent = agents.find((a) => a.id === selectedAgentId);
  const activeCategory = selectedAgent?.agentCategory || (user?.role === 'STAFF' ? user?.agentCategory : null);

  // Resolve a tier's rate: a program-specific override wins, else the university default.
  const resolveRate = (cat) => {
    if (!cat) return null;
    const prog = (selectedProgram || '').trim();
    const specific = prog && commissions.find((r) => r.course === prog && r.category === cat && Number(r.amount) > 0);
    if (specific) return specific;
    return commissions.find((r) => !r.course && r.category === cat) || null;
  };
  const activeCommission = resolveRate(activeCategory);

  // Fetch the selected student's documents
  const refetchStudentDocs = () => {
    if (!selectedStudentId) return;
    documentAPI.list(selectedStudentId).then((res) => {
      setStudentDocs(res.data.data || []);
    }).catch(() => {});
  };

  useEffect(() => {
    if (!selectedStudentId) {
      setStudentDocs([]);
      return;
    }
    let active = true;
    setStudentDocs([]);
    documentAPI.list(selectedStudentId).then((res) => {
      if (active) setStudentDocs(res.data.data || []);
    }).catch(() => { if (active) setStudentDocs([]); });
    return () => { active = false; };
  }, [selectedStudentId]);

  const uploadedTypes = new Set(studentDocs.map((d) => d.type));
  const uploadedRequiredCount = REQUIRED_DOC_TYPES.filter((t) => uploadedTypes.has(t)).length;
  const requiredDone = REQUIRED_DOC_TYPES.every((t) => uploadedTypes.has(t));
  // Gate submission only for NEW applications with a selected student

  // Load reference data — load each independently so one failing (e.g. STAFF
  // lacks permission to list users) never blocks the universities dropdown.
  useEffect(() => {

    userAPI.list({ role: 'STAFF', limit: 200 })
      .then((res) => setAgents(res.data.data || []))
      .catch(() => {});
  }, []);

  useEffect(()=>{const timer=setTimeout(()=>{universityAPI.list({search:universitySearch,limit:30}).then(r=>setUniversities(old=>[...new Map([...old.filter(v=>v.id===selectedUnivId),...(r.data.data||[])].map(v=>[v.id,v])).values()])).catch(()=>{});},250);return()=>clearTimeout(timer);},[universitySearch,selectedUnivId]);
  useEffect(()=>{if(selectedStudentId&&!students.some(s=>s.id===selectedStudentId))studentAPI.get(selectedStudentId).then(r=>setStudents(old=>[...old.filter(s=>s.id!==selectedStudentId),r.data.data])).catch(()=>{});},[selectedStudentId,students]);
  useEffect(()=>{if(selectedUnivId&&!universities.some(u=>u.id===selectedUnivId))universityAPI.get(selectedUnivId).then(r=>setUniversities(old=>[...old.filter(u=>u.id!==selectedUnivId),r.data.data])).catch(()=>{});},[selectedUnivId,universities]);

  // Search students
  useEffect(() => {
    const t = setTimeout(() => {
      if (studentSearch.length < 2 && !isEdit) return;
      studentAPI.list({ search: studentSearch, limit: 30 }).then((res) => {
        setStudents(old => [...new Map([...old.filter(student => student.id === selectedStudentId), ...(res.data.data || [])].map(student => [student.id, student])).values()]);
      }).catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [studentSearch, isEdit]);

  // Load all students initially for the dropdown
  useEffect(() => {
    studentAPI.list({ limit: 200 }).then((res) => {
      setStudents(res.data.data || []);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (isEdit || !selectedStudent) return;
    const inferred = selectedStudent.hasIELTS
      ? 'IELTS'
      : selectedStudent.hasPTE
        ? 'PTE'
        : selectedStudent.hasMOI
          ? 'MOI'
          : 'NONE';
    setValue('englishProficiency', inferred);
  }, [
    selectedStudent?.id,
    selectedStudent?.hasIELTS,
    selectedStudent?.hasPTE,
    selectedStudent?.hasMOI,
    isEdit,
    setValue,
  ]);

  // Load existing application for edit
  useEffect(() => {
    if (!isEdit) return;
    let active = true;
    applicationAPI.get(id).then((res) => {
      if (!active) return;
      const a = res.data.data; setAdmissionVersion(a.admissionVersion);
      if (a.student && !students.some((s) => s.id === a.student.id)) {
        setStudents((prev) => [a.student, ...prev.filter((s) => s.id !== a.student.id)]);
      }
      const inferredEnglish = a.englishProficiency || (
        a.student?.hasIELTS ? 'IELTS' : a.student?.hasPTE ? 'PTE' : a.student?.hasMOI ? 'MOI' : 'NONE'
      );
      reset({
        studentId: a.studentId || '',
        universityId: a.universityId || '',
        campusId: a.campusId || a.intakeRecord?.campusId || '',
        programmeId: a.programmeId || a.intakeRecord?.programmeId || '',
        intakeId: a.intakeId || '',
        program: a.program || '',
        intake: a.intake || '',
        intakeYear: a.intakeYear?.toString() || '',
        country: a.country || '',
        agentId: a.agentId || '',
        englishProficiency: inferredEnglish,
        status: a.status || 'DRAFT',
        notes: typeof a.notes === 'string' ? a.notes : '',
      });
      if (a.intakeRecord?.studyLevel) setLevel(a.intakeRecord.studyLevel);
      setLoading(false);
    }).catch(() => {
      if (!active) return;
      toast.error('Application not found');
      navigate(-1);
    });
    return () => { active = false; };
  }, [id, isEdit, reset, navigate]);

  // Load this university's commission rates + policy (tenant-scoped)
  useEffect(() => {
    if (!selectedUnivId) { setCommissions([]); setPolicy(null); return; }
    universityAPI.getCommissions(selectedUnivId)
      .then((res) => {
        const data = res.data.data || {};
        setCommissions(data.rows || []);
        setPolicy(data.policy || null);
      })
      .catch(() => { setCommissions([]); setPolicy(null); });
  }, [selectedUnivId]);

  // Auto-fill country when university is selected
  useEffect(() => {
    if (!selectedUnivId) return;
    const univ = universities.find((u) => u.id === selectedUnivId);
    if (univ?.country) {
      setValue('country', univ.country);
    }
  }, [selectedUnivId, universities, setValue]);

  const onSubmit = async (data, event) => {
    const submitForReview = !isEdit && event?.nativeEvent?.submitter?.value !== 'draft';
    if (submitForReview && (!data.universityId || !data.program?.trim())) {
      toast.error('Select a university and course before submitting. You can save a draft to finish later.');
      return;
    }
    setSaving(true);
    // When the intake is an admin-set label like "January 2026", derive the year from it.
    const yearFromIntake = (data.intake || '').match(/\b(20\d{2})\b/);
    const payload = {
      ...data,
      submitForReview,
      intakeYear: data.intakeYear ? parseInt(data.intakeYear) : (yearFromIntake ? parseInt(yearFromIntake[1]) : undefined),
      universityId: data.universityId || undefined,
      agentId: data.agentId || undefined,
      englishProficiency: data.englishProficiency || 'NONE',
    };
    try {
      if (isEdit) {
        await applicationAPI.update(id, {...payload,admissionVersion});
        toast.success('Application updated');
        navigate(`/applications/${id}`);
      } else {
        const res = await applicationAPI.create(payload);
        toast.success(submitForReview ? 'Submitted for tenant admin review' : 'Draft saved');
        navigate(`/applications/${res.data.data.id}`);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save application');
    } finally {
      setSaving(false);
    }
  };

  const sortedUniversities = [...universities].sort((a, b) => {
    if (a.name.includes('IIMAT')) return -1;
    if (b.name.includes('IIMAT')) return 1;
    return a.name.localeCompare(b.name);
  });

  if (loading) {
    return (
      <LoadingState label="Loading application form…" variant="form" />
    );
  }

  const selectClass = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="application-workspace profile-components">
      <WorkspaceHeader back title={isEdit ? 'Edit Application' : 'New Application'}
        description={isEdit ? 'Keep the student’s study plans and application details up to date.' : 'Start with a student, choose their study destination, and prepare the documents.'}
        actions={<>{!isEdit && <Button type="submit" value="draft" variant="outline" disabled={saving}>Save draft</Button>}<Button type="submit" value="submit" loading={saving} loadingText="Saving application…"><Save className="h-4 w-4" />{isEdit ? 'Save changes' : 'Submit application'}</Button></>} />
      <nav className="application-form-nav" aria-label="Application form sections">
        <a href="#application-student"><span>01</span><UserRound size={16} />Student & eligibility</a>
        <a href="#application-study"><span>02</span><GraduationCap size={16} />Study destination</a>
        <a href="#application-documents"><span>03</span><Files size={16} />Documents & review</a>
      </nav>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Student Selection */}
          <Card id="application-student" className="application-form-section">
            <CardHeader><CardTitle><span className="application-section-number">01</span>Student & eligibility</CardTitle><p className="application-section-help">Select an existing profile. Their documents stay linked to this application.</p></CardHeader>
            <CardContent className="space-y-4">
              {!isEdit && (
                <Input
                  aria-label="Search students" placeholder="Search student by name or passport…"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  className="mb-2"
                />
              )}
              <Field label="Select Student" error={errors.studentId?.message} required>
                <select disabled={isEdit} value={selectedStudentId || ''} {...register('studentId')} className={selectClass}>
                  <option value="">— Select a student —</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} {s.passportNumber ? `(${s.passportNumber})` : ''} · {s.nationality || ''}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="English Proficiency" error={errors.englishProficiency?.message}>
                <select value={selectedEnglishProficiency} {...register('englishProficiency')} className={selectClass}>
                  {ENGLISH_PROFICIENCY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </Field>
            </CardContent>
          </Card>

          {/* Application Details */}
          <Card id="application-study" className="application-form-section">
            <CardHeader><CardTitle><span className="application-section-number">02</span>Study destination</CardTitle><p className="application-section-help">Choose the university first, then select the available campus, course, and intake.</p></CardHeader>
            <CardContent className="space-y-4">
              {hasConfiguredIntakes && <label className="mb-3 block text-xs font-semibold">Find a configured programme<Input className="mt-2" value={programmeSearch} onChange={e=>setProgrammeSearch(e.target.value)} placeholder="Filter the available courses"/></label>}
              <div className="grid grid-cols-2 gap-4">
                {/* Row 1 — University / Country */}
                <Field label="University" error={errors.universityId?.message}>
                  <Input aria-label="Search universities" placeholder="Search universities" value={universitySearch} onChange={e=>setUniversitySearch(e.target.value)} className="mb-2"/>
                  <select
                    value={selectedUnivId || ''}
                    {...register('universityId', {
                      onChange: () => {
                        setLevel('');
                        setValue('campusId', '');
                        setValue('programmeId', '');
                        setValue('intakeId', '');
                        setValue('program', '');
                        setValue('intake', '');
                      },
                    })}
                    className={selectClass}
                  >
                    <option value="">— Select university —</option>
                    {sortedUniversities.map((u) => (
                      <option key={u.id} value={u.id}>{u.name} ({u.country})</option>
                    ))}
                  </select>
                </Field>

                <Field label="Country" error={errors.country?.message}>
                  <Input {...register('country')} placeholder="e.g. Malaysia" />
                </Field>

                {hasConfiguredIntakes ? (
                  <>
                    <Field label="Level" required>
                      <select
                        className={selectClass}
                        value={level}
                        onChange={(e) => {
                          setLevel(e.target.value);
                          setValue('campusId', '');
                          setValue('programmeId', '');
                          setValue('intakeId', '');
                          setValue('program', '');
                        }}
                      >
                        <option value="">— Select level —</option>
                        {configuredLevels.map((value) => (
                          <option key={value} value={value}>{LEVEL_LABELS[value] || value}</option>
                        ))}
                      </select>
                    </Field>

                    <Field label="Campus" required>
                      <select
                        value={selectedCampusId || ''}
                        {...register('campusId', {
                          onChange: () => {
                            setValue('programmeId', '');
                            setValue('intakeId', '');
                            setValue('program', '');
                          },
                        })}
                        className={selectClass}
                        disabled={!level}
                      >
                        <option value="">{level ? '— Select campus —' : 'Select a level first'}</option>
                        {campusOptions.map((campus) => (
                          <option key={campus.id} value={campus.id}>{campus.name}</option>
                        ))}
                      </select>
                    </Field>

                    <Field label="Course" required>
                      <select
                        value={selectedProgram || ''}
                        onChange={(event) => {
                          const programmeName = event.target.value;
                          const selected = configuredProgrammes.find((row) => row.name === programmeName);
                          setValue('programmeId', selected?.id || '', { shouldDirty: true });
                          setValue('program', programmeName, { shouldDirty: true });
                          setValue('intakeId', '', { shouldDirty: true });
                        }}
                        className={selectClass}
                        disabled={!selectedCampusId}
                      >
                        <option value="">{selectedCampusId ? '— Select course —' : 'Select a campus first'}</option>
                        {configuredProgrammes.filter(programme => programme.id === selectedProgrammeId || programme.name.toLowerCase().includes(programmeSearch.toLowerCase().trim())).map((programme) => (
                          <option key={programme.id} value={programme.name}>{programme.name}</option>
                        ))}
                      </select>
                      <input type="hidden" {...register('programmeId')} />
                    </Field>

                    <Field label="Intake" required>
                      <select value={selectedIntakeId || ''} {...register('intakeId')} className={selectClass} disabled={!selectedProgrammeId}>
                        <option value="">{selectedProgrammeId ? '— Select intake —' : 'Select a course first'}</option>
                        {programmeIntakes.map((row) => (
                          <option key={row.id} value={row.id}>
                            {new Date(2000, row.intakeMonth - 1).toLocaleString('en', { month: 'long' })} {row.intakeYear} · {String(row.intakeType).replaceAll('_', ' ')}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </>
                ) : hasCourses ? (
                  <>
                    <Field label="Level">
                      <select
                        className={selectClass}
                        value={level}
                        onChange={(e) => {
                          setLevel(e.target.value);
                          setValue('campusId', '');
                          setValue('programmeId', '');
                          setValue('program', '');
                          setValue('intake', '');
                        }}
                      >
                        <option value="">— Select level —</option>
                        {availableLevels.map((lvl) => (
                          <option key={lvl} value={lvl}>{LEVEL_LABELS[lvl] || lvl}</option>
                        ))}
                      </select>
                    </Field>

                    <Field label="Campus" required>
                      <select
                        value={selectedCampusId || ''}
                        {...register('campusId', {
                          onChange: () => {
                            setValue('programmeId', '');
                            setValue('program', '');
                            setValue('intake', '');
                          },
                        })}
                        className={selectClass}
                        disabled={!level}
                      >
                        <option value="">{level ? '— Select campus —' : 'Select a level first'}</option>
                        {legacyCampusOptions.map((campus) => (
                          <option key={campus.id} value={campus.id}>{campus.name}</option>
                        ))}
                      </select>
                    </Field>

                    <Field label="Course" error={errors.program?.message}>
                      <select
                        value={selectedProgram || ''}
                        {...register('program', {
                          onChange: (event) => setValue('programmeId', event.target.value ? `${selectedUnivId}:${event.target.value}` : ''),
                        })}
                        className={selectClass}
                        disabled={!selectedCampusId}
                      >
                        <option value="">{selectedCampusId ? '— Select course —' : 'Select a campus first'}</option>
                        {levelCourses.map((c) => (
                          <option key={c.name} value={c.name}>{c.name}</option>
                        ))}
                      </select>
                    </Field>
                  </>
                ) : (
                  <Field label="Program / Course" error={errors.program?.message}>
                    <Input {...register('program')} placeholder={selectedUnivId ? 'No programmes are set for this university. Type the course name' : 'Choose a university first, or type the course name'} />
                  </Field>
                )}

                {!hasConfiguredIntakes && (
                  <Field label="Intake" error={errors.intake?.message}>
                    <select value={watch('intake') || ''} {...register('intake')} className={selectClass}>
                      <option value="">— Select intake —</option>
                      {intakeOptions.map((i) => (
                        <option key={i} value={i}>{i}</option>
                      ))}
                    </select>
                  </Field>
                )}

              </div>
            </CardContent>
          </Card>
          {/* Required Documents */}
          {selectedStudent ? (
            <Card id="application-documents" className="application-form-section">
              <CardHeader>
                <CardTitle className="flex items-center justify-between gap-3">
                  <span><span className="application-section-number">03</span>Documents & review</span>
                  <span className={`text-sm font-semibold ${requiredDone ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {uploadedRequiredCount}/{REQUIRED_DOC_TYPES.length} Uploaded
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="application-draft-note"><ShieldCheck size={17} /><p>Save your draft before the document checklist is complete. Finish any required study selections, then check the university’s specific requirements in Process.</p></div>
                <DocumentUploadSection
                  student={selectedStudent}
                  documents={studentDocs}
                  canUpload={true}
                  canDelete={false}
                  onRefresh={refetchStudentDocs}
                  englishProficiency={selectedEnglishProficiency}
                />
              </CardContent>
            </Card>
          ) : <Card id="application-documents" className="application-form-section"><CardHeader><CardTitle><span className="application-section-number">03</span>Documents & review</CardTitle></CardHeader><CardContent><div className="application-draft-note"><Files size={18} /><p>Select a student to view and upload their documents.</p></div></CardContent></Card>}

        </div>

        {/* Right column */}
        <div className="space-y-5 application-form-aside">
          <aside className="application-summary" aria-label="Application summary">
            <span className="application-kicker">YOUR APPLICATION</span><h2>At a glance</h2>
            <dl><div><dt>Student</dt><dd>{selectedStudent?.fullName || 'Select a student to begin'}</dd></div>
              <div><dt>University</dt><dd>{selectedUniv?.name || 'Not selected yet'}</dd></div>
              <div><dt>Course</dt><dd>{selectedProgram || 'Not selected yet'}</dd></div>
              <div><dt>Intake</dt><dd>{watch('intake') || (configuredIntakes.find(row => row.id === selectedIntakeId) ? `${new Date(2000, configuredIntakes.find(row => row.id === selectedIntakeId).intakeMonth - 1).toLocaleString('en', { month: 'long' })} ${configuredIntakes.find(row => row.id === selectedIntakeId).intakeYear}` : 'Not selected yet')}</dd></div>
              <div><dt>Profile documents uploaded</dt><dd>{uploadedRequiredCount} of {REQUIRED_DOC_TYPES.length} required groups</dd></div></dl>
            <p className="application-summary-foot">{isEdit ? 'Save your changes, then continue in Process.' : 'Saving creates a draft. Continue with Review, Accept Application, Sent to University, and Awaiting Offer Letter.'}</p>
          </aside>
          {/* Agent — only admins assign an agent; staff are auto-credited as the agent */}
          {canUpdateStatus && (
            <Card>
              <CardHeader><CardTitle>Assign Agent</CardTitle></CardHeader>
              <CardContent>
                <Field label="Agent / Staff" error={errors.agentId?.message}>
                  <select value={selectedAgentId || ''} {...register('agentId')} className={selectClass}>
                    <option value="">— Unassigned —</option>
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>{a.firstName} {a.lastName}</option>
                    ))}
                  </select>
                </Field>
              </CardContent>
            </Card>
          )}

          {/* University commission (shown once a university is selected) */}
          {selectedUnivId && (
            <CommissionCard
              commission={activeCommission}
              policy={policy}
              universityName={selectedUniv?.name}
              program={selectedProgram}
              category={activeCategory}
            />
          )}

          <Card><CardHeader><CardTitle>Notes & follow-up</CardTitle></CardHeader><CardContent><p className="text-xs leading-relaxed text-muted-foreground">After submission, your tenant admin reviews and accepts the application. Open Activity to add notes with an author and timestamp. Use Process to assign follow-up tasks and due dates.</p></CardContent></Card>

          <Button type="submit" loading={saving} loadingText="Saving application…" className="w-full">
            <Save className="h-4 w-4" />{isEdit ? 'Save changes' : 'Submit application'}
          </Button>
        </div>
      </div>
    </form>
  );
}
