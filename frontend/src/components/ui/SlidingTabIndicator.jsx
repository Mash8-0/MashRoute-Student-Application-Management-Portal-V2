import { motion, useReducedMotion } from 'framer-motion';

export default function SlidingTabIndicator({ scope }) {
  const reducedMotion = useReducedMotion();
  return <motion.span
    aria-hidden="true"
    layoutId={scope}
    initial={false}
    transition={{ duration: reducedMotion ? 0 : 0.18, ease: 'easeOut' }}
    className="pointer-events-none absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-primary"
  />;
}
