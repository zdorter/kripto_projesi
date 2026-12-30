import type { Candle } from "../types";
import type { NativeHtfParityReport } from "./native-htf-parity-types";
import type { ProtectedLevelCandidate } from "./market-structure-types";
import type { ClassifiedStructureEvent } from "./market-structure-break-types";

export const MARKET_STRUCTURE_NATIVE_4H_PARITY_RESEARCH_SCHEMA_VERSION = "1.0" as const;

export const MARKET_STRUCTURE_NATIVE_4H_PARITY_RESEARCH_RULE_ID =
  "MARKET_STRUCTURE_NATIVE_4H_PARITY_RESEARCH_V1" as const;

export type ParityFieldStatus = "SAME" | "DIFFERENT" | "NOT_ESTABLISHED";

export type Native4hParityRootCause =
  | "NATIVE_DATA_DIFFERENCE"
  | "DERIVED_DATA_DIFFERENCE"
  | "TIME_BOUNDARY"
  | "MISSING_CANDLE"
  | "INCOMPLETE_BUCKET"
  | "OHLC_DIFFERENCE"
  | "VOLUME_ONLY_DIFFERENCE"
  | "SWING_DETECTION"
  | "SWING_CONFIRMATION"
  | "STRUCTURE_CLASSIFICATION"
  | "DATA_SOURCE"
  | "TIME_ALIGNMENT"
  | "STRUCTURE_ALGORITHM"
  | "CONFIRMATION"
  | "UNKNOWN";

export type Native4hProductionRecommendation =
  | "KEEP_DERIVED_4H"
  | "NATIVE_4H_RECOMMENDED_FOR_HTF"
  | "HYBRID_RESEARCH_ONLY"
  | "INSUFFICIENT_EVIDENCE";

export type DataSourceKind = "FROZEN_FIXTURE" | "LIVE_CAPTURED" | "NOT_PROVIDED";

export type HtfHighLowSourceKind =
  | "PROTECTED_LEVEL"
  | "CONFIRMED_SPINE"
  | "NOT_ESTABLISHED";

export interface Native4hFetchAudit {
  providerSupportsInterval4h: boolean;
  providerMaxLimitPerRequest: number;
  paginationInProvider: boolean;
  productionHtfTrack: "DERIVED_1H_4H";
  production1hLimit: number;
  notes: readonly string[];
}

export interface LatestStructureCompareRow {
  field:
    | "latestSh"
    | "latestSl"
    | "lastHighStructureLabel"
    | "lastLowStructureLabel";
  status: ParityFieldStatus;
  derivedPrice: number | null;
  nativePrice: number | null;
  derivedLabel: string | null;
  nativeLabel: string | null;
}

export interface HtfLevelParityRow {
  htfHighPrice: ParityFieldStatus;
  htfLowPrice: ParityFieldStatus;
  htfHighSourceDerived: HtfHighLowSourceKind;
  htfHighSourceNative: HtfHighLowSourceKind;
  htfLowSourceDerived: HtfHighLowSourceKind;
  htfLowSourceNative: HtfHighLowSourceKind;
  derivedHtfHigh: number | null;
  nativeHtfHigh: number | null;
  derivedHtfLow: number | null;
  nativeHtfLow: number | null;
}

export interface ProtectedParitySummary {
  derivedHighCount: number;
  nativeHighCount: number;
  derivedLowCount: number;
  nativeLowCount: number;
  highPricesStatus: ParityFieldStatus;
  lowPricesStatus: ParityFieldStatus;
  derivedHighCandidates: readonly ProtectedLevelCandidate[];
  nativeHighCandidates: readonly ProtectedLevelCandidate[];
  derivedLowCandidates: readonly ProtectedLevelCandidate[];
  nativeLowCandidates: readonly ProtectedLevelCandidate[];
}

export interface EventParitySummary {
  derivedBosCount: number;
  nativeBosCount: number;
  derivedChochCount: number;
  nativeChochCount: number;
  bosUpStatus: ParityFieldStatus;
  bosDownStatus: ParityFieldStatus;
  chochStatus: ParityFieldStatus;
  derivedLastBos: ClassifiedStructureEvent | null;
  nativeLastBos: ClassifiedStructureEvent | null;
  derivedLastChoch: ClassifiedStructureEvent | null;
  nativeLastChoch: ClassifiedStructureEvent | null;
}

