import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  altcoinBreadthFromDirections,
  directionFromPercentChange,
  marketSizeLabelFromChange,
} from "../market-overview-direction";
import { buildMarketContextSummary } from "../market-overview-context";
import { assertNoMarketContextTradingOrScoring } from "../market-overview-forbidden";
import { fetchMarketOverviewBundle } from "../market-overview-fetch";
import { isCacheStale, MARKET_OVERVIEW_STALE_MS } from "../market-overview-idb";
import type { MarketMetricSnapshot, MarketOverviewBundle } from "../market-overview-types";
import { MARKET_OVERVIEW_SCHEMA_VERSION } from "../market-overview-types";

function metric(partial: Partial<MarketMetricSnapshot> & Pick<MarketMetricSnapshot, "id">): MarketMetricSnapshot {
  return {
    label: partial.id,
    sourceKind: "coingecko_global",
    sourceLabel: "CoinGecko",
    value: 1,
    unit: "percent",
    change24hPct: null,
    change7dPct: null,
    asOfUtc: "2026-01-01T00:00:00.000Z",
    fetchedAtUtc: "2026-01-01T00:00:00.000Z",
    stale: false,
    ...partial,
  };
}

function sampleBundle(overrides?: Partial<MarketOverviewBundle>): MarketOverviewBundle {
  return {
    schemaVersion: MARKET_OVERVIEW_SCHEMA_VERSION,
    partialFailure: false,
    stablecoinSupply: metric({
      id: "stablecoin_supply",
      unit: "usd",
      value: 100e9,
      change24hPct: 0.5,
      sourceKind: "defillama_stablecoins",
      sourceLabel: "DefiLlama",
    }),
    metrics: [
      metric({ id: "total", unit: "usd", value: 2e12, change24hPct: 1.2 }),
      metric({ id: "btc_d", change24hPct: -0.2 }),
      metric({ id: "usdt_d", change24hPct: 0.05 }),
      metric({ id: "others_d", change24hPct: 0.4 }),
      metric({ id: "total2", unit: "usd", value: 1e12, change24hPct: 0.8 }),
      metric({ id: "total3", unit: "usd", value: 8e11, change24hPct: 0.6 }),
    ],
    ...overrides,
  };
}

describe("market-overview direction", () => {
  it("classifies rising/falling/flat with documented epsilon", () => {
    assert.equal(directionFromPercentChange(1), "UP");
    assert.equal(directionFromPercentChange(-1), "DOWN");
    assert.equal(directionFromPercentChange(0.05), "FLAT");
    assert.equal(directionFromPercentChange(null), "UNKNOWN");
  });

  it("maps market size labels from total change", () => {
    assert.equal(marketSizeLabelFromChange(2), "EXPANDING");
    assert.equal(marketSizeLabelFromChange(-2), "CONTRACTING");
    assert.equal(marketSizeLabelFromChange(0), "FLAT");
  });

  it("altcoin breadth mixed when directions disagree", () => {
    assert.equal(
      altcoinBreadthFromDirections("UP", "DOWN", "FLAT"),
      "MIXED"
    );
  });
});

describe("market-overview context", () => {
  it("builds descriptive summary without scores", () => {
    const summary = buildMarketContextSummary(sampleBundle());
    assert.equal(summary.marketSize, "EXPANDING");
    assert.equal(summary.btcDominanceArrow, "DOWN");
    assert.match(summary.riskPreferenceNote, /USDT/i);
    assertNoMarketContextTradingOrScoring(summary);
    assert.doesNotMatch(JSON.stringify(summary), /marketScore|confidence|probability/i);
  });

  it("handles missing total metric", () => {
    const summary = buildMarketContextSummary(
      sampleBundle({ metrics: sampleBundle().metrics.filter((m) => m.id !== "total") })
    );
    assert.equal(summary.marketSize, "UNKNOWN");
  });
});

describe("market-overview fetch isolation", () => {
  it("provider failure throws only for market overview fetch", async () => {
    const fetchFn = async () => {
      throw new Error("network down");
    };
    await assert.rejects(() => fetchMarketOverviewBundle({ fetchFn, forceRefresh: true }));
  });

  it("partial success when CoinGecko fails but DefiLlama succeeds", async () => {
    const fetchFn = async (url: string) => {
      if (url.includes("coingecko")) {
        return { ok: false, status: 503, json: async () => ({}) } as Response;
      }
      if (url.includes("stablecoins.llama.fi")) {
        return {
          ok: true,
          status: 200,
          json: async () => [
            { date: "1700000000", totalCirculating: { peggedUSD: 100_000_000_000 } },
            { date: "1700086400", totalCirculating: { peggedUSD: 101_000_000_000 } },
          ],
        } as Response;
      }
      throw new Error(`unexpected ${url}`);
    };
    const bundle = await fetchMarketOverviewBundle({ fetchFn, forceRefresh: true, nowMs: 1700100000000 });
    assert.equal(bundle.metrics.length, 0);
    assert.equal(bundle.partialFailure, true);
    assert.ok(bundle.stablecoinSupply.value > 0);
  });
});

describe("market-overview stale cache", () => {
  it("marks cache stale after threshold", () => {
    const old = new Date(Date.now() - MARKET_OVERVIEW_STALE_MS - 1000).toISOString();
    assert.equal(isCacheStale(old), true);
    const fresh = new Date().toISOString();
    assert.equal(isCacheStale(fresh), false);
  });
});

describe("market-overview forbidden", () => {
  it("rejects scoring-like payloads", () => {
    assert.throws(() =>
      assertNoMarketContextTradingOrScoring({ marketScore: 82 })
    );
  });
});
