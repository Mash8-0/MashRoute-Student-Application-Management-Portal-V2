import { Component, Suspense, lazy } from 'react';
import { LoadingState } from '../ui/loading';
import { Button } from '../ui/button';

class PageLoadBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <div role="alert" className="space-y-3 rounded-xl border border-border bg-card p-6">
      <h1 className="text-lg font-semibold">This page could not load</h1>
      <p className="text-sm text-muted-foreground">Reload to try again. Your saved records are safe.</p>
      <Button onClick={() => window.location.reload()}>Reload page</Button>
    </div>;
    return this.props.children;
  }
}

// Keep the app shell mounted while an individual route downloads its code.
export function lazyPage(load) {
  const Page = lazy(load);
  return function LazyPage(props) {
    return <PageLoadBoundary><Suspense fallback={<LoadingState label="Loading page…" variant="cards" rows={3} />}><Page {...props} /></Suspense></PageLoadBoundary>;
  };
}
