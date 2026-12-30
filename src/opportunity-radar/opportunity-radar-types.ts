import type { TrendDirection } from "../wave/types";

export const OPPORTUNITY_RADAR_SCHEMA_VERSION = "1.0" as const;

export type OpportunityRadarSymbol =
  | "BTCUSDT"
  | "ETHUSDT"
  | "BNBUSDT"
  | "SOLUSDT"
  | "LINKUSDT"
  | "SUIUSDT"
  | "AAVEUSDT"
  | "ZECUSDT"
  | "AVAXUSDT";

export type OpportunityRadarTimeframeId = "4H" | "1H" | "15M" | "5M";

export type OpportunityAlertLevel =
  | "SETUP_DEVELOPING"
  | "WATCH"
  | "IMPORTANT"
  | "HIGH_ATTENTION"
  | "HTF_STRUCTURE_TRANSITION"
  | "HTF_STRUCTURE_LEG_FORMING";

export type OpportunityContextLabel = "ALIGNED" | "COUNTER_TREND";

export type OpportunityPatternId =
  | "PULLBACK_DEVELOPING_BULLISH"
  | "PULLBACK_DEVELOPING_BEARISH"
  | "PULLBACK_WATCH_BULLISH"
  | "PULLBACK_WATCH_BEARISH"
  | "HTF_STRUCTURE_TRANSITION_BULLISH"
  | "HTF_STRUCTURE_TRANSITION_BEARISH"
  | "HTF_STRUCTURE_LEG_FORMING_BULLISH"
  | "HTF_STRUCTURE_LEG_FORMING_BEARISH";

/** Radar-only close-confirmed 4H break (MSL observation + close filter). */
export interface OpportunityHtfStructureBreakEvent {
  direction: "UP" | "DOWN";
  referenceType: "HIGH" | "LOW";
  referencePivotIndex: number;
  referencePrice: number;
  referenceStructureLabel: string;
  triggerBarIndex: number;
  triggerClose: number;
  observationId: string;
}

/** Descriptive review type — not a trading instruction. */
export type OpportunityReviewType = "SWING" | "SCALP" | "BOTH" | "REVIEW";

export interface OpportunityStructuralLevelRef {
  kind: "SH" | "SL" | "HH" | "HL" | "LH" | "LL" | "UNKNOWN";
  barIndex: number | null;
  price: number | null;
}

/** Last causally known high/low structure pair at evaluation (from MSL structurePairs). */
export interface OpportunityTrendComparisonPair {
  structureLabel: string;
  previous: OpportunityStructuralLevelRef;
  latest: OpportunityStructuralLevelRef;
}

/** Visualization-only band — not used by opportunity or MSL logic. */
export type OpportunityStructureSignificanceBand =
  | "MICRO"
  | "LOCAL"
  | "STRUCTURAL"
  | "EXTENDED";

export interface OpportunityStructurePairMetrics {
  pctChange: number | null;
  atrNormalized: number | null;
  barsBetween: number | null;
  significanceBand: OpportunityStructureSignificanceBand | null;
}

export interface OpportunityActiveLegMetrics {
  atrNormalized: number | null;
  bars: number | null;
  significanceBand: OpportunityStructureSignificanceBand | null;
}

/** Descriptive LONG review context on 4H — separate from MSL trendContext. */
export type Opportunity4hLongContextLabel =
  | "SUPPORTIVE"
  | "NEUTRAL"
  | "NOT_SUPPORTIVE";

export interface Opportunity4hLongContext {
  ruleId: "OR_4H_LONG_CONTEXT_V1";
  mslTrend: TrendDirection;
  label: Opportunity4hLongContextLabel;
  /** Research-aligned decision trend (display only; not used by detector). */
  decisionTrend: TrendDirection;
  reason: string;
  appliedRule: string;
  alignedWithMsl: boolean;
}

export interface OpportunityLocationInfo {
  timeframeId: OpportunityRadarTimeframeId;
  classification: string;
  referenceSh: number | null;
  referenceSl: number | null;
  referenceShBar: number | null;
  referenceSlBar: number | null;
  source: string;
  note: string;
}

export interface OpportunityTimeframeStructureSnapshot {
  timeframeId: OpportunityRadarTimeframeId;
  trendContext: TrendDirection;
  evaluationBarIndex: number;
  evaluationTimestampUtc: string;
  evaluationPrice: number;
  highStructureLabels: readonly string[];
  lowStructureLabels: readonly string[];
  /** Last confirmed swing at evaluation bar (MSL confirmed swings only). */
  latestConfirmedSwingType: "HIGH" | "LOW" | null;
  structurePairCount: number;
  bosCount: number;
  chochCount: number;
  latestSpineHigh: OpportunityStructuralLevelRef | null;
  latestSpineLow: OpportunityStructuralLevelRef | null;
  latestHighPair: OpportunityTrendComparisonPair | null;
  latestLowPair: OpportunityTrendComparisonPair | null;
  /** Radar-layer pair metrics for chart display (not MSL filters). */
  latestHighPairMetrics: OpportunityStructurePairMetrics | null;
  latestLowPairMetrics: OpportunityStructurePairMetrics | null;
  activeLegMetrics: OpportunityActiveLegMetrics | null;
  latestBosDirection: "UP" | "DOWN" | null;
  latestBosBarIndex: number | null;
  latestChochDirection: "UP" | "DOWN" | null;
  latestChochBarIndex: number | null;
  summaryLine: string;
  location: OpportunityLocationInfo | null;
  liquiditySummary: string;
  /** Present on 4H snapshots when symbol is known at build time. */
  longContext?: Opportunity4hLongContext | null;
}

export interface OpportunityStructuralSnapshot {
  /** Deterministic signature for deduplication (not a trade id). */
  eventSignature: string;
  timeframes: Record<OpportunityRadarTimeframeId, OpportunityTimeframeStructureSnapshot>;
  /** Present when alert is HTF structure family (immutable at ingest). */
  htf4hBreak?: OpportunityHtfStructureBreakEvent | null;
}

export type OpportunityLifecyclePhase = "ACTIVE" | "EXPIRED";

export interface OpportunityRecord {
  schemaVersion: typeof OPPORTUNITY_RADAR_SCHEMA_VERSION;
  id: string;
  createdAtUtc: string;
  symbol: OpportunityRadarSymbol;
  /** Stable chain key for lifecycle (e.g. BTCUSDT:PULLBACK_BULLISH). */
  chainId?: string;
  chainSequence?: number;
  lifecyclePhase?: OpportunityLifecyclePhase;
  alertLevel: OpportunityAlertLevel;
  patternId: OpportunityPatternId;
  reviewType: OpportunityReviewType;
  contextLabel: OpportunityContextLabel;
  marketContext4h: TrendDirection;
  activeSetup1h: TrendDirection;
  activeSetup15m: TrendDirection;
  lowerTfDevelopment5m: TrendDirection;
  /** Immutable snapshot at alert time. */
  alertSnapshot: OpportunityStructuralSnapshot;
  reason: string;
  whatToCheck: string;
  whyGenerated: string;
}

export interface OpportunityCurrentMarketView {
  evaluatedAtUtc: string;
  structuralSnapshot: OpportunityStructuralSnapshot;
}

export interface OpportunityListSummary {
  setupDeveloping: number;
  watch: number;
  important: number;
  highAttention: number;
}

export interface OpportunityRadarScanResult {
  opportunities: readonly OpportunityRecord[];
  skippedDuplicates: number;
  scannedSymbols: readonly OpportunityRadarSymbol[];
}
