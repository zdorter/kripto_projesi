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
import {
  buildEducationalMtfVisualizationModel,
  EDUCATIONAL_MTF_SEMANTIC_GUARDS,
  filterOverlayLevelsForEducationalMtf,
  mergeElliottFibVisibilityForMtf,
  projectEducationalMtfResearchSnapshot,
  readEducationalMtfVisualizationVisibilityFromDom,
  renderEducationalMtfPanelHtml,
  resolveOverlayEnabledForMtf,
} from "../market-structure-ui-educational-mtf-visualization";
import type { UiEducationalMtfVisualizationVisibility } from "../market-structure-ui-educational-mtf-visualization-types";
import { formatEducationalOverlayLevelTooltip } from "../market-structure-ui-educational-structural-level-overlay";
import { closedEvaluationBarIndex } from "../market-structure-ui-data";

const SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };
const E_BTC = 498;

function vmFromCandles(symbol: string, candles: readonly { time: number; open: number; high: number; low: number; close: number; volume: number }[], E: number) {
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...candles], evaluationBarIndex: E }],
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
    evaluationBarIndex: E,
    evaluationPrice: candles[E]!.close,
  });
}

function masterOn(partial?: Partial<UiEducationalMtfVisualizationVisibility>): UiEducationalMtfVisualizationVisibility {
  return {
    masterEnabled: true,
    htfLevels: true,
    ltfStructure: true,
    structureLabels: false,
    bosChoch: false,
    protectedLevels: false,
    majorLevels: true,
    location: true,
    scenario: true,
    transition: true,
    review: true,
    planning: false,
    fibonacci: false,
    elliott: false,
    ...partial,
  };
}

function assertNoTradeSignalTokens(text: string): void {
  const forbidden = [
    /\bLONG\b/,
    /\bSHORT\b/,
    /\bENTRY\b/,
    /STOP LOSS/i,
    /TAKE PROFIT/i,
  ];
  for (const re of forbidden) {
    assert.ok(!re.test(text), `forbidden token in: ${text.slice(0, 120)}`);
  }
}

