import type { Candle } from "../types";

export const MARKET_STRUCTURE_EDUCATIONAL_OHLCV_WINDOW_SCHEMA_VERSION = "1.0" as const;
export const MARKET_STRUCTURE_EDUCATIONAL_OHLCV_WINDOW_RULE_ID =
  "MARKET_STRUCTURE_EDUCATIONAL_OHLCV_WINDOW_V1" as const;

export const EDUCATIONAL_OHLCV_WINDOW_DEFAULT_SIZE = 50;
export const EDUCATIONAL_OHLCV_WINDOW_TIMEFRAME = "1H" as const;

export type EducationalStructurePointType = "SH" | "SL";

export interface EducationalOhlcvCandleRow {
  candleIndex: number;
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  wickHigh: number;
  wickLow: number;
  structurePointType: EducationalStructurePointType | null;
}

export interface BuildMarketStructureEducationalOhlcvWindowInput {
  candles: readonly Candle[];
  evaluationBarIndex: number;
  windowSize?: number;
  symbol?: string | null;
  timeframeId?: string;
  structurePointTypeByBarIndex?: Readonly<Partial<Record<number, EducationalStructurePointType>>>;
}

export interface MarketStructureEducationalOhlcvWindow {
  schemaVersion: typeof MARKET_STRUCTURE_EDUCATIONAL_OHLCV_WINDOW_SCHEMA_VERSION;
  ruleId: typeof MARKET_STRUCTURE_EDUCATIONAL_OHLCV_WINDOW_RULE_ID;
  symbol: string | null;
  timeframeId: typeof EDUCATIONAL_OHLCV_WINDOW_TIMEFRAME;
  windowSizeRequested: number;
  windowSizeReturned: number;
  evaluationBarIndex: number;
  evaluationTime: number | null;
  firstCandleTime: number | null;
  lastCandleTime: number | null;
  sortOrder: "OLDEST_TO_NEWEST";
  candles: readonly EducationalOhlcvCandleRow[];
  unresolved: readonly string[];
  limitations: readonly string[];
  researchFlags: readonly string[];
}
