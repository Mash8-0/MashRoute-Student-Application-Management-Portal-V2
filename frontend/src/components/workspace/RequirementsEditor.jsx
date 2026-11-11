import { useEffect, useState } from "react";
import api from "../../api/axios";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
const label = (value) =>
  value
    .replace("profile.", "")
    .replaceAll("_", " ")
    .replace(/([A-Z])/g, " $1");
export default function RequirementsEditor({ application, current, onSaved }) {
  const [options, setOptions] = useState({
    profileFields: [],
    documentTypes: [],
  });
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    title: "Admissions requirements",
    profileFields: ["fullName", "passportNumber", "nationality"],
    documentTypes: ["PASSPORT"],
    qualificationRequired: true,
    englishRequired: false,
    requireIntake: true,
    allowPendingResults: false,
    allowPendingEnglish: false,
    academicLevels: [],
    reviewRequirements: [],
    deadline: "",
    feeConditions: {
      emgsPaymentTiming: "BEFORE_SUBMISSION",
      tuitionBeforeArrival: true,
    },
  });
  useEffect(() => {
    api
      .get("/workspace/requirement-options")
      .then((r) => setOptions(r.data.data))
      .catch(() => setError("Could not load checklist options"));
  }, []);
  const select = (key, value) =>
    setForm((s) => ({
      ...s,
      [key]: s[key].includes(value)
        ? s[key].filter((v) => v !== value)
        : [...s[key], value],
    }));
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await api.post("/workspace/requirements", {
        universityId: application.universityId,
        campusId: application.campusId,
        programmeId: application.programmeId,
        intakeId: application.intakeId,
        title: form.title,
        rules: form,
      });
      await onSaved?.();
    } catch (e) {
      setError(e.response?.data?.message || "Could not save requirements");
    } finally {
      setBusy(false);
    }
  };
  return (
    <details>
      <summary className="cursor-pointer text-sm font-medium text-primary">
        University checklist settings
      </summary>
      <div className="mt-3 space-y-4 rounded border p-4">
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        {current && (
          <Button
            variant="outline"
            className="h-auto min-h-10 max-w-full whitespace-normal py-2 text-left"
            onClick={() =>
              setForm({
                ...form,
                ...current.rules,
                title: current.title,
                feeConditions: {
                  ...form.feeConditions,
                  ...current.rules.feeConditions,
                },
              })
            }
          >
            Use selected version as a starting point
          </Button>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            Checklist title
            <Input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </label>
          <label className="text-sm">
            Submission deadline
            <Input
              type="date"
              value={form.deadline || ""}
              onChange={(e) => setForm({ ...form, deadline: e.target.value })}
            />
          </label>
        </div>
        {["profileFields", "documentTypes"].map((key) => (
          <fieldset key={key}>
            <legend className="mb-2 font-medium">
              {key === "profileFields"
                ? "Required profile information"
                : "Required documents"}
            </legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {options[key].map((value) => (
                <label className="text-sm" key={value}>
                  <input
                    type="checkbox"
                    checked={form[key].includes(value)}
                    onChange={() => select(key, value)}
                  />{" "}
                  {label(value)}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ["qualificationRequired", "Academic qualification required"],
            ["englishRequired", "English qualification required"],
            ["requireIntake", "Configured intake required"],
            [
              "allowPendingResults",
              "Allow pending academic results for review",
            ],
            ["allowPendingEnglish", "Allow pending English results for review"],
          ].map(([key, title]) => (
            <label className="text-sm" key={key}>
              <input
                type="checkbox"
                checked={!!form[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
              />{" "}
              {title}
            </label>
          ))}
          {[
            ["academicMinimum", "Minimum academic result"],
            [
              "academicGradingScale",
              "Academic grading scale (for example 4.00)",
            ],
            ["englishMinimum", "Minimum English overall score"],
          ].map(([key, title]) => (
            <label className="text-sm" key={key}>
              {title}
              <Input
                value={form[key] || ""}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              />
            </label>
          ))}
          <label className="text-sm">
            Required admissions assessment
            <Input
              value={form.reviewRequirements.join("; ")}
              onChange={(e) =>
                setForm({
                  ...form,
                  reviewRequirements: e.target.value ? [e.target.value] : [],
                })
              }
              placeholder="For example, confirm course prerequisites"
            />
          </label>
          <label className="text-sm">
            EMGS payment timing
            <select
              className="mt-1 w-full rounded border bg-background p-2"
              value={form.feeConditions.emgsPaymentTiming}
              onChange={(e) =>
                setForm({
                  ...form,
                  feeConditions: {
                    ...form.feeConditions,
                    emgsPaymentTiming: e.target.value,
                  },
                })
              }
            >
              <option value="BEFORE_SUBMISSION">Before EMGS submission</option>
              <option value="BEFORE_ARRIVAL">Before arrival</option>
              <option value="AFTER_ARRIVAL">
                After arrival, with finance follow-up
              </option>
            </select>
          </label>
          <label className="text-sm">
            <input
              type="checkbox"
              checked={form.feeConditions.tuitionBeforeArrival}
              onChange={(e) =>
                setForm({
                  ...form,
                  feeConditions: {
                    ...form.feeConditions,
                    tuitionBeforeArrival: e.target.checked,
                  },
                })
              }
            />{" "}
            Tuition verification required before arrival
          </label>
        </div>
        <p className="text-xs text-muted-foreground">
          Saving creates a new version for this university, campus, programme
          and intake. Select that version on the application to use it. Score
          exceptions require a recorded admissions assessment.
        </p>
        <Button variant="outline" disabled={busy} onClick={save}>
          {busy ? "Saving…" : "Save new checklist"}
        </Button>
      </div>
    </details>
  );
}
