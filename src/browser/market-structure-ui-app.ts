import { BinanceFuturesOhlcvProvider } from "../providers/binance-ohlcv";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../wave/market-structure/market-structure-descriptive-confluence-surface";
import type { MarketStructureDescriptiveConfluenceSurfaceContext } from "../wave/market-structure/market-structure-descriptive-confluence-surface-types";
import type { MarketStructureChartOverlaySourceV1 } from "../wave/market-structure/market-structure-chart-overlay-types";
import { buildMarketStructureChartOverlayProjection } from "../wave/market-structure/market-structure-chart-overlay";
import type { Candle } from "../wave/types";
import { normalizeTimeframeId } from "../wave/market-structure/market-structure-bar-timestamp";
import {
  focusStructurePoint,
  getChartTimeframeFromDom,
  readChartVisibilityFromDom,
  renderChartOverlay,
  subscribeStructurePointSelection,
} from "./market-structure-ui-chart";
import {
  MARKET_STRUCTURE_DESCRIPTIVE_CONFLUENCE_SURFACE_CONTEXT_SCHEMA_VERSION,
  MARKET_STRUCTURE_DESCRIPTIVE_CONFLUENCE_SURFACE_RESEARCH_RULE_ID,
} from "../wave/market-structure/market-structure-descriptive-confluence-surface-types";
import {
  DEFAULT_WATCHLIST_SYMBOLS,
  normalizeWatchlistSymbol,
} from "./default-watchlist";
import { buildMarketStructureScenarioInterpretationContext } from "../wave/market-structure/market-structure-scenario-interpretation";
import { projectScenarioTimelineSnapshot } from "../wave/market-structure/market-structure-scenario-timeline";
import type { ScenarioTimelineSnapshotV1 } from "../wave/market-structure/market-structure-scenario-timeline-types";
import { presentMarketStructureEducationPanel } from "./market-structure-ui-education-presenter";
import {
  readEducationalAnnotationVisibilityFromDom,
  renderEducationalStructuralChartAnnotationPanelHtml,
} from "./market-structure-ui-educational-structural-chart-annotation";
import { readEducationalStructureOverlayVisibilityFromDom } from "./market-structure-ui-educational-structural-level-overlay";
import {
  readEducationalElliottFibonacciVisibilityFromDom,
  renderEducationalElliottFibonacciPanelHtml,
} from "./market-structure-ui-educational-elliott-fibonacci-context";
import {
  bindEducationalUiMasterModes,
  readEducationalMasterModesFromDom,
} from "./market-structure-ui-educational-mode-consolidation";
import { applyEducational1hStructureMarkerFocus } from "./market-structure-ui-educational-1h-structure-focus";
import { filterProjectionMarkersForStructurePresentation } from "./market-structure-ui-chart-visual-hierarchy";
import { resolveStructureChartPresentationPolicy } from "./market-structure-ui-chart-visual-hierarchy-types";
import {
  bindFinalReadingFlowPanelActions,
  buildFinalReadingFlowModel,
  readFinalReadingFlowFromDom,
  renderFinalReadingFlowPanelHtml,
} from "./market-structure-ui-final-reading-flow";
import {
  buildEducationalMtfVisualizationModel,
  mergeElliottFibVisibilityForMtf,
  readEducationalMtfVisualizationVisibilityFromDom,
  renderEducationalMtfPanelHtml,
} from "./market-structure-ui-educational-mtf-visualization";
import {
  buildEducationalReadingWorkflowModel,
  readEducationalReadingModeFromDom,
  renderEducationalReadingWorkflowPanelHtml,
} from "./market-structure-ui-educational-reading-workflow";
import { buildEducationalReadinessAuditFromViewModel } from "./market-structure-ui-educational-readiness-audit";
import {
  attachEducationPanelToViewModel,
  presentMarketStructureUiViewModel,
} from "./market-structure-ui-presenter";
import {
  renderMarketStructureUiPage,
  renderStructurePointsHost,
  setStructurePointsFilter,
  setMarketStructureUiLoading,
} from "./market-structure-ui-page";
import {
  buildMarketStructureUiCacheKey,
  closedEvaluationBarIndex,
} from "./market-structure-ui-data";

const BINANCE_INTERVAL = "1h";
const BINANCE_LIMIT = 500;
const SWING_CONFIG = {
  leftBars: 2,
  rightBars: 2,
  atrPeriod: 14,
  minAtrMultiplier: 0.3,
};

const provider = new BinanceFuturesOhlcvProvider();

export { buildMarketStructureUiCacheKey, closedEvaluationBarIndex } from "./market-structure-ui-data";
export type { MarketStructureUiCacheKeyInput } from "./market-structure-ui-data";

