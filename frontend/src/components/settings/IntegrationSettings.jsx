import { useCallback, useState } from 'react';
import api from '../../api/axios';
import { useAuthStore } from '../../store/authStore';
import { useScopedQuery } from '../../hooks/useScopedQuery';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { LoadingState } from '../ui/loading';
export default function IntegrationSettings() {
  const user = useAuthStore(s => s.user);
  return <IntegrationSettingsWorkspace key={`${user?.tenantId}:${user?.id}`} />;
}
function IntegrationSettingsWorkspace() {
  const user = useAuthStore(s => s.user);
  const fetchDiagnostics = useCallback(async signal => (await api.get('/integrations', { signal })).data.data, []);
  const { data, setData, loading, error: loadError, reload: load } = useScopedQuery(
    JSON.stringify([user?.id, user?.tenantId]), fetchDiagnostics,
  );
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(''),
    [preview, setPreview] = useState(null),
    [to, setTo] = useState(''),
    [result, setResult] = useState('');
  const run = async (name, path, body = {}) => {
    if (busy) return;
    setBusy(name);
    setError('');
    try {
      const r = await api.post(path, body);
      setResult(r.data.data.message || r.data.data.status || 'Check completed');
      await load();
    } catch (e) {
      setError(e.response?.data?.message || 'Check failed');
    } finally {
      setBusy('');
    }
  };
  if (!data)
    return (
      <div className="space-y-3">
        {loading && <LoadingState label="Checking integration settings…" variant="cards" rows={2} />}
        {loadError && <div role="alert" className="space-y-3">
          <p className="text-destructive">{loadError.response?.data?.message || 'Diagnostics unavailable'}</p>
          <Button variant="outline" onClick={load}>Retry diagnostics</Button>
        </div>}
      </div>
    );
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold">Email & private storage</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Connection checks, delivery preferences and files waiting to sync.
        </p>
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {loadError && <div role="alert" className="space-y-2">
        <p className="text-destructive">{loadError.response?.data?.message || 'Could not refresh diagnostics. Showing the last successful check.'}</p>
        <Button variant="outline" disabled={loading} onClick={load}>Retry diagnostics</Button>
      </div>}
      {result && (
        <p role="status" className="rounded-lg border p-3 text-sm">
          {result}
        </p>
      )}
      {['resend', 'drive'].map((provider) => (
        <section
          key={provider}
          className="rounded-xl border bg-card p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-4">
            <h3 className="font-semibold">
              {provider === 'resend' ? 'Resend email' : 'Google Drive'}
            </h3>
            <span className="rounded-full bg-muted px-3 py-1 text-xs">
              {data[provider].connectivity.status.replaceAll('_', ' ')}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            {data[provider].connectivity.message}
          </p>
          <div className="flex flex-wrap gap-2">
            {Object.entries(data[provider].configured).map(([key, value]) => (
              <span key={key} className="rounded border px-2 py-1 text-xs">
                {key.replace(/([A-Z])/g, ' $1')}: {value ? 'Yes' : 'No'}
              </span>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Last successful check:{' '}
            {data[provider].connectivity.lastSuccessfulAt
              ? new Date(
                  data[provider].connectivity.lastSuccessfulAt,
                ).toLocaleString()
              : 'Not checked'}
          </p>
          {data.platformOperator && (
            <Button
              variant="outline"
              disabled={!!busy}
              onClick={() =>
                run(provider, `/integrations/check/${provider.toUpperCase()}`)
              }
            >
              {busy === provider ? 'Checking…' : 'Check connection'}
            </Button>
          )}
          {provider === 'drive' && (
            <>
              <p className="text-sm text-muted-foreground">
                Files saved locally stay private and available while Drive sync
                is pending.
              </p>
              <ul className="text-sm">
                {data.drive.storage.map((r) => (
                  <li key={r.provider + r.syncStatus}>
                    {r.provider} · {r.syncStatus} · {r._count} files
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      ))}
      <section className="rounded-xl border p-5 space-y-4">
        <h3 className="font-semibold">Delivery preferences</h3>
        <p className="text-sm text-muted-foreground">
          Outbound sending:{' '}
          {data.resend.outboundEnabled ? 'Enabled' : 'Disabled'} · Worker:{' '}
          {data.resend.workerEnabled ? 'Enabled' : 'Disabled'}. A verified
          sender, allowed channel and recipient consent are also required.
        </p>
        <label className="block text-sm">
          Delivery channel
          <select
            className="mt-2 w-full rounded-lg border bg-background p-3"
            value={data.resend.channelMode}
            onChange={(e) =>
              setData({
                ...data,
                resend: { ...data.resend, channelMode: e.target.value },
              })
            }
          >
            {[
              'PORTAL',
              'PORTAL_EMAIL',
              'PORTAL_WHATSAPP',
              'WHATSAPP_EMAIL_FALLBACK',
            ].map((v) => (
              <option key={v} value={v}>
                {v.replaceAll('_', ' + ')}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Replies go to
          <select
            className="mt-2 w-full rounded-lg border bg-background p-3"
            value={data.resend.replyToPolicy}
            onChange={(e) =>
              setData({
                ...data,
                resend: { ...data.resend, replyToPolicy: e.target.value },
              })
            }
          >
            {['RESPONSIBLE_STAFF', 'SOURCE_AGENT', 'TENANT_ADMIN'].map((v) => (
              <option key={v} value={v}>
                {v.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
        </label>
        <Button
          disabled={!!busy}
          onClick={async () => {
            setBusy('policy');
            try {
              await api.patch('/integrations/policy', {
                notificationMode: data.resend.channelMode,
                replyToPolicy: data.resend.replyToPolicy,
              });
              setResult('Preferences saved');
            } catch (e) {
              setError(e.response?.data?.message || 'Select a tenant first');
            } finally {
              setBusy('');
            }
          }}
        >
          Save preferences
        </Button>
      </section>
      <Button
        variant="outline"
        onClick={async () => {
          try { setPreview((await api.get('/integrations/email-preview')).data.data); }
          catch (e) { setError(e.response?.data?.message || 'Email preview could not load'); }
        }}
      >
        Preview email
      </Button>
      {preview && (
        <iframe
          title="Synthetic email preview"
          sandbox=""
          srcDoc={preview.html}
          className="h-80 w-full rounded-xl border bg-white"
        />
      )}
      {data.platformOperator && (
        <section className="rounded-xl border p-5 space-y-3">
          <h3 className="font-semibold">Send a controlled test</h3>
          <p className="text-sm text-muted-foreground">
            Only this address receives the synthetic test. Provider acceptance
            is separate from delivery.
          </p>
          <Input
            type="email"
            aria-label="Test recipient"
            placeholder="Operator-selected email address"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
          <Button
            disabled={!!busy || !to || !data.resend.outboundEnabled}
            onClick={() =>
              run('test', '/integrations/test-email', {
                to,
                operationId: crypto.randomUUID(),
              })
            }
          >
            Send test email
          </Button>
        </section>
      )}
    </div>
  );
}
