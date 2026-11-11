import * as React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input } from './input';
import { cn } from '../../lib/utils';

// A password field with a named show/hide toggle. Toggling swaps the input's type in place (no remount), then restores the
// caret and selection, so the typing position never jumps. Pointer users get focus back in the field; keyboard users keep it
// on the toggle. The field keeps its autocomplete token so password managers behave as before.
const PasswordInput = React.forwardRef(({ className, ...props }, forwardedRef) => {
  const [shown, setShown] = React.useState(false);
  const inner = React.useRef(null);
  const setRef = (element) => { inner.current = element; if (typeof forwardedRef === 'function') forwardedRef(element); else if (forwardedRef) forwardedRef.current = element; };

  const toggle = (event) => {
    const field = inner.current;
    const [start, end] = field ? [field.selectionStart, field.selectionEnd] : [null, null];
    const pointer = event.detail > 0;
    setShown((value) => !value);
    requestAnimationFrame(() => {
      if (!field) return;
      if (pointer) field.focus({ preventScroll: true });
      if (start != null) field.setSelectionRange(start, end);
    });
  };

  return <div className="relative">
    <Input {...props} ref={setRef} type={shown ? 'text' : 'password'} className={cn('pr-12', className)} />
    <button type="button" aria-label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown} aria-controls={props.id} onClick={toggle}
      className="absolute right-0 top-0 flex h-full w-11 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {shown ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
    </button>
  </div>;
});
PasswordInput.displayName = 'PasswordInput';
export { PasswordInput };
