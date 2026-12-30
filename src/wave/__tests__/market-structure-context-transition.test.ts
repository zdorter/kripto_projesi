import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { MarketStructureDecisionContext } from "../market-structure/market-structure-decision-context-types";
import { buildMarketStructureDecisionContext } from "../market-structure/market-structure-decision-context";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureScenarioInterpretationContext } from "../market-structure/market-structure-scenario-interpretation";
import { buildMarketStructureMarketLocationContext } from "../market-structure/market-structure-market-location";
import {
  buildScenarioTimelineReadModel,
  projectScenarioTimelineSnapshot,
} from "../market-structure/market-structure-scenario-timeline";
import {
  assertNoForbiddenContextTransitionKeys,
  assertNoForbiddenContextTransitionTokens,
} from "../market-structure/market-structure-context-transition-forbidden";
import {
  buildMarketStructureContextTransition,
  MARKET_STRUCTURE_CONTEXT_TRANSITION_RULE_ID,
} from "../market-structure/market-structure-context-transition";
import { MARKET_STRUCTURE_CONTEXT_TRANSITION_SCHEMA_VERSION } from "../market-structure/market-structure-context-transition-types";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../historical-frozen-ohlcv-dataset-hash";
import type { Candle } from "../types";
import type { ScenarioTimelineSnapshotV1 } from "../market-structure/market-structure-scenario-timeline-types";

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
  }
): MarketStructureDecisionContext {
  return {
    ...base,
    marketState: { ...base.marketState, ...patch.marketState },
    timeline: { ...base.timeline, ...patch.timeline },
    marketLocationSection: { ...base.marketLocationSection, ...patch.location },
  };
}

function transition(
  previous: MarketStructureDecisionContext | null,
  current: MarketStructureDecisionContext,
  extra?: {
    scenarioInterpretation?: ReturnType<typeof buildMarketStructureScenarioInterpretationContext>;
    previousTimelineSnapshot?: ScenarioTimelineSnapshotV1 | null;
    currentTimelineSnapshot?: ScenarioTimelineSnapshotV1 | null;
  }
) {
  return buildMarketStructureContextTransition({
    previousDecisionContext: previous,
    currentDecisionContext: current,
    scenarioInterpretation: extra?.scenarioInterpretation ?? null,
    previousTimelineSnapshot: extra?.previousTimelineSnapshot ?? null,
    currentTimelineSnapshot: extra?.currentTimelineSnapshot ?? null,
  });
}