interface MarketStructureUiDataBundle {
  surface: MarketStructureDescriptiveConfluenceSurfaceContext;
  chartSource: MarketStructureChartOverlaySourceV1;
  ltfCandles: readonly Candle[];
}

const surfaceCache = new Map<string, MarketStructureUiDataBundle>();
let lastLoadedBundle: MarketStructureUiDataBundle | null = null;

const SCENARIO_TIMELINE_MAX_SNAPSHOTS = 16;
const scenarioTimelineBySymbol = new Map<string, ScenarioTimelineSnapshotV1[]>();

function ltfEvaluationBarIndex(surface: MarketStructureDescriptiveConfluenceSurfaceContext): number {
  const oneH = surface.timeframeSurfaces.find((s) => s.timeframeId === "1H");
  return oneH?.researchMetadata.evaluationBarIndex ?? 0;
}

function appendScenarioTimelineSnapshot(
  symbol: string,
  surface: MarketStructureDescriptiveConfluenceSurfaceContext
): readonly ScenarioTimelineSnapshotV1[] {
  const interpretation = buildMarketStructureScenarioInterpretationContext({ surface });
  const evaluationBarIndex = ltfEvaluationBarIndex(surface);
  const snapshot = projectScenarioTimelineSnapshot({ interpretation, evaluationBarIndex });
  const key = JSON.stringify(snapshot);
  const list = scenarioTimelineBySymbol.get(symbol) ?? [];
  const last = list[list.length - 1];
  if (last && JSON.stringify(last) === key) {
    return list;
  }
  const next = [...list, snapshot];
  while (next.length > SCENARIO_TIMELINE_MAX_SNAPSHOTS) {
    next.shift();
  }
  scenarioTimelineBySymbol.set(symbol, next);
  return next;
}

function getDataSource(): "DEMO" | "LIVE" {
  const select = document.getElementById("data-source") as HTMLSelectElement | null;
  return select?.value === "DEMO" ? "DEMO" : "LIVE";
}

function getSymbol(): string {
  const select = document.getElementById("symbol-select") as HTMLSelectElement | null;
  const raw = select?.value ?? DEFAULT_WATCHLIST_SYMBOLS[0];
  return normalizeWatchlistSymbol(raw);
}

function presentReadyViewModelFromBundle(bundle: MarketStructureUiDataBundle) {
  const symbol = getSymbol();
  const evalIdx = closedEvaluationBarIndex(bundle.ltfCandles.length);
  const timelineSnapshots = scenarioTimelineBySymbol.get(symbol) ?? [];
  return presentMarketStructureUiViewModel({
    surface: bundle.surface,
    symbol,
    dataMode: "LIVE",
    loadStatus: "ready",
    includeReplayRelations: isReplayRelationsEnabled(),
    scenarioTimelineSnapshots: timelineSnapshots,
    evaluationPrice: bundle.ltfCandles[evalIdx]?.close ?? null,
    chartOverlaySource: bundle.chartSource,
    ltfCandles: bundle.ltfCandles,
    evaluationBarIndex: evalIdx,
  });
}

export function isReplayRelationsEnabled(): boolean {
  const el = document.getElementById("replay-relations-toggle") as HTMLInputElement | null;
  return el?.checked === true;
}

async function fetchAndBuildSurface(
  symbol: string,
  includeReplay: boolean,
  skipCache: boolean
): Promise<MarketStructureUiDataBundle> {
  const candles = await provider.getCandles(symbol, BINANCE_INTERVAL, BINANCE_LIMIT);
  if (!candles.length) {
    throw new Error("no closed 1H candles returned");
  }
  const evaluationBarIndex = closedEvaluationBarIndex(candles.length);
  const ltfEvalTs = candles[evaluationBarIndex]?.time ?? 0;

  const provisionalKey = buildMarketStructureUiCacheKey({
    symbol,
    schemaVersion: MARKET_STRUCTURE_DESCRIPTIVE_CONFLUENCE_SURFACE_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_DESCRIPTIVE_CONFLUENCE_SURFACE_RESEARCH_RULE_ID,
    ltfEvalTs,
    ltfLen: candles.length,
    htfSourceTrack: "DERIVED_1H_4H",
    includeReplay,
  });
  if (!skipCache && surfaceCache.has(provisionalKey)) {
    return surfaceCache.get(provisionalKey)!;
  }

  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [
      {
        timeframeId: "1H",
        candles,
        evaluationBarIndex,
      },
    ],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    htfSourceTrack: "DERIVED_1H_4H",
    horizonBars: 24,
    swingConfig: SWING_CONFIG,
    includeReplayRelations: includeReplay,
  });

  const packed: MarketStructureUiDataBundle = {
    surface: bundle.surface,
    chartSource: bundle.chartSource,
    ltfCandles: candles,
  };
  surfaceCache.set(provisionalKey, packed);
  return packed;
}

