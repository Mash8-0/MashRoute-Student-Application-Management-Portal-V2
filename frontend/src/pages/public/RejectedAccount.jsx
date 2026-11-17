import { useNavigate } from 'react-router-dom';
import { LogOut, Mail, XCircle } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { authAPI } from '../../api/endpoints';
import { AuthShell } from '../../layouts/AuthLayout';
import { Button } from '../../components/ui/button';

export default function RejectedAccount() {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const companyName = user?.tenant?.name;
  const reason = user?.tenant?.rejectionReason;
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

  return (
    <AuthShell wide>
      <div className="space-y-6" data-testid="rejected-account">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-red-500/10 text-red-700 dark:text-red-300">
          <XCircle size={22} aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Account request not approved</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {companyName ? (
              <>The request for <strong className="font-semibold text-foreground">{companyName}</strong> was not approved.</>
            ) : (
              'Your account request was not approved.'
            )}{' '}
            Contact support to discuss the decision and what can be corrected.
          </p>
        </div>
        {reason && (
          <div className="rounded-lg border border-border bg-muted/40 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Reason given</p>
            <p className="mt-1 break-words text-sm">{reason}</p>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <a href={`mailto:${supportEmail}`}>
              <Mail size={16} aria-hidden="true" />Contact support
            </a>
          </Button>
          <Button variant="outline" onClick={signOut}>
            <LogOut size={16} aria-hidden="true" />Sign out
          </Button>
        </div>
      </div>
    </AuthShell>
  );
}
