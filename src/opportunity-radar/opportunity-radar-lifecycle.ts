import type {
  OpportunityAlertLevel,
  OpportunityPatternId,
  OpportunityRecord,
  OpportunityStructuralSnapshot,
} from "./opportunity-radar-types";
import {
  longDevelopingPullbackBase,
  longPullbackBase,
  shortDevelopingPullbackBase,
  shortPullbackBase,
} from "./opportunity-radar-detector";

export function isHtfStructurePattern(patternId: OpportunityPatternId): boolean {
  return (
    patternId === "HTF_STRUCTURE_TRANSITION_BULLISH" ||
    patternId === "HTF_STRUCTURE_TRANSITION_BEARISH" ||
    patternId === "HTF_STRUCTURE_LEG_FORMING_BULLISH" ||
    patternId === "HTF_STRUCTURE_LEG_FORMING_BEARISH"
  );
}

export function isHtfBullishStructurePattern(patternId: OpportunityPatternId): boolean {
  return (
    patternId === "HTF_STRUCTURE_TRANSITION_BULLISH" ||
    patternId === "HTF_STRUCTURE_LEG_FORMING_BULLISH"
  );
}

export function isPullbackPattern(patternId: OpportunityPatternId): boolean {
  return !isHtfStructurePattern(patternId);
}

export function htfStructureChainId(symbol: string, bullish: boolean): string {
  return `${symbol}:${bullish ? "HTF_STRUCTURE_BULLISH" : "HTF_STRUCTURE_BEARISH"}`;
}

export function opportunityChainIdForPattern(
  symbol: string,
  patternId: OpportunityPatternId
): string {
  if (isHtfStructurePattern(patternId)) {
    return htfStructureChainId(symbol, isHtfBullishStructurePattern(patternId));
  }
  const family =
    patternId === "PULLBACK_DEVELOPING_BULLISH" || patternId === "PULLBACK_WATCH_BULLISH"
      ? "PULLBACK_BULLISH"
      : "PULLBACK_BEARISH";
  return `${symbol}:${family}`;
}

export function isBullishPattern(patternId: OpportunityPatternId): boolean {
  return patternId === "PULLBACK_DEVELOPING_BULLISH" || patternId === "PULLBACK_WATCH_BULLISH";
}

/** Monotonic lifecycle severity (low → high). */
export const OPPORTUNITY_LIFECYCLE_SEVERITY_ORDER: readonly OpportunityAlertLevel[] = [
  "SETUP_DEVELOPING",
  "WATCH",
  "IMPORTANT",
  "HIGH_ATTENTION",
] as const;

export function opportunityAlertLevelSeverity(level: OpportunityAlertLevel): number {
  return OPPORTUNITY_LIFECYCLE_SEVERITY_ORDER.indexOf(level);
}

export function lifecycleSeverityForRecord(record: OpportunityRecord): number {
  if (isHtfStructurePattern(record.patternId)) {
    return record.alertLevel === "HTF_STRUCTURE_LEG_FORMING" ? 1 : 0;
  }
  return opportunityAlertLevelSeverity(record.alertLevel);
}

function chainIdForLifecycleCompare(record: OpportunityRecord): string {
  return record.chainId ?? opportunityChainIdForPattern(record.symbol, record.patternId);
}

export function isLifecycleSeverityDowngrade(
  active: OpportunityRecord,
  incoming: OpportunityRecord
): boolean {
  if (chainIdForLifecycleCompare(active) !== chainIdForLifecycleCompare(incoming)) {
    return false;
  }
  return lifecycleSeverityForRecord(incoming) < lifecycleSeverityForRecord(active);
}

export function activeRecordForChain(
  records: readonly OpportunityRecord[],
  chainId: string
): OpportunityRecord | null {
  for (let i = records.length - 1; i >= 0; i--) {
    const r = records[i]!;
    if (r.chainId === chainId && (r.lifecyclePhase ?? "ACTIVE") === "ACTIVE") {
      return r;
    }
  }
  return null;
}

/** Structural expiration — no timers. */
export function shouldExpireHtfStructureRecord(
  record: OpportunityRecord,
  currentSnapshot: OpportunityStructuralSnapshot
): boolean {
  const h4 = currentSnapshot.timeframes["4H"].trendContext;
  if (isHtfBullishStructurePattern(record.patternId)) {
    if (h4 === "BULLISH") {
      return true;
    }
    if (h4 === "BEARISH") {
      return true;
    }
    return false;
  }
  if (h4 === "BEARISH") {
    return true;
  }
  if (h4 === "BULLISH") {
    return true;
  }
  return false;
}

export function shouldExpireOpportunityRecord(
  record: OpportunityRecord,
  currentSnapshot: OpportunityStructuralSnapshot
): boolean {
  if (record.lifecyclePhase === "EXPIRED") {
    return false;
  }
  if (isHtfStructurePattern(record.patternId)) {
    return shouldExpireHtfStructureRecord(record, currentSnapshot);
  }
  const snap = currentSnapshot;
  if (isBullishPattern(record.patternId)) {
    const h1 = snap.timeframes["1H"].trendContext;
    const m15 = snap.timeframes["15M"].trendContext;
    if (h1 !== "BULLISH" || m15 !== "BULLISH") {
      return true;
    }
    if (longPullbackBase(snap) || longDevelopingPullbackBase(snap)) {
      return false;
    }
    return true;
  }
  const h1 = snap.timeframes["1H"].trendContext;
  const m15 = snap.timeframes["15M"].trendContext;
  if (h1 !== "BEARISH" || m15 !== "BEARISH") {
    return true;
  }
  if (shortPullbackBase(snap) || shortDevelopingPullbackBase(snap)) {
    return false;
  }
  return true;
}

export function attachChainMetadata(
  record: OpportunityRecord,
  chainSequence: number
): OpportunityRecord {
  return {
    ...record,
    chainId: opportunityChainIdForPattern(record.symbol, record.patternId),
    chainSequence,
    lifecyclePhase: "ACTIVE" as const,
  };
}

export function nextChainSequence(
  records: readonly OpportunityRecord[],
  chainId: string
): number {
  let max = 0;
  for (const r of records) {
    if (r.chainId === chainId && r.chainSequence > max) {
      max = r.chainSequence;
    }
  }
  return max + 1;
}
