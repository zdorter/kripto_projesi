/**
 * Phase 7 — Structural Support / Resistance research (read-only).
 * Distinct from Supply/Demand production semantics.
 */
import type { Candle } from "../wave/types";
import { computeAtrSeries } from "../wave/swing-detector";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import {
  OPPORTUNITY_RADAR_SWING_CONFIG,
  OPPORTUNITY_RADAR_SYMBOLS,
  closedEvaluationBarIndex,
} from "./opportunity-radar-config";
import type { OpportunityRadarSymbol, OpportunityRadarTimeframeId } from "./opportunity-radar-types";
import { detectSupplyDemandCandidates } from "./opportunity-radar-supply-demand-detector";
import type { SupplyDemandCandidate } from "./opportunity-radar-supply-demand-types";
import {
  BTCUSDT_4H_PHASE_6A_MANUAL_ZONES,
  candidateInterval,
  evaluationAtr,
  intervalMid,
  priceIntervalIou,
  priceIntervalOverlap,
  manualZoneInterval,
} from "./opportunity-radar-supply-demand-phase6a-audit";

export const OR_SSR_RESEARCH_SCHEMA = "SSR_RESEARCH_V1_1" as const;

/** Original Phase 7 (pre bug-fix) BTC 4H metrics for before/after comparison. */
export const PHASE7_ORIGINAL_BTC4H_BASELINE = {
  rawCandidates: 63,
  deduplicatedCandidates: 22,
  supportCandidates: null as number | null,
  resistanceCandidates: null as number | null,
  touchRate: 24.181818181818183,
  reactionRate05: 0.8721804511278195,
  medianReactionAtr: 1.9165171521778774,
  p75ReactionAtr: 2.7601098277654192,
  p90ReactionAtr: 3.492146889483591,
  breakRate: 47,
  flipRate: 10.636363636363637,
  medianTouches: 20,
  sdConfluenceRate: 0.8636363636363636,
  futureRelevanceT3: 18.181818181818183,
  futureRelevanceT6: 20.136363636363637,
  futureRelevanceT12: 21.09090909090909,
  futureRelevanceT24: 22.681818181818183,
} as const;

export type StructuralSide = "SUPPORT" | "RESISTANCE";
export type GeometryModel = "POINT" | "BAND_FIXED" | "BAND_ATR" | "CLOSE_CLUSTER";
export type TouchVariant = "TOUCH_WICK" | "TOUCH_CLOSE" | "TOUCH_BODY";
export type ReactionThresholdAtr = 0.5 | 1.0 | 1.5;
export type EvidenceStrength = "SUPPORTED" | "PARTIALLY_SUPPORTED" | "NOT_SUPPORTED" | "UNCLEAR";
export type MagnitudeStrength = "STRONG" | "MODERATE" | "WEAK" | "NONE";
export type ArchitectureOption = "A" | "B" | "C" | "D";
export type BandEvidence = "YES" | "NO" | "UNCLEAR";
export type BandBestExplanation = "SSR" | "S_AND_D" | "CONFLUENCE" | "OTHER" | "UNCLEAR";
export type BandConfidence = "HIGH" | "MEDIUM" | "LOW";
export type SsrSdConfluenceClass =
  | "SSR_ONLY"
  | "ACTIVE_SD_CONFLUENCE"
  | "NON_ACTIVE_SD_CONFLUENCE";

export const MANUAL_D1 = BTCUSDT_4H_PHASE_6A_MANUAL_ZONES.find((z) => z.id === "D1")!;
export const MANUAL_D2 = BTCUSDT_4H_PHASE_6A_MANUAL_ZONES.find((z) => z.id === "D2")!;

export interface StructuralLevelRange {
  lower: number;
  upper: number;
  midpoint: number;
}

export interface StructuralLevelCandidate {
  candidateId: string;
  symbol: OpportunityRadarSymbol;
  timeframeId: OpportunityRadarTimeframeId;
  source:
    | "SWING_LOW"
    | "SWING_HIGH"
    | "REACTION_CLUSTER"
    | "BOS_LEVEL"
    | "PRIOR_SD_ZONE";
  side: StructuralSide;
  geometryModel: GeometryModel;
  originIndex: number;
  originTimestamp: string;
  formedAtBar: number;
  range: StructuralLevelRange;
  formationAtr: number;
  swingSignificanceAtr: number | null;
}

export interface TouchEvent {
  barIndex: number;
  timestampUtc: string;
  touchVariant: TouchVariant;
}

export interface ReactionStats {
  thresholdAtr: ReactionThresholdAtr;
  forwardWindowBars: number;
  reactionCount: number;
  medianMfeAtr: number | null;
  p75MfeAtr: number | null;
  p90MfeAtr: number | null;
}

export interface CandidateMetrics {
  candidateId: string;
  /** Wick touch visits (consecutive-bar clusters). */
  wickVisitCount: number;
  touchCountByVariant: Record<TouchVariant, number>;
  reactionStats: ReactionStats[];
  /** Visits with MFE ≥ 1.0 ATR (0.5/12 window, touch-time ATR). */
  strongReactionVisitCount: number;
  /** Close-break semantics — at least one qualifying close beyond boundary. */
  broken: boolean;
  /** Research flip heuristic after a close break. */
  flipped: boolean;
  /** @deprecated Use `broken`; kept for transition. */
  breakCount: number;
  /** @deprecated Use `flipped`; kept for transition. */
  flipCount: number;
  firstTouchBar: number | null;
  lastTouchBar: number | null;
  barsSinceOrigin: number;
  barsSinceLastTouch: number | null;
  sdConfluence: "SSR_ONLY" | "SSR_SD_CONFLUENCE";
  confluenceClass: SsrSdConfluenceClass;
  overlappingSdIds: string[];
  overlappingActiveSdIds: string[];
}

const MIN_BAR = 48;
const REACTION_WINDOWS = [3, 6, 12, 24] as const;
const REACTION_THRESHOLDS: ReactionThresholdAtr[] = [0.5, 1.0, 1.5];

function ts(c: Candle): string {
  return new Date(c.time).toISOString();
}

function atrAt(candles: readonly Candle[], bar: number): number | null {
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const v = atr[bar];
  return v != null && v > 0 && isFinite(v) ? v : null;
}

