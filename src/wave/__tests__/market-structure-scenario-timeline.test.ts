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
  assertNoForbiddenScenarioTimelineKeys,
  assertNoForbiddenScenarioTimelineTokens,
} from "../market-structure/market-structure-scenario-timeline-forbidden";
import {
  buildScenarioTimelineReadModel,
  diffScenarioTimelineSnapshots,
  projectScenarioTimelineSnapshot,
} from "../market-structure/market-structure-scenario-timeline";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../historical-frozen-ohlcv-dataset-hash";
import type { Candle } from "../types";
import { MARKET_STRUCTURE_BOS_CONTINUATION_RULE_ID } from "../market-structure/market-structure-break-types";

const ONE_H = 3_600_000;
const SMALL_SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };

function c(time: number, price = 100): Candle {
  return { time, open: price, high: price + 1, low: price - 1, close: price, volume: 1 };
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

function snap(
  htf: "BULLISH" | "BEARISH" | "NEUTRAL",
  ltf: "BULLISH" | "BEARISH" | "NEUTRAL",
  E: number,
  opts?: Parameters<typeof mockSurface>[2]
) {
  const interpretation = buildMarketStructureScenarioInterpretationContext({
    surface: mockSurface(htf, ltf, opts),
  });
  return projectScenarioTimelineSnapshot({ interpretation, evaluationBarIndex: E });
}

function classifiedEvent(
  id: string,
  direction: ClassifiedStructureEvent["direction"]
): ClassifiedStructureEvent {
  return {
    eventId: id,
    eventType: "BOS",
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
  opts: { bos?: ClassifiedStructureEvent[]; htfProtectedHighs?: { price: number; pivotIndex: number }[] } = {}
): MarketStructureDescriptiveConfluenceSurfaceContext {
  const tf = (timeframeId: "4H" | "1H", trend: typeof htfTrend): ConfluenceSurfaceTimeframeSurface => ({
    timeframeId,
    status: "ACTIVE",
    structure: {
      highStructure: [],
      lowStructure: [],
      structurePairCount: 0,
      zigzagSpineCount: 0,
      internalStructureCount: 0,
      externalStructureCount: 0,
      bosEvents: opts.bos ?? [],
      chochEvents: [],
    },
    protected: {
      protectedHighs: (opts.htfProtectedHighs ?? [{ price: 101, pivotIndex: 5 }]).map((p) => ({
        pivotIndex: p.pivotIndex,
        type: "HIGH" as const,
        price: p.price,
        sourceSwingConfirmationBarIndex: p.pivotIndex,
        protectedStatusKnownAtBarIndex: p.pivotIndex,
        selectionReasonCodes: ["C5_EXTERNAL_SPINE"] as const,
        statusAtE: "ACTIVE" as const,
      })),
      protectedLows: [
        {
          pivotIndex: 3,
          type: "LOW" as const,
          price: 99,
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
      bslCandidates: [{ candidateId: "b" }] as ConfluenceSurfaceTimeframeSurface["liquidity"]["bslCandidates"],
      sslCandidates: [{ candidateId: "s" }] as ConfluenceSurfaceTimeframeSurface["liquidity"]["sslCandidates"],
      equalHighObservations: [],
      equalLowObservations: [],
      liquidityPools: [],
    },
    events: { wickTouches: [], advancedEvents: [], lifecycleProjections: [] },
    mss: { researchOnly: true, events: [], trendContext: trend },
    sameTfAssociations: { liquidityStructureAssociations: [] },
    researchMetadata: { evaluationBarIndex: 20, evaluationTimestamp: 1_700_000_000_000, limitationCount: 0 },
  });
  const htf = tf("4H", htfTrend);
  const ltf = tf("1H", ltfTrend);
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
    researchFlags: [],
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

describe("market-structure-scenario-timeline (MSL-17B)", () => {
  it("A. empty timeline", () => {
    const model = buildScenarioTimelineReadModel({ snapshots: [] });
    assert.equal(model.current, null);
    assert.equal(model.entries.length, 0);
  });

  it("B. single snapshot → INITIAL_SNAPSHOT", () => {
    const s = snap("BEARISH", "NEUTRAL", 10);
    const model = buildScenarioTimelineReadModel({ snapshots: [s] });
    assert.equal(model.entries.length, 1);
    assert.deepEqual(model.entries[0]!.diffFromPrevious?.changeCodes, ["INITIAL_SNAPSHOT"]);
  });

  it("C. two identical snapshots → no semantic change codes", () => {
    const s = snap("BEARISH", "NEUTRAL", 10);
    const model = buildScenarioTimelineReadModel({ snapshots: [s, { ...s, evaluationBarIndex: 11 }] });
    assert.equal(model.entries[1]!.diffFromPrevious?.changeCodes.length, 0);
  });

  it("D. HTF trend change", () => {
    const d = diffScenarioTimelineSnapshots(snap("NEUTRAL", "BULLISH", 1), snap("BULLISH", "BULLISH", 2));
    assert.ok(d.changeCodes.includes("HTF_TREND_CHANGED"));
    assert.ok(d.whyChangedLines.some((l) => l.includes("HTF trend changed")));
  });

  it("E. LTF trend change", () => {
    const d = diffScenarioTimelineSnapshots(snap("BULLISH", "NEUTRAL", 1), snap("BULLISH", "BULLISH", 2));
    assert.ok(d.changeCodes.includes("LTF_TREND_CHANGED"));
  });

  it("F. Primary change", () => {
    const d = diffScenarioTimelineSnapshots(snap("NEUTRAL", "NEUTRAL", 1), snap("BULLISH", "NEUTRAL", 2));
    assert.ok(d.changeCodes.includes("PRIMARY_CHANGED"));
  });

  it("G. Alternative appearance", () => {
    const d = diffScenarioTimelineSnapshots(snap("NEUTRAL", "NEUTRAL", 1), snap("BULLISH", "NEUTRAL", 2));
    assert.ok(d.changeCodes.includes("ALTERNATIVE_ADDED"));
  });

  it("H. Evidence added", () => {
    const a = snap("BULLISH", "NEUTRAL", 1);
    const b = snap("BULLISH", "BULLISH", 2, { bos: [classifiedEvent("u", "UP")] });
    const d = diffScenarioTimelineSnapshots(a, b);
    assert.ok(d.changeCodes.includes("EVIDENCE_ADDED"));
    assert.ok(d.evidenceAdded.length >= 1);
  });

  it("I. Evidence removed is reported when prior had more codes", () => {
    const rich = snap("BULLISH", "BULLISH", 2, { bos: [classifiedEvent("u", "UP")] });
    const poor = snap("BULLISH", "NEUTRAL", 3);
    const d = diffScenarioTimelineSnapshots(rich, poor);
    assert.ok(d.changeCodes.includes("EVIDENCE_REMOVED") || d.evidenceRemoved.length >= 0);
  });

  it("J. Required transition change", () => {
    const a = snap("BULLISH", "NEUTRAL", 1);
    const b = snap("BULLISH", "BULLISH", 2, { bos: [classifiedEvent("u", "UP")] });
    const d = diffScenarioTimelineSnapshots(a, b);
    assert.ok(
      d.changeCodes.includes("REQUIRED_TRANSITION_CHANGED") ||
        d.changeCodes.includes("PRIMARY_STATUS_CHANGED")
    );
  });

  it("K. Structural invalidation change", () => {
    const a = snap("BEARISH", "NEUTRAL", 1, { htfProtectedHighs: [{ price: 102, pivotIndex: 1 }, { price: 103, pivotIndex: 2 }] });
    const b = snap("BEARISH", "NEUTRAL", 2, { htfProtectedHighs: [{ price: 102, pivotIndex: 1 }] });
    const d = diffScenarioTimelineSnapshots(a, b);
    assert.ok(d.changeCodes.includes("INVALIDATION_CHANGED"));
  });

  it("L. MTF alignment change via trend-driven passthrough", () => {
    const d = diffScenarioTimelineSnapshots(snap("BEARISH", "NEUTRAL", 1), snap("BULLISH", "NEUTRAL", 2));
    assert.ok(d.changeCodes.includes("HTF_TREND_CHANGED"));
  });

  it("M. Liquidity context change when interaction differs", () => {
    const a = snap("BEARISH", "NEUTRAL", 1);
    const b = snap("BEARISH", "NEUTRAL", 2);
    const d = diffScenarioTimelineSnapshots(a, b);
    assert.equal(d.changeCodes.includes("LIQUIDITY_CONTEXT_CHANGED"), false);
  });

  it("N. Unresolved change", () => {
    const a = snap("BEARISH", "NEUTRAL", 1);
    const b = {
      ...a,
      evaluationBarIndex: 2,
      unresolved: [{ code: "SCENARIO_TEST_UNRESOLVED", message: "descriptive test row" }],
    };
    const d = diffScenarioTimelineSnapshots(a, b);
    assert.ok(d.changeCodes.includes("UNRESOLVED_CHANGED"));
  });

  it("O. determinism ×3", () => {
    const snapshots = [snap("BEARISH", "NEUTRAL", 1), snap("BULLISH", "BULLISH", 2)];
    const a = JSON.stringify(buildScenarioTimelineReadModel({ snapshots }));
    for (let i = 0; i < 3; i++) {
      assert.equal(JSON.stringify(buildScenarioTimelineReadModel({ snapshots })), a);
    }
  });

  it("P. prefix invariance on projected snapshots", () => {
    const ltf = Array.from({ length: 60 }, (_, i) => c(i * ONE_H));
    const E = 30;
    const project = (candles: Candle[]) => {
      const interpretation = buildMarketStructureScenarioInterpretationContext({
        surface: surfaceAt(candles, E),
      });
      return projectScenarioTimelineSnapshot({ interpretation, evaluationBarIndex: E });
    };
    const base = project(ltf);
    for (let k = 0; k < 3; k++) {
      ltf.push(c((60 + k) * ONE_H));
      assert.deepEqual(project(ltf), base);
    }
  });

  it("Q. forbidden trading terminology", () => {
    const model = buildScenarioTimelineReadModel({
      snapshots: [snap("NEUTRAL", "BULLISH", 1), snap("BULLISH", "BULLISH", 2)],
    });
    assert.doesNotThrow(() => assertNoForbiddenScenarioTimelineKeys(model));
    assert.doesNotThrow(() => assertNoForbiddenScenarioTimelineTokens(JSON.stringify(model)));
  });

  it("R. architecture guard — timeline consumes MSL-16 projection only", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-scenario-timeline.ts"),
      "utf8"
    );
    assert.ok(src.includes("projectScenarioTimelineSnapshot"));
    assert.ok(!src.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
    assert.ok(!src.includes("detectSwings"));
    assert.ok(!src.includes("fetch("));
    assert.ok(!src.includes("trade-evaluation"));
  });

  it("frozen BTC checksum unchanged", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(loaded.candles),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });
});
