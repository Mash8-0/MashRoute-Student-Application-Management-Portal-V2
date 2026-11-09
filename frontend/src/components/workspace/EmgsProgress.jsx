import { Check, TrendingUp } from 'lucide-react';
import { EMGS_STAGES } from '../../lib/utils';

export default function EmgsProgress({ pct = 0 }) {
  const current = EMGS_STAGES.find(stage => stage.pct === pct);
  const next = EMGS_STAGES.find(stage => stage.pct > pct);
  const radius = 72;
  const circumference = 2 * Math.PI * radius;
  return <section className="emgs-progress-card" aria-label="EMGS progress overview">
    <h3><TrendingUp size={19} />EMGS progress</h3>
    <div className="emgs-progress-ring" role="progressbar" aria-label="EMGS progress" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-valuetext={`${pct}% — ${current?.label || 'Confirm current milestone'}`}>
      <svg viewBox="0 0 168 168" aria-hidden="true"><circle className="emgs-ring-track" cx="84" cy="84" r={radius} /><circle className="emgs-ring-fill" cx="84" cy="84" r={radius} strokeDasharray={circumference} strokeDashoffset={circumference * (1 - Math.min(100, Math.max(0, pct)) / 100)} /></svg>
      <strong>{pct}<span>%</span></strong>
    </div>
    <p className="emgs-current-label">{current?.label || 'Confirm the current EMGS milestone'}</p>
    <ol className="emgs-milestones" aria-label="EMGS milestones">{EMGS_STAGES.map(stage => <li key={stage.pct} className={stage.pct === pct ? 'is-current' : stage.pct < pct ? 'is-complete' : ''} aria-current={stage.pct === pct ? 'step' : undefined}>
      <span className="emgs-milestone-dot" aria-hidden="true">{stage.pct <= pct ? <Check size={12} /> : stage.pct}</span><span><strong>{stage.pct}%</strong> — {stage.label}</span>
    </li>)}</ol>
    <p className="emgs-next-milestone">{next ? `Next milestone: ${next.pct}% — ${next.label}` : 'All EMGS milestones completed'}</p>
  </section>;
}
