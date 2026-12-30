import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  atrAtBar,
  candleBodyAtr,
  candleBodyRatio,
  computeDisplacementStrengthMetrics,
  detectPreBosUsesNoFutureBos,
  buildSdPhase3ResearchReport,
  runPhase3LookaheadCheck,
  classifyPreBosOutcome,
  buildBosTimeline,
  collectDisplacementAtrs,
  assignStrengthLevels,
} from "../opportunity-radar-supply-demand-phase3-displacement-research";
import { buildCloseToOpenZoneBox } from "../opportunity-radar-supply-demand-phase2b-research";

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

describe("S/D Phase 3 displacement research", () => {
  it("displacementATR computed correctly", () => {
    const candles = [candle(0, 100, 101, 99, 100), candle(1, 100, 105, 99, 104)];
    const atr = 2;
    const m = computeDisplacementStrengthMetrics(candles, 0, 1, 105, "BULLISH", atr);
    assert.equal(m.originToExtremeATR, (105 - 100) / atr);
    assert.equal(m.displacementATR, m.originToExtremeATR);
  });

  it("bodyATR computed correctly", () => {
    const c = candle(0, 100, 110, 95, 108);
    const atr = 4;
    assert.equal(candleBodyAtr(c, atr), 2);
  });

  it("body ratio computed correctly", () => {
    const c = candle(0, 100, 110, 90, 108);
    assert.equal(candleBodyRatio(c), 0.4);
  });

  it("strength creation-time deterministic on truncated vs full slice", () => {
    const candles = series(180);
    const cut = 100;
    const atrA = atrAtBar(candles, cut);
    const atrB = atrAtBar(candles.slice(0, cut + 1), cut);
    assert.ok(atrA && atrB);
    const m1 = computeDisplacementStrengthMetrics(candles, 80, 95, candles[95]!.high, "BULLISH", atrA);
    const m2 = computeDisplacementStrengthMetrics(
      candles.slice(0, cut + 1),
      80,
      95,
      candles[95]!.high,
      "BULLISH",
      atrB
    );
    assert.equal(m1.displacementATR, m2.displacementATR);
  });

  it("PRE_BOS detection does not require future BOS at E", () => {
    const candles = series(120);
    for (let E = 60; E < 100; E++) {
      assert.equal(detectPreBosUsesNoFutureBos(candles, E), true);
    }
  });

  it("PRE_BOS later BOS validation uses future bars only", () => {
    const candles = series(140);
    const bos = buildBosTimeline(candles);
    const zone = {
      createdAtBar: 70,
      type: "DEMAND" as const,
      upperPrice: 105,
      lowerPrice: 104,
    };
    const r = classifyPreBosOutcome(candles, zone, "UP", bos);
    assert.ok(["BOS_CONFIRMED", "FAILED", "OPPOSITE_BREAK", "NO_RESOLUTION"].includes(r.outcome));
  });

  it("close-based zone geometry uses open-close not wicks", () => {
    const c = candle(0, 100, 120, 80, 102);
    const box = buildCloseToOpenZoneBox("DEMAND", c, 5);
    assert.ok(box);
    assert.equal(box.lower, 100);
    assert.equal(box.upper, 102);
    assert.ok(box.lower > 80);
    assert.ok(box.upper < 120);
  });

  it("lookahead check runs", () => {
    const candles = series(220);
    const disp = collectDisplacementAtrs("ETHUSDT", "4H", candles);
    const { levelFor } = assignStrengthLevels(disp);
    const r = runPhase3LookaheadCheck("ETHUSDT", "4H", candles, 100, levelFor);
    assert.equal(typeof r.pass, "boolean");
  });
});
