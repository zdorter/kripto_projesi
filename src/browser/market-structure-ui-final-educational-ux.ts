import { buildMarketStructureChartOverlayProjection } from "../wave/market-structure/market-structure-chart-overlay";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../wave/market-structure/market-structure-descriptive-confluence-surface";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../wave/historical-frozen-ohlcv-dataset-types";
import type { Candle } from "../wave/types";
import type { UiEducationalMasterModes } from "./market-structure-ui-educational-mode-consolidation-types";
import {
  resolveLegacyCheckboxPresetFromMasterModes,
} from "./market-structure-ui-educational-mode-consolidation";
import {
  EDUCATIONAL_ELLIOTT_CANVAS_ENABLED,
  fibLevelsForChart,
} from "./market-structure-ui-educational-elliott-fibonacci-context";
import type { UiEducationalElliottFibonacciVisibility } from "./market-structure-ui-educational-elliott-fibonacci-context-types";
import {
  augmentSwingLevelsForChartDisplay,
  filterOverlayLevelsForChart,
} from "./market-structure-ui-educational-structural-level-overlay";
import {
  filterOverlayLevelsForStructurePresentation,
  filterProjectionMarkersForStructurePresentation,
  lwcMarkerPositionForStructureMarker,
  mapOverlayLevelsForChartTimeframe,
} from "./market-structure-ui-chart-visual-hierarchy";
import { applyEducational1hStructureMarkerFocus } from "./market-structure-ui-educational-1h-structure-focus";
import { resolveStructureChartPresentationPolicy } from "./market-structure-ui-chart-visual-hierarchy-types";
import { presentMarketStructureUiViewModel } from "./market-structure-ui-presenter";
import type { MarketStructureUiViewModel } from "./market-structure-ui-presenter-types";
import { PRODUCTION_UI_SWING_CONFIG } from "./market-structure-ui-production-ui-config";
import type { EducationalReadingWorkflowModel } from "./market-structure-ui-educational-reading-workflow-types";
import {
  DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
  type FinalEducationalUxReport,
  type FinalEducationalUxViewMetrics,
} from "./market-structure-ui-final-educational-ux-types";
import { MARKET_STRUCTURE_FINAL_EDUCATIONAL_UX_SCHEMA_VERSION } from "./market-structure-ui-final-educational-ux-types";

export { DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES } from "./market-structure-ui-final-educational-ux-types";

/** Presentation map — underlying MSL-36 stepIds unchanged. */
export const EDUCATIONAL_READING_DISPLAY_GUIDE: readonly {
  displayStep: number;
  label: string;
  stepId: string;
}[] = [
  { displayStep: 1, label: "HTF STRUCTURE", stepId: "HTF" },
  { displayStep: 2, label: "LTF STRUCTURE", stepId: "LTF" },
  { displayStep: 3, label: "SH / SL", stepId: "STRUCTURE" },
  { displayStep: 4, label: "HH / HL / LH / LL", stepId: "SEQUENCE" },
  { displayStep: 5, label: "BOS / CHoCH", stepId: "BOS_CHOCH" },
  { displayStep: 6, label: "PROTECTED HIGH / LOW", stepId: "PROTECTED" },
  { displayStep: 7, label: "LOCATION", stepId: "LOCATION" },
  { displayStep: 8, label: "PRIMARY / ALTERNATIVE", stepId: "SCENARIO" },
  { displayStep: 9, label: "TRANSITION", stepId: "TRANSITION" },
  { displayStep: 10, label: "REVIEW", stepId: "REVIEW" },
  { displayStep: 11, label: "WHAT WOULD CHANGE", stepId: "WHAT_IF" },
];

export const RECOMMENDED_DAILY_READING_ORDER_LINES = [
  "1. 4H yapı",
  "2. 1H yapı",
  "3. SH/SL",
  "4. Sequence",
  "5. BOS/CHoCH",
  "6. Protected",
  "7. Location",
  "8. Scenario",
  "9. Fib/Elliott (isteğe bağlı — eğitimsel)",
] as const;

const FORBIDDEN_UX_TOKENS = [
  /\bBUY\b/i,
  /\bSELL\b/i,
  /\bLONG READY\b/i,
  /\bSHORT READY\b/i,
  /\bENTRY SIGNAL\b/i,
  /\bEXIT SIGNAL\b/i,
  /\bPREDICTION TARGET\b/i,
];

export function assertNoForbiddenEducationalUxTokens(text: string): void {
  for (const re of FORBIDDEN_UX_TOKENS) {
    if (re.test(text)) {
      throw new Error(`Forbidden UX token: ${re}`);
    }
  }
}

