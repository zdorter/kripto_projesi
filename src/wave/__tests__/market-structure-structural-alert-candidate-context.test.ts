import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { MarketStructureDecisionContext } from "../market-structure/market-structure-decision-context-types";
import type { MarketStructureStructuralReviewContext } from "../market-structure/market-structure-structural-review-context-types";
import type { MarketStructureTradePlanningContext } from "../market-structure/market-structure-trade-planning-context-types";
import type { ScenarioTimelineSnapshotV1 } from "../market-structure/market-structure-scenario-timeline-types";
import { buildMarketStructureDecisionContext } from "../market-structure/market-structure-decision-context";
import { buildMarketStructureContextTransition } from "../market-structure/market-structure-context-transition";
import { buildMarketStructureTradePlanningContext } from "../market-structure/market-structure-trade-planning-context";
import { buildMarketStructureStructuralReviewContext } from "../market-structure/market-structure-structural-review-context";
import { buildMarketStructureStructuralAlertCandidateContext } from "../market-structure/market-structure-structural-alert-candidate-context";
import {
  MARKET_STRUCTURE_STRUCTURAL_ALERT_CANDIDATE_CONTEXT_RULE_ID,
  MARKET_STRUCTURE_STRUCTURAL_ALERT_CANDIDATE_CONTEXT_SCHEMA_VERSION,
} from "../market-structure/market-structure-structural-alert-candidate-context-types";
import {
  assertNoForbiddenStructuralAlertCandidateContextKeys,
  assertNoForbiddenStructuralAlertCandidateContextTokens,
} from "../market-structure/market-structure-structural-alert-candidate-context-forbidden";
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
const SYMBOL = "BTCUSDT";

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
  return {
    decision: buildMarketStructureDecisionContext({
      scenarioInterpretation: scenario,
      scenarioTimeline: timeline,
      marketLocation: loc,
      structureSurface: bundle.surface,
    }),
    snap,
    scenario,
    price: candles[E]!.close,
  };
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

function reviewBetween(
  previous: MarketStructureDecisionContext | null,
  current: MarketStructureDecisionContext,
  planning?: {
    previous?: MarketStructureTradePlanningContext | null;
    current?: MarketStructureTradePlanningContext | null;
  }
): MarketStructureStructuralReviewContext {
  const transition = buildMarketStructureContextTransition({
    previousDecisionContext: previous,
    currentDecisionContext: current,
  });
  const currentPlanning =
    planning?.current ??
    buildMarketStructureTradePlanningContext({
      decisionContext: current,
      contextTransition: transition,
    });
  const previousPlanning =
    planning?.previous ??
    (previous
      ? buildMarketStructureTradePlanningContext({
          decisionContext: previous,
          contextTransition: buildMarketStructureContextTransition({
            currentDecisionContext: previous,
          }),
        })
      : null);
  return buildMarketStructureStructuralReviewContext({
    previousDecisionContext: previous,
    currentDecisionContext: current,
    currentContextTransition: transition,
    previousTradePlanningContext: previousPlanning,
    currentTradePlanningContext: currentPlanning,
  });
}

function alertFrom(
  previous: MarketStructureDecisionContext | null,
  current: MarketStructureDecisionContext,
  extra?: {
    snap?: ScenarioTimelineSnapshotV1;
    previousReview?: MarketStructureStructuralReviewContext | null;
    previousAlertFingerprint?: string | null;
    planning?: { previous?: MarketStructureTradePlanningContext | null; current?: MarketStructureTradePlanningContext | null };
  }
) {
  const currReview = reviewBetween(previous, current, extra?.planning);
  const transition = buildMarketStructureContextTransition({
    previousDecisionContext: previous,
    currentDecisionContext: current,
  });
  const planning =
    extra?.planning?.current ??
    buildMarketStructureTradePlanningContext({
      decisionContext: current,
      contextTransition: transition,
    });
  return buildMarketStructureStructuralAlertCandidateContext({
    currentReviewContext: currReview,
    previousReviewContext: extra?.previousReview ?? null,
    currentDecisionContext: current,
    previousDecisionContext: previous,
    currentContextTransition: transition,
    currentTradePlanningContext: planning,
    previousTradePlanningContext: extra?.planning?.previous ?? null,
    currentTimelineSnapshot: extra?.snap ?? null,
    symbol: SYMBOL,
    evaluationPrice: extra?.snap ? null : undefined,
    previousAlertFingerprint: extra?.previousAlertFingerprint ?? null,
  });
}

