import type { Candle } from "../types";
import type { HtfHighLowSourceKind } from "./market-structure-extended-history-stability-validation-types";

export const MARKET_STRUCTURE_LIVE_HISTORY_STRUCTURE_VALIDATION_SCHEMA_VERSION =
  "1.0" as const;

export const MARKET_STRUCTURE_LIVE_HISTORY_STRUCTURE_VALIDATION_RULE_ID =
  "MARKET_STRUCTURE_LIVE_HISTORY_STRUCTURE_VALIDATION_RESEARCH_V1" as const;

/** Full 1000×1H history requires global eval index ≥ 999. */
export const MSL31_DEFAULT_EVALUATION_BAR_INDICES = [999, 1499, 1999, 2499, 2999] as const;

export type LiveHistoryModeBars = 500 | 750 | 1000;

export type StructureFieldTransition = "SAME" | "CHANGED" | "NOT_ESTABLISHED";

/**
 * Diagnostic label only — not a trading score.
 * - INSUFFICIENT: cannot run full H1000 at this evaluation (not enough prefix bars).
 * - STABLE: latest SH/SL/HTF H/L unchanged H500→H1000 at same eval time.
 * - MOSTLY_STABLE: latest pivots stable; secondary labels/MSL-28 bar refs may differ.
 * - HISTORY_SENSITIVE: latest SH, SL, or HTF H/L changes between H500 and H1000.
 * - UNRESOLVED: mixed signals across evaluation fixtures.
 */
export type HistorySufficiency =
  | "INSUFFICIENT"
  | "STABLE"
  | "MOSTLY_STABLE"
  | "HISTORY_SENSITIVE"
  | "UNRESOLVED";

export type LiveHistoryProductionRecommendation =
  | "A_KEEP_500"
  | "B_PREFER_750"
  | "C_PREFER_1000"
  | "D_NEED_MORE_THAN_1000"
  | "E_NATIVE_4H_INSTEAD"
  | "F_NO_MEANINGFUL_DIFF_500_VS_1000";

export interface LiveHistoryStructureSnapshot {
  historyMode: LiveHistoryModeBars;
  globalEvaluationBarIndex: number;
  evaluationBarIndexLocal: number;
  evaluationTimestamp: number;
  evaluationPrice: number;
  evaluationBarTime: number;
  effective1hBars: number;
  derived4hBarCount: number;
  latestSh: { price: number; barIndex: number; label: string | null } | null;
  latestSl: { price: number; barIndex: number; label: string | null } | null;
  lastHighStructureLabel: string | null;
  lastLowStructureLabel: string | null;
  protectedHighPrices: readonly number[];
  protectedLowPrices: readonly number[];
  htfHighPrice: number | null;
  htfLowPrice: number | null;
  htfHighSourceKind: HtfHighLowSourceKind;
  htfLowSourceKind: HtfHighLowSourceKind;
  htfHighSourceDetail: string | null;
  htfLowSourceDetail: string | null;
  htf4hSpineHighPivotCount: number;
  htf4hSpineLowPivotCount: number;
  msl27Levels: readonly { kind: string; price: number | null; shortLabel: string }[];
  msl28FibAnchor: {
    direction: string | null;
    startBarIndex: number | null;
    endBarIndex: number | null;
    startPrice: number | null;
    endPrice: number | null;
    source: string | null;
  };
  msl28FibRetracementCount: number;
  msl28FibExtensionCount: number;
  msl28ElliottPrimaryWaveCount: number;
  msl28ElliottAlternativeWaveCount: number;
  msl28ElliottPrimaryLabels: readonly string[];
  msl28ElliottAlternativeLabels: readonly string[];
  structureFingerprint: string;
  buildDurationMs: number;
}

export interface StructureFieldComparisonRow {
  field:
    | "latestSh"
    | "latestSl"
    | "lastHighStructureLabel"
    | "lastLowStructureLabel"
    | "protectedHigh"
    | "protectedLow"
    | "htfHigh"
    | "htfLow"
    | "htfHighSourceKind"
    | "htfLowSourceKind"
    | "structureFingerprint";
  transition: StructureFieldTransition;
}

export interface HistoryModePairComparison {
  fromMode: LiveHistoryModeBars;
  toMode: LiveHistoryModeBars;
  fieldComparisons: readonly StructureFieldComparisonRow[];
  changedFields: readonly string[];
  unchangedFields: readonly string[];
  latestShStable: boolean;
  latestSlStable: boolean;
  olderSpineHighPivotsAdded: number;
  olderSpineLowPivotsAdded: number;
  /** True when pivot counts grew but latest SH price unchanged (not counted as latest structural change). */
  olderSwingDiscoveryOnly: boolean;
}

export interface LiveHistoryEvaluationPointReport {
  evaluationPointId: string;
  globalEvaluationBarIndex: number;
  evaluationTimestamp: number;
  evaluationPrice: number;
  sameEvaluationTimeVerified: boolean;
  prefixInvariancePassed: boolean;
  futureLeakageTestPassed: boolean;
  snapshots: {
    H500: LiveHistoryStructureSnapshot;
    H750: LiveHistoryStructureSnapshot;
    H1000: LiveHistoryStructureSnapshot;
  };
  comparisons: {
    H500_to_H750: HistoryModePairComparison;
    H750_to_H1000: HistoryModePairComparison;
    H500_to_H1000: HistoryModePairComparison;
  };
  historySufficiency: HistorySufficiency;
  historySufficiencyRationale: string;
}

export interface LiveFetchAudit {
  productionBinanceLimit1h: number;
  providerMaxSingleRequestLimit: number;
  singleRequest1000Supported: boolean;
  paginationImplementedInProvider: boolean;
  recommendedResearchModes: readonly LiveHistoryModeBars[];
  notes: readonly string[];
}

export interface BuildMarketStructureLiveHistoryStructureValidationInput {
  symbol: string;
  ltfCandles: readonly Candle[];
  native4hCandles?: readonly Candle[] | null;
  evaluationBarIndices?: readonly number[];
  swingConfig?: {
    leftBars: number;
    rightBars: number;
    atrPeriod: number;
    minAtrMultiplier: number;
  };
}

export interface MarketStructureLiveHistoryStructureValidationReport {
  schemaVersion: typeof MARKET_STRUCTURE_LIVE_HISTORY_STRUCTURE_VALIDATION_SCHEMA_VERSION;
  ruleId: typeof MARKET_STRUCTURE_LIVE_HISTORY_STRUCTURE_VALIDATION_RULE_ID;
  symbol: string;
  researchFlags: readonly string[];
  dataSourceNote: string;
  liveFetchAudit: LiveFetchAudit;
  aggregationSelfCheckPassed: boolean;
  evaluationPoints: readonly LiveHistoryEvaluationPointReport[];
  aggregateHistorySufficiency: HistorySufficiency;
  aggregateChangedLevelsSummary: readonly string[];
  nativeVsDerivedHtfDiffersAtTail500: boolean;
  performanceMs: {
    totalReportBuildMs: number;
    perModeBuildMs: readonly { mode: LiveHistoryModeBars; ms: number }[];
  };
  productionRecommendation: LiveHistoryProductionRecommendation;
  productionRecommendationRationale: string;
  htfDifferenceAttribution: {
    historyWindow: boolean;
    derivedVsNative4h: boolean;
    swingAlgorithmLikely: boolean;
    notes: readonly string[];
  };
}