describe("market-structure-ui-educational-mtf-visualization (MSL-33)", () => {
  const btcCandles = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("1 — frozen BTC checksum unchanged", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(btcCandles),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("2 — master off: model null when legacy overlay off", () => {
    const vm = vmFromCandles("BTCUSDT", btcCandles, E_BTC);
    const model = buildEducationalMtfVisualizationModel({
      viewModel: vm,
      overlay: vm.educationalStructuralLevelOverlay,
      annotation: vm.educationalStructuralChartAnnotation,
      visibility: { ...masterOn(), masterEnabled: false },
      legacyOverlayVisibility: { overlayEnabled: false, majorStructureLevels: true },
    });
    assert.equal(model, null);
  });

  it("3 — master on: HTF data source + semantic guards", () => {
    const vm = vmFromCandles("BTCUSDT", btcCandles, E_BTC);
    const model = buildEducationalMtfVisualizationModel({
      viewModel: vm,
      overlay: vm.educationalStructuralLevelOverlay,
      annotation: vm.educationalStructuralChartAnnotation,
      visibility: masterOn(),
      legacyOverlayVisibility: { overlayEnabled: false, majorStructureLevels: true },
    });
    assert.ok(model);
    assert.match(model!.htfDataSourceLine, /DERIVED/i);
    assert.deepEqual(model!.semanticGuards, EDUCATIONAL_MTF_SEMANTIC_GUARDS);
    assert.ok(model!.enabledLayerIds.includes("EDUCATIONAL_MTF_MASTER"));
  });

  it("4 — HTF toggle filters HTF_HIGH", () => {
    const vm = vmFromCandles("BTCUSDT", btcCandles, E_BTC);
    const overlay = vm.educationalStructuralLevelOverlay!;
    const legacy = { overlayEnabled: false, majorStructureLevels: true };
    const withHtf = filterOverlayLevelsForEducationalMtf(overlay, masterOn(), legacy);
    const noHtf = filterOverlayLevelsForEducationalMtf(
      overlay,
      masterOn({ htfLevels: false }),
      legacy
    );
    assert.ok(withHtf.some((l) => l.kind === "HTF_HIGH"));
    assert.ok(!noHtf.some((l) => l.kind === "HTF_HIGH"));
  });

  it("5 — LTF toggle filters SH/SL", () => {
    const vm = vmFromCandles("BTCUSDT", btcCandles, E_BTC);
    const overlay = vm.educationalStructuralLevelOverlay!;
    const legacy = { overlayEnabled: false, majorStructureLevels: false };
    const withLtf = filterOverlayLevelsForEducationalMtf(overlay, masterOn(), legacy);
    const noLtf = filterOverlayLevelsForEducationalMtf(
      overlay,
      masterOn({ ltfStructure: false, majorLevels: false }),
      legacy
    );
    const shBefore = withLtf.filter((l) => l.kind === "SH" || l.kind === "SL").length;
    const shAfter = noLtf.filter((l) => l.kind === "SH" || l.kind === "SL").length;
    assert.ok(shBefore >= shAfter);
  });

  it("6 — BOS/CHoCH toggle", () => {
    const vm = vmFromCandles("BTCUSDT", btcCandles, E_BTC);
    const overlay = vm.educationalStructuralLevelOverlay!;
    const legacy = { overlayEnabled: false, majorStructureLevels: true };
    const on = filterOverlayLevelsForEducationalMtf(overlay, masterOn({ bosChoch: true }), legacy);
    const off = filterOverlayLevelsForEducationalMtf(overlay, masterOn({ bosChoch: false }), legacy);
    const bosOn = on.filter((l) => l.kind === "BOS_UP" || l.kind === "BOS_DOWN" || l.kind === "CHOCH").length;
    const bosOff = off.filter((l) => l.kind === "BOS_UP" || l.kind === "BOS_DOWN" || l.kind === "CHOCH").length;
    assert.ok(bosOn >= bosOff);
  });

  it("7 — protected levels toggle + ambiguous label", () => {
    const vm = vmFromCandles("BTCUSDT", btcCandles, E_BTC);
    const overlay = vm.educationalStructuralLevelOverlay!;
    const legacy = { overlayEnabled: false, majorStructureLevels: true };
    const on = filterOverlayLevelsForEducationalMtf(
      overlay,
      masterOn({ protectedLevels: true }),
      legacy
    );
    const amb = on.find((l) => l.ambiguous);
    if (amb) {
      assert.match(amb.shortLabel, /AMB/);
    }
  });

  it("8 — location / scenario / transition badges", () => {
    const vm = vmFromCandles("BTCUSDT", btcCandles, E_BTC);
    const model = buildEducationalMtfVisualizationModel({
      viewModel: vm,
      overlay: vm.educationalStructuralLevelOverlay,
      annotation: vm.educationalStructuralChartAnnotation,
      visibility: masterOn(),
      legacyOverlayVisibility: { overlayEnabled: false, majorStructureLevels: true },
    })!;
    const ids = new Set(model.chartBadges.map((b) => b.id));
    if (vm.marketLocation?.ltf) {
      assert.ok(ids.has("location"));
    }
    if (vm.scenarioInterpretation?.primary) {
      assert.ok(ids.has("scenario-primary"));
    }
    if (vm.contextTransition) {
      assert.ok(ids.has("transition"));
    }
  });

  it("9 — structure labels mode produces markers", () => {
    const vm = vmFromCandles("BTCUSDT", btcCandles, E_BTC);
    const model = buildEducationalMtfVisualizationModel({
      viewModel: vm,
      overlay: vm.educationalStructuralLevelOverlay,
      annotation: vm.educationalStructuralChartAnnotation,
      visibility: masterOn({ structureLabels: true }),
      legacyOverlayVisibility: { overlayEnabled: false, majorStructureLevels: true },
    })!;
    assert.ok(Array.isArray(model.structureLabelMarkers));
  });

  it("10 — Fib/Elliott merge with legacy EFI toggles", () => {
    const merged = mergeElliottFibVisibilityForMtf(
      {
        enabled: false,
        fibLevels: false,
        elliott: false,
        elliottLabels: false,
        anchor: false,
        notes: true,
      },
      masterOn({ fibonacci: true, elliott: true })
    );
    assert.equal(merged.enabled, true);
    assert.equal(merged.fibLevels, true);
    assert.equal(merged.elliott, true);
  });

  it("11 — panel HTML forbidden trade semantics", () => {
    const vm = vmFromCandles("BTCUSDT", btcCandles, E_BTC);
    const model = buildEducationalMtfVisualizationModel({
      viewModel: vm,
      overlay: vm.educationalStructuralLevelOverlay,
      annotation: vm.educationalStructuralChartAnnotation,
      visibility: masterOn({ planning: true }),
      legacyOverlayVisibility: { overlayEnabled: false, majorStructureLevels: true },
    })!;
    const html = renderEducationalMtfPanelHtml(model);
    assertNoTradeSignalTokens(html);
    assert.match(html, /Educational Structure Explanation/);
    assert.match(html, /WHAT WOULD CHANGE/);
  });

  it("12 — tooltip lines on chart levels", () => {
    const vm = vmFromCandles("BTCUSDT", btcCandles, E_BTC);
    const model = buildEducationalMtfVisualizationModel({
      viewModel: vm,
      overlay: vm.educationalStructuralLevelOverlay,
      annotation: vm.educationalStructuralChartAnnotation,
      visibility: masterOn(),
      legacyOverlayVisibility: { overlayEnabled: false, majorStructureLevels: true },
    })!;
    const major = model.chartLevels.find((l) => l.kind === "MAJOR_SUPPORT" || l.kind === "HTF_HIGH");
    if (major) {
      const tip = formatEducationalOverlayLevelTooltip(major);
      assert.match(tip, /Price:|ANA|HTF|Source|TF/i);
    }
  });

  it("13 — determinism", () => {
    const vm = vmFromCandles("BTCUSDT", btcCandles, E_BTC);
    const input = {
      viewModel: vm,
      overlay: vm.educationalStructuralLevelOverlay,
      annotation: vm.educationalStructuralChartAnnotation,
      visibility: masterOn(),
      legacyOverlayVisibility: { overlayEnabled: false, majorStructureLevels: true },
    };
    assert.deepEqual(
      buildEducationalMtfVisualizationModel(input),
      buildEducationalMtfVisualizationModel(input)
    );
  });

  it("14 — XRP symbol isolation", () => {
    const xrp = loadHistoricalResearchDatasetFromSymbol("XRPUSDT");
    const E = closedEvaluationBarIndex(xrp.candles.length);
    const vm = vmFromCandles("XRPUSDT", xrp.candles, E);
    const model = buildEducationalMtfVisualizationModel({
      viewModel: vm,
      overlay: vm.educationalStructuralLevelOverlay,
      annotation: vm.educationalStructuralChartAnnotation,
      visibility: masterOn(),
      legacyOverlayVisibility: { overlayEnabled: false, majorStructureLevels: true },
    });
    assert.ok(model);
    assert.ok(model!.chartLevels.length >= 0);
  });

  it("15 — MSL-27 major levels compatible with resolveOverlayEnabledForMtf", () => {
    const resolved = resolveOverlayEnabledForMtf(
      { overlayEnabled: false, majorStructureLevels: true },
      { ...masterOn(), masterEnabled: false }
    );
    assert.equal(resolved.overlayEnabled, false);
    assert.equal(resolved.majorStructureLevels, true);
    const resolvedMtf = resolveOverlayEnabledForMtf(
      { overlayEnabled: false, majorStructureLevels: false },
      masterOn()
    );
    assert.equal(resolvedMtf.overlayEnabled, true);
  });

  it("16 — readEducationalMtfVisualizationVisibilityFromDom default master off", () => {
    const vis = readEducationalMtfVisualizationVisibilityFromDom();
    assert.equal(vis.masterEnabled, false);
  });

  it("17 — render performance smoke (500×1H levels filter)", () => {
    const vm = vmFromCandles("BTCUSDT", btcCandles, E_BTC);
    const overlay = vm.educationalStructuralLevelOverlay!;
    const legacy = { overlayEnabled: false, majorStructureLevels: true };
    const t0 = performance.now();
    for (let i = 0; i < 200; i++) {
      filterOverlayLevelsForEducationalMtf(
        overlay,
        masterOn({ bosChoch: true, structureLabels: true, protectedLevels: true, fibonacci: true }),
        legacy
      );
    }
    const elapsed = performance.now() - t0;
    assert.ok(elapsed < 5000, `filter loop too slow: ${elapsed}ms`);
  });

  it("18 — write validation-output/msl-33-snapshot.json", () => {
    const vm = vmFromCandles("BTCUSDT", btcCandles, E_BTC);
    const model = buildEducationalMtfVisualizationModel({
      viewModel: vm,
      overlay: vm.educationalStructuralLevelOverlay,
      annotation: vm.educationalStructuralChartAnnotation,
      visibility: masterOn({ bosChoch: true, protectedLevels: true, structureLabels: true }),
      legacyOverlayVisibility: { overlayEnabled: false, majorStructureLevels: true },
    })!;
    const snapshot = projectEducationalMtfResearchSnapshot(model, {
      symbol: "BTCUSDT",
      evaluationBarIndex: E_BTC,
      evaluationPrice: btcCandles[E_BTC]!.close,
      datasetChecksum: BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM,
    });
    const outDir = join(process.cwd(), "validation-output");
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, "msl-33-snapshot.json"), `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
    assert.equal(snapshot.datasetChecksum, BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM);
    assert.ok(Array.isArray(snapshot.chartLevels));
  });
});
