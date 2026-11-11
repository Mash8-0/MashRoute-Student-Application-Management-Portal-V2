import { useCallback, useEffect, useRef, useState } from 'react';

// Same contract as hooks/useScopedQuery, plus a cache so a screen can come back from another page
// without a loading flash:
//  • the newest selection always wins — older requests are aborted and, if they cannot be aborted,
//    their late answer is ignored for display;
//  • data never leaks between selections (a new currency/period shows loading, never the old figures);
//  • returning to a selection that has an answer shows it immediately and refreshes quietly.
const cache = new Map();
export const clearQueryCache = () => cache.clear();

export function useCachedQuery(key, fetchData) {
  const [state, setState] = useState({ key: null, data: null, error: null, updating: false, at: null });
  const run = useRef({ sequence: 0, controller: null });
  const fetchRef = useRef(fetchData);
  useEffect(() => { fetchRef.current = fetchData; });

  const reload = useCallback(async () => {
    run.current.controller?.abort();
    const sequence = ++run.current.sequence;
    const controller = new AbortController();
    run.current.controller = controller;
    const cached = cache.get(key);
    setState((previous) => {
      const same = previous.key === key;
      const data = cached?.data ?? (same ? previous.data : null);
      return { key, data, at: cached?.at ?? (same ? previous.at : null), error: null, updating: !!data };
    });
    try {
      const data = await fetchRef.current(controller.signal);
      const at = new Date().toISOString();
      cache.set(key, { data, at });
      if (sequence === run.current.sequence && !controller.signal.aborted) setState({ key, data, at, error: null, updating: false });
      return data;
    } catch (error) {
      if (sequence === run.current.sequence && !controller.signal.aborted && error?.name !== 'AbortError')
        setState((previous) => ({ ...previous, key, error, updating: false }));
      return undefined;
    }
  }, [key]);

  useEffect(() => {
    reload();
    return () => { run.current.sequence++; run.current.controller?.abort(); };
  }, [reload]);

  const current = state.key === key;
  const cached = cache.get(key);
  const data = current ? state.data : (cached?.data ?? null);
  const error = current ? state.error : null;
  return {
    data, error, reload,
    at: current ? state.at : (cached?.at ?? null),
    loading: !data && !error,
    updating: current ? state.updating : !!data,
    status: data ? 'ready' : error ? 'error' : 'loading',
  };
}
