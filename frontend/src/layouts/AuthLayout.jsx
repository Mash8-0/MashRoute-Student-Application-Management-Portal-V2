import { Link, Outlet } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Toaster } from '../components/ui/toast';
import ThemeToggle from '../components/common/ThemeToggle';
import RouteLine from '../components/brand/RouteLine';

export function WordmarkText({ onNavy = false }) {
  return <>
    <img src="/logo-icon.png" alt="" className="h-10 w-10 shrink-0 object-contain" />
    <span className="flex flex-col gap-1">
      <span className="brand-wordmark text-lg font-extrabold leading-none tracking-tight">MashRoute</span>
      <span className={`brand-wordmark text-[9px] font-semibold uppercase leading-none tracking-[0.18em] ${onNavy ? 'opacity-90' : 'opacity-70'}`}>Student Application Management</span>
    </span>
  </>;
}

export const Wordmark = () => (
  <Link to="/" aria-label="MashRoute home" className="inline-flex items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
    <WordmarkText />
  </Link>
);

// Sign-in, recovery and company-status screens share one frame: a quiet single column for the form, and on wide screens
// a narrow navy panel showing the journey, complete. On phones the form comes first.
export function AuthShell({ children, wide = false }) {
  return <div className="min-h-dvh bg-background lg:grid lg:grid-cols-[minmax(320px,26rem)_minmax(0,1fr)]">
    <a href="#main-content" className="skip-link sr-only fixed left-3 top-3 z-[200] rounded-lg bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only">Skip to main content</a>
    <aside aria-hidden="true" className="navy-surface navy-accent hidden flex-col justify-between overflow-hidden rounded-none border-0 p-10 lg:flex">
      <div className="flex items-center gap-3"><WordmarkText onNavy /></div>
      <div>
        <RouteLine complete onNavy size="sm" label="Journey from application to arrival, complete" />
        <h2 className="mt-10 text-2xl font-semibold leading-snug tracking-tight">From first enquiry to arrival, in one place.</h2>
        <p className="on-navy-muted mt-3 text-sm leading-6">Counsellors, admins and agents work from the same application record.</p>
      </div>
      <p className="on-navy-muted text-xs">© {new Date().getFullYear()} MashRoute</p>
    </aside>
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between gap-3 p-4 sm:p-6">
        <div className="lg:hidden"><Wordmark /></div>
        <Link to="/" className="hidden items-center gap-1.5 rounded text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:inline-flex"><ArrowLeft size={14} aria-hidden="true" />MashRoute home</Link>
        <ThemeToggle />
      </header>
      <main id="main-content" tabIndex={-1} className={`mx-auto flex w-full flex-1 flex-col justify-center px-4 pb-12 outline-none sm:px-6 ${wide ? 'max-w-md' : 'max-w-sm'}`}>
        {children}
      </main>
      <p className="px-4 pb-6 text-center text-xs text-muted-foreground lg:hidden">© {new Date().getFullYear()} MashRoute</p>
    </div>
    <Toaster />
  </div>;
}

export default function AuthLayout() {
  return <AuthShell><Outlet /></AuthShell>;
}
