/**
 * BULLISH_RECLAIM / dip reversal research (RESEARCH ONLY).
 * Independent of production alerts, LONG CONTEXT, and MSL semantics.
 */
import type { Candle } from "../wave/types";
import { computeAtrSeries } from "../wave/swing-detector";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import {
  OPPORTUNITY_RADAR_SWING_CONFIG,
  OPPORTUNITY_RADAR_SYMBOLS,
} from "./opportunity-radar-config";
import type { OpportunityRadarSymbol } from "./opportunity-radar-types";
import { detectSupplyDemandCandidates } from "./opportunity-radar-supply-demand-detector";
import {
  buildMslBaselineRowsFromSnapshot,
  filterStructuralLayerRows,
  sliceBtcUsdt4hResearchWindow,
} from "./opportunity-radar-4h-structural-swing-research";
import type { SupplyDemandCandidate } from "./opportunity-radar-supply-demand-types";

export const OR_BULLISH_RECLAIM_RESEARCH_SCHEMA = "OR_BULLISH_RECLAIM_RESEARCH_V1" as const;

export const STRUCTURAL_D1_0_12 = { minAtr: 1.0, minBars: 12 } as const;

export const RECLAIM_FORWARD_HORIZONS = [1, 2, 3, 6, 12, 24] as const;
export type ReclaimForwardHorizon = (typeof RECLAIM_FORWARD_HORIZONS)[number];

export const RECLAIM_SUCCESS_ATR = [0.5, 1.0, 1.5, 2.0] as const;
export const RECLAIM_ADVERSE_ATR = [0.5, 1.0] as const;

export const DIP_LOOKBACK_BARS = [5, 8, 12, 20] as const;
export const STRONG_BODY_ATR_THRESHOLDS = [0.1, 0.2, 0.3] as const;

export const DEMAND_PROXIMITY_ATR = [0.25, 0.5, 1.0] as const;

/** Align with S/D causal minimum — no ATR / MSL features before this bar. */
export const RECLAIM_MIN_G_INDEX = 48;

export type ReclaimVariantId = "WICK_RECLAIM" | "CLOSE_RECLAIM" | "STRONG_CLOSE_BODY";

export type ReversalQuality =
  | "STRONG_REVERSAL"
  | "VALID_REVERSAL"
  | "WEAK_REVERSAL"
  | "FAILED_REVERSAL";

export interface ReclaimCandleMetrics {
  bodyATR: number;
  rangeATR: number;
  bodyRatio: number;
  closeLocation: number;
}

export interface DipContextResearch {
  declineLookbackBars: number | null;
  declineATR: number | null;
  dipModelA: Record<string, boolean>;
  distanceToMslSwingLowATR: number | null;
  mslSwingLowPrice: number | null;
  withinMslLow1Atr: boolean;
  demandInside: boolean;
  demandNearestDistanceATR: number | null;
  demandZoneId: string | null;
  demandProximity: Record<string, boolean>;
  distanceToStructuralLowATR: number | null;
  structuralLowPrice: number | null;
  withinStructuralLow1Atr: boolean;
}

export interface ForwardHorizonOutcome {
  horizon: ReclaimForwardHorizon;
  mfe: number;
  mfeATR: number | null;
  mae: number;
  maeATR: number | null;
  closeHigher: boolean;
  successByAtr: Record<string, boolean>;
  adverseFirstByAtr: Record<string, boolean>;
}

export interface BullishReclaimCandidate {
  candidateId: string;
  symbol: OpportunityRadarSymbol;
  timeframe: "4H";
  rIndex: number;
  gIndex: number;
  variant: ReclaimVariantId;
  strongBodyMinAtr: number | null;
  rOpen: number;
  rHigh: number;
  rLow: number;
  rClose: number;
  gOpen: number;
  gHigh: number;
  gLow: number;
  gClose: number;
  atrAtG: number;
  candleMetrics: ReclaimCandleMetrics;
  rangePositionInWindow: number | null;
  dip: DipContextResearch;
  forward: ForwardHorizonOutcome[];
  reversalQualityT12: ReversalQuality;
}

export interface AggregateRow {
  label: string;
  candidates: number;
  insufficientSample: boolean;
  successRate: Record<string, number | null>;
  failureRate: Record<string, number | null>;
  medianMfeAtrT12: number | null;
  medianMaeAtrT12: number | null;
  meanMfeAtrT12: number | null;
  qualityMix: Record<ReversalQuality, number>;
}

export interface ResearchQuestionAnswer {
  id: string;
  question: string;
  answer: string;
}

