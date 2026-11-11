import { useRef } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogClose } from '../ui/dialog';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';

/** Payment dialogs share focus trapping, Escape and focus return with the portal. */
export default function PaymentDialog({ title, description, onClose, busy = false, className, children }) {
  const returnFocus = useRef(null);
  return <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
    <DialogContent
      className={cn('z-[90] gap-0 p-0 sm:max-w-2xl', className)}
      overlayClassName="z-[90]"
      closeDisabled={busy}
      showCloseButton={false}
      onOpenAutoFocus={() => { returnFocus.current = document.activeElement; }}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        if (returnFocus.current?.isConnected) returnFocus.current.focus();
      }}
    >
      <div className="sticky top-0 z-10 border-b border-border bg-background px-5 py-4 pr-12">
        <DialogTitle className="break-words text-base leading-snug">{title}</DialogTitle>
        <DialogDescription className="mt-1 break-words text-xs">{description}</DialogDescription>
        <DialogClose disabled={busy} aria-label="Close" className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent disabled:opacity-40"><X className="h-4 w-4" /></DialogClose>
      </div>
      {children}
    </DialogContent>
  </Dialog>;
}