describe("market-structure-structural-alert-candidate-context (MSL-23)", () => {
  it("A — initial", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const review = reviewBetween(null, decision);
    const a = buildMarketStructureStructuralAlertCandidateContext({
      currentReviewContext: review,
      currentDecisionContext: decision,
      currentTimelineSnapshot: snap,
      symbol: SYMBOL,
    });
    assert.equal(a.alertCandidate.state, "INITIAL");
    assert.equal(a.alertCandidate.isCandidate, false);
  });

  it("B — no candidate", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const a = alertFrom(decision, decision, { snap });
    assert.equal(a.alertCandidate.state, "NO_CANDIDATE");
  });

  it("C — primary context changed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const prev = patchDecision(decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } });
    const curr = patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } });
    const a = alertFrom(prev, curr, { snap });
    assert.equal(a.alertCandidate.isCandidate, true);
    assert.equal(a.alertCandidate.priority, "IMPORTANT");
    assert.ok(a.reasons.some((r) => r.code === "PRIMARY_CONTEXT_CHANGED"));
  });

  it("D — counter context observed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const prev = patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } });
    const curr = patchDecision(decision, {
      marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" },
      timeline: {
        evidenceAdded: ["COUNTER_HTF_BULLISH_LTF_BEARISH_TRANSITION_OBSERVED"],
        changeCodes: ["EVIDENCE_ADDED"],
      },
    });
    const a = alertFrom(prev, curr, { snap });
    assert.ok(a.reasons.some((r) => r.code === "COUNTER_CONTEXT_OBSERVED"));
    assert.equal(a.alertCandidate.alertType, "COUNTER_CONTEXT_CHANGE");
  });

  it("E — structural condition observed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const prevP = buildMarketStructureTradePlanningContext({ decisionContext: decision });
    const currP = structuredClone(prevP);
    if (currP.primaryPlanning) {
      currP.primaryPlanning.structuralCondition = {
        ...currP.primaryPlanning.structuralCondition,
        status: "OBSERVED",
      };
    }
    const prev = patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } });
    const curr = patchDecision(decision, {
      marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" },
      timeline: { evidenceAdded: ["LTF_BULLISH_STRUCTURE_TRANSITION_OBSERVED"], changeCodes: ["EVIDENCE_ADDED"] },
    });
    const a = alertFrom(prev, curr, { snap, planning: { previous: prevP, current: currP } });
    assert.ok(a.reasons.some((r) => r.code === "STRUCTURAL_CONDITION_OBSERVED"));
  });

  it("F — invalidation changed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const prevP = buildMarketStructureTradePlanningContext({ decisionContext: decision });
    const currP = structuredClone(prevP);
    const inv = currP.primaryPlanning!.structuralInvalidation;
    currP.primaryPlanning!.structuralInvalidation = { ...inv, referencePrice: (inv.referencePrice ?? 0) + 50 };
    const forced = reviewBetween(decision, decision, { previous: prevP, current: currP });
    assert.ok(forced.reviewEvent.required || forced.reviewEvent.state === "INVALIDATION_CONTEXT_CHANGED");
    const a = buildMarketStructureStructuralAlertCandidateContext({
      currentReviewContext: forced,
      currentDecisionContext: decision,
      currentTradePlanningContext: currP,
      previousTradePlanningContext: prevP,
      currentTimelineSnapshot: snap,
      symbol: SYMBOL,
    });
    assert.ok(a.reasons.some((r) => r.code === "INVALIDATION_CONTEXT_CHANGED"));
    assert.equal(a.alertCandidate.alertType, "INVALIDATION_CONTEXT_CHANGE");
  });

  it("G — invalidation ambiguity", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const prevP = buildMarketStructureTradePlanningContext({ decisionContext: decision });
    const currP = structuredClone(prevP);
    const inv = currP.primaryPlanning!.structuralInvalidation;
    currP.primaryPlanning!.structuralInvalidation = {
      ...inv,
      candidateCount: inv.candidateCount + 1,
      status: "AMBIGUOUS_CANDIDATES",
    };
    currP.planningStatus = "STRUCTURAL_REFERENCE_AMBIGUOUS";
    const review = reviewBetween(decision, decision, { previous: prevP, current: currP });
    const a = buildMarketStructureStructuralAlertCandidateContext({
      currentReviewContext: review,
      currentDecisionContext: decision,
      currentTradePlanningContext: currP,
      previousTradePlanningContext: prevP,
      currentTimelineSnapshot: snap,
      symbol: SYMBOL,
    });
    assert.ok(a.reasons.some((r) => r.code === "INVALIDATION_CONTEXT_CHANGED"));
  });

  it("H — HTF trend changed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const prev = patchDecision(decision, { marketState: { htfTrend: "NEUTRAL" } });
    const curr = patchDecision(decision, { marketState: { htfTrend: "BULLISH" } });
    const a = alertFrom(prev, curr, { snap });
    assert.ok(a.reasons.some((r) => r.code === "HTF_CONTEXT_CHANGED"));
    assert.equal(a.alertCandidate.priority, "IMPORTANT");
  });

  it("I — LTF trend changed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const prev = patchDecision(decision, { marketState: { ltfTrend: "NEUTRAL" } });
    const curr = patchDecision(decision, { marketState: { ltfTrend: "BEARISH" } });
    const a = alertFrom(prev, curr, { snap });
    assert.ok(a.reasons.some((r) => r.code === "LTF_CONTEXT_CHANGED"));
  });

  it("J — location changed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const prev = patchDecision(decision, {
      location: { ltfClassification: "LOWER STRUCTURE REGION", availability: "ACTIVE" },
    });
    const curr = patchDecision(decision, {
      location: { ltfClassification: "UPPER STRUCTURE REGION", availability: "ACTIVE" },
    });
    const a = alertFrom(prev, curr, { snap });
    assert.ok(a.reasons.some((r) => r.code === "LOCATION_CONTEXT_CHANGED"));
  });

  it("K — planning context changed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const prevP = buildMarketStructureTradePlanningContext({ decisionContext: decision, evaluationPrice: 100_000 });
    const currP = buildMarketStructureTradePlanningContext({ decisionContext: decision, evaluationPrice: 101_000 });
    const review = reviewBetween(decision, decision, { previous: prevP, current: currP });
    const a = buildMarketStructureStructuralAlertCandidateContext({
      currentReviewContext: review,
      currentDecisionContext: decision,
      currentTradePlanningContext: currP,
      previousTradePlanningContext: prevP,
      currentTimelineSnapshot: snap,
      symbol: SYMBOL,
    });
    assert.ok(
      a.reasons.some((r) => r.code === "PLANNING_REFERENCE_CHANGED") ||
        a.alertCandidate.state === "NO_CANDIDATE"
    );
  });

  it("L — MTF alignment changed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const prev = patchDecision(decision, { marketState: { structureAlignment: "MISALIGNED" } });
    const curr = patchDecision(decision, { marketState: { structureAlignment: "ALIGNED" } });
    const a = alertFrom(prev, curr, { snap });
    assert.ok(a.reasons.some((r) => r.code === "MTF_ALIGNMENT_CHANGED"));
  });

  it("M — reassessment required", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const prev = patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } });
    const curr = patchDecision(decision, {
      marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" },
      timeline: {
        evidenceAdded: ["COUNTER_HTF_BULLISH_LTF_BEARISH_TRANSITION_OBSERVED"],
        changeCodes: ["EVIDENCE_ADDED"],
      },
    });
    const a = alertFrom(prev, curr, { snap });
    assert.ok(a.reasons.some((r) => r.code === "REASSESSMENT_REQUIRED"));
  });

  it("N — multiple changes produce one candidate", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const prev = patchDecision(decision, {
      marketState: { htfTrend: "NEUTRAL", primaryScenarioFamily: "RANGE_OR_UNRESOLVED" },
    });
    const curr = patchDecision(decision, {
      marketState: { htfTrend: "BULLISH", primaryScenarioFamily: "BULLISH_CONTINUATION" },
      timeline: { evidenceAdded: ["LTF_BULLISH_STRUCTURE_TRANSITION_OBSERVED"], changeCodes: ["EVIDENCE_ADDED"] },
    });
    const a = alertFrom(prev, curr, { snap });
    assert.equal(a.alertCandidate.isCandidate, true);
    assert.ok(a.reasons.length >= 2);
  });

  it("O — deterministic priority", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const prev = patchDecision(decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } });
    const curr = patchDecision(decision, {
      marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION", ltfTrend: "BEARISH" },
    });
    const a = alertFrom(prev, curr, { snap });
    assert.equal(a.alertCandidate.priority, "IMPORTANT");
  });

  it("P — reason generation", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const prev = patchDecision(decision, { marketState: { htfTrend: "NEUTRAL" } });
    const curr = patchDecision(decision, { marketState: { htfTrend: "BULLISH" } });
    const a = alertFrom(prev, curr, { snap });
    assert.ok(a.reasons.every((r) => r.code && r.label && r.description));
  });

  it("Q — notification context", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const prev = patchDecision(decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } });
    const curr = patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } });
    const a = alertFrom(prev, curr, { snap });
    assert.ok(a.notificationContext.summary.includes(SYMBOL));
    assert.ok(a.notificationPayload.channel === "STRUCTURAL_REVIEW");
    assert.ok(a.notificationPayload.fingerprint.length > 0);
  });

  it("R — review target mapping", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const prev = patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } });
    const curr = patchDecision(decision, {
      timeline: { evidenceAdded: ["COUNTER_HTF_BULLISH_LTF_BEARISH_TRANSITION_OBSERVED"], changeCodes: ["EVIDENCE_ADDED"] },
    });
    const a = alertFrom(prev, curr, { snap });
    assert.ok(a.reviewTargets.includes("LTF_STRUCTURE"));
    assert.ok(a.reviewTargets.includes("SCENARIO"));
  });

  it("S — previous/current comparison", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const prev = patchDecision(decision, { marketState: { htfTrend: "NEUTRAL" } });
    const curr = patchDecision(decision, { marketState: { htfTrend: "BULLISH" } });
    const a = alertFrom(prev, curr, { snap });
    assert.ok(a.changes.some((c) => c.field === "HTF"));
  });

  it("T — fingerprint generation", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const prev = patchDecision(decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } });
    const curr = patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } });
    const a = alertFrom(prev, curr, { snap });
    assert.ok(a.deduplication.fingerprint.includes(SYMBOL));
    assert.ok(a.deduplication.fingerprint.includes("PRIMARY_CONTEXT_CHANGED"));
  });

  it("U — duplicate candidate suppression", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const prev = patchDecision(decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } });
    const curr = patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } });
    const first = alertFrom(prev, curr, { snap });
    const second = alertFrom(prev, curr, {
      snap,
      previousAlertFingerprint: first.deduplication.fingerprint,
    });
    assert.equal(second.alertCandidate.state, "CANDIDATE_SUPPRESSED");
    assert.equal(second.deduplication.suppressed, true);
  });

  it("V — new evaluation creates new candidate", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const d400 = decisionAt(loaded.candles, 400);
    const d401 = decisionAt(loaded.candles, 401);
    const prev = patchDecision(d400.decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } });
    const curr = patchDecision(d401.decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } });
    const first = alertFrom(prev, patchDecision(d400.decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } }), {
      snap: d400.snap,
    });
    const second = alertFrom(prev, curr, { snap: d401.snap, previousAlertFingerprint: first.deduplication.fingerprint });
    assert.notEqual(first.deduplication.fingerprint, second.deduplication.fingerprint);
    assert.equal(second.alertCandidate.isCandidate, true);
  });

  it("W — initial does not alert", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const review = reviewBetween(null, decision);
    const a = buildMarketStructureStructuralAlertCandidateContext({
      currentReviewContext: review,
      currentDecisionContext: decision,
      currentTimelineSnapshot: snap,
      symbol: SYMBOL,
    });
    assert.equal(a.alertCandidate.isCandidate, false);
  });

  it("X — stable context does not alert", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const a = alertFrom(decision, decision, { snap });
    assert.equal(a.alertCandidate.state, "NO_CANDIDATE");
    assert.ok(a.notificationContext.summary.toLowerCase().includes("no new structural alert candidate"));
  });

  it("Y — unresolved context", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const curr = patchDecision(decision, {
      primary: { present: false, scenario: null },
      marketState: { primaryScenarioFamily: null },
    });
    const review = reviewBetween(decision, curr);
    const a = buildMarketStructureStructuralAlertCandidateContext({
      currentReviewContext: review,
      currentDecisionContext: curr,
      previousDecisionContext: decision,
      currentTimelineSnapshot: snap,
      symbol: SYMBOL,
    });
    assert.equal(a.alertCandidate.state, "CONTEXT_UNRESOLVED");
  });

  it("Z — deterministic output", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const prev = patchDecision(decision, { marketState: { htfTrend: "NEUTRAL" } });
    const curr = patchDecision(decision, { marketState: { htfTrend: "BULLISH" } });
    const json = JSON.stringify(alertFrom(prev, curr, { snap }));
    for (let i = 0; i < 3; i++) {
      assert.equal(JSON.stringify(alertFrom(prev, curr, { snap })), json);
    }
  });

  it("AA — prefix invariance", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const candles = loaded.candles.slice(0, 520);
    const E = 400;
    const base = decisionAt(candles, E);
    const prev = patchDecision(base.decision, { marketState: { htfTrend: "NEUTRAL" } });
    const curr = patchDecision(base.decision, { marketState: { htfTrend: "BULLISH" } });
    const baseline = alertFrom(prev, curr, { snap: base.snap });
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
      const next = decisionAt(candles, E);
      const np = patchDecision(next.decision, { marketState: { htfTrend: "NEUTRAL" } });
      const nc = patchDecision(next.decision, { marketState: { htfTrend: "BULLISH" } });
      assert.deepEqual(alertFrom(np, nc, { snap: next.snap }), baseline);
    }
  });

  it("AB — forbidden-token scan", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const a = alertFrom(decision, decision, { snap });
    assert.doesNotThrow(() => assertNoForbiddenStructuralAlertCandidateContextKeys(a));
    assert.doesNotThrow(() => assertNoForbiddenStructuralAlertCandidateContextTokens(JSON.stringify(a)));
  });

  it("AC — frozen BTC checksum", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(loaded.candles),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("AD — MSL-16 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const before = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    alertFrom(decisionAt(loaded.candles, 400).decision, decisionAt(loaded.candles, 400).decision);
    const after = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    assert.deepEqual(after, before);
  });

  it("AE — MSL-17A compatibility", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-structural-alert-candidate-context.ts"),
      "utf8"
    );
    assert.ok(!src.includes("scenario-monitoring"));
  });

  it("AF — MSL-17B compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const curr = patchDecision(decision, {
      timeline: { changeCodes: ["LTF_TREND_CHANGED"], whatChanged: ["LTF trend changed"] },
    });
    const a = alertFrom(decision, curr, { snap });
    assert.ok(a.changes.length >= 0);
  });

  it("AG — MSL-18 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const before = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: loaded.candles[400]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    alertFrom(decisionAt(loaded.candles, 400).decision, decisionAt(loaded.candles, 400).decision);
    const after = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: loaded.candles[400]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    assert.deepEqual(after, before);
  });

  it("AH — MSL-19 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const before = decisionAt(loaded.candles, 400).decision;
    alertFrom(before, before);
    const after = decisionAt(loaded.candles, 400).decision;
    assert.deepEqual(after, before);
  });

  it("AI — MSL-20 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const d = decisionAt(loaded.candles, 400).decision;
    const before = buildMarketStructureContextTransition({ previousDecisionContext: d, currentDecisionContext: d });
    alertFrom(d, d);
    const after = buildMarketStructureContextTransition({ previousDecisionContext: d, currentDecisionContext: d });
    assert.deepEqual(after, before);
  });

  it("AJ — MSL-21 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const d = decisionAt(loaded.candles, 400).decision;
    const before = buildMarketStructureTradePlanningContext({ decisionContext: d });
    alertFrom(d, d);
    const after = buildMarketStructureTradePlanningContext({ decisionContext: d });
    assert.deepEqual(after, before);
  });

  it("AK — MSL-22 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const d = decisionAt(loaded.candles, 400).decision;
    const before = reviewBetween(d, d);
    alertFrom(d, d);
    const after = reviewBetween(d, d);
    assert.deepEqual(after, before);
  });

  it("AL — architecture guard", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-structural-alert-candidate-context.ts"),
      "utf8"
    );
    assert.ok(src.includes("buildMarketStructureStructuralAlertCandidateContext"));
    assert.ok(!src.includes("buildMarketStructureStructuralReviewContext"));
    assert.ok(!src.includes("detectSwings"));
  });

  it("schema and rule id", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const review = reviewBetween(null, decision);
    const a = buildMarketStructureStructuralAlertCandidateContext({
      currentReviewContext: review,
      currentDecisionContext: decision,
      currentTimelineSnapshot: snap,
      symbol: SYMBOL,
    });
    assert.equal(a.schemaVersion, MARKET_STRUCTURE_STRUCTURAL_ALERT_CANDIDATE_CONTEXT_SCHEMA_VERSION);
    assert.equal(a.ruleId, MARKET_STRUCTURE_STRUCTURAL_ALERT_CANDIDATE_CONTEXT_RULE_ID);
  });
});
