import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  OPPORTUNITY_RADAR_SYMBOLS,
  OPPORTUNITY_RADAR_TIMEFRAMES,
  closedEvaluationBarIndex,
} from "../opportunity-radar-config";
import {
  detectPullbackWatchOpportunity,
  detectOpportunitiesForSymbol,
} from "../opportunity-radar-detector";
import {
  opportunityAlertFingerprint,
  shouldEmitOpportunityAlert,
} from "../opportunity-radar-deduplication";
import {
  createInMemoryOpportunityHistoryStore,
  ingestOpportunityIfNew,
} from "../opportunity-radar-store";
import { assertNoForbiddenOpportunityKeys } from "../opportunity-radar-forbidden";
import { buildTimeframeStructureSnapshot } from "../opportunity-radar-structure";
import { flatCandles } from "../../wave/__tests__/test-helpers";
import type {
  OpportunityRadarSymbol,
  OpportunityRadarTimeframeId,
  OpportunityStructuralSnapshot,
  OpportunityTimeframeStructureSnapshot,
} from "../opportunity-radar-types";

function mockTf(
  timeframeId: OpportunityRadarTimeframeId,
  trend: "BULLISH" | "BEARISH" | "NEUTRAL",
  choch: { direction: "UP" | "DOWN"; barIndex: number } | null = null,
  structure?: {
    latestConfirmedSwingType?: "HIGH" | "LOW" | null;
    lowStructureLabels?: string[];
    highStructureLabels?: string[];
  }
): OpportunityTimeframeStructureSnapshot {
  return {
    timeframeId,
    trendContext: trend,
    evaluationBarIndex: 99,
    evaluationTimestampUtc: "2026-01-01T00:00:00.000Z",
    evaluationPrice: 100,
    highStructureLabels: structure?.highStructureLabels ?? [],
    lowStructureLabels: structure?.lowStructureLabels ?? [],
    latestConfirmedSwingType: structure?.latestConfirmedSwingType ?? null,
    structurePairCount: 0,
    bosCount: 0,
    chochCount: choch ? 1 : 0,
    latestSpineHigh: { kind: "SH", barIndex: 90, price: 110 },
    latestSpineLow: { kind: "SL", barIndex: 80, price: 90 },
    latestHighPair: null,
    latestLowPair: null,
    latestHighPairMetrics: null,
    latestLowPairMetrics: null,
    activeLegMetrics: null,
    latestBosDirection: null,
    latestBosBarIndex: null,
    latestChochDirection: choch?.direction ?? null,
    latestChochBarIndex: choch?.barIndex ?? null,
    summaryLine: `${timeframeId} ${trend}`,
    location: null,
    liquiditySummary: "BSL candidates 0 · SSL candidates 0 · EQH 0 · EQL 0 · Pools 0",
  };
}

function mockSnapshot(
  partial: Partial<Record<OpportunityRadarTimeframeId, OpportunityTimeframeStructureSnapshot>>,
  eventSignature = "test-sig"
): OpportunityStructuralSnapshot {
  const defaults = {
    "4H": mockTf("4H", "NEUTRAL"),
    "1H": mockTf("1H", "NEUTRAL"),
    "15M": mockTf("15M", "NEUTRAL"),
    "5M": mockTf("5M", "NEUTRAL"),
  };
  return {
    eventSignature,
    timeframes: { ...defaults, ...partial },
  };
}

function detect(symbol: OpportunityRadarSymbol, snap: OpportunityStructuralSnapshot, prev4h?: "NEUTRAL" | "BULLISH" | "BEARISH") {
  return detectOpportunitiesForSymbol({
    symbol,
    structuralSnapshot: snap,
    previousMarketContext4h: prev4h ?? null,
    nowUtc: "2026-01-01T12:00:00.000Z",
  });
}

