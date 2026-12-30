import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildMarketStructureEducationalElliottFibonacciContext } from "../market-structure/market-structure-educational-elliott-fibonacci-context";
import {
  MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_FIBONACCI_CONTEXT_RULE_ID,
  MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_FIBONACCI_CONTEXT_SCHEMA_VERSION,
} from "../market-structure/market-structure-educational-elliott-fibonacci-context-types";
import {
  assertNoForbiddenEducationalElliottFibonacciContextKeys,
  assertNoForbiddenEducationalElliottFibonacciContextTokens,
} from "../market-structure/market-structure-educational-elliott-fibonacci-context-forbidden";
import { buildMarketStructureEducationalStructuralChartAnnotation } from "../market-structure/market-structure-educational-structural-chart-annotation";
import { buildMarketStructureEducationalStructuralLevelOverlay } from "../market-structure/market-structure-educational-structural-level-overlay";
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
import { buildMarketStructureEducationalOhlcvWindow } from "../market-structure/market-structure-educational-ohlcv-window";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../historical-frozen-ohlcv-dataset-hash";
import {
  fibLevelsForChart,
  readEducationalElliottFibonacciVisibilityFromDom,
  renderEducationalElliottFibonacciPanelHtml,
} from "../../browser/market-structure-ui-educational-elliott-fibonacci-context";
import type { Candle } from "../types";

const SMALL_SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };
const E = 498;
const SYMBOL = "BTCUSDT";

function stackAt(candles: Candle[], evaluationBarIndex = E) {
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...candles], evaluationBarIndex }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    horizonBars: 24,
    swingConfig: SMALL_SWING,
    htfSourceTrack: "DERIVED_1H_4H",
  });
  const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
  const loc = buildMarketStructureMarketLocationContext({
    scenarioInterpretation: scenario,
    structureSurface: bundle.surface,
    evaluationPrice: candles[evaluationBarIndex]!.close,
    chartOverlaySource: bundle.chartSource,
  });
  const snap = projectScenarioTimelineSnapshot({
    interpretation: scenario,
    evaluationBarIndex,
  });
  const timeline = buildScenarioTimelineReadModel({ snapshots: [snap] });
  const decision = buildMarketStructureDecisionContext({
    scenarioInterpretation: scenario,
    scenarioTimeline: timeline,
    marketLocation: loc,
    structureSurface: bundle.surface,
  });
  const transition = buildMarketStructureContextTransition({
    previousDecisionContext: decision,
    currentDecisionContext: decision,
  });
  const planning = buildMarketStructureTradePlanningContext({ decisionContext: decision });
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
  const notification = buildMarketStructureStructuralNotificationContext({
    alertCandidate: alert,
    symbol: SYMBOL,
  });
  const window = buildMarketStructureEducationalOhlcvWindow({
    candles,
    evaluationBarIndex,
    symbol: SYMBOL,
  });
  const base = {
    symbol: SYMBOL,
    evaluationBarIndex,
    evaluationPrice: candles[evaluationBarIndex]!.close,
    evaluationTime: candles[evaluationBarIndex]!.time,
    structureSurface: bundle.surface,
    chartOverlaySource: bundle.chartSource,
    scenarioInterpretation: scenario,
    scenarioTimeline: timeline,
    marketLocation: loc,
    decisionContext: decision,
    contextTransition: transition,
    tradePlanning: planning,
    structuralReview: review,
    structuralAlertCandidate: alert,
    structuralNotification: notification,
    educationalOhlcvWindow: window,
  };
  const annotation = buildMarketStructureEducationalStructuralChartAnnotation(base);
  const overlay = buildMarketStructureEducationalStructuralLevelOverlay(base);
  return { base, annotation, overlay, scenario, window, decision };
}

function efiFromStack(candles: Candle[], evaluationBarIndex = E) {
  const s = stackAt(candles, evaluationBarIndex);
  return buildMarketStructureEducationalElliottFibonacciContext({
    ...s.base,
    educationalStructuralChartAnnotation: s.annotation,
    educationalStructuralLevelOverlay: s.overlay,
  });
}

