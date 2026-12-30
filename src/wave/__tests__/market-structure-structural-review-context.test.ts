import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { MarketStructureDecisionContext } from "../market-structure/market-structure-decision-context-types";
import type { MarketStructureTradePlanningContext } from "../market-structure/market-structure-trade-planning-context-types";
import { buildMarketStructureDecisionContext } from "../market-structure/market-structure-decision-context";
import { buildMarketStructureContextTransition } from "../market-structure/market-structure-context-transition";
import { buildMarketStructureTradePlanningContext } from "../market-structure/market-structure-trade-planning-context";
import { buildMarketStructureStructuralReviewContext } from "../market-structure/market-structure-structural-review-context";
import {
  MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_RULE_ID,
  MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_SCHEMA_VERSION,
} from "../market-structure/market-structure-structural-review-context-types";
import {
  assertNoForbiddenStructuralReviewContextKeys,
  assertNoForbiddenStructuralReviewContextTokens,
} from "../market-structure/market-structure-structural-review-context-forbidden";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureScenarioInterpretationContext } from "../market-structure/market-structure-scenario-interpretation";
import { buildMarketStructureMarketLocationContext } from "../market-structure/market-structure-market-location";
import {
  buildScenarioTimelineReadModel,
  projectScenarioTimelineSnapshot,
} from "../market-structure/market-structure-scenario-timeline";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../historical-frozen-ohlcv-dataset-hash";
import type { Candle } from "../types";

const SMALL_SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };
const ONE_H = 3_600_000;

function bundleAt(candles: Candle[], E: number) {
  return buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...candles], evaluationBarIndex: E }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    horizonBars: 24,
    swingConfig: SMALL_SWING,
    htfSourceTrack: "DERIVED_1H_4H",
  });
}

function decisionAt(candles: Candle[], E: number) {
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
  return buildMarketStructureDecisionContext({
    scenarioInterpretation: scenario,
    scenarioTimeline: timeline,
    marketLocation: loc,
    structureSurface: bundle.surface,
  });
}

function patchDecision(
  base: MarketStructureDecisionContext,
  patch: {
    marketState?: Partial<MarketStructureDecisionContext["marketState"]>;
    timeline?: Partial<MarketStructureDecisionContext["timeline"]>;
    location?: Partial<MarketStructureDecisionContext["marketLocationSection"]>;
    primary?: Partial<MarketStructureDecisionContext["primary"]>;
  }
): MarketStructureDecisionContext {
  return {
    ...base,
    marketState: { ...base.marketState, ...patch.marketState },
    timeline: { ...base.timeline, ...patch.timeline },
    marketLocationSection: { ...base.marketLocationSection, ...patch.location },
    primary: { ...base.primary, ...patch.primary },
  };
}

function patchPlanningCondition(
  planning: MarketStructureTradePlanningContext,
  status: "OBSERVED" | "NOT_OBSERVED" | "NOT_ESTABLISHED"
): MarketStructureTradePlanningContext {
  const primary = planning.primaryPlanning;
  if (!primary) {
    return planning;
  }
  return {
    ...planning,
    primaryPlanning: {
      ...primary,
      structuralCondition: { ...primary.structuralCondition, status },
    },
  };
}

function review(
  previous: MarketStructureDecisionContext | null,
  current: MarketStructureDecisionContext,
  extra?: {
    previousPlanning?: MarketStructureTradePlanningContext | null;
    currentPlanning?: MarketStructureTradePlanningContext | null;
    scenario?: ReturnType<typeof buildMarketStructureScenarioInterpretationContext>;
  }
) {
  const scenario = extra?.scenario ?? null;
  const currentTransition = buildMarketStructureContextTransition({
    previousDecisionContext: previous,
    currentDecisionContext: current,
    scenarioInterpretation: scenario,
  });
  const previousPlanning =
    extra?.previousPlanning ??
    (previous
      ? buildMarketStructureTradePlanningContext({
          decisionContext: previous,
          contextTransition: buildMarketStructureContextTransition({
            currentDecisionContext: previous,
            scenarioInterpretation: scenario,
          }),
        })
      : null);
  const currentPlanning =
    extra?.currentPlanning ??
    buildMarketStructureTradePlanningContext({
      decisionContext: current,
      contextTransition: currentTransition,
      scenarioInterpretation: scenario ?? undefined,
    });
  return buildMarketStructureStructuralReviewContext({
    previousDecisionContext: previous,
    currentDecisionContext: current,
    previousContextTransition: null,
    currentContextTransition: currentTransition,
    previousTradePlanningContext: previousPlanning,
    currentTradePlanningContext: currentPlanning,
    scenarioInterpretation: scenario,
  });
}

