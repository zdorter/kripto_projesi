import type { FinalReadingStepAvailability } from "./market-structure-ui-final-reading-flow-types";

export const MSL57_FINAL_USABILITY_AUDIT_SCHEMA = "MSL-57_FINAL_USABILITY_AUDIT_V1" as const;

export type MasterToggleVerdict = "KEEP" | "KEEP BUT CLARIFY" | "KEEP BUT RENAME" | "REDUNDANT";

export type DuplicateInfoClass = "UNIQUE" | "USEFUL_DUPLICATE" | "REDUNDANT_DUPLICATE";

export type DensityClass = "LEAN" | "NORMAL" | "DENSE" | "TOO_DENSE";

export type FibUsabilityVerdict = "FIBONACCI_PRESENTATION_OK" | "FIBONACCI_PRESENTATION_NEEDS_TUNING";

export type ElliottUsabilityVerdict = "ELLIOTT_PANEL_READY" | "ELLIOTT_PANEL_NEEDS_TUNING";

export type WhatIfDeterminismClass =
  | "STABLE"
  | "EVIDENCE_TEXT_ONLY"
  | "AVAILABILITY_UNSTABLE"
  | "READ_MODEL_UNSTABLE";

export type FinalUiDecision =
  | "FINAL_UI_READY"
  | "FINAL_UI_NEEDS_MINOR_PRESENTATION_TUNING"
  | "FINAL_UI_NEEDS_REWORK";

export interface MasterToggleRoleAudit {
  toggleId: string;
  label: string;
  verdict: MasterToggleVerdict;
  whenToUse: string;
  shows: string;
  legacyEffects: string;
  conflicts: string;
  necessary: boolean;
}

export interface DuplicateInformationRow {
  topic: string;
  chart: DuplicateInfoClass;
  panel: DuplicateInfoClass;
  classification: DuplicateInfoClass;
  note: string;
}

export interface UserJourneyScores {
  firstGlanceClarity: number;
  htf4hStructureReadability: number;
  ltf1hStructureReadability: number;
  shSlClarity: number;
  sequenceClarity: number;
  htfLtfSeparation: number;
  locationClarity: number;
  scenarioClarity: number;
  fibonacciClarity: number;
  elliottClarity: number;
  finalReadingFlowClarity: number;
  checkboxSimplicity: number;
  overall: number;
  overallBand: "NEEDS_REWORK" | "ACCEPTABLE" | "GOOD" | "READY";
}

export interface WhatIfDeterminismAudit {
  composeRuns: number;
  availabilityStable: boolean;
  evidenceTextStable: boolean;
  uniqueAvailabilities: readonly FinalReadingStepAvailability[];
  classification: WhatIfDeterminismClass;
  note: string;
}

export interface FinalUsabilityChartSlice {
  symbol: string;
  timeframe: "1H" | "4H";
  evaluationBar: number;
  markerCount: number;
  priceLineCount: number;
  fibLineCount: number;
  density: DensityClass;
  stepAvailability: Record<string, FinalReadingStepAvailability>;
  sameBarShHh: "PASS" | "FAIL";
  sameBarSlHl: "PASS" | "FAIL";
  futureLeakage: boolean;
  graySquareCount: number;
}

export interface FinalUsabilityAuditReport {
  schemaVersion: typeof MSL57_FINAL_USABILITY_AUDIT_SCHEMA;
  timestamp: string;
  liveEvidence: "LIVE" | "FROZEN_FIXTURE" | "INSUFFICIENT_LIVE_EVIDENCE";
  charts: readonly FinalUsabilityChartSlice[];
  masterToggles: readonly MasterToggleRoleAudit[];
  userJourneyScores: UserJourneyScores;
  duplicateAudit: readonly DuplicateInformationRow[];
  whatIfDeterminism: WhatIfDeterminismAudit;
  fibVerdict: FibUsabilityVerdict;
  elliottVerdict: ElliottUsabilityVerdict;
  mobileCriticalIssues: readonly string[];
  futureLeakage: boolean;
  readModelUnchanged: boolean;
  frozenChecksum: string;
  frozenChecksumUnchanged: boolean;
  newMslLayerRequired: false;
  finalDecision: FinalUiDecision;
  also: "NEW_MSL_LAYER_NOT_REQUIRED";
}
