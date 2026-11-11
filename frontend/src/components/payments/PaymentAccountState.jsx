import { Button } from '../ui/button';

export default function PaymentAccountState({ loading, error, accounts, retry }) {
  if (loading) return <p role="status" className="mt-2 text-xs text-muted-foreground">Loading payment accounts…</p>;
  if (error) return <div role="alert" className="mt-2 space-y-2 text-xs text-destructive"><p>{error}</p><Button size="sm" variant="outline" onClick={retry}>Retry payment accounts</Button></div>;
  if (!accounts.length) return <p className="mt-2 text-xs text-warning">No eligible active account found for this destination and currency.</p>;
  return null;
}
