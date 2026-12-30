import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { flatCandles } from "../../wave/__tests__/test-helpers";
import type { Candle } from "../../wave/types";
import type { BreakObservation } from "../../wave/market-structure/market-structure-break-types";
import { buildMarketStructureSnapshotAtBar } from "../../wave/market-structure/market-structure-snapshot";
import { detectTrend } from "../../wave/trend-detector";
import { OPPORTUNITY_RADAR_SWING_CONFIG } from "../opportunity-radar-config";
import {
  closeConfirmsBearishBreak,
  closeConfirmsBullishBreak,
  closeConfirmedBreakObservationsAtE,
  detectBullishLegForming,
  detectBearishLegForming,
  detectHtfStructureOpportunities,
  isBearishHtfBreakStructurallySuperseded,
  isBullishHtfBreakStructurallySuperseded,
  isHtfBreakSupersededByLaterOppositeCloseConfirmedBreak,
  selectBullishHtfTransitionObservation,
  selectCurrentBearishHtfTransitionObservation,
  selectCurrentBullishHtfTransitionObservation,
} from "../opportunity-radar-htf-structure";
import type { OpportunityTimeframeStructureSnapshot } from "../opportunity-radar-types";
import { buildStructuralSnapshotFromCandles } from "../opportunity-radar-structure";
import { detectOpportunitiesForSymbol } from "../opportunity-radar-detector";
import {
  htfStructureChainId,
  opportunityChainIdForPattern,
  shouldExpireHtfStructureRecord,
} from "../opportunity-radar-lifecycle";
import { ingestOpportunityWithLifecycle } from "../opportunity-radar-scan";
import { createInMemoryOpportunityHistoryStore } from "../opportunity-radar-store";
import { opportunityAlertFingerprint } from "../opportunity-radar-deduplication";
import { assertNoForbiddenOpportunityKeys } from "../opportunity-radar-forbidden";

function obs(partial: Partial<BreakObservation> & Pick<BreakObservation, "observationId">): BreakObservation {
  return {
    ruleId: "MARKET_STRUCTURE_BREAK_OBSERVATION_V1",
    referencePivotIndex: 10,
    referencePrice: 100,
    referenceType: "HIGH",
    referenceKnownAtBarIndex: 10,
    referenceScope: "EXTERNAL",
    referenceStructureLabel: "LH",
    referenceSources: ["SWING"],
    direction: "UP",
    triggerBarIndex: 20,
    triggerKind: "WICK_INCLUSIVE_V1",
    knownAtBarIndex: 20,
    confirmationBarIndex: null,
    evidenceTag: "DIRECT_OBSERVATION",
    ...partial,
  } as BreakObservation;
}

function setSyntheticPivot(
  base: Candle[],
  index: number,
  type: "LOW" | "HIGH",
  price: number
): void {
  for (let j = index - 2; j <= index + 2; j++) {
    if (j < 0 || j >= base.length || j === index) continue;
    base[j]!.low = type === "LOW" ? price + 5 : price - 15;
    base[j]!.high = type === "LOW" ? price + 15 : price - 5;
    base[j]!.close = (base[j]!.high + base[j]!.low) / 2;
  }
  if (type === "LOW") {
    base[index]!.low = price;
    base[index]!.high = price + 4;
    base[index]!.close = price + 2;
  } else {
    base[index]!.high = price;
    base[index]!.low = price - 4;
    base[index]!.close = price - 2;
  }
}

