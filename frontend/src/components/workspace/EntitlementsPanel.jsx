import { LoadingState } from "../ui/loading";
import { useEffect, useState } from "react";
import api from "../../api/axios";
import StudentEvidencePicker from "../common/StudentEvidencePicker";
import FinanceApprovalRequest, { needsSecondApproval } from './FinanceApprovalRequest';
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { useConfirm } from '../ui/confirm';
const next = {
  NOT_ELIGIBLE: ["PENDING"],
  PENDING: ["ELIGIBLE", "ON_HOLD", "REJECTED"],
  ELIGIBLE: ["APPROVED", "ON_HOLD", "REJECTED"],
  APPROVED: ["SCHEDULED", "ON_HOLD"],
  SCHEDULED: ["PAID", "ON_HOLD"],
  ON_HOLD: ["ELIGIBLE", "REJECTED"],
  PAID: ["REVERSED"],
};
export default function EntitlementsPanel({onPay}) {
  const ask = useConfirm();
  const [rows, setRows] = useState([]),
    [loading, setLoading] = useState(true),
    [rules, setRules] = useState([]),
    [apps, setApps] = useState([]),
    [movements, setMovements] = useState([]),
    [search, setSearch] = useState(""),
    [error, setError] = useState(""),
    [review, setReview] = useState(null),
    [form, setForm] = useState({
      applicationId: "",
      ruleId: "",
      basisAmount: "",
      amount: "",
      bonusAmount: "0",
      evidenceDocumentId: "",
    }),
    [rule, setRule] = useState({
      recipientType: "AGENT",
      calculationType: "FIXED",
      basisName: "Approved university commission",
      rate: "",
      currency: "MYR",
      milestone: "OFFER_ACCEPTED",
    });
  const load = () => {
    setLoading(true);
    return     Promise.all([
      api.get("/finance/entitlements"),
      api.get("/finance/rules"),
      api.get("/finance/movements"),
    ])
      .then(([a, b, c]) => {
        setRows(a.data.data);
        setRules(b.data.data);
        setMovements(c.data.data);
      })
      .catch(() => setError("Could not load earnings"))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    const t = setTimeout(
      () =>
        api
          .get("/applications", { params: { search, limit: 30 } })
          .then((r) => setApps(r.data.data))
          .catch(() => setError("Could not search applications. Try again.")),
      250,
    );
    return () => clearTimeout(t);
  }, [search]);
  const app = apps.find((a) => a.id === form.applicationId);

  const run = async (fn, approvalRequest) => {
    try {
      await fn();
      setError("");
      await load();
    } catch (e) {
      if (approvalRequest && needsSecondApproval(e)) { setReview(approvalRequest); return; }
      setError(e.response?.data?.message || "Action failed");
    }
  };
  const change = async (row, status) => {
    const reason = await ask({ title: 'Record this change', description: 'Record the reason or confirmation evidence.', inputLabel: 'Reason or evidence', required: true, confirmLabel: 'Record' });
    if (!reason) return;
    const payout = movements.find(
      (m) =>
        m.entitlementId === row.id &&
        m.kind ===
          `${row.recipientType === "AGENT" ? "COMMISSION" : "INCENTIVE"}_PAYOUT${status === "REVERSED" ? "_REVERSAL" : ""}`,
    );
    const payload = {
        entitlementId: row.id,
        recipientType: row.recipientType,
        status,
        reason,
        payoutMovementId: payout?.id,
    };
    await run(() =>
      api.patch(`/finance/entitlements/${row.id}`, payload),
      { kind: 'CHANGE_ENTITLEMENT', payload, label: `${row.recipientType === 'AGENT' ? 'Agent commission' : 'Staff incentive'} · ${row.amount} ${row.currency} · ${status.replaceAll('_', ' ')}` },
    );
  };
  return (
    <div className="space-y-4">
      {review && <FinanceApprovalRequest key={JSON.stringify(review)} request={review} onClose={() => setReview(null)} onSubmitted={load} />}
      {loading && <LoadingState label="Loading commissions and incentives…" variant={rows.length ? "inline" : "list"} />}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <details>
        <summary className="cursor-pointer font-semibold">
          Create an entitlement or rule
        </summary>
        <div className="grid gap-3 rounded border p-4 sm:grid-cols-2">
          <label className="text-sm">
            Find application
            <Input value={search} onChange={(e) => setSearch(e.target.value)} />
            <select
              className="w-full rounded border bg-background p-2"
              value={form.applicationId}
              onChange={(e) =>
                setForm({ ...form, applicationId: e.target.value, evidenceDocumentId: "", ruleId: "" })
              }
            >
              <option value="">Select application</option>
              {apps.map((a) => (
                <option value={a.id} key={a.id}>
                  {a.student?.fullName} · {a.referenceNo}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Rule version
            <select
              className="w-full rounded border bg-background p-2"
              value={form.ruleId}
              onChange={(e) => setForm({ ...form, ruleId: e.target.value })}
            >
              <option value="">Choose rule</option>
              {rules
                .filter(
                  (r) =>
                    r.universityId === app?.universityId &&
                    (!r.programmeId || r.programmeId === app?.programmeId),
                )
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.recipientType} · {r.calculationType} · {r.rate} ·{" "}
                    {r.currency} · v{r.version} · {r.basisName}
                  </option>
                ))}
            </select>
          </label>
          {["basisAmount", "amount", "bonusAmount"].map((k) => (
            <label key={k} className="text-sm">
              {k === "amount"
                ? "Manual amount"
                : k === "basisAmount"
                  ? "Named calculation basis amount"
                  : "Optional bonus"}
              <Input
                value={form[k]}
                onChange={(e) => setForm({ ...form, [k]: e.target.value })}
              />
            </label>
          ))}
          <StudentEvidencePicker
            studentId={app?.studentId}
            label="Calculation evidence"
            value={form.evidenceDocumentId}
            onChange={evidenceDocumentId => setForm({ ...form, evidenceDocumentId })}
          />
          <Button
            disabled={!form.ruleId || !app}
            onClick={() => run(() => api.post("/finance/entitlements", form))}
          >
            Create pending entitlement
          </Button>
          <p className="text-sm text-muted-foreground">
            The recipient is the current source agent or assigned staff.
            Attribution is preserved when created.
          </p>
        </div>
        <details className="mt-3 rounded border p-4">
          <summary className="cursor-pointer">
            Maintain a rule for the selected university and programme
          </summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {[
              ["recipientType", ["AGENT", "STAFF"]],
              ["calculationType", ["FIXED", "PERCENTAGE", "MANUAL"]],
            ].map(([key, values]) => (
              <label key={key} className="text-sm">
                {key === "recipientType" ? "Recipient" : "Calculation"}
                <select
                  className="w-full rounded border bg-background p-2"
                  value={rule[key]}
                  onChange={(e) => setRule({ ...rule, [key]: e.target.value })}
                >
                  {values.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            ))}
            {["basisName", "rate", "currency", "milestone"].map((k) => (
              <label key={k} className="text-sm">
                {k.replace(/([A-Z])/g, " $1")}
                <Input
                  value={rule[k]}
                  onChange={(e) => setRule({ ...rule, [k]: e.target.value })}
                />
              </label>
            ))}
            <p className="text-xs text-muted-foreground">
              Milestone examples: OFFER_ACCEPTED, FULL_OFFER_ISSUED, EMGS_70,
              ARRIVAL_COMPLETED. A percentage uses the named basis amount
              recorded with evidence.
            </p>
            <Button
              disabled={!app}
              variant="outline"
              onClick={() =>
                run(() =>
                  api.post("/finance/rules", {
                    ...rule,
                    universityId: app.universityId,
                    programmeId: app.programmeId,
                  }),
                )
              }
            >
              Create rule version
            </Button>
          </div>
        </details>
      </details>
      {rows.map((r) => (
        <div className="rounded border p-4" key={r.id}>
          <strong>
            {r.recipientType === "AGENT"
              ? "Agent commission"
              : "Staff incentive"}{" "}
            · {r.amount} {r.currency}
          </strong>
          <p className="text-sm">
            {r.status} · {r.eligibilityMilestone || "Milestone not recorded"}
          </p>
          <p className="text-xs text-muted-foreground">
            {r.calculationSnapshot?.basisName || r.calculationSnapshot?.basis} ·{" "}
            {r.calculationSnapshot?.ruleVersion
              ? `Rule v${r.calculationSnapshot.ruleVersion}`
              : "Legacy entitlement"}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {onPay && ["APPROVED","SCHEDULED"].includes(r.status) && <Button size="sm" onClick={onPay}>Record payout in Expenses</Button>}
            {(next[r.status] || []).filter(s=>!["PAID","REVERSED"].includes(s)).map((s) => (
              <Button
                key={s}
                variant="outline"
                size="sm"
                onClick={() => change(r, s)}
              >
                {s.replaceAll("_", " ")}
              </Button>
            ))}
          </div>
        </div>
      ))}
      {!loading && !rows.length && <p>No commissions or incentives recorded.</p>}
      <p className="text-sm text-muted-foreground">
        Approved earnings appear in Expenses. Record partial or full payouts there; balances and paid status update from the recorded payments.
      </p>
    </div>
  );
}
