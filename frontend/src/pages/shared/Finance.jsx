import { LoadingState } from "../../components/ui/loading";
import { useEffect, useState } from "react";
import api from "../../api/axios";
import { useAuthStore } from "../../store/authStore";
import { Button } from "../../components/ui/button";
import SlidingTabIndicator from '../../components/ui/SlidingTabIndicator';
import PaymentAccountsSettings from "../../components/settings/PaymentAccountsSettings";
import AccountDocuments from "../../components/workspace/AccountDocuments";
import CompanyFinance from "../../components/workspace/CompanyFinance";
import EntitlementsPanel from "../../components/workspace/EntitlementsPanel";
import InvoicesPanel from "../../components/workspace/InvoicesPanel";
export default function Finance() {
  const user = useAuthStore(s => s.user);
  return <FinanceWorkspace key={`${user?.tenantId}:${user?.id}:${user?.role}`} />;
}
function FinanceWorkspace() {
  const [permissions, setPermissions] = useState([]);
  const [permissionError, setPermissionError] = useState('');
  const loadPermissions = () => api.get('/finance/ledger/permissions').then(response => { setPermissions(response.data.data); setPermissionError(''); }).catch(() => setPermissionError('Could not check delegated company finance access.'));
  useEffect(() => { loadPermissions(); }, []);
  const admin = ["TENANT_ADMIN", "SUPER_ADMIN"].includes(
    useAuthStore((s) => s.user?.role),
  );
  const [tab, setTab] = useState(admin ? "Overview" : "My earnings"),
    [data, setData] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [page, setPage] = useState(1);
  const load = () => {
    setLoading(true);
    api
      .get(admin ? "/finance/overview" : "/finance/mine", { params: { page } })
      .then((r) => setData(r.data.data))
      .catch((e) =>
        setError(e.response?.data?.message || "Finance unavailable"),
      )
      .finally(() => setLoading(false));
  };
  useEffect(load, [admin, page]);
  const companyAccess = admin || permissions.includes("READ");
  const tabs = admin
    ? ["Overview", "University commissions/claims", "Student payments", "Invoices/folios", "Expenses", "Agent/staff earnings", "Accounts/reconciliation", "Reports"]
    : companyAccess ? ["My earnings", "Overview", "University commissions/claims", "Expenses", "Accounts/reconciliation", "Reports"] : ["My earnings"];
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">{companyAccess ? "Finance" : "My earnings"}</h1>
        <p className="text-sm text-muted-foreground">{companyAccess ? "A clear view of earnings, cash and the next action." : "Your earnings, milestones and payment progress."}</p>
      </header>
      {!admin && (
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <span>
            Page {page} · {data?.total || 0} entitlements
          </span>
          <Button
            variant="outline"
            disabled={page * 20 >= (data?.total || 0)}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
      <nav aria-label="Finance sections" className="flex gap-2 overflow-x-auto border-b border-border pb-1">
        {tabs.map((t) => (
          <Button
            key={t}
            variant="ghost"
            className={`relative shrink-0 rounded-b-none ${tab === t ? 'text-primary' : 'text-muted-foreground'}`}
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
          >
            {t}
            {tab === t && <SlidingTabIndicator scope="finance-sections" />}
          </Button>
        ))}
      </nav>
      {permissionError && <div role="alert" className="text-sm text-destructive">{permissionError} <Button variant="link" onClick={loadPermissions}>Retry access check</Button></div>}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div key={tab} className="space-y-5">
        {loading && tab === "My earnings" && (
          <LoadingState
            label="Loading financial overview…"
            variant={data ? "inline" : "cards"}
            rows={3}
          />
        )}
        {tab === "My earnings" && (
          <>
            <div className="space-y-4">
              {data?.currencies.map((b) => (
                <div key={b.currency} className="rounded-xl border p-5">
                  <h2 className="mb-3 font-semibold">{b.currency}</h2>
                  <div className="grid gap-4 sm:grid-cols-3">
                    {Object.entries(b)
                      .filter(([k]) => k !== "currency")
                      .map(([k, v]) => (
                        <div key={k}>
                          <p className="text-xs capitalize text-muted-foreground">
                            {k.replace(/([A-Z])/g, " $1")}
                          </p>
                          <strong className="text-lg">
                            {v} {b.currency}
                          </strong>
                        </div>
                      ))}
                  </div>
                </div>
              ))}
            </div>
            {data?.policy && (
              <p className="text-sm text-muted-foreground">{data.policy}</p>
            )}
            {data?.legacyRecordsNeedingReconciliation > 0 && (
              <p className="rounded border p-3 text-sm">
                {data.legacyRecordsNeedingReconciliation} legacy posted records
                need reconciliation before inclusion in verified collections.
              </p>
            )}
            {data?.rows?.map((r) => (
              <div key={r.id} className="rounded border p-3">
                {r.amount} {r.currency} · {r.status} ·{" "}
                {r.eligibilityMilestone || "Milestone pending"}
              </div>
            ))}
          </>
        )}
        {tab === "Agent/staff earnings" && <EntitlementsPanel onPay={()=>setTab("Expenses")} />}
        {tab === "Invoices/folios" && <><AccountDocuments/><InvoicesPanel /></>}
        {tab === "Student payments" && <AccountDocuments/>}
        {admin && tab === "Accounts/reconciliation" && <PaymentAccountsSettings />}
        {companyAccess && ["Overview","University commissions/claims","Expenses","Accounts/reconciliation","Reports"].includes(tab) && <CompanyFinance key={tab} section={tab}/>}

      </div>
    </div>
  );
}
