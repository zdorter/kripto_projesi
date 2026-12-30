import type { Candle } from "../wave/types";
import { normalizeTimeframeId } from "../wave/market-structure/market-structure-bar-timestamp";
import type { MarketStructureEducationalElliottFibonacciContext } from "../wave/market-structure/market-structure-educational-elliott-fibonacci-context-types";
import { classifyFibLegCandidate } from "../wave/market-structure/market-structure-educational-fibonacci-anchor-classification";
import {
  pickMeaningfulFibonacciAnchorForTimeframe,
  rankMeaningfulFibLegCandidates,
  spinePivotFromOverlaySlice,
} from "../wave/market-structure/market-structure-educational-fibonacci-anchor";
import { compareLegacyAndTunedFibonacciAnchor } from "../wave/market-structure/market-structure-educational-fibonacci-anchor-tuning";
import type { MarketStructureChartOverlaySourceV1 } from "../wave/market-structure/market-structure-chart-overlay-types";
import { buildMarketStructureEducationalElliottFibonacciContext } from "../wave/market-structure/market-structure-educational-elliott-fibonacci-context";
import { buildMarketStructureEducationalStructuralChartAnnotation } from "../wave/market-structure/market-structure-educational-structural-chart-annotation";
import { buildMarketStructureEducationalStructuralLevelOverlay } from "../wave/market-structure/market-structure-educational-structural-level-overlay";
import { buildMarketStructureEducationalOhlcvWindow } from "../wave/market-structure/market-structure-educational-ohlcv-window";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../wave/market-structure/market-structure-descriptive-confluence-surface";
import { presentMarketStructureUiViewModel } from "./market-structure-ui-presenter";
import { closedEvaluationBarIndex } from "./market-structure-ui-data";
import { PRODUCTION_UI_SWING_CONFIG } from "./market-structure-ui-production-ui-config";
import {
  EDUCATIONAL_ELLIOTT_CANVAS_ENABLED,
  fibLevelsForChart,
  renderFibonacciAnchorPanelBlock,
} from "./market-structure-ui-educational-elliott-fibonacci-context";
import {
  validateFibRetracementDirection,
  formatEducationalUtcBarTime,
  renderEducationalElliottDetailPanelHtml,
} from "./market-structure-ui-educational-elliott-detail";
import {
  buildFinalEducationalUxViewMetrics,
  DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
} from "./market-structure-ui-final-educational-ux";
import { resolveLegacyCheckboxPresetFromMasterModes } from "./market-structure-ui-educational-mode-consolidation";
import type {
  AnchorTraceabilityChecks,
  ChartReadabilityClass,
  EducationalFibVisualChartAudit,
  FibStructureOverlapRow,
  FibVisualDensityClass,
  FibVisualValidationDecision,
  HtfLtfAnchorIndependenceClass,
  StructureFibOverlapClass,
} from "./market-structure-ui-educational-fibonacci-visual-validation-types";
import { MSL52_FIB_VISUAL_VALIDATION_SCHEMA } from "./market-structure-ui-educational-fibonacci-visual-validation-types";

const EFI_ON = {
  enabled: true,
  fibonacci: true,
  elliott: true,
  elliottLabels: false,
  fibonacciLevels: true,
  anchor: true,
  educationalNotes: true,
} as const;

function priceProximity(a: number, b: number): boolean {
  const mid = (Math.abs(a) + Math.abs(b)) / 2;
  return Math.abs(a - b) <= Math.max(mid * 1e-4, 1e-8);
}

