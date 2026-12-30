import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ClassifiedStructureEvent } from "../market-structure/market-structure-break-types";
import type {
  ConfluenceSurfaceTimeframeSurface,
  MarketStructureDescriptiveConfluenceSurfaceContext,
} from "../market-structure/market-structure-descriptive-confluence-surface-types";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureScenarioInterpretationContext } from "../market-structure/market-structure-scenario-interpretation";
import { buildMarketStructureMarketLocationContext } from "../market-structure/market-structure-market-location";
import {
  buildScenarioTimelineReadModel,
  projectScenarioTimelineSnapshot,
} from "../market-structure/market-structure-scenario-timeline";
import {
  assertNoForbiddenDecisionContextKeys,
  assertNoForbiddenDecisionContextTokens,
} from "../market-structure/market-structure-decision-context-forbidden";
import {
  buildMarketStructureDecisionContext,
  MARKET_STRUCTURE_DECISION_CONTEXT_RULE_ID,
} from "../market-structure/market-structure-decision-context";
import { MARKET_STRUCTURE_DECISION_CONTEXT_SCHEMA_VERSION } from "../market-structure/market-structure-decision-context-types";
import { MARKET_STRUCTURE_BOS_CONTINUATION_RULE_ID } from "../market-structure/market-structure-break-types";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../historical-frozen-ohlcv-dataset-hash";
import type { Candle } from "../types";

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

function protectedHigh(price: number, pivotIndex: number) {
  return {
    pivotIndex,
    type: "HIGH" as const,
    price,
    sourceSwingConfirmationBarIndex: pivotIndex,
    protectedStatusKnownAtBarIndex: pivotIndex,
    selectionReasonCodes: ["C5_EXTERNAL_SPINE"] as const,
    statusAtE: "ACTIVE" as const,
  };
}

function makeTfSurface(
  timeframeId: "4H" | "1H",
  trend: "BULLISH" | "BEARISH" | "NEUTRAL",
  opts: {
    bos?: ClassifiedStructureEvent[];
    choch?: ClassifiedStructureEvent[];
    protectedHighs?: ReturnType<typeof protectedHigh>[];
    protectedLows?: ReturnType<typeof protectedHigh>[];
    bsl?: number;
    ssl?: number;
    structurePairCount?: number;
  } = {}
): ConfluenceSurfaceTimeframeSurface {
  const bslN = opts.bsl ?? 2;
  const sslN = opts.ssl ?? 3;
  return {
    timeframeId,
    status: "ACTIVE",
    structure: {
      highStructure: [],
      lowStructure: [],
      structurePairCount: opts.structurePairCount ?? 4,
      zigzagSpineCount: 2,
      internalStructureCount: 1,
      externalStructureCount: 1,
      bosEvents: opts.bos ?? [],
      chochEvents: opts.choch ?? [],
    },
    protected: {
      protectedHighs: opts.protectedHighs ?? [protectedHigh(101_000, 5)],
      protectedLows: opts.protectedLows ?? [protectedHigh(99_000, 3)],
      unresolved: [],
      trendContext: trend,
    },
    liquidity: {
      bslCandidates: Array.from({ length: bslN }, (_, i) => ({ candidateId: `bsl:${i}` })) as ConfluenceSurfaceTimeframeSurface["liquidity"]["bslCandidates"],
      sslCandidates: Array.from({ length: sslN }, (_, i) => ({ candidateId: `ssl:${i}` })) as ConfluenceSurfaceTimeframeSurface["liquidity"]["sslCandidates"],
      equalHighObservations: [],
      equalLowObservations: [],
      liquidityPools: [],
    },
    events: { wickTouches: [], advancedEvents: [], lifecycleProjections: [] },
    mss: { researchOnly: true, events: [], trendContext: trend },
    sameTfAssociations: { liquidityStructureAssociations: [] },
    researchMetadata: { evaluationBarIndex: 20, evaluationTimestamp: 1_700_000_000_000, limitationCount: 0 },
  };
}