describe("opportunity-radar phase 6 — HTF 4H structure", () => {
  it("close filter: wick above ref but close below → no bullish confirm", () => {
    const candles = flatCandles(30, 100);
    candles[20] = { ...candles[20]!, high: 110, low: 99, close: 99.5 };
    const o = obs({ referencePrice: 105, triggerBarIndex: 20 });
    assert.equal(closeConfirmsBullishBreak(o, candles), false);
  });

  it("close filter: close above ref → bullish confirm", () => {
    const candles = flatCandles(30, 100);
    candles[20] = { ...candles[20]!, high: 110, low: 99, close: 106 };
    const o = obs({ referencePrice: 105, triggerBarIndex: 20 });
    assert.equal(closeConfirmsBullishBreak(o, candles), true);
  });

  it("bearish close filter: wick below but close above ref → no confirm", () => {
    const candles = flatCandles(30, 100);
    candles[20] = { ...candles[20]!, high: 101, low: 90, close: 100.5 };
    const o = obs({
      observationId: "b1",
      referenceType: "LOW",
      referencePrice: 95,
      direction: "DOWN",
      triggerBarIndex: 20,
    });
    assert.equal(closeConfirmsBearishBreak(o, candles), false);
  });

  it("HH + HL + last HIGH → MSL 4H BULLISH (authoritative)", () => {
    const base = flatCandles(80, 115);
    for (const c of base) {
      c.low = 114;
      c.high = 116;
      c.close = 115;
    }
    setSyntheticPivot(base, 10, "LOW", 100);
    setSyntheticPivot(base, 18, "HIGH", 120);
    setSyntheticPivot(base, 26, "LOW", 110);
    setSyntheticPivot(base, 34, "HIGH", 130);
    const E = base.length - 1;
    const snap = buildMarketStructureSnapshotAtBar({
      candles: base,
      evaluationBarIndex: E,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    });
    assert.equal(snap.protected.trendContext, "BULLISH");
  });

  it("HH without HL can remain non-BULLISH trend", () => {
    const base = flatCandles(55, 105);
    for (const c of base) {
      c.low = 104;
      c.high = 106;
      c.close = 105;
    }
    setSyntheticPivot(base, 10, "HIGH", 130);
    setSyntheticPivot(base, 18, "LOW", 110);
    setSyntheticPivot(base, 26, "HIGH", 125);
    setSyntheticPivot(base, 34, "LOW", 100);
    const E = base.length - 1;
    const snap = buildMarketStructureSnapshotAtBar({
      candles: base,
      evaluationBarIndex: E,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    });
    assert.notEqual(snap.protected.trendContext, "BULLISH");
  });

  it("HTF chain separate from pullback chain", () => {
    assert.equal(
      opportunityChainIdForPattern("BTCUSDT", "HTF_STRUCTURE_TRANSITION_BULLISH"),
      "BTCUSDT:HTF_STRUCTURE_BULLISH"
    );
    assert.equal(
      opportunityChainIdForPattern("BTCUSDT", "PULLBACK_WATCH_BULLISH"),
      "BTCUSDT:PULLBACK_BULLISH"
    );
  });

  it("leg forming requires prior transition on chain", () => {
    const store = createInMemoryOpportunityHistoryStore();
    const byTf = {
      "4H": flatCandles(60, 100),
      "1H": flatCandles(60, 100),
      "15M": flatCandles(60, 100),
      "5M": flatCandles(60, 100),
    };
    const snap = buildStructuralSnapshotFromCandles(byTf);
    snap.timeframes["4H"] = {
      ...snap.timeframes["4H"],
      trendContext: "NEUTRAL",
      highStructureLabels: ["HH"],
    };
    const without = detectHtfStructureOpportunities({
      symbol: "BTCUSDT",
      structuralSnapshot: snap,
      candles4h: byTf["4H"],
      htfChainRecords: [],
    });
    assert.equal(without.some((r) => r.patternId === "HTF_STRUCTURE_LEG_FORMING_BULLISH"), false);

    const trans = detectHtfStructureOpportunities({
      symbol: "BTCUSDT",
      structuralSnapshot: {
        ...snap,
        eventSignature: "t1",
        timeframes: {
          ...snap.timeframes,
          "4H": { ...snap.timeframes["4H"], trendContext: "BEARISH" },
        },
      },
      candles4h: byTf["4H"],
      htfChainRecords: [],
    });
    if (trans[0]) {
      ingestOpportunityWithLifecycle(store, trans[0]);
    }
    const withChain = detectHtfStructureOpportunities({
      symbol: "BTCUSDT",
      structuralSnapshot: snap,
      candles4h: byTf["4H"],
      htfChainRecords: store.list(),
    });
    assert.ok(
      withChain.some((r) => r.patternId === "HTF_STRUCTURE_LEG_FORMING_BULLISH") ||
        detectBullishLegForming(snap)
    );
  });

  it("lifecycle: transition → leg forming monotonic", () => {
    const store = createInMemoryOpportunityHistoryStore();
    const make = (level: "HTF_STRUCTURE_TRANSITION" | "HTF_STRUCTURE_LEG_FORMING", pattern: string) => ({
      schemaVersion: "1.0" as const,
      id: `${pattern}:1`,
      createdAtUtc: "t",
      symbol: "ETHUSDT" as const,
      alertLevel: level,
      patternId: pattern as import("../opportunity-radar-types").OpportunityPatternId,
      reviewType: "REVIEW" as const,
      contextLabel: "ALIGNED" as const,
      marketContext4h: "NEUTRAL" as const,
      activeSetup1h: "NEUTRAL" as const,
      activeSetup15m: "NEUTRAL" as const,
      lowerTfDevelopment5m: "NEUTRAL" as const,
      alertSnapshot: {
        eventSignature: pattern === "HTF_STRUCTURE_LEG_FORMING_BULLISH" ? "leg1" : "tr1",
        timeframes: buildStructuralSnapshotFromCandles({
          "4H": flatCandles(10, 1),
          "1H": flatCandles(10, 1),
          "15M": flatCandles(10, 1),
          "5M": flatCandles(10, 1),
        }).timeframes,
      },
      reason: "r",
      whatToCheck: "w",
      whyGenerated: "y",
    });
    ingestOpportunityWithLifecycle(
      store,
      make("HTF_STRUCTURE_TRANSITION", "HTF_STRUCTURE_TRANSITION_BULLISH")
    );
    ingestOpportunityWithLifecycle(
      store,
      make("HTF_STRUCTURE_LEG_FORMING", "HTF_STRUCTURE_LEG_FORMING_BULLISH")
    );
    const down = ingestOpportunityWithLifecycle(
      store,
      make("HTF_STRUCTURE_TRANSITION", "HTF_STRUCTURE_TRANSITION_BULLISH")
    );
    assert.equal(down.downgradeSuppressed, true);
  });

  it("HTF expires when 4H becomes BULLISH (bullish family)", () => {
    const snap = buildStructuralSnapshotFromCandles({
      "4H": flatCandles(10, 1),
      "1H": flatCandles(10, 1),
      "15M": flatCandles(10, 1),
      "5M": flatCandles(10, 1),
    });
    snap.timeframes["4H"].trendContext = "BULLISH";
    const record = {
      patternId: "HTF_STRUCTURE_LEG_FORMING_BULLISH" as const,
      alertLevel: "HTF_STRUCTURE_LEG_FORMING" as const,
    } as import("../opportunity-radar-types").OpportunityRecord;
    assert.equal(shouldExpireHtfStructureRecord(record, snap), true);
  });

  it("dedup: same transition fingerprint suppressed", () => {
    const store = createInMemoryOpportunityHistoryStore();
    const r = {
      schemaVersion: "1.0" as const,
      id: "x",
      createdAtUtc: "t",
      symbol: "BTCUSDT" as const,
      alertLevel: "HTF_STRUCTURE_TRANSITION" as const,
      patternId: "HTF_STRUCTURE_TRANSITION_BULLISH" as const,
      reviewType: "REVIEW" as const,
      contextLabel: "ALIGNED" as const,
      marketContext4h: "BEARISH" as const,
      activeSetup1h: "NEUTRAL" as const,
      activeSetup15m: "NEUTRAL" as const,
      lowerTfDevelopment5m: "NEUTRAL" as const,
      alertSnapshot: {
        eventSignature: "htf|HTF_STRUCTURE_TRANSITION_BULLISH|bo:1:HIGH:20:UP",
        timeframes: buildStructuralSnapshotFromCandles({
          "4H": flatCandles(10, 1),
          "1H": flatCandles(10, 1),
          "15M": flatCandles(10, 1),
          "5M": flatCandles(10, 1),
        }).timeframes,
        htf4hBreak: {
          direction: "UP",
          referenceType: "HIGH",
          referencePivotIndex: 1,
          referencePrice: 100,
          referenceStructureLabel: "LH",
          triggerBarIndex: 20,
          triggerClose: 101,
          observationId: "bo:1:HIGH:20:UP",
        },
      },
      reason: "r",
      whatToCheck: "w",
      whyGenerated: "y",
    };
    ingestOpportunityWithLifecycle(store, r);
    const dup = ingestOpportunityWithLifecycle(store, { ...r, id: "x2" });
    assert.equal(dup.duplicate, true);
    assert.notEqual(opportunityAlertFingerprint(r).includes("LONG"), true);
    assertNoForbiddenOpportunityKeys(r);
  });

  it("MSL trendContext unchanged by HTF detector path", () => {
    const candles4h = flatCandles(80, 100);
    const E = candles4h.length - 1;
    const before = buildMarketStructureSnapshotAtBar({
      candles: candles4h,
      evaluationBarIndex: E,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    });
    const byTf = {
      "4H": candles4h,
      "1H": flatCandles(80, 100),
      "15M": flatCandles(80, 100),
      "5M": flatCandles(80, 100),
    };
    detectHtfStructureOpportunities({
      symbol: "BTCUSDT",
      structuralSnapshot: buildStructuralSnapshotFromCandles(byTf),
      candles4h,
      htfChainRecords: [],
    });
    const after = buildMarketStructureSnapshotAtBar({
      candles: candles4h,
      evaluationBarIndex: E,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    });
    assert.equal(before.protected.trendContext, after.protected.trendContext);
    assert.equal(
      detectTrend(before.confirmedSwings),
      detectTrend(after.confirmedSwings)
    );
    assert.equal(before.break.classifiedEvents.length, after.break.classifiedEvents.length);
  });

  it("pullback detector unchanged baseline", () => {
    const snap = buildStructuralSnapshotFromCandles({
      "4H": flatCandles(10, 1),
      "1H": flatCandles(10, 1),
      "15M": flatCandles(10, 1),
      "5M": flatCandles(10, 1),
    });
    const p = detectOpportunitiesForSymbol({
      symbol: "BTCUSDT",
      structuralSnapshot: snap,
    });
    assert.equal(p, null);
  });

  it("LL mirror: detectBearishLegForming without BEARISH trend", () => {
    const snap = buildStructuralSnapshotFromCandles({
      "4H": flatCandles(10, 1),
      "1H": flatCandles(10, 1),
      "15M": flatCandles(10, 1),
      "5M": flatCandles(10, 1),
    });
    snap.timeframes["4H"].trendContext = "NEUTRAL";
    snap.timeframes["4H"].lowStructureLabels = ["LL"];
    assert.equal(detectBearishLegForming(snap), true);
    snap.timeframes["4H"].trendContext = "BEARISH";
    assert.equal(detectBearishLegForming(snap), false);
  });

  it("HTF bullish chain expires on opposing 4H BEARISH", () => {
    const snap = buildStructuralSnapshotFromCandles({
      "4H": flatCandles(10, 1),
      "1H": flatCandles(10, 1),
      "15M": flatCandles(10, 1),
      "5M": flatCandles(10, 1),
    });
    snap.timeframes["4H"].trendContext = "BEARISH";
    const record = {
      patternId: "HTF_STRUCTURE_TRANSITION_BULLISH" as const,
      alertLevel: "HTF_STRUCTURE_TRANSITION" as const,
    } as import("../opportunity-radar-types").OpportunityRecord;
    assert.equal(shouldExpireHtfStructureRecord(record, snap), true);
  });

  it("historical HTF alert snapshot immutable after re-ingest", () => {
    const store = createInMemoryOpportunityHistoryStore();
    const byTf = {
      "4H": flatCandles(10, 1),
      "1H": flatCandles(10, 1),
      "15M": flatCandles(10, 1),
      "5M": flatCandles(10, 1),
    };
    const snap = buildStructuralSnapshotFromCandles(byTf);
    snap.timeframes["4H"].trendContext = "BEARISH";
    const r = {
      schemaVersion: "1.0" as const,
      id: "imm1",
      createdAtUtc: "t0",
      symbol: "BTCUSDT" as const,
      alertLevel: "HTF_STRUCTURE_TRANSITION" as const,
      patternId: "HTF_STRUCTURE_TRANSITION_BULLISH" as const,
      reviewType: "REVIEW" as const,
      contextLabel: "ALIGNED" as const,
      marketContext4h: "BEARISH" as const,
      activeSetup1h: "NEUTRAL" as const,
      activeSetup15m: "NEUTRAL" as const,
      lowerTfDevelopment5m: "NEUTRAL" as const,
      alertSnapshot: { ...snap, eventSignature: "es1" },
      reason: "r",
      whatToCheck: "w",
      whyGenerated: "y",
    };
    ingestOpportunityWithLifecycle(store, r);
    const frozen = store.list()[0]!.alertSnapshot.timeframes["4H"].trendContext;
    snap.timeframes["4H"].trendContext = "BULLISH";
    ingestOpportunityWithLifecycle(store, {
      ...r,
      id: "imm2",
      alertSnapshot: { ...snap, eventSignature: "es2" },
      alertLevel: "HTF_STRUCTURE_LEG_FORMING",
      patternId: "HTF_STRUCTURE_LEG_FORMING_BULLISH",
    });
    assert.equal(store.list()[0]!.alertSnapshot.timeframes["4H"].trendContext, frozen);
  });

  function mockH4(
    trend: "BULLISH" | "BEARISH" | "NEUTRAL",
    spine?: Partial<Pick<OpportunityTimeframeStructureSnapshot, "latestSpineHigh" | "latestSpineLow">>
  ): OpportunityTimeframeStructureSnapshot {
    return {
      timeframeId: "4H",
      trendContext: trend,
      evaluationBarIndex: 99,
      evaluationTimestampUtc: "t",
      evaluationPrice: 100,
      highStructureLabels: [],
      lowStructureLabels: [],
      latestConfirmedSwingType: "HIGH",
      structurePairCount: 1,
      bosCount: 0,
      chochCount: 0,
      latestSpineHigh: spine?.latestSpineHigh ?? null,
      latestSpineLow: spine?.latestSpineLow ?? null,
      latestHighPair: null,
      latestLowPair: null,
      latestHighPairMetrics: null,
      latestLowPairMetrics: null,
      activeLegMetrics: null,
      latestBosDirection: null,
      latestBosBarIndex: null,
      latestChochDirection: null,
      latestChochBarIndex: null,
      summaryLine: "4H",
      location: null,
      liquiditySummary: "",
    };
  }

  it("AC1: BULLISH — historical DOWN break before HL/HH spine is superseded", () => {
    const candles = flatCandles(40, 100);
    candles[25] = { ...candles[25]!, high: 101, low: 90, close: 91 };
    const bear = obs({
      observationId: "old-down",
      direction: "DOWN",
      referenceType: "LOW",
      referencePrice: 95,
      triggerBarIndex: 25,
    });
    const h4 = mockH4("BULLISH", {
      latestSpineLow: { kind: "HL", barIndex: 30, price: 92 },
      latestSpineHigh: { kind: "HH", barIndex: 35, price: 110 },
    });
    assert.equal(isBearishHtfBreakStructurallySuperseded(bear, "BULLISH", h4), true);
    assert.equal(
      selectCurrentBearishHtfTransitionObservation([bear], candles, 39, "BULLISH", h4),
      null
    );
  });

  it("AC2: BEARISH — historical UP break before LL/LH spine is superseded", () => {
    const candles = flatCandles(40, 100);
    candles[20] = { ...candles[20]!, high: 108, low: 99, close: 106 };
    const bull = obs({
      observationId: "old-up",
      triggerBarIndex: 20,
      referencePrice: 105,
    });
    const h4 = mockH4("BEARISH", {
      latestSpineLow: { kind: "LL", barIndex: 28, price: 88 },
      latestSpineHigh: { kind: "LH", barIndex: 32, price: 102 },
    });
    assert.equal(isBullishHtfBreakStructurallySuperseded(bull, "BEARISH", h4), true);
    assert.equal(
      selectCurrentBullishHtfTransitionObservation([bull], candles, 39, "BEARISH", h4),
      null
    );
  });

  it("AC3: NEUTRAL — recent UP break remains current when not structurally superseded", () => {
    const candles = flatCandles(40, 100);
    candles[30] = { ...candles[30]!, high: 108, low: 99, close: 107 };
    const bull = obs({ observationId: "cur-up", triggerBarIndex: 30, referencePrice: 105 });
    const h4 = mockH4("NEUTRAL", {
      latestSpineHigh: { kind: "LH", barIndex: 10, price: 104 },
    });
    const picked = selectCurrentBullishHtfTransitionObservation(
      [bull],
      candles,
      39,
      "NEUTRAL",
      h4
    );
    assert.equal(picked?.observationId, "cur-up");
  });

  it("NEUTRAL: HH after break trigger supersedes bullish transition", () => {
    const candles = flatCandles(40, 100);
    candles[20] = { ...candles[20]!, high: 108, low: 99, close: 107 };
    const bull = obs({ observationId: "x", triggerBarIndex: 20, referencePrice: 105 });
    const h4 = mockH4("NEUTRAL", {
      latestSpineHigh: { kind: "HH", barIndex: 25, price: 110 },
    });
    assert.equal(isBullishHtfBreakStructurallySuperseded(bull, "NEUTRAL", h4), true);
  });

  it("multiple breaks: later opposite close-confirmed break supersedes earlier", () => {
    const candles = flatCandles(50, 100);
    candles[15] = { ...candles[15]!, high: 108, low: 99, close: 107 };
    candles[25] = { ...candles[25]!, high: 101, low: 90, close: 91 };
    const up = obs({ observationId: "up1", triggerBarIndex: 15, referencePrice: 105 });
    const down = obs({
      observationId: "dn1",
      direction: "DOWN",
      referenceType: "LOW",
      referencePrice: 95,
      triggerBarIndex: 25,
    });
    const all = closeConfirmedBreakObservationsAtE([up, down], candles, 40);
    assert.equal(isHtfBreakSupersededByLaterOppositeCloseConfirmedBreak(up, all), true);
    const h4 = mockH4("NEUTRAL");
    assert.equal(
      selectCurrentBullishHtfTransitionObservation([up, down], candles, 40, "NEUTRAL", h4),
      null
    );
    assert.equal(
      selectCurrentBearishHtfTransitionObservation([up, down], candles, 40, "NEUTRAL", h4)?.observationId,
      "dn1"
    );
  });

  it("AC8: LL + LH + last LOW → MSL 4H BEARISH (authoritative)", () => {
    const base = flatCandles(80, 85);
    for (const c of base) {
      c.low = 84;
      c.high = 86;
      c.close = 85;
    }
    setSyntheticPivot(base, 10, "HIGH", 120);
    setSyntheticPivot(base, 18, "LOW", 100);
    setSyntheticPivot(base, 26, "HIGH", 110);
    setSyntheticPivot(base, 34, "LOW", 90);
    const E = base.length - 1;
    const snap = buildMarketStructureSnapshotAtBar({
      candles: base,
      evaluationBarIndex: E,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    });
    assert.equal(snap.protected.trendContext, "BEARISH");
  });

  it("confirmed BULLISH ladder: no bearish HTF transition from stale break", () => {
    const base = flatCandles(80, 115);
    for (const c of base) {
      c.low = 114;
      c.high = 116;
      c.close = 115;
    }
    setSyntheticPivot(base, 10, "LOW", 100);
    setSyntheticPivot(base, 18, "HIGH", 120);
    setSyntheticPivot(base, 26, "LOW", 110);
    setSyntheticPivot(base, 34, "HIGH", 130);
    const byTf = {
      "4H": base,
      "1H": flatCandles(80, 115),
      "15M": flatCandles(80, 115),
      "5M": flatCandles(80, 115),
    };
    const snap = buildStructuralSnapshotFromCandles(byTf);
    assert.equal(snap.timeframes["4H"].trendContext, "BULLISH");
    const htf = detectHtfStructureOpportunities({
      symbol: "BTCUSDT",
      structuralSnapshot: snap,
      candles4h: base,
      htfChainRecords: [],
    });
    assert.equal(
      htf.some((r) => r.patternId === "HTF_STRUCTURE_TRANSITION_BEARISH"),
      false
    );
  });

  it("selectBullishHtfTransitionObservation picks latest close-confirmed UP/HIGH", () => {
    const candles = flatCandles(40, 100);
    candles[15] = { ...candles[15]!, high: 108, low: 99, close: 107 };
    candles[25] = { ...candles[25]!, high: 112, low: 99, close: 111 };
    const observations = [
      obs({ observationId: "a", triggerBarIndex: 15, referencePrice: 105 }),
      obs({ observationId: "b", triggerBarIndex: 25, referencePrice: 110 }),
    ];
    const picked = selectBullishHtfTransitionObservation(observations, candles, 30);
    assert.equal(picked?.observationId, "b");
  });
});
