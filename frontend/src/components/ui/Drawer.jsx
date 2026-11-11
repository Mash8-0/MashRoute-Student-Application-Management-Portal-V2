import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { Button } from './button';
import { cn } from '../../lib/utils';
import { useStaticMotion } from '../../hooks/useStaticMotion';

// A drawer enters from the edge it closes toward: right on desktop, the bottom edge on phones, the left edge for navigation.
// Radix supplies the focus trap, Escape and scroll lock. It only restores focus to a Dialog.Trigger, and drawers here are
// opened from state, so the opener is remembered and focused again on close (falling back to the main region if it is gone).
const SIDE = {
  right: 'inset-y-0 right-0 w-full max-w-[480px] border-l',
  left: 'inset-y-0 left-0 w-[288px] max-w-[88vw] border-r',
  bottom: 'inset-x-0 bottom-0 max-h-[90dvh] rounded-t-2xl border-t',
};
const FROM = { right: { x: '100%' }, left: { x: '-100%' }, bottom: { y: '100%' } };

const usePhone = () => useSyncExternalStore(
  (notify) => { const list = window.matchMedia('(max-width: 639px)'); list.addEventListener('change', notify); return () => list.removeEventListener('change', notify); },
  () => window.matchMedia('(max-width: 639px)').matches,
  () => false,
);

export default function Drawer({ open, onOpenChange, title, description, edge = 'right', phoneEdge = 'bottom', children, footer, className, bare = false, onCloseAutoFocus }) {
  const still = useStaticMotion();
  const phone = usePhone();
  const opener = useRef(null);
  useLayoutEffect(() => { if (open) opener.current = document.activeElement; }, [open]);
  const restoreFocus = (event) => {
    event.preventDefault();
    if (onCloseAutoFocus?.() === true) return; // the caller has placed focus itself (for example on a section it just scrolled to)
    const target = opener.current;
    const usable = target && target !== document.body && document.contains(target) ? target : document.getElementById('main-content');
    usable?.focus({ preventScroll: true });
  };
  // Escape must always close a drawer. Radix lets a layer handle Escape only if an index it captured at render still matches the
  // live layer count; re-opening within ~100 ms of a close can leave that index stale, so the key is ignored. This bubble-phase
  // listener runs after Radix's own handler and acts only when Radix did not (it preventDefaults the key when it handles it).
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => { if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); onOpenChange(false); } };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);
  const side = edge === 'right' && phone ? phoneEdge : edge;
  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <AnimatePresence>
      {open && <Dialog.Portal forceMount>
        <Dialog.Overlay forceMount asChild>
          <motion.div className="fixed inset-0 z-50 bg-slate-950/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: still ? 0 : 0.16 }} />
        </Dialog.Overlay>
        <Dialog.Content forceMount asChild onCloseAutoFocus={restoreFocus}>
          <motion.div data-drawer-edge={side} className={cn('fixed z-50 flex flex-col border-border bg-card text-card-foreground shadow-premium outline-none', SIDE[side], className)}
            initial={FROM[side]} animate={{ x: 0, y: 0 }} exit={FROM[side]} transition={{ duration: still ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}>
            {side === 'bottom' && <span aria-hidden="true" className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border" />}
            <header className={bare ? 'sr-only' : 'flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4'}>
              <div className="min-w-0">
                <Dialog.Title className="break-words text-base font-semibold">{title}</Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-muted-foreground">{description}</Dialog.Description>
              </div>
              {!bare && <Dialog.Close asChild><Button variant="ghost" size="icon" aria-label="Close" className="-mr-2 shrink-0"><X className="h-4 w-4" aria-hidden="true" /></Button></Dialog.Close>}
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
            {footer && <footer className="shrink-0 border-t border-border bg-card px-5 py-4">{footer}</footer>}
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>}
    </AnimatePresence>
  </Dialog.Root>;
}