export function geometryFromModel(
  model: GeometryModel,
  price: number,
  atr: number,
  clusterCloses?: number[]
): StructuralLevelRange {
  switch (model) {
    case "POINT":
      return { lower: price, upper: price, midpoint: price };
    case "BAND_FIXED": {
      const half = 400;
      return { lower: price - half, upper: price + half, midpoint: price };
    }
    case "BAND_ATR": {
      const half = 0.45 * atr;
      return { lower: price - half, upper: price + half, midpoint: price };
    }
    case "CLOSE_CLUSTER": {
      const closes = clusterCloses?.length ? clusterCloses : [price];
      const lo = Math.min(...closes);
      const hi = Math.max(...closes);
      return { lower: lo, upper: hi, midpoint: (lo + hi) / 2 };
    }
  }
}

/**
 * Touch visits: maximal consecutive bar indices with the same touch variant.
 * Representative bar = first bar of each visit (causal, deterministic).
 */
export function clusterConsecutiveTouchBars(sortedBars: readonly number[]): number[] {
  if (!sortedBars.length) {
    return [];
  }
  const visits: number[] = [];
  let runStart = sortedBars[0]!;
  let prev = sortedBars[0]!;
  for (let i = 1; i < sortedBars.length; i++) {
    const b = sortedBars[i]!;
    if (b === prev + 1) {
      prev = b;
      continue;
    }
    visits.push(runStart);
    runStart = b;
    prev = b;
  }
  visits.push(runStart);
  return visits;
}

export function touchMatches(
  c: Candle,
  range: StructuralLevelRange,
  variant: TouchVariant
): boolean {
  const bodyLo = Math.min(c.open, c.close);
  const bodyHi = Math.max(c.open, c.close);
  if (variant === "TOUCH_WICK") {
    return c.low <= range.upper && c.high >= range.lower;
  }
  if (variant === "TOUCH_CLOSE") {
    return c.close >= range.lower && c.close <= range.upper;
  }
  return bodyHi >= range.lower && bodyLo <= range.upper;
}

export function maximumFavorableExcursionAtr(
  candles: readonly Candle[],
  touchBar: number,
  side: StructuralSide,
  forwardBars: number,
  atr: number
): number | null {
  if (!(atr > 0)) {
    return null;
  }
  const touch = candles[touchBar]!;
  const ref = side === "SUPPORT" ? touch.low : touch.high;
  let best = 0;
  const end = Math.min(candles.length - 1, touchBar + forwardBars);
  for (let i = touchBar + 1; i <= end; i++) {
    const c = candles[i]!;
    const move = side === "SUPPORT" ? c.high - ref : ref - c.low;
    best = Math.max(best, move);
  }
  return best / atr;
}

export function percentile(values: number[], p: number): number | null {
  if (!values.length) {
    return null;
  }
  const s = [...values].sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.floor(p * (s.length - 1)));
  return s[idx]!;
}

export function median(values: number[]): number | null {
  return percentile(values, 0.5);
}

/** Causal swing candidates — formed only when swing is confirmed at `formedAtBar`. */
export function generateSwingStructuralCandidates(
  symbol: OpportunityRadarSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  candles: readonly Candle[],
  evalBar: number,
  geometryModel: GeometryModel = "BAND_ATR"
): StructuralLevelCandidate[] {
  const out: StructuralLevelCandidate[] = [];
  const emittedSwing = new Set<string>();
  for (let E = MIN_BAR; E <= evalBar; E++) {
    const msl = buildMarketStructureSnapshotAtBar({
      candles: candles.slice(0, E + 1),
      evaluationBarIndex: E,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    });
    for (const s of msl.confirmedSwings) {
      const formedAtBar = s.index + OPPORTUNITY_RADAR_SWING_CONFIG.rightBars;
      if (formedAtBar !== E) {
        continue;
      }
      const side: StructuralSide = s.type === "LOW" ? "SUPPORT" : "RESISTANCE";
      const atr = atrAt(candles, E);
      if (atr == null) {
        continue;
      }
      const swingKey = `${side}|origin_${s.index}`;
      if (emittedSwing.has(swingKey)) {
        continue;
      }
      emittedSwing.add(swingKey);
      let range = geometryFromModel(geometryModel, s.price, atr);
      if (geometryModel === "CLOSE_CLUSTER") {
        const lo = Math.max(0, s.index - 2);
        const closes = candles.slice(lo, s.index + 1).map((c) => c.close);
        range = geometryFromModel("CLOSE_CLUSTER", s.price, atr, closes);
      }
      const disp = Math.abs(candles[E]!.close - s.price) / atr;
      out.push({
        candidateId: `SSR_${symbol}_${timeframeId}_${side}_swing_${s.index}_${geometryModel}`,
        symbol,
        timeframeId,
        source: s.type === "LOW" ? "SWING_LOW" : "SWING_HIGH",
        side,
        geometryModel,
        originIndex: s.index,
        originTimestamp: ts(candles[s.index]!),
        formedAtBar: E,
        range,
        formationAtr: atr,
        swingSignificanceAtr: disp,
      });
    }
  }
  return out;
}

export function dedupeStructuralCandidates(
  candidates: readonly StructuralLevelCandidate[],
  mergeAtr: number,
  _evalAtrFallback: number
): StructuralLevelCandidate[] {
  const sorted = [...candidates].sort(
    (a, b) => a.formedAtBar - b.formedAtBar || a.range.midpoint - b.range.midpoint
  );
  const kept: StructuralLevelCandidate[] = [];
  for (const c of sorted) {
    const dup = kept.find((k) => {
      if (k.side !== c.side || k.symbol !== c.symbol || k.timeframeId !== c.timeframeId) {
        return false;
      }
      const merge = mergeAtr * k.formationAtr;
      return Math.abs(k.range.midpoint - c.range.midpoint) <= merge;
    });
    if (!dup) {
      kept.push(c);
    }
  }
  return kept;
}

export function isSupplyDemandActiveAtEval(sd: SupplyDemandCandidate): boolean {
  return (
    sd.lifecycleState === "ACTIVE" ||
    sd.lifecycleState === "CREATED" ||
    sd.lifecycleState === "TOUCHED"
  );
}

