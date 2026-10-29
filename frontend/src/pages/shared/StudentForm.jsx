import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { parsePhoneNumberFromString } from "libphonenumber-js/max";
import { studentAPI, agentAPI } from "../../api/endpoints";
import api from "../../api/axios";
import { useAuthStore } from "../../store/authStore";
import { Button } from "../../components/ui/button";
import { Card, CardContent } from "../../components/ui/card";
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
    [params] = useSearchParams(),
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
  const disabled =
    state === "Saving…" || state === "Loading…" || uploading || recording;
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
  if (state === "Loading…")
    return (
      <p role="status" className="p-6">
        Loading student profile…
      </p>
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
  const check = () => {
    const e = {};
    if (!form.fullName?.trim()) e.fullName = "Enter Full Name";
    if (form.companyRelationship && !RELATIONSHIPS[form.companyRelationship])
      e.companyRelationship = "Select a supported relationship";
    for (const key of ["email", "guardianContact.email"]) {
      const value = key === "email" ? form.email : form.guardianContact?.email;
      if (value && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value))
        e[key] = "Enter a valid email address";
    }
    for (const key of [
      "phone",
      "whatsapp",
      "guardianContact.phone",
      "guardianContact.whatsapp",
      "emergencyPhone",
    ]) {
      const value = key.startsWith("guardianContact.")
          ? form.guardianContact?.[key.slice(16)]
          : form[key],
        old = key.startsWith("guardianContact.")
          ? original.current.guardianContact?.[key.slice(16)]
          : original.current[key];
      if (
        value &&
        value !== old &&
        (!value.startsWith("+") ||
          !parsePhoneNumberFromString(value)?.isValid())
      )
        e[key] =
          "Enter a valid international number, including + and country calling code";
    }
    setErrors(e);
    if (Object.keys(e).length) {
      const key = Object.keys(e)[0];
      go(stepFor(key), key);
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
    if (!check()) return null;
    pending.current = true;
    setState("Saving…");
    const payload = { ...form, profile: { ...form.profile, formStep: next } };
    if (!admin && recordId) {
      delete payload.sourceType;
      delete payload.sourceAgentId;
      delete payload.assignedStaffId;
    }
    if (payload.sourceType === "DIRECT_STUDENT") payload.sourceAgentId = null;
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
      setStep(next);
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
  return (
    <div className="mx-auto max-w-5xl space-y-5 pb-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            MashRoute · Student Profile
          </p>
          <h1 className="mt-1 text-2xl font-bold">
            {recordId ? "Edit Student Profile" : "Create Student"}
          </h1>
          <p role="status" className="mt-1 text-sm text-muted-foreground">
            {uploading ? "Uploading documents…" : state}
          </p>
        </div>
        <Button variant="outline" disabled={disabled} onClick={() => save()}>
          Save Draft
        </Button>
      </header>
      <nav
        aria-label="Profile steps"
        className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6"
      >
        {STEPS.map((label, i) => (
          <button
            key={label}
            type="button"
            disabled={disabled}
            aria-current={step === i ? "step" : undefined}
            className={`min-w-0 break-words rounded-xl border p-3 text-left text-xs transition-colors ${step === i ? "border-primary bg-primary/10 font-semibold text-primary" : "bg-background hover:bg-muted"}`}
            onClick={() => go(i)}
          >
            <span className="mb-1 block text-sm font-bold">{i + 1} / 6</span>
            {label}
          </button>
        ))}
      </nav>
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      <Card>
        <CardContent className="pt-6">
          <fieldset disabled={disabled} className="min-w-0 space-y-6">
            <div>
              <h2 className="text-lg font-semibold">{STEPS[step]}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Step {step + 1} of 6
                {step === 0
                  ? " · Start with the student’s name and source. Optional details can be completed later."
                  : ""}
              </p>
            </div>
            {step === 0 && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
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
                  <SelectField
                    label="Source"
                    name="sourceType"
                    value={registered ? "REGISTERED_AGENT" : form.sourceType}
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
                      staff.map((s) => [s.id, `${s.firstName} ${s.lastName}`]),
                    )}
                    placeholder="Unassigned"
                    disabled={!admin}
                    onChange={(v) => change("assignedStaffId", v)}
                    error={errors.assignedStaffId}
                  />
                </div>
                {registered ? (
                  <p className="text-sm text-muted-foreground">
                    Source is your registered agency. An administrator manages
                    staff assignments.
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
                            !agents.some((a) => a.id === form.sourceAgent.id)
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
                <div className="grid gap-4 sm:grid-cols-2">
                  {field("givenName", "Given Name")}
                  {field(
                    "surname",
                    "Surname",
                    "text",
                    "Optional for single-name passport holders.",
                  )}
                  {field("passportNumber", "Passport Number")}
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
                {expired(form.profile?.passportExpiresAt) && (
                  <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                    This passport has expired. Keep its details for history and
                    record its renewal before application submission.
                  </p>
                )}
              </>
            )}
            {step === 2 && (
              <>
                <section className="space-y-4">
                  <h3 className="font-semibold">
                    Student’s Contact Information
                  </h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {field("email", "Student’s Email", "email")}
                    {field("phone", "Student’s Phone Number", "tel", phoneHint)}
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
                </section>
                <section className="space-y-4 border-t pt-6">
                  <h3 className="font-semibold">
                    Guardian’s / Sponsor’s Contact Information
                  </h3>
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
                    {field("profile.guardianName", "Guardian Name (optional)")}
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
                </section>
                <details className="rounded border p-4">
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
        </CardContent>
      </Card>
      <footer className="flex flex-wrap justify-between gap-3">
        <Button
          variant="outline"
          disabled={disabled}
          onClick={() =>
            step
              ? go(step - 1)
              : navigate(recordId ? `/students/${recordId}` : "/students")
          }
        >
          {step ? "Back" : "Close"}
        </Button>
        <div className="flex flex-wrap gap-2">
          {recordId && step === 5 && (
            <Button
              variant="outline"
              disabled={disabled}
              onClick={async () => {
                if (await save()) navigate(`/students/${recordId}`);
              }}
            >
              Save & Open Profile
            </Button>
          )}
          <Button
            disabled={disabled}
            onClick={() => (step < 5 ? save(step + 1) : complete())}
          >
            {state === "Saving…"
              ? "Saving…"
              : step < 5
                ? "Next"
                : "Complete Profile"}
          </Button>
        </div>
      </footer>
    </div>
  );
}
