import type { MarketStructureDecisionContext } from "./market-structure-decision-context-types";
import type { MarketStructureScenarioInterpretationContext } from "./market-structure-scenario-interpretation-types";
import type { ScenarioTimelineSnapshotV1 } from "./market-structure-scenario-timeline-types";
import type { TrendDirection } from "../types";

export const MARKET_STRUCTURE_CONTEXT_TRANSITION_SCHEMA_VERSION = "1.0" as const;

export const MARKET_STRUCTURE_CONTEXT_TRANSITION_RULE_ID =
  "MARKET_STRUCTURE_CONTEXT_TRANSITION_DESCRIPTIVE_V1" as const;

export type ContextTransitionState =
  | "INITIAL"
  | "CONTEXT_STABLE"
  | "SUPPORTING_TRANSITION_OBSERVED"
  | "COUNTER_TRANSITION_OBSERVED"
  | "PRIMARY_CONTEXT_CHANGED"
  | "ALTERNATIVE_CONTEXT_OBSERVED"
  | "CONTEXT_UNRESOLVED";

export type ContextTransitionCategory =
  | "INITIAL"
  | "NO_CHANGE"
  | "PRIMARY_CHANGED"
  | "SUPPORTING_STRUCTURE"
  | "COUNTER_STRUCTURE"
  | "ALTERNATIVE_STRUCTURE"
  | "INSUFFICIENT_DATA";

export interface ContextTransitionSummary {
  primaryFamily: string | null;
  primaryStatus: string | null;
  alternativeFamily: string | null;
  alternativeStatus: string | null;
  htfTrend: TrendDirection | null;
  ltfTrend: TrendDirection | null;
  structureAlignment: string | null;
  marketLocation: string | null;
  evaluationBarIndex: number | null;
}

export interface ContextTransitionDetail {
  detected: boolean;
  category: ContextTransitionCategory;
  changes: readonly string[];
  observations: readonly string[];
  reasons: readonly string[];
}

export interface ContextTransitionPrimaryView {
  family: string | null;
  status: string | null;
  contextChanged: boolean;
}

export interface ContextTransitionAlternativeView {
  family: string | null;
  status: string | null;
  observed: boolean;
}

export interface ContextTransitionStructuralContext {
  htfTrend: TrendDirection | null;
  ltfTrend: TrendDirection | null;
  structureAlignment: string | null;
  marketLocation: string | null;
  protectedReferences: readonly string[];
  locationChanged: boolean;
  previousMarketLocation: string | null;
}

export interface ContextTransitionTimelineView {
  available: boolean;
  changeCodes: readonly string[];
  whatChanged: readonly string[];
  whyChanged: readonly string[];
}

export interface ContextTransitionReassessment {
  required: boolean;
  reason: string;
}

export interface MarketStructureContextTransition {
  schemaVersion: typeof MARKET_STRUCTURE_CONTEXT_TRANSITION_SCHEMA_VERSION;
  ruleId: typeof MARKET_STRUCTURE_CONTEXT_TRANSITION_RULE_ID;
  state: ContextTransitionState;
  previousContext: ContextTransitionSummary | null;
  currentContext: ContextTransitionSummary;
  transition: ContextTransitionDetail;
  primary: ContextTransitionPrimaryView;
  alternative: ContextTransitionAlternativeView;
  structuralContext: ContextTransitionStructuralContext;
  timeline: ContextTransitionTimelineView;
  reassessment: ContextTransitionReassessment;
  limitations: readonly string[];
  researchFlags: readonly string[];
  unresolved: readonly { code: string; message: string }[];
}

export interface BuildMarketStructureContextTransitionInput {
  previousDecisionContext?: MarketStructureDecisionContext | null;
  currentDecisionContext: MarketStructureDecisionContext;
  previousTimelineSnapshot?: ScenarioTimelineSnapshotV1 | null;
  currentTimelineSnapshot?: ScenarioTimelineSnapshotV1 | null;
  scenarioInterpretation?: MarketStructureScenarioInterpretationContext | null;
}