function fibSpread(levels: readonly { price: number }[]): number | null {
  if (levels.length < 2) {
    return null;
  }
  const prices = levels.map((l) => l.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const mid = (min + max) / 2;
  return mid > 0 ? ((max - min) / mid) * 100 : null;
}

function classifyFibDensity(count: number, spread: number | null): FibVisualDensityClass {
  if (count === 0) {
    return "LOW_DENSITY";
  }
  if (count > 12 || (spread != null && spread < 0.5 && count >= 6)) {
    return "EXCESSIVE";
  }
  if (count >= 9 || (spread != null && spread < 1.2 && count >= 6)) {
    return "HIGH_DENSITY";
  }
  if (count <= 3) {
    return "LOW_DENSITY";
  }
  return "NORMAL";
}

function overlapClass(distance: number, mid: number): StructureFibOverlapClass {
  const rel = mid > 0 ? distance / mid : distance;
  if (rel <= 1e-6) {
    return "MEANINGFUL_OVERLAP";
  }
  if (rel <= 0.0005) {
    return "MINOR_OVERLAP";
  }
  if (rel <= 0.002) {
    return "MEANINGFUL_OVERLAP";
  }
  return "NO_OVERLAP";
}

function summarizeOverlap(rows: readonly FibStructureOverlapRow[]): StructureFibOverlapClass {
  if (!rows.length) {
    return "NO_OVERLAP";
  }
  if (rows.length >= 4) {
    return "HEAVY_OVERLAP";
  }
  if (rows.some((r) => r.classification === "MEANINGFUL_OVERLAP")) {
    return "MEANINGFUL_OVERLAP";
  }
  if (rows.some((r) => r.classification === "MINOR_OVERLAP")) {
    return "MINOR_OVERLAP";
  }
  return "NO_OVERLAP";
}

function classifyReadability(markers: number, lines: number, fibLines: number): ChartReadabilityClass {
  if (markers > 55 || lines + fibLines > 18) {
    return "TOO_DENSE";
  }
  if (markers > 42 || lines + fibLines > 14) {
    return "DENSE";
  }
  return "READABLE";
}

export function buildEfiStack(symbol: string, candles: readonly Candle[], chartTf: "1H" | "4H") {
  const evalBar = closedEvaluationBarIndex(candles.length);
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...candles], evaluationBarIndex: evalBar }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    horizonBars: 24,
    swingConfig: PRODUCTION_UI_SWING_CONFIG,
    htfSourceTrack: "DERIVED_1H_4H",
  });
  const base = {
    symbol,
    evaluationBarIndex: evalBar,
    evaluationPrice: candles[evalBar]!.close,
    evaluationTime: candles[evalBar]!.time,
    structureSurface: bundle.surface,
    chartOverlaySource: bundle.chartSource,
    educationalOhlcvWindow: buildMarketStructureEducationalOhlcvWindow({
      candles,
      evaluationBarIndex: evalBar,
      symbol,
    }),
  };
  const annotation = buildMarketStructureEducationalStructuralChartAnnotation(base);
  const overlay = buildMarketStructureEducationalStructuralLevelOverlay({
    ...base,
    educationalStructuralChartAnnotation: annotation,
  });
  const ctx = buildMarketStructureEducationalElliottFibonacciContext({
    ...base,
    chartTimeframeId: chartTf,
    educationalStructuralChartAnnotation: annotation,
    educationalStructuralLevelOverlay: overlay,
  });
  const vm = presentMarketStructureUiViewModel({
    surface: bundle.surface,
    symbol,
    dataMode: "LIVE",
    loadStatus: "ready",
    chartOverlaySource: bundle.chartSource,
    ltfCandles: candles,
    evaluationBarIndex: evalBar,
    evaluationPrice: candles[evalBar]!.close,
  });
  return { ctx, vm, bundle, evalBar, candles, overlay };
}

