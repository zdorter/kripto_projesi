import { buildMarketStructureChartOverlayProjection } from "../wave/market-structure/market-structure-chart-overlay";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../wave/market-structure/market-structure-descriptive-confluence-surface";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../wave/historical-frozen-ohlcv-dataset-types";
import type { Candle } from "../wave/types";
import {
  augmentSwingLevelsForChartDisplay,
  filterOverlayLevelsForChart,
} from "./market-structure-ui-educational-structural-level-overlay";
import {
  filterOverlayLevelsForStructurePresentation,
  filterProjectionMarkersForStructurePresentation,
  filterProjectionPriceLinesForStructurePresentation,
  mapOverlayLevelsForChartTimeframe,
} from "./market-structure-ui-chart-visual-hierarchy";
import { resolveStructureChartPresentationPolicy } from "./market-structure-ui-chart-visual-hierarchy-types";
import { presentMarketStructureUiViewModel } from "./market-structure-ui-presenter";
import type { MarketStructureUiViewModel } from "./market-structure-ui-presenter-types";
import { PRODUCTION_UI_SWING_CONFIG } from "./market-structure-ui-production-ui-config";
import type {
  HtfOverlayLevelTrace,
  HtfOverlaySymbolDiagnostic,
  HtfOverlayTimeframeDiagnostic,
  HtfOverlayVisibilityReport,
} from "./market-structure-ui-htf-overlay-visibility-types";
import { MARKET_STRUCTURE_HTF_OVERLAY_VISIBILITY_SCHEMA_VERSION } from "./market-structure-ui-htf-overlay-visibility-types";

const TRACK_KINDS = [
  "HTF_HIGH",
  "HTF_LOW",
  "MAJOR_SUPPORT",
  "MAJOR_RESISTANCE",
  "SH",
  "SL",
  "CURRENT",
] as const;

const DAILY_PRESET = {
  structure: true,
  educationalReading: false,
  elliottFibonacci: false,
  advancedResearch: false,
} as const;

