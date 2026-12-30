import type { UiEducationalMasterModes } from "./market-structure-ui-educational-mode-consolidation-types";

export const MARKET_STRUCTURE_EDUCATIONAL_CHART_READING_AUDIT_SCHEMA_VERSION =
  "MSL-42_EDUCATIONAL_CHART_READING_AUDIT_V1" as const;

export type AuditSeverity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "COSMETIC";

export type UserQuestionAnswerability =
  | "ANSWERABLE"
  | "NOT_CLEAR"
  | "NOT_ESTABLISHED_DATA_NOT_AVAILABLE";

export type ViewModeVerdict = "PASS" | "NEEDS_UI_TUNING";

export interface AuditFinding {
  id: string;
  severity: AuditSeverity;
  category: "DATA_MODEL" | "DISPLAY" | "PRESENTATION_DENSITY" | "SEMANTIC";
  message: string;
}

export interface ChartMarkerMetrics {
  priceLineCount: number;
  structureMarkerCount: number;
  totalMarkerCount: number;
  shCount: number;
  slCount: number;
  hhCount: number;
  hlCount: number;
  lhCount: number;
  llCount: number;
  breakCount: number;
  liquidityEventCount: number;
  graySquareCount: number;
  structureMarkerCountBeforeThinning: number;
}

export interface ShSlDisplayAudit {
  annotationSh: { barIndex: number; price: number } | null;
  annotationSl: { barIndex: number; price: number } | null;
  overlayShVisible: boolean;
  overlaySlVisible: boolean;
  markerShCount: number;
  markerSlCount: number;
  gapReasonSh: string | null;
  gapReasonSl: string | null;
  consistent: boolean;
}

export interface TimeframeChartAudit {
  chartTimeframeId: "1H" | "4H";
  visibleOverlayKinds: string[];
  hiddenOverlayKinds: string[];
  markerMetrics: ChartMarkerMetrics;
  shSlAudit: ShSlDisplayAudit;
  htfHighLowVisible: boolean;
  anaDestekDirencVisible: boolean;
  markerFloodLikely: boolean;
  labelsReadable: boolean;
}

export interface MasterModeCombinationAudit {
  preset: UiEducationalMasterModes;
  label: string;
  metrics1H: ChartMarkerMetrics;
  metrics4H: ChartMarkerMetrics;
  readingWorkflowSteps: number;
  efiLayersActive: boolean;
}

export interface UserQuestionAudit {
  questionId: string;
  prompt: string;
  answerability: UserQuestionAnswerability;
  evidence: string;
}

export interface EducationalChartReadingAuditReport {
  schemaVersion: typeof MARKET_STRUCTURE_EDUCATIONAL_CHART_READING_AUDIT_SCHEMA_VERSION;
  symbol: string;
  checksum: string;
  evaluationBarIndex: number;
  dailyStructureView: ViewModeVerdict;
  educationalReadingView: ViewModeVerdict;
  optionalEfiView: ViewModeVerdict;
  timeframeAudits: readonly TimeframeChartAudit[];
  masterModeCombinations: readonly MasterModeCombinationAudit[];
  userQuestions: readonly UserQuestionAudit[];
  readingWorkflowCoverage: {
    stepCount: number;
    completeSteps: number;
    hasWhatWouldChange: boolean;
    panelOnlyLongText: boolean;
  };
  findings: readonly AuditFinding[];
  findingsBySeverity: Record<AuditSeverity, readonly AuditFinding[]>;
  finalDecision: "NEW_MSL_LAYER_REQUIRED" | "NEW_MSL_LAYER_NOT_REQUIRED";
  validationStatus: "PASS" | "FAIL";
}
