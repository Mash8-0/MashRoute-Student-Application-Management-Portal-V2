import { LoadingState } from "../../components/ui/loading";
import { useEffect, useState } from "react";
import api from "../../api/axios";
import { Button } from "../../components/ui/button";
import { useAuthStore } from "../../store/authStore";
export default function Communications() {
  const [rows, setRows] = useState([]),
    [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(""),
    [consents, setConsents] = useState([]),
    [error, setError] = useState(""),
    [mode, setMode] = useState("PORTAL");
  const admin = ["TENANT_ADMIN", "SUPER_ADMIN"].includes(
    useAuthStore((s) => s.user?.role),
  );
  const load = () => {
    setLoading(true);
    Promise.all([
      api.get("/communications/history"),
      api.get("/communications/consent"),
      admin ? api.get("/communications/settings") : Promise.resolve(null),
    ])
      .then(([history, consent, settings]) => {
        setRows(history.data.data);
        setConsents(consent.data.data);
        if (settings) setMode(settings.data.data.notificationMode || "PORTAL");
        setError("");
      })
      .catch(() =>
        setError("Could not load notification preferences and history"),
      )
      .finally(() => setLoading(false));
  };
  useEffect(load, [admin]);
  const preference = async (channel, optOut) => {
    if (saving) return;
    setSaving(`${channel}-${optOut}`);
    try {
      await api.put("/communications/consent", { channel, optOut });
      load();
    } catch (e) {
      setError(e.response?.data?.message || "Could not save preference");
    } finally {
      setSaving("");
    }
  };
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Communications</h1>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {loading && (
        <LoadingState
          label="Loading notification preferences…"
          variant="form"
        />
      )}
      <div className="rounded-lg border p-4" hidden={loading}>
        <h2 className="mb-3 font-semibold">My notification preferences</h2>
        {["EMAIL", "WHATSAPP"].map((channel) => (
          <div className="mb-3 flex flex-wrap items-center gap-3" key={channel}>
            <span>
              {channel} ·{" "}
              {consents.find((c) => c.channel === channel && !c.optedOutAt)
                ? "Consented"
                : "Not consented"}
            </span>
            <Button
              variant="outline"
              disabled={!!saving || loading}
              loading={saving === `${channel}-false`}
              onClick={() => preference(channel, false)}
            >
              Consent to application updates
            </Button>
            <Button
              variant="outline"
              disabled={!!saving || loading}
              loading={saving === `${channel}-true`}
              onClick={() => preference(channel, true)}
            >
              Opt out
            </Button>
          </div>
        ))}
      </div>
      {admin && !loading && (
        <label className="block rounded-lg border p-4">
          Tenant delivery channels
          <select
            className="ml-3 rounded border bg-background p-2"
            value={mode}
            onChange={async (e) => {
              const value = e.target.value;
              try {
                await api.put("/communications/settings", {
                  notificationMode: value,
                });
                setMode(value);
              } catch {
                setError("Could not save delivery settings");
              }
            }}
          >
            {[
              ["PORTAL", "Portal only"],
              ["PORTAL_EMAIL", "Portal and email"],
              ["PORTAL_WHATSAPP", "Portal and WhatsApp"],
              ["WHATSAPP_EMAIL_FALLBACK", "WhatsApp with email fallback"],
            ].map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <p className="mt-2 text-sm text-muted-foreground">
            External delivery requires recipient consent and configured provider
            accounts. Accepted means the provider accepted the request; delivery
            is confirmed separately.
          </p>
        </label>
      )}
      <div className="space-y-2" hidden={loading}>
        <h2 className="font-semibold">Notification history</h2>
        {rows.length ? (
          rows.map((r) => (
            <div key={r.id} className="rounded border p-3 text-sm">
              {r.channel} · {r.status} ·{" "}
              {new Date(r.createdAt).toLocaleString()}
              {r.lastError && <p>{r.lastError.replaceAll("_", " ")}</p>}
            </div>
          ))
        ) : (
          <p>No notification deliveries recorded.</p>
        )}
      </div>
    </div>
  );
}