export function classifySdConfluenceForSsr(
  candidate: StructuralLevelCandidate,
  sdCandidates: readonly SupplyDemandCandidate[]
): {
  confluenceClass: SsrSdConfluenceClass;
  overlappingSdIds: string[];
  overlappingActiveSdIds: string[];
} {
  const overlapping = sdCandidates.filter((sd) => {
    if (sd.symbol !== candidate.symbol || sd.timeframeId !== candidate.timeframeId) {
      return false;
    }
    const typeOk =
      (candidate.side === "SUPPORT" && sd.type === "DEMAND") ||
      (candidate.side === "RESISTANCE" && sd.type === "SUPPLY");
    return typeOk && sdOverlap(candidate.range, sd);
  });
  const active = overlapping.filter(isSupplyDemandActiveAtEval);
  if (active.length > 0) {
    return {
      confluenceClass: "ACTIVE_SD_CONFLUENCE",
      overlappingSdIds: overlapping.map((s) => s.candidateId),
      overlappingActiveSdIds: active.map((s) => s.candidateId),
    };
  }
  if (overlapping.length > 0) {
    return {
      confluenceClass: "NON_ACTIVE_SD_CONFLUENCE",
      overlappingSdIds: overlapping.map((s) => s.candidateId),
      overlappingActiveSdIds: [],
    };
  }
  return { confluenceClass: "SSR_ONLY", overlappingSdIds: [], overlappingActiveSdIds: [] };
}

function sdOverlap(
  range: StructuralLevelRange,
  sd: SupplyDemandCandidate
): boolean {
  return priceIntervalOverlap(range, candidateInterval(sd)) > 0;
}

export function computeCandidateMetrics(
  candidate: StructuralLevelCandidate,
  candles: readonly Candle[],
  evalBar: number,
  sdCandidates: readonly SupplyDemandCandidate[]
): CandidateMetrics {
  const wickBars: number[] = [];
  const closeBars: number[] = [];
  const bodyBars: number[] = [];
  for (let i = candidate.formedAtBar + 1; i <= evalBar; i++) {
    const c = candles[i]!;
    if (touchMatches(c, candidate.range, "TOUCH_WICK")) {
      wickBars.push(i);
    }
    if (touchMatches(c, candidate.range, "TOUCH_CLOSE")) {
      closeBars.push(i);
    }
    if (touchMatches(c, candidate.range, "TOUCH_BODY")) {
      bodyBars.push(i);
    }
  }
  const wickVisits = clusterConsecutiveTouchBars(wickBars);
  const closeVisits = clusterConsecutiveTouchBars(closeBars);
  const bodyVisits = clusterConsecutiveTouchBars(bodyBars);
  const touchCountByVariant: Record<TouchVariant, number> = {
    TOUCH_WICK: wickVisits.length,
    TOUCH_CLOSE: closeVisits.length,
    TOUCH_BODY: bodyVisits.length,
  };
  const reactionStats: ReactionStats[] = [];
  let strongReactionVisitCount = 0;
  for (const threshold of REACTION_THRESHOLDS) {
    for (const window of REACTION_WINDOWS) {
      const mfes: number[] = [];
      let reactions = 0;
      for (const bar of wickVisits) {
        if (bar + window > evalBar) {
          continue;
        }
        const touchAtr = atrAt(candles, bar) ?? candidate.formationAtr;
        const mfe = maximumFavorableExcursionAtr(
          candles,
          bar,
          candidate.side,
          window,
          touchAtr
        );
        if (mfe != null && mfe >= threshold) {
          reactions++;
          mfes.push(mfe);
        }
      }
      if (threshold === 1.0 && window === 12) {
        strongReactionVisitCount = reactions;
      }
      reactionStats.push({
        thresholdAtr: threshold,
        forwardWindowBars: window,
        reactionCount: reactions,
        medianMfeAtr: median(mfes),
        p75MfeAtr: percentile(mfes, 0.75),
        p90MfeAtr: percentile(mfes, 0.9),
      });
    }
  }
  let broken = false;
  let flipped = false;
  for (let i = candidate.formedAtBar + 1; i <= evalBar; i++) {
    const c = candles[i]!;
    if (candidate.side === "SUPPORT" && c.close < candidate.range.lower) {
      broken = true;
      if (!flipped) {
        for (let j = i + 1; j <= Math.min(evalBar, i + 24); j++) {
          const c2 = candles[j]!;
          if (c2.high >= candidate.range.lower && c2.close > candidate.range.upper) {
            flipped = true;
            break;
          }
        }
      }
    }
    if (candidate.side === "RESISTANCE" && c.close > candidate.range.upper) {
      broken = true;
      if (!flipped) {
        for (let j = i + 1; j <= Math.min(evalBar, i + 24); j++) {
          const c2 = candles[j]!;
          if (c2.low <= candidate.range.upper && c2.close < candidate.range.lower) {
            flipped = true;
            break;
          }
        }
      }
    }
  }
  const conf = classifySdConfluenceForSsr(candidate, sdCandidates);
  const sdConfluence =
    conf.confluenceClass === "SSR_ONLY" ? "SSR_ONLY" : ("SSR_SD_CONFLUENCE" as const);
  const firstTouchBar = wickVisits[0] ?? null;
  const lastTouchBar = wickVisits.length ? wickVisits[wickVisits.length - 1]! : null;
  return {
    candidateId: candidate.candidateId,
    wickVisitCount: wickVisits.length,
    touchCountByVariant,
    reactionStats,
    strongReactionVisitCount,
    broken,
    flipped,
    breakCount: broken ? 1 : 0,
    flipCount: flipped ? 1 : 0,
    firstTouchBar,
    lastTouchBar,
    barsSinceOrigin: evalBar - candidate.formedAtBar,
    barsSinceLastTouch: lastTouchBar != null ? evalBar - lastTouchBar : null,
    sdConfluence,
    confluenceClass: conf.confluenceClass,
    overlappingSdIds: conf.overlappingSdIds,
    overlappingActiveSdIds: conf.overlappingActiveSdIds,
  };
}

export interface ManualBandStructuralAnalysis {
  bandId: "D1" | "D2";
  range: { lower: number; upper: number };
  structuralCandidateExists: boolean;
  nearestSwingSupport: { index: number; price: number; timestampUtc: string } | null;
  wickVisitCount: number;
  wickTouchCount: number;
  closeVisitCount: number;
  closeTouchCount: number;
  closesInsideBand: number;
  reactionCount05AtrWindow12: number;
  reactionsAfterFirstWickVisit: number;
  medianReactionMfeAtr: number | null;
  bestProductionDemandId: string | null;
  meaningfulSdOverlap: boolean;
  iouWithBestDemand: number | null;
  ssrEvidence: BandEvidence;
  sdEvidence: BandEvidence;
  confidence: BandConfidence;
  bestExplanation: BandBestExplanation;
  /** @deprecated Use bestExplanation */
  betterExplainedAsStructuralThanSd: EvidenceStrength;
}

