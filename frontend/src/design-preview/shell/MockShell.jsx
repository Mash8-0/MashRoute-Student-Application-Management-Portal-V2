import { useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { ArchiveRestore, BarChart3, Bell, BookOpen, CalendarDays, ClipboardCheck, CreditCard, FileText, Globe, GraduationCap, LayoutDashboard, LogOut, Menu, Moon, Settings, Sun, Users, X } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { cn } from '../../lib/utils';
import Drawer from '../ui/Drawer';
import { usePreview } from '../state/PreviewContext';

// A look-alike of the portal shell (sidebar, toolbar, scrolling main) for a tenant admin.
// It deliberately does not import the portal's Sidebar/Navbar: those read the persisted auth session and theme stores,
// and this preview must never touch either.
const NAV = [['Dashboard', LayoutDashboard], ['Students', GraduationCap], ['Applications', FileText], ['Tasks', ClipboardCheck], ['Documents', BookOpen], ['Finance', CreditCard], ['Communications', Bell], ['Agents', Users], ['Staff', Users], ['Universities', Globe], ['Intakes', CalendarDays], ['Analytics', BarChart3], ['Restore', ArchiveRestore], ['Settings', Settings]];
const TENANT = 'Aurora Education Partners';

function SidebarBody({ onPick }) {
  return <div className="flex h-full flex-col bg-card">
    <div className="flex h-20 shrink-0 items-center gap-3 border-b border-border px-4">
      <img src="/logo-icon.png" alt="" className="h-10 w-10 shrink-0 object-contain" />
      <div className="flex min-w-0 flex-col justify-center gap-[4px]">
        <span className="brand-wordmark text-[15px] font-extrabold leading-none tracking-tight">MashRoute</span>
        <span className="brand-wordmark whitespace-nowrap text-[8.5px] font-semibold uppercase leading-none tracking-[0.12em] opacity-65">Student App. Management</span>
      </div>
    </div>
    <div className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-[10px] font-bold text-primary dark:text-indigo-300" aria-hidden="true">AE</span>
      <span className="truncate text-sm font-semibold">{TENANT}</span>
    </div>
    <nav aria-label="Main navigation" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 py-4">
      {NAV.map(([label, Icon]) => {
        const active = label === 'Finance';
        return <button key={label} type="button" aria-current={active ? 'page' : undefined} onClick={() => onPick(label, active)}
          className={cn('sidebar-link w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', active && 'active text-primary hover:bg-primary/10 dark:text-indigo-300')}>
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{label}
        </button>;
      })}
    </nav>
    <div className="shrink-0 space-y-1 border-t border-border p-3">
      <div className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground"><LogOut className="h-4 w-4" aria-hidden="true" />Sign Out</div>
      <div className="flex items-center gap-3 rounded-lg px-3 py-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary dark:text-indigo-300" aria-hidden="true">AP</span>
        <div className="min-w-0"><p className="truncate text-xs font-semibold">Amina Preview</p><p className="truncate text-xs text-muted-foreground">TENANT ADMIN</p></div>
      </div>
    </div>
  </div>;
}

function Notice() {
  const { notice, dismissNotice } = usePreview();
  if (!notice) return null;
  return <div role="status" aria-live="polite" data-testid="notice" className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex justify-center px-3">
    <div className="pointer-events-auto flex max-w-md items-start gap-3 rounded-xl border border-border bg-popover px-4 py-3 text-sm text-popover-foreground shadow-premium">
      <p className="min-w-0 flex-1">{notice.text}</p>
      <button type="button" onClick={dismissNotice} aria-label="Dismiss message" className="-mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><X size={14} aria-hidden="true" /></button>
    </div>
  </div>;
}

export default function MockShell({ concept }) {
  const { theme, setTheme, notify } = usePreview();
  const scrollerRef = useRef(null);
  const [menu, setMenu] = useState(false);
  const location = useLocation();
  const pick = (label, active) => { setMenu(false); if (!active) notify(`“${label}” is not part of this preview.`); };

  return <div className="portal-shell flex h-dvh overflow-hidden bg-background" data-concept-frame={concept}>
    <a href="#main-content" onClick={(event) => { event.preventDefault(); scrollerRef.current?.focus(); }} className="skip-link sr-only fixed left-3 top-3 z-[200] rounded-lg bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only">Skip to main content</a>
    <div className="portal-navigation hidden h-full w-60 shrink-0 border-r border-border md:block"><SidebarBody onPick={pick} /></div>
    <Drawer open={menu} onOpenChange={setMenu} edge="left" bare title="Main navigation" description="Choose a MashRoute workspace."><SidebarBody onPick={pick} /></Drawer>
    <div className="portal-body flex min-w-0 flex-1 flex-col overflow-hidden">
      <header className="portal-toolbar flex h-16 shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-3 sm:px-6">
        <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open navigation" onClick={() => setMenu(true)}><Menu className="h-5 w-5" aria-hidden="true" /></Button>
        <div className="ml-1 min-w-0 sm:ml-0">
          <p data-testid="active-role" className="text-xs font-semibold capitalize">tenant admin</p>
          <p className="hidden max-w-[30vw] truncate text-xs text-muted-foreground sm:block">{TENANT}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span className="rounded-full border border-border bg-muted/60 px-2 py-1 text-[10px] font-semibold text-foreground/70 sm:px-2.5 sm:text-[11px]">Sample data</span>
          <Button variant="ghost" size="icon" aria-label="Toggle color theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="h-9 w-9">{theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}</Button>
          <Button variant="ghost" size="icon" aria-label="Notifications" className="h-9 w-9" onClick={() => notify('Notifications are not part of this preview.')}><Bell className="h-4 w-4" aria-hidden="true" /></Button>
          <span className="hidden h-9 w-9 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary dark:text-indigo-300 sm:flex" aria-hidden="true">AP</span>
        </div>
      </header>
      <main id="main-content" ref={scrollerRef} tabIndex={-1} data-testid="scroller" className="portal-main min-h-0 flex-1 overflow-y-auto focus:outline-none">
        <div key={location.pathname.split('/')[1]} className="app-page-content mx-auto max-w-[1600px] space-y-6 p-3 sm:p-6">
          <Outlet context={{ scrollerRef }} />
        </div>
      </main>
    </div>
    <Notice />
  </div>;
}
