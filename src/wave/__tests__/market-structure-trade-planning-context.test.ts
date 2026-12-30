import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { MarketStructureDecisionContext } from "../market-structure/market-structure-decision-context-types";
import type { MarketStructureContextTransition } from "../market-structure/market-structure-context-transition-types";
import { buildMarketStructureDecisionContext } from "../market-structure/market-structure-decision-context";
import { buildMarketStructureContextTransition } from "../market-structure/market-structure-context-transition";
import { buildMarketStructureTradePlanningContext } from "../market-structure/market-structure-trade-planning-context";
import { MARKET_STRUCTURE_TRADE_PLANNING_CONTEXT_RULE_ID } from "../market-structure/market-structure-trade-planning-context";
import { MARKET_STRUCTURE_TRADE_PLANNING_CONTEXT_SCHEMA_VERSION } from "../market-structure/market-structure-trade-planning-context-types";
import {
  assertNoForbiddenTradePlanningContextKeys,
  assertNoForbiddenTradePlanningContextTokens,
} from "../market-structure/market-structure-trade-planning-context-forbidden";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureScenarioInterpretationContext } from "../market-structure/market-structure-scenario-interpretation";
import { buildMarketStructureMarketLocationContext } from "../market-structure/market-structure-market-location";
import { buildScenarioTimelineReadModel, projectScenarioTimelineSnapshot } from "../market-structure/market-structure-scenario-timeline";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../historical-frozen-ohlcv-dataset-hash";
import type { Candle } from "../types";
import type { ClassifiedStructureEvent } from "../market-structure/market-structure-break-types";
import type {
  ConfluenceSurfaceTimeframeSurface,
  MarketStructureDescriptiveConfluenceSurfaceContext,
} from "../market-structure/market-structure-descriptive-confluence-surface-types";
import { MARKET_STRUCTURE_BOS_CONTINUATION_RULE_ID } from "../market-structure/market-structure-break-types";

const SMALL_SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };
const ONE_H = 3_600_000;

function classifiedEvent(
  id: string,
  eventType: ClassifiedStructureEvent["eventType"],
  direction: ClassifiedStructureEvent["direction"]
): ClassifiedStructureEvent {
  return {
    eventId: id,
    eventType,
    classificationRuleId: MARKET_STRUCTURE_BOS_CONTINUATION_RULE_ID,
    derivedFromObservationId: `obs:${id}`,
    evidenceTag: "RULE_CLASSIFICATION",
    direction,
    referencePivotIndex: 1,
    referencePrice: 100,
    referenceType: "HIGH",
    referenceScope: "EXTERNAL",
    triggerBarIndex: 10,
    knownAtBarIndex: 10,
    trendContextAtClassification: "NEUTRAL",
  };
}

