export const MSL52_FIB_VISUAL_VALIDATION_SCHEMA = "MSL-52_FIB_VISUAL_VALIDATION_V1" as const;

export type FibVisualDensityClass = "LOW_DENSITY" | "NORMAL" | "HIGH_DENSITY" | "EXCESSIVE";
export type StructureFibOverlapClass =
  | "NO_OVERLAP"
  | "MINOR_OVERLAP"
  | "MEANINGFUL_OVERLAP"
  | "HEAVY_OVERLAP";
export type ChartReadabilityClass = "READABLE" | "DENSE" | "TOO_DENSE";
export type HtfLtfAnchorIndependenceClass =
  | "INDEPENDENT"
  | "SUSPICIOUSLY_ALIGNED"
  | "INCORRECTLY_SHARED";

export type FibVisualValidationDecision =
  | "FIBONACCI_VISUAL_VALIDATED"
  | "FIBONACCI_PRESENTATION_NEEDS_TUNING"
  | "FIBONACCI_ANCHOR_NEEDS_ALGORITHM_REVIEW"
  | "ELLIOTT_CANVAS_VISIBILITY_REGRESSION";

export interface FibStructureOverlapRow {
  fibRatio: number;
  structureLabel: string;
  distance: number;
  classification: StructureFibOverlapClass;
}

export interface AnchorTraceabilityChecks {
  startBar: "PASS" | "FAIL";
  startUtc: "PASS" | "FAIL";
  startPrice: "PASS" | "FAIL";
  endBar: "PASS" | "FAIL";
  endUtc: "PASS" | "FAIL";
  endPrice: "PASS" | "FAIL";
  direction: "PASS" | "FAIL";
  futureLeakage: "PASS" | "FAIL";
  fibDirectionValid: "PASS" | "FAIL" | "N/A";
  anchorTraceable: boolean;
}

export interface EducationalFibVisualChartAudit {
  symbol: string;
  timeframe: "1H" | "4H";
  evaluationBarIndex: number;
  anchor: {
    direction: string | null;
    startBar: number | null;
    startTimeUtc: string | null;
    startPrice: number | null;
    startLabel: string | null;
    endBar: number | null;
    endTimeUtc: string | null;
    endPrice: number | null;
    endLabel: string | null;
    source: string | null;
    rangePct: number | null;
    durationBars: number | null;
    classification: string;
    fibonacciEstablished: boolean;
  };
  fibDirectionError: boolean;
  fibLevelCount: number;
  fibSpreadPct: number | null;
  fibDensity: FibVisualDensityClass;
  structureOverlapSummary: StructureFibOverlapClass;
  structureOverlaps: readonly FibStructureOverlapRow[];
  traceability: AnchorTraceabilityChecks;
  canvasElliottVisible: boolean;
  elliottPanelPresent: boolean;
  structureMarkerCount: number;
  structurePriceLineCount: number;
  fibCanvasLineCount: number;
  combinedReadability: ChartReadabilityClass;
  msl51ApplyTunedToProduction: boolean;
  legacyMatchesDisplayedAnchor: boolean;
  userAnswers: Record<string, string>;
  validationResult: "PASS" | "WARN" | "FAIL";
}
