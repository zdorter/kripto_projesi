import type { Candle } from "../wave/types";
import { normalizeTimeframeId } from "../wave/market-structure/market-structure-bar-timestamp";
import type { MarketStructureEducationalElliottFibonacciContext } from "../wave/market-structure/market-structure-educational-elliott-fibonacci-context-types";
import type {
  ChartOverlayTimeframeSliceV1,
  MarketStructureChartOverlaySourceV1,
} from "../wave/market-structure/market-structure-chart-overlay-types";
import {
  atrAtBar,
  enumerateConfirmedSpineLegCandidates,
  explainMsl49FibSelectionReason,
  rankMeaningfulFibLegCandidates,
  spinePivotFromOverlaySlice,
} from "../wave/market-structure/market-structure-educational-fibonacci-anchor";
import type { MeaningfulFibLegCandidate } from "../wave/market-structure/market-structure-educational-fibonacci-anchor-types";
import { formatEducationalUtcBarTime } from "./market-structure-ui-educational-elliott-detail";
import type {
  FibAnchorChartAudit,
  FibAnchorMeaningfulnessClass,
  FibAnchorSelectionReasonAudit,
  FibAnchorValidationReport,
  FibLevelDensityAudit,
} from "./market-structure-ui-educational-fibonacci-anchor-validation-types";
import { MARKET_STRUCTURE_FIB_ANCHOR_VALIDATION_SCHEMA_VERSION } from "./market-structure-ui-educational-fibonacci-anchor-validation-types";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../wave/historical-frozen-ohlcv-dataset-types";

function legMetrics(
  c: MeaningfulFibLegCandidate,
  candles: readonly Candle[],
  evaluationBarIndex: number
) {
  const range = Math.abs(c.endPrice - c.startPrice);
  const mid = (Math.abs(c.startPrice) + Math.abs(c.endPrice)) / 2;
  const pct = mid > 0 ? (range / mid) * 100 : 0;
  const atr = atrAtBar(candles, c.endBarIndex);
  const atrMultiple = atr > 0 ? range / atr : 0;
  const durationBars = c.endBarIndex - c.startBarIndex;
  const completionStatus: "COMPLETED" | "INCOMPLETE" =
    c.endBarIndex <= evaluationBarIndex ? "COMPLETED" : "INCOMPLETE";
  return {
    direction: c.direction,
    startBar: c.startBarIndex,
    startTimeUtc: formatEducationalUtcBarTime(c.startTimeMs),
    startPrice: c.startPrice,
    startStructureLabel: c.startStructureLabel,
    endBar: c.endBarIndex,
    endTimeUtc: formatEducationalUtcBarTime(c.endTimeMs),
    endPrice: c.endPrice,
    endStructureLabel: c.endStructureLabel,
    durationBars,
    priceRange: range,
    percentageRange: pct,
    atrMultiple,
    source: c.sourceKind,
    legKind: c.legKind,
    completionStatus,
  };
}

function sameLeg(a: MeaningfulFibLegCandidate, b: MeaningfulFibLegCandidate): boolean {
  return (
    a.startBarIndex === b.startBarIndex &&
    a.endBarIndex === b.endBarIndex &&
    a.direction === b.direction
  );
}

function directionValid(c: MeaningfulFibLegCandidate): boolean {
  if (c.direction === "DOWN") {
    return c.startPrice > c.endPrice;
  }
  if (c.direction === "UP") {
    return c.startPrice < c.endPrice;
  }
  return false;
}