export function renderRecommendedDailyReadingOrderHtml(): string {
  const items = RECOMMENDED_DAILY_READING_ORDER_LINES.map(
    (l) => `<li>${l.replace(/</g, "&lt;")}</li>`
  ).join("");
  return `<div class="edu-ux-guide" data-msl="edu-daily-reading-order">
<div class="edu-struct-title">Önerilen okuma sırası (eğitimsel — işlem talimatı değil)</div>
<ol class="edu-what-if">${items}</ol>
</div>`;
}

export function renderEducationalReadingUxGuideHtml(
  model: EducationalReadingWorkflowModel
): string {
  const parts = [renderRecommendedDailyReadingOrderHtml(), `<div class="edu-struct-title">Reading steps (MSL-36)</div>`];
  for (const g of EDUCATIONAL_READING_DISPLAY_GUIDE) {
    const st = model.steps.find((s) => s.stepId === g.stepId);
    const mark =
      st?.status === "COMPLETE" ? "✓" : st?.status === "CURRENT" ? "→" : "·";
    parts.push(
      `<div class="edu-ann-line">STEP ${g.displayStep} ${g.label} ${mark}</div>`
    );
  }
  return parts.join("");
}

export function educationalPanelSectionOrder(): readonly string[] {
  return [
    "STRUCTURE",
    "LOCATION",
    "EVENTS",
    "PROTECTED",
    "SCENARIO",
    "FIBONACCI",
    "ELLIOTT",
  ];
}

function chartVisibilityFromLegacy(
  legacy: Record<string, boolean>,
  master: UiEducationalMasterModes
) {
  return {
    structure: legacy["msl-vis-structure"] !== false,
    internalStructureLabels: master.advancedResearch && legacy["msl-education-mode"] === true,
    protected: legacy["msl-vis-protected"] === true,
    breakEvents: legacy["msl-vis-break"] !== false,
    liquidity: legacy["msl-vis-liquidity"] === true,
    liquidityEvents: legacy["msl-vis-events"] === true,
    mss: legacy["msl-vis-mss"] === true,
    htfContext: legacy["msl-vis-htf"] !== false,
  };
}

function efiVisibilityFromMaster(master: UiEducationalMasterModes): UiEducationalElliottFibonacciVisibility {
  return {
    enabled: master.elliottFibonacci,
    fibonacci: master.elliottFibonacci,
    elliott: master.elliottFibonacci,
    elliottLabels: false,
    fibonacciLevels: master.elliottFibonacci,
    anchor: master.elliottFibonacci,
    educationalNotes: master.elliottFibonacci,
  };
}

export function buildFinalEducationalUxViewMetrics(input: {
  vm: MarketStructureUiViewModel;
  bundle: ReturnType<typeof buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource>;
  chartTf: "1H" | "4H";
  masterModes: UiEducationalMasterModes;
}): FinalEducationalUxViewMetrics {
  const legacy = resolveLegacyCheckboxPresetFromMasterModes(input.masterModes);
  const vis = chartVisibilityFromLegacy(legacy, input.masterModes);
  const policy = resolveStructureChartPresentationPolicy({
    masterModes: input.masterModes,
    chartTimeframeId: input.chartTf,
  });
  const overlayVis = { overlayEnabled: legacy["msl-edu-structure-overlay"] === true, majorStructureLevels: true };
  const { visible } = filterOverlayLevelsForStructurePresentation(
    mapOverlayLevelsForChartTimeframe(
      augmentSwingLevelsForChartDisplay(
        filterOverlayLevelsForChart(input.vm.educationalStructuralLevelOverlay!, overlayVis),
        input.vm.educationalStructuralChartAnnotation!,
        overlayVis,
        input.chartTf,
        { overlay: input.vm.educationalStructuralLevelOverlay }
      ),
      input.chartTf
    ),
    policy
  );
  const kinds = visible.map((l) => l.kind);
  const projection = buildMarketStructureChartOverlayProjection({
    surface: input.bundle.surface,
    chartSource: input.bundle.chartSource,
    chartTimeframeId: input.chartTf,
    visibility: vis,
  });
  let markers = filterProjectionMarkersForStructurePresentation(projection.markers, policy);
  if (policy.minimalStructureView && input.chartTf === "1H") {
    markers = applyEducational1hStructureMarkerFocus(markers);
  }
  const efiVis = efiVisibilityFromMaster(input.masterModes);
  const ctx = input.vm.educationalElliottFibonacciContext;
  const fibVisible =
    ctx != null &&
    input.masterModes.elliottFibonacci &&
    fibLevelsForChart(ctx, efiVis, { chartTimeframeId: input.chartTf }).length > 0;

  return {
    chartTimeframeId: input.chartTf,
    masterModes: input.masterModes,
    visiblePriceLineKinds: kinds,
    priceLineCount: visible.length,
    structureMarkerCount: markers.filter((m) => m.category === "STRUCTURE").length,
    htfHighVisible: kinds.includes("HTF_HIGH"),
    htfLowVisible: kinds.includes("HTF_LOW"),
    majorSupportVisible: kinds.includes("MAJOR_SUPPORT"),
    majorResistanceVisible: kinds.includes("MAJOR_RESISTANCE"),
    shVisible: kinds.includes("SH") || markers.some((m) => m.kind === "SH"),
    slVisible: kinds.includes("SL") || markers.some((m) => m.kind === "SL"),
    elliottCanvasVisible: EDUCATIONAL_ELLIOTT_CANVAS_ENABLED && input.masterModes.elliottFibonacci,
    fibCanvasVisible: fibVisible,
    collisionPairsResolved: ["SH+HH", "SL+HL"],
    panelSections: educationalPanelSectionOrder(),
  };
}

