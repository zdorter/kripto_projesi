import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildMarketStructureTradeDecisionReadinessContext,
} from "../market-structure/market-structure-trade-decision-readiness-context";
import {
  assertNoForbiddenTradeDecisionReadinessContextTokens,
} from "../market-structure/market-structure-trade-decision-readiness-context-forbidden";
import {
  MARKET_STRUCTURE_TRADE_DECISION_READINESS_CONTEXT_RULE_ID,
  MARKET_STRUCTURE_TRADE_DECISION_READINESS_CONTEXT_SCHEMA_VERSION,
} from "../market-structure/market-structure-trade-decision-readiness-context-types";
import { buildEducationalValidationStackWithTransition } from "../market-structure/market-structure-educational-real-chart-validation";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../historical-frozen-ohlcv-dataset-hash";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../market-structure/market-structure-descriptive-confluence-surface";
import { presentMarketStructureUiViewModel } from "../../browser/market-structure-ui-presenter";

const SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };
const E = 498;

function fullStack(symbol: string, candles: readonly { time: number; open: number; high: number; low: number; close: number; volume: number }[], evalBar: number) {
  const stack = buildEducationalValidationStackWithTransition(symbol, candles, evalBar, evalBar - 20, SWING);
  return buildMarketStructureTradeDecisionReadinessContext({
    symbol,
    evaluationBarIndex: evalBar,
    evaluationPrice: candles[evalBar]!.close,
    decisionContext: stack.decision,
    contextTransition: stack.transition,
    tradePlanningContext: stack.planning,
    structuralReviewContext: stack.review,
    structuralAlertCandidateContext: stack.alert,
    structuralNotificationContext: stack.notification,
    scenarioInterpretation: stack.scenario,
    scenarioTimeline: stack.timeline,
    marketLocation: stack.loc,
    structureSurface: stack.bundle.surface,
    educationalOhlcvWindow: stack.window,
    educationalStructuralChartAnnotation: stack.annotation,
    educationalStructuralLevelOverlay: stack.overlay,
    educationalElliottFibonacciContext: stack.elliottFib,
  });
}

