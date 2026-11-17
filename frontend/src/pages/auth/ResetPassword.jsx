import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Check, Shield } from 'lucide-react';
import { authAPI } from '../../api/endpoints';
import { Button } from '../../components/ui/button';
import { PasswordInput } from '../../components/ui/PasswordInput';

const schema = z.object({
  password: z.string()
    .min(8, 'Use at least 8 characters')
    .regex(/[A-Z]/, 'Add an uppercase letter')
    .regex(/[a-z]/, 'Add a lowercase letter')
    .regex(/[0-9]/, 'Add a number')
    .regex(/[@$!%*?&]/, 'Add a special character (@ $ ! % * ? &)'),
  confirmPassword: z.string().min(1, 'Repeat the new password'),
}).refine((value) => value.password === value.confirmPassword, {
  message: 'The two passwords do not match',
  path: ['confirmPassword'],
});

function getPasswordStrength(pwd = '') {
  let score = 0;
  if (pwd.length >= 8) score++;
  if (/[A-Z]/.test(pwd)) score++;
  if (/[a-z]/.test(pwd)) score++;
  if (/[0-9]/.test(pwd)) score++;
  if (/[@$!%*?&]/.test(pwd)) score++;
  return score;
}

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token');
  const [failure, setFailure] = useState(null);
  const passwordInputRef = useRef(null);
  const confirmPasswordInputRef = useRef(null);

  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const { ref: passwordRhfRef, ...passwordRest } = register('password');
  const { ref: confirmPasswordRhfRef, ...confirmPasswordRest } = register('confirmPassword');

  const watchedPassword = watch('password', '');
  const strength = getPasswordStrength(watchedPassword);

  useEffect(() => {
    passwordInputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (errors.password) {
      passwordInputRef.current?.focus();
    } else if (errors.confirmPassword) {
      confirmPasswordInputRef.current?.focus();
    }
  }, [errors]);

  const onSubmit = async ({ password }) => {
    setFailure(null);
    try {
      await authAPI.resetPassword({ token, password });
      navigate('/login?reset=success', { replace: true });
    } catch (error) {
      const status = error.response?.status;
      setFailure({
        expired: status === 400,
        text: !error.response
          ? 'MashRoute could not be reached. Check your connection, then try again.'
          : status === 400
          ? 'This reset link is invalid or has expired.'
          : 'The password could not be reset. Try again in a moment.',
      });
    }
  };

  if (!token) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight">This reset link is incomplete</h1>
        <p className="text-sm text-muted-foreground">Open the link from your email again, or request a new one.</p>
        <Button asChild><Link to="/forgot-password">Request a new link</Link></Button>
      </div>
    );
  }

  const strengthLabels = ['Very weak', 'Weak', 'Fair', 'Good', 'Strong'];
  const strengthColors = ['bg-red-500', 'bg-orange-500', 'bg-amber-500', 'bg-blue-500', 'bg-emerald-500'];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Choose a new password</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Use at least 8 characters with uppercase, lowercase, a number, and a special character.
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        <div className="space-y-1">
          <label htmlFor="password" className="text-sm font-medium text-foreground">New password</label>
          <PasswordInput
            id="password"
            {...passwordRest}
            ref={(el) => {
              passwordRhfRef(el);
              passwordInputRef.current = el;
            }}
            autoComplete="new-password"
            className="h-11"
            disabled={isSubmitting}
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={errors.password ? 'password-error' : 'password-hint'}
          />

          {/* Password strength meter and hint */}
          {watchedPassword.length > 0 && (
            <div id="password-hint" className="pt-1 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1 text-muted-foreground">
                  <Shield size={12} aria-hidden="true" /> Strength:
                </span>
                <span className="font-medium text-foreground">
                  {strengthLabels[Math.min(strength, 4)]}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1 h-1.5 rounded-full overflow-hidden bg-muted">
                {[0, 1, 2, 3, 4].map((idx) => (
                  <div
                    key={idx}
                    className={`h-full rounded-full transition-colors ${
                      strength > idx ? strengthColors[Math.min(strength - 1, 4)] : 'bg-transparent'
                    }`}
                  />
                ))}
              </div>
            </div>
          )}

          <p id="password-error" role="alert" className="text-xs text-destructive min-h-[1.25rem]">
            {errors.password?.message || ''}
          </p>
        </div>

        <div className="space-y-1">
          <label htmlFor="confirmPassword" className="text-sm font-medium text-foreground">Confirm new password</label>
          <PasswordInput
            id="confirmPassword"
            {...confirmPasswordRest}
            ref={(el) => {
              confirmPasswordRhfRef(el);
              confirmPasswordInputRef.current = el;
            }}
            autoComplete="new-password"
            className="h-11"
            disabled={isSubmitting}
            aria-invalid={errors.confirmPassword ? true : undefined}
            aria-describedby={errors.confirmPassword ? 'confirm-password-error' : undefined}
          />
          <p id="confirm-password-error" role="alert" className="text-xs text-destructive min-h-[1.25rem]">
            {errors.confirmPassword?.message || ''}
          </p>
        </div>

        {failure && (
          <div role="alert" className="space-y-2 rounded-lg border border-red-500/40 bg-red-500/5 px-3 py-3 text-sm">
            <p className="flex items-start gap-2 font-medium text-red-700 dark:text-red-300">
              <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              {failure.text}
            </p>
            {failure.expired && (
              <p className="pl-6">
                <Link to="/forgot-password" className="font-medium text-primary underline-offset-4 hover:underline dark:text-indigo-300">
                  Request a new reset link
                </Link>
              </p>
            )}
          </div>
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
              <span>Saving…</span>
            </span>
          ) : (
            'Reset password'
          )}
        </Button>
      </form>
    </div>
  );
}
