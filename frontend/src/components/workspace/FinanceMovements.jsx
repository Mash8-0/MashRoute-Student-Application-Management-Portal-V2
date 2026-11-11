import { LoadingState } from "../ui/loading";
import { useEffect, useState } from "react";
import api from "../../api/axios";
import StudentEvidencePicker from "../common/StudentEvidencePicker";
import FinanceApprovalRequest, { needsSecondApproval } from './FinanceApprovalRequest';
import { Button } from "../ui/button";
import { Input } from "../ui/input";
export default function FinanceMovements({ settlements = false, onChanged }) {
  const [rows, setRows] = useState([]),
    [loading, setLoading] = useState(true),
    [apps, setApps] = useState([]),
    [earnings, setEarnings] = useState([]),
    [accounts, setAccounts] = useState([]),
    [search, setSearch] = useState(""),
    [error, setError] = useState(""),
    [review, setReview] = useState(null),
    [form, setForm] = useState({
      kind: settlements ? "UNIVERSITY_SETTLEMENT" : "EXPENSE",
      currency: "MYR",
      occurredAt: new Date().toISOString().slice(0, 10),
    });
  const load = () => {
    setLoading(true);
    api
      .get("/finance/movements")
      .then((r) => setRows(r.data.data))
      .catch(() => setError("Could not load transactions"))
      .finally(() => setLoading(false));
    api
      .get("/finance/entitlements")
      .then((r) => setEarnings(r.data.data))
      .catch(() => {});
    api.get('/finance/ledger/workspace')
      .then(response => setAccounts(response.data.data.accounts || []))
      .catch(() => setError('Could not load cash accounts. Refresh transactions before recording a payment.'));
  };
  useEffect(load, []);
  useEffect(() => {
    const t = setTimeout(
      () =>
        api
          .get("/applications", { params: { search, limit: 30 } })
          .then((r) => setApps(r.data.data))
          .catch(() => {}),
      250,
    );
    return () => clearTimeout(t);
  }, [search]);
  const app = apps.find((a) => a.id === form.applicationId);

  const upload = async (file) => {
    if (!file) return;
    try {
      const body = new FormData();
      body.append("file", file);
      const r = await api.post("/finance/evidence", body, { headers: { "Content-Type": "multipart/form-data" } });
      setForm({
        ...form,
        evidenceDocumentId: r.data.data.id,
        evidenceName: r.data.data.originalName,
      });
      setError("");
    } catch (e) {
      setError(e.response?.data?.message || "Evidence upload failed");
    }
  };
  const save = async () => {
    try {
      await api.post("/finance/movements", form);
      setError("");
      load();
      onChanged?.();
    } catch (e) {
      if (needsSecondApproval(e)) {
        setReview({ kind: 'POST_LEGACY_MOVEMENT', payload: { ...form }, label: `${form.kind.replaceAll('_', ' ')} · ${form.amount} ${form.currency}` });
        return;
      }
      setError(
        e.response?.data?.message || "Transaction could not be recorded",
      );
    }
  };
  return (
    <div className="space-y-4">
      {review && <FinanceApprovalRequest key={JSON.stringify(review)} request={review} onClose={() => setReview(null)} onSubmitted={load} />}
      {loading && <LoadingState label="Loading transactions…" variant={rows.length ? "inline" : "list"} />}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <details>
        <summary className="cursor-pointer font-semibold">
          Record a verified transaction
        </summary>
        <div className="grid gap-3 rounded border p-4 sm:grid-cols-2">
          <label className="text-sm">
            Transaction type
            <select
              className="w-full rounded border bg-background p-2"
              value={form.kind}
              onChange={(e) => setForm({ ...form, kind: e.target.value })}
            >
              {[
                "UNIVERSITY_SETTLEMENT",
                "COMPANY_INCOME_RECEIPT",
                "EXPENSE",
                "REFUND",
                "COMMISSION_PAYOUT",
                "INCENTIVE_PAYOUT",
                "COMMISSION_PAYOUT_REVERSAL",
                "INCENTIVE_PAYOUT_REVERSAL",
                "EARNED_UNIVERSITY_COMMISSION",
                "STUDENT_FUNDS_REFUND",
                "REVERSAL",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Related application (optional for company expenses)
            <Input
              placeholder="Search student or reference"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className="w-full rounded border bg-background p-2"
              value={form.applicationId || ""}
              onChange={(e) =>
                setForm({
                  ...form,
                  applicationId: e.target.value,
                  evidenceDocumentId: "",
                  evidenceName: "",
                })
              }
            >
              <option value="">No application</option>
              {apps.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.student?.fullName} · {a.referenceNo}
                </option>
              ))}
            </select>
          </label>
          {form.kind === "REVERSAL" && (
            <label className="text-sm">
              Original transaction
              <select
                className="w-full rounded border bg-background p-2"
                value={form.reversesMovementId || ""}
                onChange={(e) => {
                  const row = rows.find((r) => r.id === e.target.value);
                  setForm({
                    ...form,
                    reversesMovementId: row?.id,
                    amount: row?.amount,
                    currency: row?.currency,
                    applicationId: row?.applicationId || "",
                  });
                }}
              >
                <option value="">Select original transaction</option>
                {rows
                  .filter(
                    (r) => r.kind !== "REVERSAL" && !r.kind.includes("PAYOUT"),
                  )
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.reference} · {r.amount} {r.currency} · {r.kind}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {form.kind.includes("PAYOUT") && (
            <label className="text-sm">
              Entitlement
              <select
                className="w-full rounded border bg-background p-2"
                value={form.entitlementId || ""}
                onChange={(e) => {
                  const row = earnings.find((r) => r.id === e.target.value);
                  setForm({
                    ...form,
                    entitlementId: row?.id || "",
                    amount: row?.amount || "",
                    currency: row?.currency || "MYR",
                    applicationId: row?.applicationId || "",
                  });
                }}
              >
                <option value="">Choose entitlement</option>
                {earnings
                  .filter(
                    (r) =>
                      r.status ===
                      (form.kind.endsWith("REVERSAL") ? "PAID" : "SCHEDULED"),
                  )
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.recipientType} · {r.amount} {r.currency} ·{" "}
                      {r.eligibilityMilestone}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {["amount", "currency", "reference", "reason", "occurredAt"].map(
            (k) => (
              <label className="text-sm" key={k}>
                {k.replace(/([A-Z])/g, " $1")}
                <Input
                  value={form[k] || ""}
                  type={k === "occurredAt" ? "date" : "text"}
                  onChange={(e) => setForm({ ...form, [k]: e.target.value, ...(k === 'currency' ? { accountId: '' } : {}) })}
                />
              </label>
            ),
          )}
          {!form.kind.includes('REVERSAL') && <label className="text-sm">Bank / cash account
            <select className="w-full rounded border bg-background p-2" value={form.accountId || ''} onChange={event => setForm({ ...form, accountId: event.target.value })}>
              <option value="">Choose account</option>
              {accounts.filter(account => account.active !== false && account.currency === form.currency).map(account => <option key={account.id} value={account.id}>{account.name} · {account.currency}</option>)}
            </select>
          </label>}
          <StudentEvidencePicker
            studentId={app?.studentId}
            label="Use existing student evidence"
            value={form.evidenceDocumentId}
            onChange={evidenceDocumentId => setForm({ ...form, evidenceDocumentId, evidenceName: '' })}
          />
          <label className="text-sm">
            Upload transaction evidence
            <input
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              className="block w-full"
              onChange={(e) => upload(e.target.files?.[0])}
            />
            {form.evidenceName && <span>{form.evidenceName}</span>}
          </label>
          <Button disabled={!form.evidenceDocumentId} onClick={save}>
            Record verified transaction
          </Button>
        </div>
      </details>
      {rows
        .filter((r) => !settlements || r.kind === "UNIVERSITY_SETTLEMENT")
        .map((r) => (
          <div key={r.id} className="rounded border p-3">
            <strong>
              {r.kind.replaceAll("_", " ")} · {r.amount} {r.currency}
            </strong>
            <p className="text-sm">
              {r.reference} · {new Date(r.occurredAt).toLocaleDateString()}
            </p>
            <p className="text-sm text-muted-foreground">{r.reason}</p>
          </div>
        ))}
    </div>
  );
}