export interface GeometryModelComparisonRow {
  model: GeometryModel;
  rawCandidates: number;
  deduplicatedCandidates: number;
  candidatesPer100Bars: number;
  medianReaction05Win12: number | null;
  manualD1WickTouches: number;
}

export interface RepeatedReactionBucketSummary {
  bucket: "1_reaction" | "2_reactions" | "3plus_reactions";
  candidateCount: number;
  medianFutureReaction05Win12: number | null;
}

export interface AgeFreshnessBucket {
  label: string;
  maxBarsSinceLastTouch: number;
  candidateCount: number;
  medianReaction05Win12: number | null;
}

export interface ConfluenceReactionLift {
  ssrOnlyMedianMfe05Win12: number | null;
  confluenceMedianMfe05Win12: number | null;
  liftAtr: number | null;
}

function bestProductionDemandOverlap(
  range: { lower: number; upper: number },
  sdCandidates: readonly SupplyDemandCandidate[]
): { candidate: SupplyDemandCandidate; iou: number } | null {
  let best: { candidate: SupplyDemandCandidate; iou: number } | null = null;
  for (const s of sdCandidates) {
    if (s.type !== "DEMAND") {
      continue;
    }
    const iou = priceIntervalIou(range, candidateInterval(s));
    if (!best || iou > best.iou) {
      best = { candidate: s, iou };
    }
  }
  return best?.iou > 0 ? best : null;
}

const MEANINGFUL_SD_IOU = 0.1;

export function classifyManualBandExplanation(input: {
  bandId: "D1" | "D2";
  wickVisitCount: number;
  reactionCount05Win12: number;
  iouWithBestDemand: number | null;
  structuralCandidateExists: boolean;
  bestDemandActive: boolean;
}): Pick<
  ManualBandStructuralAnalysis,
  "ssrEvidence" | "sdEvidence" | "confidence" | "bestExplanation" | "betterExplainedAsStructuralThanSd"
> {
  const iou = input.iouWithBestDemand ?? 0;
  const ssrEvidence: BandEvidence =
    input.structuralCandidateExists && input.wickVisitCount >= 2 && input.reactionCount05Win12 >= 1
      ? "YES"
      : input.wickVisitCount >= 1
        ? "UNCLEAR"
        : "NO";
  const sdEvidence: BandEvidence =
    iou >= 0.5 ? "YES" : iou >= MEANINGFUL_SD_IOU ? "UNCLEAR" : "NO";
  let bestExplanation: BandBestExplanation = "UNCLEAR";
  if (sdEvidence === "YES" && ssrEvidence === "YES") {
    bestExplanation = "CONFLUENCE";
  } else if (sdEvidence === "YES" && iou >= 0.5) {
    bestExplanation = "S_AND_D";
  } else if (ssrEvidence === "YES" && iou < MEANINGFUL_SD_IOU) {
    bestExplanation = "SSR";
  } else if (ssrEvidence === "YES" && sdEvidence === "UNCLEAR") {
    bestExplanation = "CONFLUENCE";
  }
  if (input.bandId === "D2" && iou >= 0.5 && input.bestDemandActive) {
    bestExplanation =
      ssrEvidence === "YES" ? "CONFLUENCE" : "S_AND_D";
  }
  const confidence: BandConfidence =
    bestExplanation === "S_AND_D" && iou >= 0.75
      ? "HIGH"
      : bestExplanation === "SSR" && input.reactionCount05Win12 >= 2
        ? "MEDIUM"
        : bestExplanation === "CONFLUENCE"
          ? "MEDIUM"
          : "LOW";
  const betterExplainedAsStructuralThanSd: EvidenceStrength =
    bestExplanation === "SSR"
      ? "SUPPORTED"
      : bestExplanation === "S_AND_D"
        ? "NOT_SUPPORTED"
        : bestExplanation === "CONFLUENCE"
          ? "PARTIALLY_SUPPORTED"
          : "UNCLEAR";
  return { ssrEvidence, sdEvidence, confidence, bestExplanation, betterExplainedAsStructuralThanSd };
}

export function analyzeManualBandStructural(
  bandId: "D1" | "D2",
  candles: readonly Candle[],
  evalBar: number,
  sdCandidates: readonly SupplyDemandCandidate[],
  swingCandidates: readonly StructuralLevelCandidate[]
): ManualBandStructuralAnalysis {
  const manual = bandId === "D1" ? MANUAL_D1 : MANUAL_D2;
  const range = manualZoneInterval(manual);
  let closesInsideBand = 0;
  const wickBars: number[] = [];
  const closeBars: number[] = [];
  const mfes: number[] = [];
  for (let i = 0; i <= evalBar; i++) {
    const c = candles[i]!;
    const bandRange = { ...range, midpoint: intervalMid(range) };
    if (c.close >= range.lower && c.close <= range.upper) {
      closesInsideBand++;
    }
    if (touchMatches(c, bandRange, "TOUCH_CLOSE")) {
      closeBars.push(i);
    }
    if (touchMatches(c, bandRange, "TOUCH_WICK")) {
      wickBars.push(i);
    }
  }
  const wickVisits = clusterConsecutiveTouchBars(wickBars);
  const closeVisits = clusterConsecutiveTouchBars(closeBars);
  for (const bar of wickVisits) {
    if (bar + 12 > evalBar) {
      continue;
    }
    const touchAtr = atrAt(candles, bar) ?? evaluationAtr(candles) ?? 924;
    const mfe = maximumFavorableExcursionAtr(candles, bar, "SUPPORT", 12, touchAtr);
    if (mfe != null) {
      mfes.push(mfe);
    }
  }
  const reactionCount05 = mfes.filter((m) => m >= 0.5).length;
  let reactionsAfterFirst = 0;
  if (wickVisits.length > 1) {
    for (const bar of wickVisits.slice(1)) {
      if (bar + 12 > evalBar) {
        continue;
      }
      const touchAtr = atrAt(candles, bar) ?? evaluationAtr(candles) ?? 924;
      const mfe = maximumFavorableExcursionAtr(candles, bar, "SUPPORT", 12, touchAtr);
      if (mfe != null && mfe >= 0.5) {
        reactionsAfterFirst++;
      }
    }
  }
  const nearest = swingCandidates
    .filter((s) => s.side === "SUPPORT")
    .map((s) => ({
      index: s.originIndex,
      price: s.range.midpoint,
      timestampUtc: s.originTimestamp,
      d: Math.abs(s.range.midpoint - intervalMid(range)),
    }))
    .sort((a, b) => a.d - b.d)[0];
  const bestDemand = bestProductionDemandOverlap(range, sdCandidates);
  const iouDemand = bestDemand?.iou ?? null;
  const overlappingSwing = swingCandidates.some(
    (s) => priceIntervalOverlap(range, s.range) > 0 && s.side === "SUPPORT"
  );
  const classified = classifyManualBandExplanation({
    bandId,
    wickVisitCount: wickVisits.length,
    reactionCount05Win12: reactionCount05,
    iouWithBestDemand: iouDemand,
    structuralCandidateExists: overlappingSwing,
    bestDemandActive: bestDemand ? isSupplyDemandActiveAtEval(bestDemand.candidate) : false,
  });
  return {
    bandId,
    range: { lower: manual.zoneLower, upper: manual.zoneUpper },
    structuralCandidateExists: overlappingSwing,
    nearestSwingSupport: nearest
      ? { index: nearest.index, price: nearest.price, timestampUtc: nearest.timestampUtc }
      : null,
    wickVisitCount: wickVisits.length,
    wickTouchCount: wickBars.length,
    closeVisitCount: closeVisits.length,
    closeTouchCount: closeBars.length,
    closesInsideBand,
    reactionCount05AtrWindow12: reactionCount05,
    reactionsAfterFirstWickVisit: reactionsAfterFirst,
    medianReactionMfeAtr: median(mfes),
    bestProductionDemandId: bestDemand?.candidate.candidateId ?? null,
    meaningfulSdOverlap: (iouDemand ?? 0) >= MEANINGFUL_SD_IOU,
    iouWithBestDemand: iouDemand,
    ...classified,
  };
}