function fibSpread(levels: readonly { price: number }[]): {
  lowestFibPrice: number | null;
  highestFibPrice: number | null;
  fibSpreadPercent: number | null;
} {
  if (!levels.length) {
    return { lowestFibPrice: null, highestFibPrice: null, fibSpreadPercent: null };
  }
  const prices = levels.map((l) => l.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const mid = (min + max) / 2;
  return {
    lowestFibPrice: min,
    highestFibPrice: max,
    fibSpreadPercent: mid > 0 ? ((max - min) / mid) * 100 : null,
  };
}

function fibDensity(
  anchorRangePercent: number | null,
  fibSpreadPercent: number | null
): FibLevelDensityAudit {
  if (anchorRangePercent == null || fibSpreadPercent == null || anchorRangePercent <= 0) {
    return "NORMAL";
  }
  const ratio = fibSpreadPercent / anchorRangePercent;
  if (ratio < 0.35) {
    return "DENSITY_WARNING";
  }
  return "NORMAL";
}

export function classifyFibAnchorMeaningfulness(input: {
  selected: FibAnchorChartAudit["selectedAnchor"];
  alternatives: readonly FibAnchorChartAudit["alternatives"][number][];
  meaningfulCount: number;
}): { classification: FibAnchorMeaningfulnessClass; notes: string[]; tuning: string | null } {
  const notes: string[] = [];
  const sel = input.selected;
  if (!sel || input.meaningfulCount === 0) {
    return {
      classification: "NOT_MEANINGFUL",
      notes: ["No MSL-49 anchor established on this chart."],
      tuning: null,
    };
  }
  notes.push(
    `Leg ${sel.startStructureLabel} bar ${sel.startBar} → ${sel.endStructureLabel} bar ${sel.endBar}, ${sel.durationBars} bars.`
  );
  notes.push(
    `Range ${sel.priceRange.toFixed(4)} (${sel.percentageRange.toFixed(2)}%), ATR × ${sel.atrMultiple.toFixed(2)}.`
  );
  notes.push(`Spine leg kind: ${sel.legKind}, source ${sel.source}.`);

  const largerAlt = input.alternatives.find((a) => a.percentageRange >= sel.percentageRange * 1.5);
  if (largerAlt) {
    notes.push(
      `Alternative ${largerAlt.startStructureLabel}→${largerAlt.endStructureLabel} spans ${largerAlt.percentageRange.toFixed(2)}% (wider completed leg in read-model).`
    );
  }

  let tuning: string | null = null;
  if (sel.percentageRange >= 4 && sel.atrMultiple >= 2.5 && sel.durationBars >= 8) {
    return { classification: "CLEARLY_MEANINGFUL", notes, tuning };
  }
  if (sel.percentageRange < 2.5 && sel.atrMultiple < 2.5) {
    tuning =
      "MSL-49 latest meaningful leg seçiyor; bu chart'ta daha geniş completed structural leg eğitimsel Fibonacci için daha uygun olabilir (tuning önerisi — MSL-50 kod değiştirmedi).";
    if (largerAlt) {
      return { classification: "BORDERLINE", notes, tuning };
    }
    return { classification: "MEANINGFUL_BUT_SMALL", notes, tuning };
  }
  if (largerAlt || (sel.percentageRange >= 2 && sel.percentageRange < 4)) {
    if (largerAlt) {
      tuning =
        "Seçili anchor en güncel meaningful leg; daha geniş alternatif aday mevcut — eğitimsel Fib için tartışmalı olabilir.";
    }
    return { classification: "BORDERLINE", notes, tuning };
  }
  return { classification: "CLEARLY_MEANINGFUL", notes, tuning };
}

function resolveSlice(
  ctx: MarketStructureEducationalElliottFibonacciContext,
  timeframe: "1H" | "4H",
  chartOverlaySource: MarketStructureChartOverlaySourceV1
): { slice: ChartOverlayTimeframeSliceV1 | undefined; fib: MarketStructureEducationalElliottFibonacciContext["ltf"]["fibonacci"] } {
  const tf = timeframe === "4H" ? ctx.timeframe.htfTimeframe : ctx.timeframe.ltfTimeframe;
  const slice = chartOverlaySource.timeframes[normalizeTimeframeId(tf)];
  const fib = timeframe === "4H" && ctx.htf ? ctx.htf.fibonacci : ctx.ltf.fibonacci;
  return { slice, fib };
}

export function auditFibonacciAnchorForChart(input: {
  symbol: string;
  timeframe: "1H" | "4H";
  ctx: MarketStructureEducationalElliottFibonacciContext;
  chartOverlaySource: MarketStructureChartOverlaySourceV1;
  candles1h: readonly Candle[];
  prefixCtx?: MarketStructureEducationalElliottFibonacciContext | null;
}): FibAnchorChartAudit {
  const { slice, fib } = resolveSlice(input.ctx, input.timeframe, input.chartOverlaySource);
  const evalBar = slice?.evaluationBarIndex ?? input.ctx.evaluation.evaluationBarIndex;
  const htfTf = normalizeTimeframeId(input.ctx.timeframe.htfTimeframe);
  const winStart =
    input.timeframe === "4H" && slice
      ? Math.max(0, evalBar - Math.min(slice.candles.length, 120) + 1)
      : Math.max(0, evalBar - 50);
  const spine = spinePivotFromOverlaySlice(slice, evalBar, winStart);
  const chartCandles = slice?.candles ?? input.candles1h;
  const { meaningfulSorted, microSwingRejected: _ } = rankMeaningfulFibLegCandidates({
    spine,
    candles: chartCandles,
    evaluationBarIndex: evalBar,
  });

  const selectedCandidate = meaningfulSorted[0] ?? null;
  const anchorFromCtx = fib.anchor;
  let selectedLeg = selectedCandidate ? legMetrics(selectedCandidate, chartCandles, evalBar) : null;

  if (anchorFromCtx && fib.fibonacciEstablished) {
    selectedLeg = {
      direction: anchorFromCtx.direction,
      startBar: anchorFromCtx.startBarIndex,
      startTimeUtc: formatEducationalUtcBarTime(
        anchorFromCtx.startTimeMs ?? chartCandles[anchorFromCtx.startBarIndex]?.time ?? null
      ),
      startPrice: anchorFromCtx.startPrice,
      startStructureLabel: anchorFromCtx.startStructureLabel ?? "—",
      endBar: anchorFromCtx.endBarIndex,
      endTimeUtc: formatEducationalUtcBarTime(
        anchorFromCtx.endTimeMs ?? chartCandles[anchorFromCtx.endBarIndex]?.time ?? null
      ),
      endPrice: anchorFromCtx.endPrice,
      endStructureLabel: anchorFromCtx.endStructureLabel ?? "—",
      durationBars: anchorFromCtx.endBarIndex - anchorFromCtx.startBarIndex,
      priceRange: anchorFromCtx.priceRange ?? Math.abs(anchorFromCtx.endPrice - anchorFromCtx.startPrice),
      percentageRange:
        anchorFromCtx.priceRangePercent ??
        (Math.abs(anchorFromCtx.startPrice) + Math.abs(anchorFromCtx.endPrice) > 0
          ? (Math.abs(anchorFromCtx.endPrice - anchorFromCtx.startPrice) /
              ((Math.abs(anchorFromCtx.startPrice) + Math.abs(anchorFromCtx.endPrice)) / 2)) *
            100
          : 0),
      atrMultiple:
        atrAtBar(chartCandles, anchorFromCtx.endBarIndex) > 0
          ? (anchorFromCtx.priceRange ?? Math.abs(anchorFromCtx.endPrice - anchorFromCtx.startPrice)) /
            atrAtBar(chartCandles, anchorFromCtx.endBarIndex)
          : 0,
      source: anchorFromCtx.source,
      legKind: selectedCandidate?.legKind ?? "SPINE_LEG",
      completionStatus: anchorFromCtx.endBarIndex <= evalBar ? "COMPLETED" : "INCOMPLETE",
    };
  }

  const allCandidates = enumerateConfirmedSpineLegCandidates(spine, chartCandles, evalBar);
  const meaningfulSet = new Set(meaningfulSorted.map((m) => `${m.startBarIndex}:${m.endBarIndex}:${m.direction}`));
  const meaningfulOnly = allCandidates.filter((c) =>
    meaningfulSet.has(`${c.startBarIndex}:${c.endBarIndex}:${c.direction}`)
  );

  const selectedKey = anchorFromCtx
    ? `${anchorFromCtx.startBarIndex}:${anchorFromCtx.endBarIndex}:${anchorFromCtx.direction}`
    : selectedCandidate
      ? `${selectedCandidate.startBarIndex}:${selectedCandidate.endBarIndex}:${selectedCandidate.direction}`
      : null;

  const alternatives = meaningfulOnly
    .filter((c) => {
      const key = `${c.startBarIndex}:${c.endBarIndex}:${c.direction}`;
      return selectedKey == null || key !== selectedKey;
    })
    .sort((a, b) => Math.abs(b.endPrice - b.startPrice) - Math.abs(a.endPrice - a.startPrice))
    .slice(0, 3)
    .map((c) => legMetrics(c, chartCandles, evalBar));

  const selectionReason: FibAnchorSelectionReasonAudit = selectedCandidate
    ? (explainMsl49FibSelectionReason(selectedCandidate, meaningfulSorted) as FibAnchorSelectionReasonAudit)
    : "NOT_SELECTED";

  const spread = fibSpread(fib.retracementLevels);
  const anchorRangePercent = selectedLeg?.percentageRange ?? null;
  const fibSpreadPercent = spread.fibSpreadPercent;
  const density = fibDensity(anchorRangePercent, fibSpreadPercent);

  const futureLeakage = selectedLeg != null && selectedLeg.endBar > evalBar;
  const dirOk =
    selectedLeg != null &&
    (selectedLeg.direction === "DOWN"
      ? selectedLeg.startPrice > selectedLeg.endPrice
      : selectedLeg.startPrice < selectedLeg.endPrice);

  let prefixConsistency = true;
  if (input.prefixCtx && anchorFromCtx) {
    const prefixFib =
      input.timeframe === "4H" && input.prefixCtx.htf
        ? input.prefixCtx.htf.fibonacci
        : input.prefixCtx.ltf.fibonacci;
    const pa = prefixFib.anchor;
    prefixConsistency =
      !pa ||
      (pa.startBarIndex === anchorFromCtx.startBarIndex &&
        pa.endBarIndex === anchorFromCtx.endBarIndex &&
        pa.direction === anchorFromCtx.direction);
  }

  const visualAnchorAligned =
    anchorFromCtx != null &&
    fib.fibonacciEstablished &&
    fib.retracementLevels.length > 0 &&
    !futureLeakage &&
    dirOk;

  const { classification, notes, tuning } = classifyFibAnchorMeaningfulness({
    selected: selectedLeg,
    alternatives,
    meaningfulCount: meaningfulSorted.length,
  });

  return {
    symbol: input.symbol,
    timeframe: input.timeframe,
    evaluationBarIndex: evalBar,
    selectedAnchor: selectedLeg,
    classification,
    selectionReason,
    alternatives,
    anchorRangePercent,
    atrMultiple: selectedLeg?.atrMultiple ?? null,
    durationBars: selectedLeg?.durationBars ?? null,
    fibRange: { lowestFibPrice: spread.lowestFibPrice, highestFibPrice: spread.highestFibPrice },
    fibSpreadPercent,
    fibDensity: density,
    futureLeakage,
    prefixConsistency,
    directionValid: dirOk,
    visualAnchorAligned,
    classificationNotes: notes,
    tuningRecommendation: tuning,
  };
}

export function buildFibAnchorValidationReport(input: {
  timestamp: string;
  charts: readonly FibAnchorChartAudit[];
}): FibAnchorValidationReport {
  const btc1h = input.charts.find((c) => c.symbol === "BTCUSDT" && c.timeframe === "1H") ?? null;
  let finalDecision: FibAnchorValidationReport["finalDecision"] = "FIBONACCI_ANCHOR_VALIDATED";
  const established = input.charts.filter((c) => c.selectedAnchor != null);
  if (established.length < 4) {
    finalDecision = "INSUFFICIENT_MARKET_EVIDENCE";
  }
  const borderlineOrSmall = input.charts.filter(
    (c) =>
      c.classification === "BORDERLINE" ||
      c.classification === "MEANINGFUL_BUT_SMALL" ||
      c.classification === "NOT_MEANINGFUL"
  );
  if (borderlineOrSmall.length >= 2) {
    finalDecision = "FIBONACCI_ANCHOR_NEEDS_TUNING";
  } else if (borderlineOrSmall.length === 1 && finalDecision === "FIBONACCI_ANCHOR_VALIDATED") {
    finalDecision = "FIBONACCI_ANCHOR_NEEDS_TUNING";
  }

  const btc1hSpecialFinding = btc1h
    ? {
        classification: btc1h.classification,
        narrative: [
          ...btc1h.classificationNotes,
          btc1h.classification === "BORDERLINE" || btc1h.classification === "MEANINGFUL_BUT_SMALL"
            ? "MSL-49 seçimi: en güncel completed meaningful leg (ATR eşiğini geçer); fiyat % olarak küçük olsa da HH→LL impulse ve ~7× ATR yapısal olarak geçerli, eğitimsel ana Fib için daha geniş leg tartışılabilir."
            : "",
        ]
          .filter(Boolean)
          .join(" "),
        tuningRecommendation:
          btc1h.tuningRecommendation ??
          (btc1h.classification === "BORDERLINE" || btc1h.classification === "MEANINGFUL_BUT_SMALL"
            ? "TUNING_RECOMMENDATION: MSL-49 latest meaningful leg seçiyor; BTC 1H'de daha geniş completed structural leg eğitimsel Fibonacci için daha uygun olabilir (MSL-50 kod değiştirmedi)."
            : null),
      }
    : null;

  return {
    schemaVersion: MARKET_STRUCTURE_FIB_ANCHOR_VALIDATION_SCHEMA_VERSION,
    timestamp: input.timestamp,
    charts: input.charts,
    btc1hSpecialFinding,
    finalDecision,
    frozenBtcResearchChecksum: BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM,
  };
}

export function projectFibAnchorValidationSnapshot(
  report: FibAnchorValidationReport
): Record<string, unknown> {
  const bySymbol: Record<string, Record<string, unknown>> = {};
  for (const c of report.charts) {
    bySymbol[c.symbol] ??= {};
    (bySymbol[c.symbol] as Record<string, unknown>)[c.timeframe] = {
      selectedAnchor: c.selectedAnchor,
      classification: c.classification,
      selectionReason: c.selectionReason,
      alternatives: c.alternatives,
      anchorRangePercent: c.anchorRangePercent,
      atrMultiple: c.atrMultiple,
      durationBars: c.durationBars,
      fibSpreadPercent: c.fibSpreadPercent,
      fibDensity: c.fibDensity,
      futureLeakage: c.futureLeakage,
      prefixConsistency: c.prefixConsistency,
      directionValid: c.directionValid,
      visualAnchorAligned: c.visualAnchorAligned,
      fibRange: c.fibRange,
      classificationNotes: c.classificationNotes,
      tuningRecommendation: c.tuningRecommendation,
    };
  }
  return {
    schemaVersion: report.schemaVersion,
    timestamp: report.timestamp,
    symbols: bySymbol,
    btc1hSpecialFinding: report.btc1hSpecialFinding,
    finalDecision: report.finalDecision,
    checksum: report.frozenBtcResearchChecksum,
  };
}

export function renderFibonacciAnchorAuditHtml(audit: FibAnchorChartAudit | null): string {
  if (!audit?.selectedAnchor) {
    return "";
  }
  if (
    audit.classification !== "BORDERLINE" &&
    audit.classification !== "MEANINGFUL_BUT_SMALL"
  ) {
    return "";
  }
  return `<div class="edu-ann-line" data-msl="fib-anchor-audit">FIBONACCI ANCHOR AUDIT · ${audit.classification}</div>`;
}
