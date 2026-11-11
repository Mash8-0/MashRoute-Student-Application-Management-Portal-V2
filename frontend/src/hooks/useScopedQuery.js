import { useCallback, useEffect, useRef, useState } from 'react';

// A result belongs to its complete selection, including the signed-in identity.
// Same-selection refreshes preserve data; changed selections never borrow it. The newest selection always wins.
//
// Opt-in `cache: true` keeps the last answer per key for the lifetime of the page, so returning to a selection (for example
// from an application back to the Finance register) shows its figures at once and refreshes quietly (`updating`).
// Keys carry the tenant and user, so one person's answer is never offered to another; the cache is also cleared on sign-out.
const cache = new Map();
export const clearScopedQueryCache = () => cache.clear();

export function useScopedQuery(key, fetchData, { enabled = true, cache: useCache = false } = {}) {
  const [state, setState] = useState({ key: null, data: null, error: null, loading: false });
  const active = useRef({ sequence: 0, controller: null });
  const reload = useCallback(async () => {
    active.current.controller?.abort();
    const sequence = ++active.current.sequence;
    if (!enabled) return;
    const controller = new AbortController();
    active.current.controller = controller;
    const remembered = useCache ? cache.get(key) : undefined;
    setState(previous => ({ key, data: previous.key === key ? previous.data : (remembered?.data ?? null), error: null, loading: true }));
    try {
      const data = await fetchData(controller.signal);
      if (useCache) cache.set(key, { data, at: Date.now() });
      if (sequence === active.current.sequence && !controller.signal.aborted)
        setState({ key, data, error: null, loading: false });
      return data;
    } catch (error) {
      if (sequence === active.current.sequence && !controller.signal.aborted)
        setState(previous => ({ ...previous, error, loading: false }));
    }
  }, [key, fetchData, enabled, useCache]);
  useEffect(() => {
    reload();
    return () => {
      active.current.sequence++;
      active.current.controller?.abort();
    };
  }, [reload]);
  const setData = useCallback(update => setState(previous => previous.key === key
    ? { ...previous, data: typeof update === 'function' ? update(previous.data) : update }
    : previous), [key]);
  const current = enabled && state.key === key;
  const data = current ? state.data : (useCache && enabled ? (cache.get(key)?.data ?? null) : null);
  const fetching = enabled && (!current || state.loading);
  return {
    data,
    error: current ? state.error : null,
    // Without a cache `loading` is true for any in-flight request (existing behaviour); with one it means "nothing to show yet".
    loading: useCache ? fetching && !data : fetching,
    // A request is in flight while earlier figures for the same selection are still on screen.
    updating: fetching && !!data,
    reload,
    setData,
  };
}