export function reactionCountAt(
  metrics: CandidateMetrics,
  threshold: ReactionThresholdAtr,
  window: number
): number {
  return (
    metrics.reactionStats.find(
      (s) => s.thresholdAtr === threshold && s.forwardWindowBars === window
    )?.reactionCount ?? 0
  );
}

export function compareGeometryModelsOnSeries(
  symbol: OpportunityRadarSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  candles: readonly Candle[],
  evalBar: number,
  manualD1 = MANUAL_D1
): GeometryModelComparisonRow[] {
  const atr = evaluationAtr(candles) ?? atrAt(candles, evalBar) ?? 924;
  const d1Range = manualZoneInterval(manualD1);
  const models: GeometryModel[] = ["POINT", "BAND_FIXED", "BAND_ATR", "CLOSE_CLUSTER"];
  return models.map((model) => {
    const raw = generateSwingStructuralCandidates(symbol, timeframeId, candles, evalBar, model);
    const deduped = dedupeStructuralCandidates(raw, 0.35, atr);
    const mfeMedians = deduped.map((c) => {
      const cm = computeCandidateMetrics(c, candles, evalBar, []);
      const stat = cm.reactionStats.find((s) => s.thresholdAtr === 0.5 && s.forwardWindowBars === 12);
      return stat?.medianMfeAtr ?? null;
    });
    const wickBars: number[] = [];
    const probe = geometryFromModel(model, intervalMid(d1Range), atr);
    for (let i = 0; i <= evalBar; i++) {
      if (touchMatches(candles[i]!, probe, "TOUCH_WICK")) {
        wickBars.push(i);
      }
    }
    return {
      model,
      rawCandidates: raw.length,
      deduplicatedCandidates: deduped.length,
      candidatesPer100Bars: (deduped.length / candles.length) * 100,
      medianReaction05Win12: median(mfeMedians.filter((x): x is number => x != null)),
      manualD1WickTouches: clusterConsecutiveTouchBars(wickBars).length,
    };
  });
}

export function summarizeRepeatedReactionBuckets(
  metrics: readonly CandidateMetrics[]
): RepeatedReactionBucketSummary[] {
  const buckets: RepeatedReactionBucketSummary["bucket"][] = [
    "1_reaction",
    "2_reactions",
    "3plus_reactions",
  ];
  return buckets.map((bucket) => {
    const filtered = metrics.filter((m) => {
      const r = reactionCountAt(m, 0.5, 12);
      if (bucket === "1_reaction") {
        return r === 1;
      }
      if (bucket === "2_reactions") {
        return r === 2;
      }
      return r >= 3;
    });
    const future = filtered.map((m) => reactionCountAt(m, 0.5, 24));
    return {
      bucket,
      candidateCount: filtered.length,
      medianFutureReaction05Win12: median(future),
    };
  });
}

export function summarizeAgeFreshness(
  metrics: readonly CandidateMetrics[]
): AgeFreshnessBucket[] {
  const defs: { label: string; max: number }[] = [
    { label: "fresh_0_24", max: 24 },
    { label: "mid_25_72", max: 72 },
    { label: "stale_73_plus", max: Number.POSITIVE_INFINITY },
  ];
  return defs.map((d, idx) => {
    const min = idx === 0 ? 0 : defs[idx - 1]!.max + 1;
    const filtered = metrics.filter((m) => {
      const age = m.barsSinceLastTouch ?? m.barsSinceOrigin;
      if (d.max === Number.POSITIVE_INFINITY) {
        return age >= min;
      }
      return age >= min && age <= d.max;
    });
    const reactions = filtered.map((m) => reactionCountAt(m, 0.5, 12));
    return {
      label: d.label,
      maxBarsSinceLastTouch: d.max === Number.POSITIVE_INFINITY ? 9999 : d.max,
      candidateCount: filtered.length,
      medianReaction05Win12: median(reactions),
    };
  });
}

export function computeConfluenceReactionLift(
  metrics: readonly CandidateMetrics[],
  candles: readonly Candle[],
  candidates: readonly StructuralLevelCandidate[],
  evalBar: number
): ConfluenceReactionLift {
  const mfes = (kind: SsrSdConfluenceClass) => {
    const out: number[] = [];
    for (const m of metrics.filter((x) => x.confluenceClass === kind)) {
      const cand = candidates.find((c) => c.candidateId === m.candidateId);
      if (!cand) {
        continue;
      }
      const stat = m.reactionStats.find((s) => s.thresholdAtr === 0.5 && s.forwardWindowBars === 12);
      if (stat?.medianMfeAtr != null) {
        out.push(stat.medianMfeAtr);
      }
    }
    return out;
  };
  const only = median(mfes("SSR_ONLY"));
  const both = median(mfes("ACTIVE_SD_CONFLUENCE"));
  return {
    ssrOnlyMedianMfe05Win12: only,
    confluenceMedianMfe05Win12: both,
    liftAtr: only != null && both != null ? both - only : null,
  };
}

