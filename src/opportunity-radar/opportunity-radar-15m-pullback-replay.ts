/**
 * READ-ONLY: 15M evaluation replay for pullback research.
 */
import type { Candle } from "../wave/types";
import type { TrendDirection } from "../wave/types";
import type {
  OpportunityRadarSymbol,
  OpportunityRadarTimeframeId,
} from "./opportunity-radar-types";
import { OPPORTUNITY_RADAR_SWING_CONFIG } from "./opportunity-radar-config";
import { buildTimeframeStructureSnapshot } from "./opportunity-radar-structure";
import { classifyStructureSignificanceBand } from "./opportunity-radar-structure-visual";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import { computeAtrSeries } from "../wave/swing-detector";

export const FIFTEEN_M_CONTEXT_WINDOW = 299 as const;
const MIN_WARMUP_15M = 35;

export type LatestBreakKind =
  | "BOS_UP"
  | "BOS_DOWN"
  | "CHoCH_UP"
  | "CHoCH_DOWN"
  | "NONE";

export type VisibleRangeRegion = "LOWER" | "MIDDLE" | "UPPER";

export interface FifteenMReplayIndex {
  symbol: OpportunityRadarSymbol;
  evalBarIndex15m: number;
  evaluationTimestampUtc: string;
  refTimeMs: number;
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

export function computeVisibleRangeMetrics(
  candles: readonly Candle[],
  globalE: number,
  window: number
): {
  rangeHigh: number;
  rangeLow: number;
  rangePositionPct: number | null;
  distanceFromHighPct: number | null;
  distanceFromLowPct: number | null;
  dropFromHighAtr: number | null;
} | null {
  if (!Array.isArray(candles) || globalE < 0 || globalE >= candles.length) {
    return null;
  }
  const start = Math.max(0, globalE + 1 - window);
  const slice = candles.slice(start, globalE + 1);
  if (!slice.length) {
    return null;
  }
  const rangeHigh = Math.max(...slice.map((x) => x.high));
  const rangeLow = Math.min(...slice.map((x) => x.low));
  const close = slice[slice.length - 1]!.close;
  const span = rangeHigh - rangeLow;
  const rangePositionPct = span > 0 ? ((close - rangeLow) / span) * 100 : null;
  const distanceFromHighPct =
    rangeHigh > 0 ? ((rangeHigh - close) / rangeHigh) * 100 : null;
  const distanceFromLowPct =
    rangeLow > 0 ? ((close - rangeLow) / rangeLow) * 100 : null;
  const atr = computeAtrSeries([...slice], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const atrAt = atr[slice.length - 1] ?? null;
  const dropFromHighAtr =
    atrAt != null && atrAt > 0 ? (rangeHigh - close) / atrAt : null;
  return {
    rangeHigh,
    rangeLow,
    rangePositionPct,
    distanceFromHighPct,
    distanceFromLowPct,
    dropFromHighAtr,
  };
}

export function scan15mEvaluationIndices(
  symbol: OpportunityRadarSymbol,
  candles15m: readonly Candle[],
  options?: { maxEvalIndex?: number; step?: number }
): FifteenMReplayIndex[] {
  if (!Array.isArray(candles15m) || candles15m.length === 0) {
    return [];
  }
  const step = options?.step ?? 1;
  const lastE =
    options?.maxEvalIndex != null
      ? Math.min(options.maxEvalIndex, candles15m.length - 1)
      : candles15m.length - 1;
  const out: FifteenMReplayIndex[] = [];
  for (let E = MIN_WARMUP_15M; E <= lastE; E += step) {
    out.push({
      symbol,
      evalBarIndex15m: E,
      evaluationTimestampUtc: new Date(candles15m[E]!.time).toISOString(),
      refTimeMs: candles15m[E]!.time,
    });
  }
  return out;
}

export function slice15mEvaluationWindow(
  candles15m: readonly Candle[],
  globalE: number
): readonly Candle[] {
  const start = Math.max(0, globalE + 1 - FIFTEEN_M_CONTEXT_WINDOW);
  return candles15m.slice(start, globalE + 1);
}

export function build15mSnapshotAtEval(
  symbol: OpportunityRadarSymbol,
  candles15m: readonly Candle[],
  globalE: number
): ReturnType<typeof buildTimeframeStructureSnapshot> | null {
  const slice = slice15mEvaluationWindow(candles15m, globalE);
  if (slice.length < MIN_WARMUP_15M) {
    return null;
  }
  return buildTimeframeStructureSnapshot("15M", slice);
}
