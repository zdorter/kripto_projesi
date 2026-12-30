import type { ChartMarkerMetrics } from "./market-structure-ui-educational-chart-reading-audit-types";

export const MARKET_STRUCTURE_EDUCATIONAL_READINESS_AUDIT_SCHEMA_VERSION =
  "MSL-45_EDUCATIONAL_STRUCTURE_REVIEW_V1" as const;

export type ReadinessAvailability = "ANSWERABLE" | "NOT_AVAILABLE" | "UNRESOLVED";

export type StructureReviewOutcome = "STRUCTURE REVIEW COMPLETE" | "STRUCTURE REVIEW INCOMPLETE";

export interface EducationalReadinessChecklistItem {
  id: string;
  section: "HTF" | "LTF" | "STRUCTURE" | "SCENARIO" | "FINAL";
  label: string;
  availability: ReadinessAvailability;
  /** Read-model supports educational review (not user click). */
  reviewReady: boolean;
  evidence: string;
  workflowStepId: string | null;
}

export interface ReadinessContradiction {
  code: string;
  severity: "WARNING" | "UNRESOLVED";
  message: string;
}

export interface ReadinessGuidedQuestion {
  questionId: string;
  prompt: string;
  availability: ReadinessAvailability;
  answerSummary: string;
}

export interface ReadinessTimeframeSlice {
  symbol: string;
  chartTimeframeId: "1H" | "4H";
  evaluationBarIndex: number;
  htfTrend: string;
  ltfTrend: string;
  htfHighLow: ReadinessAvailability;
  majorSupport: ReadinessAvailability;
  majorResistance: ReadinessAvailability;
  shSl: ReadinessAvailability;
  sequence: ReadinessAvailability;
  protectedLevels: ReadinessAvailability;
  bosChoch: ReadinessAvailability;
  location: ReadinessAvailability;
  primary: ReadinessAvailability;
  alternative: ReadinessAvailability;
  whatWouldChange: ReadinessAvailability;
  markerMetrics: ChartMarkerMetrics;
  structureReviewOutcome: StructureReviewOutcome;
}

export interface EducationalReadinessSymbolAudit {
  symbol: string;
  candleCount: number;
  evaluationBarIndex: number;
  datasetFingerprint: string;
  htfLtfRelationship: string;
  slices: readonly ReadinessTimeframeSlice[];
  checklist: readonly EducationalReadinessChecklistItem[];
  unavailableFields: readonly string[];
  unresolvedFields: readonly string[];
  contradictions: readonly ReadinessContradiction[];
  guidedQuestions: readonly ReadinessGuidedQuestion[];
  structureReviewOutcome: StructureReviewOutcome;
  workflowStepLinks: readonly { stepNumber: number; stepId: string; checklistIds: readonly string[] }[];
}

export interface EducationalReadinessAuditReport {
  schemaVersion: typeof MARKET_STRUCTURE_EDUCATIONAL_READINESS_AUDIT_SCHEMA_VERSION;
  fetchedAt: string;
  frozenBtcResearchChecksum: string;
  frozenBtcResearchChecksumUnchanged: boolean;
  symbols: readonly EducationalReadinessSymbolAudit[];
  masterToggleIsolation: "PASS" | "FAIL";
  markerDensityRegression: "PASS" | "FAIL";
  findings: readonly {
    id: string;
    severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "COSMETIC";
    message: string;
  }[];
  finalDecision: "STRUCTURE_REVIEW_READY" | "NEEDS_UI_TUNING" | "NEEDS_DATA_INVESTIGATION";
  validationStatus: "PASS" | "FAIL";
  newMslLayerRequired: false;
}
