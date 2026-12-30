export const MARKET_OVERVIEW_SCHEMA_VERSION = "1.0" as const;

/** Neutral band for 24h / 7d percent moves on aggregate metrics (documented tolerance). */
export const MARKET_DIRECTION_FLAT_EPSILON_PCT = 0.15 as const;

export type MarketMetricId =
  | "btc_d"
  | "usdt_d"
  | "others_d"
  | "total"
  | "total2"
  | "total3"
  | "stablecoin_supply";

export type MetricSourceKind =
  | "coingecko_global"
  | "coingecko_derived"
  | "defillama_stablecoins";

export type MetricDirectionArrow = "UP" | "DOWN" | "FLAT" | "UNKNOWN";

export type MarketSizeLabel = "EXPANDING" | "CONTRACTING" | "FLAT" | "UNKNOWN";

export type AltcoinBreadthLabel = "EXPANDING" | "CONTRACTING" | "MIXED" | "UNKNOWN";

export interface MarketMetricSnapshot {
  id: MarketMetricId;
  label: string;
  tvEquivalentNote?: string;
  sourceKind: MetricSourceKind;
  sourceLabel: string;
  value: number;
  unit: "percent" | "usd";
  change24hPct: number | null;
  change7dPct: number | null;
  asOfUtc: string;
  fetchedAtUtc: string;
  stale: boolean;
  error?: string;
}

export interface MarketOverviewBundle {
  schemaVersion: typeof MARKET_OVERVIEW_SCHEMA_VERSION;
  metrics: MarketMetricSnapshot[];
  stablecoinSupply: MarketMetricSnapshot;
  partialFailure: boolean;
  unavailableMessage?: string;
}

export interface MarketContextSummary {
  marketSize: MarketSizeLabel;
  marketSizeNote: string;
  riskPreferenceNote: string;
  btcDominanceArrow: MetricDirectionArrow;
  btcDominanceNote: string;
  stablecoinSupply: MarketSizeLabel;
  stablecoinSupplyNote: string;
  altcoinBreadth: AltcoinBreadthLabel;
  altcoinBreadthNote: string;
  asOfUtc: string;
  stale: boolean;
}

export interface MarketContextAtReview {
  current: MarketContextSummary | null;
  atAlert: MarketContextSummary | null;
  atAlertAvailable: boolean;
}

export interface DailyMetricPoint {
  date: string;
  value: number;
}

export interface MarketMetricHistory {
  id: MarketMetricId | "stablecoin_supply";
  sourceKind: MetricSourceKind;
  points: DailyMetricPoint[];
}
