import { useId, useRef } from 'react';
import { motion } from 'framer-motion';
import { cn } from '../../lib/utils';
import { useStaticMotion } from '../../hooks/useStaticMotion';

// Single-choice control (radiogroup): arrow keys move and select, Home/End jump, one tab stop.
// The active pill slides to the new option in 180 ms; reduced motion makes the move instant.
export default function Segmented({ label, value, onChange, options, tone = 'default', fill = false, size = 'md', className }) {
  const scope = useId();
  const still = useStaticMotion();
  const refs = useRef([]);
  const selected = options.findIndex((option) => option.value === value);
  const tabStop = selected === -1 ? 0 : selected;
  const onNavy = tone === 'onNavy';

  const onKeyDown = (event, index) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    let next = step == null ? null : (index + step + options.length) % options.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = options.length - 1;
    if (next == null) return;
    event.preventDefault();
    refs.current[next]?.focus();
    onChange(options[next].value);
  };

  return <div role="radiogroup" aria-label={label} className={cn('inline-flex rounded-lg p-0.5', onNavy ? 'bg-white/10' : 'bg-muted', fill && 'flex w-full', className)}>
    {options.map((option, index) => {
      const active = option.value === value;
      return <button key={option.value} ref={(element) => { refs.current[index] = element; }} type="button" role="radio" aria-checked={active}
        tabIndex={index === tabStop ? 0 : -1} onClick={() => onChange(option.value)} onKeyDown={(event) => onKeyDown(event, index)}
        className={cn('relative whitespace-nowrap rounded-md font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring', size === 'sm' ? 'min-h-8 px-1 text-xs' : 'min-h-9 px-2 text-[13px] min-[360px]:px-3', // tighter below 360 px so four options fit a 320 px screen
          onNavy && 'focus-visible:ring-white/80', fill && 'flex-1 px-1.5',
          active ? (onNavy ? 'text-white' : 'text-foreground') : (onNavy ? 'text-white/75 hover:text-white' : 'text-foreground/70 hover:text-foreground'))}>
        {active && <motion.span layoutId={scope} aria-hidden="true" transition={{ duration: still ? 0 : 0.18, ease: 'easeOut' }}
          className={cn('absolute inset-0 rounded-md', onNavy ? 'bg-white/20' : 'bg-card shadow-sm ring-1 ring-border')} />}
        <span className="relative">{option.label}</span>
      </button>;
    })}
  </div>;
}
