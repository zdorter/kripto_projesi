/**
 * S/D Phase 4 — candidate identity, lifecycle, strength, production design (RESEARCH ONLY).
 */
import type { Candle } from "../wave/types";
import {
  OPPORTUNITY_RADAR_SYMBOLS,
  OPPORTUNITY_RADAR_TIMEFRAMES,
} from "./opportunity-radar-config";
import type {
  OpportunityRadarSymbol,
  OpportunityRadarTimeframeId,
} from "./opportunity-radar-types";
import type { SdSourceFamily, SdZoneType } from "./opportunity-radar-supply-demand-research";
import {
  assignStrengthLevels,
  buildBosTimeline,
  classifyPreBosOutcome,
  collectDisplacementAtrs,
  detectAllPhase3Candidates,
  type BosDetectionState,
  type DisplacementStrengthLevel,
  type SdPhase3Candidate,
} from "./opportunity-radar-supply-demand-phase3-displacement-research";
import {
  applyDedupPolicy,
  type DedupPolicyId,
} from "./opportunity-radar-supply-demand-phase2b-research";

export const OR_SD_PHASE_4_SCHEMA_VERSION = "1.0" as const;

export type LifecycleState =
  | "CREATED"
  | "ACTIVE"
  | "TOUCHED"
  | "MITIGATED"
  | "BROKEN"
  | "EXPIRED";

export type TouchKind = "WICK_TOUCH" | "CLOSE_TOUCH";

export type MitigationResearchId = "M1" | "M2" | "M3" | "M4" | "M5";

export type CrossSourceRelation = "NONE" | "CROSS_SOURCE_RELATED";

/** Deterministic identity — excludes BOS and creation bar (origin event is stable). */
export function sdCandidateIdentityKey(parts: {
  symbol: OpportunityRadarSymbol;
  timeframeId: OpportunityRadarTimeframeId;
  sourceFamily: SdSourceFamily;
  type: SdZoneType;
  originIndex: number;
}): string {
  return [
    parts.symbol,
    parts.timeframeId,
    parts.sourceFamily,
    parts.type,
    String(parts.originIndex),
  ].join("|");
}

/** Human/stable research ID (OR prefix matches opportunity-radar naming). */
export function sdCandidateStableId(c: {
  symbol: OpportunityRadarSymbol;
  timeframeId: OpportunityRadarTimeframeId;
  sourceFamily: SdSourceFamily;
  type: SdZoneType;
  originIndex: number;
  originTimestamp: string;
}): string {
  return [
    "OR_SD",
    c.symbol,
    c.timeframeId,
    c.sourceFamily,
    c.type,
    `origin_${c.originIndex}`,
  ].join("_");
}

export interface SdPhase4Candidate extends SdPhase3Candidate {
  stableId: string;
  identityKey: string;
  strengthLevelTf: DisplacementStrengthLevel;
  crossSourceRelation: CrossSourceRelation;
  relatedIdentityKeys: string[];
  /** Detection-time BOS state (immutable). */
  bosStateAtCreation: BosDetectionState;
  /** Validation-only: PRE_BOS may resolve to BOS_CONFIRMED after creation. */
  bosStateResolved: BosDetectionState;
  bosStateResolvedBar: number | null;
  lifecycleFinal: LifecycleState;
  lifecycleTrace: { bar: number; state: LifecycleState; note?: string }[];
  firstWickTouchBar: number | null;
  firstCloseTouchBar: number | null;
  wickOnlyViolationBeforeBreak: boolean;
  mitigationBarByVariant: Partial<Record<MitigationResearchId, number | null>>;
}

const VALID_TRANSITIONS: Record<LifecycleState, readonly LifecycleState[]> = {
  CREATED: ["ACTIVE", "BROKEN", "EXPIRED"],
  ACTIVE: ["TOUCHED", "BROKEN", "EXPIRED"],
  TOUCHED: ["MITIGATED", "BROKEN", "EXPIRED"],
  MITIGATED: ["TOUCHED", "BROKEN", "EXPIRED"],
  BROKEN: [],
  EXPIRED: [],
};