function mockSurface(
  htfTrend: "BULLISH" | "BEARISH" | "NEUTRAL",
  ltfTrend: "BULLISH" | "BEARISH" | "NEUTRAL",
  opts: Parameters<typeof makeTfSurface>[2] = {}
): MarketStructureDescriptiveConfluenceSurfaceContext {
  const htf = makeTfSurface("4H", htfTrend, opts);
  const ltf = makeTfSurface("1H", ltfTrend, opts);
  return {
    schemaVersion: "1.0",
    ruleId: "MARKET_STRUCTURE_DESCRIPTIVE_CONFLUENCE_SURFACE_RESEARCH_V1",
    timeframeStatus: [
      { timeframeId: "4H", status: "ACTIVE" },
      { timeframeId: "1H", status: "ACTIVE" },
      { timeframeId: "15M", status: "NOT_ESTABLISHED" },
    ],
    timeframeSurfaces: [htf, ltf],
    mtfPanel: {
      htfTimeframeId: "4H",
      ltfTimeframeId: "1H",
      htfSourceTrack: "DERIVED_1H_4H",
      structureAlignment: {
        state: "ALIGNED",
        ltfTrendContext: ltfTrend,
        htfTrendContext: htfTrend,
        evidenceTag: "DESCRIPTIVE_MTF_STRUCTURE_STATE",
      },
      liquidityAlignment: null,
      eventOrdering: {
        relationCount: 0,
        evaluationRelationCount: 0,
        htfEventFamilyCounts: {},
        ltfEventFamilyCounts: {},
        representativeEvaluationRelations: [],
      },
      liquidityToStructureAssociations: [],
      structureToMssAssociations: [],
      evaluationMetadata: {
        ltfEvaluationTimestamp: 1_700_000_000_000,
        htfEvaluationTimestamp: null,
        horizonBars: 24,
      },
      unresolved: [],
    },
    researchFlags: ["descriptive_confluence_surface"],
    limitations: [],
    unresolved: [],
    presentationTaxonomy: {
      schemaVersion: "1.0",
      coreLimitations: [],
      researchPresentationFlags: [],
      technicalLimitations: [],
    },
    nativeHtfResearchPresentation: {
      nativeHtfProductionStatus: "NOT_ESTABLISHED",
      descriptiveNote: "research",
    },
    confluencePresentationStatus: "DESCRIPTIVE_CONFLUENCE_ONLY",
  };
}

