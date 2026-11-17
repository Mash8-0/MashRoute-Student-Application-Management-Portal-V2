import { LoadingState } from "../../components/ui/loading";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQueryParams } from "../../hooks/useQueryParams";
import { parsePhoneNumberFromString } from "libphonenumber-js/max";
import { studentAPI, agentAPI } from "../../api/endpoints";
import { studentUniqueId, formatDate } from "../../lib/utils";
import api from "../../api/axios";
import { useAuthStore } from "../../store/authStore";
import { Button } from "../../components/ui/button";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  Cloud,
  FileCheck2,
  Fingerprint,
  GraduationCap,
  Languages,
  Loader2,
  Mail,
  Save,
  ShieldCheck,
  Sparkles,
  UserRound,
  UsersRound,
} from "lucide-react";
import ProfileSection from "../../components/students/ProfileSection";
import "../../styles/student-profile.css";
import {
  Field,
  SelectField,
  LocationSelect,
} from "../../components/students/Fields";
import AddressFields from "../../components/students/AddressFields";
import EducationEditor from "../../components/workspace/EducationEditor";
import ProfileDocuments from "../../components/students/ProfileDocuments";
import ProfileReview from "../../components/students/ProfileReview";
import {
  STEPS,
  RELATIONSHIPS,
  resolvedAddresses,
  expired,
} from "../../components/students/profile";
const STEP_DETAILS = [
  {
    short: "Source & ownership",
    caption: "Start with the essentials",
    icon: UserRound,
    description:
      "Let’s start with the essentials. Add the student’s details and choose who will manage their journey.",
    tip: "A name is all you need to start",
    help: "Create a draft now and fill in the remaining details as you receive them.",
    checklist: [
      "Enter the student’s full name",
      "Choose their source",
      "Assign a team member",
    ],
  },
  {
    short: "Identity",
    caption: "Personal & passport details",
    icon: Fingerprint,
    description:
      "Capture personal and passport details exactly as they appear on the student’s travel document.",
    tip: "Keep it consistent",
    help: "Matching the passport helps avoid delays when preparing university and visa applications.",
    checklist: [
      "Match the passport spelling",
      "Confirm nationality and birth date",
      "Check the passport expiry date",
    ],
  },
  {
    short: "Contact & guardian",
    caption: "Stay connected",
    icon: UsersRound,
    description:
      "Keep the student’s contact information, addresses, and guardian or sponsor details in one place.",
    tip: "Less repeat typing",
    help: "Link matching addresses to keep them in sync. Contact numbers and email stay independent.",
    checklist: [
      "Use international phone numbers",
      "Add a current address",
      "Include guardian details if available",
    ],
  },
  {
    short: "Academic records",
    caption: "Education & achievements",
    icon: GraduationCap,
    description:
      "Build a clear education history, from school qualifications to the student’s most recent degree.",
    tip: "Every qualification has a place",
    help: "Add each qualification as its own record. You can attach certificates and transcripts in the final step.",
    checklist: [
      "Add the institution and study level",
      "Keep the original grading scale",
      "Include the completion year",
    ],
  },
  {
    short: "English proficiency",
    caption: "Tests & qualifications",
    icon: Languages,
    description:
      "Add English language qualifications and select the result to use for this student’s profile.",
    tip: "Waiting for a result?",
    help: "Choose Pending Result and add scores later. MOI and None / Not Available are also supported.",
    checklist: [
      "Choose the test or qualification",
      "Add available scores and dates",
      "Select a record for the profile",
    ],
  },
  {
    short: "Documents & review",
    caption: "Bring everything together",
    icon: FileCheck2,
    description:
      "Add supporting documents, check the details, and get this student’s profile ready for the next chapter.",
    tip: "A complete, organised profile",
    help: "The four required document groups complete the profile. Application readiness is assessed separately.",
    checklist: [
      "Upload the required documents",
      "Resolve any review items",
      "Complete the student profile",
    ],
  },
];
const stepFor = (field) =>
  field?.startsWith("documents.")
    ? 5
    : field?.startsWith("profile.passport") ||
        [
          "givenName",
          "surname",
          "passportNumber",
          "dateOfBirth",
          "nationalityCode",
        ].includes(field)
      ? 1
      : field?.startsWith("addresses.") ||
          field?.startsWith("guardianContact.") ||
          ["whatsapp", "emergencyPhone"].includes(field)
        ? 2
        : field?.startsWith("qualifications")
          ? 3
          : field?.startsWith("english") || field === "selectedEnglishAttemptId"
            ? 4
            : 0;
