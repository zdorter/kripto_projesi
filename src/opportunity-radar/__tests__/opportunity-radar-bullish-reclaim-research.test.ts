import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  OR_BULLISH_RECLAIM_RESEARCH_SCHEMA,
  buildBullishReclaimResearchReport,
  buildDipContext,
  classifyReversalQualityT12,
  closeReclaim,
  detectBullishReclaimCandidates,
  isBearishCandle,
  isBullishCandle,
  measureForwardOutcomes,
  reclaimCandidateId,
  verifyReclaimNoLookahead,
  wickReclaim,
} from "../opportunity-radar-bullish-reclaim-research";

function c(
  i: number,
  open: number,
  high: number,
  low: number,
  close: number
): Candle {
  return {
    time: 1_700_000_000_000 + i * 14_400_000,
    open,
    high,
    low,
    close,
    volume: 1,
  };
}

/** Decline then red R and green G closing above R.high */
function reclaimFixture(n = 120): Candle[] {
  const out: Candle[] = [];
  let price = 100;
  for (let i = 0; i < n; i++) {
    if (i < 40) {
      price += 0.2;
    } else if (i < 55) {
      price -= 1.2;
    } else {
      price += 0.15;
    }
    const open = price;
    const close = price + (i % 5 === 3 ? -0.8 : 0.4);
    const high = Math.max(open, close) + 0.5;
    const low = Math.min(open, close) - 0.5;
    out.push(c(i, open, high, low, close));
  }
  const r = 80;
  const R = c(r, 92, 93, 90, 90.5);
  const G = c(r + 1, 90.8, 94, 90.5, 93.5);
  out[r] = R;
  out[r + 1] = G;
  return out;
}

describe("phase-11 bullish reclaim research", () => {
  it("bearish and bullish candle detection", () => {
    assert.equal(isBearishCandle(c(0, 10, 11, 9, 9)), true);
    assert.equal(isBullishCandle(c(0, 9, 11, 8, 10)), true);
  });

  it("wick reclaim vs close reclaim", () => {
    const R = c(0, 100, 102, 99, 99.5);
    const wickOnly = c(1, 99.6, 102.5, 99, 101);
    const closeOk = c(2, 99.6, 103, 99, 102.5);
    assert.equal(wickReclaim(R, wickOnly), true);
    assert.equal(closeReclaim(R, wickOnly), false);
    assert.equal(closeReclaim(R, closeOk), true);
  });

  it("failed reclaim — green does not exceed red high", () => {
    const R = c(0, 100, 105, 99, 99);
    const G = c(1, 99, 104, 98, 103);
    assert.equal(wickReclaim(R, G), false);
    assert.equal(closeReclaim(R, G), false);
  });

  it("detects adjacent R/G candidates only", () => {
    const candles = reclaimFixture();
    const found = detectBullishReclaimCandidates({
      symbol: "BTCUSDT",
      candles,
    }).filter((x) => x.gIndex === 81 && x.variant === "CLOSE_RECLAIM");
    assert.equal(found.length, 1);
    assert.equal(found[0]!.rIndex, 80);
  });

  it("dip context uses causal slice fields", () => {
    const candles = reclaimFixture();
    const dip = buildDipContext("BTCUSDT", candles, 80, 81);
    assert.ok(typeof dip.declineATR === "number" || dip.declineATR === null);
    assert.ok("0.5" in dip.demandProximity);
  });

  it("forward outcome calculation", () => {
    const candles = reclaimFixture();
    const atr = 2;
    const fwd = measureForwardOutcomes(candles, 81, candles[81]!.close, atr);
    assert.equal(fwd.length, 6);
    assert.ok(fwd[0]!.mfe >= 0);
  });

  it("reversal quality buckets", () => {
    const strong = classifyReversalQualityT12({
      horizon: 12,
      mfe: 3,
      mfeATR: 1.8,
      mae: 0.5,
      maeATR: 0.3,
      closeHigher: true,
      successByAtr: {},
      adverseFirstByAtr: {},
    });
    assert.equal(strong, "STRONG_REVERSAL");
  });

  it("BULLISH_RECLAIM_NO_LOOKAHEAD", () => {
    const candles = reclaimFixture();
    const v = verifyReclaimNoLookahead("BTCUSDT", candles, [81, 60, 45]);
    assert.equal(v.failures, 0);
    assert.ok(v.passed);
  });

  it("candidate identity format", () => {
    assert.equal(reclaimCandidateId("BTCUSDT", 123), "OR_RECLAIM_BTCUSDT_4H_origin_123");
  });

  it("insufficient sample flagged in report", () => {
    const candles = reclaimFixture();
    const report = buildBullishReclaimResearchReport({ BTCUSDT: candles } as never);
    assert.equal(report.productionImplementationAllowed, false);
    const tiny = report.aggregateResults.byContext.find((r) => r.candidates < 20);
    if (tiny) {
      assert.equal(tiny.insufficientSample, true);
    }
  });

  it("production isolation gate", () => {
    const report = buildBullishReclaimResearchReport({ BTCUSDT: reclaimFixture() } as never);
    assert.equal(report.productionSafety.mslChanged, "NO");
    assert.equal(report.productionSafety.alertsChanged, "NO");
    assert.equal(report.researchVersion, OR_BULLISH_RECLAIM_RESEARCH_SCHEMA);
  });

  it(
    "integration JSON when present",
    { skip: !existsSync("out/or-bullish-reclaim-research.json") },
    () => {
      const raw = JSON.parse(readFileSync("out/or-bullish-reclaim-research.json", "utf8"));
      assert.equal(raw.researchVersion, OR_BULLISH_RECLAIM_RESEARCH_SCHEMA);
      assert.equal(raw.productionImplementationAllowed, false);
      assert.ok(raw.noLookahead.passed);
    }
  );
});
