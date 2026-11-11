import { useCallback, useMemo, useState } from 'react';
import { ClaimDrawer, FollowUpDrawer, RecordsDrawer } from '../ui/drawers';
import { money } from '../ui/format';
import { useFinanceView } from '../state/useFinanceView';
import { usePreview } from '../state/PreviewContext';
import { useOpenApplication, useRestoreOnReturn } from '../state/useRestore';
import ConceptA from './ConceptA';
import ConceptB from './ConceptB';

export default function FinancePage({ concept }) {
  const view = useFinanceView();
  const { notify } = usePreview();
  const openApplication = useOpenApplication();
  const [claim, setClaim] = useState(null);
  const [records, setRecords] = useState(null);
  const [followUp, setFollowUp] = useState(null);
  useRestoreOnReturn(!!view.workspace.data);

  const expanded = useMemo(() => new Set((view.params.get('x') || '').split(',').filter(Boolean)), [view.params]);
  const { update } = view;
  const toggleExpanded = useCallback((id) => {
    const next = new Set(expanded);
    if (next.has(id)) next.delete(id); else next.add(id);
    update({ x: [...next].join(',') || null });
  }, [expanded, update]);

  const origin = concept === 'a' ? 'Ready to claim' : 'Claim queue';
  const actions = {
    expanded, toggleExpanded,
    createClaim: (request = {}) => setClaim({ nonce: Date.now(), ...request }),
    showRecords: setRecords,
    showFollowUp: (request) => setFollowUp({ nonce: Date.now(), ...request }),
    openApplication: (applicationId, focusKey) => openApplication(applicationId, { focusKey, from: origin }),
    act: (label) => notify(`Preview only — “${label}” would open the existing finance flow. Nothing was posted.`),
    other: (name) => notify(`“${name}” is not part of this preview.`),
  };

  return <>
    {concept === 'a' ? <ConceptA view={view} actions={actions} /> : <ConceptB view={view} actions={actions} />}
    <ClaimDrawer request={claim} onClose={() => setClaim(null)} view={view} onConfirm={({ count, total, currency }) => { setClaim(null); notify(`Preview only — a claim of ${money(total, currency)} for ${count} ${count === 1 ? 'commission' : 'commissions'} would be created. Nothing was posted.`); }} />
    <RecordsDrawer metric={records} view={view} onClose={() => setRecords(null)} />
    <FollowUpDrawer request={followUp} onClose={() => setFollowUp(null)} view={view} onAction={actions.act} onOpenApplication={actions.openApplication} />
  </>;
}
