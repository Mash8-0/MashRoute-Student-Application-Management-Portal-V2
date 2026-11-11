import { AnimatePresence, motion } from 'framer-motion';
import { useStaticMotion } from '../../hooks/useStaticMotion';

// Reveals secondary detail by growing its height in 200 ms. Only the height moves: values inside are never faded,
// counted up or delayed. `initial={false}` means a region restored as open (after a return) appears open at once.
export default function Expandable({ open, id, label, children }) {
  const still = useStaticMotion();
  return <AnimatePresence initial={false}>
    {open && <motion.div key="panel" id={id} role="region" aria-label={label} style={{ overflow: 'hidden' }}
      initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} transition={{ duration: still ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.div>}
  </AnimatePresence>;
}