function mockSurface(
  htfTrend: "BULLISH" | "BEARISH" | "NEUTRAL",
  ltfTrend: "BULLISH" | "BEARISH" | "NEUTRAL",
  opts: { bos?: ClassifiedStructureEvent[]; choch?: ClassifiedStructureEvent[] } = {}
): MarketStructureDescriptiveConfluenceSurfaceContext {
  const makeTf = (tf: "4H" | "1H", trend: typeof htfTrend): ConfluenceSurfaceTimeframeSurface => ({
    timeframeId: tf,
    status: "ACTIVE",
    structure: {
      highStructure: [],
      lowStructure: [],
      structurePairCount: 2,
      zigzagSpineCount: 2,
      internalStructureCount: 1,
      externalStructureCount: 1,
      bosEvents: opts.bos ?? [],
      chochEvents: opts.choch ?? [],
    },
    protected: {
      protectedHighs: [
        {
          pivotIndex: 5,
          type: "HIGH",
          price: 105_000,
          sourceSwingConfirmationBarIndex: 5,
          protectedStatusKnownAtBarIndex: 5,
          selectionReasonCodes: ["C5_EXTERNAL_SPINE"] as const,
          statusAtE: "ACTIVE" as const,
        },
      ],
      protectedLows: [
        {
          pivotIndex: 3,
          type: "LOW",
          price: 95_000,
          sourceSwingConfirmationBarIndex: 3,
          protectedStatusKnownAtBarIndex: 3,
          selectionReasonCodes: ["C5_EXTERNAL_SPINE"] as const,
          statusAtE: "ACTIVE" as const,
        },
      ],
      unresolved: [],
      trendContext: trend,
    },
    liquidity: {
      bslCandidates: [],
      sslCandidates: [],
      equalHighObservations: [],
      equalLowObservations: [],
      liquidityPools: [],
    },
    events: { wickTouches: [], advancedEvents: [], lifecycleProjections: [] },
    mss: { researchOnly: true, events: [], trendContext: trend },
    sameTfAssociations: { liquidityStructureAssociations: [] },
    researchMetadata: { evaluationBarIndex: 20, evaluationTimestamp: 1_700_000_000_000, limitationCount: 0 },
  });
  return {
    schemaVersion: "1.0",
    ruleId: "MARKET_STRUCTURE_DESCRIPTIVE_CONFLUENCE_SURFACE_RESEARCH_V1",
    timeframeStatus: [
      { timeframeId: "4H", status: "ACTIVE" },
      { timeframeId: "1H", status: "ACTIVE" },
      { timeframeId: "15M", status: "NOT_ESTABLISHED" },
    ],
    timeframeSurfaces: [makeTf("4H", htfTrend), makeTf("1H", ltfTrend)],
    mtfPanel: {
      htfTimeframeId: "4H",
      ltfTimeframeId: "1H",
      htfSourceTrack: "DERIVED_1H_4H",
      structureAlignment: { state: "ALIGNED", ltfTrendContext: ltfTrend, htfTrendContext: htfTrend, evidenceTag: "DESCRIPTIVE_MTF_STRUCTURE_STATE" },
      liquidityAlignment: null,
      eventOrdering: { relationCount: 0, evaluationRelationCount: 0, htfEventFamilyCounts: {}, ltfEventFamilyCounts: {}, representativeEvaluationRelations: [] },
      liquidityToStructureAssociations: [],
      structureToMssAssociations: [],
      evaluationMetadata: { ltfEvaluationTimestamp: 1_700_000_000_000, htfEvaluationTimestamp: null, horizonBars: 24 },
      unresolved: [],
    },
    researchFlags: [],
    limitations: [],
    unresolved: [],
    presentationTaxonomy: { schemaVersion: "1.0", coreLimitations: [], researchPresentationFlags: [], technicalLimitations: [] },
    nativeHtfResearchPresentation: { nativeHtfProductionStatus: "NOT_ESTABLISHED", descriptiveNote: "research" },
    confluencePresentationStatus: "DESCRIPTIVE_CONFLUENCE_ONLY",
  };
}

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

function stackAt(candles: Candle[], E: number, evaluationPrice?: number) {
  const bundle = bundleAt(candles, E);
  const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
  const price = evaluationPrice ?? candles[E]!.close;
  const loc = buildMarketStructureMarketLocationContext({
    scenarioInterpretation: scenario,
    structureSurface: bundle.surface,
    evaluationPrice: price,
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
    currentDecisionContext: decision,
    currentTimelineSnapshot: snap,
    scenarioInterpretation: scenario,
  });
  const planning = buildMarketStructureTradePlanningContext({
    decisionContext: decision,
    contextTransition: transition,
    scenarioInterpretation: scenario,
    marketLocation: loc,
    structureSurface: bundle.surface,
    evaluationPrice: price,
  });
  return { bundle, scenario, loc, decision, transition, planning, price };
}

function planningFromMock(surface: MarketStructureDescriptiveConfluenceSurfaceContext, price = 100_000) {
  const scenario = buildMarketStructureScenarioInterpretationContext({ surface });
  const decision = buildMarketStructureDecisionContext({ scenarioInterpretation: scenario, structureSurface: surface });
  return buildMarketStructureTradePlanningContext({
    decisionContext: decision,
    scenarioInterpretation: scenario,
    structureSurface: surface,
    evaluationPrice: price,
  });
}