function buildVm(symbol: string, candles: readonly Candle[]) {
  const evalBar = candles.length - 1;
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...candles], evaluationBarIndex: evalBar }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    horizonBars: 24,
    swingConfig: PRODUCTION_UI_SWING_CONFIG,
    htfSourceTrack: "DERIVED_1H_4H",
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
  return { vm, bundle, evalBar };
}

export function buildFinalEducationalUxReport(input: {
  fetchedAt: string;
  candlesBySymbol: Record<string, readonly Candle[]>;
}): FinalEducationalUxReport {
  const symbols: FinalEducationalUxReport["symbols"] = {};
  for (const sym of Object.keys(input.candlesBySymbol).sort()) {
    const candles = input.candlesBySymbol[sym]!;
    const { vm, bundle } = buildVm(sym, candles);
    const mk = (modes: UiEducationalMasterModes, tf: "1H" | "4H") =>
      buildFinalEducationalUxViewMetrics({ vm, bundle, chartTf: tf, masterModes: modes });
    const daily = DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES;
    symbols[sym] = {
      structureView: mk(daily, "4H"),
      readingView: mk(
        { structure: true, educationalReading: true, elliottFibonacci: false, advancedResearch: false },
        "1H"
      ),
      efiView: mk(
        { structure: true, educationalReading: false, elliottFibonacci: true, advancedResearch: false },
        "1H"
      ),
      advancedView: mk(
        { structure: true, educationalReading: false, elliottFibonacci: false, advancedResearch: true },
        "1H"
      ),
    };
  }

  let finalDecision: FinalEducationalUxReport["finalDecision"] = "EDUCATIONAL_UX_READY";
  for (const sym of Object.values(symbols)) {
    if (!sym.structureView.htfHighVisible || !sym.structureView.htfLowVisible) {
      finalDecision = "NEEDS_PRESENTATION_TUNING";
    }
    if (sym.structureView.elliottCanvasVisible) {
      finalDecision = "NEEDS_PRESENTATION_TUNING";
    }
    if (sym.structureView.structureMarkerCount > 60) {
      finalDecision = "NEEDS_PRESENTATION_TUNING";
    }
  }

  return {
    schemaVersion: MARKET_STRUCTURE_FINAL_EDUCATIONAL_UX_SCHEMA_VERSION,
    fetchedAt: input.fetchedAt,
    defaultMasters: DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
    symbols,
    frozenBtcResearchChecksum: BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM,
    finalDecision,
    newMslLayerRequired: false,
  };
}

export function countCollisionLayoutPairs(
  markers: Parameters<typeof lwcMarkerPositionForStructureMarker>[0][]
): number {
  const structure = markers.filter((m) => m.category === "STRUCTURE");
  const byTime = new Map<number, typeof structure>();
  for (const m of structure) {
    const list = byTime.get(m.time) ?? [];
    list.push(m);
    byTime.set(m.time, list);
  }
  let n = 0;
  for (const peers of byTime.values()) {
    const kinds = new Set(peers.map((p) => p.kind));
    if (kinds.has("SH") && kinds.has("HH")) {
      n++;
    }
    if (kinds.has("SL") && kinds.has("HL")) {
      n++;
    }
  }
  return n;
}

export function projectFinalEducationalUxSnapshot(report: FinalEducationalUxReport): Record<string, unknown> {
  return { ...report, checksum: report.frozenBtcResearchChecksum };
}
