import { LoadingState } from "../ui/loading";
import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { revenueAPI } from '../../api/endpoints';
import { Button } from '../ui/button';
import { toast } from '../ui/toast';
import { money, label } from '../../lib/revenue';
import { useModal } from '../../hooks/useModal';

function Tile({ label: text, value, tone }) {
  return (
    <div className="rounded-lg border border-border bg-muted/20 p-3">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{text}</p>
      <p className={`mt-1 text-sm font-bold ${tone || ''}`}>{value}</p>
    </div>
  );
}

export default function EarnerProfileDrawer({ type, id, isAdmin, onClose }) {
  const modal = useModal({ onClose, label: 'Earner profile' });
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    revenueAPI.earnerProfile(type, id).then((res) => setProfile(res.data.data)).catch(() => toast.error('Unable to load profile')).finally(() => setLoading(false));
  }, [type, id]);

  return (
    <div {...modal} className="fixed inset-0 z-[90] flex justify-end bg-black/60 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-lg flex-col overflow-auto border-l border-border bg-background shadow-2xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-border bg-background/95 px-5 py-4">
          <div><p className="font-semibold">{profile?.name || 'Earnings Profile'}</p><p className="text-xs text-muted-foreground">{profile?.role}{profile?.category ? ` · ${label(profile.category)}` : ''}</p></div>
          <Button variant="ghost" size="sm" aria-label="Close panel" onClick={onClose}><X className="h-4 w-4" /></Button>
        </div>
        {loading ? (
          <LoadingState label="Loading earnings profile…" variant="form" className="p-5" />
        ) : !profile ? (
          <div role="alert" className="space-y-3 p-5"><p className="text-sm text-muted-foreground">This earnings profile could not be loaded. Close this panel and try again.</p><Button variant="outline" onClick={onClose}>Close panel</Button></div>
        ) : (
          <div className="space-y-5 p-5">
            <div className="grid grid-cols-2 gap-2.5">
              <Tile label="Assigned Students" value={profile.assignedStudents} />
              <Tile label="Applications" value={profile.applications} />
              <Tile label="Paid Students" value={profile.paidStudents} />
              <Tile label="Revenue Generated" value={money(profile.revenueGenerated)} tone="text-primary" />
              <Tile label="Total Earnings" value={money(profile.totalEarnings)} />
              <Tile label="Paid Earnings" value={money(profile.paidEarnings)} tone="text-emerald-600" />
              <Tile label="Pending Earnings" value={money(profile.pendingEarnings)} tone="text-amber-600" />
              <Tile label="This Month" value={money(profile.thisMonthEarnings)} />
              <Tile label="Lifetime Earnings" value={money(profile.lifetimeEarnings)} tone="text-primary" />
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Transactions</p>
              {!profile.transactions?.length ? (
                <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">No transactions yet.</p>
              ) : (
                <div className="space-y-2">
                  {profile.transactions.map((tx) => (
                    <div key={tx.id} className="rounded-lg border border-border p-3 text-xs">
                      <div className="flex justify-between font-medium"><span>{tx.student?.fullName || '—'}</span><span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] text-primary">{label(tx.status)}</span></div>
                      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-muted-foreground">
                        <span>{tx.university?.name || '—'}</span>
                        <span>{label(tx.paymentCategory)}</span>
                        <span>{new Date(tx.paymentDate).toLocaleDateString()}</span>
                      </div>
                      <div className="mt-1.5 flex justify-between">
                        <span>Payment: <b className="text-foreground">{money(tx.amountReceived, tx.currency)}</b></span>
                        {isAdmin && <span>Company Revenue: <b className="text-primary">{money(tx.grossRevenue, tx.currency)}</b></span>}
                        <span>My Earning: <b className="text-amber-600">{money(tx.agentCommission ?? tx.staffIncentive, tx.currency)}</b></span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
