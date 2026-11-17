import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Info, WifiOff } from 'lucide-react';
import { authAPI } from '../../api/endpoints';
import { useAuthStore } from '../../store/authStore';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { roleHome } from '../../lib/roleHome';
import { toast } from '../../components/ui/toast';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { PasswordInput } from '../../components/ui/PasswordInput';

const schema = z.object({
  email: z.string().trim().min(1, 'Enter your email address').email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});

// Each failure says what happened and what to do next. The server's own message is shown whenever it sends one for a rejected
// sign-in (it is written for people, and may say more than "wrong password", for example that an account is deactivated); our
// wording covers the cases where there is none, and the ones where the server can only say something technical.
function describe(error) {
  const status = error.response?.status;
  const message = String(error.response?.data?.message || '').trim();
  if (!error.response) return { kind: 'network', retry: true, text: navigator.onLine === false ? 'You are offline. Reconnect, then try again.' : 'MashRoute could not be reached. Check your connection, then try again.' };
  if (status === 401 && /deactivated/i.test(message)) return { kind: 'blocked', text: message };
  if (status === 401) return { kind: 'credentials', text: message || 'Invalid credentials' };
  if (status === 403) return { kind: 'blocked', text: message || 'This account cannot sign in right now. Contact your company administrator.' };
  if (status === 429) return { kind: 'rate', text: message || 'Too many sign-in attempts. Wait a minute, then try again.' };
  return { kind: 'server', retry: true, text: 'Sign-in could not be completed. Try again in a moment.' };
}

export default function Login() {
  const navigate = useNavigate();
  const online = useOnlineStatus();
  const { isAuthenticated, user, setAuth } = useAuthStore();
  const [params, setParams] = useSearchParams();
  const [expired] = useState(() => params.get('session') === 'expired');
  const [resetDone] = useState(() => params.get('reset') === 'success');
  const [failure, setFailure] = useState(null);
  const attempt = useRef(0);
  const busy = useRef(false);
  const emailInputRef = useRef(null);
  const passwordInputRef = useRef(null);

  const { register, handleSubmit, resetField, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  const { ref: emailRhfRef, ...emailRest } = register('email');
  const { ref: passwordRhfRef, ...passwordRest } = register('password');

  // Focus the email field on initial page load
  useEffect(() => {
    emailInputRef.current?.focus();
  }, []);

  // Focus the first field with an error when validation fails
  useEffect(() => {
    if (errors.email) {
      emailInputRef.current?.focus();
    } else if (errors.password) {
      passwordInputRef.current?.focus();
    }
  }, [errors]);

  useEffect(() => {
    if (expired || resetDone) setParams({}, { replace: true });
  }, [expired, resetDone, setParams]);

  if (isAuthenticated && user) return <Navigate to={roleHome(user)} replace />;

  const onSubmit = async ({ email, password }) => {
    if (busy.current) return; // a held Enter key or a double click never sends two requests
    busy.current = true;
    try {
      const res = await authAPI.login({ email, password });
      const { user: signedIn, accessToken } = res.data.data;
      setAuth(signedIn, accessToken);
      const status = signedIn.tenant?.status;
      if (status === 'PENDING') toast.success('Your company is awaiting approval.');
      else if (status === 'REJECTED') toast.error('Your company request was not approved.');
      else toast.success(`Welcome back, ${signedIn.firstName}!`);
      navigate(roleHome(signedIn), { replace: true });
    } catch (error) {
      const next = { ...describe(error), id: ++attempt.current };
      setFailure(next);
      if (next.kind === 'credentials') {
        resetField('password');
        setTimeout(() => passwordInputRef.current?.focus(), 0);
      } // the email stays
    } finally {
      busy.current = false;
    }
  };

  return <div className="space-y-6">
    <div>
      <h1 className="text-2xl font-bold tracking-tight">Sign in</h1>
      <p className="mt-1 text-sm text-muted-foreground">Use your MashRoute email and password.</p>
    </div>

    {!online && <p role="status" className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-sm text-amber-800 dark:text-amber-200"><WifiOff size={16} className="mt-0.5 shrink-0" aria-hidden="true" />You are offline. Sign-in will work again when you reconnect.</p>}
    {resetDone && !failure && <p role="status" className="flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2.5 text-sm text-emerald-800 dark:text-emerald-200"><Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />Password updated. Sign in with your new password.</p>}
    {expired && !failure && <p role="status" className="flex items-start gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2.5 text-sm"><Info size={16} className="mt-0.5 shrink-0 text-primary dark:text-indigo-300" aria-hidden="true" />Your session expired. Sign in again to continue.</p>}

    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5" aria-describedby={failure ? 'login-failure' : undefined}>
      {/* Email address field with reserved error space */}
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

      {/* Password field with Forgot Password link placed after input in DOM for correct Tab order */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
        <label htmlFor="password" className="col-start-1 row-start-1 text-sm font-medium text-foreground">Password</label>
        <div className="col-span-2 row-start-2 min-w-0">
          <PasswordInput
            id="password"
            {...passwordRest}
            ref={(el) => {
              passwordRhfRef(el);
              passwordInputRef.current = el;
            }}
            autoComplete="current-password"
            className="h-11"
            disabled={isSubmitting}
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={errors.password ? 'password-error' : undefined}
          />
        </div>
        <p id="password-error" role="alert" className="col-span-2 row-start-3 text-xs text-destructive min-h-[1.25rem]">
          {errors.password?.message || ''}
        </p>
        <div className="col-start-2 row-start-1">
          <Link
            to="/forgot-password"
            className="link-target rounded text-xs font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-indigo-300"
          >
            Forgot password?
          </Link>
        </div>
      </div>

      {failure && <div key={failure.id} id="login-failure" role="alert" className="space-y-2 rounded-lg border border-red-500/40 bg-red-500/5 px-3 py-3 text-sm">
        <p className="flex items-start gap-2 font-medium text-red-700 dark:text-red-300"><AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{failure.text}</p>
        {failure.kind === 'credentials' && <p className="pl-6 text-xs text-muted-foreground">Check your email address and password, then try again. Forgot it? <Link to="/forgot-password" className="font-medium text-primary underline-offset-4 hover:underline dark:text-indigo-300">Reset your password</Link>.</p>}
        {failure.retry && <div className="pl-6"><Button type="button" variant="outline" size="sm" onClick={handleSubmit(onSubmit)}>Try again</Button></div>}
      </div>}

      <Button
        type="submit"
        disabled={isSubmitting}
        aria-busy={isSubmitting || undefined}
        className="h-11 w-full text-[15px]"
      >
        {isSubmitting ? (
          <span className="inline-flex items-center justify-center gap-2">
            <span className="loading-rocket inline-block" aria-hidden="true">🚀</span>
            <span>Signing in…</span>
          </span>
        ) : (
          'Sign in'
        )}
      </Button>
    </form>

    <p className="text-center text-sm text-muted-foreground">New to MashRoute? <Link to="/signup" className="font-medium text-primary underline-offset-4 hover:underline dark:text-indigo-300">Register your agency</Link></p>
  </div>;
}
