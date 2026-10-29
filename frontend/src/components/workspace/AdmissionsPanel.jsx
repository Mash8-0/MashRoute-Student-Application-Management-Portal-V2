import { useEffect, useState } from "react";
import api from "../../api/axios";
import { useAuthStore } from "../../store/authStore";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import ApplicationEvidenceUpload from "./ApplicationEvidenceUpload";
import OperationsPanel from "./OperationsPanel";
import TasksPanel from "./TasksPanel";
import RequirementsEditor from "./RequirementsEditor";
const transitions = {
  DRAFT: ["INTERNAL_REVIEW", "WITHDRAWN"],
  ACTION_REQUIRED: ["INTERNAL_REVIEW", "WITHDRAWN"],
  INTERNAL_REVIEW: ["ACTION_REQUIRED", "READY_TO_SUBMIT", "WITHDRAWN"],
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
const label = (value) =>
  value
    ?.replaceAll("_", " ")
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());
const dateInput = () => new Date().toISOString().slice(0, 16);
export default function AdmissionsPanel({ applicationId, onChange }) {
  const [data, setData] = useState(null),
    [education, setEducation] = useState(null),
    [choices, setChoices] = useState([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [selection, setSelection] = useState({
    qualificationIds: [],
    englishAttemptIds: [],
    requirementVersionId: "",
  });
  const [action, setAction] = useState({
    stage: "",
    reason: "",
    channel: "University portal",
    reference: "",
    submittedAt: dateInput(),
    evidenceDocumentId: "",
    declaration: "",
  });
  const admin = ["TENANT_ADMIN", "SUPER_ADMIN"].includes(
    useAuthStore((s) => s.user?.role),
  );
  const load = async () => {
    try {
      const r = await api.get(`/workspace/applications/${applicationId}`);
      const d = r.data.data;
      setData(d);
      setSelection({
        qualificationIds: d.application.qualificationIds || [],
        englishAttemptIds: d.application.englishAttemptIds || [],
        requirementVersionId: d.application.requirementVersionId || "",
      });
      const e = await api.get(`/workspace/students/${d.application.studentId}`);
      setEducation(e.data.data);
      if (d.application.universityId) {
        const c = await api.get(
          `/workspace/requirements/${d.application.universityId}`,
          {
            params: {
              campusId: d.application.campusId,
              programmeId: d.application.programmeId,
              intakeId: d.application.intakeId,
            },
          },
        );
        setChoices(c.data.data);
      }
    } catch (e) {
      setError(e.response?.data?.message || "Admissions could not load");
    }
  };
  useEffect(() => {
    load();
  }, [applicationId]);
  const run = async (fn) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      await load();
      onChange?.();
    } catch (e) {
      setError(e.response?.data?.message || "Action failed");
    } finally {
      setBusy(false);
    }
  };
  const download = async (version) => {
    const r = await api.get(
      `/workspace/applications/${applicationId}/${version ? `versions/${version}/pack` : "pack"}`,
      {
        responseType: "blob",
      },
    );
    const u = URL.createObjectURL(r.data);
    const a = document.createElement("a");
    a.href = u;
    a.download = `${data.application.referenceNo}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  };
  if (!data)
    return (
      <Card>
        <CardContent className="pt-6">
          {error || "Loading admissions…"}
        </CardContent>
      </Card>
    );
  const editable = ["DRAFT", "ACTION_REQUIRED"].includes(
    data.application.admissionStage,
  );
  const toggle = (key, id) =>
    setSelection((s) => ({
      ...s,
      [key]: s[key].includes(id)
        ? s[key].filter((v) => v !== id)
        : [...s[key], id],
    }));
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Admissions · {label(data.application.admissionStage)}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        {error && (
          <p
            role="alert"
            className="rounded border border-destructive p-3 text-destructive"
          >
            {error}
          </p>
        )}
        <div className="rounded-lg bg-muted/40 p-4">
          <strong>{label(data.readiness.state)}</strong>
          {[...data.readiness.missing, ...data.readiness.review].map((m, i) => (
            <p className="mt-1 text-sm" key={i}>
              {m}
            </p>
          ))}
        </div>
        {editable && (
          <>
            <label className="block text-sm">
              Requirements version
              <select
                className="mt-1 w-full rounded border bg-background p-2"
                value={selection.requirementVersionId}
                onChange={(e) =>
                  setSelection({
                    ...selection,
                    requirementVersionId: e.target.value,
                  })
                }
              >
                <option value="">Choose configured requirements</option>
                {choices.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} · v{r.version} ·{" "}
                    {new Date(r.createdAt).toLocaleDateString()}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">
                  Qualifications used
                </legend>
                {education?.qualifications.map((q) => (
                  <label className="mb-2 block text-sm" key={q.id}>
                    <input
                      type="checkbox"
                      checked={selection.qualificationIds.includes(q.id)}
                      onChange={() => toggle("qualificationIds", q.id)}
                    />{" "}
                    {q.name} · {q.status}
                  </label>
                ))}
              </fieldset>
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">
                  English records used
                </legend>
                {education?.englishAttempts.map((q) => (
                  <label className="mb-2 block text-sm" key={q.id}>
                    <input
                      type="checkbox"
                      checked={selection.englishAttemptIds.includes(q.id)}
                      onChange={() => toggle("englishAttemptIds", q.id)}
                    />{" "}
                    {q.testType} · {q.overallScore || q.status}
                  </label>
                ))}
              </fieldset>
            </div>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                run(() =>
                  api.put(
                    `/workspace/applications/${applicationId}/selections`,
                    {
                      ...selection,
                      version: data.application.admissionVersion,
                    },
                  ),
                )
              }
            >
              Save selections
            </Button>
          </>
        )}
        {admin && (
          <RequirementsEditor
            application={data.application}
            current={data.requirements}
            onSaved={load}
          />
        )}
        {admin && (
          <details>
            <summary className="cursor-pointer text-sm font-medium">
              Review documents for this application
            </summary>
            <div className="mt-3 space-y-2">
              {data.documents.map((d) => (
                <div
                  key={d.id}
                  className="flex flex-wrap items-center gap-2 rounded border p-3"
                >
                  <span className="flex-1 text-sm">
                    {label(d.type)} · version {d.version} ·{" "}
                    {data.reviews.find((r) => r.documentId === d.id)?.status ||
                      "Awaiting review"}
                  </span>
                  {["ACCEPTED", "REJECTED"].map((status) => (
                    <Button
                      key={status}
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        const reason =
                          status === "REJECTED"
                            ? window.prompt("Explain the correction required")
                            : "";
                        if (status === "REJECTED" && !reason) return;
                        run(() =>
                          api.post(
                            `/workspace/applications/${applicationId}/reviews`,
                            { documentId: d.id, status, reason },
                          ),
                        );
                      }}
                    >
                      {label(status)}
                    </Button>
                  ))}
                </div>
              ))}
            </div>
          </details>
        )}
        <div className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
          <label className="text-sm">
            Next action
            <select
              className="mt-1 w-full rounded border bg-background p-2"
              value={action.stage}
              onChange={(e) => setAction({ ...action, stage: e.target.value })}
            >
              <option value="">Choose action</option>
              {(transitions[data.application.admissionStage] || [])
                .filter(
                  (s) =>
                    admin ||
                    [
                      "INTERNAL_REVIEW",
                      "WITHDRAWN",
                      "DEFERRED",
                      "OFFER_ACCEPTED",
                      "OFFER_DECLINED",
                      "DRAFT",
                    ].includes(s),
                )
                .map((s) => (
                  <option key={s} value={s}>
                    {s === "SUBMITTED_TO_UNIVERSITY"
                      ? "Record university submission"
                      : label(s)}
                  </option>
                ))}
            </select>
          </label>
          <label className="text-sm">
            Reason / admissions assessment
            <Input
              value={action.reason}
              onChange={(e) => setAction({ ...action, reason: e.target.value })}
            />
          </label>
          {[
            "SUBMITTED_TO_UNIVERSITY",
            "CONDITIONAL_OFFER",
            "FULL_OFFER_ISSUED",
          ].includes(action.stage) && (
            <>
              <label className="text-sm">
                University confirmation reference
                <Input
                  value={action.reference}
                  onChange={(e) =>
                    setAction({ ...action, reference: e.target.value })
                  }
                />
              </label>
              <label className="text-sm">
                Evidence document
                <select
                  className="mt-1 w-full rounded border bg-background p-2"
                  value={action.evidenceDocumentId}
                  onChange={(e) =>
                    setAction({ ...action, evidenceDocumentId: e.target.value })
                  }
                >
                  <option value="">Choose application evidence</option>
                  {data.documents
                    .filter((d) => d.applicationId === applicationId)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.originalName}
                      </option>
                    ))}
                </select>
              </label>
            </>
          )}
          {action.stage === "SUBMITTED_TO_UNIVERSITY" && (
            <>
              <label className="text-sm">
                Channel
                <Input
                  value={action.channel}
                  onChange={(e) =>
                    setAction({ ...action, channel: e.target.value })
                  }
                />
              </label>
              <label className="text-sm">
                Actual submission date
                <Input
                  type="datetime-local"
                  value={action.submittedAt}
                  onChange={(e) =>
                    setAction({ ...action, submittedAt: e.target.value })
                  }
                />
              </label>
              <label className="text-sm sm:col-span-2">
                <input
                  type="checkbox"
                  checked={!!action.declaration}
                  onChange={(e) =>
                    setAction({
                      ...action,
                      declaration: e.target.checked
                        ? "I confirm the student declaration and actual university submission with the attached evidence."
                        : "",
                    })
                  }
                />{" "}
                Confirm the student declaration and actual submission using the
                selected evidence.
              </label>
            </>
          )}
          {action.stage === "CONDITIONAL_OFFER" && (
            <>
              <label className="text-sm">
                Offer condition
                <Input
                  value={action.condition || ""}
                  onChange={(e) =>
                    setAction({ ...action, condition: e.target.value })
                  }
                />
              </label>
              <label className="text-sm">
                Condition due date
                <Input
                  type="date"
                  value={action.dueAt || ""}
                  onChange={(e) =>
                    setAction({ ...action, dueAt: e.target.value })
                  }
                />
              </label>
            </>
          )}
          <Button
            disabled={busy || !action.stage}
            onClick={() =>
              run(() =>
                api.post(`/workspace/applications/${applicationId}/stage`, {
                  ...action,
                  version: data.application.admissionVersion,
                  conditions:
                    action.stage === "CONDITIONAL_OFFER"
                      ? [{ description: action.condition, dueAt: action.dueAt }]
                      : undefined,
                }),
              )
            }
          >
            {busy ? "Saving…" : "Record action"}
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => run(() => download())}
          >
            Export application pack
          </Button>
        </div>
        <details>
          <summary className="cursor-pointer text-sm font-medium">
            Upload application evidence
          </summary>
          <ApplicationEvidenceUpload
            studentId={data.student.id}
            applicationId={applicationId}
            onSaved={load}
          />
        </details>
        <details>
          <summary className="cursor-pointer text-sm font-medium">
            Submission history · {data.versions.length}
          </summary>
          {data.versions.map((v) => (
            <div className="mt-2 rounded border p-3 text-sm" key={v.id}>
              Version {v.version} · {v.channel} · {v.reference} ·{" "}
              {new Date(v.submittedAt).toLocaleString()}
              <Button
                variant="outline"
                size="sm"
                onClick={() => run(() => download(v.version))}
              >
                Download this version
              </Button>
              <details>
                <summary className="cursor-pointer mt-2">
                  View preserved submission
                </summary>
                <pre className="max-h-80 overflow-auto whitespace-pre-wrap text-xs">
                  {JSON.stringify(v.snapshot, null, 2)}
                </pre>
              </details>
            </div>
          ))}
        </details>
        {admin && (
          <OperationsPanel
            application={data.application}
            documents={data.documents}
            onSaved={load}
          />
        )}
        <TasksPanel applicationId={applicationId} />
      </CardContent>
    </Card>
  );
}
