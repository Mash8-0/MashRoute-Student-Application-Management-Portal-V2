import { useEffect, useRef, useState } from "react";
import api from "../../api/axios";
import { Button } from "../ui/button";
import { GraduationCap, Languages, Plus } from "lucide-react";
import { Field, SelectField, LocationSelect } from "../students/Fields";
import {
  LEVELS,
  GRADES,
  TESTS,
  expired,
  day,
  ACADEMIC_TYPES,
  ENGLISH_TYPES,
} from "../students/profile";
export const emptyRecord = (kind, testType = "IELTS") => ({
  requestKey: crypto.randomUUID(),
  ...(kind === "english"
    ? { testType, status: "PENDING", componentScores: {} }
    : { level: "", institution: "", status: "COMPLETED" }),
  documentIds: [],
});
export default function EducationEditor({
  studentId,
  kind = "qualifications",
  rows: providedRows,
  onRowsChange,
  draft,
  onDraftChange,
  selectedId,
  onSelected,
  onBusyChange,
}) {
  const english = kind === "english";
  const [localRows, setRows] = useState([]),
    [localForm, setLocalForm] = useState(null),
    [documents, setDocuments] = useState([]),
    [errors, setErrors] = useState({}),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const setWorking = (value) => {
    setBusy(value);
    onBusyChange?.(value);
  };
  const rows = providedRows || localRows,
    form = draft === undefined ? localForm : draft;
  const setForm = onDraftChange || setLocalForm;
  const load = async () => {
    const r = await api.get(`/workspace/students/${studentId}`);
    const result = r.data.data[english ? "englishAttempts" : "qualifications"];
    setRows(result);
    onRowsChange?.(result);
    return result;
  };
  useEffect(() => {
    if (studentId) {
      if (!providedRows)
        load().catch(() => setMessage("Unable to load records"));
      api
        .get(`/documents/student/${studentId}`)
        .then((r) => setDocuments(r.data.data))
        .catch(() => setMessage("Unable to load evidence"));
    }
  }, [studentId, kind]);
  const change = (key, value) => {
    setErrors((e) => ({ ...e, [key]: null }));
    setForm({ ...form, [key]: value });
  };
  const save = async () => {
    if (pending.current) return;
    setErrors({});
    setMessage("");
    if (!studentId) {
      setMessage(
        "Save the student draft before adding a record. Your entries are retained.",
      );
      return;
    }
    if (
      !english &&
      form.gradingScale &&
      GRADES[form.gradingScale] &&
      form.result &&
      (!/^\d+(\.\d+)?$/.test(form.result) ||
        Number(form.result) > (form.gradingScale === "CGPA_4" ? 4 : 5))
    ) {
      setErrors({ result: "Grade must be a number within the selected scale" });
      return;
    }
    pending.current = true;
    setWorking(true);
    try {
      const r = await api.post(
        `/workspace/students/${studentId}/${kind}`,
        form,
      );
      await load();
      setForm(null);
      if (english) onSelected?.(r.data.data.id);
      setMessage(r.data.data.duplicateWarning || "Record saved");
    } catch (e) {
      setErrors(e.response?.data?.errors || {});
      setMessage(
        e.response?.data?.message || "Save failed. Your entries are retained.",
      );
    } finally {
      pending.current = false;
      setWorking(false);
    }
  };
  const remove = async (row) => {
    if (pending.current) return;
    pending.current = true;
    setWorking(true);
    try {
      await api.delete(`/workspace/students/${studentId}/${kind}/${row.id}`, {
        data: { version: row.version },
      });
      await load();
      if (form?.id === row.id) setForm(null);
      if (selectedId === row.id) onSelected?.(null);
      setMessage(
        "Record archived. Existing submissions and files are retained.",
      );
    } catch (e) {
      setMessage(e.response?.data?.message || "Could not remove record");
    } finally {
      pending.current = false;
      setWorking(false);
    }
  };
  const field = (key, label, type = "text", hint) => (
    <Field
      key={key}
      name={`${kind}.${key}`}
      label={label}
      type={type}
      value={form[key]}
      onChange={(v) => change(key, v)}
      error={errors[key]}
      hint={hint}
    />
  );
  const normal = english && form && !["MOI", "NONE"].includes(form.testType);
  return (
    <div className="profile-components space-y-4">
      <div className="space-y-3">
        {rows.map((row) => (
          <article
            key={row.id}
            className={`profile-record-row rounded-xl border p-4 ${selectedId === row.id ? "is-selected border-primary bg-primary/5" : ""}`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-semibold">
                  {english
                    ? TESTS[row.testType] || row.testType
                    : LEVELS[row.level] || row.level}
                </h3>
                <p className="break-words text-sm">
                  {english
                    ? ["MOI", "NONE"].includes(row.testType)
                      ? "Test fields: Not Applicable"
                      : `${row.status === "PENDING" ? "Pending Result" : "Result Available"} · ${row.overallScore || "Score Not Provided"}${row.scoreScale?.startsWith("TOEFL") ? " · " + row.scoreScale.replaceAll("_", " ") : ""}`
                    : `${row.institution || "Institution Not Provided"} · ${row.country || "Country Not Provided"}`}
                </p>
                {!english && (
                  <p className="text-sm text-muted-foreground">
                    {row.result || "Grade Not Provided"}
                    {row.gradingScale
                      ? " / " + (GRADES[row.gradingScale] || row.gradingScale)
                      : ""}{" "}
                    · {row.completionYear || "Year Not Provided"}
                  </p>
                )}
                {english && row.publishedAt && (
                  <p className="text-xs text-muted-foreground">
                    Published {day(row.publishedAt)}
                    {row.expiresAt ? ` · Expires ${day(row.expiresAt)}` : ""}
                  </p>
                )}
                {english && expired(row.expiresAt) && (
                  <p className="text-sm text-amber-700">
                    Expired result · retained for history
                  </p>
                )}
                {row.legacyKey && (
                  <p className="text-xs text-muted-foreground">
                    Migrated record · original details retained
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {english && onSelected && (
                  <Button
                    size="sm"
                    variant={selectedId === row.id ? "secondary" : "outline"}
                    disabled={busy}
                    onClick={() => onSelected(row.id)}
                  >
                    {selectedId === row.id
                      ? "Selected for profile"
                      : "Use for profile"}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setForm({ ...row });
                    setErrors({});
                    setMessage("");
                  }}
                >
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => remove(row)}
                >
                  Remove
                </Button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {!form && (
        <div className={!rows.length ? "profile-record-empty" : ""}>
          {!rows.length && (
            <>
              {english ? (
                <Languages aria-hidden="true" />
              ) : (
                <GraduationCap aria-hidden="true" />
              )}
              <h3>
                {english
                  ? "Make room for their next opportunity"
                  : "Every achievement starts somewhere"}
              </h3>
              <p>
                {english
                  ? "Add a test result, a medium of instruction certificate, or record that no qualification is available yet."
                  : "Add the student’s qualifications to build a clear picture of their education and achievements."}
              </p>
            </>
          )}
          <Button
            variant="outline"
            onClick={() => {
              setForm(emptyRecord(kind));
              setErrors({});
              setMessage("");
            }}
          >
            <Plus size={15} aria-hidden="true" />{" "}
            {rows.length ? "Add Another Record" : "Add Record"}
          </Button>
        </div>
      )}
      {form && (
        <section className="profile-record-form space-y-5 rounded-xl border bg-muted/10 p-4">
          <div className="profile-record-form-heading">
            {english ? (
              <Languages size={22} aria-hidden="true" />
            ) : (
              <GraduationCap size={22} aria-hidden="true" />
            )}
            <div>
              <h3 className="font-semibold">
                {form.id
                  ? "Edit Record"
                  : english
                    ? "Add English Qualification"
                    : "Add Academic Record"}
              </h3>
              <p>
                {english
                  ? "Record the qualification and any results available."
                  : "One record for each qualification earned."}
              </p>
            </div>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            {english ? (
              <>
                <SelectField
                  label="Test Type"
                  name="english.testType"
                  value={form.testType}
                  options={TESTS}
                  onChange={(v) => {
                    setForm(emptyRecord("english", v));
                    setErrors({});
                    onSelected?.(null);
                  }}
                  error={errors.testType}
                />
                {normal && (
                  <>
                    <SelectField
                      label="Test Mode"
                      name="english.testMode"
                      value={form.testMode}
                      options={{ ONLINE: "Online", PHYSICAL: "Physical" }}
                      onChange={(v) => change("testMode", v)}
                      error={errors.testMode}
                    />
                    {field("publishedAt", "Result’s Publish Date", "date")}
                    {field("expiresAt", "Result’s Expiry Date", "date")}
                    {field(
                      "overallScore",
                      "Overall Score",
                      "text",
                      {
                        IELTS: "0–9, in half bands",
                        PTE: "10–90",
                        DUOLINGO: "10–160, in increments of 5",
                        OTHER:
                          "Record the original numeric score. University acceptance is assessed separately.",
                      }[form.testType],
                    )}
                    <SelectField
                      label="Result Status"
                      name="english.status"
                      value={form.status}
                      options={{
                        PENDING: "Pending Result",
                        COMPLETED: "Result Available",
                      }}
                      onChange={(v) => change("status", v)}
                      error={errors.status}
                    />
                    {form.testType === "TOEFL" && (
                      <SelectField
                        label="TOEFL Score Scale"
                        name="english.scoreScale"
                        value={form.scoreScale}
                        options={{
                          TOEFL_IBT_120: "0–120 (original scale)",
                          TOEFL_IBT_6: "1–6 (half-point scale)",
                        }}
                        onChange={(v) => change("scoreScale", v)}
                        error={errors.scoreScale}
                      />
                    )}{" "}
                    {field("reference", "Test Reference (optional)")}
                    {field("testedAt", "Test Date (optional)", "date")}
                  </>
                )}
              </>
            ) : (
              <>
                <SelectField
                  label="Study Level"
                  name="qualifications.level"
                  value={form.level}
                  options={LEVELS}
                  onChange={(v) => change("level", v)}
                  error={errors.level}
                />
                {form.level && !LEVELS[form.level] && (
                  <p className="text-sm">
                    Preserved legacy level: {form.level}. Select a supported
                    level only when confirmed.
                  </p>
                )}
                {field("institution", "Institution Name")}
                <LocationSelect
                  label="Institution’s Country"
                  name="qualifications.countryCode"
                  value={form.countryCode}
                  displayValue={form.country}
                  onChange={(c) =>
                    setForm({ ...form, countryCode: c.value, country: c.label })
                  }
                  error={errors.countryCode}
                />
                {field(
                  "result",
                  "Grade / GPA / CGPA",
                  "text",
                  "Original letter or subject grades may be entered without a GPA scale.",
                )}
                <SelectField
                  label="Grade Out Of"
                  name="qualifications.gradingScale"
                  value={form.gradingScale}
                  options={GRADES}
                  placeholder="Unselected / original grade"
                  onChange={(v) => change("gradingScale", v)}
                  error={errors.gradingScale}
                />
                {form.gradingScale && !GRADES[form.gradingScale] && (
                  <p className="text-sm">
                    Preserved legacy scale: {form.gradingScale}
                  </p>
                )}
                {field("completionYear", "Completion Year", "text")}
              </>
            )}
          </div>
          {normal && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {["listening", "reading", "writing", "speaking"].map((k) => (
                <Field
                  key={k}
                  label={`${k[0].toUpperCase() + k.slice(1)} (optional)`}
                  name={`english.componentScores.${k}`}
                  value={form.componentScores?.[k]}
                  onChange={(v) =>
                    change("componentScores", {
                      ...form.componentScores,
                      [k]: v,
                    })
                  }
                  error={errors[`componentScores.${k}`]}
                />
              ))}
            </div>
          )}
          {english && !normal && (
            <p className="text-sm text-muted-foreground">
              {form.testType === "MOI"
                ? "Upload the MOI document in Documents & Review after adding this record."
                : "No test details or English document are required for None / Not Available."}
            </p>
          )}
          {normal && form.status === "PENDING" && (
            <p className="text-sm text-muted-foreground">
              Unknown scores and dates may remain blank while the result is
              pending.
            </p>
          )}
          {(!english || form.testType !== "NONE") &&
            documents.some(
              (d) =>
                d.isActive &&
                (english
                  ? d.type === ENGLISH_TYPES[form.testType] &&
                    (!d.englishAttemptId || d.englishAttemptId === form.id)
                  : ACADEMIC_TYPES.includes(d.type)),
            ) && (
              <fieldset className="rounded border p-3">
                <legend className="text-sm">Link existing evidence</legend>
                {documents
                  .filter(
                    (d) =>
                      d.isActive &&
                      (english
                        ? d.type === ENGLISH_TYPES[form.testType] &&
                          (!d.englishAttemptId ||
                            d.englishAttemptId === form.id)
                        : ACADEMIC_TYPES.includes(d.type)),
                  )
                  .map((d) => (
                    <label
                      className="flex items-start gap-2 py-1 text-sm"
                      key={d.id}
                    >
                      <input
                        type="checkbox"
                        checked={(form.documentIds || []).includes(d.id)}
                        onChange={(e) =>
                          change(
                            "documentIds",
                            e.target.checked
                              ? [...(form.documentIds || []), d.id]
                              : (form.documentIds || []).filter(
                                  (id) => id !== d.id,
                                ),
                          )
                        }
                      />
                      {d.title || d.originalName}
                    </label>
                  ))}
              </fieldset>
            )}
          <div className="flex gap-2">
            <Button disabled={busy} loading={busy} onClick={save}>
              {busy ? "Saving…" : form.id ? "Save Record" : "Add Record"}
            </Button>
            <Button
              disabled={busy}
              variant="ghost"
              onClick={() => setForm(null)}
            >
              Cancel
            </Button>
          </div>
        </section>
      )}
      {message && (
        <p
          role="status"
          className={`rounded border p-3 text-sm ${Object.keys(errors).length ? "text-destructive" : ""}`}
        >
          {message}
        </p>
      )}
    </div>
  );
}
