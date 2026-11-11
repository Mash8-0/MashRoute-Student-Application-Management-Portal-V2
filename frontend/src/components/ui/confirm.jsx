import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Button } from './button';
import { rememberOpener } from '../../hooks/useModal';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './dialog';

// A confirmation (or a short prompt) that replaces the browser's confirm() and prompt(): it is styled, announced as a dialog, keeps
// focus inside, closes on Escape, and returns focus to the control that asked.
//
//   const ask = useConfirm();
//   if (!(await ask({ title: 'Suspend Acme?', description: 'All their users lose access.', confirmLabel: 'Suspend', tone: 'danger' }))) return;
//   const reason = await ask({ title: 'Reject proof', inputLabel: 'Reason', required: true });      // resolves to the text, or null
//   await ask({ title: 'Delete permanently?', typeToConfirm: 'DELETE' });                           // the button stays off until it is typed
const ConfirmContext = createContext(null);

export function ConfirmProvider({ children }) {
  const [request, setRequest] = useState(null);
  const [text, setText] = useState('');
  const opener = useRef(null);
  const settle = useRef(null);
  const dismissedAs = useRef(false); // what the pending request resolves to if it is dismissed: null for a prompt, false for a confirmation

  const ask = useCallback((options) => new Promise((resolve) => {
    opener.current = rememberOpener();
    settle.current = resolve;
    dismissedAs.current = options.inputLabel ? null : false;
    setText(options.defaultValue || '');
    setRequest(options);
  }), []);

  const close = useCallback((answer) => {
    const resolve = settle.current;
    settle.current = null;
    setRequest(null);
    resolve?.(answer);
    const target = opener.current;
    // The dialog is opened from code, not from a trigger, so focus is returned by hand.
    requestAnimationFrame(() => { if (target && target !== document.body && document.contains(target)) target.focus({ preventScroll: true }); });
  }, []);

  // If the provider goes away while a request is open, the caller is not left waiting.
  useEffect(() => () => settle.current?.(dismissedAs.current), []);

  const prompting = !!request?.inputLabel;
  const typed = request?.typeToConfirm ? text.trim() === request.typeToConfirm : true;
  const ready = typed && (!prompting || !request.required || text.trim().length > 0);
  const answer = () => (prompting ? text.trim() : true);
  const danger = request?.tone === 'danger';

  return <ConfirmContext.Provider value={ask}>
    {children}
    <Dialog open={!!request} onOpenChange={(open) => { if (!open) close(prompting ? null : false); }}>
      <DialogContent className="max-w-md" onCloseAutoFocus={(event) => event.preventDefault()}>
        {request && <form onSubmit={(event) => { event.preventDefault(); if (ready) close(answer()); }} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="break-words">{request.title}</DialogTitle>
            <DialogDescription className="whitespace-pre-line">{request.description}</DialogDescription>
          </DialogHeader>
          {(prompting || request.typeToConfirm) && <label className="block text-sm font-medium">
            {prompting ? request.inputLabel : <>Type <span className="font-mono font-semibold">{request.typeToConfirm}</span> to confirm</>}
            <input autoFocus value={text} onChange={(event) => setText(event.target.value)} autoComplete="off" required={prompting && request.required}
              className="mt-1.5 block h-10 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </label>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => close(prompting ? null : false)}>{request.cancelLabel || 'Cancel'}</Button>
            <Button type="submit" variant={danger ? 'destructive' : 'default'} disabled={!ready}>{request.confirmLabel || (prompting ? 'Save' : 'Confirm')}</Button>
          </div>
        </form>}
      </DialogContent>
    </Dialog>
  </ConfirmContext.Provider>;
}

// Rendered outside the app shell (an isolated mount in a test, a preview) there is no provider; the browser's own dialogs then stand in
// so the action still works. Inside the portal the provider is always present.
const nativeAsk = async (options) => {
  if (options.inputLabel) { const answer = window.prompt(options.inputLabel, options.defaultValue || ''); return answer === null ? null : answer.trim(); }
  if (options.typeToConfirm) return window.prompt(`${options.title}\n\nType ${options.typeToConfirm} to confirm.`) === options.typeToConfirm;
  return window.confirm([options.title, options.description].filter(Boolean).join('\n\n'));
};

export function useConfirm() {
  return useContext(ConfirmContext) || nativeAsk;
}