/** Research-only: prior production S/D zones as broader structural regions. */
export function generatePriorSdStructuralCandidates(
  symbol: OpportunityRadarSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  candles: readonly Candle[],
  sdCandidates: readonly SupplyDemandCandidate[]
): StructuralLevelCandidate[] {
  const out: StructuralLevelCandidate[] = [];
  for (const sd of sdCandidates) {
    const side: StructuralSide = sd.type === "DEMAND" ? "SUPPORT" : "RESISTANCE";
    const lo = sd.zoneLower;
    const hi = sd.zoneUpper;
    out.push({
      candidateId: `SSR_${symbol}_${timeframeId}_${side}_prior_sd_${sd.originIndex}`,
      symbol,
      timeframeId,
      source: "PRIOR_SD_ZONE",
      side,
      geometryModel: "BAND_FIXED",
      originIndex: sd.originIndex,
      originTimestamp: sd.originTimestamp,
      formedAtBar: sd.createdAtBar,
      range: { lower: lo, upper: hi, midpoint: (lo + hi) / 2 },
      formationAtr: atrAt(candles, sd.createdAtBar) ?? sd.zoneWidthATR,
      swingSignificanceAtr: sd.zoneWidthATR,
    });
  }
  return out;
}

export interface TimeframeSummary {
  timeframeId: OpportunityRadarTimeframeId;
  rawCandidates: number;
  deduplicatedCandidates: number;
  candidatesPer100Bars: number;
  medianTouches: number | null;
  medianReaction05Win12: number | null;
  sdConfluenceRate: number;
}

export interface StructuralLevelResearchReport {
  schemaVersion: typeof OR_SSR_RESEARCH_SCHEMA;
  generatedAtUtc: string;
  primary: {
    symbol: "BTCUSDT";
    timeframeId: "4H";
    candleCount: number;
    evaluationAtr: number | null;
    rawCandidates: number;
    deduplicatedCandidates: number;
    supportCandidates: number;
    resistanceCandidates: number;
    candidatesPer100Bars: number;
  };
  btc4hMetrics: {
    touchVisitRate: number;
    reactionRate05: number;
    medianReactionAtr: number | null;
    p75ReactionAtr: number | null;
    p90ReactionAtr: number | null;
    /** Fraction of candidates with ≥1 close break (0–1). */
    breakRate: number;
    /** Fraction of candidates with flip heuristic (0–1). */
    flipRate: number;
    medianWickVisits: number | null;
    medianAgeBars: number | null;
    sdConfluenceRate: number;
    activeSdConfluenceRate: number;
    futureRelevance: Record<string, number>;
  };
  d1Analysis: ManualBandStructuralAnalysis;
  d2Analysis: ManualBandStructuralAnalysis;
  d1D2Relationship:
    | "ONE_REGION"
    | "TWO_STRUCTURAL_LEVELS"
    | "ONE_SSR_PLUS_ONE_SD"
    | "ONE_SD_PLUS_ONE_SSR"
    | "CONFLUENCE_REGION"
    | "UNCLEAR";
  ssrDistinctConcept: EvidenceStrength;
  repeatedReactionEvidence: MagnitudeStrength;
  forwardValidation: EvidenceStrength;
  sdConfluenceEvidence: MagnitudeStrength;
  crossTimeframeConsistency: EvidenceStrength;
  falsePositiveRisk: "LOW" | "MEDIUM" | "HIGH";
  separateSsrJustified: "YES" | "NO" | "UNCLEAR";
  recommendedArchitecture: ArchitectureOption;
  productionImplementationAllowed: boolean;
  comparisonTable: Record<string, { supplyDemand: string; structuralSr: string }>;
  crossTimeframe: TimeframeSummary[];
  geometryModelComparison: GeometryModelComparisonRow[];
  bestGeometryModelForBtc4h: GeometryModel;
  repeatedReactionBuckets: RepeatedReactionBucketSummary[];
  ageFreshness: AgeFreshnessBucket[];
  confluenceReactionLift: ConfluenceReactionLift;
  priorSdZoneCandidateCount: number;
  productionCodeChanged: false;
}

export function assessD1D2Relationship(
  d1: ManualBandStructuralAnalysis,
  d2: ManualBandStructuralAnalysis
): StructuralLevelResearchReport["d1D2Relationship"] {
  if (d1.bestExplanation === "CONFLUENCE" && d2.bestExplanation === "CONFLUENCE") {
    return "CONFLUENCE_REGION";
  }
  if (d1.bestExplanation === "SSR" && d2.bestExplanation === "S_AND_D") {
    return "ONE_SSR_PLUS_ONE_SD";
  }
  if (
    d1.bestExplanation === "SSR" &&
    (d2.bestExplanation === "CONFLUENCE" || d2.bestExplanation === "S_AND_D")
  ) {
    return "ONE_SSR_PLUS_ONE_SD";
  }
  if (d1.bestExplanation === "S_AND_D" && d2.bestExplanation === "SSR") {
    return "ONE_SD_PLUS_ONE_SSR";
  }
  if (d1.bestExplanation === "CONFLUENCE" && d2.bestExplanation === "CONFLUENCE") {
    return "CONFLUENCE_REGION";
  }
  const overlapEdge = d1.range.upper === d2.range.lower;
  if (
    overlapEdge &&
    Math.abs(d1.wickVisitCount - d2.wickVisitCount) <= 3 &&
    d1.bestExplanation === d2.bestExplanation
  ) {
    return "ONE_REGION";
  }
  if (d1.ssrEvidence === "YES" && d2.ssrEvidence === "YES" && d2.sdEvidence === "YES") {
    return "CONFLUENCE_REGION";
  }
  if (d1.structuralCandidateExists && d2.structuralCandidateExists) {
    return "TWO_STRUCTURAL_LEVELS";
  }
  return "UNCLEAR";
}

