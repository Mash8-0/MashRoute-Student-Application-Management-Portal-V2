import { useEffect, useState } from 'react';
import { DollarSign, TrendingUp, Receipt, ShieldCheck, Wallet, AlertCircle } from 'lucide-react';
import api from '../../api/axios';
import { useAuthStore } from '../../store/authStore';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Spinner } from '../ui/loading';

function formatAmount(amount, currency = 'MYR') {
  const num = typeof amount === 'number' ? amount : parseFloat(amount || 0);
  if (isNaN(num)) return `${currency} 0.00`;
  return `${currency} ${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function StudentFinanceCard({ student, applications = [] }) {
  const user = useAuthStore((state) => state.user);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [metrics, setMetrics] = useState({
    commission: '0.00',
    earnings: '0.00',
    expenses: '0.00',
    netClaimable: '0.00',
    currency: 'MYR',
    hasRecords: false,
  });

  useEffect(() => {
    let active = true;
    const fetchFinance = async () => {
      if (!student?.id) return;
      setLoading(true);
      setError('');
      try {
        const appIds = new Set((applications || []).map((a) => a.id));
        if (student.applications) {
          student.applications.forEach((a) => appIds.add(a.id));
        }

        let totalCommission = 0;
        let totalEarnings = 0;
        let totalExpenses = 0;
        let netClaimable = 0;
        let primaryCurrency = 'MYR';
        let foundRecords = false;

        // 1. Try to fetch ledger workspace (works for admin & authorized staff)
        try {
          const ledgerRes = await api.get('/finance/ledger/workspace');
          const data = ledgerRes.data?.data;
          if (data) {
            // Components (Commissions / Revenue recognition)
            const comps = (data.components || []).filter(
              (c) => appIds.has(c.applicationId) || c.studentId === student.id
            );
            comps.forEach((c) => {
              foundRecords = true;
              if (c.currency) primaryCurrency = c.currency;
              const expected = parseFloat(c.expectedAmount || c.unbilledAmount || 0);
              const unbilled = parseFloat(c.unbilledAmount || 0);
              const receivable = parseFloat(c.receivableAmount || 0);
              totalCommission += expected;
              totalEarnings += receivable;
              if (c.claimEligible) {
                netClaimable += unbilled;
              }
            });

            // Student expenses
            const exps = (data.expenses || []).filter(
              (e) => appIds.has(e.applicationId) || e.studentId === student.id
            );
            exps.forEach((e) => {
              foundRecords = true;
              if (e.currency) primaryCurrency = e.currency;
              const amt = parseFloat(e.amount || 0);
              totalExpenses += amt;
            });
          }
        } catch {
          // Fall back gracefully if ledger endpoint is restricted for this user role
        }

        // 2. Try to fetch agent commissions if applicable
        try {
          const endpoint = user?.role === 'REGISTERED_AGENT' ? '/agent-commissions/mine' : '/agent-commissions';
          const commRes = await api.get(endpoint, { params: { limit: 100 } });
          const rows = commRes.data?.data || [];
          const studentComms = rows.filter(
            (r) => r.studentId === student.id || appIds.has(r.applicationId)
          );
          studentComms.forEach((c) => {
            foundRecords = true;
            if (c.currency) primaryCurrency = c.currency;
            const amt = parseFloat(c.agentCommission || c.grossCommission || 0);
            if (totalCommission === 0) totalCommission += amt;
            if (c.status === 'ELIGIBLE' && netClaimable === 0) {
              netClaimable += amt;
            }
          });
        } catch {
          // Ignore if commissions endpoint fails
        }

        // 3. Try to fetch revenue entries for this student
        try {
          const revRes = await api.get('/revenue/entries', {
            params: { search: student.fullName, limit: 50 },
          });
          const entries = revRes.data?.data || [];
          const studentEntries = entries.filter((e) => e.studentId === student.id);
          studentEntries.forEach((e) => {
            foundRecords = true;
            if (e.currency) primaryCurrency = e.currency;
            const net = parseFloat(e.netRevenue || e.companyRevenue || 0);
            const otherExp = parseFloat(e.otherExpense || 0);
            if (totalEarnings === 0 && net > 0) totalEarnings += net;
            if (totalExpenses === 0 && otherExp > 0) totalExpenses += otherExp;
          });
        } catch {
          // Ignore if revenue entries fail
        }

        if (active) {
          setMetrics({
            commission: totalCommission.toFixed(2),
            earnings: totalEarnings.toFixed(2),
            expenses: totalExpenses.toFixed(2),
            netClaimable: Math.max(0, netClaimable).toFixed(2),
            currency: primaryCurrency,
            hasRecords: foundRecords,
          });
        }
      } catch (err) {
        if (active) {
          setError('Could not load financial metrics for this student.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchFinance();
    return () => {
      active = false;
    };
  }, [student?.id, applications, user?.role, student?.applications, student?.fullName]);

  return (
    <Card
      role="region"
      aria-label="Student financial summary"
      className="border-border bg-card shadow-card overflow-hidden"
    >
      <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-border/50 bg-muted/20">
        <CardTitle className="text-sm font-semibold flex items-center gap-2 text-foreground">
          <Wallet className="h-4 w-4 text-primary" aria-hidden="true" />
          Student Finance & Commissions
        </CardTitle>
        {loading && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Spinner className="h-3 w-3 text-primary" />
            <span>Calculating balances…</span>
          </div>
        )}
      </CardHeader>
      <CardContent className="p-4 sm:p-5">
        {error ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground p-2">
            <AlertCircle className="h-4 w-4 text-amber-500" />
            <span>{error}</span>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {/* 1. Commission */}
            <div className="rounded-lg border border-border bg-background p-3.5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Commission</span>
                <TrendingUp className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              </div>
              <p className="mt-2 text-lg sm:text-xl font-bold tabular-nums tracking-tight text-foreground">
                {loading ? (
                  <span className="skeleton-line block h-6 w-24" />
                ) : (
                  formatAmount(metrics.commission, metrics.currency)
                )}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">Total contract/expected</p>
            </div>

            {/* 2. Earnings */}
            <div className="rounded-lg border border-border bg-background p-3.5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Earnings</span>
                <DollarSign className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              </div>
              <p className="mt-2 text-lg sm:text-xl font-bold tabular-nums tracking-tight text-foreground">
                {loading ? (
                  <span className="skeleton-line block h-6 w-24" />
                ) : (
                  formatAmount(metrics.earnings, metrics.currency)
                )}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">Recognized company earnings</p>
            </div>

            {/* 3. Student Expenses */}
            <div className="rounded-lg border border-border bg-background p-3.5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Student Expenses</span>
                <Receipt className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              </div>
              <p className="mt-2 text-lg sm:text-xl font-bold tabular-nums tracking-tight text-foreground">
                {loading ? (
                  <span className="skeleton-line block h-6 w-24" />
                ) : (
                  formatAmount(metrics.expenses, metrics.currency)
                )}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">Incurred student direct costs</p>
            </div>

            {/* 4. Net Claimable Balance */}
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-3.5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-primary dark:text-indigo-300">
                  Net Claimable
                </span>
                <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              </div>
              <p className="mt-2 text-lg sm:text-xl font-bold tabular-nums tracking-tight text-primary dark:text-indigo-300">
                {loading ? (
                  <span className="skeleton-line block h-6 w-24" />
                ) : (
                  formatAmount(metrics.netClaimable, metrics.currency)
                )}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">Available claimable balance</p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