describe("opportunity-radar phase 1", () => {
  it("symbol universe has exactly 9 configured symbols", () => {
    assert.equal(OPPORTUNITY_RADAR_SYMBOLS.length, 9);
    assert.deepEqual([...OPPORTUNITY_RADAR_TIMEFRAMES], ["4H", "1H", "15M", "5M"]);
  });

  it("long pullback watch → WATCH", () => {
    const opp = detect(
      "BTCUSDT",
      mockSnapshot({
        "1H": mockTf("1H", "BULLISH"),
        "15M": mockTf("15M", "BULLISH"),
        "5M": mockTf("5M", "BEARISH"),
      })
    );
    assert.ok(opp);
    assert.equal(opp!.patternId, "PULLBACK_WATCH_BULLISH");
    assert.equal(opp!.alertLevel, "WATCH");
    assert.equal(opp!.contextLabel, "ALIGNED");
  });

  it("short pullback watch → WATCH", () => {
    const opp = detect(
      "ETHUSDT",
      mockSnapshot({
        "1H": mockTf("1H", "BEARISH"),
        "15M": mockTf("15M", "BEARISH"),
        "5M": mockTf("5M", "BULLISH"),
      })
    );
    assert.ok(opp);
    assert.equal(opp!.patternId, "PULLBACK_WATCH_BEARISH");
    assert.equal(opp!.alertLevel, "WATCH");
  });

  it("counter-trend context when 4H conflicts with 1H setup", () => {
    const opp = detect(
      "SOLUSDT",
      mockSnapshot({
        "4H": mockTf("4H", "BEARISH"),
        "1H": mockTf("1H", "BULLISH"),
        "15M": mockTf("15M", "BULLISH"),
        "5M": mockTf("5M", "BEARISH"),
      })
    );
    assert.ok(opp);
    assert.equal(opp!.contextLabel, "COUNTER_TREND");
    assert.equal(opp!.reviewType, "REVIEW");
  });

  it("IMPORTANT when 5M CHoCH recovery aligns with setup", () => {
    const opp = detect(
      "BTCUSDT",
      mockSnapshot({
        "1H": mockTf("1H", "BULLISH"),
        "15M": mockTf("15M", "BULLISH"),
        "5M": mockTf("5M", "BEARISH", { direction: "UP", barIndex: 98 }),
      })
    );
    assert.ok(opp);
    assert.equal(opp!.alertLevel, "IMPORTANT");
  });

  it("HIGH ATTENTION when 4H confirms from prior NEUTRAL", () => {
    const opp = detect(
      "BTCUSDT",
      mockSnapshot({
        "4H": mockTf("4H", "BULLISH"),
        "1H": mockTf("1H", "BULLISH"),
        "15M": mockTf("15M", "BULLISH"),
        "5M": mockTf("5M", "BEARISH"),
      }),
      "NEUTRAL"
    );
    assert.ok(opp);
    assert.equal(opp!.alertLevel, "HIGH_ATTENTION");
  });

  it("alert deduplication suppresses repeated identical state", () => {
    const store = createInMemoryOpportunityHistoryStore();
    const snap = mockSnapshot({
      "1H": mockTf("1H", "BULLISH"),
      "15M": mockTf("15M", "BULLISH"),
      "5M": mockTf("5M", "BEARISH"),
    });
    const a = detect("BTCUSDT", snap)!;
    assert.equal(ingestOpportunityIfNew(store, a).accepted, true);
    const b = detect("BTCUSDT", snap)!;
    assert.equal(ingestOpportunityIfNew(store, b).duplicate, true);
    assert.equal(store.list().length, 1);
  });

  it("dedup allows new alert when event signature changes", () => {
    const store = createInMemoryOpportunityHistoryStore();
    const first = detect(
      "BTCUSDT",
      mockSnapshot(
        {
          "1H": mockTf("1H", "BULLISH"),
          "15M": mockTf("15M", "BULLISH"),
          "5M": mockTf("5M", "BEARISH"),
        },
        "sig-a"
      )
    )!;
    ingestOpportunityIfNew(store, first);
    const second = detect(
      "BTCUSDT",
      mockSnapshot(
        {
          "1H": mockTf("1H", "BULLISH"),
          "15M": mockTf("15M", "BULLISH"),
          "5M": mockTf("5M", "BEARISH", { direction: "UP", barIndex: 99 }),
        },
        "sig-b"
      )
    )!;
    assert.notEqual(opportunityAlertFingerprint(first), opportunityAlertFingerprint(second));
    assert.equal(shouldEmitOpportunityAlert(second, store.lastFingerprintBySymbolPattern()), true);
  });

  it("alert snapshot immutability in store", () => {
    const store = createInMemoryOpportunityHistoryStore();
    const opp = detect(
      "BNBUSDT",
      mockSnapshot({
        "1H": mockTf("1H", "BULLISH"),
        "15M": mockTf("15M", "BULLISH"),
        "5M": mockTf("5M", "BEARISH"),
      })
    )!;
    ingestOpportunityIfNew(store, opp);
    opp.alertSnapshot.eventSignature = "MUTATED";
    assert.notEqual(store.list()[0]!.alertSnapshot.eventSignature, "MUTATED");
  });

  it("opportunity output has no forbidden trading fields", () => {
    const opp = detect(
      "LINKUSDT",
      mockSnapshot({
        "1H": mockTf("1H", "BEARISH"),
        "15M": mockTf("15M", "BEARISH"),
        "5M": mockTf("5M", "BULLISH"),
      })
    );
    assert.ok(opp);
    assert.doesNotThrow(() => assertNoForbiddenOpportunityKeys(opp));
  });

  it("deterministic detection for fixed input", () => {
    const snap = mockSnapshot({
      "1H": mockTf("1H", "BULLISH"),
      "15M": mockTf("15M", "BULLISH"),
      "5M": mockTf("5M", "BEARISH"),
    });
    const a = JSON.stringify(
      detectPullbackWatchOpportunity({
        symbol: "SUIUSDT",
        structuralSnapshot: snap,
        nowUtc: "2026-01-01T00:00:00.000Z",
      })
    );
    const b = JSON.stringify(
      detectPullbackWatchOpportunity({
        symbol: "SUIUSDT",
        structuralSnapshot: snap,
        nowUtc: "2026-01-01T00:00:00.000Z",
      })
    );
    assert.equal(a, b);
  });

  it("structure evaluation uses closed evaluation bar only", () => {
    const candles = flatCandles(50, 100);
    const E = closedEvaluationBarIndex(candles.length);
    const snap = buildTimeframeStructureSnapshot("1H", candles);
    assert.equal(snap.evaluationBarIndex, E);
    assert.ok(snap.evaluationBarIndex < candles.length);
  });
});

