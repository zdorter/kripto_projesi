import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildMarketStructure4hParityValidationReport,
  LIVE_UI_BINANCE_1H_LIMIT,
} from "../market-structure/market-structure-4h-parity-validation";
import {
  MARKET_STRUCTURE_4H_PARITY_VALIDATION_RULE_ID,
  MARKET_STRUCTURE_4H_PARITY_VALIDATION_SCHEMA_VERSION,
} from "../market-structure/market-structure-4h-parity-validation-types";
import {
  assertNoForbidden4hParityValidationKeys,
  assertNoForbidden4hParityValidationTokens,
} from "../market-structure/market-structure-4h-parity-validation-forbidden";
import {
  loadBtcusdt1hResearchFrozenDatasetV1,
  loadBtcusdt4hNativeResearchFrozenDatasetV1,
} from "../historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../historical-frozen-ohlcv-dataset-hash";
import { deriveHtfCandlesFromLtf } from "../market-structure/market-structure-htf-derivation";
import { buildMarketStructureEducationalStructuralLevelOverlay } from "../market-structure/market-structure-educational-structural-level-overlay";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../market-structure/market-structure-descriptive-confluence-surface";

const SYMBOL = "BTCUSDT";
const E = 498;

describe("market-structure-4h-parity-validation (MSL-29)", () => {
  const ltf = loadBtcusdt1hResearchFrozenDatasetV1().candles;
  const native4h = loadBtcusdt4hNativeResearchFrozenDatasetV1().candles;

  function reportAtEval(evaluationBarIndex = E) {
    return buildMarketStructure4hParityValidationReport({
      symbol: SYMBOL,
      ltfCandles: ltf,
      native4hCandles: native4h,
      evaluationBarIndex,
      historyWindowSizes: [250, 500, 750, 1000],
    });
  }

  it("schema + ruleId + determinism", () => {
    const a = reportAtEval();
    assert.equal(a.schemaVersion, MARKET_STRUCTURE_4H_PARITY_VALIDATION_SCHEMA_VERSION);
    assert.equal(a.ruleId, MARKET_STRUCTURE_4H_PARITY_VALIDATION_RULE_ID);
    assert.deepEqual(a, reportAtEval());
  });

  it("frozen BTC 1H checksum unchanged", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(ltf),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("documents live UI data flow (500 x 1H, derived 4H)", () => {
    const r = reportAtEval();
    assert.equal(r.dataFlow.liveUiBinanceLimit, LIVE_UI_BINANCE_1H_LIMIT);
    assert.equal(r.dataFlow.liveUiHtfSourceTrack, "DERIVED_1H_4H");
    assert.equal(r.dataFlow.validationLtfBarsUsed, LIVE_UI_BINANCE_1H_LIMIT);
    assert.ok(r.dataFlow.validationDerived4hBarCount > 0);
    assert.equal(r.dataFlow.validationNative4hBarCount, native4h.length);
  });

  it("1H → 4H OHLC aggregation self-check", () => {
    const r = reportAtEval();
    assert.equal(r.aggregationSelfCheckPassed, true);
    const derived = deriveHtfCandlesFromLtf({
      ltfCandles: ltf.slice(0, 500),
      ltfTimeframeId: "1H",
      htfTimeframeId: "4H",
    });
    assert.ok(derived.candles.length >= 100);
  });

  it("UTC 4H boundaries documented", () => {
    assert.deepEqual(reportAtEval().utcBoundaryHoursChecked, [0, 4, 8, 12, 16, 20]);
  });

  it("native vs derived OHLC parity report attached", () => {
    const r = reportAtEval();
    assert.ok(r.nativeVsDerivedOhlcParity);
    assert.ok(r.nativeVsDerivedOhlcParity!.comparedCompleteBucketCount > 0);
  });

  it("history window comparison produces snapshots", () => {
    const r = reportAtEval();
    assert.ok(r.historyWindowComparison.length >= 3);
    for (const snap of r.historyWindowComparison) {
      assert.ok(snap.history1hBars >= 250);
      assert.ok(snap.derived4hBarCount > 0);
    }
  });

  it("evaluation boundary — pivots at or before E", () => {
    const r = reportAtEval();
    const sh = r.derivedVsNativeStructureAtEvaluation.derived4h?.latestSh;
    if (sh) {
      assert.ok(sh.barIndex <= r.dataFlow.validationClosedEvaluationBarIndex);
    }
  });

  it("forbidden trading vocabulary", () => {
    const r = reportAtEval();
    assert.doesNotThrow(() => assertNoForbidden4hParityValidationKeys(r));
    assert.doesNotThrow(() => assertNoForbidden4hParityValidationTokens(JSON.stringify(r)));
  });

  it("no fetch / detectSwings / trade engine in validation module", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-4h-parity-validation.ts"),
      "utf8"
    );
    assert.ok(!src.includes("fetch("));
    assert.ok(!src.includes("detectSwings"));
    assert.ok(!src.includes("production-wave-scanner"));
    assert.ok(!src.includes("trade-evaluation"));
    assert.ok(!src.includes("buildMarketStructureScenarioInterpretationContext"));
  });

  it("comparison table includes OHLC and structure rows", () => {
    const r = reportAtEval();
    assert.ok(r.comparisonTable.some((row) => row.field === "4H High"));
    assert.ok(r.comparisonTable.some((row) => row.field.includes("HTF High")));
  });

  it("HTF high/low source audit present", () => {
    const r = reportAtEval();
    assert.ok(r.htfHighLowSourceAudit.implementationSource.includes("MSL-27"));
  });

  it("MSL-16–28 outputs unchanged when validation runs", () => {
    const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
      timeframeInputs: [{ timeframeId: "1H", candles: ltf.slice(0, 500), evaluationBarIndex: 499 }],
      ltfTimeframeId: "1H",
      htfTimeframeId: "4H",
      htfSourceTrack: "DERIVED_1H_4H",
      horizonBars: 24,
      swingConfig: { leftBars: 2, rightBars: 2, atrPeriod: 14, minAtrMultiplier: 0.3 },
    });
    const before = buildMarketStructureEducationalStructuralLevelOverlay({
      symbol: SYMBOL,
      evaluationBarIndex: 499,
      evaluationPrice: ltf[499]!.close,
      evaluationTime: ltf[499]!.time,
      structureSurface: bundle.surface,
      chartOverlaySource: bundle.chartSource,
      scenarioInterpretation: null,
      scenarioTimeline: null,
      marketLocation: null,
      decisionContext: null,
      contextTransition: null,
      tradePlanning: null,
      structuralReview: null,
      structuralAlertCandidate: null,
      structuralNotification: null,
      educationalOhlcvWindow: null,
    });
    reportAtEval();
    const after = buildMarketStructureEducationalStructuralLevelOverlay({
      symbol: SYMBOL,
      evaluationBarIndex: 499,
      evaluationPrice: ltf[499]!.close,
      evaluationTime: ltf[499]!.time,
      structureSurface: bundle.surface,
      chartOverlaySource: bundle.chartSource,
      scenarioInterpretation: null,
      scenarioTimeline: null,
      marketLocation: null,
      decisionContext: null,
      contextTransition: null,
      tradePlanning: null,
      structuralReview: null,
      structuralAlertCandidate: null,
      structuralNotification: null,
      educationalOhlcvWindow: null,
    });
    assert.deepEqual(before, after);
  });

  it("TradingView note — no automatic TV fetch", () => {
    assert.ok(reportAtEval().tradingViewParityNote.includes("not fetched"));
  });
});