export interface BullishReclaimResearchReport {
  researchVersion: typeof OR_BULLISH_RECLAIM_RESEARCH_SCHEMA;
  productionImplementationAllowed: false;
  generatedAtUtc: string;
  dataset: {
    symbols: OpportunityRadarSymbol[];
    timeframe: "4H";
    closedBarsOnly: true;
    barsPerSymbol: Record<string, number>;
  };
  definitions: {
    wickReclaim: string;
    closeReclaim: string;
    strongCloseReclaim: string;
    dipModelA: string;
    dipModelB: string;
    dipModelC: string;
    dipModelD: string;
  };
  candidates: BullishReclaimCandidate[];
  aggregateResults: {
    byVariant: AggregateRow[];
    byContext: AggregateRow[];
    byCandleStrength: AggregateRow[];
    byLocation: AggregateRow[];
  };
  forwardValidation: Record<
    `T${number}`,
    {
      closeReclaimCount: number;
      medianMfeAtr: number | null;
      pctHigherClose: number | null;
    }
  >;
  noLookahead: {
    passed: boolean;
    checksRun: number;
    failures: number;
    note: string;
  };
  researchQuestions: ResearchQuestionAnswer[];
  conclusion: {
    bestDefinition: string | null;
    bestContext: string | null;
    sampleSizeCloseReclaim: number;
    crossCoinStable: boolean;
    confidence: "LOW" | "MEDIUM" | "HIGH";
    recommendation:
      | "NOT_SUPPORTED"
      | "PROMISING_RESEARCH_ONLY"
      | "PARTIALLY_SUPPORTED"
      | "READY_FOR_DESCRIPTIVE_ALARM_RESEARCH"
      | "READY_FOR_ISOLATED_DESCRIPTIVE_IMPLEMENTATION";
    descriptiveAlarmWorthy: boolean;
    nextStep: string | null;
  };
  productionSafety: Record<string, string>;
}

export function reclaimCandidateId(
  symbol: OpportunityRadarSymbol,
  gIndex: number
): string {
  return `OR_RECLAIM_${symbol}_4H_origin_${gIndex}`;
}

/** Precomputed full-series ATR for one detect pass (same values as repeated `atrAt` on full `candles`). */
export type ReclaimAtrSeriesContext = {
  readonly series: readonly number[];
  readonly candleCount: number;
};

function atrValueFromSeries(series: readonly number[], idx: number): number | null {
  const v = series[idx];
  return v != null && isFinite(v) && v > 0 ? v : null;
}

function atrAt(candles: readonly Candle[], idx: number): number | null {
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  return atrValueFromSeries(atr, idx);
}

function lookupAtr(
  ctx: ReclaimAtrSeriesContext | undefined,
  candles: readonly Candle[],
  idx: number
): number | null {
  if (ctx && candles.length === ctx.candleCount && idx < ctx.series.length) {
    return atrValueFromSeries(ctx.series, idx);
  }
  return atrAt(candles, idx);
}

export function isBearishCandle(c: Candle): boolean {
  return c.close < c.open;
}

export function isBullishCandle(c: Candle): boolean {
  return c.close > c.open;
}

export function wickReclaim(r: Candle, g: Candle): boolean {
  return g.high > r.high;
}

export function closeReclaim(r: Candle, g: Candle): boolean {
  return g.close > r.high;
}

export function candleMetrics(g: Candle, atr: number): ReclaimCandleMetrics {
  const body = Math.abs(g.close - g.open);
  const range = g.high - g.low;
  const bodyRatio = range > 0 ? body / range : 0;
  const closeLocation = range > 0 ? (g.close - g.low) / range : 0.5;
  return {
    bodyATR: atr > 0 ? body / atr : 0,
    rangeATR: atr > 0 ? range / atr : 0,
    bodyRatio,
    closeLocation,
  };
}

export function computeDeclineBeforeR(
  candles: readonly Candle[],
  rIndex: number,
  lookback: number,
  atr: number
): number | null {
  if (rIndex < 1 || atr <= 0) {
    return null;
  }
  const start = Math.max(0, rIndex - lookback);
  let hi = -Infinity;
  for (let i = start; i <= rIndex; i++) {
    hi = Math.max(hi, candles[i]!.high);
  }
  return (hi - candles[rIndex]!.close) / atr;
}

function demandContextAtBar(
  symbol: OpportunityRadarSymbol,
  candles: readonly Candle[],
  gIndex: number,
  price: number,
  atr: number
): Pick<
  DipContextResearch,
  "demandInside" | "demandNearestDistanceATR" | "demandZoneId" | "demandProximity"
> {
  const slice = candles.slice(0, gIndex + 1);
  const zones = detectSupplyDemandCandidates(symbol, "4H", slice).filter(
    (z) => z.type === "DEMAND" && z.lifecycleState !== "BROKEN" && z.lifecycleState !== "EXPIRED"
  );
  let nearest: SupplyDemandCandidate | null = null;
  let nearestDist = Infinity;
  for (const z of zones) {
    const inside = price >= z.zoneLower && price <= z.zoneUpper;
    const dist = inside
      ? 0
      : Math.min(Math.abs(price - z.zoneLower), Math.abs(price - z.zoneUpper));
    if (dist < nearestDist) {
      nearestDist = dist;
      nearest = z;
    }
  }
  const distAtr = atr > 0 ? nearestDist / atr : null;
  const proximity: Record<string, boolean> = {};
  for (const t of DEMAND_PROXIMITY_ATR) {
    proximity[String(t)] = distAtr != null && distAtr <= t;
  }
  return {
    demandInside: nearestDist === 0,
    demandNearestDistanceATR: distAtr,
    demandZoneId: nearest?.candidateId ?? null,
    demandProximity: proximity,
  };
}

