// Stand-in for /finance/ledger/report and /finance/ledger/workspace.
// Scenarios exist only so each state can be reviewed:
//   normal  – answers after a short network delay (no artificial wait beyond that)
//   slow    – answers after ~2.8 s so loading, cached refreshes and "newest selection wins" can be seen
//   empty   – a valid response with zero activity and empty queues (a genuine zero, not an error)
//   error   – the first request for each selection fails; Retry then succeeds
import { buildReport, buildWorkspace } from './ledger.js';

const LATENCY = { normal: 140, slow: 2800, empty: 140, error: 160 };
const attempts = new Map();

export const resetApi = () => attempts.clear();

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new DOMException('Aborted', 'AbortError')); return; }
    const onAbort = () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); };
    const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve(); }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function respond(key, scenario, signal, make) {
  await wait(LATENCY[scenario] ?? LATENCY.normal, signal);
  if (scenario === 'error') {
    const count = attempts.get(key) || 0;
    attempts.set(key, count + 1);
    if (count === 0) throw Object.assign(new Error('The finance service did not respond. Nothing was changed.'), { status: 503 });
  }
  return make();
}

export const getReport = ({ currency, from, to, compare = true, scenario = 'normal', signal }) =>
  respond(`report:${currency}:${from}:${to}`, scenario, signal, () => buildReport({ currency, from, to, compare, empty: scenario === 'empty' }));

export const getWorkspace = ({ scenario = 'normal', signal } = {}) =>
  respond('workspace', scenario, signal, () => buildWorkspace({ empty: scenario === 'empty' }));
