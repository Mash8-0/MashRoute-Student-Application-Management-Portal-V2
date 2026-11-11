import { useCallback, useEffect, useRef } from 'react';

// Dialog behaviour for the overlays that draw their own backdrop. Spread the result on the overlay element:
//   const modal = useModal({ onClose, label: 'Edit user' });   ...   <div {...modal} className="fixed inset-0 ...">
// It gives the overlay a role and name, moves focus inside when it opens, keeps Tab and Shift+Tab inside, closes on Escape (only the
// top-most one, because the key is handled where focus is), stops the page behind from scrolling, and puts focus back on the control
// that opened it. New overlays should use components/ui/dialog.jsx; this brings the older ones up to the same behaviour.
const FOCUSABLE = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Where focus should go back to when a dialog closes: the control that opened it. When it was opened from a menu item, that item is
// about to disappear, so the menu's own trigger is remembered instead.
export function rememberOpener() {
  const active = document.activeElement;
  const menu = active?.closest?.('[role="menu"]');
  const trigger = menu?.getAttribute('aria-labelledby') && document.getElementById(menu.getAttribute('aria-labelledby'));
  return trigger || active;
}

export function useModal({ open = true, onClose, label }) {
  const ref = useRef(null);
  const opener = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    opener.current = rememberOpener();
    const node = ref.current;
    const first = node?.querySelector('[data-autofocus]') || node?.querySelector(FOCUSABLE);
    (first || node)?.focus({ preventScroll: true });
    const main = document.getElementById('main-content');
    const before = [document.body.style.overflow, main?.style.overflow];
    document.body.style.overflow = 'hidden';
    if (main) main.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = before[0] || '';
      if (main) main.style.overflow = before[1] || '';
      const target = opener.current;
      (target && target !== document.body && document.contains(target) ? target : main)?.focus({ preventScroll: true });
    };
  }, [open]);
  const onKeyDown = useCallback((event) => {
    if (event.key === 'Escape') { event.stopPropagation(); onClose?.(); return; }
    if (event.key !== 'Tab' || !ref.current) return;
    const items = [...ref.current.querySelectorAll(FOCUSABLE)].filter((element) => element.getClientRects().length > 0);
    if (!items.length) { event.preventDefault(); return; }
    const active = document.activeElement;
    if (event.shiftKey && (active === items[0] || active === ref.current)) { event.preventDefault(); items.at(-1).focus(); }
    else if (!event.shiftKey && active === items.at(-1)) { event.preventDefault(); items[0].focus(); }
  }, [onClose]);
  return { ref, role: 'dialog', 'aria-modal': true, 'aria-label': label, tabIndex: -1, onKeyDown };
}