describe("market-structure-educational-elliott-fibonacci-context (MSL-28)", () => {
  const candles = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("schema + ruleId + determinism", () => {
    const a = efiFromStack(candles);
    assert.equal(a.schemaVersion, MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_FIBONACCI_CONTEXT_SCHEMA_VERSION);
    assert.equal(a.ruleId, MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_FIBONACCI_CONTEXT_RULE_ID);
    assert.deepEqual(a, efiFromStack(candles));
  });

  it("frozen checksum", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(candles),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("prefix invariance at earlier evaluation bar", () => {
    const eEarly = E - 10;
    const full = efiFromStack(candles, E);
    const early = efiFromStack(candles, eEarly);
    assert.equal(early.evaluation.evaluationBarIndex, eEarly);
    assert.notDeepEqual(full.ltf.fibonacci.retracementLevels, early.ltf.fibonacci.retracementLevels);
    const earlyAgain = efiFromStack(candles.slice(0, E + 1), eEarly);
    assert.deepEqual(early.ltf.fibonacci.anchor, earlyAgain.ltf.fibonacci.anchor);
  });

  it("evaluation boundary — no bars beyond E in anchor", () => {
    const ctx = efiFromStack(candles);
    const anchor = ctx.ltf.fibonacci.anchor;
    if (anchor) {
      assert.ok(anchor.startBarIndex <= E);
      assert.ok(anchor.endBarIndex <= E);
    }
  });

  it("Fibonacci ratios present", () => {
    const fib = efiFromStack(candles).ltf.fibonacci;
    if (fib.retracementLevels.length) {
      const ratios = fib.retracementLevels.map((l) => l.ratio).sort((a, b) => a - b);
      assert.deepEqual(ratios, [0.236, 0.382, 0.5, 0.618, 0.786, 1]);
    }
  });

  it("anchor direction + retracement prices", () => {
    const fib = efiFromStack(candles).ltf.fibonacci;
    if (fib.anchor) {
      assert.ok(fib.anchor.direction === "UP" || fib.anchor.direction === "DOWN");
      for (const l of fib.retracementLevels) {
        assert.equal(l.status, "EDUCATIONAL_REFERENCE");
        assert.ok(Number.isFinite(l.price));
      }
    }
  });

  it("extension levels when anchor exists", () => {
    const fib = efiFromStack(candles).ltf.fibonacci;
    if (fib.anchor) {
      assert.ok(fib.extensionLevels.length >= 2);
    }
  });

  it("Elliott primary and alternative counts", () => {
    const elliott = efiFromStack(candles).ltf.elliott;
    assert.ok(elliott.counts.some((c) => c.countKind === "PRIMARY_POSSIBLE"));
    assert.ok(elliott.counts.some((c) => c.countKind === "ALTERNATIVE_POSSIBLE"));
    for (const w of elliott.counts.flatMap((c) => c.waves)) {
      assert.ok(w.label.includes("Possible"));
      assert.ok(w.confidenceStatus !== "DESCRIPTIVE" || w.status);
    }
  });

  it("HTF/LTF separation", () => {
    const ctx = efiFromStack(candles);
    assert.ok(ctx.ltf.timeframeId === "1H");
    assert.ok(ctx.htf?.timeframeId === "4H" || ctx.htf === null);
    assert.ok(
      ctx.ltf.elliott.htfLtfRelation === "ALIGNED" ||
        ctx.ltf.elliott.htfLtfRelation === "DIFFERENT" ||
        ctx.ltf.elliott.htfLtfRelation === "UNRESOLVED" ||
        ctx.ltf.elliott.htfLtfRelation === "NOT_AVAILABLE"
    );
  });

  it("structure overlaps descriptive only", () => {
    for (const o of efiFromStack(candles).ltf.fibonacci.structureOverlaps) {
      assert.ok(o.note.includes("overlaps") || o.note.includes("near"));
      assert.ok(!o.note.toLowerCase().includes("score"));
    }
  });

  it("forbidden vocabulary + no prediction flags", () => {
    const ctx = efiFromStack(candles);
    assert.doesNotThrow(() => assertNoForbiddenEducationalElliottFibonacciContextKeys(ctx));
    assert.doesNotThrow(() =>
      assertNoForbiddenEducationalElliottFibonacciContextTokens(JSON.stringify(ctx))
    );
    assert.equal(ctx.descriptiveOnly, true);
    assert.equal(ctx.noPrediction, true);
    assert.equal(ctx.noTradingSignal, true);
    const json = JSON.stringify(ctx);
    assert.ok(!json.includes('"LONG"'));
    assert.ok(!json.includes('"SHORT"'));
    assert.ok(!json.includes('"SCORE"'));
  });

  it("no upstream builder / fetch / detectSwings", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-educational-elliott-fibonacci-context.ts"),
      "utf8"
    );
    assert.ok(!src.includes("buildMarketStructureDecisionContext"));
    assert.ok(!src.includes("fetch("));
    assert.ok(!src.includes("detectSwings"));
  });

  it("MSL-16–27 compatibility — upstream JSON unchanged", () => {
    const s = stackAt(candles);
    const before = {
      scenario: JSON.stringify(s.scenario),
      window: JSON.stringify(s.window),
      overlay: JSON.stringify(s.overlay),
      decision: JSON.stringify(s.decision),
    };
    efiFromStack(candles);
    assert.equal(JSON.stringify(s.scenario), before.scenario);
    assert.equal(JSON.stringify(s.window), before.window);
    assert.equal(JSON.stringify(s.overlay), before.overlay);
    assert.equal(JSON.stringify(s.decision), before.decision);
  });

  it("browser presenter guard + toggle + panel", () => {
    const ui = readFileSync(
      join(process.cwd(), "src/browser/market-structure-ui-educational-elliott-fibonacci-context.ts"),
      "utf8"
    );
    assert.ok(!ui.includes("buildMarketStructureEducationalElliottFibonacciContext"));
    const ctx = efiFromStack(candles);
    const visOff = readEducationalElliottFibonacciVisibilityFromDom();
    assert.equal(visOff.enabled, false);
    const html = renderEducationalElliottFibonacciPanelHtml(ctx, {
      enabled: true,
      fibonacci: true,
      elliott: true,
      elliottLabels: true,
      fibonacciLevels: true,
      anchor: true,
      educationalNotes: true,
    });
    assert.ok(html.includes("EDUCATIONAL ELLIOTT / FIBONACCI"));
    assert.ok(fibLevelsForChart(ctx, { enabled: true, fibonacci: true, elliott: true, elliottLabels: true, fibonacciLevels: true, anchor: true, educationalNotes: true }).length >= 0);
  });

  it("educational invalidation is not trading stop", () => {
    const inv = efiFromStack(candles).ltf.elliott.educationalInvalidation;
    if (inv) {
      assert.equal(inv.educationalInvalidation, true);
      assert.ok(inv.description.includes("educational"));
    }
  });
});
