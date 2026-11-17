import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, LogOut, MailCheck, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { authAPI } from '../../api/endpoints';
import { roleHome } from '../../lib/roleHome';
import { AuthShell } from '../../layouts/AuthLayout';
import { Button } from '../../components/ui/button';

export default function PendingApproval() {
  const navigate = useNavigate();
  const { user, logout, updateUser } = useAuthStore();
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState(null);
  const companyName = user?.tenant?.name;
  const supportEmail = import.meta.env.VITE_SUPPORT_EMAIL || 'support@mashroute.com';

  const signOut = async () => {
    try {
      await authAPI.logout();
    } catch {
      /* signing out locally is enough */
    }
    logout();
    navigate('/login');
  };

  // Recovery action: ask the server again instead of making the person sign out and in. Approval moves them to their workspace.
  const check = async () => {
    setChecking(true);
    setResult(null);
    try {
      const tenant = (await authAPI.companyStatus()).data.data.tenant;
      if (tenant?.status === 'ACTIVE') {
        const fresh = (await authAPI.getProfile()).data.data; // allowed now that the company is active
        updateUser(fresh);
        navigate(roleHome(fresh), { replace: true });
      } else if (tenant?.status === 'REJECTED') {
        updateUser({ tenant: { ...user.tenant, status: 'REJECTED', rejectionReason: tenant.rejectionReason } });
        navigate('/rejected', { replace: true });
      } else {
        setResult({ ok: true, text: 'Still waiting for approval. We checked just now.' });
      }
    } catch {
      setResult({ ok: false, text: 'The status could not be checked. Try again in a moment.' });
    } finally {
      setChecking(false);
    }
  };

  return (
    <AuthShell wide>
      <div className="space-y-6" data-testid="pending-approval">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300">
          <Clock size={22} aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Your application is under review
            <span className="sr-only"> — Waiting for approval</span>
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {companyName ? (
              <>Your account for <strong className="font-semibold text-foreground">{companyName}</strong> is waiting for platform approval.</>
            ) : (
              'Your account is waiting for platform approval.'
            )}{' '}
            Our team is reviewing your company credentials. You will reach your workspace as soon as it is approved.
          </p>
        </div>
        <ul className="space-y-3 text-sm text-muted-foreground">
          <li className="flex items-start gap-2.5">
            <ShieldCheck size={16} className="mt-0.5 shrink-0 text-primary dark:text-indigo-300" aria-hidden="true" />
            <span>We are reviewing your company details and verification documents.</span>
          </li>
          <li className="flex items-start gap-2.5">
            <MailCheck size={16} className="mt-0.5 shrink-0 text-primary dark:text-indigo-300" aria-hidden="true" />
            <span>You will receive an email notification once your account is approved.</span>
          </li>
        </ul>
        {result && (
          <p role="status" className={`text-sm ${result.ok ? 'text-muted-foreground' : 'font-medium text-red-700 dark:text-red-300'}`}>
            {result.text}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={check}
            disabled={checking}
            aria-busy={checking || undefined}
          >
            {checking ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="loading-rocket inline-block" aria-hidden="true">🚀</span>
                <span>Checking…</span>
              </span>
            ) : (
              <>
                <RefreshCw size={16} aria-hidden="true" />
                Check approval status
              </>
            )}
          </Button>
          <Button variant="outline" onClick={signOut}>
            <LogOut size={16} aria-hidden="true" />
            Sign out
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Need help? Contact{' '}
          <a href={`mailto:${supportEmail}`} className="text-primary underline-offset-4 hover:underline dark:text-indigo-300">
            {supportEmail}
          </a>
        </p>
      </div>
    </AuthShell>
  );
}
