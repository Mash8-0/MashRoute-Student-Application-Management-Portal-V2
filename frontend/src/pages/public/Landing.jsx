import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { Building2, ClipboardList, CreditCard, FileText, FolderOpen, Mail, MapPin, Phone, ShieldCheck, UserCog, Users, Wallet, Workflow } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { useStaticMotion } from '../../hooks/useStaticMotion';
import JourneyDemo from './home/JourneyDemo';
import SiteHeader, { SECTIONS, Wordmark } from './home/SiteHeader';

// Home is a product story: one promise, the working sample, who uses it, what it covers, how to get in touch.
// Only configured or already-published contact details are shown (see frontend/.env.example).
const SUPPORT_EMAIL = import.meta.env.VITE_SUPPORT_EMAIL || 'support@mashroute.com';
const SUPPORT_PHONE = import.meta.env.VITE_SUPPORT_PHONE || '';
const OFFICE = import.meta.env.VITE_OFFICE_LOCATION || '';

const TEAMS = [
  { icon: ClipboardList, title: 'Counsellors', body: 'Start from their own follow-ups and missing documents, open the exact student or application section, and see what blocks each case.' },
  { icon: UserCog, title: 'Admins', body: 'See what needs attention across the agency, review and approve, track the admissions pipeline, and keep the finance statement and claim register.' },
  { icon: Wallet, title: 'Agents', body: 'Find their own students and applications, follow progress, and see their personal earnings without seeing agency finance.' },
];

const FEATURES = [
  { icon: Users, title: 'Student applications', body: 'One record per student and application, from enquiry to completion, with owner, stage and next action.' },
  { icon: Workflow, title: 'EMGS, visa and arrival stages', body: 'Structured stages with clear status and dates for offer, EMGS, fees and arrival.' },
  { icon: FolderOpen, title: 'Documents', body: 'Collect, verify and replace passports, transcripts and certificates, kept private and tied to the right application.' },
  { icon: FileText, title: 'Offer letters and LOE', body: 'Issue offer letters and Letters of Eligibility from your own templates.' },
  { icon: CreditCard, title: 'Payments and invoices', body: 'Record student payments, issue invoices and folios, and keep a traceable trail for each student.' },
  { icon: Building2, title: 'Agency branding', body: 'Each agency works in its own isolated space, with its own branding on documents and messages.' },
];

export default function Landing() {
  const demoHeading = useRef(null);
  const still = useStaticMotion();
  // Jump to a section, then move keyboard focus to its heading so the next Tab continues from there.
  const goTo = (id) => {
    const section = document.getElementById(id);
    if (!section) return;
    section.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
    (id === 'workflow' ? demoHeading.current : section.querySelector('h2'))?.focus({ preventScroll: true });
  };

  return <div className="min-h-dvh bg-background text-foreground">
    <a href="#main-content" className="skip-link sr-only fixed left-3 top-3 z-[200] rounded-lg bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only">Skip to main content</a>
    <SiteHeader goTo={goTo} />

    <main id="main-content" tabIndex={-1} className="outline-none">
      <section aria-labelledby="home-title" className="mx-auto grid max-w-6xl gap-10 px-4 pb-14 pt-10 sm:px-6 sm:pt-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-center lg:gap-14 lg:pb-20">
        <div>
          <h1 id="home-title" className="text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl">Manage student applications from first enquiry to arrival.</h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground">MashRoute gives education consultancies one record for every student: enquiry, documents, offer, EMGS, payments and arrival, with a clear next step for the whole team.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg"><Link to="/signup">Register your agency</Link></Button>
            <Button size="lg" variant="outline" onClick={() => goTo('workflow')}>Explore the workflow</Button>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">Already registered? <Link to="/login" className="font-medium text-primary underline-offset-4 hover:underline dark:text-indigo-300">Sign in</Link></p>
        </div>
        <JourneyDemo headingRef={demoHeading} />
      </section>

      <section id="teams" aria-labelledby="teams-title" className="scroll-mt-20 border-y border-border bg-muted/30">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 id="teams-title" tabIndex={-1} className="text-2xl font-bold tracking-tight outline-none sm:text-3xl">One record, three ways to work</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Each role starts from its own first task and only sees what it is allowed to see.</p>
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {TEAMS.map(({ icon: Icon, title, body }) => <li key={title} className="rounded-xl border border-border bg-card p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary dark:text-indigo-300"><Icon size={20} aria-hidden="true" /></span>
              <h3 className="mt-4 text-base font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{body}</p>
            </li>)}
          </ul>
        </div>
      </section>

      <section id="features" aria-labelledby="features-title" className="scroll-mt-20">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 id="features-title" tabIndex={-1} className="text-2xl font-bold tracking-tight outline-none sm:text-3xl">What it covers</h2>
          <ul className="mt-8 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, body }) => <li key={title} className="flex gap-3">
              <Icon size={20} className="mt-0.5 shrink-0 text-primary dark:text-indigo-300" aria-hidden="true" />
              <div><h3 className="text-sm font-semibold">{title}</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">{body}</p></div>
            </li>)}
          </ul>
          <p className="mt-8 flex items-center gap-2 text-sm text-muted-foreground"><ShieldCheck size={16} aria-hidden="true" />Access is role-based and every agency's data is kept separate.</p>
        </div>
      </section>

      <section id="contact" aria-labelledby="contact-title" className="scroll-mt-20 border-t border-border bg-muted/30">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-14 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 id="contact-title" tabIndex={-1} className="text-2xl font-bold tracking-tight outline-none sm:text-3xl">Talk to us</h2>
            <ul className="mt-4 space-y-2 text-sm">
              <li className="flex items-center gap-2"><Mail size={16} className="text-muted-foreground" aria-hidden="true" /><a href={`mailto:${SUPPORT_EMAIL}`} className="link-target font-medium text-primary underline-offset-4 hover:underline dark:text-indigo-300">{SUPPORT_EMAIL}</a></li>
              {SUPPORT_PHONE && <li className="flex items-center gap-2"><Phone size={16} className="text-muted-foreground" aria-hidden="true" /><a href={`tel:${SUPPORT_PHONE.replace(/[^+\d]/g, '')}`} className="font-medium">{SUPPORT_PHONE}</a></li>}
              {OFFICE && <li className="flex items-center gap-2"><MapPin size={16} className="text-muted-foreground" aria-hidden="true" />{OFFICE}</li>}
            </ul>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg"><Link to="/signup">Register your agency</Link></Button>
            <Button asChild size="lg" variant="outline"><Link to="/login">Sign in</Link></Button>
          </div>
        </div>
      </section>
    </main>

    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
        <Wordmark />
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
          <Link to="/login" className="link-target rounded hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Sign in</Link>
          <Link to="/signup" className="link-target rounded hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Register your agency</Link>
          {SECTIONS.map(({ id, label }) => <a key={id} href={`#${id}`} onClick={(event) => { event.preventDefault(); goTo(id); }} className="link-target rounded hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{label}</a>)}
        </nav>
        <p className="text-xs text-muted-foreground">© {new Date().getFullYear()} MashRoute</p>
      </div>
    </footer>
  </div>;
}
