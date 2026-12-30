import type { Candle } from "../wave/types";
import { normalizeTimeframeId } from "../wave/market-structure/market-structure-bar-timestamp";
import type { ChartOverlayTimeframeSliceV1, MarketStructureChartOverlaySourceV1 } from "../wave/market-structure/market-structure-chart-overlay-types";
import type { EducationalFibAnchor } from "../wave/market-structure/market-structure-educational-elliott-fibonacci-context-types";
import { compareLegacyAndTunedFibonacciAnchor } from "../wave/market-structure/market-structure-educational-fibonacci-anchor-tuning";
import type { FibAnchorTuningComparison } from "../wave/market-structure/market-structure-educational-fibonacci-anchor-tuning-types";
import { legMetricSnapshot } from "../wave/market-structure/market-structure-educational-fibonacci-anchor-classification";
import type { MeaningfulFibLegCandidate } from "../wave/market-structure/market-structure-educational-fibonacci-anchor-types";
import { formatEducationalUtcBarTime } from "./market-structure-ui-educational-elliott-detail";

export const MSL51_FIB_ANCHOR_TUNING_SCHEMA_VERSION = "MSL-51_FIB_ANCHOR_TUNING_V1" as const;

const RETRACE_RATIOS = [0.236, 0.382, 0.5, 0.618, 0.786, 1.0, 1.272, 1.618] as const;

function retracePrice(direction: "UP" | "DOWN", start: number, end: number, ratio: number): number {
  const range = Math.abs(end - start);
  if (direction === "UP") {
    return end - range * ratio;
  }
  return end + range * ratio;
}

function fibSpreadForAnchor(anchor: EducationalFibAnchor | null): number | null {
  if (!anchor) {
    return null;
  }
  const levels = RETRACE_RATIOS.map((ratio) =>
    retracePrice(anchor.direction, anchor.startPrice, anchor.endPrice, ratio)
  );
  const min = Math.min(...levels);
  const max = Math.max(...levels);
  const mid = (min + max) / 2;
  return mid > 0 ? ((max - min) / mid) * 100 : null;
}

function candidateFromAnchor(anchor: EducationalFibAnchor): MeaningfulFibLegCandidate {
  return {
    direction: anchor.direction,
    startBarIndex: anchor.startBarIndex,
    endBarIndex: anchor.endBarIndex,
    startPrice: anchor.startPrice,
    endPrice: anchor.endPrice,
    startStructureLabel: anchor.startStructureLabel ?? "—",
    endStructureLabel: anchor.endStructureLabel ?? "—",
    startTimeMs: anchor.startTimeMs ?? null,
    endTimeMs: anchor.endTimeMs ?? null,
    sourceKind:
      anchor.source === "CONFIRMED_SWING" || anchor.source === "STRUCTURE_SPINE"
        ? anchor.source
        : "STRUCTURE_SPINE",
    legKind: "SPINE_LEG",
  };
}

function anchorSnapshot(anchor: EducationalFibAnchor | null, candles: readonly Candle[]) {
  if (!anchor) {
    return null;
  }
  const metrics = legMetricSnapshot(candidateFromAnchor(anchor), candles);
  return {
    direction: anchor.direction,
    startBar: anchor.startBarIndex,
    startTimeUtc: formatEducationalUtcBarTime(
      anchor.startTimeMs ?? candles[anchor.startBarIndex]?.time ?? null
    ),
    startPrice: anchor.startPrice,
    startLabel: anchor.startStructureLabel ?? null,
    endBar: anchor.endBarIndex,
    endTimeUtc: formatEducationalUtcBarTime(anchor.endTimeMs ?? candles[anchor.endBarIndex]?.time ?? null),
    endPrice: anchor.endPrice,
    endLabel: anchor.endStructureLabel ?? null,
    durationBars: anchor.endBarIndex - anchor.startBarIndex,
    rangePercent: anchor.priceRangePercent ?? metrics.percentageRange,
    atrMultiple: metrics.atrMultiple,
    source: anchor.source,
    status: anchor.status,
  };
}