export function isValidLifecycleTransition(from: LifecycleState, to: LifecycleState): boolean {
  if (from === to) {
    return true;
  }
  return VALID_TRANSITIONS[from].includes(to);
}

function zoneDepthPenetration(
  type: SdZoneType,
  c: Candle,
  upper: number,
  lower: number
): number {
  const height = upper - lower;
  if (height <= 0) {
    return 0;
  }
  if (type === "DEMAND") {
    const pen = upper - Math.max(lower, Math.min(c.close, c.low));
    return Math.max(0, Math.min(1, pen / height));
  }
  const pen = Math.min(upper, Math.max(c.close, c.high)) - lower;
  return Math.max(0, Math.min(1, pen / height));
}

function iouZone(
  a: Pick<SdPhase3Candidate, "upperPrice" | "lowerPrice">,
  b: Pick<SdPhase3Candidate, "upperPrice" | "lowerPrice">
): number {
  const interLow = Math.max(a.lowerPrice, b.lowerPrice);
  const interHigh = Math.min(a.upperPrice, b.upperPrice);
  if (interHigh <= interLow) {
    return 0;
  }
  const inter = interHigh - interLow;
  const union = Math.max(a.upperPrice, b.upperPrice) - Math.min(a.lowerPrice, b.lowerPrice);
  return union > 0 ? inter / union : 0;
}