export function buildComparisonTable(input: {
  deduped: readonly StructuralLevelCandidate[];
  metrics: readonly CandidateMetrics[];
  d1: ManualBandStructuralAnalysis;
}): StructuralLevelResearchReport["comparisonTable"] {
  const ssrOnly = input.metrics.filter((m) => m.confluenceClass === "SSR_ONLY");
  const withActiveSd = input.metrics.filter((m) => m.confluenceClass === "ACTIVE_SD_CONFLUENCE");
  const multiReaction =
    input.metrics.filter((m) => reactionCountAt(m, 0.5, 12) >= 2).length / Math.max(1, input.metrics.length);
  return {
    primaryObject: { supplyDemand: "Origin base + displacement zone", structuralSr: "Historical level / reaction region" },
    originRequired: { supplyDemand: "SUPPORTED", structuralSr: "NOT_SUPPORTED" },
    displacementRequired: { supplyDemand: "SUPPORTED", structuralSr: "NOT_SUPPORTED" },
    priceLevel: { supplyDemand: "PARTIALLY_SUPPORTED", structuralSr: "SUPPORTED" },
    zone: { supplyDemand: "SUPPORTED", structuralSr: "SUPPORTED" },
    multipleReactions: {
      supplyDemand: "PARTIALLY_SUPPORTED",
      structuralSr: multiReaction >= 0.35 ? "SUPPORTED" : "PARTIALLY_SUPPORTED",
    },
    bosRelevance: { supplyDemand: "SUPPORTED", structuralSr: "NOT_SUPPORTED" },
    retest: { supplyDemand: "SUPPORTED", structuralSr: "SUPPORTED" },
    lifecycle: { supplyDemand: "SUPPORTED", structuralSr: "PARTIALLY_SUPPORTED" },
    brokenBehavior: { supplyDemand: "SUPPORTED", structuralSr: "PARTIALLY_SUPPORTED" },
    flip: { supplyDemand: "NOT_SUPPORTED", structuralSr: "PARTIALLY_SUPPORTED" },
    timeDecay: { supplyDemand: "PARTIALLY_SUPPORTED", structuralSr: "UNCLEAR" },
    typicalWidth: { supplyDemand: "Close-to-open body (narrow)", structuralSr: "BAND_ATR default in research" },
    manualD1Compatibility: {
      supplyDemand: "NOT_SUPPORTED",
      structuralSr: input.d1.bestExplanation === "SSR" ? "SUPPORTED" : "PARTIALLY_SUPPORTED",
    },
    empiricalSsrOnlyShare: {
      supplyDemand: "N/A",
      structuralSr: `${((ssrOnly.length / Math.max(1, input.metrics.length)) * 100).toFixed(0)}% candidates`,
    },
    empiricalActiveConfluenceShare: {
      supplyDemand: "N/A",
      structuralSr: `${((withActiveSd.length / Math.max(1, input.metrics.length)) * 100).toFixed(0)}% candidates`,
    },
  };
}

