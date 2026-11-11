// Semantic colors are shared by every chart and adapt to the active portal theme.
export const CHART_COLORS = Object.freeze({
  primary: 'hsl(var(--primary))',
  success: 'hsl(var(--success))',
  warning: 'hsl(var(--warning))',
  destructive: 'hsl(var(--destructive))',
  slate: 'hsl(var(--chart-slate))',
  violet: 'hsl(var(--chart-violet))',
  cyan: 'hsl(var(--chart-cyan))',
});

export const CHART_PALETTE = Object.values(CHART_COLORS);

export function applicationStatusColor(status) {
  if (['COMPLETED', 'ACCEPTED', 'VISA_APPROVED', 'EMGS_APPROVED', 'EVAL_APPROVED', 'LOE_APPROVED'].includes(status)) return CHART_COLORS.success;
  if (['REJECTED', 'EXPIRED', 'FAILED', 'OVERDUE'].includes(status)) return CHART_COLORS.destructive;
  if (['DRAFT', 'CANCELLED'].includes(status)) return CHART_COLORS.slate;
  if (['AWAITING_VERIFICATION', 'AWAITING_OFFER_LETTER', 'PAYMENT_PENDING', 'LOE_PROCESSING'].includes(status)) return CHART_COLORS.warning;
  return CHART_COLORS.primary;
}