function mslAndStructuralLowAtBar(
  candles: readonly Candle[],
  gIndex: number,
  atrContext?: ReclaimAtrSeriesContext
): {
  mslLowPrice: number | null;
  mslDistanceAtr: number | null;
  structuralLowPrice: number | null;
  structuralDistanceAtr: number | null;
} {
  const slice = candles.slice(0, gIndex + 1);
  const E = gIndex;
  const snap = buildMarketStructureSnapshotAtBar({
    candles: [...slice],
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  const lows = snap.confirmedSwings.filter((s) => s.type === "LOW");
  const lastMslLow = lows.length ? lows[lows.length - 1]! : null;
  const atr = lookupAtr(atrContext, candles, E) ?? atrAt(slice, E) ?? 1;
  const price = slice[E]!.close;
  const mslDist =
    lastMslLow != null ? Math.abs(price - lastMslLow.price) / atr : null;

  const rows = buildMslBaselineRowsFromSnapshot(snap, slice);
  const structural = filterStructuralLayerRows(
    rows,
    STRUCTURAL_D1_0_12.minAtr,
    STRUCTURAL_D1_0_12.minBars
  );
  const structLows = structural.filter((r) => r.type === "LOW");
  const lastStruct = structLows.length ? structLows[structLows.length - 1]! : null;
  const structDist =
    lastStruct != null ? Math.abs(price - lastStruct.price) / atr : null;

  return {
    mslLowPrice: lastMslLow?.price ?? null,
    mslDistanceAtr: mslDist,
    structuralLowPrice: lastStruct?.price ?? null,
    structuralDistanceAtr: structDist,
  };
}

export function buildDipContext(
  symbol: OpportunityRadarSymbol,
  candles: readonly Candle[],
  rIndex: number,
  gIndex: number,
  options?: { includeDemand?: boolean; atrContext?: ReclaimAtrSeriesContext }
): DipContextResearch {
  const includeDemand = options?.includeDemand !== false;
  const atrContext = options?.atrContext;
  const atrR =
    lookupAtr(atrContext, candles, rIndex) ??
    lookupAtr(atrContext, candles, gIndex) ??
    1;
  const dipA: Record<string, boolean> = {};
  let bestDecline: number | null = null;
  let bestLb: number | null = null;
  for (const lb of DIP_LOOKBACK_BARS) {
    const d = computeDeclineBeforeR(candles, rIndex, lb, atrR);
    dipA[String(lb)] = d != null && d >= 0.35;
    if (d != null && (bestDecline == null || d > bestDecline)) {
      bestDecline = d;
      bestLb = lb;
    }
  }
  const lows = mslAndStructuralLowAtBar(candles, gIndex, atrContext);
  const demand = includeDemand
    ? demandContextAtBar(symbol, candles, gIndex, candles[gIndex]!.close, atrR)
    : {
        demandInside: false,
        demandNearestDistanceATR: null,
        demandZoneId: null,
        demandProximity: Object.fromEntries(DEMAND_PROXIMITY_ATR.map((t) => [String(t), false])),
      };
  return {
    declineLookbackBars: bestLb,
    declineATR: bestDecline,
    dipModelA: dipA,
    distanceToMslSwingLowATR: lows.mslDistanceAtr,
    mslSwingLowPrice: lows.mslLowPrice,
    withinMslLow1Atr: lows.mslDistanceAtr != null && lows.mslDistanceAtr <= 1,
    ...demand,
    distanceToStructuralLowATR: lows.structuralDistanceAtr,
    structuralLowPrice: lows.structuralLowPrice,
    withinStructuralLow1Atr:
      lows.structuralDistanceAtr != null && lows.structuralDistanceAtr <= 1,
  };
}

function rangePosition(candles: readonly Candle[], gIndex: number, window: number): number | null {
  const start = Math.max(0, gIndex - window + 1);
  let hi = -Infinity;
  let lo = Infinity;
  for (let i = start; i <= gIndex; i++) {
    hi = Math.max(hi, candles[i]!.high);
    lo = Math.min(lo, candles[i]!.low);
  }
  if (hi <= lo) {
    return null;
  }
  return (candles[gIndex]!.close - lo) / (hi - lo);
}

function walkForwardPath(
  candles: readonly Candle[],
  gIndex: number,
  origin: number,
  atr: number,
  horizon: number
): { mfe: number; mae: number; closeHigher: boolean } {
  let mfe = 0;
  let mae = 0;
  const end = Math.min(candles.length - 1, gIndex + horizon);
  for (let i = gIndex + 1; i <= end; i++) {
    mfe = Math.max(mfe, candles[i]!.high - origin);
    mae = Math.max(mae, origin - candles[i]!.low);
  }
  const last = candles[end];
  return {
    mfe,
    mae,
    closeHigher: last != null && last.close > origin,
  };
}

function adverseBeforeTarget(
  candles: readonly Candle[],
  gIndex: number,
  origin: number,
  atr: number,
  horizon: number,
  targetAtr: number,
  adverseAtr: number
): boolean {
  const end = Math.min(candles.length - 1, gIndex + horizon);
  for (let i = gIndex + 1; i <= end; i++) {
    const lowAdverse = origin - candles[i]!.low >= adverseAtr * atr;
    const highFav = candles[i]!.high - origin >= targetAtr * atr;
    if (lowAdverse && !highFav) {
      return true;
    }
    if (highFav) {
      return false;
    }
    if (lowAdverse) {
      return true;
    }
  }
  return false;
}

export function classifyReversalQualityT12(
  forwardT12: ForwardHorizonOutcome | undefined
): ReversalQuality {
  if (!forwardT12 || forwardT12.mfeATR == null) {
    return "FAILED_REVERSAL";
  }
  const mfe = forwardT12.mfeATR;
  const mae = forwardT12.maeATR ?? 0;
  if (mfe >= 1.5 && mae < 1.0) {
    return "STRONG_REVERSAL";
  }
  if (mfe >= 1.0 && mae < 1.0) {
    return "VALID_REVERSAL";
  }
  if (mfe >= 0.5) {
    return "WEAK_REVERSAL";
  }
  return "FAILED_REVERSAL";
}

export function measureForwardOutcomes(
  candles: readonly Candle[],
  gIndex: number,
  origin: number,
  atr: number
): ForwardHorizonOutcome[] {
  return RECLAIM_FORWARD_HORIZONS.map((horizon) => {
    const { mfe, mae, closeHigher } = walkForwardPath(candles, gIndex, origin, atr, horizon);
    const successByAtr: Record<string, boolean> = {};
    const adverseFirstByAtr: Record<string, boolean> = {};
    for (const t of RECLAIM_SUCCESS_ATR) {
      successByAtr[String(t)] = atr > 0 && mfe / atr >= t;
    }
    for (const t of RECLAIM_SUCCESS_ATR) {
      adverseFirstByAtr[String(t)] = adverseBeforeTarget(
        candles,
        gIndex,
        origin,
        atr,
        horizon,
        t,
        1.0
      );
    }
    return {
      horizon,
      mfe,
      mfeATR: atr > 0 ? mfe / atr : null,
      mae,
      maeATR: atr > 0 ? mae / atr : null,
      closeHigher,
      successByAtr,
      adverseFirstByAtr,
    };
  });
}

export interface DetectReclaimOptions {
  symbol: OpportunityRadarSymbol;
  candles: readonly Candle[];
  /** Last index allowed for G (needs forward bars after). */
  maxGIndex?: number;
  /** Skip O(n²) S/D reads when only MSL/structural filters are needed (Phase 12). */
  includeDemandContext?: boolean;
}

export function detectBullishReclaimCandidates(
  options: DetectReclaimOptions
): BullishReclaimCandidate[] {
  const { symbol, candles } = options;
  const maxG =
    options.maxGIndex ?? candles.length - 1 - Math.max(...RECLAIM_FORWARD_HORIZONS);
  const out: BullishReclaimCandidate[] = [];
  const atrContext: ReclaimAtrSeriesContext = {
    series: computeAtrSeries(
      [...candles],
      OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod
    ),
    candleCount: candles.length,
  };

  for (let r = RECLAIM_MIN_G_INDEX - 1; r < maxG; r++) {
    const R = candles[r]!;
    const G = candles[r + 1]!;
    if (!isBearishCandle(R) || !isBullishCandle(G)) {
      continue;
    }
    const gIndex = r + 1;
    const atr = lookupAtr(atrContext, candles, gIndex);
    if (atr == null) {
      continue;
    }
    const metrics = candleMetrics(G, atr);
    const dip = buildDipContext(symbol, candles, r, gIndex, {
      includeDemand: options.includeDemandContext !== false,
      atrContext,
    });
    const origin = G.close;
    const forward = measureForwardOutcomes(candles, gIndex, origin, atr);
    const t12 = forward.find((f) => f.horizon === 12);
    const quality = classifyReversalQualityT12(t12);
    const rangePos = rangePosition(candles, gIndex, 80);

    const variants: { variant: ReclaimVariantId; bodyMin: number | null }[] = [];
    if (wickReclaim(R, G)) {
      variants.push({ variant: "WICK_RECLAIM", bodyMin: null });
    }
    if (closeReclaim(R, G)) {
      variants.push({ variant: "CLOSE_RECLAIM", bodyMin: null });
      for (const thr of STRONG_BODY_ATR_THRESHOLDS) {
        if (metrics.bodyATR >= thr) {
          variants.push({ variant: "STRONG_CLOSE_BODY", bodyMin: thr });
        }
      }
    }

    for (const v of variants) {
      out.push({
        candidateId: reclaimCandidateId(symbol, gIndex) + (v.bodyMin != null ? `_b${v.bodyMin}` : `_${v.variant}`),
        symbol,
        timeframe: "4H",
        rIndex: r,
        gIndex,
        variant: v.variant,
        strongBodyMinAtr: v.bodyMin,
        rOpen: R.open,
        rHigh: R.high,
        rLow: R.low,
        rClose: R.close,
        gOpen: G.open,
        gHigh: G.high,
        gLow: G.low,
        gClose: G.close,
        atrAtG: atr,
        candleMetrics: metrics,
        rangePositionInWindow: rangePos,
        dip,
        forward,
        reversalQualityT12: quality,
      });
    }
  }
  return out;
}

/** Phase 11/12 shared: 8 or 12 bar decline model A pass. */
export function reclaimHasDipContext(c: BullishReclaimCandidate): boolean {
  return c.dip.dipModelA["8"] === true || c.dip.dipModelA["12"] === true;
}

/** MSL or D1.0_12 structural low within 1 ATR (Phase 12 positive proximity filter). */
export function reclaimNearMeaningfulLow(c: BullishReclaimCandidate): boolean {
  return c.dip.withinMslLow1Atr || c.dip.withinStructuralLow1Atr;
}

export function reclaimNearRangeLow(c: BullishReclaimCandidate): boolean {
  return c.rangePositionInWindow != null && c.rangePositionInWindow <= 0.35;
}

export function filterCloseReclaimOnly(rows: BullishReclaimCandidate[]): BullishReclaimCandidate[] {
  return rows.filter((c) => c.variant === "CLOSE_RECLAIM");
}

/**
 * Bearish R total range (high − low) normalized by ATR at the R bar index.
 * Uses the same `atrAt` / swing-config ATR series as reclaim candidate detection.
 */
export function reclaimRedCandleRangeAtr(
  c: BullishReclaimCandidate,
  candles: readonly Candle[]
): number | null {
  const atr = atrAt(candles, c.rIndex);
  if (atr == null) {
    return null;
  }
  const range = c.rHigh - c.rLow;
  if (!Number.isFinite(range) || range < 0) {
    return null;
  }
  return range / atr;
}

export function reclaimRedRangeAtLeastAtr(
  c: BullishReclaimCandidate,
  candles: readonly Candle[],
  minAtr: number
): boolean {
  const ratio = reclaimRedCandleRangeAtr(c, candles);
  return ratio != null && ratio >= minAtr;
}

function median(nums: number[]): number | null {
  if (!nums.length) {
    return null;
  }
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

function mean(nums: number[]): number | null {
  if (!nums.length) {
    return null;
  }
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

export function aggregateReclaimCohort(
  label: string,
  rows: BullishReclaimCandidate[],
  variantFilter?: (c: BullishReclaimCandidate) => boolean
): AggregateRow {
  let list = rows;
  if (variantFilter) {
    list = rows.filter(variantFilter);
  }
  const n = list.length;
  const insufficient = n < 20;
  const t12 = list
    .map((c) => c.forward.find((f) => f.horizon === 12))
    .filter(Boolean) as ForwardHorizonOutcome[];
  const successRate: Record<string, number | null> = {};
  const failureRate: Record<string, number | null> = {};
  for (const t of RECLAIM_SUCCESS_ATR) {
    const key = String(t);
    const hits = t12.filter((f) => f.successByAtr[key]).length;
    successRate[key] = t12.length ? hits / t12.length : null;
    const fails = t12.filter((f) => f.adverseFirstByAtr[key]).length;
    failureRate[key] = t12.length ? fails / t12.length : null;
  }
  const mfeAtr = t12.map((f) => f.mfeATR).filter((x): x is number => x != null);
  const maeAtr = t12.map((f) => f.maeATR).filter((x): x is number => x != null);
  const qualityMix: Record<ReversalQuality, number> = {
    STRONG_REVERSAL: 0,
    VALID_REVERSAL: 0,
    WEAK_REVERSAL: 0,
    FAILED_REVERSAL: 0,
  };
  for (const c of list) {
    qualityMix[c.reversalQualityT12]++;
  }
  return {
    label,
    candidates: n,
    insufficientSample: insufficient,
    successRate,
    failureRate,
    medianMfeAtrT12: median(mfeAtr),
    medianMaeAtrT12: median(maeAtr),
    meanMfeAtrT12: mean(mfeAtr),
    qualityMix,
  };
}

export function verifyReclaimNoLookahead(
  symbol: OpportunityRadarSymbol,
  candles: readonly Candle[],
  sampleG: number[]
): { passed: boolean; checksRun: number; failures: number } {
  let failures = 0;
  for (const g of sampleG) {
    const slice = candles.slice(0, g + 1);
    const full = detectBullishReclaimCandidates({
      symbol,
      candles,
      maxGIndex: g,
    }).filter((c) => c.gIndex === g && c.variant === "CLOSE_RECLAIM");
    const causal = detectBullishReclaimCandidates({
      symbol,
      candles: slice,
      maxGIndex: g,
    }).filter((c) => c.gIndex === g && c.variant === "CLOSE_RECLAIM");
    if (full.length !== causal.length) {
      failures++;
      continue;
    }
    if (full.length === 1 && causal.length === 1) {
      const a = JSON.stringify(full[0]!.dip);
      const b = JSON.stringify(causal[0]!.dip);
      if (a !== b) {
        failures++;
      }
    }
  }
  return { passed: failures === 0, checksRun: sampleG.length, failures };
}

export function buildBullishReclaimResearchReport(
  candlesBySymbol: Record<OpportunityRadarSymbol, readonly Candle[]>
): BullishReclaimResearchReport {
  const allCandidates: BullishReclaimCandidate[] = [];
  const barsPerSymbol: Record<string, number> = {};

  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const raw = candlesBySymbol[symbol] ?? [];
    const candles = symbol === "BTCUSDT" ? sliceBtcUsdt4hResearchWindow(raw) : raw.slice(-300);
    barsPerSymbol[symbol] = candles.length;
    allCandidates.push(...detectBullishReclaimCandidates({ symbol, candles }));
  }

  const closeOnly = allCandidates.filter(
    (c) => c.variant === "CLOSE_RECLAIM"
  );
  const byVariant: AggregateRow[] = [
    aggregateReclaimCohort("Wick reclaim", allCandidates, (c) => c.variant === "WICK_RECLAIM"),
    aggregateReclaimCohort("Close reclaim", allCandidates, (c) => c.variant === "CLOSE_RECLAIM"),
    aggregateReclaimCohort("Strong close body≥0.20", allCandidates, (c) =>
      c.variant === "STRONG_CLOSE_BODY" && c.strongBodyMinAtr === 0.2
    ),
    aggregateReclaimCohort("Strong close body≥0.30", allCandidates, (c) =>
      c.variant === "STRONG_CLOSE_BODY" && c.strongBodyMinAtr === 0.3
    ),
  ];

  const dipOk = reclaimHasDipContext;
  const byContext: AggregateRow[] = [
    aggregateReclaimCohort("Reclaim only (close)", closeOnly),
    aggregateReclaimCohort("+ Dip (8 or 12 bar decline)", closeOnly, (c) => dipOk(c)),
    aggregateReclaimCohort("+ MSL swing low ≤1 ATR", closeOnly, (c) => c.dip.withinMslLow1Atr),
    aggregateReclaimCohort("+ Demand ≤0.5 ATR", closeOnly, (c) => c.dip.demandProximity["0.5"] === true),
    aggregateReclaimCohort("+ Structural low ≤1 ATR", closeOnly, (c) => c.dip.withinStructuralLow1Atr),
    aggregateReclaimCohort("+ Dip + Demand", closeOnly, (c) => dipOk(c) && c.dip.demandProximity["0.5"] === true),
  ];

  const bodyAtrs = closeOnly.map((c) => c.candleMetrics.bodyATR).sort((a, b) => a - b);
  const q1 = bodyAtrs[Math.floor(bodyAtrs.length * 0.25)] ?? 0;
  const q2 = bodyAtrs[Math.floor(bodyAtrs.length * 0.5)] ?? 0;
  const q3 = bodyAtrs[Math.floor(bodyAtrs.length * 0.75)] ?? 0;
  const byCandleStrength: AggregateRow[] = [
    aggregateReclaimCohort("Body Q1 (weak)", closeOnly, (c) => c.candleMetrics.bodyATR <= q1),
    aggregateReclaimCohort("Body Q2", closeOnly, (c) => c.candleMetrics.bodyATR > q1 && c.candleMetrics.bodyATR <= q2),
    aggregateReclaimCohort("Body Q3", closeOnly, (c) => c.candleMetrics.bodyATR > q2 && c.candleMetrics.bodyATR <= q3),
    aggregateReclaimCohort("Body Q4 (strong)", closeOnly, (c) => c.candleMetrics.bodyATR > q3),
  ];

  const byLocation: AggregateRow[] = [
    aggregateReclaimCohort("Range pos ≤0.35 (low)", closeOnly, (c) =>
      c.rangePositionInWindow != null && c.rangePositionInWindow <= 0.35
    ),
    aggregateReclaimCohort("Range pos 0.35–0.65", closeOnly, (c) =>
      c.rangePositionInWindow != null &&
      c.rangePositionInWindow > 0.35 &&
      c.rangePositionInWindow <= 0.65
    ),
    aggregateReclaimCohort("Range pos >0.65", closeOnly, (c) =>
      c.rangePositionInWindow != null && c.rangePositionInWindow > 0.65
    ),
  ];

  const forwardValidation = {} as BullishReclaimResearchReport["forwardValidation"];
  for (const h of RECLAIM_FORWARD_HORIZONS) {
    const key = `T${h}` as `T${number}`;
    const rows = closeOnly
      .map((c) => c.forward.find((f) => f.horizon === h))
      .filter(Boolean) as ForwardHorizonOutcome[];
    const mfe = rows.map((r) => r.mfeATR).filter((x): x is number => x != null);
    const higher = rows.filter((r) => r.closeHigher).length;
    forwardValidation[key] = {
      closeReclaimCount: rows.length,
      medianMfeAtr: median(mfe),
      pctHigherClose: rows.length ? higher / rows.length : null,
    };
  }

  const sampleG = closeOnly.slice(0, 12).map((c) => c.gIndex);
  const btc = candlesBySymbol.BTCUSDT ?? [];
  const btcWindow = sliceBtcUsdt4hResearchWindow(btc);
  const lookahead =
    sampleG.length > 0
      ? verifyReclaimNoLookahead("BTCUSDT", btcWindow, sampleG)
      : { passed: true, checksRun: 0, failures: 0 };

  const wickRow = byVariant.find((r) => r.label.startsWith("Wick"))!;
  const closeRow = byVariant.find((r) => r.label.startsWith("Close"))!;
  const dipRow = byContext.find((r) => r.label.includes("Dip (8"))!;
  const demandRow = byContext.find((r) => r.label.includes("Demand"))!;

  const closeSuccess1 = closeRow.successRate["1"] ?? 0;
  const wickSuccess1 = wickRow.successRate["1"] ?? 0;
  const dipSuccess1 = dipRow.successRate["1"] ?? 0;
  const demandSuccess1 = demandRow.successRate["1"] ?? 0;

  const perCoinClose = OPPORTUNITY_RADAR_SYMBOLS.map((sym) => ({
    sym,
    n: closeOnly.filter((c) => c.symbol === sym).length,
    s1: (() => {
      const rows = closeOnly.filter((c) => c.symbol === sym);
      const t12 = rows.map((c) => c.forward.find((f) => f.horizon === 12)).filter(Boolean) as ForwardHorizonOutcome[];
      return t12.length ? t12.filter((f) => f.successByAtr["1"]).length / t12.length : null;
    })(),
  }));
  const rates = perCoinClose.map((p) => p.s1).filter((x): x is number => x != null);
  const crossSpread =
    rates.length >= 2 ? Math.max(...rates) - Math.min(...rates) : 0;
  const crossCoinStable = crossSpread <= 0.25 && closeOnly.length >= 100;

  let recommendation: BullishReclaimResearchReport["conclusion"]["recommendation"] =
    "NOT_SUPPORTED";
  let confidence: "LOW" | "MEDIUM" | "HIGH" = "LOW";
  let bestDefinition = "CLOSE_RECLAIM";
  let bestContext = "Reclaim only (close)";

  if (dipSuccess1 > closeSuccess1 + 0.08 && dipRow.candidates >= 20) {
    bestContext = "+ Dip (8 or 12 bar decline)";
  }
  if (demandSuccess1 > closeSuccess1 + 0.08 && demandRow.candidates >= 20) {
    bestContext = "+ Demand ≤0.5 ATR";
  }

  if (closeRow.candidates >= 50 && closeSuccess1 >= 0.45) {
    recommendation = "PARTIALLY_SUPPORTED";
    confidence = "MEDIUM";
  }
  if (closeRow.candidates >= 80 && closeSuccess1 >= 0.5 && crossCoinStable) {
    recommendation = "PROMISING_RESEARCH_ONLY";
    confidence = "MEDIUM";
  }
  if (
    closeSuccess1 >= 0.52 &&
    (dipSuccess1 >= closeSuccess1 + 0.05 || demandSuccess1 >= closeSuccess1 + 0.05) &&
    crossCoinStable
  ) {
    recommendation = "READY_FOR_DESCRIPTIVE_ALARM_RESEARCH";
    confidence = "HIGH";
  }
  if (closeSuccess1 < 0.38 && dipSuccess1 < 0.42) {
    recommendation = "NOT_SUPPORTED";
    confidence = "LOW";
  }

  if (wickSuccess1 > closeSuccess1 + 0.05) {
    bestDefinition = "WICK_RECLAIM";
  }
  const strongRow = byVariant.find((r) => r.label.includes("0.30"))!;
  if (
    (strongRow.successRate["1"] ?? 0) > (closeRow.successRate["1"] ?? 0) + 0.06 &&
    strongRow.candidates >= 20
  ) {
    bestDefinition = "STRONG_CLOSE body≥0.30";
  }

  const descriptiveAlarmWorthy =
    recommendation === "READY_FOR_DESCRIPTIVE_ALARM_RESEARCH" ||
    recommendation === "PROMISING_RESEARCH_ONLY" ||
    recommendation === "PARTIALLY_SUPPORTED";

  const researchQuestions: ResearchQuestionAnswer[] = [
    {
      id: "Q1",
      question: "Does close > prior bearish high identify meaningful reversals?",
      answer: `T+12 +1 ATR success ${((closeSuccess1 || 0) * 100).toFixed(1)}% (n=${closeRow.candidates}).`,
    },
    {
      id: "Q2",
      question: "Is wick reclaim too noisy?",
      answer: `Wick +1 ATR ${((wickSuccess1 || 0) * 100).toFixed(1)}% vs close ${((closeSuccess1 || 0) * 100).toFixed(1)}%.`,
    },
    {
      id: "Q3",
      question: "Does close reclaim improve vs wick?",
      answer:
        closeSuccess1 >= wickSuccess1
          ? `Yes, close is ${((closeSuccess1 - wickSuccess1) * 100).toFixed(1)} pp better at +1 ATR.`
          : `No material improvement (${((closeSuccess1 - wickSuccess1) * 100).toFixed(1)} pp).`,
    },
    {
      id: "Q4",
      question: "Better near Demand?",
      answer: `Demand≤0.5 ATR: +1 ATR ${((demandSuccess1 || 0) * 100).toFixed(1)}% (n=${demandRow.candidates}).`,
    },
    {
      id: "Q5",
      question: "MSL swing low proximity?",
      answer: `MSL≤1 ATR cohort +1 ATR ${(((byContext.find((r) => r.label.includes("MSL"))!.successRate["1"]) ?? 0) * 100).toFixed(1)}%.`,
    },
    {
      id: "Q6",
      question: "Structural D1.0_12 low proximity?",
      answer: `Structural≤1 ATR +1 ATR ${(((byContext.find((r) => r.label.includes("Structural"))!.successRate["1"]) ?? 0) * 100).toFixed(1)}%.`,
    },
    {
      id: "Q7",
      question: "Stronger bullish body helps?",
      answer: `Q4 vs Q1 +1 ATR: ${(((byCandleStrength[3]?.successRate["1"]) ?? 0) * 100).toFixed(1)}% vs ${(((byCandleStrength[0]?.successRate["1"]) ?? 0) * 100).toFixed(1)}%.`,
    },
    {
      id: "Q8",
      question: "Best research definition?",
      answer: bestDefinition,
    },
    {
      id: "Q9",
      question: "Cross-coin stability?",
      answer: crossCoinStable
        ? `Spread of +1 ATR rates ≤25pp across ${rates.length} coins.`
        : `Unstable or thin (spread ${(crossSpread * 100).toFixed(0)}pp, n=${closeOnly.length}).`,
    },
    {
      id: "Q10",
      question: "Descriptive LONG-review alarm?",
      answer: descriptiveAlarmWorthy
        ? "Worthy of further descriptive-only research (no trade signal)."
        : "Not yet — pattern or context too weak or inconsistent.",
    },
  ];

  const nextStep = descriptiveAlarmWorthy
    ? "Phase 12: validate filtered cohort (close + dip + MSL/structural low; NO demand) and separate UI design."
    : "Stop or soften definition; avoid UI until context filter validated on fresh windows.";

  return {
    researchVersion: OR_BULLISH_RECLAIM_RESEARCH_SCHEMA,
    productionImplementationAllowed: false,
    generatedAtUtc: new Date().toISOString(),
    dataset: {
      symbols: [...OPPORTUNITY_RADAR_SYMBOLS],
      timeframe: "4H",
      closedBarsOnly: true,
      barsPerSymbol,
    },
    definitions: {
      wickReclaim: "G.high > R.high after bearish R and bullish G= R+1",
      closeReclaim: "G.close > R.high (primary)",
      strongCloseReclaim: "close reclaim + bodyATR >= researched thresholds",
      dipModelA: "decline from lookback high to R.close, thresholds 0.35 ATR @ 5/8/12/20 bars",
      dipModelB: "distance to last MSL confirmed swing low at G",
      dipModelC: "DEMAND zone inside or within 0.25/0.5/1.0 ATR (S/D read-only at G)",
      dipModelD: "distance to D1.0_12 structural low at G",
    },
    candidates: allCandidates,
    aggregateResults: {
      byVariant,
      byContext,
      byCandleStrength,
      byLocation,
    },
    forwardValidation,
    noLookahead: {
      passed: lookahead.passed,
      checksRun: lookahead.checksRun,
      failures: lookahead.failures,
      note: "Candidate + dip/MSL/S&D/structural features use candles[0..G] only; forward bars for outcomes only.",
    },
    researchQuestions,
    conclusion: {
      bestDefinition,
      bestContext,
      sampleSizeCloseReclaim: closeRow.candidates,
      crossCoinStable,
      confidence,
      recommendation,
      descriptiveAlarmWorthy,
      nextStep,
    },
    productionSafety: {
      productionCodeChanged: "NO",
      mslChanged: "NO",
      structuralLayerChanged: "NO",
      sdChanged: "NO",
      longContextChanged: "NO",
      longReviewChanged: "NO",
      chartChanged: "NO",
      alertsChanged: "NO",
      scannerChanged: "NO",
      indexedDbChanged: "NO",
      historicalEvaluatorChanged: "NO",
      waveEngineChanged: "NO",
      structuralLayerInProduction: "NO",
      commit: "NO",
      push: "NO",
    },
  };
}
