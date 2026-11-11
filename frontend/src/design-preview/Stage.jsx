import { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, RotateCcw } from 'lucide-react';
import { Button } from '../components/ui/button';
import Segmented from './ui/Segmented';
import { useElementWidth } from './ui/hooks';

// The review page: both concepts, desktop and phone, switchable theme / data state / motion.
// Each concept runs in its own iframe, so the phone frame really is 390 px wide and the mobile layout is the real one.
const CONCEPTS = [{ value: 'a', label: 'A · Profit first' }, { value: 'b', label: 'B · Claims first' }];
const DEVICES = [{ value: 'desktop', label: 'Desktop' }, { value: 'phone', label: 'Phone' }, { value: 'both', label: 'Both' }];
const THEMES = [{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }];
const STATES = [{ value: 'normal', label: 'Normal' }, { value: 'slow', label: 'Slow' }, { value: 'empty', label: 'Empty' }, { value: 'error', label: 'Error' }];
const MOTIONS = [{ value: 'system', label: 'System' }, { value: 'reduced', label: 'Reduced' }];

const SUITS = {
  a: 'Suits the tenant admin who opens Finance asking “how are we doing?” and wants the profit answer before the to-do list.',
  b: 'Suits the admin who works the claim queue every day and wants profit only as context beside the work.',
};
const DESKTOP = { w: 1360, h: 860 };
const PHONE = { w: 390, h: 844, bezel: 10 };
const ORIGIN = window.location.origin;

const pick = (value, options, fallback) => (options.some((option) => option.value === value) ? value : fallback);
function readInitial() {
  const query = new URLSearchParams(window.location.search);
  let theme = query.get('theme');
  if (!THEMES.some((option) => option.value === theme)) { try { theme = window.localStorage.getItem('mashroute-theme'); } catch { theme = null; } } // read-only
  if (!THEMES.some((option) => option.value === theme)) theme = window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  return { concept: pick(query.get('concept'), CONCEPTS, 'a'), device: pick(query.get('device'), DEVICES, 'both'), theme, scenario: pick(query.get('state'), STATES, 'normal'), motion: pick(query.get('motion'), MOTIONS, 'system') };
}

const frameUrl = (concept, config) => `${window.location.pathname}?frame=${concept}&theme=${config.theme}&state=${config.scenario}&motion=${config.motion}#/finance`;

