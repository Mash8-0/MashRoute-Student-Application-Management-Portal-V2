import { useEffect, useState } from "react";
import { cn } from "../../lib/utils";

export function Spinner({ className, ...props }) {
  return (
    <span
      className={cn("ui-spinner", className)}
      aria-hidden="true"
      {...props}
    />
  );
}

export function Skeleton({ className, ...props }) {
  return (
    <div
      className={cn("ui-skeleton", className)}
      aria-hidden="true"
      {...props}
    />
  );
}

/** Keep the expected page shape visible while real data is on its way. */
export function LoadingState({
  label = "Loading…",
  variant = "list",
  rows = 4,
  className,
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("ui-loading-state", className)}
    >
      <div className="ui-loading-caption">
        <RocketLoader />
        <span>{label}</span>
        <span className="ui-loading-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </div>
      <div aria-hidden="true">
        {variant === "inline" ? null : variant === "form" ? (
          <div className="ui-loading-form">
            <div className="mb-7 flex items-center gap-4">
              <Skeleton className="h-12 w-12 rounded-xl" />
              <div className="flex-1 space-y-3">
                <Skeleton className="h-5 w-2/5" />
                <Skeleton className="h-3 w-3/5" />
              </div>
            </div>
            <div className="grid gap-6 sm:grid-cols-2">
              {Array.from({ length: rows + (rows % 2) }, (_, i) => (
                <div key={i} className="space-y-3">
                  <Skeleton className="h-3 w-1/3" />
                  <Skeleton className="h-11 w-full" />
                </div>
              ))}
            </div>
          </div>
        ) : variant === "cards" ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: rows }, (_, i) => (
              <div key={i} className="ui-loading-form space-y-4">
                <Skeleton className="h-10 w-10 rounded-xl" />
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-4/5" />
              </div>
            ))}
          </div>
        ) : variant === "chart" ? (
          <div className="ui-loading-chart">
            {[40, 60, 45, 75, 58, 90, 72, 95].map((height, i) => (
              <Skeleton
                key={i}
                className="flex-1 rounded-b-none"
                style={{ height: `${height}%` }}
              />
            ))}
          </div>
        ) : (
          <div className="ui-loading-list">
            {Array.from({ length: rows }, (_, i) => (
              <div key={i} className="flex items-center gap-4 p-4">
                <Skeleton className="h-10 w-10 shrink-0 rounded-lg" />
                <div className="flex-1 space-y-2.5">
                  <Skeleton className={i % 2 ? "h-3 w-1/2" : "h-3 w-2/3"} />
                  <Skeleton className="h-2.5 w-1/3" />
                </div>
                <Skeleton className="hidden h-6 w-16 rounded-full sm:block" />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function RocketLoader({ label, className, active = true, delay = 180 }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setVisible(active), active ? delay : 0); return () => clearTimeout(timer); }, [active, delay]);
  return <span className={cn("rocket-status", className)} role={label ? "status" : undefined} aria-live={label ? "polite" : undefined} style={{ opacity: visible ? 1 : 0 }}>
    <svg className="rocket-loader" width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true"><g className="rocket-body"><path d="M12 20C11 11 17 5 25 5c0 8-6 14-15 13" fill="currentColor" opacity=".18"/><path d="M12 20C11 11 17 5 25 5c0 8-6 14-15 13M12 14l-6 1-2 6 8-1m6 0-1 6-6 2 1-8" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/><circle cx="20" cy="10" r="2.5" stroke="currentColor" strokeWidth="1.6"/></g><path className="rocket-trail" d="m8 24-3 3m3-6-4 2m7 2-2 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>{label&&<span>{label}</span>}
  </span>;
}
export function LaunchProgress({ loaded, total, processing = false, label = 'Uploading…' }) {
  const measurable = Number.isFinite(total) && total > 0 && Number.isFinite(loaded);
  const percent = measurable ? Math.min(100, Math.floor(loaded / total * 100)) : null;
  return <div className="space-y-2" role="status" aria-live="polite"><RocketLoader label={processing ? 'Saved. Processing file…' : label}/>{!processing && measurable && <><progress className="w-full accent-primary" max="100" value={percent} aria-label="Upload progress"/><p className="text-xs text-muted-foreground">{percent}% uploaded</p></>}</div>;
}
