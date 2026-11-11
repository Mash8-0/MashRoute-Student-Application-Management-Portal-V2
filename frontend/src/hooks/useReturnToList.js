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

const EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
let holding = null; // the one position being held right now (module-level, so React's development double-effects cannot cancel it)

// Content above the list can still change height for a moment after it renders (an action button appears once access is known,
// rows arrive, fonts settle), and the browser's scroll anchoring then carries the position with it. Keep the saved position until
// the person scrolls or touches something, the address changes, or about a second has passed.
function holdPosition(main, scrollTop) {
  holding?.();
  const href = window.location.href;
  const content = main.firstElementChild;
  let observer = null, timer = 0;
  const stop = () => {
    observer?.disconnect();
    clearTimeout(timer);
    for (const type of EVENTS) main.removeEventListener(type, stop);
    if (holding === stop) holding = null;
  };
  const reapply = () => {
    if (window.location.href !== href) return stop();
    if (Math.abs(main.scrollTop - scrollTop) > 1) main.scrollTop = scrollTop;
    return undefined;
  };
  if (typeof ResizeObserver !== 'undefined' && content) { observer = new ResizeObserver(reapply); observer.observe(content); }
  timer = setTimeout(stop, 1000);
  for (const type of EVENTS) main.addEventListener(type, stop, { passive: true });
  holding = stop;
}

export function useRestoreOnReturn(ready) {
  const location = useLocation();
  const done = useRef(false);
  useLayoutEffect(() => {
    if (done.current || !ready) return;
    done.current = true;
    const restore = location.state?.restore;
    if (!restore) return;
    const main = scroller();
    if (main) {
      main.scrollTop = restore.scrollTop;
      holdPosition(main, restore.scrollTop);
    }
    if (restore.focusKey) {
      // A list can hold a table and a phone layout at once; focus the one that is shown.
      const matches = [...document.querySelectorAll(`[data-focus-key="${CSS.escape(restore.focusKey)}"]`)];
      (matches.find((element) => element.getClientRects().length > 0) || matches[0])?.focus({ preventScroll: true });
    }
  }, [ready, location.state]);
}