export function buildStructuralLevelResearchReport(input: {
  symbol: OpportunityRadarSymbol;
  candlesByTf: Record<OpportunityRadarTimeframeId, Candle[]>;
}): StructuralLevelResearchReport {
  const tf4h = input.candlesByTf["4H"];
  const evalBar = closedEvaluationBarIndex(tf4h.length);
  const evalAtr = evaluationAtr(tf4h) ?? 924;
  const raw = generateSwingStructuralCandidates(input.symbol, "4H", tf4h, evalBar, "BAND_ATR");
  const deduped = dedupeStructuralCandidates(raw, 0.35, evalAtr);
  const sd = detectSupplyDemandCandidates(input.symbol, "4H", tf4h);
  const metrics = deduped.map((c) => computeCandidateMetrics(c, tf4h, evalBar, sd));

  const allMfes: number[] = [];
  let totalReactions05 = 0;
  let totalVisits = 0;
  let brokenCandidates = 0;
  let flippedCandidates = 0;
  let confluence = 0;
  let activeConfluence = 0;
  for (const m of metrics) {
    totalVisits += m.wickVisitCount;
    if (m.broken) {
      brokenCandidates++;
    }
    if (m.flipped) {
      flippedCandidates++;
    }
    if (m.sdConfluence === "SSR_SD_CONFLUENCE") {
      confluence++;
    }
    if (m.confluenceClass === "ACTIVE_SD_CONFLUENCE") {
      activeConfluence++;
    }
    const stat = m.reactionStats.find(
      (s) => s.thresholdAtr === 0.5 && s.forwardWindowBars === 12
    );
    if (stat) {
      totalReactions05 += stat.reactionCount;
      if (stat.medianMfeAtr != null) {
        allMfes.push(stat.medianMfeAtr);
      }
    }
  }
  const supportCandidates = deduped.filter((c) => c.side === "SUPPORT").length;
  const resistanceCandidates = deduped.filter((c) => c.side === "RESISTANCE").length;

  const d1 = analyzeManualBandStructural("D1", tf4h, evalBar, sd, deduped);
  const d2 = analyzeManualBandStructural("D2", tf4h, evalBar, sd, deduped);
  const d1D2Relationship = assessD1D2Relationship(d1, d2);

  const crossTimeframe: TimeframeSummary[] = [];
  for (const tf of ["4H", "1H", "15M", "5M"] as const) {
    const candles = input.candlesByTf[tf];
    if (!candles?.length) {
      continue;
    }
    const eBar = closedEvaluationBarIndex(candles.length);
    const atr = evaluationAtr(candles) ?? 1;
    const r = generateSwingStructuralCandidates(input.symbol, tf, candles, eBar, "BAND_ATR");
    const d = dedupeStructuralCandidates(r, 0.35, atr);
    const sdTf = detectSupplyDemandCandidates(input.symbol, tf, candles);
    const mTf = d.map((c) => computeCandidateMetrics(c, candles, eBar, sdTf));
    const touches = mTf.map((m) => m.wickVisitCount);
    const reactions = mTf.flatMap((m) =>
      m.reactionStats
        .filter((s) => s.thresholdAtr === 0.5 && s.forwardWindowBars === 12)
        .map((s) => s.reactionCount)
    );
    crossTimeframe.push({
      timeframeId: tf,
      rawCandidates: r.length,
      deduplicatedCandidates: d.length,
      candidatesPer100Bars: (d.length / candles.length) * 100,
      medianTouches: median(touches),
      medianReaction05Win12: median(reactions),
      sdConfluenceRate: mTf.length
        ? mTf.filter((m) => m.confluenceClass === "ACTIVE_SD_CONFLUENCE").length / mTf.length
        : 0,
    });
  }

  const density = (deduped.length / tf4h.length) * 100;
  const falsePositiveRisk: "LOW" | "MEDIUM" | "HIGH" =
    density > 12 ? "HIGH" : density > 6 ? "MEDIUM" : "LOW";

  const repeatedReactionEvidence: MagnitudeStrength =
    metrics.filter((m) => reactionCountAt(m, 0.5, 12) >= 3).length >= 3
      ? "STRONG"
      : metrics.filter((m) => reactionCountAt(m, 0.5, 12) >= 2).length >= 2
        ? "MODERATE"
        : "WEAK";

  const forwardValidation: EvidenceStrength =
    totalReactions05 >= 10 && (median(allMfes) ?? 0) >= 0.45
      ? "SUPPORTED"
      : totalReactions05 >= 4
        ? "PARTIALLY_SUPPORTED"
        : "NOT_SUPPORTED";

  const sdConfluenceEvidence: MagnitudeStrength =
    activeConfluence / Math.max(1, deduped.length) > 0.25
      ? "MODERATE"
      : activeConfluence > 0
        ? "WEAK"
        : "NONE";

  const tfSpread = crossTimeframe.map((t) => t.candidatesPer100Bars);
  const crossTimeframeConsistency: EvidenceStrength =
    tfSpread.length >= 2 && Math.max(...tfSpread) / Math.max(0.01, Math.min(...tfSpread)) < 4
      ? "PARTIALLY_SUPPORTED"
      : "UNCLEAR";

  const separateSsrJustified: "YES" | "NO" | "UNCLEAR" =
    (d1.bestExplanation === "SSR" || d1.bestExplanation === "CONFLUENCE") &&
    d1.ssrEvidence === "YES" &&
    forwardValidation !== "NOT_SUPPORTED"
      ? "YES"
      : forwardValidation === "NOT_SUPPORTED"
        ? "NO"
        : "UNCLEAR";

  const ssrOnlyShare = metrics.filter((m) => m.confluenceClass === "SSR_ONLY").length / Math.max(1, metrics.length);
  const ssrDistinctConcept: EvidenceStrength =
    ssrOnlyShare >= 0.15 && d1.ssrEvidence === "YES"
      ? "PARTIALLY_SUPPORTED"
      : ssrOnlyShare >= 0.05
        ? "UNCLEAR"
        : "NOT_SUPPORTED";

  const recommendedArchitecture: ArchitectureOption =
    separateSsrJustified === "YES" ? "B" : separateSsrJustified === "NO" ? "D" : "C";

  const productionImplementationAllowed =
    separateSsrJustified === "YES" &&
    falsePositiveRisk === "LOW" &&
    forwardValidation === "SUPPORTED" &&
    crossTimeframeConsistency !== "UNCLEAR" &&
    repeatedReactionEvidence !== "WEAK" &&
    Boolean(d1.structuralCandidateExists || d1.wickVisitCount >= 2);

  const futureRelevance: Record<string, number> = {};
  for (const w of REACTION_WINDOWS) {
    const stat = metrics.flatMap((m) =>
      m.reactionStats.filter((s) => s.thresholdAtr === 0.5 && s.forwardWindowBars === w)
    );
    futureRelevance[`T+${w}`] =
      stat.length > 0 ? stat.reduce((a, s) => a + s.reactionCount, 0) / stat.length : 0;
  }

  const geometryModelComparison = compareGeometryModelsOnSeries(
    input.symbol,
    "4H",
    tf4h,
    evalBar
  );
  const bestGeometryModelForBtc4h =
    [...geometryModelComparison].sort(
      (a, b) =>
        (b.medianReaction05Win12 ?? 0) - (a.medianReaction05Win12 ?? 0) ||
        a.candidatesPer100Bars - b.candidatesPer100Bars
    )[0]?.model ?? "BAND_ATR";
  const repeatedReactionBuckets = summarizeRepeatedReactionBuckets(metrics);
  const ageFreshness = summarizeAgeFreshness(metrics);
  const confluenceReactionLift = computeConfluenceReactionLift(metrics, tf4h, deduped, evalBar);
  const priorSdZoneCandidateCount = generatePriorSdStructuralCandidates(
    input.symbol,
    "4H",
    tf4h,
    sd
  ).length;

  return {
    schemaVersion: OR_SSR_RESEARCH_SCHEMA,
    generatedAtUtc: new Date().toISOString(),
    primary: {
      symbol: "BTCUSDT",
      timeframeId: "4H",
      candleCount: tf4h.length,
      evaluationAtr: evalAtr,
      rawCandidates: raw.length,
      deduplicatedCandidates: deduped.length,
      supportCandidates,
      resistanceCandidates,
      candidatesPer100Bars: density,
    },
    btc4hMetrics: {
      touchVisitRate: totalVisits / Math.max(1, deduped.length),
      reactionRate05: totalReactions05 / Math.max(1, totalVisits),
      medianReactionAtr: median(allMfes),
      p75ReactionAtr: percentile(allMfes, 0.75),
      p90ReactionAtr: percentile(allMfes, 0.9),
      breakRate: brokenCandidates / Math.max(1, deduped.length),
      flipRate: flippedCandidates / Math.max(1, deduped.length),
      medianWickVisits: median(metrics.map((m) => m.wickVisitCount)),
      medianAgeBars: median(metrics.map((m) => m.barsSinceOrigin)),
      sdConfluenceRate: confluence / Math.max(1, deduped.length),
      activeSdConfluenceRate: activeConfluence / Math.max(1, deduped.length),
      futureRelevance,
    },
    d1Analysis: d1,
    d2Analysis: d2,
    d1D2Relationship,
    repeatedReactionEvidence,
    forwardValidation,
    sdConfluenceEvidence,
    crossTimeframeConsistency,
    falsePositiveRisk,
    separateSsrJustified,
    recommendedArchitecture,
    productionImplementationAllowed,
    ssrDistinctConcept,
    comparisonTable: buildComparisonTable({ deduped, metrics, d1 }),
    crossTimeframe,
    geometryModelComparison,
    bestGeometryModelForBtc4h,
    repeatedReactionBuckets,
    ageFreshness,
    confluenceReactionLift,
    priorSdZoneCandidateCount,
    productionCodeChanged: false,
  };
}

export function buildMultiSymbolStructuralResearch(
  candlesBySymbol: Map<OpportunityRadarSymbol, Record<OpportunityRadarTimeframeId, Candle[]>>
): StructuralLevelResearchReport {
  const btc = candlesBySymbol.get("BTCUSDT");
  if (!btc) {
    throw new Error("BTCUSDT candles required");
  }
  return buildStructuralLevelResearchReport({ symbol: "BTCUSDT", candlesByTf: btc });
}

export { OPPORTUNITY_RADAR_SYMBOLS };