describe("market-structure-structural-review-context (MSL-22)", () => {
  it("A — initial state without previous context", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const current = decisionAt(loaded.candles, 400);
    const r = review(null, current);
    assert.equal(r.reviewEvent.state, "INITIAL");
    assert.equal(r.reviewEvent.required, false);
  });

  it("B — stable context", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const current = decisionAt(loaded.candles, 400);
    const r = review(current, current);
    assert.equal(r.reviewEvent.state, "NO_REVIEW_CHANGE");
    assert.equal(r.reviewEvent.required, false);
  });

  it("C — HTF trend changed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prev = patchDecision(base, { marketState: { htfTrend: "NEUTRAL" } });
    const curr = patchDecision(base, { marketState: { htfTrend: "BULLISH" } });
    const r = review(prev, curr);
    assert.equal(r.reviewEvent.required, true);
    assert.ok(r.reviewEvent.reasons.some((x) => x.code === "HTF_TREND_CHANGED"));
  });

  it("D — LTF trend changed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prev = patchDecision(base, { marketState: { ltfTrend: "NEUTRAL" } });
    const curr = patchDecision(base, { marketState: { ltfTrend: "BEARISH" } });
    const r = review(prev, curr);
    assert.ok(r.reviewEvent.reasons.some((x) => x.code === "LTF_TREND_CHANGED"));
  });

  it("E — primary scenario changed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prev = patchDecision(base, {
      marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" },
    });
    const curr = patchDecision(base, {
      marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" },
    });
    const r = review(prev, curr);
    assert.equal(r.reviewEvent.state, "PRIMARY_CONTEXT_CHANGED");
    assert.equal(r.reviewEvent.required, true);
  });

  it("F — counter transition observed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prev = patchDecision(base, {
      marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION", htfTrend: "BULLISH" },
    });
    const curr = patchDecision(base, {
      marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION", htfTrend: "BULLISH" },
      timeline: {
        evidenceAdded: ["COUNTER_HTF_BULLISH_LTF_BEARISH_TRANSITION_OBSERVED"],
        changeCodes: ["EVIDENCE_ADDED"],
      },
    });
    const r = review(prev, curr);
    assert.equal(r.reviewEvent.state, "COUNTER_CONTEXT_REVIEW");
    assert.ok(r.reviewEvent.reviewTargets.includes("LTF_STRUCTURE"));
  });

  it("G — supporting transition observed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prev = patchDecision(base, {
      marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" },
      timeline: { evidenceAdded: [], evidenceRemoved: [] },
    });
    const curr = patchDecision(base, {
      marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" },
      timeline: {
        evidenceAdded: ["LTF_BULLISH_STRUCTURE_TRANSITION_OBSERVED"],
        changeCodes: ["EVIDENCE_ADDED"],
      },
    });
    const scenario = buildMarketStructureScenarioInterpretationContext({
      surface: bundleAt(loaded.candles, 400).surface,
    });
    const r = review(prev, curr, { scenario });
    assert.equal(r.reviewEvent.state, "STRUCTURAL_CONDITION_REVIEW");
  });

  it("H — structural condition changed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prevP = patchPlanningCondition(
      buildMarketStructureTradePlanningContext({ decisionContext: base }),
      "NOT_OBSERVED"
    );
    const currP = patchPlanningCondition(
      buildMarketStructureTradePlanningContext({ decisionContext: base }),
      "OBSERVED"
    );
    const r = review(base, base, { previousPlanning: prevP, currentPlanning: currP });
    assert.equal(r.reviewEvent.state, "STRUCTURAL_CONDITION_REVIEW");
    assert.ok(r.reviewEvent.reasons.some((x) => x.code === "STRUCTURAL_CONDITION_CHANGED"));
  });

  it("I — invalidation reference changed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prevP = buildMarketStructureTradePlanningContext({ decisionContext: base });
    const currP = structuredClone(prevP);
    const inv = currP.primaryPlanning!.structuralInvalidation;
    currP.primaryPlanning!.structuralInvalidation = {
      ...inv,
      referencePrice: inv.referencePrice != null ? inv.referencePrice + 100 : 100_000,
      status: "REFERENCE_ESTABLISHED",
    };
    const r = review(base, base, { previousPlanning: prevP, currentPlanning: currP });
    assert.equal(r.reviewEvent.state, "INVALIDATION_CONTEXT_CHANGED");
  });

  it("J — invalidation ambiguity", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prevP = buildMarketStructureTradePlanningContext({ decisionContext: base });
    const currP = structuredClone(prevP);
    const inv = currP.primaryPlanning!.structuralInvalidation;
    currP.primaryPlanning!.structuralInvalidation = {
      ...inv,
      candidateCount: inv.candidateCount + 1,
      status: "AMBIGUOUS_CANDIDATES",
      candidates: [
        ...inv.candidates,
        {
          kind: "PROTECTED_LOW",
          price: 90_000,
          pivotIndex: 2,
          status: "ACTIVE",
          descriptiveNote: "second candidate",
        },
      ],
    };
    currP.planningStatus = "STRUCTURAL_REFERENCE_AMBIGUOUS";
    const r = review(base, base, { previousPlanning: prevP, currentPlanning: currP });
    assert.ok(r.reviewEvent.reasons.some((x) => x.code === "INVALIDATION_REFERENCE_CHANGED"));
    assert.ok(r.reviewEvent.why.some((w) => w.toLowerCase().includes("ambiguous")));
  });

  it("K — location changed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prev = patchDecision(base, {
      location: { ltfClassification: "LOWER STRUCTURE REGION", availability: "ACTIVE" },
    });
    const curr = patchDecision(base, {
      location: { ltfClassification: "UPPER STRUCTURE REGION", availability: "ACTIVE" },
    });
    const r = review(prev, curr);
    assert.equal(r.reviewEvent.state, "LOCATION_CONTEXT_CHANGED");
  });

  it("L — planning reference changed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prevP = buildMarketStructureTradePlanningContext({
      decisionContext: base,
      evaluationPrice: 100_000,
    });
    const currP = buildMarketStructureTradePlanningContext({
      decisionContext: base,
      evaluationPrice: 101_000,
    });
    const r = review(base, base, { previousPlanning: prevP, currentPlanning: currP });
    assert.ok(
      r.reviewEvent.state === "PLANNING_REFERENCE_CHANGED" ||
        r.reviewEvent.reasons.some((x) => x.code === "PLANNING_REFERENCE_CHANGED")
    );
  });

  it("M — multiple changes deterministic priority", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prev = patchDecision(base, {
      marketState: {
        primaryScenarioFamily: "RANGE_OR_UNRESOLVED",
        htfTrend: "NEUTRAL",
      },
      location: { ltfClassification: "LOWER STRUCTURE REGION", availability: "ACTIVE" },
    });
    const curr = patchDecision(base, {
      marketState: {
        primaryScenarioFamily: "BULLISH_CONTINUATION",
        htfTrend: "BULLISH",
      },
      location: { ltfClassification: "UPPER STRUCTURE REGION", availability: "ACTIVE" },
    });
    const r = review(prev, curr);
    assert.equal(r.reviewEvent.state, "PRIMARY_CONTEXT_CHANGED");
  });

  it("N — review target generation", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prev = patchDecision(base, { marketState: { htfTrend: "NEUTRAL" } });
    const curr = patchDecision(base, { marketState: { htfTrend: "BULLISH" } });
    const r = review(prev, curr);
    assert.ok(r.reviewEvent.reviewTargets.includes("HTF_STRUCTURE"));
    assert.ok(r.reviewEvent.reviewTargets.includes("SCENARIO"));
  });

  it("O — why-review explanation", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prev = patchDecision(base, { marketState: { htfTrend: "NEUTRAL" } });
    const curr = patchDecision(base, { marketState: { htfTrend: "BULLISH" } });
    const r = review(prev, curr);
    assert.ok(r.reviewEvent.why.some((w) => w.toLowerCase().includes("review is required")));
  });

  it("P — what-changed timeline integration", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const curr = patchDecision(base, {
      timeline: {
        changeCodes: ["HTF_TREND_CHANGED", "PRIMARY_CHANGED"],
        whatChanged: ["HTF trend changed", "Primary scenario changed"],
      },
    });
    const r = review(base, curr);
    assert.ok(r.reviewEvent.whatChanged.some((w) => w.toLowerCase().includes("htf trend")));
    assert.ok(r.reviewEvent.whatChanged.some((w) => w.toLowerCase().includes("primary")));
  });

  it("Q — previous/current comparison", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prev = patchDecision(base, { marketState: { htfTrend: "NEUTRAL" } });
    const curr = patchDecision(base, { marketState: { htfTrend: "BULLISH" } });
    const r = review(prev, curr);
    assert.ok(r.comparison.some((c) => c.field === "HTF"));
    assert.equal(r.reviewEvent.previous?.htfTrend, "NEUTRAL");
    assert.equal(r.reviewEvent.current.htfTrend, "BULLISH");
  });

  it("R — unresolved context", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prev = base;
    const curr = patchDecision(base, {
      primary: { present: false, scenario: null },
      marketState: { primaryScenarioFamily: null },
    });
    const r = review(prev, curr);
    assert.equal(r.reviewEvent.state, "CONTEXT_UNRESOLVED");
  });

  it("S — no previous context does not require review", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const r = review(null, decisionAt(loaded.candles, 400));
    assert.equal(r.reviewEvent.required, false);
  });

  it("T — deterministic output", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prev = patchDecision(base, { marketState: { htfTrend: "NEUTRAL" } });
    const curr = patchDecision(base, { marketState: { htfTrend: "BULLISH" } });
    const a = JSON.stringify(review(prev, curr));
    for (let i = 0; i < 3; i++) {
      assert.equal(JSON.stringify(review(prev, curr)), a);
    }
  });

  it("U — prefix invariance", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const candles = loaded.candles.slice(0, 520);
    const E = 400;
    const base = decisionAt(candles, E);
    const prev = patchDecision(base, { marketState: { htfTrend: "NEUTRAL" } });
    const curr = patchDecision(base, { marketState: { htfTrend: "BULLISH" } });
    const baseline = review(prev, curr);
    let lastTime = candles[candles.length - 1]!.time;
    for (let k = 0; k < 2; k++) {
      lastTime += ONE_H;
      candles.push({
        time: lastTime,
        open: candles[E]!.close,
        high: candles[E]!.close + 1,
        low: candles[E]!.close - 1,
        close: candles[E]!.close,
        volume: 1,
      });
      const nextBase = decisionAt(candles, E);
      const nextPrev = patchDecision(nextBase, { marketState: { htfTrend: "NEUTRAL" } });
      const nextCurr = patchDecision(nextBase, { marketState: { htfTrend: "BULLISH" } });
      assert.deepEqual(review(nextPrev, nextCurr), baseline);
    }
  });

  it("V — forbidden token scan", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const r = review(base, base);
    assert.doesNotThrow(() => assertNoForbiddenStructuralReviewContextKeys(r));
    assert.doesNotThrow(() => assertNoForbiddenStructuralReviewContextTokens(JSON.stringify(r)));
  });

  it("W — frozen BTC checksum unchanged", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(loaded.candles),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("X — MSL-16 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const before = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    review(decisionAt(loaded.candles, 400), decisionAt(loaded.candles, 400));
    const after = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    assert.deepEqual(after, before);
  });

  it("Y — MSL-17A compatibility (monitoring not invoked)", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-structural-review-context.ts"),
      "utf8"
    );
    assert.ok(!src.includes("buildScenarioMonitoring"));
    assert.ok(!src.includes("scenario-monitoring"));
  });

  it("Z — MSL-17B compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const curr = patchDecision(base, {
      timeline: { changeCodes: ["LTF_TREND_CHANGED"], whatChanged: ["LTF trend changed"] },
    });
    const r = review(base, curr);
    assert.ok(r.reviewEvent.whatChanged.some((w) => w.toLowerCase().includes("ltf trend")));
  });

  it("AA — MSL-18 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const before = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: loaded.candles[400]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    review(decisionAt(loaded.candles, 400), decisionAt(loaded.candles, 400));
    const after = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: loaded.candles[400]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    assert.deepEqual(after, before);
  });

  it("AB — MSL-19 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const before = decisionAt(loaded.candles, 400);
    review(before, before);
    const after = decisionAt(loaded.candles, 400);
    assert.deepEqual(after, before);
  });

  it("AC — MSL-20 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const before = buildMarketStructureContextTransition({
      previousDecisionContext: base,
      currentDecisionContext: base,
    });
    review(base, base);
    const after = buildMarketStructureContextTransition({
      previousDecisionContext: base,
      currentDecisionContext: base,
    });
    assert.deepEqual(after, before);
  });

  it("AD — MSL-21 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const before = buildMarketStructureTradePlanningContext({ decisionContext: base });
    review(base, base);
    const after = buildMarketStructureTradePlanningContext({ decisionContext: base });
    assert.deepEqual(after, before);
  });

  it("AE — architecture guard", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-structural-review-context.ts"),
      "utf8"
    );
    assert.ok(src.includes("buildMarketStructureStructuralReviewContext"));
    assert.ok(!src.includes("buildMarketStructureDecisionContext"));
    assert.ok(!src.includes("buildMarketStructureTradePlanningContext"));
    assert.ok(!src.includes("detectSwings"));
  });

  it("schema and rule id", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const r = review(null, decisionAt(loaded.candles, 400));
    assert.equal(r.schemaVersion, MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_SCHEMA_VERSION);
    assert.equal(r.ruleId, MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_RULE_ID);
  });
});
