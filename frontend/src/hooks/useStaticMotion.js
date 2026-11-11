import { useReducedMotion } from 'framer-motion';

// framer-motion's own reduced-motion mode only switches off transform and layout animation; height and opacity still tween.
// Components that animate those read this and set their duration to 0, so reduced motion is a static final state.
export function useStaticMotion() {
  return !!useReducedMotion();
}
