import type { ChartMarkerMetrics } from "./market-structure-ui-educational-chart-reading-audit-types";
import type { UiEducationalMasterModes } from "./market-structure-ui-educational-mode-consolidation-types";

export const MARKET_STRUCTURE_REAL_MARKET_EDUCATIONAL_TRIAL_SCHEMA_VERSION =
  "MSL-44_REAL_MARKET_EDUCATIONAL_UI_TRIAL_V1" as const;

export type TrialViewVerdict = "PASS" | "NEEDS_TUNING";

export type TrialStepClarity = "CLEAR" | "UNCLEAR";

export type TrialAnswerability = "ANSWERABLE" | "NOT_CLEAR" | "NOT_AVAILABLE";

export type CheckboxTier = "DAILY" | "EDUCATIONAL" | "OPTIONAL" | "ADVANCED";

export type CheckboxAuditStatus = "WORKING" | "PARTIAL" | "NOT_WORKING";

export interface TrialReadingStepAudit {
  stepId: string;
  title: string;
  clarity: TrialStepClarity;
  lineCount: number;
}

export interface TrialUserQuestion {
  questionId: string;
  prompt: string;
  answerability: TrialAnswerability;
  evidence: string;
}

export interface TrialCheckboxAuditRow {
  checkboxId: string;
  label: string;
  tier: CheckboxTier;
  status: CheckboxAuditStatus;
  note: string;
}

export interface TrialTimeframeSlice {
  symbol: string;
  chartTimeframeId: "1H" | "4H";
  candleCount: number;
  evaluationBarIndex: number;
  structureState: UiEducationalMasterModes;
  markerMetrics: ChartMarkerMetrics;
  visibleOverlayKinds: readonly string[];
  htfHighLowVisible: boolean;
  anaDestekDirencVisible: boolean;
  chartReadVerdict: TrialViewVerdict;
}

export interface TrialSymbolReport {
  symbol: string;
  candleCount: number;
  evaluationBarIndex: number;
  datasetFingerprint: string;
  slices: readonly TrialTimeframeSlice[];
  readingSteps: readonly TrialReadingStepAudit[];
  userQuestions: readonly TrialUserQuestion[];
}

export interface RealMarketEducationalTrialReport {
  schemaVersion: typeof MARKET_STRUCTURE_REAL_MARKET_EDUCATIONAL_TRIAL_SCHEMA_VERSION;
  fetchedAt: string;
  productionLimit1H: number;
  htfSourceTrack: "DERIVED_1H_4H";
  symbols: readonly TrialSymbolReport[];
  viewModes: {
    dailyStructure: TrialViewVerdict;
    educationalReading: TrialViewVerdict;
    efiView: TrialViewVerdict;
    advancedView: TrialViewVerdict;
  };
  checkboxAudit: readonly TrialCheckboxAuditRow[];
  checkboxTierSummary: Record<CheckboxTier, number>;
  findings: readonly {
    id: string;
    severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "COSMETIC";
    message: string;
  }[];
  frozenBtcResearchChecksum: string;
  frozenBtcResearchChecksumUnchanged: boolean;
  finalDecision: "REAL_MARKET_UI_VALIDATED" | "NEEDS_UI_TUNING" | "NEEDS_DATA_INVESTIGATION";
  validationStatus: "PASS" | "FAIL";
}
