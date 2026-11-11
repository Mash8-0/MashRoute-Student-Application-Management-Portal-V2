import { useSyncExternalStore } from 'react';

// Reflects the browser's own online/offline signal (it can say "online" while the API is unreachable, so callers
// still handle failed requests; this only adds an early, honest hint).
export function useOnlineStatus() {
  return useSyncExternalStore(
    (notify) => { window.addEventListener('online', notify); window.addEventListener('offline', notify); return () => { window.removeEventListener('online', notify); window.removeEventListener('offline', notify); }; },
    () => navigator.onLine,
    () => true,
  );
}
