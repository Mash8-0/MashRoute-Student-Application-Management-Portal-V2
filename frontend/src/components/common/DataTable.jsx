import { motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, Inbox } from "lucide-react";
import { Skeleton, Spinner } from "../ui/loading";
import { Button } from "../ui/button";
import { cn } from "../../lib/utils";

export default function DataTable({
  columns,
  data,
  loading,
  pagination,
  onPageChange,
  emptyMessage = "No results found",
  onRowClick,
}) {
  const reducedMotion = useReducedMotion();

  return (
    <div className="rounded-xl border border-border bg-card shadow-card overflow-hidden">
      {loading && (
        <div
          role="status"
          className="flex items-center gap-2 border-b border-border px-4 py-3 text-xs text-muted-foreground"
        >
          <Spinner className="text-primary" />
          Loading records…
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm" aria-busy={loading || undefined}>
          <thead>
            <tr className="border-b border-border bg-muted/30">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={cn(
                    "whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground",
                    col.className,
                  )}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading ? (
              Array.from({ length: 5 }, (_, row) => (
                <tr key={row} aria-hidden="true">
                  {columns.map((col, i) => (
                    <td key={col.key} className="px-4 py-4">
                      <Skeleton
                        className={
                          i === 0
                            ? "h-5 w-28 max-w-full"
                            : i % 2
                              ? "h-4 w-20 max-w-full"
                              : "h-4 w-16 max-w-full"
                        }
                      />
                    </td>
                  ))}
                </tr>
              ))
            ) : data.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="py-16 text-center text-sm text-muted-foreground"
                >
                  <Inbox
                    className="mx-auto mb-3 h-8 w-8 text-muted-foreground/50"
                    aria-hidden="true"
                  />
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              data.map((row, i) => (
                <motion.tr
                  key={row.id || i}
                  initial={reducedMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{
                    duration: reducedMotion ? 0 : 0.18,
                    delay: reducedMotion ? 0 : Math.min(i, 5) * 0.025,
                  }}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn(
                    "group transition-colors hover:bg-muted/30",
                    onRowClick && "cursor-pointer",
                  )}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        "px-4 py-3 align-middle",
                        col.cellClassName,
                      )}
                    >
                      {col.render
                        ? col.render(row[col.key], row)
                        : (row[col.key] ?? "—")}
                    </td>
                  ))}
                </motion.tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-border px-4 py-3">
          <p className="text-xs text-muted-foreground">
            Page {pagination.page} of {pagination.totalPages} ·{" "}
            {pagination.total} total
          </p>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              onClick={() => onPageChange(pagination.page - 1)}
              disabled={loading || !pagination.hasPrevPage}
              aria-label="Previous page"
              className="h-7 w-7"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => onPageChange(pagination.page + 1)}
              disabled={loading || !pagination.hasNextPage}
              aria-label="Next page"
              className="h-7 w-7"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
