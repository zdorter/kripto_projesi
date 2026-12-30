import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildMarketStructureEducationalStructuralChartAnnotation } from "../market-structure/market-structure-educational-structural-chart-annotation";
import {
  MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_CHART_ANNOTATION_RULE_ID,
  MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_CHART_ANNOTATION_SCHEMA_VERSION,
} from "../market-structure/market-structure-educational-structural-chart-annotation-types";
import {
  assertNoForbiddenEducationalStructuralChartAnnotationKeys,
  assertNoForbiddenEducationalStructuralChartAnnotationTokens,
} from "../market-structure/market-structure-educational-structural-chart-annotation-forbidden";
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
import { filterEducationalAnnotations } from "../../browser/market-structure-ui-educational-structural-chart-annotation";
import type { Candle } from "../types";

const SMALL_SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };
const E = 498;
const SYMBOL = "BTCUSDT";

function stackAt(candles: Candle[]) {
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...candles], evaluationBarIndex: E }],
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
    evaluationBarIndex: E,
    symbol: SYMBOL,
  });
  return {
    bundle,
    scenario,
    timeline,
    loc,
    decision,
    transition,
    planning,
    review,
    alert,
    notification,
    window,
  };
}

function annotateFromStack(
  candles: ReturnType<typeof loadBtcusdt1hResearchFrozenDatasetV1>["candles"]
) {
  const s = stackAt(candles);
  return buildMarketStructureEducationalStructuralChartAnnotation({
    symbol: SYMBOL,
    evaluationBarIndex: E,
    evaluationPrice: candles[E]!.close,
    evaluationTime: candles[E]!.time,
    structureSurface: s.bundle.surface,
    chartOverlaySource: s.bundle.chartSource,
    scenarioInterpretation: s.scenario,
    scenarioTimeline: s.timeline,
    marketLocation: s.loc,
    decisionContext: s.decision,
    contextTransition: s.transition,
    tradePlanning: s.planning,
    structuralReview: s.review,
    structuralAlertCandidate: s.alert,
    structuralNotification: s.notification,
    educationalOhlcvWindow: s.window,
  });
}

