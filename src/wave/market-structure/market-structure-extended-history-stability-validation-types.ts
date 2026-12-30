import type { Candle } from "../types";

export const MARKET_STRUCTURE_EXTENDED_HISTORY_STABILITY_VALIDATION_SCHEMA_VERSION =
  "1.0" as const;

export const MARKET_STRUCTURE_EXTENDED_HISTORY_STABILITY_VALIDATION_RULE_ID =
  "MARKET_STRUCTURE_EXTENDED_HISTORY_STABILITY_VALIDATION_RESEARCH_V1" as const;

export const MSL29_FROZEN_EVALUATION_BAR_INDEX = 498 as const;

export type HtfHighLowSourceKind =
  | "PROTECTED_LEVEL"
  | "CONFIRMED_SPINE"
  | "NOT_ESTABLISHED";

export type HistoryStabilityTransition = "SAME" | "CHANGED" | "NOT_APPLICABLE";

export interface ExtendedHistoryStructureSnapshot {
  simulatedFetchLimit: number;
  effective1hBars: number;
  evaluationBarIndex: number;
  evaluationTimestamp: number | null;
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
  buildDurationMs: number;
}

export interface HistoryStabilityStep {
  fromLimit: number;
  toLimit: number;
  structure4h: HistoryStabilityTransition;
  latestSh: HistoryStabilityTransition;
  latestSl: HistoryStabilityTransition;
  htfHigh: HistoryStabilityTransition;
  htfLow: HistoryStabilityTransition;
  msl27MajorSupport: HistoryStabilityTransition;
  msl27MajorResistance: HistoryStabilityTransition;
  msl28FibAnchor: HistoryStabilityTransition;
}

export interface BuildMarketStructureExtendedHistoryStabilityValidationInput {
  symbol: string;
  ltfCandles: readonly Candle[];
  native4hCandles?: readonly Candle[] | null;
  msl29EvaluationBarIndex?: number;
  simulatedFetchLimits?: readonly number[];
  swingConfig?: {
    leftBars: number;
    rightBars: number;
    atrPeriod: number;
    minAtrMultiplier: number;
  };
}

export type ProductionHistoryRecommendation =
  | "A_KEEP_500"
  | "B_PREFER_750"
  | "C_PREFER_1000"
  | "D_NEED_MORE_THAN_1000"
  | "E_NATIVE_4H_INSTEAD";

export interface MarketStructureExtendedHistoryStabilityValidationReport {
  schemaVersion: typeof MARKET_STRUCTURE_EXTENDED_HISTORY_STABILITY_VALIDATION_SCHEMA_VERSION;
  ruleId: typeof MARKET_STRUCTURE_EXTENDED_HISTORY_STABILITY_VALIDATION_RULE_ID;
  symbol: string;
  researchFlags: readonly string[];
  limitations: readonly string[];
  binanceApiMaxKlineLimit: number;
  productionDefaultLimit: number;
  aggregationSelfCheckPassed: boolean;
  msl29FixedEvaluation: {
    evaluationBarIndex: number;
    snapshots: readonly ExtendedHistoryStructureSnapshot[];
    historyStability: readonly HistoryStabilityStep[];
  };
  liveTailEvaluation: {
    evaluationTimestamp: number | null;
    snapshots: readonly ExtendedHistoryStructureSnapshot[];
    historyStability: readonly HistoryStabilityStep[];
  };
  prefixInvarianceAtMsl29FixedE: boolean;
  futureBarsDoNotAffectMsl29FixedE: boolean;
  nativeVsDerivedHtfDiffers: boolean;
  performanceMs: {
    totalReportBuildMs: number;
    perLimitBuildMs: readonly { limit: number; ms: number }[];
  };
  productionRecommendation: ProductionHistoryRecommendation;
  productionRecommendationRationale: string;
  htfDifferenceAttribution: {
    historyWindow: boolean;
    derivedVsNative4h: boolean;
    swingAlgorithmLikely: boolean;
    notes: readonly string[];
  };
}
