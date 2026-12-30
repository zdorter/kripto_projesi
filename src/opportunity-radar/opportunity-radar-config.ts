import type { OpportunityRadarSymbol, OpportunityRadarTimeframeId } from "./opportunity-radar-types";

export const OPPORTUNITY_RADAR_SYMBOLS: readonly OpportunityRadarSymbol[] = [
  "BTCUSDT",
  "ETHUSDT",
  "BNBUSDT",
  "SOLUSDT",
  "LINKUSDT",
  "SUIUSDT",
  "AAVEUSDT",
  "ZECUSDT",
  "AVAXUSDT",
] as const;

export const OPPORTUNITY_RADAR_TIMEFRAMES: readonly OpportunityRadarTimeframeId[] = [
  "4H",
  "1H",
  "15M",
  "5M",
] as const;

export const OPPORTUNITY_RADAR_READING_ORDER: readonly OpportunityRadarTimeframeId[] = [
  "4H",
  "1H",
  "15M",
  "5M",
] as const;

/** Matches production Market Structure UI swing preset (read-only reuse). */
export const OPPORTUNITY_RADAR_SWING_CONFIG = {
  leftBars: 2,
  rightBars: 2,
  atrPeriod: 14,
  minAtrMultiplier: 0.3,
} as const;

export const OPPORTUNITY_RADAR_BINANCE_INTERVAL: Record<OpportunityRadarTimeframeId, string> = {
  "4H": "4h",
  "1H": "1h",
  "15M": "15m",
  "5M": "5m",
};

/** LTF + 1H application/research fetch depth (unchanged). */
export const OPPORTUNITY_RADAR_CANDLE_LIMIT = 300;

/** 4H application chart + structure depth (Phase 18). */
export const OPPORTUNITY_RADAR_4H_CANDLE_LIMIT = 1000;

export function opportunityRadarCandleLimitForTimeframe(
  timeframeId: OpportunityRadarTimeframeId
): number {
  return timeframeId === "4H" ? OPPORTUNITY_RADAR_4H_CANDLE_LIMIT : OPPORTUNITY_RADAR_CANDLE_LIMIT;
}

export function closedEvaluationBarIndex(candleCount: number): number {
  if (!Number.isInteger(candleCount) || candleCount <= 0) {
    throw new Error("candleCount must be a positive integer");
  }
  return candleCount - 1;
}