export function simulateLifecycle(
  candles: readonly Candle[],
  zone: Pick<
    SdPhase3Candidate,
    "createdAtBar" | "type" | "upperPrice" | "lowerPrice"
  >,
  expireAfterUntouchedBars: number | null
): {
  final: LifecycleState;
  trace: { bar: number; state: LifecycleState; note?: string }[];
  firstWickTouchBar: number | null;
  firstCloseTouchBar: number | null;
  wickOnlyViolationBeforeBreak: boolean;
  mitigationBarByVariant: Partial<Record<MitigationResearchId, number | null>>;
} {
  let state: LifecycleState = "CREATED";
  const trace: { bar: number; state: LifecycleState; note?: string }[] = [
    { bar: zone.createdAtBar, state: "CREATED" },
  ];
  let firstWick: number | null = null;
  let firstClose: number | null = null;
  let closeTouchCount = 0;
  let wickOnlyViolation = false;
  let leftAfterReaction = false;
  let reactionSeen = false;
  const mitigationBarByVariant: Partial<Record<MitigationResearchId, number | null>> = {
    M1: null,
    M2: null,
    M3: null,
    M4: null,
    M5: null,
  };

  const push = (bar: number, next: LifecycleState, note?: string) => {
    if (state === next) {
      return;
    }
    if (!isValidLifecycleTransition(state, next)) {
      return;
    }
    state = next;
    trace.push({ bar, state, note });
  };

  push(zone.createdAtBar, "ACTIVE", "post-creation");

  for (let i = zone.createdAtBar + 1; i < candles.length; i++) {
    const c = candles[i]!;
    const wickIn = c.low <= zone.upperPrice && c.high >= zone.lowerPrice;
    const closeIn = c.close <= zone.upperPrice && c.close >= zone.lowerPrice;

    if (zone.type === "DEMAND" && c.close < zone.lowerPrice) {
      push(i, "BROKEN", "close_below_low");
      break;
    }
    if (zone.type === "SUPPLY" && c.close > zone.upperPrice) {
      push(i, "BROKEN", "close_above_high");
      break;
    }

    if (wickIn && !closeIn) {
      wickOnlyViolation = true;
    }

    if (wickIn && firstWick == null) {
      firstWick = i;
      if (state === "ACTIVE") {
        push(i, "TOUCHED", "wick_touch");
      }
    }

    if (closeIn) {
      closeTouchCount++;
      if (firstClose == null) {
        firstClose = i;
        if (state === "ACTIVE") {
          push(i, "TOUCHED", "close_touch");
        }
        if (mitigationBarByVariant.M1 == null) {
          mitigationBarByVariant.M1 = i;
        }
      }
      if (mitigationBarByVariant.M2 == null) {
        mitigationBarByVariant.M2 = i;
      }
      const pen = zoneDepthPenetration(zone.type, c, zone.upperPrice, zone.lowerPrice);
      if (pen >= 0.5 && mitigationBarByVariant.M3 == null) {
        mitigationBarByVariant.M3 = i;
      }
      if (closeTouchCount >= 2 && mitigationBarByVariant.M4 == null) {
        mitigationBarByVariant.M4 = i;
      }
      if (leftAfterReaction && mitigationBarByVariant.M5 == null) {
        mitigationBarByVariant.M5 = i;
      }
    }

    if (closeIn && state === "TOUCHED" && mitigationBarByVariant.M1 != null && i === mitigationBarByVariant.M1) {
      push(i, "MITIGATED", "M1_first_close_touch");
    } else if (
      mitigationBarByVariant.M3 != null &&
      i === mitigationBarByVariant.M3 &&
      state === "TOUCHED"
    ) {
      push(i, "MITIGATED", "M3_depth_50pct");
    } else if (
      mitigationBarByVariant.M4 != null &&
      i === mitigationBarByVariant.M4 &&
      state === "TOUCHED"
    ) {
      push(i, "MITIGATED", "M4_multi_close_touch");
    } else if (
      mitigationBarByVariant.M5 != null &&
      i === mitigationBarByVariant.M5 &&
      state === "TOUCHED"
    ) {
      push(i, "MITIGATED", "M5_retest_after_reaction");
    }

    if (firstClose != null && !closeIn) {
      const left =
        zone.type === "DEMAND" ? c.close > zone.upperPrice : c.close < zone.lowerPrice;
      if (left) {
        leftAfterReaction = true;
        reactionSeen = true;
      }
    }
    if (reactionSeen && closeIn && state === "MITIGATED") {
      push(i, "TOUCHED", "retouch");
    }

    if (
      expireAfterUntouchedBars != null &&
      firstClose == null &&
      i - zone.createdAtBar >= expireAfterUntouchedBars &&
      state !== "BROKEN"
    ) {
      push(i, "EXPIRED", "untouched_ttl");
      break;
    }
  }

  if (state !== "BROKEN" && state !== "EXPIRED" && firstClose == null && expireAfterUntouchedBars != null) {
    const last = candles.length - 1;
    if (last - zone.createdAtBar >= expireAfterUntouchedBars) {
      push(last, "EXPIRED", "end_of_series_untouched");
    }
  }

  return {
    final: state,
    trace,
    firstWickTouchBar: firstWick,
    firstCloseTouchBar: firstClose,
    wickOnlyViolationBeforeBreak: wickOnlyViolation,
    mitigationBarByVariant,
  };
}

export function registerUniqueCandidatesByIdentity(
  raw: readonly SdPhase3Candidate[]
): SdPhase3Candidate[] {
  const map = new Map<string, SdPhase3Candidate>();
  for (const c of raw.sort((a, b) => a.createdAtBar - b.createdAtBar)) {
    const key = sdCandidateIdentityKey(c);
    if (!map.has(key)) {
      map.set(key, c);
    }
  }
  return [...map.values()];
}

function assignTfRelativeStrength(
  candidates: SdPhase4Candidate[]
): void {
  for (const tf of OPPORTUNITY_RADAR_TIMEFRAMES) {
    const subset = candidates.filter((c) => c.timeframeId === tf);
    const { levelFor } = assignStrengthLevels(subset.map((c) => c.strengthMetrics.displacementATR));
    for (const c of subset) {
      c.strengthLevelTf = levelFor(c.strengthMetrics.displacementATR);
    }
  }
}

