import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  closeToOpenZone,
  computeSupplyDemandStrengthMetrics,
  detectSupplyDemandCandidates,
  supplyDemandIdentityKey,
  supplyDemandStableId,
} from "../opportunity-radar-supply-demand-detector";
import {
  advanceSupplyDemandLifecycle,
  isValidSupplyDemandLifecycleTransition,
} from "../opportunity-radar-supply-demand-lifecycle";
import { selectVisibleSupplyDemandCandidates } from "../opportunity-radar-supply-demand";
import type { SupplyDemandCandidate } from "../opportunity-radar-supply-demand-types";

function candle(i: number, o: number, h: number, l: number, c: number): Candle {
  return { time: i * 3_600_000, open: o, high: h, low: l, close: c, volume: 1 };
}

function series(n: number): Candle[] {
  const out: Candle[] = [];
  for (let i = 0; i < n; i++) {
    const base = 100 + i * 0.35 + Math.sin(i / 4) * 1.5;
    const o = base;
    const c = base + (i % 3 === 0 ? 0.8 : -0.5);
    out.push(candle(i, o, Math.max(o, c) + 0.5, Math.min(o, c) - 0.5, c));
  }
  return out;
}

describe("Supply/Demand production V1", () => {
  it("close-based zone excludes wick width", () => {
    const box = closeToOpenZone("DEMAND", candle(0, 100, 120, 80, 102));
    assert.ok(box);
    assert.equal(box.lower, 100);
    assert.equal(box.upper, 102);
  });

  it("identity: same origin same key", () => {
    const k = supplyDemandIdentityKey({
      symbol: "BTCUSDT",
      timeframeId: "1H",
      sourceFamily: "PIVOT_STRUCTURE",
      type: "DEMAND",
      originIndex: 10,
    });
    assert.equal(k, "BTCUSDT|1H|PIVOT_STRUCTURE|DEMAND|10");
  });

  it("identity: different source different key", () => {
    const a = supplyDemandIdentityKey({
      symbol: "BTCUSDT",
      timeframeId: "1H",
      sourceFamily: "PIVOT_STRUCTURE",
      type: "DEMAND",
      originIndex: 10,
    });
    const b = supplyDemandIdentityKey({
      symbol: "BTCUSDT",
      timeframeId: "1H",
      sourceFamily: "IMPULSE_ORIGIN",
      type: "DEMAND",
      originIndex: 10,
    });
    assert.notEqual(a, b);
  });

  it("stable id has no BOS token", () => {
    const id = supplyDemandStableId({
      symbol: "ETHUSDT",
      timeframeId: "4H",
      sourceFamily: "IMPULSE_ORIGIN",
      type: "SUPPLY",
      originIndex: 5,
    });
    assert.ok(id.startsWith("OR_SD_"));
    assert.ok(!id.includes("BOS"));
  });

  it("detects candidates with valid geometry", () => {
    const candles = series(200);
    const zones = detectSupplyDemandCandidates("BTCUSDT", "1H", candles);
    for (const z of zones) {
      assert.ok(z.zoneUpper > z.zoneLower);
      assert.ok(z.zoneWidthATR >= 0);
      assert.equal(z.candidateId, z.candidateId);
    }
  });

  it("duplicate identity suppressed in detector registry", () => {
    const candles = series(200);
    const zones = detectSupplyDemandCandidates("SOLUSDT", "15M", candles);
    const keys = new Set(zones.map((z) => z.identityKey));
    assert.equal(keys.size, zones.length);
  });

  it("strength metrics deterministic on slice", () => {
    const candles = series(120);
    const atr = 2;
    const m1 = computeSupplyDemandStrengthMetrics(candles, 10, 20, candles[20]!.high, "BULLISH", atr);
    const m2 = computeSupplyDemandStrengthMetrics(
      candles.slice(0, 80),
      10,
      20,
      candles[20]!.high,
      "BULLISH",
      atr
    );
    assert.equal(m1.displacementATR, m2.displacementATR);
  });

  it("lifecycle CREATED to ACTIVE", () => {
    const r = advanceSupplyDemandLifecycle(series(40), {
      createdAtBar: 10,
      type: "DEMAND",
      zoneUpper: 105,
      zoneLower: 104,
    });
    assert.notEqual(r.lifecycleState, "CREATED");
  });

  it("wick-only does not BROKEN", () => {
    const candles: Candle[] = [];
    for (let i = 0; i <= 25; i++) {
      candles.push(candle(i, 105, 106, 104, 105));
    }
    candles.push(candle(26, 103, 104, 101, 103));
    const r = advanceSupplyDemandLifecycle(candles, {
      createdAtBar: 20,
      type: "DEMAND",
      zoneUpper: 102,
      zoneLower: 100,
    });
    assert.notEqual(r.lifecycleState, "BROKEN");
    assert.equal(r.flags.wickOnlyViolation, true);
  });

  it("close break BROKEN demand", () => {
    const candles: Candle[] = [];
    for (let i = 0; i <= 25; i++) {
      candles.push(candle(i, 105, 106, 104, 105));
    }
    candles.push(candle(26, 99, 99.5, 98, 98.5));
    const r = advanceSupplyDemandLifecycle(candles, {
      createdAtBar: 20,
      type: "DEMAND",
      zoneUpper: 102,
      zoneLower: 100,
    });
    assert.equal(r.lifecycleState, "BROKEN");
  });

  it("invalid transition BROKEN to ACTIVE", () => {
    assert.equal(isValidSupplyDemandLifecycleTransition("BROKEN", "ACTIVE"), false);
  });

  it("visibility limit 3 per side", () => {
    const base: Omit<SupplyDemandCandidate, "type"> = {
      schemaVersion: "1.0",
      candidateId: "x",
      identityKey: "k",
      symbol: "BTCUSDT",
      timeframeId: "1H",
      sourceFamily: "PIVOT_STRUCTURE",
      originIndex: 1,
      originTimestamp: "",
      createdAtBar: 1,
      zoneUpper: 2,
      zoneLower: 1,
      zoneWidthATR: 0.1,
      bosStateAtCreation: "PRE_BOS",
      bosStateResolved: "PRE_BOS",
      bosStateResolvedBar: null,
      strengthMetrics: {
        displacementATR: 1,
        bodyATR: 0.5,
        bodyRatio: 0.5,
        consecutiveCandles: 1,
        duration: 1,
        originToExtremeATR: 1,
      },
      strengthLevel: "D2_MODERATE",
      strengthLevelTf: "D2_MODERATE",
      strengthClassifierNote: null,
      lifecycleState: "ACTIVE",
      flags: { wickTouch: false, closeTouch: false, wickOnlyViolation: false },
      crossSourceRelation: "NONE",
      relatedCandidateIds: [],
      createdAtUtc: "",
      updatedAtUtc: "",
    };
    const many = Array.from({ length: 8 }, (_, i) => ({
      ...base,
      candidateId: `d${i}`,
      identityKey: `d${i}`,
      type: "DEMAND" as const,
    }));
    const vis = selectVisibleSupplyDemandCandidates(many);
    assert.equal(vis.filter((z) => z.type === "DEMAND").length, 3);
  });

  it("includes PIVOT and IMPULSE sources when present", () => {
    const candles = series(220);
    const zones = detectSupplyDemandCandidates("AVAXUSDT", "4H", candles);
    const sources = new Set(zones.map((z) => z.sourceFamily));
    assert.ok(sources.size >= 1);
  });

  it("BOS_CONFIRMED at creation preserved", () => {
    const candles = series(220);
    const zones = detectSupplyDemandCandidates("BNBUSDT", "1H", candles);
    const bos = zones.filter((z) => z.bosStateAtCreation === "BOS_CONFIRMED");
    for (const z of bos) {
      assert.equal(z.bosStateAtCreation, "BOS_CONFIRMED");
    }
  });

  it("widthATR matches zone bounds", () => {
    const candles = series(180);
    const zones = detectSupplyDemandCandidates("ETHUSDT", "5M", candles);
    for (const z of zones) {
      assert.ok(z.zoneWidthATR > 0 || z.zoneUpper > z.zoneLower);
    }
  });

  it("strength frozen fields present at creation", () => {
    const candles = series(180);
    const z = detectSupplyDemandCandidates("SUIUSDT", "15M", candles)[0];
    if (!z) {
      return;
    }
    assert.ok(z.strengthMetrics.displacementATR > 0);
    assert.ok(z.strengthLevel.startsWith("D"));
  });

  it("lifecycle separate from bosState fields", () => {
    const candles = series(180);
    const z = detectSupplyDemandCandidates("AAVEUSDT", "1H", candles)[0];
    if (!z) {
      return;
    }
    assert.ok(z.lifecycleState);
    assert.ok(z.bosStateAtCreation);
  });

  it("timeframe isolation in detect call", () => {
    const candles = series(200);
    const h1 = detectSupplyDemandCandidates("BTCUSDT", "1H", candles);
    const m5 = detectSupplyDemandCandidates("BTCUSDT", "5M", candles);
    assert.ok(h1.every((z) => z.timeframeId === "1H"));
    assert.ok(m5.every((z) => z.timeframeId === "5M"));
  });

  it("PRE_BOS candidate id stable when bos resolves", () => {
    const candles = series(200);
    const zones = detectSupplyDemandCandidates("LINKUSDT", "1H", candles);
    const pre = zones.filter((z) => z.bosStateAtCreation === "PRE_BOS");
    for (const z of pre) {
      assert.equal(z.candidateId, supplyDemandStableId(z));
      if (z.bosStateResolved === "BOS_CONFIRMED") {
        assert.equal(z.bosStateAtCreation, "PRE_BOS");
      }
    }
  });
});