describe("opportunity-radar phase 2 — SETUP_DEVELOPING", () => {
  it("bullish DEVELOPING when 1H/15M bull, 5M neutral, last LOW, LL", () => {
    const opp = detect(
      "ETHUSDT",
      mockSnapshot({
        "1H": mockTf("1H", "BULLISH"),
        "15M": mockTf("15M", "BULLISH"),
        "5M": mockTf("5M", "NEUTRAL", null, {
          latestConfirmedSwingType: "LOW",
          lowStructureLabels: ["HL", "LL"],
        }),
      })
    );
    assert.ok(opp);
    assert.equal(opp!.patternId, "PULLBACK_DEVELOPING_BULLISH");
    assert.equal(opp!.alertLevel, "SETUP_DEVELOPING");
  });

  it("no bullish DEVELOPING when 5M neutral without LL", () => {
    const opp = detect(
      "ETHUSDT",
      mockSnapshot({
        "1H": mockTf("1H", "BULLISH"),
        "15M": mockTf("15M", "BULLISH"),
        "5M": mockTf("5M", "NEUTRAL", null, {
          latestConfirmedSwingType: "LOW",
          lowStructureLabels: ["HL", "HL"],
        }),
      })
    );
    assert.equal(opp, null);
  });

  it("5M BEARISH yields WATCH not DEVELOPING", () => {
    const opp = detect(
      "ETHUSDT",
      mockSnapshot({
        "1H": mockTf("1H", "BULLISH"),
        "15M": mockTf("15M", "BULLISH"),
        "5M": mockTf("5M", "BEARISH", null, {
          latestConfirmedSwingType: "LOW",
          lowStructureLabels: ["LL"],
        }),
      })
    );
    assert.ok(opp);
    assert.equal(opp!.alertLevel, "WATCH");
    assert.equal(opp!.patternId, "PULLBACK_WATCH_BULLISH");
  });

  it("no bullish DEVELOPING when 5M BULLISH", () => {
    const opp = detect(
      "SOLUSDT",
      mockSnapshot({
        "1H": mockTf("1H", "BULLISH"),
        "15M": mockTf("15M", "BULLISH"),
        "5M": mockTf("5M", "BULLISH", null, {
          latestConfirmedSwingType: "HIGH",
          lowStructureLabels: ["LL"],
        }),
      })
    );
    assert.equal(opp, null);
  });

  it("bearish DEVELOPING when 1H/15M bear, 5M neutral, last HIGH, LH", () => {
    const opp = detect(
      "AVAXUSDT",
      mockSnapshot({
        "1H": mockTf("1H", "BEARISH"),
        "15M": mockTf("15M", "BEARISH"),
        "5M": mockTf("5M", "NEUTRAL", null, {
          latestConfirmedSwingType: "HIGH",
          highStructureLabels: ["HH", "LH"],
        }),
      })
    );
    assert.ok(opp);
    assert.equal(opp!.patternId, "PULLBACK_DEVELOPING_BEARISH");
    assert.equal(opp!.alertLevel, "SETUP_DEVELOPING");
  });

  it("no bearish DEVELOPING when 5M neutral without LH", () => {
    const opp = detect(
      "AVAXUSDT",
      mockSnapshot({
        "1H": mockTf("1H", "BEARISH"),
        "15M": mockTf("15M", "BEARISH"),
        "5M": mockTf("5M", "NEUTRAL", null, {
          latestConfirmedSwingType: "HIGH",
          highStructureLabels: ["HH", "HH"],
        }),
      })
    );
    assert.equal(opp, null);
  });

  it("DEVELOPING deduplication suppresses repeated identical state", () => {
    const store = createInMemoryOpportunityHistoryStore();
    const snap = mockSnapshot(
      {
        "1H": mockTf("1H", "BULLISH"),
        "15M": mockTf("15M", "BULLISH"),
        "5M": mockTf("5M", "NEUTRAL", null, {
          latestConfirmedSwingType: "LOW",
          lowStructureLabels: ["LL"],
        }),
      },
      "dev-sig"
    );
    const a = detect("ETHUSDT", snap)!;
    assert.equal(a.alertLevel, "SETUP_DEVELOPING");
    assert.equal(ingestOpportunityIfNew(store, a).accepted, true);
    const b = detect("ETHUSDT", snap)!;
    assert.equal(ingestOpportunityIfNew(store, b).duplicate, true);
    assert.equal(store.list().length, 1);
  });

  it("DEVELOPING → WATCH transition creates a new record", () => {
    const store = createInMemoryOpportunityHistoryStore();
    const developing = detect(
      "ETHUSDT",
      mockSnapshot(
        {
          "1H": mockTf("1H", "BULLISH"),
          "15M": mockTf("15M", "BULLISH"),
          "5M": mockTf("5M", "NEUTRAL", null, {
            latestConfirmedSwingType: "LOW",
            lowStructureLabels: ["LL"],
          }),
        },
        "sig-dev"
      )
    )!;
    ingestOpportunityIfNew(store, developing);
    const watch = detect(
      "ETHUSDT",
      mockSnapshot(
        {
          "1H": mockTf("1H", "BULLISH"),
          "15M": mockTf("15M", "BULLISH"),
          "5M": mockTf("5M", "BEARISH"),
        },
        "sig-watch"
      )
    )!;
    assert.equal(watch.alertLevel, "WATCH");
    assert.notEqual(
      opportunityAlertFingerprint(developing),
      opportunityAlertFingerprint(watch)
    );
    assert.equal(ingestOpportunityIfNew(store, watch).accepted, true);
    assert.equal(store.list().length, 2);
  });

  it("DEVELOPING alert snapshot immutability in store", () => {
    const store = createInMemoryOpportunityHistoryStore();
    const opp = detect(
      "SOLUSDT",
      mockSnapshot({
        "1H": mockTf("1H", "BULLISH"),
        "15M": mockTf("15M", "BULLISH"),
        "5M": mockTf("5M", "NEUTRAL", null, {
          latestConfirmedSwingType: "LOW",
          lowStructureLabels: ["LL"],
        }),
      })
    )!;
    ingestOpportunityIfNew(store, opp);
    opp.alertSnapshot.eventSignature = "MUTATED";
    assert.notEqual(store.list()[0]!.alertSnapshot.eventSignature, "MUTATED");
  });

  it("DEVELOPING output has no forbidden trading fields", () => {
    const opp = detect(
      "ETHUSDT",
      mockSnapshot({
        "1H": mockTf("1H", "BULLISH"),
        "15M": mockTf("15M", "BULLISH"),
        "5M": mockTf("5M", "NEUTRAL", null, {
          latestConfirmedSwingType: "LOW",
          lowStructureLabels: ["LL"],
        }),
      })
    );
    assert.ok(opp);
    assert.doesNotThrow(() => assertNoForbiddenOpportunityKeys(opp));
  });

  it("structure snapshot exposes latest confirmed swing type from candles", () => {
    const candles = flatCandles(50, 100);
    const snap = buildTimeframeStructureSnapshot("1H", candles);
    assert.ok(
      snap.latestConfirmedSwingType === "HIGH" ||
        snap.latestConfirmedSwingType === "LOW" ||
        snap.latestConfirmedSwingType === null
    );
  });
});