function traceabilityFromAnchor(
  candles: readonly Candle[],
  evalBar: number,
  chartTf: "1H" | "4H",
  ctx: MarketStructureEducationalElliottFibonacciContext
): AnchorTraceabilityChecks {
  const section = chartTf === "4H" && ctx.htf ? ctx.htf.fibonacci : ctx.ltf.fibonacci;
  const a = section.anchor;
  if (!a || !section.fibonacciEstablished) {
    return {
      startBar: "FAIL",
      startUtc: "FAIL",
      startPrice: "FAIL",
      endBar: "FAIL",
      endUtc: "FAIL",
      endPrice: "FAIL",
      direction: "FAIL",
      futureLeakage: a && a.endBarIndex > evalBar ? "FAIL" : "PASS",
      fibDirectionValid: "N/A",
      anchorTraceable: false,
    };
  }
  const panel = renderFibonacciAnchorPanelBlock(section, candles);
  const startUtc = formatEducationalUtcBarTime(a.startTimeMs ?? candles[a.startBarIndex]?.time ?? null);
  const endUtc = formatEducationalUtcBarTime(a.endTimeMs ?? candles[a.endBarIndex]?.time ?? null);
  const dirOk =
    a.direction === "DOWN"
      ? a.startPrice > a.endPrice
      : a.direction === "UP"
        ? a.startPrice < a.endPrice
        : false;
  const fibDir = validateFibRetracementDirection(section);
  const checks: AnchorTraceabilityChecks = {
    startBar: panel.includes(`bar ${a.startBarIndex}`) ? "PASS" : "FAIL",
    startUtc: startUtc != null && panel.includes(startUtc) ? "PASS" : "FAIL",
    startPrice: panel.includes(String(a.startPrice)) ? "PASS" : "FAIL",
    endBar: panel.includes(`bar ${a.endBarIndex}`) ? "PASS" : "FAIL",
    endUtc: endUtc != null && panel.includes(endUtc) ? "PASS" : "FAIL",
    endPrice: panel.includes(String(a.endPrice)) ? "PASS" : "FAIL",
    direction: dirOk && panel.includes(a.direction) ? "PASS" : "FAIL",
    futureLeakage: a.endBarIndex <= evalBar ? "PASS" : "FAIL",
    fibDirectionValid: fibDir === false ? "FAIL" : fibDir === true ? "PASS" : "N/A",
    anchorTraceable: false,
  };
  checks.anchorTraceable =
    checks.startBar === "PASS" &&
    checks.endBar === "PASS" &&
    checks.startPrice === "PASS" &&
    checks.endPrice === "PASS" &&
    checks.direction === "PASS" &&
    checks.futureLeakage === "PASS" &&
    checks.fibDirectionValid !== "FAIL";
  return checks;
}

