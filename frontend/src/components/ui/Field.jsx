import { useId } from 'react';
import { cn } from '../../lib/utils';

// A form field with a persistent label, hint and error that are programmatically tied to the control.
// The control receives { id, 'aria-invalid', 'aria-describedby' } from the render function, so it works with
// react-hook-form's register(), plain inputs and selects alike.
//   <Field label="Email" error={errors.email?.message}>{(p) => <Input {...p} {...register('email')} />}</Field>
//
// An optional `action` (for example "Forgot password?") sits beside the label but comes AFTER the control in the DOM,
// so Tab goes label → control → action instead of stopping on the link before the field the person is filling in.
export default function Field({ label, error, hint, action, required, className, children }) {
  const id = useId();
  const described = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined;
  return <div className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5', className)}>
    <label htmlFor={id} className="col-start-1 row-start-1 text-sm font-medium text-foreground">{label}{required && <span className="ml-0.5 text-red-700 dark:text-red-300" aria-hidden="true">*</span>}</label>
    <div className="col-span-2 row-start-2 min-w-0">
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': described, 'aria-required': required || undefined })}
    </div>
    {hint && <p id={`${id}-hint`} className="col-span-2 row-start-3 text-xs text-muted-foreground">{hint}</p>}
    {error && <p id={`${id}-error`} role="alert" className="col-span-2 row-start-4 text-xs font-medium text-red-700 dark:text-red-300">{error}</p>}
    {action && <div className="col-start-2 row-start-1">{action}</div>}
  </div>;
}