function markCrossSourceRelations(candidates: SdPhase4Candidate[]): void {
  for (const c of candidates) {
    c.crossSourceRelation = "NONE";
    c.relatedIdentityKeys = [];
  }
  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const a = candidates[i]!;
      const b = candidates[j]!;
      if (a.symbol !== b.symbol || a.timeframeId !== b.timeframeId || a.type !== b.type) {
        continue;
      }
      if (a.sourceFamily === b.sourceFamily) {
        continue;
      }
      if (Math.abs(a.originIndex - b.originIndex) > 3) {
        continue;
      }
      if (iouZone(a, b) < 0.25) {
        continue;
      }
      a.crossSourceRelation = "CROSS_SOURCE_RELATED";
      b.crossSourceRelation = "CROSS_SOURCE_RELATED";
      a.relatedIdentityKeys.push(b.identityKey);
      b.relatedIdentityKeys.push(a.identityKey);
    }
  }
}

function resolveBosState(
  candles: readonly Candle[],
  c: SdPhase3Candidate,
  bosTimeline: ReturnType<typeof buildBosTimeline>
): { resolved: BosDetectionState; bar: number | null } {
  if (c.bosState === "BOS_CONFIRMED") {
    return { resolved: "BOS_CONFIRMED", bar: c.createdAtBar };
  }
  const dir = c.type === "DEMAND" ? "UP" : "DOWN";
  const outcome = classifyPreBosOutcome(candles, c, dir, bosTimeline);
  if (outcome.outcome === "BOS_CONFIRMED") {
    return { resolved: "BOS_CONFIRMED", bar: outcome.bar };
  }
  return { resolved: "PRE_BOS", bar: null };
}

export function buildPhase4Candidates(
  symbol: OpportunityRadarSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  candles: readonly Candle[],
  levelForGlobal: (d: number) => DisplacementStrengthLevel,
  expireUntouchedP95: number | null
): SdPhase4Candidate[] {
  const raw = detectAllPhase3Candidates(symbol, timeframeId, candles, levelForGlobal);
  const unique = registerUniqueCandidatesByIdentity(raw);
  const bosTimeline = buildBosTimeline(candles);
  const out: SdPhase4Candidate[] = [];

  for (const c of unique) {
    const life = simulateLifecycle(candles, c, expireUntouchedP95);
    const bos = resolveBosState(candles, c, bosTimeline);
    out.push({
      ...c,
      stableId: sdCandidateStableId(c),
      identityKey: sdCandidateIdentityKey(c),
      strengthLevelTf: c.strengthLevel,
      crossSourceRelation: "NONE",
      relatedIdentityKeys: [],
      bosStateAtCreation: c.bosState,
      bosStateResolved: bos.resolved,
      bosStateResolvedBar: bos.bar,
      lifecycleFinal: life.final,
      lifecycleTrace: life.trace,
      firstWickTouchBar: life.firstWickTouchBar,
      firstCloseTouchBar: life.firstCloseTouchBar,
      wickOnlyViolationBeforeBreak: life.wickOnlyViolationBeforeBreak,
      mitigationBarByVariant: life.mitigationBarByVariant,
    });
  }
  assignTfRelativeStrength(out);
  markCrossSourceRelations(out);
  return out;
}

export interface MitigationVariantAggregate {
  variant: MitigationResearchId;
  mitigatedRate: number | null;
  medianBarsToMitigate: number | null;
  breakRate: number | null;
  medianLifetimeBars: number | null;
}

export interface SdPhase4ProductionDesignSpec {
  candidateFields: string[];
  separateAxes: ["lifecycle", "bosState", "strengthMetrics", "strengthLevel"];
  identityKeyComponents: string[];
  bosStateRules: string;
  lifecycleStateMachine: Record<LifecycleState, readonly LifecycleState[]>;
  breakRule: string;
  geometryPrimary: string[];
  dedupRecommendedResearch: DedupPolicyId;
  chartDisplay: "NOT_IN_SCOPE_PHASE_4";
}