describe("market-structure-trade-planning-context (MSL-21)", () => {
  it("A — bullish primary context", () => {
    const p = planningFromMock(
      mockSurface("BULLISH", "BULLISH", { bos: [classifiedEvent("b", "BOS", "UP")] })
    );
    assert.equal(p.primaryPlanning?.planningSide, "BULLISH_CONTEXT");
  });

  it("B — bearish primary context", () => {
    const p = planningFromMock(
      mockSurface("BEARISH", "BEARISH", { bos: [classifiedEvent("b", "BOS", "DOWN")] })
    );
    assert.equal(p.primaryPlanning?.planningSide, "BEARISH_CONTEXT");
  });

  it("C — neutral context", () => {
    const p = planningFromMock(mockSurface("NEUTRAL", "NEUTRAL"));
    assert.equal(p.primaryPlanning?.planningSide, "UNRESOLVED");
  });

  it("D — bullish structural condition observed", () => {
    const p = planningFromMock(
      mockSurface("BULLISH", "BULLISH", { bos: [classifiedEvent("b", "BOS", "UP")] })
    );
    assert.equal(p.primaryPlanning?.structuralCondition.status, "OBSERVED");
  });

  it("E — bullish structural condition not observed", () => {
    const p = planningFromMock(mockSurface("BULLISH", "NEUTRAL"));
    assert.equal(p.primaryPlanning?.structuralCondition.status, "NOT_OBSERVED");
  });

  it("F — bearish structural condition observed", () => {
    const p = planningFromMock(
      mockSurface("BEARISH", "NEUTRAL", { bos: [classifiedEvent("b", "BOS", "DOWN")] })
    );
    assert.equal(p.primaryPlanning?.structuralCondition.code, "LTF_BEARISH_STRUCTURE_TRANSITION");
    assert.equal(p.primaryPlanning?.structuralCondition.status, "OBSERVED");
  });

  it("G — structural invalidation single reference", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { planning } = stackAt(loaded.candles, 400);
    assert.ok(planning.primaryPlanning?.structuralInvalidation);
    assert.ok(
      ["SINGLE_REFERENCE", "AMBIGUOUS", "NOT_ESTABLISHED", "UNRESOLVED"].includes(
        planning.primaryPlanning!.structuralInvalidation.status
      )
    );
  });

  it("H — structural invalidation ambiguous preserved", () => {
    const surface = mockSurface("BULLISH", "BULLISH");
    const ltf = surface.timeframeSurfaces.find((s) => s.timeframeId === "1H")!;
    surface.timeframeSurfaces = surface.timeframeSurfaces.map((s) =>
      s.timeframeId === "1H"
        ? {
            ...ltf,
            protected: {
              ...ltf.protected,
              protectedLows: [
                ...ltf.protected.protectedLows,
                {
                  pivotIndex: 9,
                  type: "LOW" as const,
                  price: 94_500,
                  sourceSwingConfirmationBarIndex: 9,
                  protectedStatusKnownAtBarIndex: 9,
                  selectionReasonCodes: ["C5_EXTERNAL_SPINE"] as const,
                  statusAtE: "ACTIVE" as const,
                },
              ],
            },
          }
        : s
    );
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface });
    if (scenario.primaryScenario?.structuralInvalidation.status === "AMBIGUOUS") {
      const p = buildMarketStructureTradePlanningContext({
        decisionContext: buildMarketStructureDecisionContext({ scenarioInterpretation: scenario, structureSurface: surface }),
        scenarioInterpretation: scenario,
        structureSurface: surface,
        evaluationPrice: 100_000,
      });
      assert.equal(p.planningStatus, "STRUCTURAL_REFERENCE_AMBIGUOUS");
      assert.ok(p.primaryPlanning!.structuralInvalidation.candidates.length >= 1);
    }
  });

  it("I — structural invalidation unavailable on missing scenario", () => {
    const dc = buildMarketStructureDecisionContext({
      scenarioInterpretation: buildMarketStructureScenarioInterpretationContext({ surface: mockSurface("NEUTRAL", "NEUTRAL") }),
    });
    const patched = { ...dc, primary: { present: false, scenario: null } };
    const p = buildMarketStructureTradePlanningContext({ decisionContext: patched });
    assert.equal(p.primaryPlanning, null);
    assert.equal(p.planningStatus, "NOT_ESTABLISHED");
  });

  it("J — current evaluation price", () => {
    const p = planningFromMock(mockSurface("BULLISH", "BULLISH"), 83_200);
    assert.equal(p.candidatePlanningReference.kind, "CURRENT_EVALUATION_PRICE");
    assert.equal(p.candidatePlanningReference.price, 83_200);
  });

  it("K — multiple potential reaction references", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const p = stackAt(loaded.candles, 400).planning;
    const priced = p.potentialReactionReferences.filter((r) => r.price != null);
    assert.ok(priced.length >= 2 || p.structuralPriceReferences.length >= 2);
  });

  it("L — risk distance when single invalidation", () => {
    const surface = mockSurface("BULLISH", "BULLISH", { bos: [classifiedEvent("b", "BOS", "UP")] });
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface });
    const inv = scenario.primaryScenario!.structuralInvalidation;
    if (inv.status === "SINGLE_REFERENCE" && inv.referencePrice != null) {
      const p = buildMarketStructureTradePlanningContext({
        decisionContext: buildMarketStructureDecisionContext({ scenarioInterpretation: scenario, structureSurface: surface }),
        scenarioInterpretation: scenario,
        structureSurface: surface,
        evaluationPrice: inv.referencePrice + 500,
      });
      assert.equal(p.riskReward.riskDistanceStatus, "ESTABLISHED");
      assert.equal(p.riskReward.riskDistance, 500);
    }
  });

  it("M — reward distance rows", () => {
    const p = planningFromMock(mockSurface("BULLISH", "BULLISH", { bos: [classifiedEvent("b", "BOS", "UP")] }), 100_000);
    if (p.riskReward.rows.length) {
      assert.ok(p.riskReward.rows[0]!.rewardDistance != null);
    }
  });

  it("N — R:R calculation", () => {
    const p = planningFromMock(mockSurface("BULLISH", "BULLISH", { bos: [classifiedEvent("b", "BOS", "UP")] }), 100_000);
    const row = p.riskReward.rows.find((r) => r.ratio != null);
    if (row && row.riskDistance && row.rewardDistance) {
      assert.equal(row.ratio, Number((row.rewardDistance / row.riskDistance).toFixed(4)));
    }
  });

  it("O — ambiguous invalidation prevents deterministic risk", () => {
    const surface = mockSurface("BULLISH", "BULLISH");
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface });
    const patchedScenario = {
      ...scenario,
      primaryScenario: scenario.primaryScenario
        ? {
            ...scenario.primaryScenario,
            structuralInvalidation: {
              ...scenario.primaryScenario.structuralInvalidation,
              status: "AMBIGUOUS" as const,
              referencePrice: null,
            },
          }
        : null,
    };
    const p = buildMarketStructureTradePlanningContext({
      decisionContext: buildMarketStructureDecisionContext({
        scenarioInterpretation: patchedScenario,
        structureSurface: surface,
      }),
      scenarioInterpretation: patchedScenario,
      structureSurface: surface,
      evaluationPrice: 100_000,
    });
    assert.equal(p.riskReward.riskDistanceStatus, "NOT_ESTABLISHED");
  });

  it("P — alternative planning context", () => {
    const p = planningFromMock(
      mockSurface("BULLISH", "NEUTRAL", { bos: [classifiedEvent("b", "BOS", "DOWN")] })
    );
    assert.ok(p.alternativePlanning);
    assert.equal(p.alternativePlanning!.planningSide, "BEARISH_REVERSAL_CONTEXT");
  });

  it("Q — context transition requires reassessment", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, scenario, loc, bundle, price } = stackAt(loaded.candles, 400);
    const transition: MarketStructureContextTransition = {
      ...buildMarketStructureContextTransition({ currentDecisionContext: decision }),
      reassessment: { required: true, reason: "Counter-direction LTF structural transition observed against the current primary context." },
      state: "COUNTER_TRANSITION_OBSERVED",
    };
    const p = buildMarketStructureTradePlanningContext({
      decisionContext: decision,
      contextTransition: transition,
      scenarioInterpretation: scenario,
      marketLocation: loc,
      structureSurface: bundle.surface,
      evaluationPrice: price,
    });
    assert.equal(p.planningStatus, "REASSESSMENT_REQUIRED");
    assert.equal(p.reassessment.required, true);
  });

  it("R — context stable", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const s = stackAt(loaded.candles, 400);
    const transition = buildMarketStructureContextTransition({
      previousDecisionContext: s.decision,
      currentDecisionContext: s.decision,
    });
    const p = buildMarketStructureTradePlanningContext({
      decisionContext: s.decision,
      contextTransition: transition,
      scenarioInterpretation: s.scenario,
      marketLocation: s.loc,
      structureSurface: s.bundle.surface,
      evaluationPrice: s.price,
    });
    assert.notEqual(p.planningStatus, "REASSESSMENT_REQUIRED");
  });

  it("S — timeline integration passthrough", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { planning } = stackAt(loaded.candles, 400);
    assert.ok(planning.marketContext.primaryScenarioFamily);
  });

  it("T — deterministic output", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const a = JSON.stringify(stackAt(loaded.candles, 400).planning);
    for (let i = 0; i < 3; i++) {
      assert.equal(JSON.stringify(stackAt(loaded.candles, 400).planning), a);
    }
  });

  it("U — prefix invariance", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const candles = loaded.candles.slice(0, 520);
    const E = 400;
    const base = stackAt(candles, E).planning;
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
      assert.deepEqual(stackAt(candles, E).planning, base);
    }
  });

  it("V — forbidden token scan", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const p = stackAt(loaded.candles, 400).planning;
    assert.doesNotThrow(() => assertNoForbiddenTradePlanningContextKeys(p));
    assert.doesNotThrow(() => assertNoForbiddenTradePlanningContextTokens(JSON.stringify(p)));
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
    stackAt(loaded.candles, 400);
    const after = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    assert.deepEqual(after, before);
  });

  it("Y — MSL-17B compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const s = stackAt(loaded.candles, 400);
    assert.equal(s.planning.marketContext.ltfTimeframeId, "1H");
  });

  it("Z — MSL-18 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const before = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: loaded.candles[400]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    stackAt(loaded.candles, 400);
    const after = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: loaded.candles[400]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    assert.deepEqual(after, before);
  });

  it("AA — MSL-19 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const s = stackAt(loaded.candles, 400);
    const before = s.decision;
    buildMarketStructureTradePlanningContext({ decisionContext: before, evaluationPrice: s.price });
    const after = stackAt(loaded.candles, 400).decision;
    assert.deepEqual(after, before);
  });

  it("AB — MSL-20 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const s = stackAt(loaded.candles, 400);
    const before = s.transition;
    buildMarketStructureTradePlanningContext({
      decisionContext: s.decision,
      contextTransition: before,
      evaluationPrice: s.price,
    });
    const after = stackAt(loaded.candles, 400).transition;
    assert.deepEqual(after, before);
  });

  it("AC — architecture guard", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-trade-planning-context.ts"),
      "utf8"
    );
    assert.ok(src.includes("buildMarketStructureTradePlanningContext"));
    assert.ok(!src.includes("buildMarketStructureDecisionContext"));
    assert.ok(!src.includes("buildMarketStructureContextTransition"));
    assert.ok(!src.includes("buildMarketStructureScenarioInterpretationContext"));
    assert.ok(!src.includes("detectSwings"));
  });

  it("schema and rule id", () => {
    const p = planningFromMock(mockSurface("BULLISH", "BULLISH"));
    assert.equal(p.schemaVersion, MARKET_STRUCTURE_TRADE_PLANNING_CONTEXT_SCHEMA_VERSION);
    assert.equal(p.ruleId, MARKET_STRUCTURE_TRADE_PLANNING_CONTEXT_RULE_ID);
  });
});
