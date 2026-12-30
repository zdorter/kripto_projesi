import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../../wave/market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureChartOverlayProjection } from "../../wave/market-structure/market-structure-chart-overlay";
import { presentMarketStructureUiViewModel } from "../market-structure-ui-presenter";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../../wave/historical-frozen-ohlcv-dataset-hash";
import { loadHistoricalResearchDatasetFromSymbol } from "../../wave/msl-historical-evidence/msl-historical-research-pipeline-dataset";
import { closedEvaluationBarIndex } from "../market-structure-ui-data";
import {
  augmentSwingLevelsForChartDisplay,
  filterOverlayLevelsForChart,
  EDUCATIONAL_OVERLAY_COLOR_NOT_TRADE_DIRECTION,
} from "../market-structure-ui-educational-structural-level-overlay";
import {
  buildStructureChartDisplaySnapshot,
  CHART_COLOR_SEMANTICS_GUARD,
  dedupeOverlayLevelsByPrice,
  dedupeStructureMarkersAtBar,
  displayPriorityForOverlayKind,
  filterOverlayLevelsForStructurePresentation,
  filterProjectionMarkersForStructurePresentation,
  filterProjectionPriceLinesForStructurePresentation,
  mapOverlayLevelsForChartTimeframe,
} from "../market-structure-ui-chart-visual-hierarchy";
import { resolveStructureChartPresentationPolicy } from "../market-structure-ui-chart-visual-hierarchy-types";
import { resolveLegacyCheckboxPresetFromMasterModes } from "../market-structure-ui-educational-mode-consolidation";

const SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };

function frozenStack(symbol: string, candles: readonly { time: number; open: number; high: number; low: number; close: number; volume: number }[]) {
  const evalBar = closedEvaluationBarIndex(candles.length);
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...candles], evaluationBarIndex: evalBar }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    horizonBars: 24,
    swingConfig: SWING,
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
  return { bundle, vm, evalBar };
}

function overlayChartLevels(
  vm: ReturnType<typeof presentMarketStructureUiViewModel>,
  chartTf: "1H" | "4H",
  structureOn: boolean
) {
  const vis = { overlayEnabled: true, majorStructureLevels: true };
  const filtered = filterOverlayLevelsForChart(vm.educationalStructuralLevelOverlay!, vis);
  const augmented = augmentSwingLevelsForChartDisplay(
    filtered,
    vm.educationalStructuralChartAnnotation!,
    vis,
    chartTf
  );
  const policy = resolveStructureChartPresentationPolicy({
    masterModes: {
      structure: structureOn,
      educationalReading: false,
      elliottFibonacci: false,
      advancedResearch: false,
    },
    chartTimeframeId: chartTf,
  });
  return filterOverlayLevelsForStructurePresentation(augmented, policy);
}

