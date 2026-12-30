import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import { OPPORTUNITY_RADAR_SYMBOLS } from "../opportunity-radar-config";
import type { OpportunityRadarSymbol } from "../opportunity-radar-types";
import {
  PHASE17_R_RANGE_MIN_ATR,
  buildPhase17CombinedContextReport,
  phase17TierPredicate,
} from "../opportunity-radar-bullish-reclaim-phase17-combined-context";
import {
  detectBullishReclaimCandidates,
  filterCloseReclaimOnly,
  reclaimNearMeaningfulLow,
  reclaimRedCandleRangeAtr,
  reclaimRedRangeAtLeastAtr,
} from "../opportunity-radar-bullish-reclaim-research";
import { buildHistoricalReclaimChartMarkers } from "../opportunity-radar-bullish-reclaim-descriptive-panel";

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
    px += 0.15;
    const open = px;
    const close = open + 0.25;
    out.push(c(i, open, Math.max(open, close) + 0.2, Math.min(open, close) - 0.2, close));
  }
  return out;
}

function candlesBySymbol(sym: OpportunityRadarSymbol, candles: Candle[]) {
  const map = {} as Record<OpportunityRadarSymbol, readonly Candle[]>;
  for (const s of OPPORTUNITY_RADAR_SYMBOLS) {
    map[s] = s === sym ? candles : baseSeries(80);
  }
  return map;
}

describe("phase-17 combined R-range + low context", () => {
  it("T0 is all CLOSE_RECLAIM", () => {
    const sym = "BTCUSDT";
    const candles = baseSeries(120);
    const close = filterCloseReclaimOnly(
      detectBullishReclaimCandidates({ symbol: sym, candles, includeDemandContext: false })
    );
    const pred = phase17TierPredicate("T0", candlesBySymbol(sym, candles));
    assert.equal(close.filter(pred).length, close.length);
  });

  it("T1 requires R.range >= 1 ATR", () => {
    const sym = "BTCUSDT";
    const candles = baseSeries(120);
    const close = filterCloseReclaimOnly(
      detectBullishReclaimCandidates({ symbol: sym, candles, includeDemandContext: false })
    );
    const pred = phase17TierPredicate("T1", candlesBySymbol(sym, candles));
    for (const row of close.filter(pred)) {
      const r = reclaimRedCandleRangeAtr(row, candles)!;
      assert.ok(r >= PHASE17_R_RANGE_MIN_ATR - 1e-9);
    }
  });

  it("T2 uses Phase 12 meaningful low", () => {
    const sym = "BTCUSDT";
    const candles = baseSeries(120);
    const close = filterCloseReclaimOnly(
      detectBullishReclaimCandidates({ symbol: sym, candles, includeDemandContext: false })
    );
    const pred = phase17TierPredicate("T2", candlesBySymbol(sym, candles));
    for (const row of close.filter(pred)) {
      assert.equal(reclaimNearMeaningfulLow(row), true);
    }
  });

  it("T3 is intersection of T1 and T2", () => {
    const sym = "BTCUSDT";
    const candles = baseSeries(120);
    const map = candlesBySymbol(sym, candles);
    const close = filterCloseReclaimOnly(
      detectBullishReclaimCandidates({ symbol: sym, candles, includeDemandContext: false })
    );
    const p0 = phase17TierPredicate("T3", map);
    const p1 = phase17TierPredicate("T1", map);
    const p2 = phase17TierPredicate("T2", map);
    const t3 = close.filter(p0);
    const manual = close.filter((c) => p1(c) && p2(c));
    assert.deepEqual(
      t3.map((x) => x.gIndex).sort((a, b) => a - b),
      manual.map((x) => x.gIndex).sort((a, b) => a - b)
    );
    for (const row of t3) {
      assert.ok(reclaimRedRangeAtLeastAtr(row, candles, PHASE17_R_RANGE_MIN_ATR));
      assert.ok(reclaimNearMeaningfulLow(row));
    }
  });

  it("R.range ATR uses high-low at R index", () => {
    const sym = "BTCUSDT";
    const candles = baseSeries(120);
    const close = filterCloseReclaimOnly(
      detectBullishReclaimCandidates({ symbol: sym, candles, includeDemandContext: false })
    );
    const row = close[0];
    if (!row) {
      return;
    }
    const ratio = reclaimRedCandleRangeAtr(row, candles);
    assert.ok(ratio != null && ratio > 0);
    const totalRange = row.rHigh - row.rLow;
    assert.ok(totalRange > Math.abs(row.rClose - row.rOpen));
  });

  it("detector unchanged after report build", () => {
    const sym = "BTCUSDT";
    const candles = baseSeries(120);
    const before = detectBullishReclaimCandidates({ symbol: sym, candles, includeDemandContext: false });
    buildPhase17CombinedContextReport(candlesBySymbol(sym, candles));
    const after = detectBullishReclaimCandidates({ symbol: sym, candles, includeDemandContext: false });
    assert.deepEqual(after.length, before.length);
  });

  it("phase 15 historical markers unchanged", () => {
    const sym = "BTCUSDT";
    const candles = baseSeries(90);
    const a = buildHistoricalReclaimChartMarkers(sym, candles, true);
    buildPhase17CombinedContextReport(candlesBySymbol(sym, candles));
    const b = buildHistoricalReclaimChartMarkers(sym, candles, true);
    assert.deepEqual(b, a);
  });

  it("integration JSON when present", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { existsSync, readFileSync } = require("node:fs") as typeof import("node:fs");
    const path = "out/or-bullish-reclaim-phase17-combined-context.json";
    if (!existsSync(path)) {
      return;
    }
    const j = JSON.parse(readFileSync(path, "utf8")) as { schemaVersion: string };
    assert.match(j.schemaVersion, /PHASE17/);
  });
});
