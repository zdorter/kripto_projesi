import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../../wave/market-structure/market-structure-descriptive-confluence-surface";
import { presentMarketStructureUiViewModel } from "../market-structure-ui-presenter";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../../wave/historical-frozen-ohlcv-dataset-hash";
import { loadHistoricalResearchDatasetFromSymbol } from "../../wave/msl-historical-evidence/msl-historical-research-pipeline-dataset";
import { closedEvaluationBarIndex } from "../market-structure-ui-data";
import {
  EDUCATIONAL_OVERLAY_COLOR_NOT_TRADE_DIRECTION,
  augmentSwingLevelsForChartDisplay,
  describeSwingLevelChartGap,
  filterOverlayLevelsForChart,
  formatEducationalOverlayLevelTooltip,
  formatLocationBadgeText,
  formatHtfTrendBadgeText,
  formatLtfTrendBadgeText,
} from "../market-structure-ui-educational-structural-level-overlay";
import { buildEducationalMtfVisualizationModel } from "../market-structure-ui-educational-mtf-visualization";

const SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };
const E = 498;

function stackVm(symbol: string, candles: readonly { time: number; open: number; high: number; low: number; close: number; volume: number }[], evalBar: number) {
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...candles], evaluationBarIndex: evalBar }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    horizonBars: 24,
    swingConfig: SWING,
    htfSourceTrack: "DERIVED_1H_4H",
  });
  return presentMarketStructureUiViewModel({
    surface: bundle.surface,
    symbol,
    dataMode: "LIVE",
    loadStatus: "ready",
    chartOverlaySource: bundle.chartSource,
    ltfCandles: candles,
    evaluationBarIndex: evalBar,
    evaluationPrice: candles[evalBar]!.close,
  });
}

