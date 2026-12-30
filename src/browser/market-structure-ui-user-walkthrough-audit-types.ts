import type { FinalReadingStepAvailability } from "./market-structure-ui-final-reading-flow-types";

export const MSL56_USER_WALKTHROUGH_AUDIT_SCHEMA = "MSL-56_USER_WALKTHROUGH_AUDIT_V1" as const;

export type WalkthroughQuestionId =
  | "A"
  | "B"
  | "C"
  | "D"
  | "E"
  | "F"
  | "G"
  | "H"
  | "I"
  | "J"
  | "K"
  | "L"
  | "M"
  | "N"
  | "O"
  | "P"
  | "Q"
  | "R"
  | "S";

export type WalkthroughFindingCategory = "ALGORITHM" | "DATA" | "PRESENTATION" | "UX";

export type WalkthroughFindingSeverity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "COSMETIC";

export interface WalkthroughUserQuestionResult {
  questionId: WalkthroughQuestionId;
  prompt: string;
  availability: FinalReadingStepAvailability;
  evidence: string;
}

export interface WalkthroughVisualDensityRow {
  preset: "A_STRUCTURE_ONLY" | "B_STRUCTURE_EFI" | "C_FINAL_READING" | "D_ADVANCED";
  structureMarkerCount: number;
  priceLineCount: number;
  fibCanvasLineCount: number;
  densityClass: "NORMAL" | "DENSE" | "TOO_DENSE";
}

export interface WalkthroughSameBarReadability {
  shHh: "PASS" | "FAIL";
  slHl: "PASS" | "FAIL";
}

export interface WalkthroughMasterToggleAudit {
  structure: "PASS" | "FAIL";
  reading: "PASS" | "FAIL";
  efi: "PASS" | "FAIL";
  advanced: "PASS" | "FAIL";
  finalReading: "PASS" | "FAIL";
}

export interface WalkthroughEducationalUsabilityScore {
  questionAnswerability: number;
  visualClarity: number;
  density: number;
  traceability: number;
  panelCompleteness: number;
  overall: number;
}

export interface WalkthroughFinding {
  id: string;
  severity: WalkthroughFindingSeverity;
  category: WalkthroughFindingCategory;
  message: string;
}

export interface UserWalkthroughChartAudit {
  symbol: string;
  timeframe: "1H" | "4H";
  evaluationBar: number;
  stepCount: number;
  stepOrder: readonly string[];
  stepStatuses: Record<string, FinalReadingStepAvailability>;
  questionResults: readonly WalkthroughUserQuestionResult[];
  visualDensity: readonly WalkthroughVisualDensityRow[];
  structureMarkerCount: number;
  priceLineCount: number;
  fibCanvasLineCount: number;
  fibTraceability: "PASS" | "FAIL" | "N/A";
  fibDirection: "PASS" | "FAIL" | "N/A";
  elliottCanvasVisible: boolean;
  elliottPanelTraceability: "PASS" | "FAIL" | "N/A";
  scenarioPrimary: string | null;
  scenarioAlternative: string | null;
  location: string | null;
  protectedStatus: FinalReadingStepAvailability;
  finalReview: string | null;
  sameBarReadability: WalkthroughSameBarReadability;
  futureLeakage: boolean;
  prefixConsistency: boolean;
  readModelFingerprintBefore: string;
  readModelFingerprintAfter: string;
  readModelUnchanged: boolean;
  usabilityScore: WalkthroughEducationalUsabilityScore;
  findings: readonly WalkthroughFinding[];
}

export interface UserWalkthroughAuditReport {
  schemaVersion: typeof MSL56_USER_WALKTHROUGH_AUDIT_SCHEMA;
  timestamp: string;
  liveEvidence: "LIVE" | "INSUFFICIENT_LIVE_EVIDENCE" | "FROZEN_FIXTURE";
  charts: readonly UserWalkthroughChartAudit[];
  masterToggleAudit: WalkthroughMasterToggleAudit;
  determinism: boolean;
  frozenChecksum: string;
  frozenChecksumUnchanged: boolean;
  newMslLayerRequired: false;
  finalDecision:
    | "FINAL_EDUCATIONAL_USER_WALKTHROUGH_VALIDATED"
    | "FINAL_EDUCATIONAL_USER_WALKTHROUGH_NEEDS_TUNING";
}