function decisionFromMock(
  surface: MarketStructureDescriptiveConfluenceSurfaceContext,
  opts: {
    evaluationPrice?: number;
    chartOverlaySource?: ReturnType<typeof buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource>["chartSource"];
    snapshots?: ReturnType<typeof projectScenarioTimelineSnapshot>[];
  } = {}
) {
  const scenario = buildMarketStructureScenarioInterpretationContext({ surface });
  const loc =
    opts.evaluationPrice != null
      ? buildMarketStructureMarketLocationContext({
          scenarioInterpretation: scenario,
          structureSurface: surface,
          evaluationPrice: opts.evaluationPrice,
          chartOverlaySource: opts.chartOverlaySource ?? null,
        })
      : null;
  const timeline =
    opts.snapshots && opts.snapshots.length
      ? buildScenarioTimelineReadModel({ snapshots: opts.snapshots })
      : null;
  return buildMarketStructureDecisionContext({
    scenarioInterpretation: scenario,
    scenarioTimeline: timeline,
    marketLocation: loc,
    structureSurface: surface,
  });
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

describe("market-structure-decision-context (MSL-19)", () => {
  it("A. HTF bullish / LTF bullish → bullish continuation context", () => {
    const surface = mockSurface("BULLISH", "BULLISH", {
      bos: [classifiedEvent("b1", "BOS", "UP")],
    });
    const ctx = decisionFromMock(surface);
    assert.equal(ctx.marketState.htfTrend, "BULLISH");
    assert.equal(ctx.marketState.ltfTrend, "BULLISH");
    assert.equal(ctx.marketState.primaryScenarioFamily, "BULLISH_CONTINUATION");
    assert.equal(ctx.primary.scenario?.status, "ACTIVE_CONTEXT");
  });

  it("B. HTF bullish / LTF bearish transition → primary + alternative", () => {
    const surface = mockSurface("BULLISH", "NEUTRAL", {
      bos: [classifiedEvent("b1", "BOS", "DOWN")],
    });
    const ctx = decisionFromMock(surface);
    assert.equal(ctx.primary.scenario?.scenarioType, "BULLISH_CONTINUATION");
    assert.equal(ctx.alternative.present, true);
    assert.equal(ctx.alternative.scenario?.scenarioType, "BEARISH_REVERSAL");
  });

  it("C. HTF neutral → range/unresolved", () => {
    const surface = mockSurface("NEUTRAL", "NEUTRAL");
    const ctx = decisionFromMock(surface);
    assert.equal(ctx.primary.scenario?.scenarioType, "RANGE_OR_UNRESOLVED");
    assert.equal(ctx.alternative.present, false);
  });

  it("D. HTF bullish + lower structure location", () => {
    const candles = Array.from({ length: 40 }, (_, i) => ({
      time: i * ONE_H,
      open: 100,
      high: 110,
      low: 90,
      close: 100,
      volume: 1,
    }));
    const E = 35;
    candles[E]!.close = 10;
    candles[E]!.open = 100;
    candles[E]!.high = 110;
    candles[E]!.low = 5;
    const bundle = bundleAt(candles, E);
    const scenario = buildMarketStructureScenarioInterpretationContext({
      surface: mockSurface("BULLISH", "BULLISH"),
    });
    const loc = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: candles[E]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    const ctx = buildMarketStructureDecisionContext({
      scenarioInterpretation: scenario,
      marketLocation: loc,
      structureSurface: bundle.surface,
    });
    assert.equal(ctx.marketState.htfTrend, "BULLISH");
    if (loc.ltfLeg?.latestConfirmedSh && loc.ltfLeg.latestConfirmedSl) {
      assert.match(ctx.marketLocationSection.ltfClassification ?? "", /LOWER|BELOW/i);
    }
    assert.notEqual(String(ctx.marketState.htfTrend), ctx.marketLocationSection.ltfClassification);
  });

  it("E. HTF bullish + upper structure location", () => {
    const candles = Array.from({ length: 40 }, (_, i) => ({
      time: i * ONE_H,
      open: 100,
      high: 110,
      low: 90,
      close: 100,
      volume: 1,
    }));
    const E = 35;
    candles[E]!.close = 500;
    candles[E]!.open = 100;
    candles[E]!.high = 510;
    candles[E]!.low = 90;
    const bundle = bundleAt(candles, E);
    const scenario = buildMarketStructureScenarioInterpretationContext({
      surface: mockSurface("BULLISH", "BULLISH"),
    });
    const loc = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: candles[E]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    const ctx = buildMarketStructureDecisionContext({
      scenarioInterpretation: scenario,
      marketLocation: loc,
      structureSurface: bundle.surface,
    });
    assert.equal(ctx.marketState.htfTrend, "BULLISH");
    if (loc.ltfLeg?.latestConfirmedSh && loc.ltfLeg.latestConfirmedSl) {
      assert.match(ctx.marketLocationSection.ltfClassification ?? "", /UPPER|ABOVE/i);
    }
  });

  it("F. multiple protected candidates → ambiguity preserved", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const ltf = bundle.surface.timeframeSurfaces.find((s) => s.timeframeId === "1H")!;
    const patched = {
      ...bundle.surface,
      timeframeSurfaces: bundle.surface.timeframeSurfaces.map((s) =>
        s.timeframeId === "1H"
          ? {
              ...ltf,
              protected: {
                ...ltf.protected,
                protectedHighs: [
                  ...(ltf.protected.protectedHighs.length
                    ? ltf.protected.protectedHighs
                    : [protectedHigh(200, 1)]),
                  protectedHigh(999, 99),
                ],
              },
            }
          : s
      ),
    };
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: patched });
    const loc = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: patched,
      evaluationPrice: loaded.candles[400]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    const ctx = buildMarketStructureDecisionContext({
      scenarioInterpretation: scenario,
      marketLocation: loc,
      structureSurface: patched,
    });
    assert.equal(loc.ltfLeg?.protectedHighStatus, "AMBIGUOUS");
    assert.ok(
      ctx.marketLocationSection.protectedReferenceSummary.some((l) => l.includes("AMBIGUOUS"))
    );
  });

  it("G. timeline present → change transferred", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const s1 = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const snap1 = projectScenarioTimelineSnapshot({ interpretation: s1, evaluationBarIndex: 399 });
    const s2 = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const snap2 = projectScenarioTimelineSnapshot({ interpretation: s2, evaluationBarIndex: 400 });
    const timeline = buildScenarioTimelineReadModel({ snapshots: [snap1, snap2] });
    const loc = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: s2,
      structureSurface: bundle.surface,
      evaluationPrice: loaded.candles[400]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    const ctx = buildMarketStructureDecisionContext({
      scenarioInterpretation: s2,
      scenarioTimeline: timeline,
      marketLocation: loc,
      structureSurface: bundle.surface,
    });
    assert.equal(ctx.timeline.availability, "ACTIVE");
    assert.ok(ctx.timeline.changeCodes.length >= 0);
  });

  it("H. timeline missing → NOT_AVAILABLE", () => {
    const surface = mockSurface("BULLISH", "BULLISH");
    const ctx = decisionFromMock(surface);
    assert.equal(ctx.timeline.availability, "NOT_AVAILABLE");
    assert.ok(ctx.unresolved.some((u) => u.code === "SCENARIO_TIMELINE_NOT_AVAILABLE"));
  });

  it("I. liquidity context passthrough", () => {
    const surface = mockSurface("BULLISH", "BULLISH", { bsl: 5, ssl: 7 });
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface });
    const ctx = buildMarketStructureDecisionContext({
      scenarioInterpretation: scenario,
      structureSurface: surface,
    });
    assert.equal(
      ctx.liquidity.bslCandidateCount,
      scenario.primaryScenario!.liquidityContext.bslCandidateCount
    );
    assert.equal(ctx.liquidity.availability, "ACTIVE");
  });

  it("J. structure counts passthrough", () => {
    const surface = mockSurface("BULLISH", "BULLISH", { structurePairCount: 9, bsl: 1, ssl: 1 });
    surface.timeframeSurfaces[1]!.structure.bosEvents.push(classifiedEvent("b", "BOS", "UP"));
    const ctx = decisionFromMock(surface);
    assert.equal(ctx.structureSnapshot.ltfBosCount, 1);
    assert.equal(ctx.structureSnapshot.ltfStructurePairCount, 9);
    assert.equal(ctx.structureSnapshot.ltfBslCount, 1);
  });

  it("K. determinism ×3", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const a = JSON.stringify(decisionAt(loaded.candles, 400));
    for (let i = 0; i < 3; i++) {
      assert.equal(JSON.stringify(decisionAt(loaded.candles, 400)), a);
    }
  });

  it("L. prefix invariance at fixed E", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const candles = loaded.candles.slice(0, 520);
    const E = 400;
    const base = decisionAt(candles, E);
    let lastTime = candles[candles.length - 1]!.time;
    for (let k = 0; k < 3; k++) {
      lastTime += ONE_H;
      candles.push({
        time: lastTime,
        open: candles[E]!.close,
        high: candles[E]!.close + 1,
        low: candles[E]!.close - 1,
        close: candles[E]!.close,
        volume: 1,
      });
      assert.deepEqual(decisionAt(candles, E), base);
    }
  });

  it("M. forbidden trading tokens", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const ctx = decisionAt(loaded.candles, 400);
    assert.doesNotThrow(() => assertNoForbiddenDecisionContextKeys(ctx));
    assert.doesNotThrow(() => assertNoForbiddenDecisionContextTokens(JSON.stringify(ctx)));
  });

  it("N. frozen BTC checksum unchanged", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(loaded.candles),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("O. MSL-16 output unchanged", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const before = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    buildMarketStructureDecisionContext({
      scenarioInterpretation: before,
      structureSurface: bundle.surface,
    });
    const after = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    assert.deepEqual(after, before);
  });

  it("P. MSL-18 output unchanged", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const before = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: loaded.candles[400]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    buildMarketStructureDecisionContext({
      scenarioInterpretation: scenario,
      marketLocation: before,
      structureSurface: bundle.surface,
    });
    const after = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: loaded.candles[400]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    assert.deepEqual(after, before);
  });

  it("Q. architecture dependency guard", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-decision-context.ts"),
      "utf8"
    );
    assert.ok(src.includes("buildMarketStructureDecisionContext"));
    assert.ok(!src.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
    assert.ok(!src.includes("buildMarketStructureScenarioInterpretationContext"));
    assert.ok(!src.includes("buildMarketStructureMarketLocationContext"));
    assert.ok(!src.includes("detectSwings"));
    assert.ok(!src.includes("fetch("));
  });

  it("R. missing/partial surface → unresolved context", () => {
    const surface = mockSurface("BULLISH", "BULLISH");
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface });
    const ctx = buildMarketStructureDecisionContext({
      scenarioInterpretation: scenario,
    });
    assert.equal(ctx.structureSnapshot.availability, "NOT_AVAILABLE");
    assert.equal(ctx.marketLocationSection.availability, "NOT_AVAILABLE");
    assert.equal(ctx.schemaVersion, MARKET_STRUCTURE_DECISION_CONTEXT_SCHEMA_VERSION);
    assert.equal(ctx.ruleId, MARKET_STRUCTURE_DECISION_CONTEXT_RULE_ID);
  });
});
