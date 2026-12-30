/**
 * READ-ONLY: Historical 1H MSL BULLISH replay for SETUP context research.
 */
import type { Candle } from "../wave/types";
import type { TrendDirection } from "../wave/types";
import type {
  OpportunityRadarSymbol,
  OpportunityStructureSignificanceBand,
} from "./opportunity-radar-types";
import {
  OPPORTUNITY_RADAR_SWING_CONFIG,
} from "./opportunity-radar-config";
import { buildTimeframeStructureSnapshot } from "./opportunity-radar-structure";
import {
  classifyStructureSignificanceBand,
} from "./opportunity-radar-structure-visual";
import { describeLocationForSnapshot } from "./opportunity-radar-location";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import {
  activeLegFromSwings,
  pairRowFromSnapshot,
} from "./opportunity-radar-structural-validation";
import { computeAtrSeries } from "../wave/swing-detector";

export const ONE_H_CONTEXT_WINDOWS = [150, 250, 299] as const;
export type OneHContextWindow = (typeof ONE_H_CONTEXT_WINDOWS)[number];

export const ONE_H_REFERENCE_WINDOW: OneHContextWindow = 299;

const MIN_WARMUP_1H = 35;

export type LatestBreakKind =
  | "BOS_UP"
  | "BOS_DOWN"
  | "CHoCH_UP"
  | "CHoCH_DOWN"
  | "NONE";

export type VisibleRangeRegion = "LOWER" | "MIDDLE" | "UPPER";

export interface OneHContextSnapshot {
  windowBars: number;
  effectiveBars: number;
  mslTrend: TrendDirection;
  highPairBand: OpportunityStructureSignificanceBand | null;
  lowPairBand: OpportunityStructureSignificanceBand | null;
  legBand: OpportunityStructureSignificanceBand | null;
  legDirection: "UP" | "DOWN" | null;
  locationClassification: string | null;
  visibleBearishStructure: boolean;
  evaluationClose: number;
}

export interface OneHBullishReplayCase {
  symbol: OpportunityRadarSymbol;
  evalBarIndex1h: number;
  evaluationTimestampUtc: string;
  previous1hTrend: TrendDirection | null;
  transition: "NEUTRAL_TO_BULLISH" | "BEARISH_TO_BULLISH" | "STAY_BULLISH" | "OTHER";
  referenceWindow: OneHContextWindow;
  context299: OneHContextSnapshot | null;
}

function visibleBearishOnSlice(
  candles: readonly Candle[],
  evalIndex: number
): boolean {
  const windowHigh = Math.max(...candles.map((c) => c.high));
  const windowLow = Math.min(...candles.map((c) => c.low));
  const close = candles[evalIndex]!.close;
  if (windowHigh <= windowLow) {
    return false;
  }
  const rangePos = (close - windowLow) / (windowHigh - windowLow);
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const atrAt = atr[evalIndex] ?? null;
  const dropAtr =
    atrAt != null && atrAt > 0 ? (windowHigh - close) / atrAt : null;
  const dropBand = classifyStructureSignificanceBand(dropAtr);
  return (
    rangePos < 0.35 &&
    (dropBand === "STRUCTURAL" || dropBand === "EXTENDED")
  );
}

