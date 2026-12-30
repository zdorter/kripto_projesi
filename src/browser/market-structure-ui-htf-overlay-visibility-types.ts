export const MARKET_STRUCTURE_HTF_OVERLAY_VISIBILITY_SCHEMA_VERSION =
  "MSL-46_HTF_OVERLAY_VISIBILITY_V1" as const;

export type HtfOverlayPipelineStage =
  | "READ_MODEL"
  | "MAPPED"
  | "FILTERED"
  | "RENDERED";

export interface HtfOverlayLevelTrace {
  kind: string;
  price: number | null;
  present: boolean;
  hiddenReason?: string;
}

export interface HtfOverlayTimeframeDiagnostic {
  chartTimeframeId: "1H" | "4H";
  readModelLevels: readonly string[];
  mappedLevels: readonly string[];
  filteredLevels: readonly string[];
  renderedLevels: readonly string[];
  visibleLevels: readonly string[];
  hiddenLevels: readonly { kind: string; reason: string }[];
  traces: readonly HtfOverlayLevelTrace[];
}

export interface HtfOverlaySymbolDiagnostic {
  symbol: string;
  evaluationBarIndex: number;
  htfStructuralRangeZone: {
    topPrice: number;
    bottomPrice: number;
  } | null;
  timeframes: readonly HtfOverlayTimeframeDiagnostic[];
}

export interface HtfOverlayVisibilityReport {
  schemaVersion: typeof MARKET_STRUCTURE_HTF_OVERLAY_VISIBILITY_SCHEMA_VERSION;
  fetchedAt: string;
  frozenBtcResearchChecksum: string;
  frozenBtcResearchChecksumUnchanged: boolean;
  symbols: readonly HtfOverlaySymbolDiagnostic[];
  markerDensity: Record<string, { structure4H: number; structure1H: number; priceLines4H: number; priceLines1H: number }>;
  finalDecision: "HTF_OVERLAY_VISIBILITY_FIXED" | "NEEDS_PRESENTATION_INVESTIGATION" | "NEEDS_DATA_INVESTIGATION";
  newMslLayerRequired: false;
}
