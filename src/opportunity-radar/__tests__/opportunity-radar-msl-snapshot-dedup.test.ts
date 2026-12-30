import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import { buildMarketStructureSnapshotAtBar } from "../../wave/market-structure/market-structure-snapshot";
import { OPPORTUNITY_RADAR_SWING_CONFIG } from "../opportunity-radar-config";
import {
  buildMslBaselineRowsFromSnapshot,
  extractMslBaselineRows,
} from "../opportunity-radar-4h-structural-swing-research";
import {
  RECLAIM_FORWARD_HORIZONS,
  RECLAIM_MIN_G_INDEX,
  detectBullishReclaimCandidates,
  filterCloseReclaimOnly,
  isBearishCandle,
  isBullishCandle,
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
    px += 0.05 + (i % 7) * 0.02;
    const open = px;
    const close = open + (i % 5 === 0 ? -0.4 : 0.35);
    out.push(c(i, open, Math.max(open, close) + 0.2, Math.min(open, close) - 0.2, close));
  }
  return out;
}

function collectGIndices(candles: Candle[]): number[] {
  const maxG = candles.length - 1 - Math.max(...RECLAIM_FORWARD_HORIZONS);
  const out: number[] = [];
  for (let r = RECLAIM_MIN_G_INDEX - 1; r < maxG; r++) {
    if (isBearishCandle(candles[r]!) && isBullishCandle(candles[r + 1]!)) {
      out.push(r + 1);
    }
  }
  return out;
}

function candidateSig(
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
      x.candleMetrics,
      x.rangePositionInWindow,
      x.reversalQualityT12,
    ])
  );
}

describe("MSL snapshot dedup in mslAndStructuralLowAtBar", () => {
  it("buildMslBaselineRowsFromSnapshot matches extractMslBaselineRows rows on BTC-like fixture", () => {
    const candles = baseSeries(200);
    for (const gIndex of collectGIndices(candles)) {
      const slice = candles.slice(0, gIndex + 1);
      const legacy = extractMslBaselineRows(slice);
      const snap = buildMarketStructureSnapshotAtBar({
        candles: [...slice],
        evaluationBarIndex: gIndex,
        swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
      });
      const rows = buildMslBaselineRowsFromSnapshot(snap, slice);
      assert.deepEqual(rows, legacy.rows, `gIndex ${gIndex}`);
      assert.equal(snap.evaluationBarIndex, legacy.snapshot.evaluationBarIndex);
    }
  });

  it("ETH/BNB-like fixtures: detector output is stable across consecutive runs", () => {
    for (const symbol of ["ETHUSDT", "BNBUSDT"] as const) {
      const candles = baseSeries(180);
      const opts = { symbol, candles, includeDemandContext: false as const };
      assert.equal(
        candidateSig(detectBullishReclaimCandidates(opts)),
        candidateSig(detectBullishReclaimCandidates(opts))
      );
    }
  });

  it("BTC-like fixture: CLOSE_RECLAIM count and latest gIndex stable", () => {
    const candles = baseSeries(200);
    const raw = detectBullishReclaimCandidates({
      symbol: "BTCUSDT",
      candles,
      includeDemandContext: false,
    });
    const close = filterCloseReclaimOnly(raw);
    const again = detectBullishReclaimCandidates({
      symbol: "BTCUSDT",
      candles,
      includeDemandContext: false,
    });
    assert.equal(candidateSig(raw), candidateSig(again));
    assert.equal(filterCloseReclaimOnly(again).length, close.length);
  });

  it("empty-adjacent path: small series still matches extract baseline rows", () => {
    const candles = baseSeries(90);
    const slice = candles.slice(0, 60);
    const legacy = extractMslBaselineRows(slice);
    const E = slice.length - 1;
    const snap = buildMarketStructureSnapshotAtBar({
      candles: [...slice],
      evaluationBarIndex: E,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    });
    assert.deepEqual(
      buildMslBaselineRowsFromSnapshot(snap, slice),
      legacy.rows
    );
  });
});