describe("market-structure-context-transition (MSL-20)", () => {
  it("A — INITIAL without previous context", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const current = decisionAt(loaded.candles, 400);
    const t = transition(null, current);
    assert.equal(t.state, "INITIAL");
    assert.equal(t.transition.category, "INITIAL");
    assert.equal(t.previousContext, null);
  });

  it("B — CONTEXT_STABLE when previous/current match", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const current = decisionAt(loaded.candles, 400);
    const t = transition(current, current);
    assert.equal(t.state, "CONTEXT_STABLE");
    assert.equal(t.transition.detected, false);
  });

  it("C — HTF trend change surfaced in changes", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prev = patchDecision(base, { marketState: { htfTrend: "NEUTRAL" } });
    const curr = patchDecision(base, { marketState: { htfTrend: "BULLISH" } });
    const t = transition(prev, curr);
    assert.ok(t.transition.changes.some((c) => c.includes("HTF trend")));
    assert.notEqual(t.state, "INITIAL");
  });

  it("D — PRIMARY_CONTEXT_CHANGED", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prev = patchDecision(base, {
      marketState: {
        primaryScenarioFamily: "RANGE_OR_UNRESOLVED",
        primaryScenarioStatus: "UNRESOLVED",
      },
    });
    const curr = patchDecision(base, {
      marketState: {
        primaryScenarioFamily: "BULLISH_CONTINUATION",
        primaryScenarioStatus: "WAITING_FOR_TRANSITION",
      },
    });
    const t = transition(prev, curr);
    assert.equal(t.state, "PRIMARY_CONTEXT_CHANGED");
    assert.equal(t.primary.contextChanged, true);
    assert.equal(t.reassessment.required, true);
  });

  it("E — SUPPORTING_TRANSITION_OBSERVED", () => {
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
    const t = transition(prev, curr, {
      scenarioInterpretation: scenario,
    });
    assert.equal(t.state, "SUPPORTING_TRANSITION_OBSERVED");
  });

  it("F — COUNTER_TRANSITION_OBSERVED", () => {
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
    const t = transition(prev, curr);
    assert.equal(t.state, "COUNTER_TRANSITION_OBSERVED");
    assert.equal(t.reassessment.required, true);
  });

  it("G — ALTERNATIVE_CONTEXT_OBSERVED", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prev = patchDecision(base, {
      marketState: { alternativeScenarioStatus: "WAITING_FOR_TRANSITION" },
    });
    const curr = patchDecision(base, {
      marketState: { alternativeScenarioStatus: "ACTIVE_CONTEXT" },
    });
    const t = transition(prev, curr);
    assert.equal(t.state, "ALTERNATIVE_CONTEXT_OBSERVED");
  });

  it("H — required transition changed via timeline codes", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const curr = patchDecision(base, {
      timeline: { changeCodes: ["REQUIRED_TRANSITION_CHANGED"], whatChanged: ["Required transition changed"] },
    });
    const t = transition(base, curr);
    assert.ok(t.transition.changes.some((c) => c.toLowerCase().includes("required transition")));
  });

  it("I — location changed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prev = patchDecision(base, {
      location: { ltfClassification: "LOWER STRUCTURE REGION", availability: "ACTIVE" },
      marketState: { currentMarketLocationSummary: "LOWER STRUCTURE REGION" },
    });
    const curr = patchDecision(base, {
      location: { ltfClassification: "UPPER STRUCTURE REGION", availability: "ACTIVE" },
      marketState: { currentMarketLocationSummary: "UPPER STRUCTURE REGION" },
    });
    const t = transition(prev, curr);
    assert.equal(t.structuralContext.locationChanged, true);
    assert.ok(t.transition.changes.some((c) => c.startsWith("Market location:")));
  });

  it("J — protected reference summary passthrough", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const t = transition(null, base);
    assert.ok(Array.isArray(t.structuralContext.protectedReferences));
  });

  it("K — timeline diff integration", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const s1 = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const snap1 = projectScenarioTimelineSnapshot({ interpretation: s1, evaluationBarIndex: 399 });
    const s2 = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const snap2 = projectScenarioTimelineSnapshot({ interpretation: s2, evaluationBarIndex: 400 });
    const timeline = buildScenarioTimelineReadModel({ snapshots: [snap1, snap2] });
    const curr = buildMarketStructureDecisionContext({
      scenarioInterpretation: s2,
      scenarioTimeline: timeline,
      structureSurface: bundle.surface,
    });
    const prev = patchDecision(curr, {
      marketState: { primaryScenarioFamily: snap1.primaryFamily, htfTrend: snap1.htfTrend },
    });
    const t = transition(prev, curr, {
      previousTimelineSnapshot: snap1,
      currentTimelineSnapshot: snap2,
    });
    assert.equal(t.timeline.available, true);
    assert.ok(t.timeline.changeCodes.length >= 0);
  });

  it("L — timeline unavailable", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const curr = buildMarketStructureDecisionContext({ scenarioInterpretation: scenario });
    const t = transition(null, curr);
    assert.equal(t.timeline.available, false);
    assert.ok(t.unresolved.some((u) => u.code === "TIMELINE_NOT_AVAILABLE"));
  });

  it("M — evidence added/removed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const curr = patchDecision(base, {
      timeline: {
        evidenceAdded: ["HTF_PROTECTED_HIGH_PRESENT"],
        evidenceRemoved: ["LTF_NO_BOS"],
        changeCodes: ["EVIDENCE_ADDED", "EVIDENCE_REMOVED"],
      },
    });
    const t = transition(base, curr);
    assert.ok(t.transition.changes.some((c) => c === "Evidence added"));
  });

  it("N — MTF alignment changed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const prev = patchDecision(base, { marketState: { structureAlignment: "NEUTRAL" } });
    const curr = patchDecision(base, { marketState: { structureAlignment: "ALIGNED" } });
    const t = transition(prev, curr);
    assert.ok(
      t.transition.changes.some((c) => c.toLowerCase().includes("structure alignment"))
    );
  });

  it("O — unresolved change code", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const base = decisionAt(loaded.candles, 400);
    const curr = patchDecision(base, {
      timeline: { changeCodes: ["UNRESOLVED_CHANGED"], whatChanged: ["Unresolved changed"] },
    });
    const t = transition(base, curr);
    assert.ok(t.transition.changes.some((c) => c.toLowerCase().includes("unresolved")));
  });

  it("P — determinism ×3", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const prev = decisionAt(loaded.candles, 399);
    const curr = decisionAt(loaded.candles, 400);
    const a = JSON.stringify(transition(prev, curr));
    for (let i = 0; i < 3; i++) {
      assert.equal(JSON.stringify(transition(prev, curr)), a);
    }
  });

  it("Q — prefix invariance at fixed E", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const candles = loaded.candles.slice(0, 520);
    const E = 400;
    const prev = decisionAt(candles, E - 1);
    const curr = decisionAt(candles, E);
    const base = transition(prev, curr);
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
      assert.deepEqual(transition(decisionAt(candles, E - 1), decisionAt(candles, E)), base);
    }
  });

  it("R — forbidden token scan", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const prev = decisionAt(loaded.candles, 399);
    const curr = decisionAt(loaded.candles, 400);
    const t = transition(prev, curr);
    assert.doesNotThrow(() => assertNoForbiddenContextTransitionKeys(t));
    assert.doesNotThrow(() => assertNoForbiddenContextTransitionTokens(JSON.stringify(t)));
  });

  it("S — frozen BTC checksum unchanged", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(loaded.candles),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("T — MSL-16 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const before = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const curr = decisionAt(loaded.candles, 400);
    transition(null, curr);
    const after = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    assert.deepEqual(after, before);
  });

  it("U — MSL-17B compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const snap = projectScenarioTimelineSnapshot({ interpretation: scenario, evaluationBarIndex: 400 });
    const timeline = buildScenarioTimelineReadModel({ snapshots: [snap] });
    transition(null, decisionAt(loaded.candles, 400));
    assert.equal(timeline.entries.length, 1);
  });

  it("V — MSL-18 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const before = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: loaded.candles[400]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    transition(null, decisionAt(loaded.candles, 400));
    const after = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: loaded.candles[400]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    assert.deepEqual(after, before);
  });

  it("W — MSL-19 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const before = decisionAt(loaded.candles, 400);
    transition(null, before);
    const after = decisionAt(loaded.candles, 400);
    assert.deepEqual(after, before);
  });

  it("X — architecture guard", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-context-transition.ts"),
      "utf8"
    );
    assert.ok(src.includes("buildMarketStructureContextTransition"));
    assert.ok(!src.includes("buildMarketStructureDecisionContext"));
    assert.ok(!src.includes("buildMarketStructureScenarioInterpretationContext"));
    assert.ok(!src.includes("buildMarketStructureMarketLocationContext"));
    assert.ok(!src.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
    assert.ok(!src.includes("detectSwings"));
  });

  it("schema and rule id", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const t = transition(null, decisionAt(loaded.candles, 400));
    assert.equal(t.schemaVersion, MARKET_STRUCTURE_CONTEXT_TRANSITION_SCHEMA_VERSION);
    assert.equal(t.ruleId, MARKET_STRUCTURE_CONTEXT_TRANSITION_RULE_ID);
  });
});
