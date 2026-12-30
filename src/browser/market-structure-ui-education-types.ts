import type { ChartOverlayMarkerV1 } from "../wave/market-structure/market-structure-chart-overlay-types";

export type StructurePointType = "SH" | "SL";

export type StructurePointFilter = "ALL" | "SH" | "SL";

export interface MarketStructureUiStructurePointRow {
  rowId: string;
  pivotIndex: number;
  timeMs: number;
  timeUtc: string;
  timeframeId: string;
  type: StructurePointType;
  wickPrice: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  structureLabel: string | null;
  previousSameSidePivotIndex: number | null;
  previousSameSideWick: number | null;
  deltaFromPreviousSameSide: number | null;
  relationLabel: string | null;
}

export interface MarketStructureUiCandleInspectorModel {
  pivotIndex: number;
  timeMs: number;
  timeUtc: string;
  timeframeId: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  structureAtCandle: StructurePointType | null;
  structureLabels: readonly string[];
  eventsAtCandle: readonly ChartOverlayMarkerV1[];
}

export interface MarketStructureUiScenarioStructureNavLink {
  label: string;
  pivotIndex: number;
  timeMs: number;
  side: "PROTECTED_HIGH" | "PROTECTED_LOW" | "STRUCTURE";
}

export interface MarketStructureUiEducationalOhlcvCandleRow {
  candleIndex: number;
  timeUtc: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
  wickHigh: string;
  wickLow: string;
  structurePointType: StructurePointType | null;
}

export interface MarketStructureUiEducationalOhlcvWindowPanel {
  symbol: string | null;
  timeframeId: "1H";
  evaluationBarIndex: number;
  evaluationTimeUtc: string;
  windowSizeRequested: number;
  windowSizeReturned: number;
  firstCandleTimeUtc: string;
  lastCandleTimeUtc: string;
  sortOrder: "OLDEST_TO_NEWEST";
  candles: readonly MarketStructureUiEducationalOhlcvCandleRow[];
  limitations: readonly string[];
  disclaimer: string;
}

export interface MarketStructureUiEducationPanel {
  chartTimeframeId: string;
  fifteenMStatus: "NOT_ESTABLISHED";
  availability: "ACTIVE" | "NOT_ESTABLISHED";
  statusMessage: string | null;
  structurePoints: readonly MarketStructureUiStructurePointRow[];
  scenarioNavLinks: readonly MarketStructureUiScenarioStructureNavLink[];
  educationalOhlcvWindow: MarketStructureUiEducationalOhlcvWindowPanel | null;
}
