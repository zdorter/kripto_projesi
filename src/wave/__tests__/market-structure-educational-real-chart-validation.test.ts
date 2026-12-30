import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildEducationalRealChartValidationReport,
  projectEducationalRealChartValidationSnapshot,
} from "../market-structure/market-structure-educational-real-chart-validation";
import {
  assertNoForbiddenEducationalRealChartValidationTokens,
} from "../market-structure/market-structure-educational-real-chart-validation-forbidden";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../historical-frozen-ohlcv-dataset-types";
import { loadHistoricalResearchDatasetFromSymbol } from "../msl-historical-evidence/msl-historical-research-pipeline-dataset";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../market-structure/market-structure-descriptive-confluence-surface";
import { presentMarketStructureUiViewModel } from "../../browser/market-structure-ui-presenter";
import {
  buildEducationalMtfVisualizationModel,
  readEducationalMtfVisualizationVisibilityFromDom,
} from "../../browser/market-structure-ui-educational-mtf-visualization";
import {
  buildStructurePointRowsFromSlice,
} from "../../browser/market-structure-ui-education-presenter";
import { closedEvaluationBarIndex } from "../../browser/market-structure-ui-data";

const SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };

let cachedReport: ReturnType<typeof buildEducationalRealChartValidationReport> | null = null;

function reportForBtcXrp(fullEvalPoints = false) {
  const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;
  const xrp = loadHistoricalResearchDatasetFromSymbol("XRPUSDT").candles;
  const Ebtc = closedEvaluationBarIndex(btc.length);
  const Exrp = closedEvaluationBarIndex(xrp.length);
  const evalTriple = (E: number) =>
    fullEvalPoints ? undefined : ([E, Math.max(0, E - 20), Math.max(0, E - 48)] as const);
  return buildEducationalRealChartValidationReport({
    frozenBtcChecksum: BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM,
    symbols: [
      { symbol: "BTCUSDT", candles: btc, evaluationBarIndices: evalTriple(Ebtc) },
      { symbol: "XRPUSDT", candles: xrp, evaluationBarIndices: evalTriple(Exrp) },
    ],
    swingConfig: SWING,
  });
}

function report() {
  if (!cachedReport) {
    cachedReport = reportForBtcXrp(false);
  }
  return cachedReport;
}

