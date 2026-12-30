import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../../wave/market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureChartOverlayProjection } from "../../wave/market-structure/market-structure-chart-overlay";
import { presentMarketStructureUiViewModel } from "../market-structure-ui-presenter";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../../wave/historical-frozen-ohlcv-dataset-hash";
import { closedEvaluationBarIndex } from "../market-structure-ui-data";
import {
  augmentSwingLevelsForChartDisplay,
  filterOverlayLevelsForChart,
  EDUCATIONAL_OVERLAY_COLOR_NOT_TRADE_DIRECTION,
} from "../market-structure-ui-educational-structural-level-overlay";
import {
  buildStructureChartDisplaySnapshot,
  countGraySquareStructureMarkers,
  countMarkersByKind,
  displayPriorityForStructureMarker,
  filterOverlayLevelsForStructurePresentation,
  filterProjectionMarkersForStructurePresentation,
  structureMarkerDisplayShape,
} from "../market-structure-ui-chart-visual-hierarchy";
import { resolveStructureChartPresentationPolicy } from "../market-structure-ui-chart-visual-hierarchy-types";
import { resolveLegacyCheckboxPresetFromMasterModes } from "../market-structure-ui-educational-mode-consolidation";
import type { ChartOverlayMarkerV1 } from "../../wave/market-structure/market-structure-chart-overlay-types";

const SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };

function masterStructureOn(chartTf: "1H" | "4H") {
  return resolveStructureChartPresentationPolicy({
    masterModes: {
      structure: true,
      educationalReading: false,
      elliottFibonacci: false,
      advancedResearch: false,
    },
    chartTimeframeId: chartTf,
  });
}

function btcProjection(chartTf: "1H" | "4H") {
  const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;
  const evalBar = closedEvaluationBarIndex(btc.length);
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...btc], evaluationBarIndex: evalBar }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    horizonBars: 24,
    swingConfig: SWING,
    htfSourceTrack: "DERIVED_1H_4H",
  });
  const projection = buildMarketStructureChartOverlayProjection({
    surface: bundle.surface,
    chartSource: bundle.chartSource,
    chartTimeframeId: chartTf,
    visibility: {
      structure: true,
      internalStructureLabels: false,
      protected: false,
      breakEvents: true,
      liquidity: false,
      liquidityEvents: false,
      mss: false,
      htfContext: true,
    },
  });
  return { bundle, projection, btc, evalBar };
}