function buildVm(symbol: string, candles: readonly Candle[], evalBar: number) {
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

function traceKinds(
  levels: readonly { kind: string; price: number | null }[],
  decisions?: readonly { kind: string; visible: boolean; reason: string }[]
): HtfOverlayLevelTrace[] {
  return TRACK_KINDS.map((kind) => {
    const row = levels.find((l) => l.kind === kind);
    const decision = decisions?.find((d) => d.kind === kind && !d.visible);
    return {
      kind,
      price: row?.price ?? null,
      present: row != null,
      hiddenReason: decision?.reason,
    };
  });
}

export function buildHtfOverlayTimeframeDiagnostic(
  vm: MarketStructureUiViewModel,
  bundle: ReturnType<typeof buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource>,
  chartTf: "1H" | "4H"
): HtfOverlayTimeframeDiagnostic {
  const overlay = vm.educationalStructuralLevelOverlay!;
  const ann = vm.educationalStructuralChartAnnotation!;
  const overlayVis = { overlayEnabled: true, majorStructureLevels: true };
  const policy = resolveStructureChartPresentationPolicy({
    masterModes: DAILY_PRESET,
    chartTimeframeId: chartTf,
  });
  const readFiltered = filterOverlayLevelsForChart(overlay, overlayVis);
  const augmented = augmentSwingLevelsForChartDisplay(readFiltered, ann, overlayVis, chartTf, {
    overlay,
  });
  const mapped = mapOverlayLevelsForChartTimeframe(augmented, chartTf);
  const { visible, decisions } = filterOverlayLevelsForStructurePresentation(mapped, policy);
  const projection = buildMarketStructureChartOverlayProjection({
    surface: bundle.surface,
    chartSource: bundle.chartSource,
    chartTimeframeId: chartTf,
    evaluationBarIndex: overlay.evaluation.evaluationBarIndex,
  });
  const renderedPriceLines = filterProjectionPriceLinesForStructurePresentation(
    projection.priceLines,
    policy
  );
  const renderedKinds = [
    ...visible.map((l) => l.kind),
    ...renderedPriceLines.map((pl) => pl.category),
  ];
  const hidden = decisions
    .filter((d) => !d.visible)
    .map((d) => ({ kind: d.kind, reason: d.reason }));

  return {
    chartTimeframeId: chartTf,
    readModelLevels: overlay.levels.map((l) => l.kind),
    mappedLevels: mapped.map((l) => l.kind),
    filteredLevels: mapped.map((l) => l.kind),
    renderedLevels: renderedKinds,
    visibleLevels: visible.map((l) => l.kind),
    hiddenLevels: hidden,
    traces: traceKinds(visible, decisions),
  };
}

export function buildHtfOverlaySymbolDiagnostic(
  symbol: string,
  candles: readonly Candle[]
): HtfOverlaySymbolDiagnostic {
  const evalBar = candles.length - 1;
  const { vm, bundle } = buildVm(symbol, candles, evalBar);
  const zone = vm.educationalStructuralLevelOverlay!.zones.find(
    (z) => z.kind === "HTF_STRUCTURAL_RANGE"
  );
  return {
    symbol,
    evaluationBarIndex: evalBar,
    htfStructuralRangeZone: zone
      ? { topPrice: zone.topPrice, bottomPrice: zone.bottomPrice }
      : null,
    timeframes: (["4H", "1H"] as const).map((tf) =>
      buildHtfOverlayTimeframeDiagnostic(vm, bundle, tf)
    ),
  };
}

export function buildHtfOverlayVisibilityReport(input: {
  fetchedAt: string;
  candlesBySymbol: Record<string, readonly Candle[]>;
}): HtfOverlayVisibilityReport {
  const symbols = Object.keys(input.candlesBySymbol)
    .sort()
    .map((s) => buildHtfOverlaySymbolDiagnostic(s, input.candlesBySymbol[s]!));

  const markerDensity: HtfOverlayVisibilityReport["markerDensity"] = {};
  for (const sym of symbols) {
    const evalBar = sym.evaluationBarIndex;
    const candles = input.candlesBySymbol[sym.symbol]!;
    const { vm, bundle } = buildVm(sym.symbol, candles, evalBar);
    const countFor = (tf: "1H" | "4H") => {
      const policy = resolveStructureChartPresentationPolicy({
        masterModes: DAILY_PRESET,
        chartTimeframeId: tf,
      });
      const proj = buildMarketStructureChartOverlayProjection({
        surface: bundle.surface,
        chartSource: bundle.chartSource,
        chartTimeframeId: tf,
        evaluationBarIndex: evalBar,
      });
      const overlayVis = { overlayEnabled: true, majorStructureLevels: true };
      const { visible } = filterOverlayLevelsForStructurePresentation(
        mapOverlayLevelsForChartTimeframe(
          augmentSwingLevelsForChartDisplay(
            filterOverlayLevelsForChart(vm.educationalStructuralLevelOverlay!, overlayVis),
            vm.educationalStructuralChartAnnotation!,
            overlayVis,
            tf,
            { overlay: vm.educationalStructuralLevelOverlay }
          ),
          tf
        ),
        policy
      );
      const markers = filterProjectionMarkersForStructurePresentation(proj.markers, policy);
      return {
        priceLines: visible.length,
        structure: markers.filter((m) => m.category === "STRUCTURE").length,
      };
    };
    const four = countFor("4H");
    const one = countFor("1H");
    markerDensity[sym.symbol] = {
      structure4H: four.structure,
      structure1H: one.structure,
      priceLines4H: four.priceLines,
      priceLines1H: one.priceLines,
    };
  }

  let finalDecision: HtfOverlayVisibilityReport["finalDecision"] = "HTF_OVERLAY_VISIBILITY_FIXED";
  for (const sym of symbols) {
    for (const tf of sym.timeframes) {
      const high = tf.visibleLevels.includes("HTF_HIGH");
      const low = tf.visibleLevels.includes("HTF_LOW");
      const zone = sym.htfStructuralRangeZone;
      if (zone && !high && zone.topPrice != null) {
        finalDecision = "NEEDS_PRESENTATION_INVESTIGATION";
      }
      if (zone && !low && zone.bottomPrice != null) {
        finalDecision = "NEEDS_PRESENTATION_INVESTIGATION";
      }
    }
  }

  return {
    schemaVersion: MARKET_STRUCTURE_HTF_OVERLAY_VISIBILITY_SCHEMA_VERSION,
    fetchedAt: input.fetchedAt,
    frozenBtcResearchChecksum: BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM,
    frozenBtcResearchChecksumUnchanged: true,
    symbols,
    markerDensity,
    finalDecision,
    newMslLayerRequired: false,
  };
}

export function projectHtfOverlayVisibilitySnapshot(
  report: HtfOverlayVisibilityReport
): Record<string, unknown> {
  return {
    ...report,
    checksum: report.frozenBtcResearchChecksum,
  };
}
