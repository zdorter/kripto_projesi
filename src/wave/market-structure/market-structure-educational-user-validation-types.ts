import type { Candle } from "../types";
import type {
  EducationalValidationIssue,
  EducationalValidationIssueSeverity,
} from "./market-structure-educational-real-chart-validation-types";

export const MARKET_STRUCTURE_EDUCATIONAL_USER_VALIDATION_SCHEMA_VERSION =
  "1.0" as const;

export const MARKET_STRUCTURE_EDUCATIONAL_USER_VALIDATION_RULE_ID =
  "MARKET_STRUCTURE_EDUCATIONAL_USER_VALIDATION_AUDIT_V1" as const;

export interface BuildEducationalUserValidationInput {
  frozenBtcChecksum?: string;
  symbols: readonly {
    symbol: string;
    candles: readonly Candle[];
    evaluationBarIndices?: readonly number[];
  }[];
  swingConfig?: {
    leftBars: number;
    rightBars: number;
    atrPeriod: number;
    minAtrMultiplier: number;
  };
}

export interface UserValidationQuestionAnswer {
  questionId: string;
  prompt: string;
  answerable: boolean;
  evidence: string;
  layer: "DATA" | "WAVE" | "PRESENTER" | "CHART" | "UI" | "SEMANTIC";
}

export interface UserReadingStepAudit {
  stepNumber: number;
  stepId: string;
  title: string;
  supported: boolean;
  evidence: string;
}

export interface UserEvaluationAudit {
  evaluationBarIndex: number;
  evaluationLabel: "E1_STABLE" | "E2_TRANSITION" | "E3_CURRENT";
  previousEvaluationBarIndex: number | null;
  htfDataSource: "DERIVED_1H_4H";
  readingSteps: readonly UserReadingStepAudit[];
  userQuestions: readonly UserValidationQuestionAnswer[];
  htfTrend: string | null;
  ltfTrend: string | null;
  structureAlignment: string | null;
  locationClassification: string | null;
  transitionState: string | null;
  whatChanged: readonly string[];
  overlayLevelCount: number;
  chartPanelConsistent: boolean;
  prefixInvariantAtE: boolean;
  futureLeakageSafeAtE: boolean;
  determinismVerified: boolean;
}

export interface UserSymbolValidationResult {
  symbol: string;
  candleCount: number;
  evaluations: readonly UserEvaluationAudit[];
  issues: readonly EducationalValidationIssue[];
}

export interface UserReadabilityScenario {
  scenarioId: "A_OVERLAY_ONLY" | "B_OVERLAY_MAJOR" | "C_OVERLAY_MAJOR_FIB" | "D_OVERLAY_MAJOR_ELLIOTT" | "E_ALL_ON";
  estimatedVisibleLevelKinds: readonly string[];
  readability: "OK" | "CROWDED" | "UNUSABLE";
  notes: string;
}

export interface EducationalUserValidationReport {
  schemaVersion: typeof MARKET_STRUCTURE_EDUCATIONAL_USER_VALIDATION_SCHEMA_VERSION;
  ruleId: typeof MARKET_STRUCTURE_EDUCATIONAL_USER_VALIDATION_RULE_ID;
  generatedAtUtc: string;
  productionConfig: {
    binanceLimit: 500;
    htfSourceTrack: "DERIVED_1H_4H";
    native4hProduction: false;
    dataSourceTransparency: readonly string[];
  };
  symbols: readonly UserSymbolValidationResult[];
  readabilityScenarios: readonly UserReadabilityScenario[];
  issues: readonly EducationalValidationIssue[];
  recommendations: readonly string[];
  finalAssessment: {
    canUserReadFourHToScenarioFlow: boolean;
    newMslLayerRequired: boolean;
    summary: string;
  };
  regressionGuard: {
    frozenBtcChecksumExpected: string;
    frozenBtcChecksumActual: string | null;
    checksumMatch: boolean;
    msl16Through36Compatibility: true;
  };
}

export type { EducationalValidationIssue, EducationalValidationIssueSeverity };
