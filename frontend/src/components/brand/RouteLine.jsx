import { useRef } from 'react';
import { Check } from 'lucide-react';
import { cn } from '../../lib/utils';

export const JOURNEY = [
  { key: 'application', label: 'Application' },
  { key: 'offer', label: 'Offer' },
  { key: 'emgs', label: 'EMGS' },
  { key: 'arrival', label: 'Arrival' },
];

// The MashRoute route: a thin gradient line through stops. One brand device, three meanings:
//   Home  – the student's journey, with a single marker the visitor moves (interactive, onSelect)
//   Login – the same journey, complete
//   Applications – the current stage of a case
// Interactive routes are a radiogroup (arrow keys, Home/End, one tab stop); static ones are an ordered list.
export default function RouteLine({ stops = JOURNEY, index = 0, complete = false, showComplete = false, onSelect, label = 'Student journey', draw = false, onNavy = false, size = 'md', className }) {
  const refs = useRef([]);
  const n = stops.length;
  const last = Math.max(n - 1, 1);
  const active = complete ? n - 1 : index;
  const fill = complete || showComplete ? 1 : index / last;
  const markerFill = complete ? 1 : index / last;
  const interactive = typeof onSelect === 'function';
  const node = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
  const textSize = size === 'sm' ? 'text-[11px]' : 'text-xs';

  const onKeyDown = (event, i) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    let next = step == null ? null : (i + step + n) % n;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = n - 1;
    if (next == null) return;
    event.preventDefault();
    refs.current[next]?.focus();
    onSelect(next, stops[next]);
  };

  const renderStop = (stop, i) => {
    const done = complete || i < active, current = !complete && i === active;
    const dot = <span aria-hidden="true" className={cn('relative z-10 flex items-center justify-center rounded-full border-2 transition-colors duration-150',
      node, done ? 'border-transparent text-white [background:var(--brand-gradient)]' : current ? 'border-primary bg-card' : onNavy ? 'border-white/30 bg-[hsl(var(--navy))]' : 'border-border bg-card')}>
      {done && <Check size={size === 'sm' ? 9 : 11} strokeWidth={3} />}
      {current && <span className="h-2 w-2 rounded-full bg-primary" />}
    </span>;
    const text = <span className={cn('mt-2 font-semibold', textSize, current ? (onNavy ? 'text-white' : 'text-foreground') : (onNavy ? 'text-white/70' : 'text-muted-foreground'))}>{stop.label}{!interactive && <span className="sr-only"> — {done ? 'done' : current ? 'current stage' : 'not yet'}</span>}</span>;
    return interactive
      ? <button key={stop.key} ref={(element) => { refs.current[i] = element; }} type="button" role="radio" aria-checked={i === active} tabIndex={i === active ? 0 : -1}
          onClick={() => onSelect(i, stop)} onKeyDown={(event) => onKeyDown(event, i)} data-stop={stop.key}
          className={cn('group flex min-h-11 min-w-0 flex-col items-center rounded-lg px-1 pt-1 outline-none focus-visible:ring-2 focus-visible:ring-ring', onNavy && 'focus-visible:ring-white/80')}>{dot}{text}</button>
      : <li key={stop.key} aria-current={current ? 'step' : undefined} data-stop={stop.key} className="flex min-w-0 flex-col items-center px-1">{dot}{text}</li>;
  };

  const Wrapper = interactive ? 'div' : 'ol';
  return <div className={cn('relative', className)} data-testid="route-line">
    <div aria-hidden="true" className={cn('absolute top-[calc(0.25rem+9px)] h-[3px]', size === 'sm' && 'top-[calc(0.25rem+7px)]')} style={{ left: `${50 / n}%`, right: `${50 / n}%` }}>
      <div className={cn('absolute inset-0 rounded-full', onNavy ? 'bg-white/15' : 'bg-border', draw && 'route-draw')} />
      <div className="absolute inset-0 origin-left rounded-full transition-transform duration-[220ms] ease-out [background:var(--brand-gradient)]" style={{ transform: `scaleX(${fill})` }} />
      {interactive && <span aria-hidden="true" className={cn('pointer-events-none absolute top-1/2 z-20 h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-[left] duration-[220ms] ease-out', onNavy ? 'border-white/80' : 'border-primary shadow-[0_0_0_4px_hsl(var(--primary)/0.14)]')} style={{ left: `${markerFill * 100}%` }} data-testid="route-marker" />}
    </div>
    <Wrapper role={interactive ? 'radiogroup' : undefined} aria-label={label} className="relative m-0 grid list-none p-0 pt-1" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
      {stops.map((stop, i) => renderStop(stop, i))}
    </Wrapper>
  </div>;
}
