import type { TrendDirection } from "../wave/types";
import type {
  OpportunityAlertLevel,
  OpportunityRadarSymbol,
  OpportunityRecord,
  OpportunityStructuralSnapshot,
} from "./opportunity-radar-types";

export type OpportunityMtfContext =
  | "ALIGNED"
  | "COUNTER-TREND"
  | "CONFLICT"
  | "TRANSITION"
  | "NO CLEAR SETUP";

export type OpportunityOverviewFilter =
  | "ALL"
  | "SETUP_DEVELOPING"
  | "WATCH"
  | "IMPORTANT"
  | "HIGH_ATTENTION"
  | "HTF_STRUCTURE_TRANSITION"
  | "HTF_STRUCTURE_LEG_FORMING";

export type SymbolScanStatus = "OK" | "DATA_ERROR";

export interface OpportunitySymbolOverviewRow {
  symbol: OpportunityRadarSymbol;
  coinLabel: string;
  scanStatus: SymbolScanStatus;
  scanError: string | null;
  trend4h: TrendDirection | null;
  trend1h: TrendDirection | null;
  trend15m: TrendDirection | null;
  trend5m: TrendDirection | null;
  /** Live evaluated level; null → display — */
  currentOpportunityLevel: OpportunityAlertLevel | null;
  mtfContext: OpportunityMtfContext;
  locationLabel: string;
  liquidityLabel: string;
  eventLabel: string;
  structuralSnapshot: OpportunityStructuralSnapshot | null;
  /** Latest stored alert for detail (may differ from live level). */
  latestStoredRecord: OpportunityRecord | null;
  /** Live detection this scan (not persisted unless ingested). */
  liveDetectedRecord: OpportunityRecord | null;
}

export interface OpportunityRadarOverviewModel {
  lastScanUtc: string | null;
  dataStatus: string;
  rows: readonly OpportunitySymbolOverviewRow[];
}