function buildEducationForBundle(
  bundle: MarketStructureUiDataBundle,
  chartTf: string
) {
  const visibility = readChartVisibilityFromDom();
  const projection = buildMarketStructureChartOverlayProjection({
    surface: bundle.surface,
    chartSource: bundle.chartSource,
    chartTimeframeId: chartTf,
    visibility,
  });
  const scenarioContext = buildMarketStructureScenarioInterpretationContext({
    surface: bundle.surface,
  });
  const education = presentMarketStructureEducationPanel({
    chartSource: bundle.chartSource,
    chartTimeframeId: chartTf,
    projection,
    scenarioContext,
    symbol: getSymbol(),
  });
  return { projection, education, visibility };
}

function renderResearchChart(
  bundle: MarketStructureUiDataBundle,
  vm?: ReturnType<typeof presentMarketStructureUiViewModel>
): void {
  const container = document.getElementById("msl-chart");
  const overlayHost = document.getElementById("msl-chart-overlay");
  const statusEl = document.getElementById("msl-chart-status");
  const tooltipEl = document.getElementById("msl-chart-tooltip");
  const inspectorEl = document.getElementById("msl-candle-inspector");
  if (!container || !overlayHost || !statusEl || !tooltipEl) {
    return;
  }

  const chartTf = getChartTimeframeFromDom();
  const { projection, education, visibility } = buildEducationForBundle(bundle, chartTf);

  if (vm) {
    const withEd = attachEducationPanelToViewModel(vm, education);
    renderStructurePointsHost(withEd);
  }

  const slice = bundle.chartSource.timeframes[normalizeTimeframeId(chartTf)];
  const candles = slice?.candles ?? bundle.ltfCandles;

  const legacyOverlayVisibility = readEducationalStructureOverlayVisibilityFromDom();
  const mtfVisibility = readEducationalMtfVisualizationVisibilityFromDom();
  const efiVisibility = mergeElliottFibVisibilityForMtf(
    readEducationalElliottFibonacciVisibilityFromDom(),
    mtfVisibility
  );
  const mtfModel =
    vm != null
      ? buildEducationalMtfVisualizationModel({
          viewModel: vm,
          overlay: vm.educationalStructuralLevelOverlay ?? null,
          annotation: vm.educationalStructuralChartAnnotation ?? null,
          visibility: mtfVisibility,
          legacyOverlayVisibility,
        })
      : null;

  renderChartOverlay({
    container,
    overlayCanvasHost: overlayHost,
    statusEl,
    tooltipEl,
    inspectorEl: inspectorEl ?? undefined,
    candles,
    projection,
    visibility,
    structurePoints: education.structurePoints,
    chartTimeframeId: chartTf,
    educationalStructuralLevelOverlay: vm?.educationalStructuralLevelOverlay ?? null,
    educationalStructuralChartAnnotation: vm?.educationalStructuralChartAnnotation ?? null,
    educationalOverlayVisibility: legacyOverlayVisibility,
    educationalElliottFibonacciContext: vm?.educationalElliottFibonacciContext ?? null,
    educationalElliottFibonacciVisibility: efiVisibility,
    educationalMtfVisualizationModel: mtfModel,
    educationalMtfVisibility: mtfVisibility,
  });
  const mtfPanelHost = document.getElementById("msl-edu-mtf-panel");
  if (mtfPanelHost) {
    mtfPanelHost.innerHTML = renderEducationalMtfPanelHtml(mtfModel);
  }
  const readingPanelHost = document.getElementById("msl-edu-reading-panel");
  if (readingPanelHost) {
    const readingMode = readEducationalReadingModeFromDom();
    if (readingMode && vm) {
      const readingModel = buildEducationalReadingWorkflowModel({
        viewModel: vm,
        education,
      });
      const review = buildEducationalReadinessAuditFromViewModel({
        vm,
        education,
        chartTimeframeId: chartTf === "4H" ? "4H" : "1H",
      });
      readingPanelHost.innerHTML =
        renderEducationalReadingWorkflowPanelHtml(readingModel) + review.html;
    } else {
      readingPanelHost.innerHTML = "";
    }
  }
  const eduPanelHost = document.getElementById("msl-edu-annotation-panel");
  if (eduPanelHost && vm?.educationalStructuralChartAnnotation) {
    eduPanelHost.innerHTML = renderEducationalStructuralChartAnnotationPanelHtml(
      vm.educationalStructuralChartAnnotation,
      readEducationalAnnotationVisibilityFromDom()
    );
  } else if (eduPanelHost) {
    eduPanelHost.innerHTML = "";
  }
  const efiPanelHost = document.getElementById("msl-edu-elliott-fib-panel");
  if (efiPanelHost && vm?.educationalElliottFibonacciContext) {
    efiPanelHost.innerHTML = renderEducationalElliottFibonacciPanelHtml(
      vm.educationalElliottFibonacciContext,
      efiVisibility,
      bundle.ltfCandles
    );
  } else if (efiPanelHost) {
    efiPanelHost.innerHTML = "";
  }
  const finalPanelHost = document.getElementById("msl-final-reading-panel");
  if (finalPanelHost && vm) {
    if (readFinalReadingFlowFromDom()) {
      const masterModes = readEducationalMasterModesFromDom();
      const policy = resolveStructureChartPresentationPolicy({
        masterModes,
        chartTimeframeId: chartTf,
      });
      let structureMarkers = filterProjectionMarkersForStructurePresentation(
        projection.markers,
        policy
      );
      if (policy.minimalStructureView && chartTf === "1H") {
        structureMarkers = applyEducational1hStructureMarkerFocus(structureMarkers);
      }
      const finalModel = buildFinalReadingFlowModel({
        vm,
        education,
        chartTimeframeId: chartTf === "4H" ? "4H" : "1H",
        structureMarkers,
        candles,
      });
      finalPanelHost.innerHTML = renderFinalReadingFlowPanelHtml(finalModel);
    } else {
      finalPanelHost.innerHTML = "";
    }
  } else if (finalPanelHost) {
    finalPanelHost.innerHTML = "";
  }
}

