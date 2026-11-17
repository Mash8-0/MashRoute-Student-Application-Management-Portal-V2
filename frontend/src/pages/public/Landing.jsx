import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown, ArrowRight, Building2, Check, ClipboardList, CreditCard,
  FileText, FolderOpen, Mail, MapPin, Phone, ShieldCheck, UserCog, Users,
  Wallet, Workflow,
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { useStaticMotion } from '../../hooks/useStaticMotion';
import JourneyDemo, { STAGES } from './home/JourneyDemo';
import SiteHeader, { SECTIONS, Wordmark } from './home/SiteHeader';
import '../../styles/home.css';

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
  const story = useRef(null);
  const visibleChapters = useRef(new Map());
  const [activeStage, setActiveStage] = useState(0);
  const still = useStaticMotion();

  const goTo = useCallback((id, updateHistory = true) => {
    const section = document.getElementById(id);
    if (!section) return;
    if (updateHistory && window.location.hash !== `#${id}`) window.history.pushState(null, '', `#${id}`);
    section.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
    (id === 'workflow' ? demoHeading.current : section.querySelector('h2'))?.focus({ preventScroll: true });
  }, [still]);

  useEffect(() => {
    const chapters = story.current?.querySelectorAll('[data-journey-step]');
    if (!chapters?.length || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const index = Number(entry.target.dataset.journeyStep);
        if (entry.isIntersecting) visibleChapters.current.set(index, entry.intersectionRatio);
        else visibleChapters.current.delete(index);
      });
      const visible = [...visibleChapters.current.entries()].sort((a, b) => b[1] - a[1]);
      if (visible.length) setActiveStage(visible[0][0]);
    }, { rootMargin: '-18% 0px -48% 0px', threshold: [0, 0.2, 0.45, 0.7] });
    chapters.forEach((chapter) => observer.observe(chapter));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const restoreAnchor = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }));
    };
    restoreAnchor();
    window.addEventListener('popstate', restoreAnchor);
    return () => window.removeEventListener('popstate', restoreAnchor);
  }, []);

  const previewChapter = (index) => {
    setActiveStage(index);
    goTo('workflow');
  };

  return <div className="public-home min-h-dvh bg-background text-foreground">
    <a href="#main-content" className="skip-link sr-only fixed left-3 top-3 z-[200] rounded-lg bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only">Skip to main content</a>
    <SiteHeader goTo={goTo} />

    <main id="main-content" tabIndex={-1} className="outline-none">
      <section ref={story} aria-labelledby="home-title" className="home-story">
        <div className="home-ambient" aria-hidden="true"><span /><span /><span /></div>
        <div className="home-story-grid">
          <div className="home-hero-copy">
            <div>
              <p className="home-eyebrow"><span aria-hidden="true" /> Admissions, connected end to end</p>
              <h1 id="home-title">Manage student applications from <span>first enquiry to arrival.</span></h1>
              <p className="home-lede">MashRoute gives education consultancies one record for every student: enquiry, documents, offer, EMGS, payments and arrival, with a clear next step for the whole team.</p>
              <div className="home-actions">
                <Button asChild size="lg"><Link to="/signup">Register your agency<ArrowRight size={17} aria-hidden="true" /></Link></Button>
                <Button size="lg" variant="outline" onClick={() => goTo('workflow')}>Explore the workflow<ArrowDown size={16} aria-hidden="true" /></Button>
              </div>
              <p className="home-signin">Already registered? <Link to="/login">Sign in</Link></p>
              <ul className="home-proof" aria-label="Product principles">
                {['One shared case', 'Clear next actions', 'Private by design'].map((item) => <li key={item}><Check size={13} aria-hidden="true" />{item}</li>)}
              </ul>
            </div>
            <a className="home-scroll-cue" href="#journey-application" onClick={(event) => { event.preventDefault(); goTo('journey-application'); }}>
              <span>Follow Aisha’s journey</span><ArrowDown size={15} aria-hidden="true" />
            </a>
          </div>

          <div className="home-preview-column">
            <div className="home-preview-sticky"><JourneyDemo headingRef={demoHeading} index={activeStage} onIndexChange={setActiveStage} /></div>
          </div>

          <div className="home-chapters" aria-labelledby="journey-chapters-title">
            <div className="home-chapters-intro">
              <p className="home-section-kicker">The MashRoute journey</p>
              <h2 id="journey-chapters-title" tabIndex={-1} className="outline-none">Four stages.<br />One continuous record.</h2>
              <p>Every chapter adds context to the same application—not another disconnected tool.</p>
            </div>
            {STAGES.map((stage, index) => <article
              key={stage.key}
              id={`journey-${stage.key}`}
              data-journey-step={index}
              className={`home-chapter scroll-mt-24 ${activeStage === index ? 'is-active' : ''}`}
              aria-labelledby={`journey-${stage.key}-title`}
            >
              <div className="home-chapter-marker" aria-hidden="true"><span>{String(index + 1).padStart(2, '0')}</span></div>
              <div className="home-chapter-copy">
                <p className="home-chapter-label">{stage.label} <span>·</span> {stage.date}</p>
                <h3 id={`journey-${stage.key}-title`}>{stage.chapterTitle}</h3>
                <p className="home-chapter-body">{stage.chapterBody}</p>
                <dl className="home-chapter-facts">
                  <div><dt>Document</dt><dd>{stage.document}</dd></div>
                  <div><dt>Next action</dt><dd>{stage.next}</dd></div>
                </dl>
                <button type="button" className="home-chapter-preview" onClick={() => previewChapter(index)} aria-label={`Preview ${stage.label} stage`}>
                  Preview {stage.label} stage <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            </article>)}
          </div>
        </div>
      </section>

      <section id="teams" aria-labelledby="teams-title" className="home-section home-teams scroll-mt-20">
        <div className="home-section-inner">
          <p className="home-section-kicker">Built around real admissions work</p>
          <h2 id="teams-title" tabIndex={-1} className="outline-none">One record, three ways to work</h2>
          <p className="home-section-lede">Each role starts from its own first task and only sees what it is allowed to see.</p>
          <ul className="home-team-grid">
            {TEAMS.map(({ icon: Icon, title, body }, index) => <li key={title}>
              <div className="home-card-top"><span className="home-feature-icon"><Icon size={20} aria-hidden="true" /></span><span className="home-card-number">0{index + 1}</span></div>
              <h3>{title}</h3><p>{body}</p>
            </li>)}
          </ul>
        </div>
      </section>

      <section id="features" aria-labelledby="features-title" className="home-section scroll-mt-20">
        <div className="home-section-inner">
          <div className="home-feature-heading"><div><p className="home-section-kicker">Less chasing. More moving forward.</p><h2 id="features-title" tabIndex={-1} className="outline-none">What it covers</h2></div><p className="home-section-lede">The tools staff need to keep a case complete, compliant and easy to hand over.</p></div>
          <ul className="home-feature-grid">
            {FEATURES.map(({ icon: Icon, title, body }) => <li key={title}><Icon size={20} aria-hidden="true" /><div><h3>{title}</h3><p>{body}</p></div></li>)}
          </ul>
          <p className="home-privacy"><ShieldCheck size={17} aria-hidden="true" />Access is role-based and every agency&apos;s data is kept separate.</p>
        </div>
      </section>

      <section id="contact" aria-labelledby="contact-title" className="home-contact scroll-mt-20">
        <div className="home-contact-panel">
          <div><p className="home-section-kicker">Your next application can be clearer</p><h2 id="contact-title" tabIndex={-1} className="outline-none">Bring every journey into focus.</h2><p>Register your agency, or talk to us about your admissions workflow.</p></div>
          <div className="home-contact-actions">
            <Button asChild size="lg"><Link to="/signup">Register your agency<ArrowRight size={16} aria-hidden="true" /></Link></Button>
            <Button asChild size="lg" variant="outline"><Link to="/login">Sign in</Link></Button>
          </div>
          <ul className="home-contact-details">
            <li><Mail size={16} aria-hidden="true" /><a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></li>
            {SUPPORT_PHONE && <li><Phone size={16} aria-hidden="true" /><a href={`tel:${SUPPORT_PHONE.replace(/[^+\d]/g, '')}`}>{SUPPORT_PHONE}</a></li>}
            {OFFICE && <li><MapPin size={16} aria-hidden="true" />{OFFICE}</li>}
          </ul>
        </div>
      </section>
    </main>

    <footer className="home-footer">
      <div><Wordmark /><nav aria-label="Footer"><Link to="/login">Sign in</Link><Link to="/signup">Register your agency</Link>{SECTIONS.map(({ id, label }) => <a key={id} href={`#${id}`} onClick={(event) => { event.preventDefault(); goTo(id); }}>{label}</a>)}</nav><p>© {new Date().getFullYear()} MashRoute</p></div>
    </footer>
  </div>;
}
