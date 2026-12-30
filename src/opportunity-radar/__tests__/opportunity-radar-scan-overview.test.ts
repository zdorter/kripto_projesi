import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { flatCandles } from "../../wave/__tests__/test-helpers";
import type { OhlcvProvider } from "../../providers/ohlcv";
import type { Candle } from "../../wave/types";
import { createInMemoryOpportunityHistoryStore } from "../opportunity-radar-store";
import {
  scanOpportunityRadarOverview,
  scanSymbolOverviewRow,
} from "../opportunity-radar-scan";
import { OPPORTUNITY_RADAR_SYMBOLS } from "../opportunity-radar-config";
import { buildStructuralSnapshotFromCandles } from "../opportunity-radar-structure";
import { formatTrendCompact } from "../opportunity-radar-mtf-overview";

function mockCandlesByTf(): Record<"4H" | "1H" | "15M" | "5M", Candle[]> {
  return {
    "4H": flatCandles(120, 100),
    "1H": flatCandles(120, 100),
    "15M": flatCandles(120, 100),
    "5M": flatCandles(120, 100),
  };
}

function mockProvider(
  handler: (symbol: string, interval: string) => Candle[] | Error
): OhlcvProvider {
  return {
    async getCandles(symbol, interval) {
      const out = handler(symbol, interval);
      if (out instanceof Error) {
        throw out;
      }
      return out;
    },
  };
}

describe("opportunity-radar scan — overview data path", () => {
  it("Test 1–2: successful fetch produces overview row with trends (not ERR nulls)", async () => {
    const store = createInMemoryOpportunityHistoryStore();
    const provider = mockProvider((_symbol, _interval) => flatCandles(80, 50));
    const result = await scanSymbolOverviewRow(
      provider,
      store,
      "ETHUSDT",
      "2026-01-01T00:00:00.000Z"
    );
    assert.equal(result.fetchOk, true);
    assert.equal(result.row.scanStatus, "OK");
    assert.notEqual(result.row.trend4h, null);
    assert.notEqual(result.row.trend1h, null);
    assert.notEqual(result.row.trend15m, null);
    assert.notEqual(result.row.trend5m, null);
    assert.ok(result.row.structuralSnapshot);
  });

  it("Test 3: all four timeframe trends match structural snapshot", async () => {
    const store = createInMemoryOpportunityHistoryStore();
    const byTf = mockCandlesByTf();
    const provider = mockProvider((_s, interval) => {
      const map: Record<string, Candle[]> = {
        "4h": byTf["4H"],
        "1h": byTf["1H"],
        "15m": byTf["15M"],
        "5m": byTf["5M"],
      };
      return map[interval] ?? flatCandles(80, 1);
    });
    const result = await scanSymbolOverviewRow(
      provider,
      store,
      "ETHUSDT",
      "2026-01-01T00:00:00.000Z"
    );
    const snap = buildStructuralSnapshotFromCandles(byTf);
    assert.equal(
      formatTrendCompact(result.row.trend4h!),
      formatTrendCompact(snap.timeframes["4H"].trendContext)
    );
    assert.equal(
      formatTrendCompact(result.row.trend1h!),
      formatTrendCompact(snap.timeframes["1H"].trendContext)
    );
    assert.equal(
      formatTrendCompact(result.row.trend15m!),
      formatTrendCompact(snap.timeframes["15M"].trendContext)
    );
    assert.equal(
      formatTrendCompact(result.row.trend5m!),
      formatTrendCompact(snap.timeframes["5M"].trendContext)
    );
  });

  it("Test 4: genuine fetch failure keeps DATA_ERROR and null trends", async () => {
    const store = createInMemoryOpportunityHistoryStore();
    const provider = mockProvider(() => new Error("HTTP 503"));
    const result = await scanSymbolOverviewRow(
      provider,
      store,
      "ETHUSDT",
      "2026-01-01T00:00:00.000Z"
    );
    assert.equal(result.fetchOk, false);
    assert.equal(result.row.scanStatus, "DATA_ERROR");
    assert.equal(result.row.trend4h, null);
    assert.equal(result.candles, null);
  });

  it("Test 5: universe scan sets lastScanUtc and OK rows when fetch succeeds", async () => {
    const store = createInMemoryOpportunityHistoryStore();
    const provider = mockProvider((_symbol, _interval) => flatCandles(80, 50));
    const result = await scanOpportunityRadarOverview(provider, store);
    assert.ok(result.overview.lastScanUtc);
    assert.equal(result.overview.rows.length, OPPORTUNITY_RADAR_SYMBOLS.length);
    assert.equal(
      result.overview.rows.filter((r) => r.scanStatus === "OK").length,
      OPPORTUNITY_RADAR_SYMBOLS.length
    );
  });

  it("Test 6: overview row trends match detail-equivalent snapshot builder", async () => {
    const store = createInMemoryOpportunityHistoryStore();
    const byTf = mockCandlesByTf();
    const provider = mockProvider((_s, interval) => {
      const map: Record<string, Candle[]> = {
        "4h": byTf["4H"],
        "1h": byTf["1H"],
        "15m": byTf["15M"],
        "5m": byTf["5M"],
      };
      return map[interval]!;
    });
    const scanned = await scanSymbolOverviewRow(
      provider,
      store,
      "ETHUSDT",
      "2026-01-01T00:00:00.000Z"
    );
    const detailSnap = buildStructuralSnapshotFromCandles(byTf);
    for (const tf of ["4H", "1H", "15M", "5M"] as const) {
      assert.equal(
        scanned.row.structuralSnapshot!.timeframes[tf].trendContext,
        detailSnap.timeframes[tf].trendContext
      );
    }
  });
});