export async function loadAndRenderMarketStructureUi(options?: {
  forceRefresh?: boolean;
}): Promise<void> {
  const symbol = getSymbol();
  const dataSource = getDataSource();
  const includeReplay = isReplayRelationsEnabled();
  setMarketStructureUiLoading("Loading…");

  if (dataSource === "DEMO") {
    const vm = presentMarketStructureUiViewModel({
      surface: null,
      symbol,
      dataMode: "DEMO",
      loadStatus: "demo_unavailable",
    });
    renderMarketStructureUiPage(vm);
    return;
  }

  try {
    const bundle = await fetchAndBuildSurface(symbol, includeReplay, options?.forceRefresh === true);
    const timelineSnapshots = appendScenarioTimelineSnapshot(symbol, bundle.surface);
    const evalIdx = closedEvaluationBarIndex(bundle.ltfCandles.length);
    const evaluationPrice = bundle.ltfCandles[evalIdx]?.close ?? null;
    const vm = presentReadyViewModelFromBundle(bundle);
    const chartTf = getChartTimeframeFromDom();
    const { education } = buildEducationForBundle(bundle, chartTf);
    const vmWithEd = attachEducationPanelToViewModel(vm, education);
    renderMarketStructureUiPage(vmWithEd);
    lastLoadedBundle = bundle;
    renderResearchChart(bundle, vmWithEd);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const vm = presentMarketStructureUiViewModel({
      surface: null,
      symbol,
      dataMode: "LIVE",
      loadStatus: "error",
      errorMessage: message,
    });
    renderMarketStructureUiPage(vm);
  }
}

function populateSymbolSelect(): void {
  const select = document.getElementById("symbol-select") as HTMLSelectElement | null;
  if (!select || select.options.length > 0) {
    return;
  }
  for (const sym of DEFAULT_WATCHLIST_SYMBOLS) {
    const opt = document.createElement("option");
    opt.value = sym;
    opt.textContent = sym;
    select.appendChild(opt);
  }
}

let uiBound = false;

