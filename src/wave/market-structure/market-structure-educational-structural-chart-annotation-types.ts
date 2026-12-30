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

export const MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_CHART_ANNOTATION_SCHEMA_VERSION =
  "1.0" as const;

export const MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_CHART_ANNOTATION_RULE_ID =
  "MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_CHART_ANNOTATION_DESCRIPTIVE_V1" as const;

export type EducationalAnnotationType =
  | "STRUCTURE_POINT"
  | "IMPORTANT_HIGH"
  | "IMPORTANT_LOW"
  | "PROTECTED_HIGH"
  | "PROTECTED_LOW"
  | "CURRENT_PRICE"
  | "BOS_REFERENCE"
  | "CHOCH_REFERENCE"
  | "SCENARIO_NOTE"
  | "TRANSITION_NOTE"
  | "LOCATION_NOTE"
  | "REVIEW_NOTE"
  | "WATCH_NOTE"
  | "HTF_CONTEXT"
  | "LTF_CONTEXT"
  | "LIQUIDITY_REFERENCE"
  | "EDUCATIONAL_NOTE";

export type EducationalAnnotationSemanticColor =
  | "STRUCTURAL_REFERENCE"
  | "BULLISH_CONTEXT"
  | "BEARISH_CONTEXT"
  | "WATCH"
  | "NEUTRAL"
  | "EDUCATIONAL_META";

export type EducationalAnnotationCategory =
  | "STRUCTURE"
  | "SCENARIOS"
  | "WATCH"
  | "HTF_LTF"
  | "LOCATION"
  | "REVIEW"
  | "TIMELINE"
  | "META";

export interface EducationalStructuralChartAnnotationItem {
  id: string;
  type: EducationalAnnotationType;
  category: EducationalAnnotationCategory;
  priority: number;
  barIndex: number | null;
  price: number | null;
  price2: number | null;
  title: string;
  text: string;
  shortText: string;
  side: "LEFT" | "RIGHT" | "CHART" | "PANEL";
  visible: boolean;
  source: string;
  sourceCode: string | null;
  semanticColor: EducationalAnnotationSemanticColor;
}

export interface EducationalImportantLevelsSection {
  confirmedSH: { barIndex: number; price: number; label: string | null } | null;
  confirmedSL: { barIndex: number; price: number; label: string | null } | null;
  protectedHigh: { price: number; status: string; candidateCount: number } | null;
  protectedLow: { price: number; status: string; candidateCount: number } | null;
  protectedHighStatus: string | null;
  protectedLowStatus: string | null;
  protectedHighCandidates: readonly { barIndex: number; price: number; status: string }[];
  protectedLowCandidates: readonly { barIndex: number; price: number; status: string }[];
  candidateCounts: {
    protectedHigh: number;
    protectedLow: number;
    bsl: number;
    ssl: number;
  };
}

export interface EducationalStructureEventsSection {
  recentSH: readonly { barIndex: number; price: number; label: string | null }[];
  recentSL: readonly { barIndex: number; price: number; label: string | null }[];
  structureClassifications: readonly string[];
  recentBos: readonly {
    barIndex: number;
    price: number;
    direction: string;
    eventId: string;
  }[];
  recentChoch: readonly {
    barIndex: number;
    price: number;
    direction: string;
    eventId: string;
  }[];
}

export interface BuildMarketStructureEducationalStructuralChartAnnotationInput {
  symbol: string | null;
  evaluationBarIndex: number;
  evaluationPrice: number | null;
  evaluationTime: number | null;
  chartTimeframeId?: string;
  htfTimeframeId?: string;
  ltfTimeframeId?: string;
  structureSurface: MarketStructureDescriptiveConfluenceSurfaceContext | null;
  chartOverlaySource?: MarketStructureChartOverlaySourceV1 | null;
  scenarioInterpretation: MarketStructureScenarioInterpretationContext | null;
  scenarioTimeline: ScenarioTimelineReadModelV1 | null;
  marketLocation: MarketStructureMarketLocationContext | null;
  decisionContext: MarketStructureDecisionContext | null;
  contextTransition: MarketStructureContextTransition | null;
  tradePlanning: MarketStructureTradePlanningContext | null;
  structuralReview: MarketStructureStructuralReviewContext | null;
  structuralAlertCandidate: MarketStructureStructuralAlertCandidateContext | null;
  structuralNotification: MarketStructureStructuralNotificationContext | null;
  educationalOhlcvWindow: MarketStructureEducationalOhlcvWindow | null;
}

export interface MarketStructureEducationalStructuralChartAnnotation {
  schemaVersion: typeof MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_CHART_ANNOTATION_SCHEMA_VERSION;
  ruleId: typeof MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_CHART_ANNOTATION_RULE_ID;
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
  currentStructure: {
    htfTrend: string | null;
    ltfTrend: string | null;
    structureAlignment: string | null;
    primaryFamily: string | null;
    primaryStatus: string | null;
    alternativeFamily: string | null;
    alternativeStatus: string | null;
  };
  importantLevels: EducationalImportantLevelsSection;
  structureEvents: EducationalStructureEventsSection;
  location: {
    htfLocation: string | null;
    ltfLocation: string | null;
    comparison: string | null;
  };
  transition: {
    state: string | null;
    summary: string | null;
    reassessmentStatus: string | null;
  };
  review: {
    state: string | null;
    reviewRequired: boolean;
    primaryReason: string | null;
    reviewTargets: readonly string[];
  };
  alert: {
    state: string | null;
    candidateState: string | null;
    priority: string | null;
    reasons: readonly string[];
  };
  timeline: {
    changeCodes: readonly string[];
    whatChanged: readonly string[];
    whyChanged: readonly string[];
  };
  scenarioSummaryLines: readonly string[];
  whatIfNotesTr: readonly string[];
  educationalAnnotations: readonly EducationalStructuralChartAnnotationItem[];
  limitations: readonly string[];
  researchFlags: readonly string[];
  unresolved: readonly string[];
}
