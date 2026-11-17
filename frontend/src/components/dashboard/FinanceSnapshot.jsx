import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { DollarSign, TrendingUp, ArrowRight, CreditCard, CheckCircle2, Clock } from 'lucide-react';
import { Skeleton } from '../ui/loading';
import { cn } from '../../lib/utils';
import { isNegative, money } from '../../lib/financeFormat';
import { financeDate } from '../../lib/financeDashboard';
import { analyticsAPI } from '../../api/endpoints';
import { useScopedQuery } from '../../hooks/useScopedQuery';
import { useAuthStore } from '../../store/authStore';

export default function FinanceSnapshot({ state: externalState, role: externalRole }) {
  const user = useAuthStore((s) => s.user);
  const role = externalRole || user?.role;
  const identity = `${user?.tenantId}:${user?.id}`;

  const fetchFinance = useCallback(
    (signal) => analyticsAPI.financeSnapshot({ signal }).then((res) => res.data.data),
    []
  );
  const internalQuery = useScopedQuery(`finance-snapshot:${identity}`, fetchFinance, { cache: true });

  const state = externalState || internalQuery;
  const { data, error, loading, updating, reload } = state;

  // Only show for roles with finance access
  if (!['TENANT_ADMIN', 'SUPER_ADMIN'].includes(role)) {
    return null;
  }

  return (
    <section
      aria-labelledby="finance-heading"
      data-testid="finance-snapshot"
      className="relative overflow-hidden rounded-2xl border border-border bg-card shadow-card transition-all"
    >
      {/* 135-degree brand gradient top accent bar */}
      <div className="h-1 w-full [background:var(--brand-gradient)]" aria-hidden="true" />

      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-border/60 px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="finance-heading" className="text-base font-semibold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary dark:bg-primary/20 dark:text-indigo-300">
                <DollarSign size={16} aria-hidden="true" />
              </span>
              Finance snapshot
            </h2>
            {data?.asOf && (
              <span className="rounded-full bg-muted/80 px-2.5 py-0.5 text-xs font-medium text-muted-foreground border border-border/50">
                As of {financeDate(data.asOf)}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground leading-normal">
            All-time company earnings and university commissions outstanding as of the date above.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {updating && (
            <span role="status" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <TrendingUp size={13} className="animate-spin motion-reduce:animate-none text-primary" aria-hidden="true" />
              Updating…
            </span>
          )}
          <Link
            to="/finance"
            className="link-target inline-flex items-center gap-1 text-xs font-semibold text-primary transition-colors hover:underline dark:text-indigo-300"
          >
            Full dashboard <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>
      </header>

      {/* Error state */}
      {error && !data ? (
        <div className="p-5">
          <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive flex items-center justify-between">
            <span>Could not load finance data. Check your network or permissions.</span>
            <button
              onClick={reload}
              disabled={loading}
              className="ml-3 font-semibold underline hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded px-1.5 py-0.5"
            >
              Retry
            </button>
          </div>
        </div>
      ) : !data ? (
        /* Loading skeleton */
        <div role="status" aria-label="Loading finance snapshot" className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-5">
          {[0, 1, 2].map((col) => (
            <div key={col} className="rounded-2xl border border-border/60 p-6 space-y-3">
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-28 max-w-full" />
                <Skeleton className="h-11 w-11 rounded-xl" />
              </div>
              <Skeleton className="mt-4 h-8 w-40 max-w-full" />
              <Skeleton className="mt-2 h-3 w-32 max-w-full" />
            </div>
          ))}
        </div>
      ) : (
        <>
          {error && (
            <div className="border-b border-border/60 p-3 bg-amber-500/10">
              <div role="alert" className="text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between px-2">
                <span>Could not refresh finance data. Showing the last successful snapshot.</span>
                <button
                  onClick={reload}
                  disabled={loading}
                  className="font-semibold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded px-1"
                >
                  Retry
                </button>
              </div>
            </div>
          )}

          {/* 3 Glowing Statement KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 sm:p-5">
            {/* Metric 1: Earned revenue (Navy/Blue) */}
            <div className="group relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-card transition-all bg-gradient-to-br from-indigo-500/15 to-card hover:-translate-y-0.5 hover:shadow-premium hover:border-primary/40">
              {/* Glossy top edge highlight */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent dark:via-white/10" />
              {/* Colored ambient glow blob */}
              <div className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full blur-2xl transition-opacity opacity-70 group-hover:opacity-100 bg-indigo-500/25" />

              {/* Icon chip absolute in top right */}
              <div className="pointer-events-none absolute right-6 top-6 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-400 to-indigo-600 text-white shadow-lg shadow-indigo-500/40 ring-1 ring-white/20">
                <CreditCard className="h-5 w-5 drop-shadow-sm" />
              </div>

              <div>
                <span className="text-sm font-medium text-muted-foreground">
                  Earned revenue
                </span>
                <div className="financial-value mt-3 text-3xl font-bold tracking-tight text-foreground break-words pr-14">
                  {data.companyRevenue != null ? money(data.companyRevenue, data.currency) : '—'}
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Realized company revenue</span>
                <Link to="/finance?tab=overview" className="font-semibold text-primary hover:underline dark:text-indigo-300">
                  Breakdown →
                </Link>
              </div>
            </div>

            {/* Metric 2: Net operating profit (Emerald Green) */}
            <div className="group relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-card transition-all bg-gradient-to-br from-emerald-500/15 to-card hover:-translate-y-0.5 hover:shadow-premium hover:border-emerald-500/40">
              {/* Glossy top edge highlight */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent dark:via-white/10" />
              {/* Colored ambient glow blob */}
              <div className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full blur-2xl transition-opacity opacity-70 group-hover:opacity-100 bg-emerald-500/25" />

              {/* Icon chip absolute in top right */}
              <div className="pointer-events-none absolute right-6 top-6 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-lg shadow-emerald-500/40 ring-1 ring-white/20">
                <CheckCircle2 className="h-5 w-5 drop-shadow-sm" />
              </div>

              <div>
                <span className="text-sm font-medium text-muted-foreground">
                  Net operating profit
                </span>
                <div
                  className={cn(
                    'financial-value mt-3 text-3xl font-bold tracking-tight break-words pr-14',
                    data.netOperatingProfit != null && isNegative(data.netOperatingProfit)
                      ? 'text-destructive'
                      : 'text-emerald-500 dark:text-emerald-400'
                  )}
                >
                  {data.netOperatingProfit != null ? money(data.netOperatingProfit, data.currency) : '—'}
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Net of all operating costs</span>
                <span className={cn('font-semibold', data.netOperatingProfit != null && isNegative(data.netOperatingProfit) ? 'text-destructive' : 'text-emerald-600 dark:text-emerald-400')}>
                  {data.netOperatingProfit != null && isNegative(data.netOperatingProfit) ? 'Deficit' : 'Profitable'}
                </span>
              </div>
            </div>

            {/* Metric 3: Outstanding university commissions (Amber Orange) */}
            <div className="group relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-card transition-all bg-gradient-to-br from-amber-500/15 to-card hover:-translate-y-0.5 hover:shadow-premium hover:border-amber-500/40">
              {/* Glossy top edge highlight */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent dark:via-white/10" />
              {/* Colored ambient glow blob */}
              <div className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full blur-2xl transition-opacity opacity-70 group-hover:opacity-100 bg-amber-500/25" />

              {/* Icon chip absolute in top right */}
              <div className="pointer-events-none absolute right-6 top-6 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg shadow-amber-500/40 ring-1 ring-white/20">
                <Clock className="h-5 w-5 drop-shadow-sm" />
              </div>

              <div>
                <span className="text-sm font-medium text-muted-foreground">
                  Outstanding university commissions
                </span>
                <div className="financial-value mt-3 text-3xl font-bold tracking-tight text-foreground break-words pr-14">
                  {data.commissionReceivable != null ? money(data.commissionReceivable, data.currency) : '—'}
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Claims pending collection</span>
                <Link to="/finance?tab=claims" className="font-semibold text-primary hover:underline dark:text-indigo-300">
                  Claims →
                </Link>
              </div>
            </div>
          </div>

          {/* Statement Footer */}
          <div className="border-t border-border/60 bg-muted/20 px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-muted-foreground">
              Direct student university payments and company operating expenses are tracked in the ledger.
            </span>
            <Link to="/finance" className="font-semibold text-primary hover:underline dark:text-indigo-300 inline-flex items-center gap-1">
              Open Finance Statement & Ledger <ArrowRight size={12} aria-hidden="true" />
            </Link>
          </div>
        </>
      )}
    </section>
  );
}