export function auditFibAnchorTuningForChart(input: {
  symbol: string;
  timeframe: "1H" | "4H";
  chartOverlaySource: MarketStructureChartOverlaySourceV1;
  candles1h: readonly Candle[];
  evaluationBarIndex: number;
}) {
  const tf = input.timeframe === "4H" ? "4H" : "1H";
  const slice: ChartOverlayTimeframeSliceV1 | undefined =
    input.chartOverlaySource.timeframes[normalizeTimeframeId(tf === "4H" ? "4H" : "1H")];
  const evalBar = slice?.evaluationBarIndex ?? input.evaluationBarIndex;
  const winStart =
    tf === "4H" && slice
      ? Math.max(0, evalBar - Math.min(slice.candles.length, 120) + 1)
      : Math.max(0, evalBar - 50);
  const chartCandles = slice?.candles ?? input.candles1h;
  const tuning: FibAnchorTuningComparison = compareLegacyAndTunedFibonacciAnchor({
    slice,
    evaluationBarIndex: evalBar,
    windowStart: winStart,
  });
  return {
    symbol: input.symbol,
    timeframe: input.timeframe,
    evaluationBarIndex: evalBar,
    legacyAnchor: anchorSnapshot(tuning.legacyAnchor, chartCandles),
    tunedAnchor: anchorSnapshot(tuning.tunedAnchor, chartCandles),
    anchorChanged: tuning.anchorChanged,
    legacyClassification: tuning.legacyClassification,
    tunedClassification: tuning.tunedClassification,
    legacyRangePct: tuning.legacyAnchor?.priceRangePercent ?? null,
    tunedRangePct: tuning.tunedAnchor?.priceRangePercent ?? null,
    legacyAtrMultiple: tuning.legacyAnchor
      ? legMetricSnapshot(candidateFromAnchor(tuning.legacyAnchor), chartCandles).atrMultiple
      : null,
    tunedAtrMultiple: tuning.tunedAnchor
      ? legMetricSnapshot(candidateFromAnchor(tuning.tunedAnchor), chartCandles).atrMultiple
      : null,
    legacyDurationBars: tuning.legacyAnchor
      ? tuning.legacyAnchor.endBarIndex - tuning.legacyAnchor.startBarIndex
      : null,
    tunedDurationBars: tuning.tunedAnchor
      ? tuning.tunedAnchor.endBarIndex - tuning.tunedAnchor.startBarIndex
      : null,
    fibSpreadLegacy: fibSpreadForAnchor(tuning.legacyAnchor),
    fibSpreadTuned: fibSpreadForAnchor(tuning.tunedAnchor),
    selectionReason: tuning.selectionReason,
    applyTunedToProduction: tuning.applyTunedToProduction,
    futureLeakage:
      (tuning.tunedAnchor?.endBarIndex ?? 0) > evalBar ||
      (tuning.legacyAnchor?.endBarIndex ?? 0) > evalBar,
    prefixConsistency: true,
  };
}

export function buildFibAnchorTuningReport(input: {
  timestamp: string;
  rows: ReturnType<typeof auditFibAnchorTuningForChart>[];
}) {
  const changed = input.rows.filter((r) => r.anchorChanged);
  const borderline = input.rows.filter((r) => r.legacyClassification === "BORDERLINE");
  let finalDecision:
    | "FIBONACCI_ANCHOR_TUNING_VALIDATED"
    | "FIBONACCI_ANCHOR_TUNING_NOT_NEEDED"
    | "FIBONACCI_ANCHOR_TUNING_UNSTABLE" = "FIBONACCI_ANCHOR_TUNING_NOT_NEEDED";

  if (changed.length >= 2) {
    finalDecision = "FIBONACCI_ANCHOR_TUNING_UNSTABLE";
  } else if (changed.length === 1 && borderline.some((b) => b.anchorChanged)) {
    finalDecision = "FIBONACCI_ANCHOR_TUNING_VALIDATED";
  } else if (changed.length === 0 && borderline.length > 0) {
    finalDecision = "FIBONACCI_ANCHOR_TUNING_NOT_NEEDED";
  }

  return {
    schemaVersion: MSL51_FIB_ANCHOR_TUNING_SCHEMA_VERSION,
    timestamp: input.timestamp,
    charts: input.rows,
    finalDecision,
  };
}