function FrameView({ concept, config, kind, scale, width, register }) {
  const [src] = useState(() => frameUrl(concept, config)); // fixed at mount: later changes reach the frame by message, never by reload
  const phone = kind === 'phone';
  const w = phone ? PHONE.w : width, h = phone ? PHONE.h : DESKTOP.h, pad = phone ? PHONE.bezel : 0;
  return <figure className="m-0 shrink-0" data-testid={`frame-${kind}`}>
    <div style={{ width: (w + pad * 2) * scale, height: (h + pad * 2) * scale }} className="relative">
      <div style={{ width: w + pad * 2, height: h + pad * 2, transform: `scale(${scale})`, transformOrigin: 'top left', padding: pad }}
        className={phone ? 'absolute left-0 top-0 rounded-[34px] bg-slate-900 shadow-premium ring-1 ring-black/10' : 'absolute left-0 top-0 overflow-hidden rounded-xl border border-border shadow-premium'}>
        <iframe ref={(element) => register(`${concept}-${kind}`, element)} title={`Finance concept ${concept.toUpperCase()} — ${phone ? 'phone' : 'desktop'} view`} src={src}
          style={{ width: w, height: h }} className={phone ? 'block rounded-[26px] border-0 bg-background' : 'block border-0 bg-background'} />
      </div>
    </div>
    <figcaption className="mt-2 flex items-center justify-between gap-3 text-xs text-muted-foreground" style={{ width: (w + pad * 2) * scale }}>
      <span>{phone ? `Phone · ${PHONE.w} × ${PHONE.h}` : `Desktop · ${width} × ${DESKTOP.h}`}</span>
      <a href={frameUrl(concept, config)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-indigo-300">Open full size<ExternalLink size={12} aria-hidden="true" /></a>
    </figcaption>
  </figure>;
}

function Control({ label, children }) {
  return <div className="flex items-center gap-2"><span className="text-xs font-medium text-muted-foreground">{label}</span>{children}</div>;
}

export default function Stage() {
  const [config, setConfig] = useState(readInitial);
  const [areaRef, available] = useElementWidth();
  const frames = useRef({});
  const set = (patch) => setConfig((previous) => ({ ...previous, ...patch }));
  const register = useCallback((id, element) => { frames.current[id] = element; }, []);
  const send = useCallback((payload) => Object.values(frames.current).forEach((element) => element?.contentWindow?.postMessage({ type: 'fp-config', ...payload }, ORIGIN)), []);

  useEffect(() => { document.documentElement.classList.toggle('dark', config.theme === 'dark'); }, [config.theme]);
  useEffect(() => { send({ theme: config.theme }); }, [config.theme, send]);
  useEffect(() => { send({ motion: config.motion }); }, [config.motion, send]);
  const mounted = useRef(false);
  useEffect(() => { if (mounted.current) send({ scenario: config.scenario }); mounted.current = true; }, [config.scenario, send]);
  useEffect(() => {
    const query = new URLSearchParams({ concept: config.concept, device: config.device, theme: config.theme, state: config.scenario, motion: config.motion });
    window.history.replaceState(null, '', `${window.location.pathname}?${query}`);
  }, [config]);
  useEffect(() => {
    const onMessage = (event) => { if (event.origin === ORIGIN && event.data?.type === 'fp-config' && event.data.theme) set({ theme: event.data.theme }); };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const room = Math.max(available, 320);
  const phoneOuter = PHONE.w + PHONE.bezel * 2;
  const desktopWidth = config.device === 'desktop' ? Math.max(1280, Math.min(room, 1680)) : DESKTOP.w;
  const scale = config.device === 'both' ? Math.min(1, (room - 8) / (DESKTOP.w + 28 + phoneOuter)) : config.device === 'phone' ? Math.min(1, room / phoneOuter) : Math.min(1, room / desktopWidth);
  const showDesktop = config.device !== 'phone', showPhone = config.device !== 'desktop';

  return <div className="min-h-dvh bg-muted/40" data-testid="stage">
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex max-w-[1800px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <img src="/logo-icon.png" alt="" className="h-9 w-9 object-contain" />
          <div><h1 className="text-base font-bold tracking-tight">Finance concepts <span className="brand-wordmark">· MashRoute V2</span></h1>
            <p className="text-xs text-muted-foreground">Two working previews · same sample records, period and currency · all data is synthetic</p></div>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Control label="Concept"><Segmented label="Concept" value={config.concept} options={CONCEPTS} onChange={(concept) => set({ concept })} /></Control>
          <Control label="Device"><Segmented label="Device" value={config.device} options={DEVICES} onChange={(device) => set({ device })} /></Control>
          <Control label="Theme"><Segmented label="Theme" value={config.theme} options={THEMES} onChange={(theme) => set({ theme })} /></Control>
          <Control label="Data"><Segmented label="Data state" value={config.scenario} options={STATES} onChange={(scenario) => set({ scenario })} /></Control>
          <Control label="Motion"><Segmented label="Motion" value={config.motion} options={MOTIONS} onChange={(motion) => set({ motion })} /></Control>
          <Button variant="ghost" size="sm" onClick={() => send({ scenario: config.scenario })} title="Clear cached answers and start the selected data state again"><RotateCcw size={14} aria-hidden="true" />Reset data</Button>
        </div>
      </div>
    </header>

    <div className="mx-auto max-w-[1800px] px-4 py-5 sm:px-6">
      <div ref={areaRef}>
        <p className="max-w-4xl text-sm leading-6" data-testid="suits"><strong className="font-semibold">{CONCEPTS.find((option) => option.value === config.concept).label}.</strong> {SUITS[config.concept]}</p>
        <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
          <li>Switch the period and currency (try Slow, then change them quickly).</li>
          <li>Expand the amber <strong>Partial</strong> commission: advance, claim and partial receipt in order.</li>
          <li>Open its application, then press Back: period, currency, open rows, scroll and focus return.</li>
        </ul>
        <div className={`mt-5 flex items-start justify-center gap-7 ${config.device === 'both' ? 'flex-nowrap' : 'flex-wrap'}`}>
          {showDesktop && <FrameView key={`${config.concept}-desktop`} concept={config.concept} config={config} kind="desktop" scale={scale} width={desktopWidth} register={register} />}
          {showPhone && <FrameView key={`${config.concept}-phone`} concept={config.concept} config={config} kind="phone" scale={scale} width={PHONE.w} register={register} />}
        </div>
      </div>
    </div>
  </div>;
}
