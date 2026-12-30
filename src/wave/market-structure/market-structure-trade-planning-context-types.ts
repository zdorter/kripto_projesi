import type { MarketStructureContextTransition } from "./market-structure-context-transition-types";
import type { MarketStructureDecisionContext } from "./market-structure-decision-context-types";
import type { MarketStructureMarketLocationContext } from "./market-structure-market-location-types";
import type { MarketStructureScenarioInterpretationContext } from "./market-structure-scenario-interpretation-types";
import type { MarketStructureDescriptiveConfluenceSurfaceContext } from "./market-structure-descriptive-confluence-surface-types";
import type { ScenarioRequiredTransitionCode } from "./market-structure-scenario-interpretation-types";
import type { TrendDirection } from "../types";

export const MARKET_STRUCTURE_TRADE_PLANNING_CONTEXT_SCHEMA_VERSION = "1.0" as const;

export const MARKET_STRUCTURE_TRADE_PLANNING_CONTEXT_RULE_ID =
  "MARKET_STRUCTURE_TRADE_PLANNING_CONTEXT_DESCRIPTIVE_V1" as const;

export type PlanningSide =
  | "BULLISH_CONTEXT"
  | "BEARISH_CONTEXT"
  | "BULLISH_REVERSAL_CONTEXT"
  | "BEARISH_REVERSAL_CONTEXT"
  | "UNRESOLVED";

export type StructuralConditionStatus = "OBSERVED" | "NOT_OBSERVED" | "NOT_ESTABLISHED";

export type CandidatePlanningPriceKind = "CURRENT_EVALUATION_PRICE" | "NOT_ESTABLISHED";

export type TradePlanningStatus =
  | "NOT_ESTABLISHED"
  | "CONTEXT_ONLY"
  | "STRUCTURAL_CONDITION_OBSERVED"
  | "STRUCTURAL_CONDITION_NOT_OBSERVED"
  | "STRUCTURAL_REFERENCE_AMBIGUOUS"
  | "PLANNING_REFERENCES_AVAILABLE"
  | "REASSESSMENT_REQUIRED";

export interface TradePlanningMarketContextSection {
  evaluationPrice: number | null;
  htfTimeframeId: string;
  ltfTimeframeId: string;
  htfTrend: TrendDirection | null;
  ltfTrend: TrendDirection | null;
  structureAlignment: string | null;
  primaryScenarioFamily: string | null;
  alternativeScenarioFamily: string | null;
  marketLocation: string | null;
  contextTransitionState: string | null;
}

export interface StructuralConditionReference {
  code: ScenarioRequiredTransitionCode | "NONE";
  descriptiveLabel: string;
  status: StructuralConditionStatus;
  source: "MSL16_REQUIRED_TRANSITION";
}

export interface StructuralInvalidationCandidate {
  kind: string;
  price: number | null;
  pivotIndex: number | null;
  status: string;
  descriptiveNote: string;
}

export interface StructuralInvalidationPlanningView {
  status: string;
  side: string;
  referencePrice: number | null;
  pivotIndex: number | null;
  candidateCount: number;
  descriptiveNote: string;
  candidates: readonly StructuralInvalidationCandidate[];
}

export interface StructuralPriceReference {
  kind: string;
  price: number | null;
  pivotIndex: number | null;
  source: string;
  descriptiveNote: string;
}

export interface PotentialReactionReference {
  referenceId: string;
  kind: string;
  price: number | null;
  pivotIndex: number | null;
  source: string;
  descriptiveNote: string;
}

export interface CandidatePlanningReference {
  kind: CandidatePlanningPriceKind;
  price: number | null;
  descriptiveNote: string;
}

export interface RiskRewardRow {
  targetReferenceId: string;
  targetKind: string;
  targetPrice: number | null;
  riskDistance: number | null;
  rewardDistance: number | null;
  ratio: number | null;
}

export interface RiskRewardSection {
  riskDistance: number | null;
  riskDistanceStatus: "ESTABLISHED" | "NOT_ESTABLISHED";
  rows: readonly RiskRewardRow[];
}

export interface ScenarioPlanningLeg {
  role: "PRIMARY" | "ALTERNATIVE";
  scenarioFamily: string | null;
  planningSide: PlanningSide;
  structuralCondition: StructuralConditionReference;
  structuralInvalidation: StructuralInvalidationPlanningView;
  structuralPriceReferences: readonly StructuralPriceReference[];
  potentialReactionReferences: readonly PotentialReactionReference[];
}

export interface TradePlanningReassessment {
  required: boolean;
  reason: string;
  source: "MSL20_CONTEXT_TRANSITION" | "NONE";
}

export interface MarketStructureTradePlanningContext {
  schemaVersion: typeof MARKET_STRUCTURE_TRADE_PLANNING_CONTEXT_SCHEMA_VERSION;
  ruleId: typeof MARKET_STRUCTURE_TRADE_PLANNING_CONTEXT_RULE_ID;
  marketContext: TradePlanningMarketContextSection;
  primaryPlanning: ScenarioPlanningLeg | null;
  alternativePlanning: ScenarioPlanningLeg | null;
  candidatePlanningReference: CandidatePlanningReference;
  structuralPriceReferences: readonly StructuralPriceReference[];
  potentialReactionReferences: readonly PotentialReactionReference[];
  riskReward: RiskRewardSection;
  planningStatus: TradePlanningStatus;
  reassessment: TradePlanningReassessment;
  limitations: readonly string[];
  researchFlags: readonly string[];
  unresolved: readonly { code: string; message: string }[];
}

export interface BuildMarketStructureTradePlanningContextInput {
  decisionContext: MarketStructureDecisionContext;
  contextTransition?: MarketStructureContextTransition | null;
  scenarioInterpretation?: MarketStructureScenarioInterpretationContext | null;
  marketLocation?: MarketStructureMarketLocationContext | null;
  structureSurface?: MarketStructureDescriptiveConfluenceSurfaceContext | null;
  evaluationPrice?: number | null;
}
