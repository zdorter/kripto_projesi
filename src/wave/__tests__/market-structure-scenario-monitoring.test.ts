import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ClassifiedStructureEvent } from "../market-structure/market-structure-break-types";
import type {
  ConfluenceSurfaceTimeframeSurface,
  MarketStructureDescriptiveConfluenceSurfaceContext,
} from "../market-structure/market-structure-descriptive-confluence-surface-types";
import { buildMarketStructureDescriptiveConfluenceSurfaceContext } from "../market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureScenarioInterpretationContext } from "../market-structure/market-structure-scenario-interpretation";
import {
  buildScenarioInterpretationSnapshot,
  buildScenarioMonitoringTimelineFromSnapshots,
  computeScenarioMonitoringSnapshotFingerprint,
  diffScenarioMonitoringSnapshots,
} from "../market-structure/market-structure-scenario-monitoring";
import {
  assertNoForbiddenScenarioMonitoringKeys,
  assertNoForbiddenScenarioMonitoringTokens,
} from "../market-structure/market-structure-scenario-monitoring-forbidden";
import { buildMslScenarioMonitoringResearchBatch } from "../msl-scenario-monitoring/msl-scenario-monitoring-research-batch";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../historical-frozen-ohlcv-dataset";
import {
  BTCUSDT_1H_RESEARCH_FROZEN_DATASET_V1_RELATIVE_PATH,
  BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM,
} from "../historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../historical-frozen-ohlcv-dataset-hash";
import type { Candle } from "../types";
import { MARKET_STRUCTURE_BOS_CONTINUATION_RULE_ID } from "../market-structure/market-structure-break-types";

const ONE_H = 3_600_000;
const SMALL_SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };

function c(time: number, price = 100): Candle {
  return { time, open: price, high: price + 1, low: price - 1, close: price, volume: 1 };
}

function htfSeries(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => c(i * ONE_H));
}