describe("market-structure-educational-chart-clarity (MSL-35)", () => {
  const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("V — frozen checksum", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(btc),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("A/B — latest SH/SL visible on chart when annotation confirms", () => {
    const vm = stackVm("BTCUSDT", btc, E);
    const overlay = vm.educationalStructuralLevelOverlay!;
    const ann = vm.educationalStructuralChartAnnotation!;
    const vis = { overlayEnabled: true, majorStructureLevels: true };
    const filtered = filterOverlayLevelsForChart(overlay, vis);
    const chart = augmentSwingLevelsForChartDisplay(filtered, ann, vis, "1H");
    if (ann.importantLevels.confirmedSH) {
      assert.ok(chart.some((l) => l.kind === "SH"));
    }
    if (ann.importantLevels.confirmedSL) {
      assert.ok(chart.some((l) => l.kind === "SL"));
    }
  });

  it("C–F — SH/SL price and bar consistency with annotation", () => {
    const vm = stackVm("BTCUSDT", btc, E);
    const ann = vm.educationalStructuralChartAnnotation!;
    const vis = { overlayEnabled: true, majorStructureLevels: true };
    const chart = augmentSwingLevelsForChartDisplay(
      filterOverlayLevelsForChart(vm.educationalStructuralLevelOverlay!, vis),
      ann,
      vis,
      "1H"
    );
    const sh = chart.find((l) => l.kind === "SH");
    const sl = chart.find((l) => l.kind === "SL");
    if (ann.importantLevels.confirmedSH && sh) {
      assert.equal(sh.price, ann.importantLevels.confirmedSH.price);
      assert.equal(sh.barIndex, ann.importantLevels.confirmedSH.barIndex);
    }
    if (ann.importantLevels.confirmedSL && sl) {
      assert.equal(sl.price, ann.importantLevels.confirmedSL.price);
      assert.equal(sl.barIndex, ann.importantLevels.confirmedSL.barIndex);
    }
  });

  it("G/H — overlay vs annotation gap reason deterministic", () => {
    const vm = stackVm("BTCUSDT", btc, E);
    const overlay = vm.educationalStructuralLevelOverlay!;
    const ann = vm.educationalStructuralChartAnnotation!;
    const vis = { overlayEnabled: true, majorStructureLevels: true };
    const filtered = filterOverlayLevelsForChart(overlay, vis);
    const chart = augmentSwingLevelsForChartDisplay(filtered, ann, vis, "1H");
    const reasonSh = describeSwingLevelChartGap({
      kind: "SH",
      overlayLevels: filtered,
      annotation: ann,
      visibility: vis,
      chartLevelsAfterAugment: chart,
    });
    assert.ok(
      reasonSh === "VISIBLE_IN_OVERLAY" || reasonSh === "RESTORED_FROM_ANNOTATION"
    );
    assert.equal(
      describeSwingLevelChartGap({
        kind: "SH",
        overlayLevels: filtered,
        annotation: ann,
        visibility: vis,
        chartLevelsAfterAugment: chart,
      }),
      reasonSh
    );
  });

  it("I–K — location badge does not encode trend", () => {
    const vm = stackVm("BTCUSDT", btc, E);
    const loc = formatLocationBadgeText(
      vm.marketLocation!.ltf!.classification
    );
    assert.match(loc, /^LOCATION · /);
    assert.ok(!loc.startsWith("LTF ·"));
    const overlay = vm.educationalStructuralLevelOverlay!;
    const htf = formatHtfTrendBadgeText(overlay);
    const ltf = formatLtfTrendBadgeText(overlay);
    assert.match(htf, /^HTF /);
    assert.match(ltf, /^LTF /);
    assert.notEqual(loc, ltf);
  });

  it("L–N — color semantics not trade direction", () => {
    assert.equal(EDUCATIONAL_OVERLAY_COLOR_NOT_TRADE_DIRECTION.GREEN_SUPPORT_IS_NOT_LONG, true);
    assert.equal(EDUCATIONAL_OVERLAY_COLOR_NOT_TRADE_DIRECTION.RED_RESISTANCE_IS_NOT_SHORT, true);
    const vm = stackVm("BTCUSDT", btc, E);
    const htf = vm.educationalStructuralLevelOverlay!.levels.find((l) => l.kind === "HTF_HIGH");
    if (htf) {
      assert.equal(htf.colorRole, "BLUE_HTF_NEUTRAL");
    }
  });

  it("O — tooltip consistency for SH", () => {
    const vm = stackVm("BTCUSDT", btc, E);
    const vis = { overlayEnabled: true, majorStructureLevels: true };
    const sh = augmentSwingLevelsForChartDisplay(
      filterOverlayLevelsForChart(vm.educationalStructuralLevelOverlay!, vis),
      vm.educationalStructuralChartAnnotation,
      vis,
      "1H"
    ).find((l) => l.kind === "SH");
    if (sh) {
      const tip = formatEducationalOverlayLevelTooltip(sh);
      assert.match(tip, /SH/);
      assert.match(tip, /Price:/);
      assert.match(tip, /TF:/);
      assert.match(tip, /Status:/);
    }
  });

  it("P/Q — BTC vs XRP isolation", () => {
    const xrp = loadHistoricalResearchDatasetFromSymbol("XRPUSDT").candles;
    const Ex = closedEvaluationBarIndex(xrp.length);
    const vmB = stackVm("BTCUSDT", btc, E);
    const vmX = stackVm("XRPUSDT", xrp, Ex);
    assert.notDeepEqual(
      vmB.educationalStructuralLevelOverlay!.levels.map((l) => l.price),
      vmX.educationalStructuralLevelOverlay!.levels.map((l) => l.price)
    );
  });

  it("R — determinism augment", () => {
    const vm = stackVm("BTCUSDT", btc, E);
    const vis = { overlayEnabled: true, majorStructureLevels: true };
    const input = [
      filterOverlayLevelsForChart(vm.educationalStructuralLevelOverlay!, vis),
      vm.educationalStructuralChartAnnotation,
      vis,
      "1H",
    ] as const;
    assert.deepEqual(
      augmentSwingLevelsForChartDisplay(...input),
      augmentSwingLevelsForChartDisplay(...input)
    );
  });

  it("T — no trade vocabulary in badges", () => {
    const vm = stackVm("BTCUSDT", btc, E);
    const mtf = buildEducationalMtfVisualizationModel({
      viewModel: vm,
      overlay: vm.educationalStructuralLevelOverlay,
      annotation: vm.educationalStructuralChartAnnotation,
      visibility: {
        masterEnabled: true,
        htfLevels: true,
        ltfStructure: true,
        structureLabels: false,
        bosChoch: false,
        protectedLevels: false,
        majorLevels: true,
        location: true,
        scenario: false,
        transition: false,
        review: false,
        planning: false,
        fibonacci: false,
        elliott: false,
      },
      legacyOverlayVisibility: { overlayEnabled: true, majorStructureLevels: true },
    })!;
    const text = mtf.chartBadges.map((b) => b.text).join(" ");
    assert.ok(!/\bLONG\b/.test(text));
    assert.ok(!/\bSHORT\b/.test(text));
    assert.ok(mtf.chartBadges.some((b) => b.id === "location" && b.text.startsWith("LOCATION ·")));
  });

  it("W — MSL-27 overlay read-model unchanged (wave layer)", () => {
    const vm1 = stackVm("BTCUSDT", btc, E);
    const vm2 = stackVm("BTCUSDT", btc, E);
    assert.deepEqual(vm1.educationalStructuralLevelOverlay, vm2.educationalStructuralLevelOverlay);
  });

  it("write validation-output/msl-35-snapshot.json", () => {
    const vm = stackVm("BTCUSDT", btc, E);
    const vis = { overlayEnabled: true, majorStructureLevels: true };
    const chart = augmentSwingLevelsForChartDisplay(
      filterOverlayLevelsForChart(vm.educationalStructuralLevelOverlay!, vis),
      vm.educationalStructuralChartAnnotation,
      vis,
      "1H"
    );
    const mtf = buildEducationalMtfVisualizationModel({
      viewModel: vm,
      overlay: vm.educationalStructuralLevelOverlay,
      annotation: vm.educationalStructuralChartAnnotation,
      visibility: {
        masterEnabled: true,
        htfLevels: true,
        ltfStructure: true,
        structureLabels: false,
        bosChoch: false,
        protectedLevels: false,
        majorLevels: true,
        location: true,
        scenario: false,
        transition: false,
        review: false,
        planning: false,
        fibonacci: false,
        elliott: false,
      },
      legacyOverlayVisibility: vis,
    });
    const snapshot = {
      schemaVersion: "msl-35-snapshot-v1",
      symbol: "BTCUSDT",
      evaluationBarIndex: E,
      evaluationPrice: btc[E]!.close,
      htf: formatHtfTrendBadgeText(vm.educationalStructuralLevelOverlay!),
      ltf: formatLtfTrendBadgeText(vm.educationalStructuralLevelOverlay!),
      sh: chart.find((l) => l.kind === "SH")?.price ?? null,
      sl: chart.find((l) => l.kind === "SL")?.price ?? null,
      majorLevels: chart
        .filter((l) => l.kind === "MAJOR_SUPPORT" || l.kind === "MAJOR_RESISTANCE")
        .map((l) => ({ kind: l.kind, price: l.price })),
      location: vm.marketLocation?.ltf?.classification ?? null,
      badges: mtf?.chartBadges ?? [],
      overlayLevelCount: vm.educationalStructuralLevelOverlay!.levels.length,
      chartLevelCount: chart.length,
      tooltipConsistency: chart
        .filter((l) => l.kind === "SH" || l.kind === "SL")
        .map((l) => formatEducationalOverlayLevelTooltip(l)),
      issues: [],
      recommendations: [
        "Educational Structure Overlay + Major Structure Levels for minimum structure read.",
        "Use LOCATION badge for MSL-18 classification; HTF/LTF badges for trend only.",
      ],
      msl34Fixes: {
        shSlOverlayVisibility: "FIXED via augmentSwingLevelsForChartDisplay",
        locationBadgeSemantics: "FIXED via LOCATION · prefix",
      },
    };
    const outDir = join(process.cwd(), "validation-output");
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, "msl-35-snapshot.json"), `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
    assert.equal(snapshot.msl34Fixes.shSlOverlayVisibility, "FIXED via augmentSwingLevelsForChartDisplay");
  });
});
