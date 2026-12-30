import type { MarketStructureContextTransition } from "./market-structure-context-transition-types";
import type { MarketStructureDecisionContext } from "./market-structure-decision-context-types";
import type { MarketStructureScenarioInterpretationContext } from "./market-structure-scenario-interpretation-types";
import type { MarketStructureTradePlanningContext } from "./market-structure-trade-planning-context-types";
import type { ScenarioTimelineSnapshotV1 } from "./market-structure-scenario-timeline-types";
import type { TrendDirection } from "../types";

export const MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_SCHEMA_VERSION = "1.0" as const;

export const MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_RULE_ID =
  "MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_DESCRIPTIVE_V1" as const;

export type StructuralReviewState =
  | "INITIAL"
  | "NO_REVIEW_CHANGE"
  | "REVIEW_REQUIRED"
  | "PRIMARY_CONTEXT_CHANGED"
  | "COUNTER_CONTEXT_REVIEW"
  | "STRUCTURAL_CONDITION_REVIEW"
  | "INVALIDATION_CONTEXT_CHANGED"
  | "LOCATION_CONTEXT_CHANGED"
  | "PLANNING_REFERENCE_CHANGED"
  | "CONTEXT_UNRESOLVED";

export type StructuralReviewPriority = "NONE" | "NORMAL" | "IMPORTANT";

export type StructuralReviewReasonCode =
  | "HTF_TREND_CHANGED"
  | "LTF_TREND_CHANGED"
  | "PRIMARY_SCENARIO_CHANGED"
  | "ALTERNATIVE_CONTEXT_OBSERVED"
  | "COUNTER_TRANSITION_OBSERVED"
  | "SUPPORTING_TRANSITION_OBSERVED"
  | "STRUCTURAL_CONDITION_CHANGED"
  | "INVALIDATION_REFERENCE_CHANGED"
  | "LOCATION_CHANGED"
  | "MTF_ALIGNMENT_CHANGED"
  | "PLANNING_REFERENCE_CHANGED"
  | "EVIDENCE_CHANGED"
  | "REASSESSMENT_REQUIRED"
  | "CONTEXT_STABLE"
  | "UNRESOLVED_CHANGE";

export type StructuralReviewTarget =
  | "SCENARIO"
  | "LTF_STRUCTURE"
  | "HTF_STRUCTURE"
  | "STRUCTURAL_CONDITION"
  | "INVALIDATION_REFERENCE"
  | "MARKET_LOCATION"
  | "PLANNING_REFERENCES"
  | "LIQUIDITY_CONTEXT"
  | "MTF_ALIGNMENT"
  | "ALTERNATIVE_CONTEXT"
  | "PLANNING_CONTEXT";

export interface StructuralReviewReason {
  code: StructuralReviewReasonCode;
  label: string;
  description: string;
}

export interface StructuralReviewComparisonField {
  field: string;
  previous: string | null;
  current: string | null;
}

export interface StructuralReviewContextSnapshot {
  htfTrend: TrendDirection | null;
  ltfTrend: TrendDirection | null;
  primaryScenarioFamily: string | null;
  primaryScenarioStatus: string | null;
  alternativeScenarioFamily: string | null;
  alternativeScenarioStatus: string | null;
  structureAlignment: string | null;
  marketLocation: string | null;
  structuralConditionStatus: string | null;
  structuralConditionLabel: string | null;
  invalidationStatus: string | null;
  planningReferenceKind: string | null;
}

export interface StructuralReviewEvent {
  required: boolean;
  state: StructuralReviewState;
  priority: StructuralReviewPriority;
  reasons: readonly StructuralReviewReason[];
  whatChanged: readonly string[];
  why: readonly string[];
  reviewTargets: readonly StructuralReviewTarget[];
  previous: StructuralReviewContextSnapshot | null;
  current: StructuralReviewContextSnapshot;
}

export interface MarketStructureStructuralReviewContext {
  schemaVersion: typeof MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_SCHEMA_VERSION;
  ruleId: typeof MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_RULE_ID;
  reviewEvent: StructuralReviewEvent;
  primaryScenarioFamily: string | null;
  primaryScenarioStatus: string | null;
  alternativeScenarioFamily: string | null;
  alternativeScenarioStatus: string | null;
  comparison: readonly StructuralReviewComparisonField[];
  timelineAvailable: boolean;
  reassessmentRequired: boolean;
  reassessmentReason: string | null;
  limitations: readonly string[];
  researchFlags: readonly string[];
  unresolved: readonly { code: string; message: string }[];
}

export interface BuildMarketStructureStructuralReviewContextInput {
  previousDecisionContext?: MarketStructureDecisionContext | null;
  currentDecisionContext: MarketStructureDecisionContext;
  previousContextTransition?: MarketStructureContextTransition | null;
  currentContextTransition?: MarketStructureContextTransition | null;
  previousTradePlanningContext?: MarketStructureTradePlanningContext | null;
  currentTradePlanningContext?: MarketStructureTradePlanningContext | null;
  previousTimelineSnapshot?: ScenarioTimelineSnapshotV1 | null;
  currentTimelineSnapshot?: ScenarioTimelineSnapshotV1 | null;
  scenarioInterpretation?: MarketStructureScenarioInterpretationContext | null;
  evaluationPrice?: number | null;
}
