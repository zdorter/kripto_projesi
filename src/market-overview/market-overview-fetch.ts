import {
  appendDailyPoint,
  isCacheStale,
  loadMarketOverviewCache,
  percentChangeOverDays,
  saveMarketOverviewCache,
  type MarketOverviewCacheRecord,
} from "./market-overview-idb";
import {
  buildDerivedCapMetrics,
  parseCoinGeckoGlobal,
} from "./market-overview-derived";
import { assertNoMarketContextTradingOrScoring } from "./market-overview-forbidden";
import type {
  DailyMetricPoint,
  MarketMetricHistory,
  MarketMetricSnapshot,
  MarketOverviewBundle,
} from "./market-overview-types";
import { MARKET_OVERVIEW_SCHEMA_VERSION } from "./market-overview-types";

export const DEFAULT_COINGECKO_API_BASE = "https://api.coingecko.com/api/v3";
export const DEFILLAMA_STABLECOIN_CHARTS_URL =
  "https://stablecoins.llama.fi/stablecoincharts/all";

export interface FetchMarketOverviewOptions {
  fetchFn?: typeof fetch;
  coingeckoBase?: string;
  nowMs?: number;
  forceRefresh?: boolean;
}

function todayUtcDate(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function buildChange7dLookup(
  history: Partial<Record<string, DailyMetricPoint[]>>,
  currentById: Record<string, number>
): (id: string, current: number) => number | null {
  return (id, current) => {
    const pts = history[id];
    if (!pts?.length) {
      return null;
    }
    return percentChangeOverDays(pts, current, 7);
  };
}

function parseDefiLlamaStablecoins(json: unknown): {
  latestUsd: number;
  series: DailyMetricPoint[];
} {
  const arr = json as Array<{
    date?: string;
    totalCirculating?: { peggedUSD?: number };
  }>;
  if (!Array.isArray(arr) || arr.length === 0) {
    throw new Error("DefiLlama stablecoins: empty series");
  }
  const series: DailyMetricPoint[] = [];
  for (const row of arr) {
    const pegged = row.totalCirculating?.peggedUSD;
    if (typeof pegged !== "number" || !row.date) {
      continue;
    }
    const date =
      row.date.length > 10 ? new Date(Number(row.date) * 1000).toISOString().slice(0, 10) : row.date;
    series.push({ date, value: pegged });
  }
  if (series.length === 0) {
    throw new Error("DefiLlama stablecoins: no peggedUSD points");
  }
  series.sort((a, b) => a.date.localeCompare(b.date));
  const latest = series[series.length - 1]!;
  return { latestUsd: latest.value, series };
}

export async function fetchMarketOverviewBundle(
  options?: FetchMarketOverviewOptions
): Promise<MarketOverviewBundle> {
  const fetchFn = options?.fetchFn ?? globalThis.fetch;
  if (!fetchFn) {
    throw new Error("fetch is not available");
  }
  const nowMs = options?.nowMs ?? Date.now();
  const fetchedAtUtc = new Date(nowMs).toISOString();

  if (!options?.forceRefresh) {
    const cached = await loadMarketOverviewCache();
    if (cached?.bundleJson) {
      try {
        const bundle = JSON.parse(cached.bundleJson) as MarketOverviewBundle;
        bundle.metrics = bundle.metrics.map((m) => ({
          ...m,
          stale: isCacheStale(cached.fetchedAtUtc, nowMs),
        }));
        bundle.stablecoinSupply = {
          ...bundle.stablecoinSupply,
          stale: isCacheStale(cached.fetchedAtUtc, nowMs),
        };
        assertNoMarketContextTradingOrScoring(bundle);
        return bundle;
      } catch {
        /* refresh */
      }
    }
  }

  let partialFailure = false;
  const history: MarketOverviewCacheRecord["historyByMetric"] =
    (await loadMarketOverviewCache())?.historyByMetric ?? {};

  let capMetrics: MarketMetricSnapshot[] = [];
  try {
    const cgBase = options?.coingeckoBase ?? DEFAULT_COINGECKO_API_BASE;
    const res = await fetchFn(`${cgBase}/global`);
    if (!res.ok) {
      throw new Error(`CoinGecko HTTP ${res.status}`);
    }
    const global = parseCoinGeckoGlobal(await res.json());
    const date = todayUtcDate(nowMs);
    history.btc_d = appendDailyPoint(history.btc_d ?? [], date, global.btcDominancePct);
    history.usdt_d = appendDailyPoint(history.usdt_d ?? [], date, global.usdtDominancePct);
    history.total = appendDailyPoint(history.total ?? [], date, global.totalUsd);
    const btcUsd = (global.totalUsd * global.btcDominancePct) / 100;
    const ethUsd = (global.totalUsd * global.ethDominancePct) / 100;
    history.total2 = appendDailyPoint(history.total2 ?? [], date, global.totalUsd - btcUsd);
    history.total3 = appendDailyPoint(
      history.total3 ?? [],
      date,
      global.totalUsd - btcUsd - ethUsd
    );
    const othersDPct = Math.max(0, 100 - global.btcDominancePct - global.ethDominancePct);
    history.others_d = appendDailyPoint(history.others_d ?? [], date, othersDPct);

    const lookup = buildChange7dLookup(history, {});
    capMetrics = buildDerivedCapMetrics(global, fetchedAtUtc, lookup);
    for (const m of capMetrics) {
      m.change7dPct = lookup(m.id, m.value);
      const hist = history[m.id];
      if (hist && hist.length >= 2) {
        const prior = hist[hist.length - 2]!.value;
        if (prior !== 0) {
          m.change24hPct = ((m.value - prior) / prior) * 100;
        }
      }
    }
  } catch (e) {
    partialFailure = true;
    capMetrics = [];
  }

  let stablecoinSupply: MarketMetricSnapshot = {
    id: "stablecoin_supply",
    label: "Stablecoin supply",
    sourceKind: "defillama_stablecoins",
    sourceLabel: "DefiLlama",
    value: 0,
    unit: "usd",
    change24hPct: null,
    change7dPct: null,
    asOfUtc: fetchedAtUtc,
    fetchedAtUtc,
    stale: false,
    error: "unavailable",
  };

  try {
    const res = await fetchFn(DEFILLAMA_STABLECOIN_CHARTS_URL);
    if (!res.ok) {
      throw new Error(`DefiLlama HTTP ${res.status}`);
    }
    const { latestUsd, series } = parseDefiLlamaStablecoins(await res.json());
    history.stablecoin_supply = series.slice(-400);
    const change7d = percentChangeOverDays(history.stablecoin_supply, latestUsd, 7);
    const prior =
      history.stablecoin_supply.length >= 2
        ? history.stablecoin_supply[history.stablecoin_supply.length - 2]!.value
        : null;
    const change24h =
      prior && prior !== 0 ? ((latestUsd - prior) / prior) * 100 : null;
    stablecoinSupply = {
      id: "stablecoin_supply",
      label: "Stablecoin supply",
      sourceKind: "defillama_stablecoins",
      sourceLabel: "DefiLlama",
      value: latestUsd,
      unit: "usd",
      change24hPct: change24h,
      change7dPct: change7d,
      asOfUtc: series[series.length - 1]!.date,
      fetchedAtUtc,
      stale: false,
    };
  } catch (e) {
    partialFailure = true;
    stablecoinSupply.error = e instanceof Error ? e.message : String(e);
  }

  if (capMetrics.length === 0 && stablecoinSupply.error) {
    throw new Error("Market Overview unavailable — all providers failed");
  }

  const bundle: MarketOverviewBundle = {
    schemaVersion: MARKET_OVERVIEW_SCHEMA_VERSION,
    metrics: capMetrics,
    stablecoinSupply,
    partialFailure,
  };
  assertNoMarketContextTradingOrScoring(bundle);

  await saveMarketOverviewCache({
    fetchedAtUtc,
    bundleJson: JSON.stringify(bundle),
    historyByMetric: history,
  }).catch(() => {
    /* non-blocking */
  });

  return bundle;
}

export function getMetricHistoryFromCache(
  cache: MarketOverviewCacheRecord | null,
  id: MarketMetricHistory["id"]
): DailyMetricPoint[] {
  return cache?.historyByMetric?.[id] ?? [];
}
