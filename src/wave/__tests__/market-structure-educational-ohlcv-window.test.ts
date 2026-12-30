import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildMarketStructureEducationalOhlcvWindow } from "../market-structure/market-structure-educational-ohlcv-window";
import {
  EDUCATIONAL_OHLCV_WINDOW_DEFAULT_SIZE,
  MARKET_STRUCTURE_EDUCATIONAL_OHLCV_WINDOW_RULE_ID,
  MARKET_STRUCTURE_EDUCATIONAL_OHLCV_WINDOW_SCHEMA_VERSION,
} from "../market-structure/market-structure-educational-ohlcv-window-types";
import {
  assertNoForbiddenEducationalOhlcvWindowKeys,
  assertNoForbiddenEducationalOhlcvWindowTokens,
} from "../market-structure/market-structure-educational-ohlcv-window-forbidden";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureScenarioInterpretationContext } from "../market-structure/market-structure-scenario-interpretation";
import { buildMarketStructureMarketLocationContext } from "../market-structure/market-structure-market-location";
import {
  buildScenarioTimelineReadModel,
  projectScenarioTimelineSnapshot,
} from "../market-structure/market-structure-scenario-timeline";
import { buildMarketStructureDecisionContext } from "../market-structure/market-structure-decision-context";
import { buildMarketStructureContextTransition } from "../market-structure/market-structure-context-transition";
import { buildMarketStructureTradePlanningContext } from "../market-structure/market-structure-trade-planning-context";
import { buildMarketStructureStructuralReviewContext } from "../market-structure/market-structure-structural-review-context";
import { buildMarketStructureStructuralAlertCandidateContext } from "../market-structure/market-structure-structural-alert-candidate-context";
import { buildMarketStructureStructuralNotificationContext } from "../market-structure/market-structure-structural-notification-context";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../historical-frozen-ohlcv-dataset-hash";
import type { Candle } from "../types";

const SMALL_SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };
const E = 498;
const SYMBOL = "BTCUSDT";

function windowAt(candles: Candle[], evaluationBarIndex: number, extra?: Parameters<typeof buildMarketStructureEducationalOhlcvWindow>[0]) {
  return buildMarketStructureEducationalOhlcvWindow({
    candles,
    evaluationBarIndex,
    windowSize: EDUCATIONAL_OHLCV_WINDOW_DEFAULT_SIZE,
    symbol: SYMBOL,
    timeframeId: "1H",
    ...extra,
  });
}

function bundleAt(candles: Candle[], evaluationBarIndex: number) {
  return buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...candles], evaluationBarIndex }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    horizonBars: 24,
    swingConfig: SMALL_SWING,
    htfSourceTrack: "DERIVED_1H_4H",
  });
}