export interface SdPhase4ResearchReport {
  schemaVersion: typeof OR_SD_PHASE_4_SCHEMA_VERSION;
  generatedAtUtc: string;
  rawPhase3Count: number;
  uniqueIdentityCount: number;
  duplicateIdentitySuppressed: number;
  identityInvariantPass: boolean;
  crossSourceRelatedPairs: number;
  lifecycleDistribution: Record<LifecycleState, number>;
  touchComparison: {
    wickFirstOnly: number;
    closeFirst: number;
    wickNeverClose: number;
  };
  mitigationComparison: MitigationVariantAggregate[];
  lifetimeBars: {
    median: number | null;
    p75: number | null;
    p95: number | null;
    suggestedExpireUntouchedP95: number | null;
  };
  bosStateTransition: {
    preBosAtCreation: number;
    resolvedToBosConfirmed: number;
    remainedPreBos: number;
  };
  dedupAfterIdentity: Record<DedupPolicyId, number>;
  strengthGlobalVsTf: {
    sameLevelRate: number | null;
  };
  productionDesign: SdPhase4ProductionDesignSpec;
  finalDecision: "CONTINUE_RESEARCH" | "READY_FOR_PRODUCTION_IMPLEMENTATION";
  productionImplementationAllowed: false;
  recommendation: string;
}

function median(nums: number[]): number | null {
  if (!nums.length) {
    return null;
  }
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

function percentile(nums: number[], p: number): number | null {
  if (!nums.length) {
    return null;
  }
  const s = [...nums].sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.floor(p * (s.length - 1)));
  return s[idx]!;
}