describe("market-structure-educational-structural-chart-annotation (MSL-26)", () => {
  const candles = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("A — schemaVersion", () => {
    assert.equal(annotateFromStack(candles).schemaVersion, MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_CHART_ANNOTATION_SCHEMA_VERSION);
  });

  it("B — ruleId", () => {
    assert.equal(annotateFromStack(candles).ruleId, MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_CHART_ANNOTATION_RULE_ID);
  });

  it("C — determinism", () => {
    assert.deepEqual(annotateFromStack(candles), annotateFromStack(candles));
  });

  it("D — partial input", () => {
    const a = buildMarketStructureEducationalStructuralChartAnnotation({
      symbol: SYMBOL,
      evaluationBarIndex: E,
      evaluationPrice: 1,
      evaluationTime: null,
      structureSurface: null,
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
    assert.ok(a.educationalAnnotations.length >= 1);
  });

  it("E — current price annotation", () => {
    const a = annotateFromStack(candles);
    assert.ok(a.educationalAnnotations.some((x) => x.type === "CURRENT_PRICE"));
    assert.equal(a.evaluation.evaluationPrice, candles[E]!.close);
  });

  it("F/G — important SH/SL", () => {
    const a = annotateFromStack(candles);
    assert.ok(a.importantLevels.confirmedSH || a.structureEvents.recentSH.length);
    assert.ok(a.importantLevels.confirmedSL || a.structureEvents.recentSL.length);
  });

  it("H — HH/HL/LH/LL classifications passthrough", () => {
    const a = annotateFromStack(candles);
    assert.ok(Array.isArray(a.structureEvents.structureClassifications));
  });

  it("I/J — BOS/CHoCH passthrough", () => {
    const a = annotateFromStack(candles);
    assert.ok(Array.isArray(a.structureEvents.recentBos));
    assert.ok(Array.isArray(a.structureEvents.recentChoch));
  });

  it("K — protected ambiguity preserved", () => {
    const a = annotateFromStack(candles);
    if (a.importantLevels.protectedLowStatus === "AMBIGUOUS") {
      assert.ok(
        a.importantLevels.protectedLowCandidates.length > 1 ||
          a.educationalAnnotations.some((x) => x.title.toLowerCase().includes("belirsiz"))
      );
    }
    if (a.importantLevels.protectedHighStatus === "AMBIGUOUS") {
      assert.ok(
        a.importantLevels.protectedHighCandidates.length > 1 ||
          a.educationalAnnotations.some((x) => x.title.toLowerCase().includes("belirsiz"))
      );
    }
  });

  it("L — location passthrough", () => {
    const a = annotateFromStack(candles);
    assert.ok(a.location.htfLocation != null || a.location.ltfLocation != null || a.location.comparison != null);
  });

  it("M — scenario passthrough", () => {
    const a = annotateFromStack(candles);
    assert.ok(a.currentStructure.primaryFamily);
    assert.ok(a.scenarioSummaryLines.length >= 3);
  });

  it("N — transition passthrough", () => {
    const a = annotateFromStack(candles);
    assert.ok(a.transition.state);
  });

  it("O — review passthrough", () => {
    const a = annotateFromStack(candles);
    assert.ok(a.review.state);
  });

  it("P — alert passthrough", () => {
    const a = annotateFromStack(candles);
    assert.ok(a.alert.state);
  });

  it("Q — timeline passthrough", () => {
    const a = annotateFromStack(candles);
    assert.ok(Array.isArray(a.timeline.changeCodes));
  });

  it("R — 50 candle index alignment", () => {
    const a = annotateFromStack(candles);
    const w = stackAt(candles).window;
    assert.equal(w.windowSizeReturned, 50);
    for (const ann of a.educationalAnnotations) {
      if (ann.barIndex != null) {
        assert.ok(ann.barIndex <= E);
      }
    }
  });

  it("S — wick/close educational rows from MSL-25 window", () => {
    const a = annotateFromStack(candles);
    const sp = a.educationalAnnotations.filter((x) => x.type === "STRUCTURE_POINT");
    if (sp.length) {
      assert.ok(sp[0]!.text.includes("Close"));
    }
  });

  it("T — no upstream rebuild in wave module", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-educational-structural-chart-annotation.ts"),
      "utf8"
    );
    assert.ok(!src.includes("buildMarketStructureDecisionContext"));
  });

  it("U/V — no fetch / detectSwings", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-educational-structural-chart-annotation.ts"),
      "utf8"
    );
    assert.ok(!src.includes("fetch("));
    assert.ok(!src.includes("detectSwings"));
  });

  it("W — forbidden vocabulary", () => {
    const a = annotateFromStack(candles);
    assert.doesNotThrow(() => assertNoForbiddenEducationalStructuralChartAnnotationKeys(a));
    assert.doesNotThrow(() =>
      assertNoForbiddenEducationalStructuralChartAnnotationTokens(JSON.stringify(a))
    );
  });

  it("X — frozen checksum", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(candles),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("Y-AH — MSL-16–25 compatibility (outputs unchanged when annotation built)", () => {
    const s = stackAt(candles);
    const beforeScenario = JSON.stringify(s.scenario);
    annotateFromStack(candles);
    assert.equal(JSON.stringify(s.scenario), beforeScenario);
    const beforeWindow = JSON.stringify(s.window);
    buildMarketStructureEducationalStructuralChartAnnotation({
      symbol: SYMBOL,
      evaluationBarIndex: E,
      evaluationPrice: candles[E]!.close,
      evaluationTime: candles[E]!.time,
      structureSurface: s.bundle.surface,
      scenarioInterpretation: s.scenario,
      scenarioTimeline: s.timeline,
      marketLocation: s.loc,
      decisionContext: s.decision,
      contextTransition: s.transition,
      tradePlanning: s.planning,
      structuralReview: s.review,
      structuralAlertCandidate: s.alert,
      structuralNotification: s.notification,
      educationalOhlcvWindow: s.window,
    });
    assert.equal(JSON.stringify(s.window), beforeWindow);
  });

  it("AI — browser presenter guard", () => {
    const src = readFileSync(
      join(process.cwd(), "src/browser/market-structure-ui-educational-structural-chart-annotation.ts"),
      "utf8"
    );
    assert.ok(!src.includes("buildMarketStructureEducationalStructuralChartAnnotation"));
  });

  it("AJ — deterministic annotation ordering", () => {
    const ids = annotateFromStack(candles).educationalAnnotations.map((a) => a.id);
    const ids2 = annotateFromStack(candles).educationalAnnotations.map((a) => a.id);
    assert.deepEqual(ids, ids2);
  });

  it("AK — annotation visibility filtering", () => {
    const a = annotateFromStack(candles);
    const all = filterEducationalAnnotations(a, {
      enabled: true,
      structure: true,
      scenarios: true,
      watch: true,
      htfLtf: true,
      location: true,
      review: true,
      timeline: true,
    });
    const none = filterEducationalAnnotations(a, {
      enabled: false,
      structure: true,
      scenarios: true,
      watch: true,
      htfLtf: true,
      location: true,
      review: true,
      timeline: true,
    });
    assert.equal(none.length, 0);
    assert.ok(all.length > 0);
  });

  it("AM — research disclaimer", () => {
    const a = annotateFromStack(candles);
    assert.ok(a.researchFlags.includes("RESEARCH_ONLY"));
    assert.ok(a.educationalAnnotations.some((x) => x.type === "EDUCATIONAL_NOTE"));
  });

  it("AN — no trade semantics in colors/text", () => {
    const json = JSON.stringify(annotateFromStack(candles));
    assert.ok(!json.includes('"LONG"'));
    assert.ok(!json.includes('"SHORT"'));
    assert.ok(!json.includes("TRADE_SIGNAL"));
  });
});
