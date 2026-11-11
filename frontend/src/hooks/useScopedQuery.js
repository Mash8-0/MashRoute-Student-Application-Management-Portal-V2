import { useCallback, useEffect, useRef, useState } from 'react';

// A result belongs to its complete selection, including the signed-in identity.
// Same-selection refreshes preserve data; changed selections never borrow it.
export function useScopedQuery(key, fetchData, { enabled = true } = {}) {
  const [state, setState] = useState({ key: null, data: null, error: null, loading: false });
  const active = useRef({ sequence: 0, controller: null });
  const reload = useCallback(async () => {
    active.current.controller?.abort();
    const sequence = ++active.current.sequence;
    if (!enabled) return;
    const controller = new AbortController();
    active.current.controller = controller;
    setState(previous => ({ key, data: previous.key === key ? previous.data : null, error: null, loading: true }));
    try {
      const data = await fetchData(controller.signal);
      if (sequence === active.current.sequence && !controller.signal.aborted)
        setState({ key, data, error: null, loading: false });
      return data;
    } catch (error) {
      if (sequence === active.current.sequence && !controller.signal.aborted)
        setState(previous => ({ ...previous, error, loading: false }));
    }
  }, [key, fetchData, enabled]);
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
  return {
    data: current ? state.data : null,
    error: current ? state.error : null,
    loading: enabled && (!current || state.loading),
    reload,
    setData,
  };
}
