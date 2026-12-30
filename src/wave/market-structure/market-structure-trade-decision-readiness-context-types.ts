import type { MarketStructureContextTransition } from "./market-structure-context-transition-types";
import type { MarketStructureDecisionContext } from "./market-structure-decision-context-types";
import type { MarketStructureDescriptiveConfluenceSurfaceContext } from "./market-structure-descriptive-confluence-surface-types";
import type { MarketStructureEducationalElliottFibonacciContext } from "./market-structure-educational-elliott-fibonacci-context-types";
import type { MarketStructureEducationalOhlcvWindow } from "./market-structure-educational-ohlcv-window-types";
import type { MarketStructureEducationalStructuralChartAnnotation } from "./market-structure-educational-structural-chart-annotation-types";
import type { MarketStructureEducationalStructuralLevelOverlay } from "./market-structure-educational-structural-level-overlay-types";
import type { MarketStructureMarketLocationContext } from "./market-structure-market-location-types";
import type { MarketStructureScenarioInterpretationContext } from "./market-structure-scenario-interpretation-types";
import type { ScenarioTimelineReadModelV1 } from "./market-structure-scenario-timeline-types";
import type { MarketStructureStructuralAlertCandidateContext } from "./market-structure-structural-alert-candidate-context-types";
import type { MarketStructureStructuralNotificationContext } from "./market-structure-structural-notification-context-types";
import type { MarketStructureStructuralReviewContext } from "./market-structure-structural-review-context-types";
import type { MarketStructureTradePlanningContext } from "./market-structure-trade-planning-context-types";

export const MARKET_STRUCTURE_TRADE_DECISION_READINESS_CONTEXT_SCHEMA_VERSION =
  "1.0" as const;

export const MARKET_STRUCTURE_TRADE_DECISION_READINESS_CONTEXT_RULE_ID =
  "MARKET_STRUCTURE_TRADE_DECISION_READINESS_CONTEXT_DESCRIPTIVE_V1" as const;

export type TradeDecisionReadinessState =
  | "INITIAL"
  | "INSUFFICIENT_CONTEXT"
  | "STRUCTURE_READABLE"
  | "STRUCTURE_REQUIRES_REASSESSMENT"
  | "CONTEXT_CONFLICT"
  | "CONTEXT_UNRESOLVED";

export type ReadinessChecklistStatus =
  | "OBSERVED"
  | "NOT_OBSERVED"
  | "NOT_ESTABLISHED"
  | "AMBIGUOUS"
  | "NOT_AVAILABLE";

export interface ReadinessChecklistItem {
  id: string;
  label: string;
  status: ReadinessChecklistStatus;
  description: string;
  source: string;
  whatToObserve: string;
}

export type ReadinessReadingStepId =
  | "HTF_CONTEXT"
  | "LTF_CONTEXT"
  | "MTF_ALIGNMENT"
  | "STRUCTURE_POINTS"
  | "PROTECTED_LEVELS"
  | "BOS_CHOCH"
  | "MARKET_LOCATION"
  | "PRIMARY_ALTERNATIVE"
  | "TRANSITION"
  | "STRUCTURAL_CONDITION"
  | "INVALIDATION"
  | "PLANNING_REFERENCE"
  | "REASSESSMENT"
  | "WHAT_WOULD_CHANGE";

export interface ReadinessReadingStep {
  stepId: ReadinessReadingStepId;
  title: string;
  status: ReadinessChecklistStatus;
  explanation: string;
  observation: string;
  nextObservation: string;
}

export interface WhatWouldClarifyItem {
  condition: string;
  currentStatus: string;
  requiredObservation: string;
  source: string;
}

export type DecisionContextWarningCode =
  | "HTF_LTF_CONFLICT"
  | "PRIMARY_ALTERNATIVE_CONFLICT"
  | "PROTECTED_LEVEL_AMBIGUOUS"
  | "STRUCTURAL_CONDITION_NOT_ESTABLISHED"
  | "INVALIDATION_AMBIGUOUS"
  | "REASSESSMENT_REQUIRED"
  | "TIMELINE_NOT_AVAILABLE"
  | "LOCATION_NOT_AVAILABLE"
  | "INSUFFICIENT_CONTEXT";

export interface DecisionContextWarning {
  code: DecisionContextWarningCode;
  message: string;
}

export interface TradeDecisionReadinessSummary {
  headline: string;
  currentContext: string;
  mainObservation: string;
  mainUncertainty: string;
  whatWouldChange: string;
  educationalConclusion: string;
}

export interface TradeDecisionReadinessSupplementary {
  fibonacci: string;
  elliott: string;
  liquidity: string;
  alignmentNote: string;
}

export interface MarketStructureTradeDecisionReadinessContext {
  schemaVersion: typeof MARKET_STRUCTURE_TRADE_DECISION_READINESS_CONTEXT_SCHEMA_VERSION;
  ruleId: typeof MARKET_STRUCTURE_TRADE_DECISION_READINESS_CONTEXT_RULE_ID;
  symbol: string | null;
  evaluationBarIndex: number | null;
  evaluationPrice: number | null;
  readinessState: TradeDecisionReadinessState;
  descriptiveOnly: true;
  noSignal: true;
  noPrediction: true;
  noExecution: true;
  userDecisionRequired: true;
  structureReadableNotTradeReady: true;
  chartBadgeLabel: string | null;
  checklist: readonly ReadinessChecklistItem[];
  readingSequence: readonly ReadinessReadingStep[];
  confirmedObservations: readonly string[];
  notConfirmedObservations: readonly string[];
  whatWouldClarify: readonly WhatWouldClarifyItem[];
  decisionContextWarnings: readonly DecisionContextWarning[];
  summary: TradeDecisionReadinessSummary;
  supplementary: TradeDecisionReadinessSupplementary;
  limitations: readonly string[];
  researchFlags: readonly string[];
  unresolved: readonly { code: string; message: string }[];
}

export interface BuildMarketStructureTradeDecisionReadinessContextInput {
  symbol: string | null;
  evaluationBarIndex?: number | null;
  evaluationPrice?: number | null;
  decisionContext: MarketStructureDecisionContext | null;
  contextTransition?: MarketStructureContextTransition | null;
  tradePlanningContext?: MarketStructureTradePlanningContext | null;
  structuralReviewContext?: MarketStructureStructuralReviewContext | null;
  structuralAlertCandidateContext?: MarketStructureStructuralAlertCandidateContext | null;
  structuralNotificationContext?: MarketStructureStructuralNotificationContext | null;
  scenarioInterpretation?: MarketStructureScenarioInterpretationContext | null;
  scenarioTimeline?: ScenarioTimelineReadModelV1 | null;
  marketLocation?: MarketStructureMarketLocationContext | null;
  structureSurface?: MarketStructureDescriptiveConfluenceSurfaceContext | null;
  educationalOhlcvWindow?: MarketStructureEducationalOhlcvWindow | null;
  educationalStructuralChartAnnotation?: MarketStructureEducationalStructuralChartAnnotation | null;
  educationalStructuralLevelOverlay?: MarketStructureEducationalStructuralLevelOverlay | null;
  educationalElliottFibonacciContext?: MarketStructureEducationalElliottFibonacciContext | null;
}