export function auditEducationalFibVisualChart(input: {
  symbol: string;
  timeframe: "1H" | "4H";
  ctx: MarketStructureEducationalElliottFibonacciContext;
  vm: ReturnType<typeof presentMarketStructureUiViewModel>;
  bundle: ReturnType<typeof buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource>;
  candles: readonly Candle[];
  chartOverlaySource: MarketStructureChartOverlaySourceV1;
}): EducationalFibVisualChartAudit {
  const tf = input.timeframe;
  const fibSection = tf === "4H" && input.ctx.htf ? input.ctx.htf.fibonacci : input.ctx.ltf.fibonacci;
  const a = fibSection.anchor;
  const evalBar =
    input.chartOverlaySource.timeframes[normalizeTimeframeId(tf === "4H" ? "4H" : "1H")]
      ?.evaluationBarIndex ?? input.ctx.evaluation.evaluationBarIndex;
  const slice = input.chartOverlaySource.timeframes[normalizeTimeframeId(tf === "4H" ? "4H" : "1H")];
  const winStart =
    tf === "4H" && slice
      ? Math.max(0, evalBar - Math.min(slice.candles.length, 120) + 1)
      : Math.max(0, evalBar - 50);
  const spine = spinePivotFromOverlaySlice(slice, evalBar, winStart);
  const chartCandles = slice?.candles ?? input.candles;
  const { meaningfulSorted } = rankMeaningfulFibLegCandidates({
    spine,
    candles: chartCandles,
    evaluationBarIndex: evalBar,
  });
  const legacyPick = pickMeaningfulFibonacciAnchorForTimeframe(slice, evalBar, winStart);
  const tuning = compareLegacyAndTunedFibonacciAnchor({
    slice,
    evaluationBarIndex: evalBar,
    windowStart: winStart,
  });
  const classification =
    a && meaningfulSorted.length
      ? classifyFibLegCandidate({
          candidate: meaningfulSorted.find(
            (c) =>
              c.startBarIndex === a.startBarIndex &&
              c.endBarIndex === a.endBarIndex &&
              c.direction === a.direction
          ) ?? meaningfulSorted[0]!,
          candles: chartCandles,
          meaningfulPool: meaningfulSorted,
        })
      : "NOT_MEANINGFUL";

  const levels = fibLevelsForChart(input.ctx, EFI_ON, { chartTimeframeId: tf });
  const spread = fibSpread(levels);
  const density = classifyFibDensity(levels.length, spread);
  const fibDirError = validateFibRetracementDirection(fibSection) === false;

  const overlapRows: FibStructureOverlapRow[] = fibSection.structureOverlaps.map((o) => ({
    fibRatio: o.ratio,
    structureLabel: o.structureLabel,
    distance: Math.abs(o.fibPrice - o.structurePrice),
    classification: overlapClass(Math.abs(o.fibPrice - o.structurePrice), (o.fibPrice + o.structurePrice) / 2),
  }));

  const structureOnly = buildFinalEducationalUxViewMetrics({
    vm: input.vm,
    bundle: input.bundle,
    chartTf: tf,
    masterModes: DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
  });
  const structureEfi = buildFinalEducationalUxViewMetrics({
    vm: input.vm,
    bundle: input.bundle,
    chartTf: tf,
    masterModes: { ...DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES, elliottFibonacci: true },
  });

  const trace = traceabilityFromAnchor(chartCandles, evalBar, tf, input.ctx);
  const elliottHtml = renderEducationalElliottDetailPanelHtml({
    ctx: input.ctx,
    candles: input.candles,
    visibility: EFI_ON,
  });

  const legacyMatches =
    !tuning.applyTunedToProduction &&
    (legacyPick.anchor == null
      ? a == null
      : a != null &&
        legacyPick.anchor.startBarIndex === a.startBarIndex &&
        legacyPick.anchor.endBarIndex === a.endBarIndex &&
        legacyPick.anchor.direction === a.direction);

  const userAnswers: Record<string, string> = {
    q1_meaningfulSwing: classification !== "NOT_MEANINGFUL" ? "yes" : "no",
    q2_completed: a && a.endBarIndex <= evalBar ? "yes" : "no",
    q3_tooSmall: classification === "MEANINGFUL_BUT_SMALL" || classification === "BORDERLINE" ? "possibly" : "no",
    q4_fibLevelsClose: spread != null && spread < 1.5 ? "yes" : "no",
    q5_structureOverlap: summarizeOverlap(overlapRows),
    q6_startTraceable: trace.startBar === "PASS" ? "yes" : "no",
    q7_endTraceable: trace.endBar === "PASS" ? "yes" : "no",
    q8_tfIndependent: "see cross-chart audit",
    q9_elliottClutter: EDUCATIONAL_ELLIOTT_CANVAS_ENABLED ? "yes" : "no",
    q10_structureEfiReadable: classifyReadability(
      structureEfi.structureMarkerCount,
      structureEfi.priceLineCount,
      levels.length
    ),
  };

  let validationResult: EducationalFibVisualChartAudit["validationResult"] = "PASS";
  if (fibDirError || !legacyMatches || tuning.applyTunedToProduction) {
    validationResult = "FAIL";
  } else if (
    !trace.anchorTraceable ||
    classification === "BORDERLINE" ||
    density === "EXCESSIVE" ||
    structureEfi.structureMarkerCount > structureOnly.structureMarkerCount + 2
  ) {
    validationResult = "WARN";
  }

  return {
    symbol: input.symbol,
    timeframe: tf,
    evaluationBarIndex: evalBar,
    anchor: {
      direction: a?.direction ?? null,
      startBar: a?.startBarIndex ?? null,
      startTimeUtc: formatEducationalUtcBarTime(a?.startTimeMs ?? null),
      startPrice: a?.startPrice ?? null,
      startLabel: a?.startStructureLabel ?? null,
      endBar: a?.endBarIndex ?? null,
      endTimeUtc: formatEducationalUtcBarTime(a?.endTimeMs ?? null),
      endPrice: a?.endPrice ?? null,
      endLabel: a?.endStructureLabel ?? null,
      source: a?.source ?? null,
      rangePct: a?.priceRangePercent ?? null,
      durationBars: a != null ? a.endBarIndex - a.startBarIndex : null,
      classification,
      fibonacciEstablished: fibSection.fibonacciEstablished,
    },
    fibDirectionError: fibDirError,
    fibLevelCount: levels.length,
    fibSpreadPct: spread,
    fibDensity: density,
    structureOverlapSummary: summarizeOverlap(overlapRows),
    structureOverlaps: overlapRows,
    traceability: trace,
    canvasElliottVisible: EDUCATIONAL_ELLIOTT_CANVAS_ENABLED,
    elliottPanelPresent: elliottHtml.includes("ELLIOTT"),
    structureMarkerCount: structureEfi.structureMarkerCount,
    structurePriceLineCount: structureEfi.priceLineCount,
    fibCanvasLineCount: levels.length,
    combinedReadability: classifyReadability(
      structureEfi.structureMarkerCount,
      structureEfi.priceLineCount,
      levels.length
    ),
    msl51ApplyTunedToProduction: tuning.applyTunedToProduction,
    legacyMatchesDisplayedAnchor: legacyMatches,
    userAnswers,
    validationResult,
  };
}

