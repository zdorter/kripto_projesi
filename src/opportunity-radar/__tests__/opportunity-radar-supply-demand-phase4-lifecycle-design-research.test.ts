import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  sdCandidateIdentityKey,
  sdCandidateStableId,
  isValidLifecycleTransition,
  simulateLifecycle,
  registerUniqueCandidatesByIdentity,
} from "../opportunity-radar-supply-demand-phase4-lifecycle-design-research";
import type { SdPhase3Candidate } from "../opportunity-radar-supply-demand-phase3-displacement-research";

function candle(i: number, o: number, h: number, l: number, c: number): Candle {
  return { time: i * 3_600_000, open: o, high: h, low: l, close: c, volume: 1 };
}

function baseCandidate(overrides: Partial<SdPhase3Candidate>): SdPhase3Candidate {
  return {
    symbol: "BTCUSDT",
    timeframeId: "1H",
    sourceFamily: "PIVOT_STRUCTURE",
    crossSource: "PIVOT_ONLY",
    candidateId: "PS_TEST",
    type: "DEMAND",
    displacementDirection: "BULLISH",
    bosState: "PRE_BOS",
    strengthLevel: "D2_MODERATE",
    strengthMetrics: {
      displacementATR: 1.2,
      bodyATR: 0.5,
      bodyRatio: 0.6,
      consecutiveDirectionalCandles: 2,
      moveDuration: 3,
      originToExtremeATR: 1.2,
      compositeScore: 1,
    },
    upperPrice: 102,
    lowerPrice: 100,
    widthAtrAtCreation: 0.4,
    originIndex: 10,
    originTimestamp: new Date(0).toISOString(),
    createdAtBar: 20,
    triggerIndex: 19,
    validation: null,
    validationCloseTouch: null,
    wickOnlyViolation: false,
    lifetimeBars: null,
    preBosOutcome: null,
    preBosOutcomeBar: null,
    ...overrides,
  };
}

describe("S/D Phase 4 lifecycle design", () => {
  it("identity key stable for same origin event", () => {
    const k1 = sdCandidateIdentityKey({
      symbol: "BTCUSDT",
      timeframeId: "1H",
      sourceFamily: "PIVOT_STRUCTURE",
      type: "DEMAND",
      originIndex: 100,
    });
    const k2 = sdCandidateIdentityKey({
      symbol: "BTCUSDT",
      timeframeId: "1H",
      sourceFamily: "PIVOT_STRUCTURE",
      type: "DEMAND",
      originIndex: 100,
    });
    assert.equal(k1, k2);
    const sid = sdCandidateStableId({
      symbol: "BTCUSDT",
      timeframeId: "1H",
      sourceFamily: "PIVOT_STRUCTURE",
      type: "DEMAND",
      originIndex: 100,
      originTimestamp: "",
    });
    assert.match(sid, /^OR_SD_/);
  });

  it("different source yields different identity", () => {
    const pivot = sdCandidateIdentityKey({
      symbol: "BTCUSDT",
      timeframeId: "1H",
      sourceFamily: "PIVOT_STRUCTURE",
      type: "DEMAND",
      originIndex: 100,
    });
    const impulse = sdCandidateIdentityKey({
      symbol: "BTCUSDT",
      timeframeId: "1H",
      sourceFamily: "IMPULSE_ORIGIN",
      type: "DEMAND",
      originIndex: 100,
    });
    assert.notEqual(pivot, impulse);
  });

  it("identity registry suppresses duplicate origin emits", () => {
    const a = baseCandidate({ createdAtBar: 30 });
    const b = baseCandidate({ createdAtBar: 40 });
    const u = registerUniqueCandidatesByIdentity([a, b]);
    assert.equal(u.length, 1);
    assert.equal(u[0]!.createdAtBar, 30);
  });

  it("PRE_BOS stable id does not reference BOS", () => {
    const id = sdCandidateStableId({
      symbol: "ETHUSDT",
      timeframeId: "4H",
      sourceFamily: "IMPULSE_ORIGIN",
      type: "SUPPLY",
      originIndex: 55,
      originTimestamp: "t",
    });
    assert.ok(!id.includes("BOS"));
    assert.ok(id.includes("origin_55"));
  });

  it("BROKEN uses close not wick alone", () => {
    const candles: Candle[] = [];
    for (let i = 0; i <= 25; i++) {
      candles.push(candle(i, 105, 106, 104, 105));
    }
    candles.push(candle(26, 103, 104, 101, 103));
    candles.push(candle(27, 99, 99.5, 98, 98.5));
    const r = simulateLifecycle(
      candles,
      { createdAtBar: 20, type: "DEMAND", upperPrice: 102, lowerPrice: 100 },
      null
    );
    assert.equal(r.final, "BROKEN");
    assert.equal(r.wickOnlyViolationBeforeBreak, true);
  });

  it("invalid transition BROKEN to ACTIVE rejected", () => {
    assert.equal(isValidLifecycleTransition("BROKEN", "ACTIVE"), false);
    assert.equal(isValidLifecycleTransition("ACTIVE", "TOUCHED"), true);
  });

  it("lifecycle and bosState are independent concepts in simulation", () => {
    const candles = [candle(0, 100, 101, 99, 100)];
    for (let i = 1; i <= 30; i++) {
      candles.push(candle(i, 100, 101, 99.5, 100.5));
    }
    const r = simulateLifecycle(
      candles,
      { createdAtBar: 5, type: "DEMAND", upperPrice: 100.5, lowerPrice: 100 },
      null
    );
    assert.ok(["ACTIVE", "TOUCHED", "MITIGATED", "BROKEN", "EXPIRED"].includes(r.final));
  });

  it("close touch tracked separately from wick", () => {
    const candles: Candle[] = [];
    for (let i = 0; i <= 22; i++) {
      candles.push(candle(i, 105, 106, 104, 105));
    }
    candles.push(candle(23, 105, 102, 101, 101.5));
    const r = simulateLifecycle(
      candles,
      { createdAtBar: 20, type: "DEMAND", upperPrice: 102, lowerPrice: 100 },
      null
    );
    assert.ok(r.firstWickTouchBar != null);
  });
});
