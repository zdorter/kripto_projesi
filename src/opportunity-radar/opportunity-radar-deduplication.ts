import type { OpportunityRecord } from "./opportunity-radar-types";

/** Stable key for suppressing repeated alerts for the same structural state. */
export function opportunityAlertFingerprint(record: OpportunityRecord): string {
  return [
    record.symbol,
    record.patternId,
    record.alertLevel,
    record.contextLabel,
    record.alertSnapshot.eventSignature,
  ].join("|");
}

export function shouldEmitOpportunityAlert(
  record: OpportunityRecord,
  lastFingerprintBySymbolPattern: ReadonlyMap<string, string>
): boolean {
  const key = `${record.symbol}|${record.patternId}`;
  const fp = opportunityAlertFingerprint(record);
  const prev = lastFingerprintBySymbolPattern.get(key);
  return prev !== fp;
}

export function applyEmittedFingerprint(
  record: OpportunityRecord,
  lastFingerprintBySymbolPattern: Map<string, string>
): void {
  const key = `${record.symbol}|${record.patternId}`;
  lastFingerprintBySymbolPattern.set(key, opportunityAlertFingerprint(record));
}
