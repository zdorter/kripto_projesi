export const MARKET_STRUCTURE_FIB_ANCHOR_VALIDATION_SCHEMA_VERSION =
  "MSL-50_FIB_ANCHOR_VALIDATION_V1" as const;

export type FibAnchorMeaningfulnessClass =
  | "CLEARLY_MEANINGFUL"
  | "MEANINGFUL_BUT_SMALL"
  | "BORDERLINE"
  | "NOT_MEANINGFUL";

export type FibAnchorSelectionReasonAudit =
  | "LATEST_COMPLETED_MEANINGFUL_LEG"
  | "STRUCTURAL_SPINE_PRIORITY"
  | "LARGER_CONFIRMED_SWING"
  | "OTHER"
  | "NOT_SELECTED";

export type FibLevelDensityAudit = "NORMAL" | "DENSITY_WARNING";

export interface FibAnchorAuditLeg {
  direction: "UP" | "DOWN";
  startBar: number;
  startTimeUtc: string | null;
  startPrice: number;
  startStructureLabel: string;
  endBar: number;
  endTimeUtc: string | null;
  endPrice: number;
  endStructureLabel: string;
  durationBars: number;
  priceRange: number;
  percentageRange: number;
  atrMultiple: number;
  source: string;
  legKind: string;
  completionStatus: "COMPLETED" | "INCOMPLETE";
}

export interface FibAnchorChartAudit {
  symbol: string;
  timeframe: "1H" | "4H";
  evaluationBarIndex: number;
  selectedAnchor: FibAnchorAuditLeg | null;
  classification: FibAnchorMeaningfulnessClass;
  selectionReason: FibAnchorSelectionReasonAudit;
  alternatives: readonly FibAnchorAuditLeg[];
  anchorRangePercent: number | null;
  atrMultiple: number | null;
  durationBars: number | null;
  fibRange: { lowestFibPrice: number | null; highestFibPrice: number | null };
  fibSpreadPercent: number | null;
  fibDensity: FibLevelDensityAudit;
  futureLeakage: boolean;
  prefixConsistency: boolean;
  directionValid: boolean;
  visualAnchorAligned: boolean;
  classificationNotes: readonly string[];
  tuningRecommendation: string | null;
}

export interface FibAnchorValidationReport {
  schemaVersion: typeof MARKET_STRUCTURE_FIB_ANCHOR_VALIDATION_SCHEMA_VERSION;
  timestamp: string;
  charts: readonly FibAnchorChartAudit[];
  btc1hSpecialFinding: {
    classification: FibAnchorMeaningfulnessClass;
    narrative: string;
    tuningRecommendation: string | null;
  } | null;
  finalDecision:
    | "FIBONACCI_ANCHOR_VALIDATED"
    | "FIBONACCI_ANCHOR_NEEDS_TUNING"
    | "INSUFFICIENT_MARKET_EVIDENCE";
  frozenBtcResearchChecksum: string;
}
