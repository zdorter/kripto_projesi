import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import { computeAtrSeries } from "../../wave/swing-detector";
import { OPPORTUNITY_RADAR_SWING_CONFIG } from "../opportunity-radar-config";
import {
  detectBullishReclaimCandidates,
  filterCloseReclaimOnly,
} from "../opportunity-radar-bullish-reclaim-research";

function c(i: number, open: number, high: number, low: number, close: number): Candle {
  return {
    time: 1_700_000_000_000 + i * 14_400_000,
    open,
    high,
    low,
    close,
    volume: 1,
  };
}

function baseSeries(n: number): Candle[] {
  const out: Candle[] = [];
  let px = 100;
  for (let i = 0; i < n; i++) {
    px += 0.1;
    const open = px;
    const close = open + (i % 3 === 0 ? -0.3 : 0.25);
    out.push(c(i, open, Math.max(open, close) + 0.15, Math.min(open, close) - 0.15, close));
  }
  return out;
}

function candidateSignature(
  raw: ReturnType<typeof detectBullishReclaimCandidates>
): string {
  return JSON.stringify(
    raw.map((x) => [
      x.rIndex,
      x.gIndex,
      x.variant,
      x.strongBodyMinAtr,
      x.gClose,
      x.atrAtG,
      x.dip,
      x.forward,
      x.reversalQualityT12,
      x.candleMetrics,
      x.rangePositionInWindow,
    ])
  );
}

describe("bullish reclaim ATR precompute regression", () => {
  it("prefix ATR at gIndex matches full-series ATR (Wilder semantics)", () => {
    const candles = baseSeries(200);
    const full = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
    for (let gIndex = 48; gIndex < candles.length; gIndex++) {
      const slice = candles.slice(0, gIndex + 1);
      const prefix = computeAtrSeries([...slice], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
      assert.equal(full[gIndex], prefix[gIndex]);
    }
  });

  it("small fixture: deterministic candidate output", () => {
    const candles = baseSeries(120);
    const a = detectBullishReclaimCandidates({
      symbol: "BTCUSDT",
      candles,
      includeDemandContext: false,
    });
    const b = detectBullishReclaimCandidates({
      symbol: "BTCUSDT",
      candles,
      includeDemandContext: false,
    });
    assert.equal(candidateSignature(a), candidateSignature(b));
  });

  it("candidate-free input returns empty", () => {
    const flat = Array.from({ length: 80 }, (_, i) =>
      c(i, 100, 101, 99, 100.05)
    );
    const out = detectBullishReclaimCandidates({
      symbol: "ETHUSDT",
      candles: flat,
      includeDemandContext: false,
    });
    assert.equal(out.length, 0);
  });

  it("fixture symbols ETH/BNB stable signatures", () => {
    for (const symbol of ["ETHUSDT", "BNBUSDT"] as const) {
      const candles = baseSeries(150);
      const raw = detectBullishReclaimCandidates({
        symbol,
        candles,
        includeDemandContext: false,
      });
      const close = filterCloseReclaimOnly(raw);
      assert.ok(raw.length >= 0);
      const again = detectBullishReclaimCandidates({
        symbol,
        candles,
        includeDemandContext: false,
      });
      assert.equal(candidateSignature(raw), candidateSignature(again));
      assert.equal(filterCloseReclaimOnly(again).length, close.length);
    }
  });

  it("BTC-like fixture with includeDemand false matches two consecutive runs", () => {
    const candles = baseSeries(200);
    const opts = { symbol: "BTCUSDT" as const, candles, includeDemandContext: false as const };
    assert.equal(
      candidateSignature(detectBullishReclaimCandidates(opts)),
      candidateSignature(detectBullishReclaimCandidates(opts))
    );
  });
});
