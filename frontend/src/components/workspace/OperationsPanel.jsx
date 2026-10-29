import { useState } from "react";
import api from "../../api/axios";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
export default function OperationsPanel({ application, documents, onSaved }) {
  const [kind, setKind] = useState("emgs-submission"),
    [form, setForm] = useState({
      reference: "",
      source: "EMGS portal",
      submittedAt: new Date().toISOString().slice(0, 10),
      evidenceDocumentId: "",
    }),
    [error, setError] = useState("");
  const save = async () => {
    try {
      await api.post(`/workspace/applications/${application.id}/${kind}`, form);
      setError("");
      onSaved?.();
    } catch (e) {
      setError(e.response?.data?.message || "Unable to record confirmation");
    }
  };
  return (
    <details>
      <summary className="cursor-pointer font-medium">
        EMGS submission and university registration
      </summary>
      <div className="mt-3 space-y-3 rounded border p-4">
        {application.emgsSubmission && (
          <p className="text-sm">
            EMGS submission recorded · {application.emgsSubmission.reference} ·{" "}
            {application.emgsSubmission.submittedAt}
          </p>
        )}
        {application.registrationRecord && (
          <p className="text-sm">
            Registration confirmed · {application.registrationRecord.reference}
          </p>
        )}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            Action
            <select
              className="w-full rounded border bg-background p-2"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
            >
              <option value="emgs-submission">
                Record actual EMGS submission
              </option>
              <option value="registration">
                Confirm university registration
              </option>
            </select>
          </label>
          <label className="text-sm">
            Confirmation reference
            <Input
              value={form.reference}
              onChange={(e) => setForm({ ...form, reference: e.target.value })}
            />
          </label>
          {kind === "emgs-submission" && (
            <>
              <label className="text-sm">
                Source / channel
                <Input
                  value={form.source}
                  onChange={(e) => setForm({ ...form, source: e.target.value })}
                />
              </label>
              <label className="text-sm">
                Submission date
                <Input
                  type="date"
                  value={form.submittedAt}
                  onChange={(e) =>
                    setForm({ ...form, submittedAt: e.target.value })
                  }
                />
              </label>
            </>
          )}
          <label className="text-sm">
            Evidence
            <select
              className="w-full rounded border bg-background p-2"
              value={form.evidenceDocumentId}
              onChange={(e) =>
                setForm({ ...form, evidenceDocumentId: e.target.value })
              }
            >
              <option value="">Select application evidence</option>
              {documents
                .filter((d) => d.applicationId === application.id)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.originalName}
                  </option>
                ))}
            </select>
          </label>
          <Button onClick={save}>Record confirmation</Button>
        </div>
      </div>
    </details>
  );
}
