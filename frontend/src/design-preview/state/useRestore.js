import { useCallback, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router-dom';

// Leaving for an application stores the scroll position and the focused control in the history entry;
// coming back (Back button or the in-page link) puts both back once the queue has rendered.
export function useOpenApplication() {
  const navigate = useNavigate();
  const location = useLocation();
  const { scrollerRef } = useOutletContext();
  return useCallback((applicationId, { focusKey, from }) => {
    navigate(`${location.pathname}${location.search}`, { replace: true, state: { restore: { scrollTop: scrollerRef.current?.scrollTop ?? 0, focusKey } } });
    navigate(`/applications/${applicationId}`, { state: { from } });
  }, [navigate, location.pathname, location.search, scrollerRef]);
}

export function useRestoreOnReturn(ready) {
  const location = useLocation();
  const { scrollerRef } = useOutletContext();
  const done = useRef(false);
  useLayoutEffect(() => {
    if (done.current || !ready) return;
    done.current = true;
    const restore = location.state?.restore;
    if (!restore) return;
    if (scrollerRef.current) scrollerRef.current.scrollTop = restore.scrollTop;
    if (restore.focusKey) document.querySelector(`[data-focus-key="${CSS.escape(restore.focusKey)}"]`)?.focus({ preventScroll: true });
  }, [ready, location.state, scrollerRef]);
}
