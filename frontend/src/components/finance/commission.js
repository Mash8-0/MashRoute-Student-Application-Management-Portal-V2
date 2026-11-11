// Balances for one commission, derived only from the history events the workspace already returns (plus the contract value
// from workspace.components), so nothing here needs a new field.
import { decimalAmount, minorUnits } from '../../lib/financeFormat';

const sum = (events, kind, accept = () => true) =>
  events.filter((event) => event.kind === kind && accept(event)).reduce((total, event) => total + minorUnits(event.amount ?? '0'), 0n);

export function summarize(item, contract) {
  const events = item.timeline ?? [];
  const earned = sum(events, 'RECOGNIZE');
  const advanceCash = sum(events, 'ADVANCE_RECEIPT');
  const advanceApplied = sum(events, 'ADVANCE_APPLIED');
  const claimed = sum(events, 'CLAIM_DRAFT', (event) => !['DRAFT', 'CANCELLED'].includes(event.currentStatus));
  const received = sum(events, 'ALLOCATE_RECEIPT');
  const contractValue = contract ? minorUnits(contract) : null;
  const toCollect = earned - advanceApplied; // earned commission the university still has to pay
  return {
    earned, advanceCash, advanceApplied, claimed, received, toCollect, contract: contractValue,
    stillToEarn: contractValue == null ? null : (contractValue > earned ? contractValue - earned : 0n),
    outstanding: claimed - received, ready: minorUnits(item.amount),
    // "Partial": this ready amount is only the remaining part of a commission that already has claims or advances.
    partial: claimed > 0n || advanceCash > 0n,
    cashReceived: advanceCash + received,
    claimState: claimed <= 0n ? 'next' : claimed >= toCollect ? 'done' : 'partial',
    receivedState: claimed > 0n && received >= claimed ? 'done' : received > 0n ? 'partial' : 'todo',
  };
}

export const fmt = (value) => decimalAmount(value);

// When this commission became claimable: the latest "made eligible" event, else its latest earning.
export function eligibleSince(item) {
  const events = item.timeline ?? [];
  const pick = (kind) => events.filter((event) => event.kind === kind).map((event) => event.effectiveAt).sort().at(-1);
  return pick('CLAIM_ELIGIBILITY') || pick('RECOGNIZE') || null;
}