describe("market-structure-trade-decision-readiness-context (MSL-38)", () => {
  const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("A schema + B ruleId", () => {
    const ctx = fullStack("BTCUSDT", btc, E);
    assert.equal(ctx.schemaVersion, MARKET_STRUCTURE_TRADE_DECISION_READINESS_CONTEXT_SCHEMA_VERSION);
    assert.equal(ctx.ruleId, MARKET_STRUCTURE_TRADE_DECISION_READINESS_CONTEXT_RULE_ID);
  });

  it("C deterministic output", () => {
    assert.deepEqual(fullStack("BTCUSDT", btc, E), fullStack("BTCUSDT", btc, E));
  });

  it("D–I readiness states are valid enums", () => {
    const ctx = fullStack("BTCUSDT", btc, E);
    assert.ok(
      [
        "INITIAL",
        "INSUFFICIENT_CONTEXT",
        "STRUCTURE_READABLE",
        "STRUCTURE_REQUIRES_REASSESSMENT",
        "CONTEXT_CONFLICT",
        "CONTEXT_UNRESOLVED",
      ].includes(ctx.readinessState)
    );
  });

  it("F readable structure metadata flags", () => {
    const ctx = fullStack("BTCUSDT", btc, E);
    assert.equal(ctx.descriptiveOnly, true);
    assert.equal(ctx.noSignal, true);
    assert.equal(ctx.noPrediction, true);
    assert.equal(ctx.noExecution, true);
    assert.equal(ctx.userDecisionRequired, true);
    assert.equal(ctx.structureReadableNotTradeReady, true);
  });

  it("J checklist has 20 items", () => {
    assert.equal(fullStack("BTCUSDT", btc, E).checklist.length, 20);
  });

  it("K reading sequence has 14 steps", () => {
    assert.equal(fullStack("BTCUSDT", btc, E).readingSequence.length, 14);
  });

  it("L protected ambiguity surfaces in warnings or checklist", () => {
    const ctx = fullStack("BTCUSDT", btc, E);
    const amb = ctx.checklist.filter((c) => c.status === "AMBIGUOUS");
    if (amb.length) {
      assert.ok(ctx.decisionContextWarnings.some((w) => w.code === "PROTECTED_LEVEL_AMBIGUOUS"));
    }
  });

  it("M primary/alternative checklist", () => {
    const ctx = fullStack("BTCUSDT", btc, E);
    assert.ok(ctx.checklist.some((c) => c.id === "primary"));
    assert.ok(ctx.checklist.some((c) => c.id === "alternative"));
  });

  it("N transition step present", () => {
    assert.ok(fullStack("BTCUSDT", btc, E).readingSequence.some((s) => s.stepId === "TRANSITION"));
  });

  it("O review integration", () => {
    const ctx = fullStack("BTCUSDT", btc, E);
    assert.ok(ctx.readingSequence.some((s) => s.stepId === "REASSESSMENT"));
  });

  it("P planning passthrough without recalculation", () => {
    const ctx = fullStack("BTCUSDT", btc, E);
    assert.ok(ctx.readingSequence.some((s) => s.stepId === "PLANNING_REFERENCE"));
  });

  it("Q location separate from trend in summary", () => {
    const ctx = fullStack("BTCUSDT", btc, E);
    const json = JSON.stringify(ctx);
    assert.ok(!/bullish location/i.test(json));
  });

  it("R Fib/Elliott supplementary", () => {
    const ctx = fullStack("BTCUSDT", btc, E);
    assert.match(ctx.supplementary.fibonacci, /SUPPLEMENTARY|NOT_AVAILABLE/);
    assert.match(ctx.supplementary.elliott, /SUPPLEMENTARY|NOT_AVAILABLE/);
  });

  it("S liquidity reference only", () => {
    assert.match(fullStack("BTCUSDT", btc, E).supplementary.liquidity, /REFERENCE_ONLY/);
  });

  it("T whatWouldClarify array", () => {
    assert.ok(Array.isArray(fullStack("BTCUSDT", btc, E).whatWouldClarify));
  });

  it("U warnings educational only", () => {
    for (const w of fullStack("BTCUSDT", btc, E).decisionContextWarnings) {
      assert.ok(w.message.length > 5);
    }
  });

  it("V/W forbidden vocabulary", () => {
    const ctx = fullStack("BTCUSDT", btc, E);
    assertNoForbiddenTradeDecisionReadinessContextTokens(JSON.stringify(ctx));
    assert.ok(!/\bTRADE_READY\b/.test(JSON.stringify(ctx)));
  });

  it("X future leakage — prefix invariance at E", () => {
    const full = fullStack("BTCUSDT", btc, E);
    const prefix = fullStack("BTCUSDT", btc.slice(0, E + 1), E);
    assert.deepEqual(full, prefix);
  });

  it("Y prefix invariance extended fields", () => {
    const a = fullStack("BTCUSDT", btc, E).checklist;
    const b = fullStack("BTCUSDT", btc.slice(0, E + 1), E).checklist;
    assert.deepEqual(a, b);
  });

  it("Z MSL-16 scenario unchanged when building readiness", () => {
    const stack = buildEducationalValidationStackWithTransition("BTCUSDT", btc, E, null, SWING);
    const before = stack.scenario;
    fullStack("BTCUSDT", btc, E);
    const after = buildEducationalValidationStackWithTransition("BTCUSDT", btc, E, null, SWING).scenario;
    assert.deepEqual(before, after);
  });

  it("AA–AK upstream overlay/annotation unchanged", () => {
    const s1 = buildEducationalValidationStackWithTransition("BTCUSDT", btc, E, null, SWING);
    fullStack("BTCUSDT", btc, E);
    const s2 = buildEducationalValidationStackWithTransition("BTCUSDT", btc, E, null, SWING);
    assert.deepEqual(s1.overlay, s2.overlay);
    assert.deepEqual(s1.annotation, s2.annotation);
    assert.deepEqual(s1.elliottFib, s2.elliottFib);
  });

  it("AP frozen checksum", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(btc),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("presenter wires readiness panel", () => {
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
    assert.ok(vm.tradeDecisionReadinessContext);
    assert.ok(vm.tradeDecisionReadinessContext!.checklist.length >= 20);
  });

  it("architecture — module compose-only", () => {
    const mod = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-trade-decision-readiness-context.ts"),
      "utf8"
    );
    assert.ok(!mod.includes("detectSwings"));
    assert.ok(!mod.includes("fetch("));
    assert.ok(!mod.includes("buildMarketStructureDecisionContext"));
  });

  it("insufficient context when decision null", () => {
    const ctx = buildMarketStructureTradeDecisionReadinessContext({
      symbol: "BTCUSDT",
      decisionContext: null,
    });
    assert.equal(ctx.readinessState, "INSUFFICIENT_CONTEXT");
  });

  it("chart badge never TRADE READY", () => {
    const ctx = fullStack("BTCUSDT", btc, E);
    if (ctx.chartBadgeLabel) {
      assert.ok(!/TRADE READY/i.test(ctx.chartBadgeLabel));
    }
  });
});