export interface StructureTrackView {
  track: "DERIVED_4H" | "NATIVE_4H";
  htf4hBarCount: number;
  htfEvaluationBarIndex: number;
  latestStructure: LatestStructureCompareRow[];
  htfLevels: HtfLevelParityRow;
  protectedSummary: ProtectedParitySummary;
  events: EventParitySummary;
  trendDirection: string | null;
  unresolvedProtectedCount: number;
}

export interface AlignmentSummary {
  evaluationTimestamp: number;
  evaluationPrice: number;
  native4hCount: number;
  derived4hCount: number;
  countDelta: number;
  countReason:
    | "ALIGNED"
    | "MISSING_NATIVE"
    | "MISSING_DERIVED"
    | "BOUNDARY_MISMATCH"
    | "INCOMPLETE_BUCKET"
    | "NOT_COMPARED";
  utcBoundaryAligned: boolean;
  htfEvalResolutionOk: boolean;
}

export interface HistoryModeNativeParitySlice {
  history1hBars: 500 | 750 | 1000;
  alignment: AlignmentSummary;
  ohlcParity: NativeHtfParityReport | null;
  structureFieldDiffs: readonly string[];
  historyIndependentOfNativeDiff: boolean;
}

export interface Msl27ImpactRow {
  kind: string;
  derivedPrice: number | null;
  nativePrice: number | null;
  status: ParityFieldStatus;
}

export interface Msl28ImpactSummary {
  fibAnchorDerived: {
    startPrice: number | null;
    endPrice: number | null;
    source: string | null;
  };
  fibAnchorNative: {
    startPrice: number | null;
    endPrice: number | null;
    source: string | null;
  };
  fibAnchorStatus: ParityFieldStatus;
  elliottPrimaryWaveCountDerived: number;
  elliottPrimaryWaveCountNative: number;
  elliottStatus: ParityFieldStatus;
  note: string;
}

export interface EvaluationPointNativeParityReport {
  evaluationPointId: string;
  globalEvaluationBarIndex: number;
  evaluationTimestamp: number;
  evaluationPrice: number;
  alignment: AlignmentSummary;
  ohlcParity: NativeHtfParityReport | null;
  latestStructureComparison: readonly LatestStructureCompareRow[];
  htfLevelParity: HtfLevelParityRow;
  protectedParity: ProtectedParitySummary;
  eventParity: EventParitySummary;
  structureFieldDiffs: readonly string[];
  rootCauses: readonly { cause: Native4hParityRootCause; evidence: string }[];
  prefixInvariancePassed: boolean;
  futureLeakageTestPassed: boolean;
  msl27Impact: readonly Msl27ImpactRow[];
  msl28Impact: Msl28ImpactSummary;
  historySlices: readonly HistoryModeNativeParitySlice[];
}

export interface BuildMarketStructureNative4hParityResearchInput {
  symbol: string;
  ltfCandles: readonly Candle[];
  native4hCandles?: readonly Candle[] | null;
  evaluationBarIndices?: readonly number[];
  dataSource?: DataSourceKind;
  manualTradingViewReference?: "NOT_COMPARED";
  swingConfig?: {
    leftBars: number;
    rightBars: number;
    atrPeriod: number;
    minAtrMultiplier: number;
  };
}

export interface MarketStructureNative4hParityResearchReport {
  schemaVersion: typeof MARKET_STRUCTURE_NATIVE_4H_PARITY_RESEARCH_SCHEMA_VERSION;
  ruleId: typeof MARKET_STRUCTURE_NATIVE_4H_PARITY_RESEARCH_RULE_ID;
  symbol: string;
  dataSource: DataSourceKind;
  researchFlags: readonly string[];
  limitations: readonly string[];
  unresolved: readonly string[];
  native4hFetchAudit: Native4hFetchAudit;
  tradingViewComparison: "NOT_COMPARED";
  manualTradingViewReference: null;
  evaluationPoints: readonly EvaluationPointNativeParityReport[];
  aggregateStructureDiffFields: readonly string[];
  historyImpactSummary: string;
  productionRecommendation: Native4hProductionRecommendation;
  productionRecommendationRationale: string;
  conceptualSeparation: {
    dataParity: string;
    structureParity: string;
    htfDisplayParity: string;
    educationalUsefulness: string;
    productionNecessity: string;
  };
  integrationLayersIfNativeHtf: readonly string[];
}
