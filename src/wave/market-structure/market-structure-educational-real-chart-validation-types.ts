import type { Candle } from "../types";

export const MARKET_STRUCTURE_EDUCATIONAL_REAL_CHART_VALIDATION_SCHEMA_VERSION =
  "1.0" as const;

export const MARKET_STRUCTURE_EDUCATIONAL_REAL_CHART_VALIDATION_RULE_ID =
  "MARKET_STRUCTURE_EDUCATIONAL_REAL_CHART_VALIDATION_AUDIT_V1" as const;

export type EducationalValidationIssueSeverity =
  | "CRITICAL"
  | "HIGH"
  | "MEDIUM"
  | "LOW"
  | "COSMETIC";

export type EducationalValidationIssueCategory =
  | "EXISTING_MODEL_BUG"
  | "PRESENTER_BUG"
  | "UI_BUG"
  | "DATA_BUG"
  | "SEMANTIC_ISSUE"
  | "VISUALIZATION_ISSUE";

export interface EducationalValidationIssue {
  severity: EducationalValidationIssueSeverity;
  category: EducationalValidationIssueCategory;
  code: string;
  message: string;
  evaluationBarIndex: number | null;
  layer: string | null;
}

export interface EducationalWalkthroughStep {
  stepId: string;
  title: string;
  supported: boolean;
  evidence: string;
  notes: string | null;
}

export interface EducationalConsistencyRow {
  field: string;
  waveValue: string | number | null;
  overlayValue: string | number | null;
  annotationValue: string | number | null;
  match: boolean;
}

export interface EducationalEvaluationWalkthrough {
  evaluationBarIndex: number;
  evaluationTime: number;
  evaluationPrice: number;
  htfDataSource: "DERIVED_1H_4H";
  walkthroughSteps: readonly EducationalWalkthroughStep[];
  consistencyMatrix: readonly EducationalConsistencyRow[];
  structureFingerprint: string;
  overlayFingerprint: string;
  annotationFingerprint: string;
  elliottFibFingerprint: string;
  prefixInvariantAtE: boolean;
  futureLeakageSafeAtE: boolean;
  determinismVerified: boolean;
}

export interface EducationalSymbolValidationResult {
  symbol: string;
  candleCount: number;
  evaluationPoints: readonly EducationalEvaluationWalkthrough[];
  issues: readonly EducationalValidationIssue[];
  unresolvedCodes: readonly string[];
}

export interface EducationalReadabilityAssessment {
  minimumEducationalViewLayerIds: readonly string[];
  fullEducationalViewLayerIds: readonly string[];
  minimumViewReadable: boolean;
  fullViewUsable: boolean;
  labelOverlapRisk: "LOW" | "MEDIUM" | "HIGH";
  notes: readonly string[];
}

export interface EducationalRealChartValidationReport {
  schemaVersion: typeof MARKET_STRUCTURE_EDUCATIONAL_REAL_CHART_VALIDATION_SCHEMA_VERSION;
  ruleId: typeof MARKET_STRUCTURE_EDUCATIONAL_REAL_CHART_VALIDATION_RULE_ID;
  generatedAtUtc: string;
  productionConfig: {
    binanceLimit: 500;
    htfSourceTrack: "DERIVED_1H_4H";
    native4hProduction: false;
  };
  datasetChecksum: string | null;
  symbols: readonly EducationalSymbolValidationResult[];
  readability: EducationalReadabilityAssessment;
  educationalQuestionnaire: Record<string, string>;
  recommendations: readonly string[];
  issues: readonly EducationalValidationIssue[];
  regressionGuard: {
    msl16Through33BuildersUnchanged: true;
    frozenBtcChecksumExpected: string;
    frozenBtcChecksumActual: string | null;
    checksumMatch: boolean;
  };
}

export interface BuildEducationalRealChartValidationInput {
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
  frozenBtcChecksum?: string;
}
