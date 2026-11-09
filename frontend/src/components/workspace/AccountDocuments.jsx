import { useEffect, useState } from 'react';
import api from '../../api/axios';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { RocketLoader } from '../ui/loading';
export default function AccountDocuments() {
  const [apps, setApps] = useState([]),
    [application, setApplication] = useState(''),
    [currency, setCurrency] = useState('MYR'),
    [to, setTo] = useState(''),
    [folio, setFolio] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    api
      .get('/applications', { params: { limit: 100 } })
      .then((r) => setApps(r.data.data))
      .catch(() => setError('Applications could not load'));
  }, []);
  const view = async () => {
    setBusy(true);
    try {
      const r = await api.get(`/invoices/folio/application/${application}`, {
        params: { currency, to },
      });
      setFolio(r.data.data);
      setError('');
    } catch (e) {
      setError(e.response?.data?.message || 'Folio unavailable');
    } finally {
      setBusy(false);
    }
  };
  const download = async (format) => {
    setBusy(true);
    try {
      const r = await api.get(
          `/invoices/folio/application/${application}/download`,
          { params: { currency, to, format }, responseType: 'blob' },
        ),
        url = URL.createObjectURL(r.data),
        a = document.createElement('a');
      a.href = url;
      a.download = `student-folio.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError('Could not generate the folio');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="rounded-xl border bg-card p-5 space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Student account folio</h2>
        <p className="text-sm text-muted-foreground">
          Charges, verified payments and adjustments, including direct
          university settlements.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm">
          Application
          <select
            className="mt-2 w-full rounded-lg border bg-background p-2.5"
            value={application}
            onChange={(e) => {
              setApplication(e.target.value);
              setFolio(null);
            }}
          >
            <option value="">Choose application</option>
            {apps.map((a) => (
              <option key={a.id} value={a.id}>
                {a.referenceNo} · {a.student?.fullName}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Currency
          <select
            className="mt-2 w-full rounded-lg border bg-background p-2.5"
            value={currency}
            onChange={(e) => {
              setCurrency(e.target.value);
              setFolio(null);
            }}
          >
            <option>MYR</option>
            <option>BDT</option>
          </select>
        </label>
        <label className="text-sm">
          As of
          <Input
            type="date"
            className="mt-2"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setFolio(null);
            }}
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button disabled={!application || busy} onClick={view}>
          View folio
        </Button>
        <Button
          variant="outline"
          disabled={!application || busy}
          onClick={() => download('pdf')}
        >
          Download folio PDF
        </Button>
        <Button
          variant="outline"
          disabled={!application || busy}
          onClick={() => download('csv')}
        >
          Download folio CSV
        </Button>
        {busy && <RocketLoader label="Preparing account history…" />}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {folio && (
        <>
          <div className="flex justify-between">
            <span>
              Opening: {currency} {folio.openingBalance}
            </span>
            <strong>
              Closing: {currency} {folio.closingBalance}
            </strong>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  {['Date', 'Description', 'Charge', 'Payment', 'Balance'].map(
                    (h) => (
                      <th key={h} className="p-2">
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {folio.rows.map((r, i) => (
                  <tr key={i} className="border-t">
                    <td className="p-2">
                      {new Date(r.date).toLocaleDateString()}
                    </td>
                    <td className="p-2">{r.description}</td>
                    <td className="p-2">{r.debit}</td>
                    <td className="p-2">{r.credit}</td>
                    <td className="p-2">{r.balance}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">{folio.policy}</p>
        </>
      )}
    </section>
  );
}
