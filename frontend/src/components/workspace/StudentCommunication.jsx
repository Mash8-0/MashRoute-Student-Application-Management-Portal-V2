import { useCallback, useEffect, useState } from "react";
import api from "../../api/axios";
import StudentEvidencePicker from "../common/StudentEvidencePicker";
import { useScopedQuery } from "../../hooks/useScopedQuery";
import { useAuthStore } from "../../store/authStore";
import { LoadingState } from "../ui/loading";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
export default function StudentCommunication({ studentId }) {
  const [form, setForm] = useState({
      channel: "WHATSAPP",
      source: "",
      evidenceDocumentId: "",
      consentAt: new Date().toISOString().slice(0, 10),
    }),
    [error, setError] = useState("");
  const user = useAuthStore(s => s.user);
  const fetchHistory = useCallback(async signal => (await api.get(`/communications/students/${studentId}`, { signal })).data.data, [studentId]);
  const { data: loadedData, error: historyError, loading, reload: load } = useScopedQuery(
    JSON.stringify([user?.id, user?.tenantId, studentId]), fetchHistory, { enabled: !!studentId },
  );
  const data = loadedData || { consents: [], history: [] };
  useEffect(() => {
    setForm(previous => ({ ...previous, source: '', evidenceDocumentId: '' }));
  }, [studentId, user?.id, user?.tenantId]);
  const save = async (optOut) => {
    try {
      await api.put(`/communications/students/${studentId}/consent`, {
        ...form,
        optOut,
      });
      setError("");
      load();
    } catch (e) {
      setError(e.response?.data?.message || "Could not save consent");
    }
  };
  return (
    <div className="space-y-4">
      <h2 className="font-semibold">Student communication</h2>
      <p className="text-sm text-muted-foreground">
        Record explicit consent for the student’s current contact details.
        Internal notes stay within application records.
      </p>
      {loading && <LoadingState label="Loading communication history…" variant="inline" />}
      {historyError && <div role="alert" className="text-sm text-destructive">Could not load communication history. <Button variant="outline" size="sm" onClick={load}>Retry history</Button></div>}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {data.consents.map((c) => (
        <p key={c.id} className="text-sm">
          {c.channel} · {c.optedOutAt ? "Opted out" : "Consented"} ·{" "}
          {new Date(c.consentAt).toLocaleDateString()}
        </p>
      ))}
      <div className="grid gap-3 rounded border p-4 sm:grid-cols-2">
        <label className="text-sm">
          Channel
          <select
            className="w-full rounded border bg-background p-2"
            value={form.channel}
            onChange={(e) => setForm({ ...form, channel: e.target.value })}
          >
            <option>WHATSAPP</option>
            <option>EMAIL</option>
          </select>
        </label>
        <label className="text-sm">
          Consent date
          <Input
            type="date"
            value={form.consentAt}
            onChange={(e) => setForm({ ...form, consentAt: e.target.value })}
          />
        </label>
        <label className="text-sm">
          How consent was obtained
          <Input
            value={form.source}
            onChange={(e) => setForm({ ...form, source: e.target.value })}
          />
        </label>
        <StudentEvidencePicker
          studentId={studentId}
          value={form.evidenceDocumentId}
          placeholder="Choose consent evidence"
          onChange={evidenceDocumentId => setForm({ ...form, evidenceDocumentId })}
        />
        <Button onClick={() => save(false)}>Record consent</Button>
        <Button variant="outline" onClick={() => save(true)}>
          Record opt-out
        </Button>
      </div>
      <h3 className="font-semibold">Delivery history</h3>
      {data.history.length ? (
        data.history.map((r) => (
          <p key={r.id} className="rounded border p-3 text-sm">
            {r.channel} · {r.status} · {new Date(r.createdAt).toLocaleString()}
          </p>
        ))
      ) : (
        <p className="text-sm">{loading ? "Checking delivery history…" : historyError ? "Delivery history is unavailable." : "No external deliveries recorded."}</p>
      )}
    </div>
  );
}
