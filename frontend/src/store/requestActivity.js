import { create } from "zustand";

export const useRequestActivity = create(() => ({ pending: 0 }));

// Each request owns an idempotent completion callback, including failures and aborts.
export function beginRequestActivity() {
  useRequestActivity.setState((state) => ({ pending: state.pending + 1 }));
  let finished = false;
  return () => {
    if (finished) return;
    finished = true;
    useRequestActivity.setState((state) => ({
      pending: Math.max(0, state.pending - 1),
    }));
  };
}
