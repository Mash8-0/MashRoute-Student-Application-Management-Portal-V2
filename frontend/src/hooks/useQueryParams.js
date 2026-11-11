import { useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

// Address-bar state with patch semantics: `update({ currency: 'BDT', page: null })` sets, changes or (for null / '') removes keys.
//
// The router renders a new address a moment after it is requested, and `setSearchParams(fn)` builds from the address of the last
// render. Two changes made before that render (a currency pick right after a date change, or a fast Enter-Enter) would each start
// from the same old snapshot, and the second would silently undo the first. Here every patch builds on the newest one handed to
// the router; once the router has rendered it, or the person navigates elsewhere (Back), the router's own address is used again.
const apply = (base, patch) => {
  const next = new URLSearchParams(base);
  for (const [key, value] of Object.entries(patch)) {
    if (value == null || value === '') next.delete(key);
    else next.set(key, String(value));
  }
  return next;
};

export function useQueryParams() {
  const [params, setParams] = useSearchParams();
  const text = params.toString();
  const inflight = useRef([]); // addresses requested but not yet rendered, oldest first
  const rendered = useRef(text);
  if (text !== rendered.current) {
    rendered.current = text;
    const index = inflight.current.indexOf(text);
    inflight.current = index >= 0 ? inflight.current.slice(index + 1) : [];
  }
  const update = useCallback((patch, options = { replace: true }) => {
    const next = apply(inflight.current.length ? inflight.current[inflight.current.length - 1] : text, patch);
    inflight.current = [...inflight.current, next.toString()];
    setParams(next, options);
  }, [text, setParams]);
  return [params, update];
}
