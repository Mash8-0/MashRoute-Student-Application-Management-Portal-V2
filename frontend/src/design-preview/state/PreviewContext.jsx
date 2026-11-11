import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig, useReducedMotion } from 'framer-motion';
import { resetApi } from '../data/api.js';
import { clearQueryCache } from './useCachedQuery.js';

// Preview-only settings (theme, data scenario, motion). The portal's own stores and localStorage keys are never written.
const PreviewContext = createContext(null);
export const usePreview = () => useContext(PreviewContext);
// framer-motion's own reduced-motion mode only switches off transform/layout animation. Height and opacity still tween,
// so every duration in the preview is also zeroed through this hook (OS preference or the review page's forced mode).
export function useStaticMotion() {
  const system = useReducedMotion();
  const preview = useContext(PreviewContext);
  return !!system || preview?.motion === 'reduced';
}

const THEMES = ['light', 'dark'], SCENARIOS = ['normal', 'slow', 'empty', 'error'], MOTIONS = ['system', 'reduced'];
const embedded = () => window.parent !== window;

function readInitial() {
  const query = new URLSearchParams(window.location.search);
  let theme = query.get('theme');
  if (!THEMES.includes(theme)) { try { theme = window.localStorage.getItem('mashroute-theme'); } catch { theme = null; } } // read-only
  if (!THEMES.includes(theme)) theme = window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  return { theme, scenario: SCENARIOS.includes(query.get('state')) ? query.get('state') : 'normal', motion: MOTIONS.includes(query.get('motion')) ? query.get('motion') : 'system' };
}

export function PreviewProvider({ children }) {
  const [config, setConfig] = useState(readInitial);
  const [epoch, setEpoch] = useState(0);
  const [notice, setNotice] = useState(null);
  const timer = useRef(0);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', config.theme === 'dark');
    document.documentElement.dataset.motion = config.motion;
  }, [config.theme, config.motion]);

  const reset = useCallback(() => { resetApi(); clearQueryCache(); setEpoch((value) => value + 1); }, []);

  useEffect(() => {
    const onMessage = (event) => {
      if (event.origin !== window.location.origin || event.data?.type !== 'fp-config') return;
      const { theme, scenario, motion } = event.data;
      setConfig((previous) => ({
        theme: THEMES.includes(theme) ? theme : previous.theme,
        scenario: SCENARIOS.includes(scenario) ? scenario : previous.scenario,
        motion: MOTIONS.includes(motion) ? motion : previous.motion,
      }));
      if (SCENARIOS.includes(scenario)) reset();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [reset]);

  const setTheme = useCallback((theme) => {
    setConfig((previous) => ({ ...previous, theme }));
    if (embedded()) window.parent.postMessage({ type: 'fp-config', theme }, window.location.origin);
  }, []);

  const notify = useCallback((text) => {
    window.clearTimeout(timer.current);
    setNotice({ id: Date.now(), text });
    timer.current = window.setTimeout(() => setNotice(null), 3600);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const value = useMemo(() => ({ ...config, epoch, setTheme, notify, notice, dismissNotice: () => setNotice(null) }), [config, epoch, setTheme, notify, notice]);
  return <PreviewContext.Provider value={value}>
    <MotionConfig reducedMotion={config.motion === 'reduced' ? 'always' : 'user'}>{children}</MotionConfig>
  </PreviewContext.Provider>;
}
