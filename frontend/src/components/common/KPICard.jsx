import { motion, useReducedMotion } from "framer-motion";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { Skeleton } from "../ui/loading";
import { cn } from "../../lib/utils";

// Status accents stay on icons; every number is immediately visible on a solid surface.
const COLORS = {
  blue: 'bg-primary/10 text-primary',
  navy: 'bg-primary/10 text-primary',
  purple: 'bg-primary/10 text-primary',
  green: 'bg-success/10 text-success',
  orange: 'bg-warning/10 text-warning',
  red: 'bg-destructive/10 text-destructive',
};

export default function KPICard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  trendValue,
  color = "blue",
  loading,
  onClick,
}) {
  const reducedMotion = useReducedMotion();
  const c = COLORS[color] || COLORS.blue;

  const TrendIcon =
    trend === "up" ? TrendingUp : trend === "down" ? TrendingDown : Minus;
  const trendColor =
    trend === "up"
      ? "text-success"
      : trend === "down"
        ? "text-destructive"
        : "text-muted-foreground";

  if (loading) {
    return (
      <div
        role="status"
        aria-label={`Loading ${title}`}
        className="rounded-2xl border border-border bg-card p-6 shadow-card"
      >
        <div className="flex items-center justify-between">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-11 w-11 rounded-xl" />
        </div>
        <Skeleton className="mt-4 h-8 w-20" />
        <Skeleton className="mt-2 h-3 w-32" />
      </div>
    );
  }

  return (
    <motion.div
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.24 }}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick(e);
              }
            }
          : undefined
      }
      className={cn(
        "group relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-card transition-all",

        onClick &&
          "cursor-pointer motion-reduce:transform-none hover:-translate-y-1 hover:shadow-premium hover:border-primary/30 focus:outline-none focus:ring-2 focus:ring-ring",
      )}
    >
      <div className="relative flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{title}</p>
        {Icon && (
          <div
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
              c,
            )}
          >
            <Icon className="h-5 w-5 drop-shadow-sm" />
          </div>
        )}
      </div>

      <div className="relative mt-3">
        <p className="financial-value text-2xl font-bold tracking-tight text-foreground">
          {value}
        </p>
        {(subtitle || trendValue) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {trendValue && (
              <span
                className={cn(
                  "flex items-center gap-0.5 text-xs font-semibold",
                  trendColor,
                )}
              >
                <TrendIcon className="h-3.5 w-3.5" />
                {trendValue}
              </span>
            )}
            {subtitle && (
              <span className={cn("text-xs font-medium text-muted-foreground")}>
                {subtitle}
              </span>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
}