function bindUi(): void {
  if (uiBound) {
    return;
  }
  uiBound = true;
  populateSymbolSelect();
  document.getElementById("msl-refresh")?.addEventListener("click", () => {
    void loadAndRenderMarketStructureUi({ forceRefresh: true });
  });
  document.getElementById("data-source")?.addEventListener("change", () => {
    surfaceCache.clear();
    void loadAndRenderMarketStructureUi({ forceRefresh: true });
  });
  document.getElementById("symbol-select")?.addEventListener("change", () => {
    void loadAndRenderMarketStructureUi({ forceRefresh: true });
  });
  document.getElementById("replay-relations-toggle")?.addEventListener("change", () => {
    void loadAndRenderMarketStructureUi({ forceRefresh: true });
  });
  for (const id of [
    "chart-timeframe",
    "msl-education-mode",
    "msl-vis-structure",
    "msl-vis-internal",
    "msl-vis-protected",
    "msl-vis-break",
    "msl-vis-liquidity",
    "msl-vis-events",
    "msl-vis-mss",
    "msl-vis-htf",
    "msl-edu-annotations",
    "msl-edu-ann-structure",
    "msl-edu-ann-scenarios",
    "msl-edu-ann-watch",
    "msl-edu-ann-htf-ltf",
    "msl-edu-ann-location",
    "msl-edu-ann-review",
    "msl-edu-ann-timeline",
    "msl-edu-structure-overlay",
    "msl-edu-major-structure",
    "msl-edu-elliott-fib",
    "msl-edu-ef-fib",
    "msl-edu-ef-elliott",
    "msl-edu-ef-elliott-labels",
    "msl-edu-ef-fib-levels",
    "msl-edu-ef-fib-0236",
    "msl-edu-ef-fib-0786",
    "msl-edu-ef-fib-1272",
    "msl-edu-ef-fib-1618",
    "msl-edu-ef-anchor",
    "msl-edu-ef-notes",
    "msl-edu-mtf-master",
    "msl-edu-mtf-htf",
    "msl-edu-mtf-ltf",
    "msl-edu-mtf-labels",
    "msl-edu-mtf-bos-choch",
    "msl-edu-mtf-protected",
    "msl-edu-mtf-major",
    "msl-edu-mtf-location",
    "msl-edu-mtf-scenario",
    "msl-edu-mtf-transition",
    "msl-edu-mtf-review",
    "msl-edu-mtf-planning",
    "msl-edu-mtf-fib",
    "msl-edu-mtf-elliott",
    "msl-edu-reading-mode",
    "msl-ui-mode-final-reading",
  ]) {
    document.getElementById(id)?.addEventListener("change", () => {
      if (lastLoadedBundle) {
        const vm = presentReadyViewModelFromBundle(lastLoadedBundle);
        const chartTf = getChartTimeframeFromDom();
        const { education } = buildEducationForBundle(lastLoadedBundle, chartTf);
        renderResearchChart(lastLoadedBundle, attachEducationPanelToViewModel(vm, education));
      }
    });
  }

  document.body.addEventListener("click", (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) {
      return;
    }
    const pivotAttr =
      target.closest("[data-goto-pivot]")?.getAttribute("data-goto-pivot") ??
      target.closest("[data-structure-pivot]")?.getAttribute("data-structure-pivot");
    if (pivotAttr) {
      const pivot = Number(pivotAttr);
      if (Number.isFinite(pivot)) {
        focusStructurePoint(pivot);
      }
      return;
    }
    const filterBtn = target.closest("[data-structure-filter]") as HTMLElement | null;
    if (filterBtn?.dataset.structureFilter) {
      const f = filterBtn.dataset.structureFilter as "ALL" | "SH" | "SL";
      setStructurePointsFilter(f);
      if (lastLoadedBundle) {
        const vm = presentMarketStructureUiViewModel({
          surface: lastLoadedBundle.surface,
          symbol: getSymbol(),
          dataMode: "LIVE",
          loadStatus: "ready",
          includeReplayRelations: isReplayRelationsEnabled(),
        });
        const chartTf = getChartTimeframeFromDom();
        const { education } = buildEducationForBundle(lastLoadedBundle, chartTf);
        renderStructurePointsHost(attachEducationPanelToViewModel(vm, education));
      }
    }
  });

  subscribeStructurePointSelection(() => {
    /* row highlight handled in chart module */
  });

  bindEducationalUiMasterModes(() => {
    if (lastLoadedBundle) {
      const vm = presentReadyViewModelFromBundle(lastLoadedBundle);
      const chartTf = getChartTimeframeFromDom();
      const { education } = buildEducationForBundle(lastLoadedBundle, chartTf);
      renderResearchChart(lastLoadedBundle, attachEducationPanelToViewModel(vm, education));
    }
  });

  bindFinalReadingFlowPanelActions(() => {
    if (lastLoadedBundle) {
      const vm = presentReadyViewModelFromBundle(lastLoadedBundle);
      const chartTf = getChartTimeframeFromDom();
      const { education } = buildEducationForBundle(lastLoadedBundle, chartTf);
      renderResearchChart(lastLoadedBundle, attachEducationPanelToViewModel(vm, education));
    }
  });
}

if (typeof document !== "undefined") {
  bindUi();
  void loadAndRenderMarketStructureUi();
}