export default function StudentForm() {
  const { id } = useParams(),
    navigate = useNavigate(),
    [params, updateParams] = useQueryParams(),
    user = useAuthStore((s) => s.user);
  const admin = ["TENANT_ADMIN", "SUPER_ADMIN"].includes(user?.role),
    registered = user?.role === "REGISTERED_AGENT";
  const [recordId, setRecordId] = useState(id),
    [form, setForm] = useState({
      fullName: "",
      sourceType: "DIRECT_STUDENT",
      companyRelationship: "",
      creationKey: crypto.randomUUID(),
      profile: { formDrafts: {} },
      addresses: {},
      addressLinks: {},
      guardianContact: {},
    }),
    [step, setStep] = useState(0),
    [state, setState] = useState(id ? "Loading…" : "Draft not saved"),
    [error, setError] = useState(""),
    [errors, setErrors] = useState({}),
    [agents, setAgents] = useState([]),
    [staff, setStaff] = useState([]),
    [agentSearch, setAgentSearch] = useState(""),
    [documents, setDocuments] = useState([]),
    [qualifications, setQualifications] = useState([]),
    [englishAttempts, setEnglish] = useState([]),
    [uploading, setUploading] = useState(false),
    [recording, setRecording] = useState(false),
    [serverIssues, setServerIssues] = useState([]);
  const pending = useRef(false),
    loaded = useRef(null),
    original = useRef({});
  const isSubmitting = state === "Saving…";
  const disabled =
    isSubmitting || state === "Loading…" || uploading || recording;
  const refresh = async (sid = recordId) => {
    if (!sid) return;
    const r = await api.get(`/students/${sid}/profile-review`);
    setDocuments(r.data.data.documents);
    setQualifications(r.data.data.qualifications);
    setEnglish(r.data.data.englishAttempts);
  };
  useEffect(() => {
    let active = true;
    if (id && loaded.current !== id) {
      setState("Loading…");
      studentAPI
        .get(id)
        .then((r) => {
          if (!active) return;
          const value = r.data.data;
          original.current = value;
          setForm(value);
          setRecordId(id);
          loaded.current = id;
          setStep(
            Math.max(
              0,
              Math.min(
                5,
                Number(params.get("step") ?? value.profile?.formStep) || 0,
              ),
            ),
          );
          setState("Saved");
          refresh(id);
        })
        .catch(() => {
          if (!active) return;
          setState("Load failed");
          setError("Unable to load this student.");
        });
    }
    return () => {
      active = false;
    };
  }, [id]);
  useEffect(() => {
    api
      .get("/workspace/staff")
      .then((r) => setStaff(r.data.data))
      .catch(() => setError("Unable to load staff choices"));
  }, []);
  useEffect(() => {
    if (registered || form.sourceType === "DIRECT_STUDENT") return;
    let alive = true;
    const timer = setTimeout(
      () =>
        agentAPI
          .list({
            type: form.sourceType,
            search: agentSearch,
            status: "ACTIVE",
            limit: 50,
          })
          .then((r) => {
            if (alive) setAgents(r.data.data);
          })
          .catch(() => {
            if (alive) setError("Unable to load source agents");
          }),
      250,
    );
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [form.sourceType, agentSearch, registered]);
  useEffect(() => {
    const warn = (e) => {
      if (["Unsaved changes", "Save failed"].includes(state) || uploading) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state, uploading]);
  // A link such as /students/:id/edit?step=5&focus=documents.PASSPORT (from the dashboard or the profile overview) opens that
  // section and puts focus on the exact field or upload. The content may still be arriving, so look for it for a moment.
  const focusTarget = params.get("focus");
  useEffect(() => {
    if (!focusTarget || state === "Loading…") return undefined;
    let tries = 0,
      timer = 0;
    const look = () => {
      const target = document.getElementById(focusTarget);
      if (target) {
        target.scrollIntoView({ block: "center" });
        target.focus({ preventScroll: true });
        updateParams({ focus: null });
      } else if (tries++ < 30) timer = setTimeout(look, 100);
    };
    look();
    return () => clearTimeout(timer);
  }, [focusTarget, state, step]);
  if (state === "Loading…")
    return (
      <LoadingState
        label="Loading student profile…"
        variant="form"
        rows={6}
        className="mx-auto max-w-5xl"
      />
    );
  const patch = (updates) => {
    setState("Unsaved changes");
    setServerIssues([]);
    setForm((f) => ({
      ...f,
      ...(typeof updates === "function" ? updates(f) : updates),
    }));
  };
  const change = (key, value) => {
    setErrors((e) => ({ ...e, [key]: null }));
    patch((f) =>
      key.startsWith("profile.")
        ? { profile: { ...f.profile, [key.slice(8)]: value } }
        : key.startsWith("guardianContact.")
          ? {
              guardianContact: { ...f.guardianContact, [key.slice(16)]: value },
            }
          : { [key]: value },
    );
  };
  const go = (next, field) => {
    const previousFocus = document.activeElement;
    setStep(next);
    updateParams({ step: next, focus: null });
    if (field)
      requestAnimationFrame(() => {
        // Do not steal focus if the user has already moved to another control.
        if (
          document.activeElement !== previousFocus &&
          document.activeElement !== document.body
        )
          return;
        const target = document.getElementById(field);
        target?.scrollIntoView({ behavior: "smooth", block: "center" });
        target?.focus({ preventScroll: true });
      });
    else
      document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" });
  };
  const READ_ONLY_FIELDS = new Set([
    "id",
    "studentId",
    "tenantId",
    "createdAt",
    "updatedAt",
    "deletedAt",
    "applications",
    "documents",
    "createdBy",
    "assignedStaff",
    "sourceAgent",
    "sourceUpdatedBy",
    "_count",
    "payments",
    "possibleDuplicate",
    "legacyProfile",
    "passportHistory",
  ]);

  const buildPatchPayload = (currentForm, originalForm, nextStep) => {
    const patchData = {};
    const orig = originalForm || {};

    for (const [key, val] of Object.entries(currentForm)) {
      if (READ_ONLY_FIELDS.has(key)) continue;

      if (key === "profile") {
        const nextProfile = { ...(val || {}), formStep: nextStep };
        const origProfile = orig.profile || {};
        if (JSON.stringify(nextProfile) !== JSON.stringify(origProfile)) {
          patchData.profile = nextProfile;
        }
      } else if (
        key === "addresses" ||
        key === "addressLinks" ||
        key === "guardianContact"
      ) {
        if (JSON.stringify(val) !== JSON.stringify(orig[key])) {
          patchData[key] = val;
        }
      } else {
        if (val !== orig[key]) {
          patchData[key] = val;
        }
      }
    }

    if (currentForm.revision !== undefined) {
      patchData.revision = currentForm.revision;
    }
    if (!patchData.profile) {
      patchData.profile = { ...(currentForm.profile || {}), formStep: nextStep };
    }

    if (!admin && recordId) {
      delete patchData.sourceType;
      delete patchData.sourceAgentId;
      delete patchData.assignedStaffId;
    }
    if (patchData.sourceType === "DIRECT_STUDENT") {
      patchData.sourceAgentId = null;
    }

    return patchData;
  };

  const check = (stepToValidate = step) => {
    const e = {};
    if (stepToValidate === 0 || stepToValidate === undefined) {
      if (!form.fullName?.trim()) e.fullName = "Enter Full Name";
      if (form.companyRelationship && !RELATIONSHIPS[form.companyRelationship])
        e.companyRelationship = "Select a supported relationship";
      if (form.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email))
        e.email = "Enter a valid email address";
      if (
        form.phone &&
        form.phone !== original.current?.phone &&
        (!form.phone.startsWith("+") ||
          !parsePhoneNumberFromString(form.phone)?.isValid())
      )
        e.phone =
          "Enter a valid international number, including + and country calling code";
    }

    if (stepToValidate === 1 || stepToValidate === undefined) {
      if (form.dateOfBirth && new Date(form.dateOfBirth) > new Date()) {
        e.dateOfBirth = "Date of birth cannot be in the future";
      }
      if (
        form.profile?.passportIssuedAt &&
        form.profile?.passportExpiresAt &&
        new Date(form.profile.passportIssuedAt) >=
          new Date(form.profile.passportExpiresAt)
      ) {
        e["profile.passportExpiresAt"] =
          "Passport expiry date must be after issuing date";
      }
    }

    if (stepToValidate === 2 || stepToValidate === undefined) {
      if (
        form.guardianContact?.email &&
        !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.guardianContact.email)
      ) {
        e["guardianContact.email"] = "Enter a valid email address";
      }
      for (const key of [
        "whatsapp",
        "guardianContact.phone",
        "guardianContact.whatsapp",
        "emergencyPhone",
      ]) {
        const value = key.startsWith("guardianContact.")
            ? form.guardianContact?.[key.slice(16)]
            : form[key],
          old = key.startsWith("guardianContact.")
            ? original.current?.guardianContact?.[key.slice(16)]
            : original.current?.[key];
        if (
          value &&
          value !== old &&
          (!value.startsWith("+") ||
            !parsePhoneNumberFromString(value)?.isValid())
        )
          e[key] =
            "Enter a valid international number, including + and country calling code";
      }
    }

    setErrors(e);
    if (Object.keys(e).length) {
      const key = Object.keys(e)[0];
      const targetStep = stepFor(key);
      if (targetStep !== step) {
        go(targetStep, key);
      }
      setError(
        "Please correct the highlighted field. Your entries are retained.",
      );
      return false;
    }
    return true;
  };
  const save = async (next = step) => {
    if (pending.current || uploading || recording) return null;
    setError("");
    setServerIssues([]);
    if (!check(step)) return null;
    pending.current = true;
    setState("Saving…");
    const payload = recordId
      ? buildPatchPayload(form, original.current, next)
      : { ...form, profile: { ...form.profile, formStep: next } };
    if (!recordId) {
      if (!admin) {
        delete payload.sourceType;
        delete payload.sourceAgentId;
        delete payload.assignedStaffId;
      }
      if (payload.sourceType === "DIRECT_STUDENT") payload.sourceAgentId = null;
    }
    try {
      const response = recordId
        ? await studentAPI.update(recordId, payload)
        : await studentAPI.create(payload);
      const saved = response.data.data;
      setForm((f) => ({ ...f, ...saved }));
      original.current = { ...form, ...saved };
      setRecordId(saved.id);
      loaded.current = saved.id;
      setState("Saved");
      if (next !== step) go(next);
      if (!recordId) navigate(`/students/${saved.id}/edit`, { replace: true });
      return saved;
    } catch (e) {
      setState("Save failed");
      setError(
        e.response?.data?.message ||
          "Save failed. Your changes are still on this screen.",
      );
      const field = e.response?.data?.field;
      setErrors(
        e.response?.data?.errors ||
          (field ? { [field]: e.response.data.message } : {}),
      );
      if (field) go(stepFor(field), field);
      return null;
    } finally {
      pending.current = false;
    }
  };
  const draftIssues = Object.entries(form.profile?.formDrafts || {})
    .filter(
      ([kind, d]) =>
        d &&
        (d.id ||
          (kind === "qualifications"
            ? d.level || d.institution || d.result || d.completionYear
            : d.testType)),
    )
    .map(([kind]) => ({
      field: kind,
      step: kind === "qualifications" ? 3 : 4,
      label: `Add or cancel the unfinished ${kind === "qualifications" ? "academic" : "English"} record`,
    }));
  const complete = async () => {
    if (draftIssues.length) {
      setError(draftIssues[0].label);
      go(draftIssues[0].step);
      return;
    }
    const saved = await save(5);
    if (!saved) return;
    pending.current = true;
    setState("Saving…");
    try {
      const r = await api.post(`/students/${saved.id}/complete`, {
        revision: saved.revision,
      });
      setForm((f) => ({ ...f, ...r.data.data }));
      original.current = { ...form, ...r.data.data };
      setState("Profile complete");
      setError("");
    } catch (e) {
      setState("Saved draft · completion needs review");
      setError(
        e.response?.data?.message || "Completion failed. Your draft is saved.",
      );
      setServerIssues(e.response?.data?.issues || []);
      setErrors(e.response?.data?.errors || {});
    } finally {
      pending.current = false;
    }
  };
  const field = (key, label, type = "text", hint) => (
    <Field
      key={key}
      name={key}
      label={label}
      type={type}
      value={
        key.startsWith("profile.")
          ? form.profile?.[key.slice(8)]
          : key.startsWith("guardianContact.")
            ? form.guardianContact?.[key.slice(16)]
            : form[key]
      }
      onChange={(v) => change(key, v)}
      error={errors[key]}
      hint={hint}
    />
  );
  const addresses = resolvedAddresses(form.addresses, form.addressLinks);
  const address = (key, label) => (
    <AddressFields
      key={key}
      addressKey={key}
      label={label}
      value={addresses[key]}
      linked={form.addressLinks?.[key]}
      errors={errors}
      onChange={(v) =>
        patch((f) => ({ addresses: { ...f.addresses, [key]: v } }))
      }
      onLink={(checked) =>
        patch((f) => ({
          addresses: { ...resolvedAddresses(f.addresses, f.addressLinks) },
          addressLinks: { ...f.addressLinks, [key]: checked },
        }))
      }
    />
  );
  const phoneHint = "Include + and country calling code, e.g. +60123456789";
  const sourceOptions = {
    DIRECT_STUDENT: "Direct Student",
    REGISTERED_AGENT: "Registered Agent",
    MANAGED_AGENT: "Managed Agent",
    REFERRAL_PARTNER: "Referral Partner",
  };
  const reviewStudent = {
    ...form,
    assignedStaff:
      staff.find((s) => s.id === form.assignedStaffId) || form.assignedStaff,
    sourceAgent:
      agents.find((a) => a.id === form.sourceAgentId) || form.sourceAgent,
  };
  const currentStep = STEP_DETAILS[step];
  const StepIcon = currentStep.icon;
  const savedState = ["Saved", "Profile complete"].includes(state);
  return (
    <div className="student-profile-workspace">
      <div className="profile-breadcrumb">
        <button type="button" onClick={() => navigate("/students")}>
          Students
        </button>
        <ChevronRight size={13} aria-hidden="true" />
        <span>
          {recordId ? form.fullName || "Student profile" : "New student"}
        </span>
      </div>
      <header className="profile-page-header">
        <div>
          <div className="profile-eyebrow">
            <span /> STUDENT WORKSPACE
          </div>
          <h1>{recordId ? "Edit Student Profile" : "Create Student"}</h1>
          <p>A great journey starts with a complete profile.</p>
        </div>
        <div className="profile-header-actions">
          <div className={`profile-save-state ${savedState ? "is-saved" : ""}`}>
            {isSubmitting ? (
              <span aria-busy="true" className="loading-rocket">🚀</span>
            ) : disabled ? (
              <Loader2 size={15} className="animate-spin" aria-hidden="true" />
            ) : savedState ? (
              <Cloud size={16} aria-hidden="true" />
            ) : (
              <Circle size={8} aria-hidden="true" />
            )}
            <span role="status">
              {uploading ? "Uploading documents…" : state}
            </span>
          </div>
          <Button
            variant="outline"
            disabled={disabled}
            onClick={() => save()}
            className="profile-save-button"
          >
            {isSubmitting ? (
              <span aria-busy="true" className="loading-rocket mr-1">🚀</span>
            ) : (
              <Save size={16} aria-hidden="true" />
            )}
            {isSubmitting ? "Saving…" : "Save Draft"}
          </Button>
        </div>
      </header>
      <div className="profile-stepper-wrap">
        <div className="profile-stepper-label">
          <span>PROFILE SETUP</span>
          <span>
            Step <strong>{step + 1}</strong> of 6
          </span>
        </div>
        <nav aria-label="Profile steps" className="profile-stepper">
          {STEP_DETAILS.map((item, i) => {
            const Icon = item.icon;
            return (
              <button
                key={item.short}
                type="button"
                disabled={disabled}
                aria-current={step === i ? "step" : undefined}
                aria-label={`Step ${i + 1}: ${STEPS[i]}`}
                className={`profile-step ${step === i ? "is-current" : ""}`}
                onClick={() => go(i)}
              >
                <span className="profile-step-top">
                  <span className="profile-step-icon">
                    <Icon size={19} aria-hidden="true" />
                  </span>
                  <span className="profile-step-number">0{i + 1}</span>
                </span>
                <span className="profile-step-name">{item.short}</span>
                <span className="profile-step-caption">{item.caption}</span>
              </button>
            );
          })}
        </nav>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      <div className="profile-work-area">
        <div className="profile-form-card">
          <div className="profile-form-heading">
            <div className="profile-form-heading-top">
              <span className="profile-heading-icon">
                <StepIcon size={23} aria-hidden="true" />
              </span>
              <span className="profile-step-badge">
                STEP 0{step + 1} <span>/ 06</span>
              </span>
            </div>
            <h2>{STEPS[step]}</h2>
            <p>{currentStep.description}</p>
          </div>
          <div className="profile-form-content" key={step}>
            <fieldset disabled={disabled} className="min-w-0 space-y-7">
              {step === 0 && (
                <>
                  {recordId && (
                    <div className="rounded-lg border border-border bg-muted/20 p-3 text-xs text-muted-foreground flex flex-wrap items-center gap-4">
                      <div>
                        <span className="font-semibold text-foreground">Reference:</span>{" "}
                        <span className="font-mono text-primary font-semibold">
                          {studentUniqueId(form) || form.id}
                        </span>
                      </div>
                      {form.tenantId && (
                        <div>
                          <span className="font-semibold text-foreground">Tenant:</span>{" "}
                          <span className="font-mono">{form.tenantId}</span>
                        </div>
                      )}
                      {form.createdAt && (
                        <div>
                          <span className="font-semibold text-foreground">Created:</span>{" "}
                          <span>{formatDate(form.createdAt)}</span>
                        </div>
                      )}
                    </div>
                  )}
                  <ProfileSection
                    icon={UserRound}
                    title="Student essentials"
                    description="Start with a name and the best way to reach them."
                  >
                    <div className="grid gap-5 sm:grid-cols-2">
                      {field("fullName", "Full Name")}
                      <SelectField
                        label="Relation with the Company"
                        name="companyRelationship"
                        value={form.companyRelationship}
                        options={RELATIONSHIPS}
                        placeholder="Select relationship"
                        onChange={(v) => change("companyRelationship", v)}
                        error={errors.companyRelationship}
                      />
                      {field("email", "Email", "email")}
                      {field("phone", "Phone Number", "tel", phoneHint)}
                    </div>
                  </ProfileSection>
                  <ProfileSection
                    icon={UsersRound}
                    title="Source & responsibility"
                    description="Connect this student to the right people on your team."
                  >
                    <div className="grid gap-5 sm:grid-cols-2">
                      <SelectField
                        label="Source"
                        name="sourceType"
                        value={
                          registered ? "REGISTERED_AGENT" : form.sourceType
                        }
                        options={sourceOptions}
                        disabled={registered || (!admin && !!recordId)}
                        onChange={(v) =>
                          patch({ sourceType: v, sourceAgentId: null })
                        }
                        error={errors.sourceType}
                      />
                      <SelectField
                        label="Assigned Staff"
                        name="assignedStaffId"
                        value={
                          form.assignedStaffId ||
                          (!recordId && !registered ? user?.id : "")
                        }
                        options={Object.fromEntries(
                          staff.map((s) => [
                            s.id,
                            `${s.firstName} ${s.lastName}`,
                          ]),
                        )}
                        placeholder="Unassigned"
                        disabled={!admin}
                        onChange={(v) => change("assignedStaffId", v)}
                        error={errors.assignedStaffId}
                      />
                    </div>
                    {registered ? (
                      <p className="text-sm text-muted-foreground">
                        Source is your registered agency. An administrator
                        manages staff assignments.
                      </p>
                    ) : (
                      form.sourceType !== "DIRECT_STUDENT" && (
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field
                            label="Search source agents"
                            value={agentSearch}
                            onChange={setAgentSearch}
                          />
                          <SelectField
                            label="Source Agent"
                            name="sourceAgentId"
                            value={form.sourceAgentId}
                            disabled={!admin && !!recordId}
                            options={Object.fromEntries(
                              [
                                ...agents,
                                ...(form.sourceAgent &&
                                !agents.some(
                                  (a) => a.id === form.sourceAgent.id,
                                )
                                  ? [form.sourceAgent]
                                  : []),
                              ].map((a) => [a.id, a.displayName]),
                            )}
                            onChange={(v) => change("sourceAgentId", v)}
                            error={errors.sourceAgentId}
                          />
                        </div>
                      )
                    )}
                  </ProfileSection>
                  {form.possibleDuplicate && (
                    <p className="rounded border p-3 text-sm">
                      A similar name or contact exists. Review identity before
                      starting another application.
                    </p>
                  )}
                </>
              )}
              {step === 1 && (
                <>
                  <ProfileSection
                    icon={UserRound}
                    title="Personal details"
                    description="Use the name and details shown on the passport."
                  >
                    <div className="grid gap-5 sm:grid-cols-2">
                      {field("givenName", "Given Name")}
                      {field(
                        "surname",
                        "Surname",
                        "text",
                        "Optional for single-name passport holders.",
                      )}
                      <LocationSelect
                        label="Nationality"
                        name="nationalityCode"
                        nationality
                        value={form.nationalityCode}
                        displayValue={form.nationality}
                        onChange={(c) =>
                          patch({
                            nationalityCode: c.value,
                            nationality: c.nationality || c.label,
                          })
                        }
                        error={errors.nationalityCode}
                      />
                      {field("dateOfBirth", "Date of Birth", "date")}
                    </div>
                  </ProfileSection>
                  <ProfileSection
                    icon={Fingerprint}
                    title="Passport details"
                    description="Check the document number, issuing country, and validity dates."
                  >
                    <div className="grid gap-5 sm:grid-cols-2">
                      {field("passportNumber", "Passport Number")}
                      <LocationSelect
                        label="Passport Issuing Country"
                        name="profile.passportCountryCode"
                        value={form.profile?.passportCountryCode}
                        displayValue={form.profile?.passportCountry}
                        onChange={(c) =>
                          patch((f) => ({
                            profile: {
                              ...f.profile,
                              passportCountryCode: c.value,
                              passportCountry: c.label,
                            },
                          }))
                        }
                        error={errors["profile.passportCountryCode"]}
                      />
                      {field(
                        "profile.passportIssuedAt",
                        "Passport Issuing Date",
                        "date",
                      )}
                      {field(
                        "profile.passportExpiresAt",
                        "Passport Expiry Date",
                        "date",
                      )}
                    </div>
                  </ProfileSection>
                  {expired(form.profile?.passportExpiresAt) && (
                    <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                      This passport has expired. Keep its details for history
                      and record its renewal before application submission.
                    </p>
                  )}
                </>
              )}
              {step === 2 && (
                <>
                  <ProfileSection
                    icon={Mail}
                    title="Student’s Contact Information"
                    description="Contact details and addresses for the student."
                  >
                    <div className="grid gap-4 sm:grid-cols-2">
                      {field("email", "Student’s Email", "email")}
                      {field(
                        "phone",
                        "Student’s Phone Number",
                        "tel",
                        phoneHint,
                      )}
                      {field(
                        "whatsapp",
                        "Student’s WhatsApp Number",
                        "tel",
                        phoneHint,
                      )}
                    </div>
                    <div className="grid items-start gap-4 md:grid-cols-2">
                      {address("studentCurrent", "Student Current Address")}
                      {address("studentPermanent", "Student Permanent Address")}
                    </div>
                  </ProfileSection>
                  <ProfileSection
                    icon={UsersRound}
                    title="Guardian’s / Sponsor’s Contact Information"
                    description="An additional point of contact, when needed."
                  >
                    <p className="text-sm text-muted-foreground">
                      Optional. Address links do not copy contact numbers or
                      email.
                    </p>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {field(
                        "guardianContact.email",
                        "Guardian’s / Sponsor’s Email",
                        "email",
                      )}
                      {field(
                        "guardianContact.phone",
                        "Guardian’s / Sponsor’s Phone Number",
                        "tel",
                        phoneHint,
                      )}
                      {field(
                        "guardianContact.whatsapp",
                        "Guardian’s / Sponsor’s WhatsApp Number",
                        "tel",
                        phoneHint,
                      )}
                      {field(
                        "profile.guardianName",
                        "Guardian Name (optional)",
                      )}
                      {field("sponsorName", "Sponsor Name (optional)")}
                      {form.sponsorContact &&
                        field("sponsorContact", "Existing Sponsor Contact")}
                    </div>
                    <div className="grid items-start gap-4 md:grid-cols-2">
                      {address(
                        "guardianCurrent",
                        "Guardian/Sponsor Current Address",
                      )}
                      {address(
                        "guardianPermanent",
                        "Guardian/Sponsor Permanent Address",
                      )}
                    </div>
                  </ProfileSection>
                  <details className="profile-disclosure">
                    <summary className="cursor-pointer text-sm font-medium">
                      Other existing contact details
                    </summary>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      {field("emergencyContact", "Emergency Contact")}
                      {field(
                        "emergencyPhone",
                        "Emergency Phone",
                        "tel",
                        phoneHint,
                      )}
                      {field("profile.preferredLanguage", "Preferred Language")}
                    </div>
                  </details>
                  <p className="text-xs text-muted-foreground">
                    Location data:{" "}
                    <a
                      href="https://github.com/dr5hn/countries-states-cities-database"
                      target="_blank"
                      rel="noreferrer"
                      className="underline"
                    >
                      Countries States Cities Database
                    </a>{" "}
                    (ODbL 1.0). Use manual entry for missing locations.
                  </p>
                </>
              )}
              {(step === 3 || step === 4) && (
                <EducationEditor
                  key={step}
                  studentId={recordId}
                  kind={step === 3 ? "qualifications" : "english"}
                  rows={step === 3 ? qualifications : englishAttempts}
                  onRowsChange={step === 3 ? setQualifications : setEnglish}
                  draft={
                    form.profile?.formDrafts?.[
                      step === 3 ? "qualifications" : "english"
                    ] ?? null
                  }
                  onDraftChange={(v) =>
                    patch((f) => ({
                      profile: {
                        ...f.profile,
                        formDrafts: {
                          ...f.profile?.formDrafts,
                          [step === 3 ? "qualifications" : "english"]: v,
                        },
                      },
                    }))
                  }
                  selectedId={form.selectedEnglishAttemptId}
                  onSelected={(v) => change("selectedEnglishAttemptId", v)}
                  onBusyChange={setRecording}
                />
              )}
              {step === 5 && (
                <>
                  <ProfileDocuments
                    student={form}
                    documents={documents}
                    qualifications={qualifications}
                    englishAttempts={englishAttempts}
                    onRefresh={() => refresh()}
                    onBusyChange={setUploading}
                  />
                  <ProfileReview
                    student={reviewStudent}
                    qualifications={qualifications}
                    englishAttempts={englishAttempts}
                    documents={documents}
                    onEdit={go}
                    extraIssues={[
                      ...draftIssues,
                      ...serverIssues.filter(
                        (i) => !i.field?.startsWith("documents."),
                      ),
                    ]}
                  />
                </>
              )}
            </fieldset>
          </div>
        </div>
        <aside className="profile-guidance">
          <div className="profile-guide-card">
            <span className="profile-guide-icon">
              <Sparkles size={20} aria-hidden="true" />
            </span>
            <p className="profile-eyebrow">A LITTLE GUIDANCE</p>
            <h3>{currentStep.tip}</h3>
            <p>{currentStep.help}</p>
            <ul>
              {currentStep.checklist.map((item) => (
                <li key={item}>
                  <span>
                    <Check size={12} aria-hidden="true" />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="profile-privacy-note">
            <ShieldCheck size={19} aria-hidden="true" />
            <div>
              <strong>Private by default</strong>
              <p>
                Student details and documents stay within your authorised
                workspace.
              </p>
            </div>
          </div>
        </aside>
      </div>
      <footer className="profile-footer">
        <Button
          variant="outline"
          disabled={disabled}
          onClick={() =>
            step
              ? go(step - 1)
              : navigate(recordId ? `/students/${recordId}` : "/students")
          }
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {step ? "Back" : "Close"}
        </Button>
        <p className="profile-footer-hint">
          {step < 5
            ? "Your progress is saved when you continue."
            : "Review the details before completing this profile."}
        </p>
        <div className="profile-footer-actions">
          {recordId && step === 5 && (
            <Button
              variant="outline"
              disabled={disabled}
              onClick={async () => {
                if (await save()) navigate(`/students/${recordId}`);
              }}
            >
              {isSubmitting && (
                <span aria-busy="true" className="loading-rocket mr-1">🚀</span>
              )}
              Save & Open Profile
            </Button>
          )}
          <Button
            disabled={disabled}
            onClick={() => (step < 5 ? save(step + 1) : complete())}
          >
            {isSubmitting ? (
              <>
                <span aria-busy="true" className="loading-rocket mr-1">🚀</span>
                <span>Saving…</span>
              </>
            ) : (
              <>
                {step < 5 ? "Next" : "Complete Profile"}
                {step < 5 ? (
                  <ArrowRight size={16} aria-hidden="true" />
                ) : (
                  <CheckCircle2 size={16} aria-hidden="true" />
                )}
              </>
            )}
          </Button>
        </div>
      </footer>
    </div>
  );
}