export function classify1h4hAnchorIndependence(
  oneH: EducationalFibVisualChartAudit["anchor"],
  fourH: EducationalFibVisualChartAudit["anchor"]
): HtfLtfAnchorIndependenceClass {
  if (
    oneH.startBar === fourH.startBar &&
    oneH.endBar === fourH.endBar &&
    oneH.startPrice === fourH.startPrice &&
    oneH.endPrice === fourH.endPrice
  ) {
    return "INCORRECTLY_SHARED";
  }
  if (
    oneH.startBar != null &&
    fourH.startBar != null &&
    oneH.startBar === fourH.startBar &&
    oneH.endBar === fourH.endBar
  ) {
    return "SUSPICIOUSLY_ALIGNED";
  }
  return "INDEPENDENT";
}

export function auditMsl39MasterIsolation(): { pass: boolean; notes: string[] } {
  const notes: string[] = [];
  const structureOnly = resolveLegacyCheckboxPresetFromMasterModes(DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES);
  const efiOn = resolveLegacyCheckboxPresetFromMasterModes({
    ...DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
    elliottFibonacci: true,
  });
  const readingOn = resolveLegacyCheckboxPresetFromMasterModes({
    structure: true,
    educationalReading: true,
    elliottFibonacci: false,
    advancedResearch: false,
  });
  if (structureOnly["msl-edu-elliott-fib"] !== false) {
    notes.push("EFI legacy should be off when EFI master off");
  }
  if (efiOn["msl-edu-elliott-fib"] !== true) {
    notes.push("EFI legacy should be on when EFI master on");
  }
  if (readingOn["msl-edu-reading-mode"] !== true || readingOn["msl-edu-elliott-fib"] !== false) {
    notes.push("Reading master should not auto-enable EFI");
  }
  return { pass: notes.length === 0, notes };
}

export function buildFibVisualValidationReport(input: {
  timestamp: string;
  charts: EducationalFibVisualChartAudit[];
}): {
  schemaVersion: typeof MSL52_FIB_VISUAL_VALIDATION_SCHEMA;
  timestamp: string;
  charts: EducationalFibVisualChartAudit[];
  independence: Record<string, HtfLtfAnchorIndependenceClass>;
  masterIsolation: ReturnType<typeof auditMsl39MasterIsolation>;
  finalDecision: FibVisualValidationDecision;
  newMslLayerRequired: boolean;
} {
  const independence: Record<string, HtfLtfAnchorIndependenceClass> = {};
  for (const sym of ["BTCUSDT", "ETHUSDT", "XRPUSDT"]) {
    const h = input.charts.find((c) => c.symbol === sym && c.timeframe === "1H")?.anchor;
    const f = input.charts.find((c) => c.symbol === sym && c.timeframe === "4H")?.anchor;
    if (h && f) {
      independence[sym] = classify1h4hAnchorIndependence(h, f);
    }
  }

  let finalDecision: FibVisualValidationDecision = "FIBONACCI_VISUAL_VALIDATED";
  if (input.charts.some((c) => c.canvasElliottVisible)) {
    finalDecision = "ELLIOTT_CANVAS_VISIBILITY_REGRESSION";
  } else if (input.charts.some((c) => c.fibDirectionError)) {
    finalDecision = "FIBONACCI_ANCHOR_NEEDS_ALGORITHM_REVIEW";
  } else if (
    input.charts.some((c) => c.validationResult === "FAIL") ||
    input.charts.some((c) => !c.legacyMatchesDisplayedAnchor) ||
    input.charts.some((c) => c.msl51ApplyTunedToProduction)
  ) {
    finalDecision = "FIBONACCI_PRESENTATION_NEEDS_TUNING";
  } else if (
    input.charts.some((c) => c.validationResult === "WARN" || !c.traceability.anchorTraceable)
  ) {
    finalDecision = "FIBONACCI_PRESENTATION_NEEDS_TUNING";
  }

  return {
    schemaVersion: MSL52_FIB_VISUAL_VALIDATION_SCHEMA,
    timestamp: input.timestamp,
    charts: input.charts,
    independence,
    masterIsolation: auditMsl39MasterIsolation(),
    finalDecision,
    newMslLayerRequired: false,
  };
}