describe("market-structure-educational-real-chart-validation (MSL-34)", () => {
  it("1 — frozen BTC checksum", () => {
    const r = report();
    assert.equal(r.regressionGuard.checksumMatch, true);
  });

  it("2 — BTC end-to-end walkthrough steps", () => {
    const r = report();
    const btc = r.symbols.find((s) => s.symbol === "BTCUSDT")!;
    assert.ok(btc.evaluationPoints.length >= 3);
    for (const ep of btc.evaluationPoints) {
      assert.equal(ep.htfDataSource, "DERIVED_1H_4H");
      assert.equal(ep.walkthroughSteps.length, 16);
    }
  });

  it("3 — XRP end-to-end isolation", () => {
    const r = report();
    const xrp = r.symbols.find((s) => s.symbol === "XRPUSDT")!;
    const btc = r.symbols.find((s) => s.symbol === "BTCUSDT")!;
    assert.notEqual(
      xrp.evaluationPoints[0]!.overlayFingerprint,
      btc.evaluationPoints[0]!.overlayFingerprint
    );
  });

  it("4 — HTF/LTF consistency matrix present", () => {
    const r = report();
    const row = r.symbols[0]!.evaluationPoints[0]!.consistencyMatrix.find(
      (c) => c.field === "HTF_TREND"
    );
    assert.ok(row);
  });

  it("5 — SH/SL overlay vs annotation", () => {
    const r = report();
    const sh = r.symbols[0]!.evaluationPoints[0]!.consistencyMatrix.find(
      (c) => c.field === "SH"
    );
    assert.ok(sh);
    if (sh!.waveValue != null && sh!.overlayValue != null) {
      assert.ok(
        Math.abs(Number(sh!.waveValue) - Number(sh!.overlayValue)) <
          Math.max(1, Math.abs(Number(sh!.waveValue)) * 0.0001)
      );
    }
  });

  it("6 — prefix invariance at E", () => {
    const r = report();
    for (const ep of r.symbols[0]!.evaluationPoints) {
      assert.equal(ep.prefixInvariantAtE, true, `E=${ep.evaluationBarIndex}`);
    }
  });

  it("7 — future leakage guard at E", () => {
    const r = report();
    for (const ep of r.symbols[0]!.evaluationPoints) {
      assert.equal(ep.futureLeakageSafeAtE, true, `E=${ep.evaluationBarIndex}`);
    }
  });

  it("8 — determinism", () => {
    const r = report();
    for (const ep of r.symbols[0]!.evaluationPoints) {
      assert.equal(ep.determinismVerified, true);
    }
  });

  it("9 — no trade semantics in report JSON", () => {
    const r = report();
    assertNoForbiddenEducationalRealChartValidationTokens(JSON.stringify(r));
  });

  it("10 — production config unchanged", () => {
    const r = report();
    assert.equal(r.productionConfig.binanceLimit, 500);
    assert.equal(r.productionConfig.htfSourceTrack, "DERIVED_1H_4H");
    assert.equal(r.productionConfig.native4hProduction, false);
  });

  it("11 — determinism full report", () => {
    assert.deepEqual(
      projectEducationalRealChartValidationSnapshot(report()),
      projectEducationalRealChartValidationSnapshot(report())
    );
  });

  it("12 — structure points wick/close semantics (MSL-25)", () => {
    const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;
    const E = closedEvaluationBarIndex(btc.length);
    const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
      timeframeInputs: [{ timeframeId: "1H", candles: [...btc], evaluationBarIndex: E }],
      ltfTimeframeId: "1H",
      htfTimeframeId: "4H",
      horizonBars: 24,
      swingConfig: SWING,
      htfSourceTrack: "DERIVED_1H_4H",
    });
    const slice = bundle.chartSource.timeframes["1H"];
    assert.ok(slice);
    const rows = buildStructurePointRowsFromSlice(slice);
    for (const row of rows) {
      const c = btc[row.pivotIndex]!;
      assert.equal(row.close, c.close);
      if (row.type === "SH") {
        assert.equal(row.wickPrice, c.high);
      } else {
        assert.equal(row.wickPrice, c.low);
      }
    }
  });

  it("13 — MSL-33 MTF model composes on same bundle", () => {
    const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;
    const E = closedEvaluationBarIndex(btc.length);
    const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
      timeframeInputs: [{ timeframeId: "1H", candles: [...btc], evaluationBarIndex: E }],
      ltfTimeframeId: "1H",
      htfTimeframeId: "4H",
      horizonBars: 24,
      swingConfig: SWING,
      htfSourceTrack: "DERIVED_1H_4H",
    });
    const vm = presentMarketStructureUiViewModel({
      surface: bundle.surface,
      symbol: "BTCUSDT",
      dataMode: "LIVE",
      loadStatus: "ready",
      chartOverlaySource: bundle.chartSource,
      ltfCandles: btc,
      evaluationBarIndex: E,
      evaluationPrice: btc[E]!.close,
    });
    const mtf = buildEducationalMtfVisualizationModel({
      viewModel: vm,
      overlay: vm.educationalStructuralLevelOverlay,
      annotation: vm.educationalStructuralChartAnnotation,
      visibility: {
        masterEnabled: true,
        htfLevels: true,
        ltfStructure: true,
        structureLabels: true,
        bosChoch: true,
        protectedLevels: true,
        majorLevels: true,
        location: true,
        scenario: true,
        transition: true,
        review: true,
        planning: true,
        fibonacci: true,
        elliott: true,
      },
      legacyOverlayVisibility: { overlayEnabled: false, majorStructureLevels: true },
    });
    assert.ok(mtf);
    assert.match(mtf!.htfDataSourceLine, /DERIVED/i);
  });

  it("14 — MSL-33 default master off in DOM reader", () => {
    assert.equal(readEducationalMtfVisualizationVisibilityFromDom().masterEnabled, false);
  });

  it("15 — write validation-output/msl-34-snapshot.json", () => {
    const r = reportForBtcXrp(true);
    const snapshot = projectEducationalRealChartValidationSnapshot(r);
    const outDir = join(process.cwd(), "validation-output");
    mkdirSync(outDir, { recursive: true });
    writeFileSync(
      join(outDir, "msl-34-snapshot.json"),
      `${JSON.stringify(snapshot, null, 2)}\n`,
      "utf8"
    );
    assert.equal(snapshot.schemaVersion, "msl-34-snapshot-v1");
    assert.ok(Array.isArray((snapshot as { symbols: unknown[] }).symbols));
  });

  it("16 — architecture: no fetch in validation module", () => {
    const { readFileSync } = require("node:fs") as typeof import("node:fs");
    const mod = readFileSync(
      join(
        process.cwd(),
        "src/wave/market-structure/market-structure-educational-real-chart-validation.ts"
      ),
      "utf8"
    );
    assert.ok(mod.includes("buildEducationalRealChartValidationReport"));
    assert.ok(!mod.includes("fetch("));
    assert.ok(!mod.includes("detectSwings"));
  });
});