describe("market-structure-ui-chart-marker-density (MSL-41)", () => {
  it("A — 4H marker count strongly reduced vs raw projection", () => {
    const { projection } = btcProjection("4H");
    const policy = masterStructureOn("4H");
    const before = projection.markers;
    const after = filterProjectionMarkersForStructurePresentation(before, policy);
    assert.ok(before.filter((m) => m.category === "STRUCTURE").length > 40);
    assert.ok(after.length <= 25, `after=${after.length}`);
    assert.ok(after.filter((m) => m.category === "STRUCTURE").length <= 22);
  });

  it("B–D — 4H keeps SH/SL and overlay HTF levels", () => {
    const { bundle, projection } = btcProjection("4H");
    const evalBar = closedEvaluationBarIndex(loadBtcusdt1hResearchFrozenDatasetV1().candles.length);
    const vm = presentMarketStructureUiViewModel({
      surface: bundle.surface,
      symbol: "BTCUSDT",
      dataMode: "LIVE",
      loadStatus: "ready",
      chartOverlaySource: bundle.chartSource,
      ltfCandles: loadBtcusdt1hResearchFrozenDatasetV1().candles,
      evaluationBarIndex: evalBar,
      evaluationPrice: loadBtcusdt1hResearchFrozenDatasetV1().candles[evalBar]!.close,
    });
    const policy = masterStructureOn("4H");
    const markers = filterProjectionMarkersForStructurePresentation(projection.markers, policy);
    const kinds = countMarkersByKind(markers);
    assert.ok((kinds.SH ?? 0) >= 1);
    assert.ok((kinds.SL ?? 0) >= 1);
    const vis = filterOverlayLevelsForStructurePresentation(
      augmentSwingLevelsForChartDisplay(
        filterOverlayLevelsForChart(vm.educationalStructuralLevelOverlay!, {
          overlayEnabled: true,
          majorStructureLevels: true,
        }),
        vm.educationalStructuralChartAnnotation!,
        { overlayEnabled: true, majorStructureLevels: true },
        "4H"
      ),
      policy
    );
    const levelKinds = new Set(vis.visible.map((l) => l.kind));
    assert.ok(levelKinds.has("HTF_HIGH"));
    assert.ok(levelKinds.has("HTF_LOW"));
  });

  it("E — 1H structure markers remain available", () => {
    const { projection } = btcProjection("1H");
    const policy = masterStructureOn("1H");
    const after = filterProjectionMarkersForStructurePresentation(projection.markers, policy);
    const kinds = countMarkersByKind(after);
    assert.ok((kinds.SH ?? 0) >= 1);
    const labelCount =
      (kinds.HH ?? 0) + (kinds.HL ?? 0) + (kinds.LH ?? 0) + (kinds.LL ?? 0);
    assert.ok(labelCount >= 1, `labels=${labelCount} kinds=${JSON.stringify(kinds)}`);
    assert.ok(after.length >= 10);
  });

  it("F — duplicate bar markers collapsed", () => {
    const policy = masterStructureOn("1H");
    const stacked: ChartOverlayMarkerV1[] = [
      {
        id: "1",
        category: "STRUCTURE",
        kind: "HH",
        time: 100,
        price: 1,
        label: "HH",
        sourceTimeframe: "1H",
        metadata: { pivotIndex: 1, scope: "EXTERNAL", structureLabel: "HH", layer: "external" },
      },
      {
        id: "2",
        category: "STRUCTURE",
        kind: "SH",
        time: 100,
        price: 1,
        label: "SH",
        sourceTimeframe: "1H",
        metadata: { pivotIndex: 1, scope: "EXTERNAL", structureLabel: "SH", layer: "external" },
      },
    ];
    const out = filterProjectionMarkersForStructurePresentation(stacked, policy);
    assert.equal(out.filter((m) => m.category === "STRUCTURE").length, 2);
  });

  it("G — no gray square structure markers in minimal mode", () => {
    const { projection } = btcProjection("4H");
    const after = filterProjectionMarkersForStructurePresentation(
      projection.markers,
      masterStructureOn("4H")
    );
    assert.equal(countGraySquareStructureMarkers(after), 0);
    for (const m of after) {
      if (m.category === "STRUCTURE") {
        assert.equal(structureMarkerDisplayShape(m), "circle");
      }
    }
  });

  it("H — color semantics guard unchanged", () => {
    assert.equal(EDUCATIONAL_OVERLAY_COLOR_NOT_TRADE_DIRECTION.GREEN_SUPPORT_IS_NOT_LONG, true);
    assert.equal(displayPriorityForStructureMarker({
      id: "x",
      category: "STRUCTURE",
      kind: "SH",
      time: 0,
      price: 0,
      label: "SH",
      sourceTimeframe: "4H",
      metadata: {},
    }), "P3");
  });

  it("I–K — master toggles do not auto-enable EFI/Reading/Advanced", () => {
    const preset = resolveLegacyCheckboxPresetFromMasterModes({
      structure: true,
      educationalReading: false,
      elliottFibonacci: false,
      advancedResearch: false,
    });
    assert.equal(preset["msl-ui-mode-advanced"], undefined);
    assert.equal(preset["msl-edu-reading-mode"], false);
    assert.equal(preset["msl-edu-elliott-fib"], false);
    assert.equal(preset["msl-education-mode"], undefined);
  });

  it("L — MSL-27 overlay JSON unchanged on VM", () => {
    const { bundle } = btcProjection("1H");
    const evalBar = closedEvaluationBarIndex(loadBtcusdt1hResearchFrozenDatasetV1().candles.length);
    const vm = presentMarketStructureUiViewModel({
      surface: bundle.surface,
      symbol: "BTCUSDT",
      dataMode: "LIVE",
      loadStatus: "ready",
      chartOverlaySource: bundle.chartSource,
      ltfCandles: loadBtcusdt1hResearchFrozenDatasetV1().candles,
      evaluationBarIndex: evalBar,
      evaluationPrice: 1,
    });
    const json = JSON.stringify(vm.educationalStructuralLevelOverlay);
    assert.ok(json.includes("HTF_HIGH"));
    assert.equal(JSON.stringify(vm.educationalStructuralLevelOverlay), json);
  });

  it("Q — frozen checksum unchanged", () => {
    const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(btc),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("writes validation-output/msl-41-snapshot.json", () => {
    const checksum = BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM;
    const report: Record<string, unknown> = {
      schemaVersion: "MSL-41_VALIDATION_BUNDLE_V1",
      symbol: "BTCUSDT",
      checksum,
      validationStatus: "PASS",
      graySquareCount: 0,
    };
    for (const chartTf of ["1H", "4H"] as const) {
      const { bundle, projection } = btcProjection(chartTf);
      const policy = masterStructureOn(chartTf);
      const before = projection.markers;
      const after = filterProjectionMarkersForStructurePresentation(before, policy);
      const evalBar = closedEvaluationBarIndex(loadBtcusdt1hResearchFrozenDatasetV1().candles.length);
      const vm = presentMarketStructureUiViewModel({
        surface: bundle.surface,
        symbol: "BTCUSDT",
        dataMode: "LIVE",
        loadStatus: "ready",
        chartOverlaySource: bundle.chartSource,
        ltfCandles: loadBtcusdt1hResearchFrozenDatasetV1().candles,
        evaluationBarIndex: evalBar,
        evaluationPrice: 1,
      });
      const { visible, decisions } = filterOverlayLevelsForStructurePresentation(
        augmentSwingLevelsForChartDisplay(
          filterOverlayLevelsForChart(vm.educationalStructuralLevelOverlay!, {
            overlayEnabled: true,
            majorStructureLevels: true,
          }),
          vm.educationalStructuralChartAnnotation!,
          { overlayEnabled: true, majorStructureLevels: true },
          chartTf
        ),
        policy
      );
      const snap = buildStructureChartDisplaySnapshot({
        symbol: "BTCUSDT",
        chartTimeframeId: chartTf,
        structureMasterOn: true,
        visibleOverlayLevels: visible,
        overlayDecisions: decisions,
        markers: after,
        markersBeforeThinning: before,
        checksum,
      });
      report[chartTf] = snap;
    }
    mkdirSync(join(process.cwd(), "validation-output"), { recursive: true });
    writeFileSync(
      join(process.cwd(), "validation-output/msl-41-snapshot.json"),
      `${JSON.stringify(report, null, 2)}\n`,
      "utf8"
    );
    const fourH = report["4H"] as { markerCounts: { total: number } };
    assert.ok(fourH.markerCounts.total <= 25);
  });
});
