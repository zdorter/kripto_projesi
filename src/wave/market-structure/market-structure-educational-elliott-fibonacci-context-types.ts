import type { MarketStructureDescriptiveConfluenceSurfaceContext } from "./market-structure-descriptive-confluence-surface-types";
import type { MarketStructureScenarioInterpretationContext } from "./market-structure-scenario-interpretation-types";
import type { ScenarioTimelineReadModelV1 } from "./market-structure-scenario-timeline-types";
import type { MarketStructureMarketLocationContext } from "./market-structure-market-location-types";
import type { MarketStructureDecisionContext } from "./market-structure-decision-context-types";
import type { MarketStructureContextTransition } from "./market-structure-context-transition-types";
import type { MarketStructureTradePlanningContext } from "./market-structure-trade-planning-context-types";
import type { MarketStructureStructuralReviewContext } from "./market-structure-structural-review-context-types";
import type { MarketStructureStructuralAlertCandidateContext } from "./market-structure-structural-alert-candidate-context-types";
import type { MarketStructureStructuralNotificationContext } from "./market-structure-structural-notification-context-types";
import type { MarketStructureEducationalOhlcvWindow } from "./market-structure-educational-ohlcv-window-types";
import type { MarketStructureChartOverlaySourceV1 } from "./market-structure-chart-overlay-types";
import type { MarketStructureEducationalStructuralChartAnnotation } from "./market-structure-educational-structural-chart-annotation-types";
import type { MarketStructureEducationalStructuralLevelOverlay } from "./market-structure-educational-structural-level-overlay-types";

export const MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_FIBONACCI_CONTEXT_SCHEMA_VERSION =
  "1.0" as const;

export const MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_FIBONACCI_CONTEXT_RULE_ID =
  "MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_FIBONACCI_CONTEXT_DESCRIPTIVE_V1" as const;

export type EducationalFibAnchorDirection = "UP" | "DOWN";

export type EducationalElliottConfidenceStatus =
  | "DESCRIPTIVE"
  | "POSSIBLE"
  | "ALTERNATIVE"
  | "UNRESOLVED";

export type HtfLtfElliottRelation =
  | "ALIGNED"
  | "DIFFERENT"
  | "UNRESOLVED"
  | "NOT_AVAILABLE";

export interface EducationalFibAnchor {
  direction: EducationalFibAnchorDirection;
  startBarIndex: number;
  startPrice: number;
  endBarIndex: number;
  endPrice: number;
  source: string;
  status: string;
  startTimeMs?: number | null;
  endTimeMs?: number | null;
  startStructureLabel?: string;
  endStructureLabel?: string;
  priceRange?: number;
  priceRangePercent?: number;
  microSwingRejected?: boolean;
  educationalNote?: string | null;
}

export interface EducationalFibLevel {
  ratio: number;
  price: number;
  label: string;
  status: "EDUCATIONAL_REFERENCE";
  kind: "RETRACEMENT" | "EXTENSION";
}

export interface EducationalFibStructureOverlap {
  ratio: number;
  fibPrice: number;
  structureLabel: string;
  structurePrice: number;
  note: string;
}

export interface EducationalFibonacciSection {
  anchor: EducationalFibAnchor | null;
  retracementLevels: readonly EducationalFibLevel[];
  extensionLevels: readonly EducationalFibLevel[];
  structureOverlaps: readonly EducationalFibStructureOverlap[];
  currentPriceRegionNote: string | null;
  /** When false, Fibonacci levels are withheld (NOT ESTABLISHED). */
  fibonacciEstablished: boolean;
  fibonacciStatusNote: string | null;
  microSwingRejected: boolean;
}

export interface EducationalElliottWaveLeg {
  label: string;
  waveType: "IMPULSE" | "CORRECTIVE" | "UNRESOLVED";
  startBarIndex: number;
  endBarIndex: number;
  startPrice: number;
  endPrice: number;
  direction: "UP" | "DOWN";
  confidenceStatus: EducationalElliottConfidenceStatus;
  status: string;
  notes: readonly string[];
}

export interface EducationalElliottCount {
  countKind: "PRIMARY_POSSIBLE" | "ALTERNATIVE_POSSIBLE";
  label: string;
  waves: readonly EducationalElliottWaveLeg[];
  status: string;
}

export interface EducationalElliottInvalidation {
  educationalInvalidation: true;
  description: string;
  referencePrice: number | null;
  referenceBarIndex: number | null;
}

export interface EducationalElliottSection {
  counts: readonly EducationalElliottCount[];
  structureRelationshipNotes: readonly string[];
  educationalInvalidation: EducationalElliottInvalidation | null;
  htfLtfRelation: HtfLtfElliottRelation;
}

export interface EducationalElliottFibTimeframeContext {
  timeframeId: string;
  fibonacci: EducationalFibonacciSection;
  elliott: EducationalElliottSection;
}

export interface BuildMarketStructureEducationalElliottFibonacciContextInput {
  symbol: string | null;
  evaluationBarIndex: number;
  evaluationPrice: number | null;
  evaluationTime: number | null;
  chartTimeframeId?: string;
  htfTimeframeId?: string;
  ltfTimeframeId?: string;
  educationalOhlcvWindow: MarketStructureEducationalOhlcvWindow | null;
  structureSurface: MarketStructureDescriptiveConfluenceSurfaceContext | null;
  chartOverlaySource?: MarketStructureChartOverlaySourceV1 | null;
  scenarioInterpretation?: MarketStructureScenarioInterpretationContext | null;
  scenarioTimeline?: ScenarioTimelineReadModelV1 | null;
  marketLocation?: MarketStructureMarketLocationContext | null;
  decisionContext?: MarketStructureDecisionContext | null;
  contextTransition?: MarketStructureContextTransition | null;
  tradePlanning?: MarketStructureTradePlanningContext | null;
  structuralReview?: MarketStructureStructuralReviewContext | null;
  structuralAlertCandidate?: MarketStructureStructuralAlertCandidateContext | null;
  structuralNotification?: MarketStructureStructuralNotificationContext | null;
  educationalStructuralChartAnnotation?: MarketStructureEducationalStructuralChartAnnotation | null;
  educationalStructuralLevelOverlay?: MarketStructureEducationalStructuralLevelOverlay | null;
}

export interface MarketStructureEducationalElliottFibonacciContext {
  schemaVersion: typeof MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_FIBONACCI_CONTEXT_SCHEMA_VERSION;
  ruleId: typeof MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_FIBONACCI_CONTEXT_RULE_ID;
  symbol: string | null;
  evaluation: {
    evaluationBarIndex: number;
    evaluationTime: number | null;
    evaluationPrice: number | null;
  };
  timeframe: {
    chartTimeframe: string;
    htfTimeframe: string;
    ltfTimeframe: string;
  };
  researchFlags: readonly string[];
  limitations: readonly string[];
  unresolved: readonly string[];
  ltf: EducationalElliottFibTimeframeContext;
  htf: EducationalElliottFibTimeframeContext | null;
  summaryPanel: {
    currentStructureLines: readonly string[];
    marketLocationLine: string | null;
    fibonacciSummary: string | null;
    elliottPrimarySummary: string | null;
    elliottAlternativeSummary: string | null;
    structuralObservation: string | null;
    whatIfNotes: readonly string[];
    disclaimer: string;
  };
  descriptiveOnly: true;
  noPrediction: true;
  noTradingSignal: true;
}
