import type { MarketMetricSnapshot } from "./market-overview-types";

export interface CoinGeckoGlobalParsed {
  totalUsd: number;
  totalChange24hPct: number | null;
  btcDominancePct: number;
  ethDominancePct: number;
  usdtDominancePct: number;
  updatedAtUtc: string;
}

export function parseCoinGeckoGlobal(json: unknown): CoinGeckoGlobalParsed {
  const root = json as {
    data?: {
      total_market_cap?: { usd?: number };
      market_cap_change_percentage_24h_usd?: number;
      market_cap_percentage?: { btc?: number; eth?: number; usdt?: number };
      updated_at?: number;
    };
  };
  const data = root.data;
  if (!data?.total_market_cap?.usd) {
    throw new Error("CoinGecko global: missing total_market_cap.usd");
  }
  const updatedSec = data.updated_at;
  const updatedAtUtc =
    typeof updatedSec === "number"
      ? new Date(updatedSec * 1000).toISOString()
      : new Date().toISOString();
  return {
    totalUsd: data.total_market_cap.usd,
    totalChange24hPct:
      typeof data.market_cap_change_percentage_24h_usd === "number"
        ? data.market_cap_change_percentage_24h_usd
        : null,
    btcDominancePct: data.market_cap_percentage?.btc ?? 0,
    ethDominancePct: data.market_cap_percentage?.eth ?? 0,
    usdtDominancePct: data.market_cap_percentage?.usdt ?? 0,
    updatedAtUtc,
  };
}

export function buildDerivedCapMetrics(
  global: CoinGeckoGlobalParsed,
  fetchedAtUtc: string,
  change7dLookup: (id: string, current: number) => number | null
): MarketMetricSnapshot[] {
  const btcUsd = (global.totalUsd * global.btcDominancePct) / 100;
  const ethUsd = (global.totalUsd * global.ethDominancePct) / 100;
  const total2Usd = Math.max(0, global.totalUsd - btcUsd);
  const total3Usd = Math.max(0, global.totalUsd - btcUsd - ethUsd);
  const othersDPct = Math.max(
    0,
    100 - global.btcDominancePct - global.ethDominancePct
  );

  const base = {
    fetchedAtUtc,
    stale: false,
    asOfUtc: global.updatedAtUtc,
  };

  return [
    {
      id: "btc_d",
      label: "BTC.D",
      tvEquivalentNote: "≈ CRYPTOCAP:BTC.D (CoinGecko global, approximate)",
      sourceKind: "coingecko_global",
      sourceLabel: "CoinGecko",
      value: global.btcDominancePct,
      unit: "percent",
      change24hPct: null,
      change7dPct: change7dLookup("btc_d", global.btcDominancePct),
      ...base,
    },
    {
      id: "usdt_d",
      label: "USDT.D",
      tvEquivalentNote: "≈ CRYPTOCAP:USDT.D (approximate denominator)",
      sourceKind: "coingecko_global",
      sourceLabel: "CoinGecko",
      value: global.usdtDominancePct,
      unit: "percent",
      change24hPct: null,
      change7dPct: change7dLookup("usdt_d", global.usdtDominancePct),
      ...base,
    },
    {
      id: "others_d",
      label: "OTHERS.D",
      tvEquivalentNote: "≈ CRYPTOCAP:OTHERS.D (derived, not top-125 parity)",
      sourceKind: "coingecko_derived",
      sourceLabel: "Derived",
      value: othersDPct,
      unit: "percent",
      change24hPct: null,
      change7dPct: change7dLookup("others_d", othersDPct),
      ...base,
    },
    {
      id: "total",
      label: "TOTAL",
      tvEquivalentNote: "≈ CRYPTOCAP:TOTAL (full CG universe, not TV top-125)",
      sourceKind: "coingecko_global",
      sourceLabel: "CoinGecko",
      value: global.totalUsd,
      unit: "usd",
      change24hPct: global.totalChange24hPct,
      change7dPct: change7dLookup("total", global.totalUsd),
      ...base,
    },
    {
      id: "total2",
      label: "TOTAL2",
      tvEquivalentNote: "≈ CRYPTOCAP:TOTAL2 (total ex BTC, derived)",
      sourceKind: "coingecko_derived",
      sourceLabel: "Derived",
      value: total2Usd,
      unit: "usd",
      change24hPct: null,
      change7dPct: change7dLookup("total2", total2Usd),
      ...base,
    },
    {
      id: "total3",
      label: "TOTAL3",
      tvEquivalentNote: "≈ CRYPTOCAP:TOTAL3 (total ex BTC & ETH, derived)",
      sourceKind: "coingecko_derived",
      sourceLabel: "Derived",
      value: total3Usd,
      unit: "usd",
      change24hPct: null,
      change7dPct: change7dLookup("total3", total3Usd),
      ...base,
    },
  ];
}
