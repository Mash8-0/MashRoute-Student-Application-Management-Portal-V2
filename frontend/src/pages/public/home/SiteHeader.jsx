import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import Drawer from '../../../components/ui/Drawer';
import ThemeToggle from '../../../components/common/ThemeToggle';

export const SECTIONS = [
  { id: 'workflow', label: 'Workflow' },
  { id: 'teams', label: 'Teams' },
  { id: 'features', label: 'Features' },
  { id: 'contact', label: 'Contact' },
];

export function Wordmark() {
  return <Link to="/" aria-label="MashRoute home" className="inline-flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
    <img src="/logo-icon.png" alt="" className="h-9 w-9 object-contain" />
    <span className="flex flex-col gap-0.5"><span className="brand-wordmark text-base font-extrabold leading-none tracking-tight">MashRoute</span>
      <span className="brand-wordmark hidden text-[8.5px] font-semibold uppercase leading-none tracking-[0.16em] opacity-70 min-[420px]:block">Student Application Management</span></span>
  </Link>;
}

// The same destinations are reachable from the header, the phone menu and the footer.
export default function SiteHeader({ goTo }) {
  const [open, setOpen] = useState(false);
  const target = useRef(null);
  // From the menu, remember the section and jump once the drawer has closed, so focus lands on the section, not back on the button.
  const pick = (event, id) => { event.preventDefault(); if (open) { target.current = id; setOpen(false); } else goTo(id); };
  const afterClose = () => { const id = target.current; target.current = null; if (!id) return false; goTo(id); return true; };
  return <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85">
    <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
      <Wordmark />
      <nav aria-label="Sections" className="hidden items-center gap-6 md:flex">
        {SECTIONS.map(({ id, label }) => <a key={id} href={`#${id}`} onClick={(event) => pick(event, id)} className="rounded text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{label}</a>)}
      </nav>
      <div className="flex items-center gap-1.5 sm:gap-2">
        <ThemeToggle />
        <Button asChild variant="ghost" size="sm"><Link to="/login">Sign in</Link></Button>
        <Button asChild size="sm" className="hidden sm:inline-flex"><Link to="/signup">Register your agency</Link></Button>
        <Button variant="outline" size="icon" className="md:hidden" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}><Menu className="h-4 w-4" aria-hidden="true" /></Button>
      </div>
    </div>
    <Drawer open={open} onOpenChange={setOpen} edge="right" phoneEdge="right" title="Menu" description="Sections and account links" className="max-w-[300px]" onCloseAutoFocus={afterClose}>
      <nav aria-label="Menu" className="flex flex-col gap-1 p-3">
        {SECTIONS.map(({ id, label }) => <a key={id} href={`#${id}`} onClick={(event) => pick(event, id)} className="rounded-lg px-3 py-3 text-sm font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{label}</a>)}
        <div className="mt-3 flex flex-col gap-2 border-t border-border pt-4">
          <Button asChild><Link to="/signup" onClick={() => setOpen(false)}>Register your agency</Link></Button>
          <Button asChild variant="outline"><Link to="/login" onClick={() => setOpen(false)}>Sign in</Link></Button>
        </div>
      </nav>
    </Drawer>
  </header>;
}