function surfaceAt(ltf: Candle[], E: number) {
  return buildMarketStructureDescriptiveConfluenceSurfaceContext({
    timeframeInputs: [{ timeframeId: "1H", candles: ltf, evaluationBarIndex: E }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    horizonBars: 24,
    swingConfig: SMALL_SWING,
    htfSourceTrack: "DERIVED_1H_4H",
  });
}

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

function emptyStructure(): ConfluenceSurfaceTimeframeSurface["structure"] {
  return {
    highStructure: [],
    lowStructure: [],
    structurePairCount: 0,
    zigzagSpineCount: 0,
    internalStructureCount: 0,
    externalStructureCount: 0,
    bosEvents: [],
    chochEvents: [],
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
  } = {}
): ConfluenceSurfaceTimeframeSurface {
  return {
    timeframeId,
    status: "ACTIVE",
    structure: {
      ...emptyStructure(),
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
      bslCandidates: [{ candidateId: "bsl:0" }] as ConfluenceSurfaceTimeframeSurface["liquidity"]["bslCandidates"],
      sslCandidates: [{ candidateId: "ssl:0" }] as ConfluenceSurfaceTimeframeSurface["liquidity"]["sslCandidates"],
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
  opts: Parameters<typeof makeTfSurface>[2] & { htfProtectedHighs?: ReturnType<typeof protectedHigh>[] } = {}
): MarketStructureDescriptiveConfluenceSurfaceContext {
  const htf = makeTfSurface("4H", htfTrend, {
    ...opts,
    protectedHighs: opts.htfProtectedHighs ?? opts.protectedHighs,
  });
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
        state: "NEUTRAL",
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
      evaluationMetadata: { ltfEvaluationTimestamp: 1_700_000_000_000, htfEvaluationTimestamp: null, horizonBars: 24 },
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
  };
}

function snapshotFromMock(
  htf: "BULLISH" | "BEARISH" | "NEUTRAL",
  ltf: "BULLISH" | "BEARISH" | "NEUTRAL",
  E: number,
  opts?: Parameters<typeof mockSurface>[2]
) {
  const interpretation = buildMarketStructureScenarioInterpretationContext({
    surface: mockSurface(htf, ltf, opts),
  });
  return buildScenarioInterpretationSnapshot({
    interpretation,
    evaluationBarIndex: E,
    symbol: "TEST",
  });
}

describe("market-structure-scenario-monitoring (MSL-17A)", () => {
  it("MON-001: identical consecutive snapshots produce no transitions", () => {
    const snap = snapshotFromMock("BEARISH", "NEUTRAL", 10);
    const timeline = buildScenarioMonitoringTimelineFromSnapshots({
      snapshots: [snap, { ...snap, evaluationBarIndex: 11 }],
    });
    assert.equal(timeline.transitions.length, 0);
  });

  it("MON-002: HTF NEUTRAL→BULLISH changes primary family and adds alternative", () => {
    const s1 = snapshotFromMock("NEUTRAL", "BULLISH", 10);
    const s2 = snapshotFromMock("BULLISH", "BULLISH", 15);
    const t = diffScenarioMonitoringSnapshots(s1, s2);
    assert.ok(t.transitionCodes.includes("PRIMARY_FAMILY_CHANGED"));
    assert.ok(t.transitionCodes.includes("ALTERNATIVE_ADDED"));
    assert.ok(t.transitionCodes.includes("HTF_TREND_CHANGED"));
  });

  it("MON-003: WAITING→ACTIVE when LTF bullish transition on bullish HTF", () => {
    const waiting = snapshotFromMock("BULLISH", "NEUTRAL", 20);
    assert.equal(waiting.interpretation.primaryScenario?.status, "WAITING_FOR_TRANSITION");
    const active = snapshotFromMock("BULLISH", "BULLISH", 25, {
      bos: [classifiedEvent("bos-up", "BOS", "UP")],
    });
    assert.equal(active.interpretation.primaryScenario?.status, "ACTIVE_CONTEXT");
    const t = diffScenarioMonitoringSnapshots(waiting, active);
    assert.ok(t.transitionCodes.includes("PRIMARY_STATUS_WAITING_TO_ACTIVE"));
    assert.ok(t.transitionCodes.includes("REQUIRED_TRANSITION_OBSERVED"));
  });

  it("MON-004: invalidation AMBIGUOUS→SINGLE when extra protected highs removed", () => {
    const ambiguous = snapshotFromMock("BEARISH", "NEUTRAL", 30, {
      htfProtectedHighs: [protectedHigh(102, 1), protectedHigh(103, 2)],
    });
    assert.equal(
      ambiguous.interpretation.primaryScenario?.structuralInvalidation.status,
      "AMBIGUOUS"
    );
    const single = snapshotFromMock("BEARISH", "NEUTRAL", 35, {
      htfProtectedHighs: [protectedHigh(102, 1)],
    });
    assert.equal(single.interpretation.primaryScenario?.structuralInvalidation.status, "SINGLE_REFERENCE");
    const t = diffScenarioMonitoringSnapshots(ambiguous, single);
    assert.ok(t.transitionCodes.includes("INVALIDATION_REFERENCE_CHANGED"));
  });

  it("MON-005: evidence diff is deterministic", () => {
    const a = snapshotFromMock("BEARISH", "NEUTRAL", 40);
    const b = snapshotFromMock("BULLISH", "BULLISH", 45, {
      bos: [classifiedEvent("x", "BOS", "UP")],
    });
    const t1 = diffScenarioMonitoringSnapshots(a, b);
    const t2 = diffScenarioMonitoringSnapshots(a, b);
    assert.deepEqual(t1.transitionCodes, t2.transitionCodes);
    assert.deepEqual(t1.observedChanges, t2.observedChanges);
  });

  it("MON-006: fingerprint stability ×5", () => {
    const ctx = buildMarketStructureScenarioInterpretationContext({
      surface: mockSurface("BEARISH", "NEUTRAL"),
    });
    const first = computeScenarioMonitoringSnapshotFingerprint(ctx);
    for (let i = 0; i < 5; i++) {
      assert.equal(computeScenarioMonitoringSnapshotFingerprint(ctx), first);
    }
  });

  it("MON-007: prefix timeline invariance for fixed evaluation prefix", () => {
    const ltf = htfSeries(80);
    const endE = 45;
    const step = 5;
    const buildTimeline = (candles: Candle[]) => {
      const indices: number[] = [];
      for (let e = 25; e <= endE; e += step) {
        indices.push(e);
      }
      const snapshots = indices.map((E) => {
        const interpretation = buildMarketStructureScenarioInterpretationContext({
          surface: surfaceAt(candles, E),
        });
        return buildScenarioInterpretationSnapshot({
          interpretation,
          evaluationBarIndex: E,
          symbol: "BTCUSDT",
        });
      });
      return buildScenarioMonitoringTimelineFromSnapshots({ snapshots, symbol: "BTCUSDT" });
    };
    const base = buildTimeline(ltf);
    for (let k = 0; k < 3; k++) {
      ltf.push(c((80 + k) * ONE_H, 200));
      const extended = buildTimeline(ltf);
      assert.equal(extended.snapshots.length, base.snapshots.length);
      for (let i = 0; i < base.snapshots.length; i++) {
        assert.equal(
          extended.snapshots[i]!.snapshotFingerprint,
          base.snapshots[i]!.snapshotFingerprint
        );
        assert.deepEqual(
          extended.snapshots[i]!.interpretation,
          base.snapshots[i]!.interpretation
        );
      }
      assert.deepEqual(extended.transitions, base.transitions);
    }
  });

  it("MON-008: forbidden keys and tokens", () => {
    const timeline = buildScenarioMonitoringTimelineFromSnapshots({
      snapshots: [snapshotFromMock("BEARISH", "NEUTRAL", 1), snapshotFromMock("BULLISH", "NEUTRAL", 2)],
    });
    assert.doesNotThrow(() => assertNoForbiddenScenarioMonitoringKeys(timeline));
    assert.doesNotThrow(() => assertNoForbiddenScenarioMonitoringTokens(JSON.stringify(timeline)));
  });

  it("MON-009: frozen BTC checksum unchanged", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(loaded.candles),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
    readFileSync(join(process.cwd(), BTCUSDT_1H_RESEARCH_FROZEN_DATASET_V1_RELATIVE_PATH));
  });

  it("MON-010: research batch builds timeline without mutating MSL-16 semantics", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const E = 400;
    const before = buildMarketStructureScenarioInterpretationContext({
      surface: surfaceAt(loaded.candles, E),
    });
    const report = buildMslScenarioMonitoringResearchBatch({
      symbol: "BTCUSDT",
      candles: loaded.candles,
      startE: 395,
      endE: 405,
      step: 5,
      swingConfig: SMALL_SWING,
    });
    assert.ok(report.snapshotCount >= 2);
    const mid = report.timeline.snapshots.find((s) => s.evaluationBarIndex === E);
    assert.ok(mid);
    assert.deepEqual(mid!.interpretation, before);
  });

  it("MON-011: research batch determinism ×2", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const input = {
      symbol: "BTCUSDT",
      candles: loaded.candles,
      startE: 390,
      endE: 410,
      step: 10,
      swingConfig: SMALL_SWING,
    };
    const a = JSON.stringify(buildMslScenarioMonitoringResearchBatch(input));
    const b = JSON.stringify(buildMslScenarioMonitoringResearchBatch(input));
    assert.equal(a, b);
  });

  it("MON-ARCH-001: monitoring module is pure on MSL-16 snapshots", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-scenario-monitoring.ts"),
      "utf8"
    );
    assert.ok(src.includes("buildScenarioMonitoringTimelineFromSnapshots"));
    assert.ok(!src.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
    assert.ok(!src.includes("buildMarketStructureScenarioInterpretationContext"));
    assert.ok(!src.includes("detectSwings"));
    assert.ok(!src.includes("fetch("));
    assert.ok(!src.includes("trade-evaluation"));
  });
});