describe("market-structure-educational-ohlcv-window (MSL-25)", () => {
  it("A — 50 candle window at evaluation", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const w = windowAt(candles, E);
    assert.equal(w.windowSizeReturned, 50);
    assert.equal(w.candles.length, 50);
  });

  it("B — oldest → newest order", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const w = windowAt(candles, E);
    for (let i = 1; i < w.candles.length; i++) {
      assert.ok(w.candles[i]!.time >= w.candles[i - 1]!.time);
      assert.ok(w.candles[i]!.candleIndex > w.candles[i - 1]!.candleIndex);
    }
    assert.equal(w.sortOrder, "OLDEST_TO_NEWEST");
  });

  it("C — no candle after evaluation bar", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const w = windowAt(candles, E);
    assert.ok(w.candles.every((c) => c.candleIndex <= E));
    assert.equal(w.candles[w.candles.length - 1]!.candleIndex, E);
  });

  it("D — window ends at evaluation (closed bar semantics)", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const w = windowAt(candles, E);
    assert.equal(w.evaluationBarIndex, E);
    assert.equal(w.lastCandleTime, candles[E]!.time);
  });

  it("E — OHLCV passthrough unchanged", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const w = windowAt(candles, E);
    for (const row of w.candles) {
      const src = candles[row.candleIndex]!;
      assert.equal(row.open, src.open);
      assert.equal(row.high, src.high);
      assert.equal(row.low, src.low);
      assert.equal(row.close, src.close);
      assert.equal(row.volume, src.volume);
      assert.equal(row.wickHigh, src.high);
      assert.equal(row.wickLow, src.low);
    }
  });

  it("F — fewer than 50 when insufficient history", () => {
    const candles = loadBtcusdt1hResearchFrozenDatasetV1().candles.slice(0, 30);
    const w = windowAt(candles, 29);
    assert.equal(w.windowSizeReturned, 30);
    assert.ok(w.unresolved.length > 0);
  });

  it("G — deterministic output", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const a = windowAt(candles, E);
    const b = windowAt(candles, E);
    assert.deepEqual(a, b);
  });

  it("H — prefix invariance", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const prefix = candles.slice(0, E + 1);
    const full = candles;
    const a = windowAt(prefix, E);
    const b = windowAt(full, E);
    assert.deepEqual(a, b);
  });

  it("I — empty input", () => {
    const w = windowAt([], 0);
    assert.equal(w.windowSizeReturned, 0);
    assert.ok(w.unresolved.some((u) => u.includes("No OHLCV")));
  });

  it("J — insufficient candles is not fatal", () => {
    const candles = loadBtcusdt1hResearchFrozenDatasetV1().candles.slice(0, 5);
    const w = windowAt(candles, 4);
    assert.equal(w.windowSizeReturned, 5);
    assert.ok(w.unresolved.length > 0);
  });

  it("K — wrong timeframe guard", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const w = windowAt(candles, E, { timeframeId: "4H" });
    assert.equal(w.windowSizeReturned, 0);
    assert.ok(w.unresolved.some((u) => u.includes("1H")));
  });

  it("L — future evaluation index rejected", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const w = windowAt(candles, candles.length);
    assert.equal(w.windowSizeReturned, 0);
    assert.ok(w.unresolved.some((u) => u.toLowerCase().includes("future")));
  });

  it("M — MSL-16 output unchanged", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(candles, E);
    const before = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    windowAt(candles, E);
    const after = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    assert.deepEqual(after, before);
  });

  it("N — MSL-17B timeline unchanged", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(candles, E);
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const snap = projectScenarioTimelineSnapshot({ interpretation: scenario, evaluationBarIndex: E });
    const before = buildScenarioTimelineReadModel({ snapshots: [snap] });
    windowAt(candles, E);
    const after = buildScenarioTimelineReadModel({ snapshots: [snap] });
    assert.deepEqual(after, before);
  });

  it("O — MSL-18 output unchanged", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(candles, E);
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const before = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: candles[E]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    windowAt(candles, E);
    const after = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: candles[E]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    assert.deepEqual(after, before);
  });

  it("P — MSL-19 output unchanged", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(candles, E);
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const loc = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: candles[E]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    const snap = projectScenarioTimelineSnapshot({ interpretation: scenario, evaluationBarIndex: E });
    const timeline = buildScenarioTimelineReadModel({ snapshots: [snap] });
    const before = buildMarketStructureDecisionContext({
      scenarioInterpretation: scenario,
      scenarioTimeline: timeline,
      marketLocation: loc,
      structureSurface: bundle.surface,
    });
    windowAt(candles, E);
    const after = buildMarketStructureDecisionContext({
      scenarioInterpretation: scenario,
      scenarioTimeline: timeline,
      marketLocation: loc,
      structureSurface: bundle.surface,
    });
    assert.deepEqual(after, before);
  });

  it("Q — MSL-20 output unchanged", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(candles, E);
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const loc = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: candles[E]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    const snap = projectScenarioTimelineSnapshot({ interpretation: scenario, evaluationBarIndex: E });
    const timeline = buildScenarioTimelineReadModel({ snapshots: [snap] });
    const decision = buildMarketStructureDecisionContext({
      scenarioInterpretation: scenario,
      scenarioTimeline: timeline,
      marketLocation: loc,
      structureSurface: bundle.surface,
    });
    const before = buildMarketStructureContextTransition({
      previousDecisionContext: decision,
      currentDecisionContext: decision,
    });
    windowAt(candles, E);
    const after = buildMarketStructureContextTransition({
      previousDecisionContext: decision,
      currentDecisionContext: decision,
    });
    assert.deepEqual(after, before);
  });

  it("R — MSL-21 output unchanged", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(candles, E);
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const loc = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: candles[E]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    const snap = projectScenarioTimelineSnapshot({ interpretation: scenario, evaluationBarIndex: E });
    const timeline = buildScenarioTimelineReadModel({ snapshots: [snap] });
    const decision = buildMarketStructureDecisionContext({
      scenarioInterpretation: scenario,
      scenarioTimeline: timeline,
      marketLocation: loc,
      structureSurface: bundle.surface,
    });
    const before = buildMarketStructureTradePlanningContext({ decisionContext: decision });
    windowAt(candles, E);
    const after = buildMarketStructureTradePlanningContext({ decisionContext: decision });
    assert.deepEqual(after, before);
  });

  it("S — MSL-22 output unchanged", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(candles, E);
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const loc = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: candles[E]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    const snap = projectScenarioTimelineSnapshot({ interpretation: scenario, evaluationBarIndex: E });
    const timeline = buildScenarioTimelineReadModel({ snapshots: [snap] });
    const decision = buildMarketStructureDecisionContext({
      scenarioInterpretation: scenario,
      scenarioTimeline: timeline,
      marketLocation: loc,
      structureSurface: bundle.surface,
    });
    const before = buildMarketStructureStructuralReviewContext({
      previousDecisionContext: decision,
      currentDecisionContext: decision,
    });
    windowAt(candles, E);
    const after = buildMarketStructureStructuralReviewContext({
      previousDecisionContext: decision,
      currentDecisionContext: decision,
    });
    assert.deepEqual(after, before);
  });

  it("T — MSL-23 output unchanged", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(candles, E);
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const loc = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: candles[E]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    const snap = projectScenarioTimelineSnapshot({ interpretation: scenario, evaluationBarIndex: E });
    const timeline = buildScenarioTimelineReadModel({ snapshots: [snap] });
    const decision = buildMarketStructureDecisionContext({
      scenarioInterpretation: scenario,
      scenarioTimeline: timeline,
      marketLocation: loc,
      structureSurface: bundle.surface,
    });
    const review = buildMarketStructureStructuralReviewContext({
      previousDecisionContext: decision,
      currentDecisionContext: decision,
    });
    const before = buildMarketStructureStructuralAlertCandidateContext({
      currentReviewContext: review,
      currentDecisionContext: decision,
      currentTimelineSnapshot: snap,
      symbol: SYMBOL,
    });
    windowAt(candles, E);
    const after = buildMarketStructureStructuralAlertCandidateContext({
      currentReviewContext: review,
      currentDecisionContext: decision,
      currentTimelineSnapshot: snap,
      symbol: SYMBOL,
    });
    assert.deepEqual(after, before);
  });

  it("U — MSL-24 output unchanged", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(candles, E);
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const loc = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: candles[E]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    const snap = projectScenarioTimelineSnapshot({ interpretation: scenario, evaluationBarIndex: E });
    const timeline = buildScenarioTimelineReadModel({ snapshots: [snap] });
    const decision = buildMarketStructureDecisionContext({
      scenarioInterpretation: scenario,
      scenarioTimeline: timeline,
      marketLocation: loc,
      structureSurface: bundle.surface,
    });
    const review = buildMarketStructureStructuralReviewContext({
      previousDecisionContext: decision,
      currentDecisionContext: decision,
    });
    const alert = buildMarketStructureStructuralAlertCandidateContext({
      currentReviewContext: review,
      currentDecisionContext: decision,
      currentTimelineSnapshot: snap,
      symbol: SYMBOL,
    });
    const before = buildMarketStructureStructuralNotificationContext({ alertCandidate: alert, symbol: SYMBOL });
    windowAt(candles, E);
    const after = buildMarketStructureStructuralNotificationContext({ alertCandidate: alert, symbol: SYMBOL });
    assert.deepEqual(after, before);
  });

  it("frozen checksum unchanged", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(loaded.candles),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("architecture guard — pure window builder", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-educational-ohlcv-window.ts"),
      "utf8"
    );
    assert.ok(!src.includes("fetch("));
    assert.ok(!src.includes("detectSwings"));
    assert.ok(!src.includes("buildMarketStructureDecisionContext"));
  });

  it("forbidden token guard", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const w = windowAt(candles, E);
    assert.doesNotThrow(() => assertNoForbiddenEducationalOhlcvWindowKeys(w));
    assert.doesNotThrow(() => assertNoForbiddenEducationalOhlcvWindowTokens(JSON.stringify(w)));
  });

  it("schema and rule id", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const w = windowAt(candles, E);
    assert.equal(w.schemaVersion, MARKET_STRUCTURE_EDUCATIONAL_OHLCV_WINDOW_SCHEMA_VERSION);
    assert.equal(w.ruleId, MARKET_STRUCTURE_EDUCATIONAL_OHLCV_WINDOW_RULE_ID);
  });

  it("structure point metadata passthrough", () => {
    const { candles } = loadBtcusdt1hResearchFrozenDatasetV1();
    const w = windowAt(candles, E, {
      structurePointTypeByBarIndex: { 490: "SH", 495: "SL" },
    });
    const sh = w.candles.find((c) => c.candleIndex === 490);
    const sl = w.candles.find((c) => c.candleIndex === 495);
    assert.equal(sh?.structurePointType, "SH");
    assert.equal(sl?.structurePointType, "SL");
  });
});