export function build1hSnapshotAtWindow(
  symbol: OpportunityRadarSymbol,
  candlesFull: readonly Candle[],
  globalEvalIndex: number,
  windowSize: OneHContextWindow
): OneHContextSnapshot | null {
  if (!Array.isArray(candlesFull)) {
    return null;
  }
  if (globalEvalIndex < 0 || globalEvalIndex >= candlesFull.length) {
    return null;
  }
  const start = Math.max(0, globalEvalIndex + 1 - windowSize);
  const slice = [...candlesFull].slice(start, globalEvalIndex + 1);
  const E = slice.length - 1;
  if (E < MIN_WARMUP_1H - 1) {
    return null;
  }
  const snap = buildTimeframeStructureSnapshot("1H", slice);
  const msl = buildMarketStructureSnapshotAtBar({
    candles: [...slice],
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  const location = describeLocationForSnapshot(msl, E, slice[E]!.close, "1H");
  const leg = activeLegFromSwings(symbol, "1H", msl.confirmedSwings, slice);
  const hi = pairRowFromSnapshot(symbol, snap, "HIGH");
  const lo = pairRowFromSnapshot(symbol, snap, "LOW");
  return {
    windowBars: windowSize,
    effectiveBars: slice.length,
    mslTrend: snap.trendContext,
    highPairBand: hi?.band ?? snap.latestHighPairMetrics?.significanceBand ?? null,
    lowPairBand: lo?.band ?? snap.latestLowPairMetrics?.significanceBand ?? null,
    legBand: leg?.band ?? snap.activeLegMetrics?.significanceBand ?? null,
    legDirection: leg?.direction ?? null,
    locationClassification: location?.classification ?? null,
    visibleBearishStructure: visibleBearishOnSlice(slice, E),
    evaluationClose: slice[E]!.close,
  };
}

function transitionKind(
  prev: TrendDirection | null,
  cur: TrendDirection
): OneHBullishReplayCase["transition"] {
  if (cur !== "BULLISH") {
    return "OTHER";
  }
  if (prev === "NEUTRAL") {
    return "NEUTRAL_TO_BULLISH";
  }
  if (prev === "BEARISH") {
    return "BEARISH_TO_BULLISH";
  }
  if (prev === "BULLISH") {
    return "STAY_BULLISH";
  }
  return "OTHER";
}

export function resolveLatestBreakKind(
  snap: ReturnType<typeof buildTimeframeStructureSnapshot>
): LatestBreakKind {
  const bosBar = snap.latestBosBarIndex;
  const chochBar = snap.latestChochBarIndex;
  if (bosBar == null && chochBar == null) {
    return "NONE";
  }
  if (bosBar != null && (chochBar == null || bosBar >= chochBar)) {
    return snap.latestBosDirection === "DOWN" ? "BOS_DOWN" : "BOS_UP";
  }
  return snap.latestChochDirection === "DOWN" ? "CHoCH_DOWN" : "CHoCH_UP";
}

export function visibleRangeRegion(rangePositionPct: number | null): VisibleRangeRegion | null {
  if (rangePositionPct == null) {
    return null;
  }
  if (rangePositionPct < 33.33) {
    return "LOWER";
  }
  if (rangePositionPct <= 66.67) {
    return "MIDDLE";
  }
  return "UPPER";
}

export function scanHistorical1hBullishCases(
  symbol: OpportunityRadarSymbol,
  candles1h: readonly Candle[],
  options?: { maxCases?: number; maxEvalIndex?: number }
): OneHBullishReplayCase[] {
  if (!Array.isArray(candles1h) || candles1h.length === 0) {
    return [];
  }
  const max = options?.maxCases ?? 10_000;
  const lastE =
    options?.maxEvalIndex != null
      ? Math.min(options.maxEvalIndex, candles1h.length - 1)
      : candles1h.length - 1;
  const out: OneHBullishReplayCase[] = [];
  let prev: TrendDirection | null = null;
  for (let E = MIN_WARMUP_1H; E <= lastE; E++) {
    const ref = build1hSnapshotAtWindow(symbol, candles1h, E, ONE_H_REFERENCE_WINDOW);
    const trend = ref?.mslTrend ?? null;
    if (trend !== "BULLISH") {
      prev = trend;
      continue;
    }
    out.push({
      symbol,
      evalBarIndex1h: E,
      evaluationTimestampUtc: new Date(candles1h[E]!.time).toISOString(),
      previous1hTrend: prev,
      transition: transitionKind(prev, "BULLISH"),
      referenceWindow: ONE_H_REFERENCE_WINDOW,
      context299: ref,
    });
    prev = trend;
    if (out.length >= max) {
      break;
    }
  }
  return out;
}
