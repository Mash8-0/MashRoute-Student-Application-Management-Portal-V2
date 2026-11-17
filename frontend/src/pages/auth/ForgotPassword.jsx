import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, MailCheck } from 'lucide-react';
import { authAPI } from '../../api/endpoints';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';

const schema = z.object({
  email: z.string().trim().min(1, 'Enter your email address').email('Enter a valid email address'),
});

export default function ForgotPassword() {
  const [sentTo, setSentTo] = useState(null);
  const [failure, setFailure] = useState(null);
  const emailInputRef = useRef(null);

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  });

  const { ref: emailRhfRef, ...emailRest } = register('email');

  useEffect(() => {
    emailInputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (errors.email) {
      emailInputRef.current?.focus();
    }
  }, [errors]);

  // The server answers the same way whether or not the address exists, so success is always shown as "if an account exists".
  // Real transport failures are still reported, so nobody waits for an email that was never requested.
  const onSubmit = async ({ email }) => {
    setFailure(null);
    try {
      await authAPI.forgotPassword(email);
      setSentTo(email);
    } catch (error) {
      setFailure(
        !error.response
          ? 'MashRoute could not be reached. Check your connection, then send the link again.'
          : error.response.status === 429
          ? 'Too many requests. Wait a minute, then try again.'
          : 'The reset link could not be requested. Try again in a moment.'
      );
    }
  };

  if (sentTo) {
    return (
      <div className="space-y-5" data-testid="reset-sent">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
          <MailCheck size={22} aria-hidden="true" />
        </span>
        <div role="status">
          <h1 className="text-2xl font-bold tracking-tight">Check your email</h1>
          <p className="mt-2 break-words text-sm leading-6 text-muted-foreground">
            If an account exists for <strong className="font-semibold text-foreground">{sentTo}</strong>, a password reset link is on its way. It can take a few minutes.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link to="/login">
              <ArrowLeft size={16} aria-hidden="true" />Back to sign in
            </Link>
          </Button>
          <Button variant="ghost" onClick={() => setSentTo(null)}>Use a different email</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Reset your password</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Enter your email address. If this email is registered, you'll receive a reset link.
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        <div className="space-y-1">
          <label htmlFor="email" className="text-sm font-medium text-foreground">Email address</label>
          <Input
            id="email"
            {...emailRest}
            ref={(el) => {
              emailRhfRef(el);
              emailInputRef.current = el;
            }}
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="you@company.com"
            className="h-11"
            disabled={isSubmitting}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? 'email-error' : undefined}
          />
          <p id="email-error" role="alert" className="text-xs text-destructive min-h-[1.25rem]">
            {errors.email?.message || ''}
          </p>
        </div>

        {failure && (
          <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/5 px-3 py-3 text-sm font-medium text-red-700 dark:text-red-300">
            <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            {failure}
          </p>
        )}

        <Button
          type="submit"
          disabled={isSubmitting}
          aria-busy={isSubmitting || undefined}
          className="h-11 w-full text-[15px]"
        >
          {isSubmitting ? (
            <span className="inline-flex items-center justify-center gap-2">
              <span className="loading-rocket inline-block" aria-hidden="true">🚀</span>
              <span>Sending…</span>
            </span>
          ) : (
            'Send reset link'
          )}
        </Button>
      </form>

      <Link
        to="/login"
        className="inline-flex items-center gap-1.5 rounded text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft size={14} aria-hidden="true" />Back to sign in
      </Link>
    </div>
  );
}