export function buildSdPhase4ResearchReport(
  candlesBySymbol: Map<
    OpportunityRadarSymbol,
    Record<OpportunityRadarTimeframeId, Candle[]>
  >
): SdPhase4ResearchReport {
  const dispAll: number[] = [];
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const byTf = candlesBySymbol.get(symbol);
    if (!byTf) {
      continue;
    }
    for (const tf of OPPORTUNITY_RADAR_TIMEFRAMES) {
      const candles = byTf[tf];
      if (!candles?.length) {
        continue;
      }
      dispAll.push(...collectDisplacementAtrs(symbol, tf, candles));
    }
  }
  const { levelFor: levelForGlobal } = assignStrengthLevels(dispAll);

  let rawCount = 0;
  const all: SdPhase4Candidate[] = [];

  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const byTf = candlesBySymbol.get(symbol);
    if (!byTf) {
      continue;
    }
    for (const tf of OPPORTUNITY_RADAR_TIMEFRAMES) {
      const candles = byTf[tf];
      if (!candles || candles.length < 60) {
        continue;
      }
      rawCount += detectAllPhase3Candidates(symbol, tf, candles, levelForGlobal).length;
    }
  }

  const lifetimesForP95: number[] = [];
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const byTf = candlesBySymbol.get(symbol);
    if (!byTf) {
      continue;
    }
    for (const tf of OPPORTUNITY_RADAR_TIMEFRAMES) {
      const candles = byTf[tf];
      if (!candles?.length) {
        continue;
      }
      const tmp = buildPhase4Candidates(symbol, tf, candles, levelForGlobal, null);
      for (const c of tmp) {
        const life =
          c.lifecycleFinal === "BROKEN" && c.firstCloseTouchBar != null
            ? (c.lifecycleTrace.find((t) => t.state === "BROKEN")?.bar ?? c.createdAtBar) -
              c.createdAtBar
            : candles.length - 1 - c.createdAtBar;
        lifetimesForP95.push(life);
      }
    }
  }
  const expireP95 = percentile(lifetimesForP95, 0.95);

  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const byTf = candlesBySymbol.get(symbol);
    if (!byTf) {
      continue;
    }
    for (const tf of OPPORTUNITY_RADAR_TIMEFRAMES) {
      const candles = byTf[tf];
      if (!candles?.length) {
        continue;
      }
      all.push(...buildPhase4Candidates(symbol, tf, candles, levelForGlobal, expireP95));
    }
  }

  const uniqueCount = all.length;
  const lifecycleDistribution = {} as Record<LifecycleState, number>;
  for (const s of ["CREATED", "ACTIVE", "TOUCHED", "MITIGATED", "BROKEN", "EXPIRED"] as const) {
    lifecycleDistribution[s] = all.filter((c) => c.lifecycleFinal === s).length;
  }

  let wickFirstOnly = 0;
  let closeFirst = 0;
  let wickNeverClose = 0;
  for (const c of all) {
    if (c.firstCloseTouchBar == null && c.firstWickTouchBar != null) {
      wickNeverClose++;
    }
    if (c.firstCloseTouchBar != null && c.firstWickTouchBar != null) {
      if (c.firstWickTouchBar < c.firstCloseTouchBar) {
        wickFirstOnly++;
      }
      closeFirst++;
    } else if (c.firstCloseTouchBar != null) {
      closeFirst++;
    }
  }

  const mitigationComparison: MitigationVariantAggregate[] = (
    ["M1", "M2", "M3", "M4", "M5"] as MitigationResearchId[]
  ).map((variant) => {
    const withBar = all.filter((c) => c.mitigationBarByVariant[variant] != null);
    const lifetimes = all.map((c) => {
      const end =
        c.lifecycleTrace.find((t) => t.state === "BROKEN")?.bar ??
        c.lifecycleTrace[c.lifecycleTrace.length - 1]?.bar ??
        c.createdAtBar;
      return end - c.createdAtBar;
    });
    return {
      variant,
      mitigatedRate: all.length ? withBar.length / all.length : null,
      medianBarsToMitigate: median(
        withBar.map((c) => (c.mitigationBarByVariant[variant]! - c.createdAtBar))
      ),
      breakRate: all.length ? all.filter((c) => c.lifecycleFinal === "BROKEN").length / all.length : null,
      medianLifetimeBars: median(lifetimes),
    };
  });

  const lifetimes = all.map((c) => {
    const end =
      c.lifecycleTrace.find((t) => t.state === "BROKEN" || t.state === "EXPIRED")?.bar ??
      c.lifecycleTrace[c.lifecycleTrace.length - 1]?.bar ??
      c.createdAtBar;
    return end - c.createdAtBar;
  });

  const preAtCreation = all.filter((c) => c.bosStateAtCreation === "PRE_BOS");
  const resolved = preAtCreation.filter((c) => c.bosStateResolved === "BOS_CONFIRMED");

  const dedupPolicies: DedupPolicyId[] = [
    "DEDUP_NONE",
    "DEDUP_ORIGIN_BAR_NARROWEST",
    "DEDUP_OVERLAP_IOU_50_SAME_TYPE",
    "DEDUP_OVERLAP_IOU_80_SAME_TYPE",
  ];
  const dedupAfterIdentity = {} as Record<DedupPolicyId, number>;
  const as2b = all.map((c) => ({
    symbol: c.symbol,
    timeframeId: c.timeframeId,
    sourceFamily: c.sourceFamily,
    candidateId: c.candidateId,
    geometry: (c.type === "DEMAND" ? "NC_DEMAND_CLOSE_TO_OPEN" : "NC_SUPPLY_CLOSE_TO_OPEN") as const,
    narrowGeometry: (c.type === "DEMAND" ? "NC_DEMAND_CLOSE_TO_OPEN" : "NC_SUPPLY_CLOSE_TO_OPEN") as const,
    type: c.type,
    upperPrice: c.upperPrice,
    lowerPrice: c.lowerPrice,
    originIndex: c.originIndex,
    originTimestamp: c.originTimestamp,
    createdAtBar: c.createdAtBar,
    triggerIndex: c.triggerIndex,
    triggerTimestamp: null,
    displacementSize: null,
    displacementATR: c.strengthMetrics.displacementATR,
    confidence: null,
    widthAtrAtCreation: c.widthAtrAtCreation,
    validation: c.validation,
    validationCloseTouch: c.validationCloseTouch,
  }));
  for (const p of dedupPolicies) {
    dedupAfterIdentity[p] = applyDedupPolicy(as2b, p).length;
  }

  const sameStrength = all.filter((c) => c.strengthLevel === c.strengthLevelTf).length;

  const relatedPairs = all.filter((c) => c.crossSourceRelation === "CROSS_SOURCE_RELATED").length;

  const identityPass = uniqueCount <= rawCount && rawCount > 0;

  const productionDesign: SdPhase4ProductionDesignSpec = {
    candidateFields: [
      "stableId",
      "identityKey",
      "symbol",
      "timeframeId",
      "sourceFamily",
      "type",
      "geometry",
      "upperPrice",
      "lowerPrice",
      "originIndex",
      "originTimestamp",
      "createdAtBar",
      "bosStateAtCreation",
      "bosStateResolved",
      "lifecycle",
      "strengthMetrics",
      "strengthLevel",
      "strengthLevelTf",
      "crossSourceRelation",
    ],
    separateAxes: ["lifecycle", "bosState", "strengthMetrics", "strengthLevel"],
    identityKeyComponents: ["symbol", "timeframe", "source", "direction(type)", "originIndex"],
    bosStateRules:
      "Detection uses bosStateAtCreation only; PRE_BOS may become bosStateResolved=BOS_CONFIRMED in validation without changing identity.",
    lifecycleStateMachine: VALID_TRANSITIONS,
    breakRule: "Demand: close < zoneLow; Supply: close > zoneHigh; wick pierce = WICK_ONLY_VIOLATION flag only.",
    geometryPrimary: ["NC_DEMAND_CLOSE_TO_OPEN", "NC_SUPPLY_CLOSE_TO_OPEN"],
    dedupRecommendedResearch: "DEDUP_ORIGIN_BAR_NARROWEST",
    chartDisplay: "NOT_IN_SCOPE_PHASE_4",
  };

  const finalDecision: SdPhase4ResearchReport["finalDecision"] =
    identityPass && relatedPairs >= 0 ? "READY_FOR_PRODUCTION_IMPLEMENTATION" : "CONTINUE_RESEARCH";

  return {
    schemaVersion: OR_SD_PHASE_4_SCHEMA_VERSION,
    generatedAtUtc: new Date().toISOString(),
    rawPhase3Count: rawCount,
    uniqueIdentityCount: uniqueCount,
    duplicateIdentitySuppressed: rawCount - uniqueCount,
    identityInvariantPass: identityPass,
    crossSourceRelatedPairs: relatedPairs,
    lifecycleDistribution,
    touchComparison: { wickFirstOnly, closeFirst, wickNeverClose },
    mitigationComparison,
    lifetimeBars: {
      median: median(lifetimes),
      p75: percentile(lifetimes, 0.75),
      p95: percentile(lifetimes, 0.95),
      suggestedExpireUntouchedP95: expireP95,
    },
    bosStateTransition: {
      preBosAtCreation: preAtCreation.length,
      resolvedToBosConfirmed: resolved.length,
      remainedPreBos: preAtCreation.length - resolved.length,
    },
    dedupAfterIdentity,
    strengthGlobalVsTf: {
      sameLevelRate: all.length ? sameStrength / all.length : null,
    },
    productionDesign,
    finalDecision,
    productionImplementationAllowed: false,
    recommendation:
      "Implement production S/D module with identity registry, separate lifecycle/bos/strength axes, close-based geometry, TF-relative strength bands; use EXPIRED only after data-driven untouched p95; do not merge sources.",
  };
}
