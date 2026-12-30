import type { Candle } from "../types";
import type { NativeHtfParityReport } from "./native-htf-parity-types";

export const MARKET_STRUCTURE_4H_PARITY_VALIDATION_SCHEMA_VERSION = "1.0" as const;

export const MARKET_STRUCTURE_4H_PARITY_VALIDATION_RULE_ID =
  "MARKET_STRUCTURE_4H_PARITY_VALIDATION_RESEARCH_V1" as const;

export type ParityDifferenceRootCause =
  | "DATA_WINDOW"
  | "AGGREGATION"
  | "TIME_BOUNDARY"
  | "TIMEZONE"
  | "SWING_DETECTION"
  | "SWING_CONFIRMATION"
  | "STRUCTURE_CLASSIFICATION"
  | "PROTECTED_LEVEL_RULE"
  | "EVALUATION_BOUNDARY"
  | "HTF_DATA_SOURCE"
  | "UNKNOWN";

export type ParityMatchStatus = "MATCH" | "MISMATCH" | "NOT_COMPARED" | "NOT_AVAILABLE";

export interface ManualTradingView4hReferenceRow {
  field: string;
  tradingViewValue: string | number | null;
  notes?: string;
}

export interface ParityComparisonTableRow {
  field: string;
  referenceLabel: string;
  referenceValue: string | null;
  appValue: string | null;
  match: ParityMatchStatus;
  differenceReason: ParityDifferenceRootCause | null;
  evidence: string | null;
}

export interface StructureFingerprintAtE {
  evaluationBarIndex: number;
  latestSh: { price: number; barIndex: number; label: string | null } | null;
  latestSl: { price: number; barIndex: number; label: string | null } | null;
  lastHighStructureLabel: string | null;
  lastLowStructureLabel: string | null;
  protectedHighPrices: readonly number[];
  protectedLowPrices: readonly number[];
  htfHighPrice: number | null;
  htfHighSource: string | null;
  htfLowPrice: number | null;
  htfLowSource: string | null;
  htfDataSource: "DERIVED_1H_4H" | "NATIVE_4H_INPUT" | "UNKNOWN";
}

export interface HistoryWindowStructureSnapshot {
  history1hBars: number;
  evaluationBarIndex: number;
  derived4hBarCount: number;
  fingerprint4h: StructureFingerprintAtE;
  ltfFingerprint: StructureFingerprintAtE;
  fibAnchorDirection: string | null;
  elliottPrimaryWaveCount: number;
}

export interface AppDataFlowSnapshot {
  liveUiBinanceInterval: string;
  liveUiBinanceLimit: number;
  liveUiClosedEvaluationRule: string;
  liveUiHtfSourceTrack: string;
  validationLtfBarsUsed: number;
  validationClosedEvaluationBarIndex: number;
  validationDerived4hBarCount: number;
  validationNative4hBarCount: number | null;
  validationIncompleteDerivedBuckets: number;
}

export interface HtfHighLowSourceAudit {
  uiLabel: string;
  implementationSource: string;
  sameAsHistoricalHigh: boolean;
  sameAsLatestConfirmedSh: boolean;
  sameAsProtectedHigh: boolean;
  notes: readonly string[];
}

export interface BuildMarketStructure4hParityValidationInput {
  symbol: string;
  ltfCandles: readonly Candle[];
  native4hCandles?: readonly Candle[] | null;
  evaluationBarIndex?: number;
  historyWindowSizes?: readonly number[];
  swingConfig?: {
    leftBars: number;
    rightBars: number;
    atrPeriod: number;
    minAtrMultiplier: number;
  };
  manualTradingViewReference?: readonly ManualTradingView4hReferenceRow[] | null;
}

export interface MarketStructure4hParityValidationReport {
  schemaVersion: typeof MARKET_STRUCTURE_4H_PARITY_VALIDATION_SCHEMA_VERSION;
  ruleId: typeof MARKET_STRUCTURE_4H_PARITY_VALIDATION_RULE_ID;
  symbol: string;
  researchFlags: readonly string[];
  limitations: readonly string[];
  unresolved: readonly string[];
  dataFlow: AppDataFlowSnapshot;
  aggregationSelfCheckPassed: boolean;
  utcBoundaryHoursChecked: readonly number[];
  nativeVsDerivedOhlcParity: NativeHtfParityReport | null;
  tradingViewParityNote: string;
  comparisonTable: readonly ParityComparisonTableRow[];
  derivedVsNativeStructureAtEvaluation: {
    derived4h: StructureFingerprintAtE | null;
    native4h: StructureFingerprintAtE | null;
    fieldDiffs: readonly string[];
  };
  historyWindowComparison: readonly HistoryWindowStructureSnapshot[];
  historySensitiveFields: readonly string[];
  htfHighLowSourceAudit: HtfHighLowSourceAudit;
  rootCauseSummary: readonly { cause: ParityDifferenceRootCause; evidence: string }[];
  educationalChartImpact: {
    msl27HtfHighLowDependsOn: readonly string[];
    msl27MajorLevelsDependsOn: readonly string[];
    msl28FibAnchorHistorySensitive: boolean;
    msl28ElliottHistorySensitive: boolean;
  };
  prefixInvarianceAtEvaluation: boolean;
  futureBarsDoNotAffectEvaluation: boolean;
}