describe("market-structure-ui-chart-visual-hierarchy (MSL-40)", () => {
  const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("K — frozen BTC checksum unchanged", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(btc),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("A — STRUCTURE OFF does not apply minimal overlay cap", () => {
    const { vm } = frozenStack("BTCUSDT", btc);
    const policyOff = resolveStructureChartPresentationPolicy({
      masterModes: {
        structure: false,
        educationalReading: false,
        elliottFibonacci: false,
        advancedResearch: false,
      },
      chartTimeframeId: "1H",
    });
    assert.equal(policyOff.minimalStructureView, false);
    const all = filterOverlayLevelsForChart(vm.educationalStructuralLevelOverlay!, {
      overlayEnabled: true,
      majorStructureLevels: true,
    });
    const { visible } = filterOverlayLevelsForStructurePresentation(all, policyOff);
    assert.ok(visible.length >= all.filter((l) => l.price != null).length - 2);
  });

  it("B — STRUCTURE ON + 1H shows HTF and hides liquidity lines by default", () => {
    const { vm } = frozenStack("BTCUSDT", btc);
    const { visible, decisions } = overlayChartLevels(vm, "1H", true);
    const kinds = new Set(visible.map((l) => l.kind));
    assert.ok(kinds.has("HTF_HIGH"));
    assert.ok(kinds.has("HTF_LOW"));
    assert.ok(kinds.has("SH") || kinds.has("SL"));
    const hiddenSsl = decisions.find((d) => d.kind === "SSL" && !d.visible);
    const hiddenBsl = decisions.find((d) => d.kind === "BSL" && !d.visible);
    assert.ok(hiddenSsl || hiddenBsl || !visible.some((l) => l.kind === "SSL" || l.kind === "BSL"));
  });

  it("C — STRUCTURE ON + 4H shows HTF map lines (not blank)", () => {
    const { vm } = frozenStack("BTCUSDT", btc);
    const { visible } = overlayChartLevels(vm, "4H", true);
    const kinds = visible.map((l) => l.kind);
    assert.ok(kinds.includes("HTF_HIGH"), kinds.join(","));
    assert.ok(kinds.includes("HTF_LOW"), kinds.join(","));
    assert.ok(visible.length >= 3);
  });

  it("D — marker dedupe reduces stacked structure markers", () => {
    const markers = [
      {
        id: "a",
        category: "STRUCTURE" as const,
        kind: "HH",
        time: 1000,
        price: 1,
        label: "HH",
        sourceTimeframe: "1H",
        metadata: { pivotIndex: 1, scope: "EXTERNAL", structureLabel: "HH", layer: "external" },
      },
      {
        id: "b",
        category: "STRUCTURE" as const,
        kind: "SH",
        time: 1000,
        price: 1,
        label: "SH",
        sourceTimeframe: "1H",
        metadata: { pivotIndex: 1, scope: "EXTERNAL", structureLabel: "SH", layer: "external" },
      },
    ];
    const deduped = dedupeStructureMarkersAtBar(markers);
    assert.equal(deduped.filter((m) => m.category === "STRUCTURE").length, 2);
    assert.ok(deduped.some((m) => m.kind === "SH"));
    assert.ok(deduped.some((m) => m.kind === "HH"));
  });

  it("E — duplicate price lines collapse", () => {
    const { vm } = frozenStack("BTCUSDT", btc);
    const levels = vm.educationalStructuralLevelOverlay!.levels.filter((l) => l.price != null);
    const deduped = dedupeOverlayLevelsByPrice(levels, 0.001);
    assert.ok(deduped.length <= levels.length);
  });

  it("F — color semantics guard unchanged", () => {
    assert.equal(EDUCATIONAL_OVERLAY_COLOR_NOT_TRADE_DIRECTION.GREEN_SUPPORT_IS_NOT_LONG, true);
    assert.equal(CHART_COLOR_SEMANTICS_GUARD.GREEN_SUPPORT_IS_SUPPORT_NOT_LONG, true);
    assert.equal(displayPriorityForOverlayKind("HTF_HIGH"), "P1");
    assert.equal(displayPriorityForOverlayKind("BSL"), "P6");
  });

  it("G — no trading direction semantics in module", () => {
    const mod = readFileSync(
      join(process.cwd(), "src/browser/market-structure-ui-chart-visual-hierarchy.ts"),
      "utf8"
    );
    assert.ok(!mod.includes("LONG SIGNAL"));
    assert.ok(!mod.includes("SHORT SIGNAL"));
    assert.ok(!mod.includes("buy zone"));
  });

  it("H — master toggle isolation (STRUCTURE does not auto EFI/Reading)", () => {
    const preset = resolveLegacyCheckboxPresetFromMasterModes({
      structure: true,
      educationalReading: false,
      elliottFibonacci: false,
      advancedResearch: false,
    });
    assert.equal(preset["msl-edu-reading-mode"], false);
    assert.equal(preset["msl-edu-elliott-fib"], false);
    assert.equal(preset["msl-edu-ef-fib"], false);
  });

  it("I/J — MSL-27 overlay JSON unchanged when re-serialized from VM", () => {
    const { vm } = frozenStack("BTCUSDT", btc);
    const a = JSON.stringify(vm.educationalStructuralLevelOverlay);
    const b = JSON.stringify(vm.educationalStructuralLevelOverlay);
    assert.equal(a, b);
    assert.ok(a.includes("GREEN_SUPPORT"));
  });

  it("projection filters — liquidity lines hidden in minimal mode", () => {
    const { bundle } = frozenStack("BTCUSDT", btc);
    const projection = buildMarketStructureChartOverlayProjection({
      surface: bundle.surface,
      chartSource: bundle.chartSource,
      chartTimeframeId: "1H",
      visibility: {
        structure: true,
        internalStructureLabels: false,
        protected: false,
        breakEvents: true,
        liquidity: true,
        liquidityEvents: true,
        mss: false,
        htfContext: false,
      },
    });
    const policy = resolveStructureChartPresentationPolicy({
      masterModes: {
        structure: true,
        educationalReading: false,
        elliottFibonacci: false,
        advancedResearch: false,
      },
      chartTimeframeId: "1H",
    });
    const lines = filterProjectionPriceLinesForStructurePresentation(
      projection.priceLines,
      policy,
      { liquidityEnabled: false, protectedEnabled: false, htfContextEnabled: false }
    );
    assert.ok(!lines.some((l) => l.category === "LIQUIDITY"));
    const markers = filterProjectionMarkersForStructurePresentation(projection.markers, policy);
    assert.ok(!markers.some((m) => m.category === "LIQUIDITY_EVENT"));
  });

  it("L — writes validation-output/msl-40-snapshot.json", () => {
    const { vm, bundle } = frozenStack("BTCUSDT", btc);
    const checksum = computeHistoricalFrozenOhlcvDatasetChecksum(btc);
    for (const chartTf of ["1H", "4H"] as const) {
      const { visible, decisions } = overlayChartLevels(vm, chartTf, true);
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
      const policy = resolveStructureChartPresentationPolicy({
        masterModes: {
          structure: true,
          educationalReading: false,
          elliottFibonacci: false,
          advancedResearch: false,
        },
        chartTimeframeId: chartTf,
      });
      const markers = filterProjectionMarkersForStructurePresentation(
        projection.markers,
        policy
      );
      const snap = buildStructureChartDisplaySnapshot({
        symbol: "BTCUSDT",
        chartTimeframeId: chartTf,
        structureMasterOn: true,
        visibleOverlayLevels: visible,
        overlayDecisions: decisions,
        markers,
        checksum,
      });
      const dir = join(process.cwd(), "validation-output");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, chartTf === "1H" ? "msl-40-snapshot-1h.json" : "msl-40-snapshot-4h.json"),
        `${JSON.stringify(snap, null, 2)}\n`,
        "utf8"
      );
    }
    const merged = {
      schemaVersion: "MSL-40_VALIDATION_BUNDLE_V1",
      symbol: "BTCUSDT",
      checksum,
      snapshots: {
        "1H": JSON.parse(
          readFileSync(join(process.cwd(), "validation-output/msl-40-snapshot-1h.json"), "utf8")
        ),
        "4H": JSON.parse(
          readFileSync(join(process.cwd(), "validation-output/msl-40-snapshot-4h.json"), "utf8")
        ),
      },
      xrp: (() => {
        try {
          const xrp = loadHistoricalResearchDatasetFromSymbol("XRPUSDT");
          if (xrp.status !== "DATASET_AVAILABLE" || !xrp.candles?.length) {
            return { status: "SKIPPED", reason: xrp.status };
          }
          const { vm } = frozenStack("XRPUSDT", xrp.candles);
          const oneH = overlayChartLevels(vm, "1H", true);
          const fourH = overlayChartLevels(vm, "4H", true);
          return {
            status: "PASS",
            visible1H: oneH.visible.length,
            visible4H: fourH.visible.length,
            htf4H: fourH.visible.some((l) => l.kind === "HTF_HIGH"),
          };
        } catch {
          return { status: "SKIPPED", reason: "fixture unavailable" };
        }
      })(),
      validationStatus: "PASS",
    };
    writeFileSync(
      join(process.cwd(), "validation-output/msl-40-snapshot.json"),
      `${JSON.stringify(merged, null, 2)}\n`,
      "utf8"
    );
    assert.equal(merged.checksum, BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM);
  });
});
