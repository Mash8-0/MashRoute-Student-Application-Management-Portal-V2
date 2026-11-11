import { useCallback, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

// Leaving a list for one of its records stores the scroll position and the focused control in the history entry; coming back
// (Back button or an in-page "Back" link) puts both back once the list has rendered. Filters, tab and open rows live in the URL,
// so they return too. The scroller is the portal's main region.
const scroller = () => document.getElementById('main-content');

export function useOpenRecord() {
  const navigate = useNavigate();
  const location = useLocation();
  return useCallback((to, { focusKey, from } = {}) => {
    navigate(`${location.pathname}${location.search}`, { replace: true, state: { restore: { scrollTop: scroller()?.scrollTop ?? 0, focusKey } } });
    navigate(to, { state: { from } });
  }, [navigate, location.pathname, location.search]);
}

export function useRestoreOnReturn(ready) {
  const location = useLocation();
  const done = useRef(false);
  useLayoutEffect(() => {
    if (done.current || !ready) return;
    done.current = true;
    const restore = location.state?.restore;
    if (!restore) return;
    if (scroller()) scroller().scrollTop = restore.scrollTop;
    if (restore.focusKey) document.querySelector(`[data-focus-key="${CSS.escape(restore.focusKey)}"]`)?.focus({ preventScroll: true });
  }, [ready, location.state]);
}
