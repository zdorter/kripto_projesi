import type { MarketStructureDescriptiveConfluenceSurfaceContext } from "./market-structure-descriptive-confluence-surface-types";
import type { MarketStructureMarketLocationContext } from "./market-structure-market-location-types";
import type { MarketStructureScenarioInterpretationContext } from "./market-structure-scenario-interpretation-types";
import type { ScenarioTimelineReadModelV1 } from "./market-structure-scenario-timeline-types";
import type { TrendDirection } from "../types";
import type {
  MarketStructureScenarioInterpretation,
  ScenarioRequiredTransitionCode,
  ScenarioStructuralInvalidationReference,
} from "./market-structure-scenario-interpretation-types";

export const MARKET_STRUCTURE_DECISION_CONTEXT_SCHEMA_VERSION = "1.0" as const;

export const MARKET_STRUCTURE_DECISION_CONTEXT_RULE_ID =
  "MARKET_STRUCTURE_DECISION_CONTEXT_DESCRIPTIVE_V1" as const;

export type DecisionTimelineAvailability = "ACTIVE" | "NOT_AVAILABLE";

export interface DecisionMarketStateSection {
  htfTimeframeId: string;
  ltfTimeframeId: string;
  htfTrend: TrendDirection | null;
  ltfTrend: TrendDirection | null;
  structureAlignment: string | null;
  primaryScenarioFamily: string | null;
  primaryScenarioStatus: string | null;
  alternativeScenarioFamily: string | null;
  alternativeScenarioStatus: string | null;
  currentMarketLocationSummary: string | null;
}

export interface DecisionScenarioSection {
  present: boolean;
  scenario: MarketStructureScenarioInterpretation | null;
}

export interface DecisionContextChangeObservation {
  code: string;
  descriptiveLine: string;
}

export interface DecisionWhatWouldChangeSection {
  primaryRequiredTransitions: readonly ScenarioRequiredTransitionCode[];
  alternativeRequiredTransitions: readonly ScenarioRequiredTransitionCode[];
  contextChangeObservations: readonly DecisionContextChangeObservation[];
  structuralInvalidation: ScenarioStructuralInvalidationReference | null;
  watchLines: readonly string[];
}

export interface DecisionMarketLocationSection {
  availability: "ACTIVE" | "NOT_AVAILABLE";
  htfClassification: string | null;
  ltfClassification: string | null;
  locationComparison: string | null;
  locationComparisonNote: string | null;
  protectedReferenceSummary: readonly string[];
  confirmedSwingSummary: readonly string[];
}

export interface DecisionStructureSnapshotSection {
  availability: "ACTIVE" | "NOT_AVAILABLE";
  htfBosCount: number | null;
  htfChochCount: number | null;
  ltfBosCount: number | null;
  ltfChochCount: number | null;
  htfStructurePairCount: number | null;
  ltfStructurePairCount: number | null;
  htfProtectedHighCount: number | null;
  htfProtectedLowCount: number | null;
  ltfProtectedHighCount: number | null;
  ltfProtectedLowCount: number | null;
  ltfBslCount: number | null;
  ltfSslCount: number | null;
  ltfEqhCount: number | null;
  ltfEqlCount: number | null;
}

export interface DecisionLiquiditySection {
  availability: "ACTIVE" | "NOT_AVAILABLE";
  bslCandidateCount: number;
  sslCandidateCount: number;
  eqhObservationCount: number;
  eqlObservationCount: number;
  sweepCount: number;
  takenCount: number;
  reclaimCount: number;
  observedInteractionFamilies: readonly string[];
  descriptiveNote: string;
}

export interface DecisionTimelineSection {
  availability: DecisionTimelineAvailability;
  changeCodes: readonly string[];
  whatChanged: readonly string[];
  whyChanged: readonly string[];
  evidenceAdded: readonly string[];
  evidenceRemoved: readonly string[];
  previousPrimaryFamily: string | null;
  currentPrimaryFamily: string | null;
}

export interface DecisionSummarySection {
  headlineLines: readonly string[];
  currentStructuralContext: readonly string[];
  watchLines: readonly string[];
}

export interface MarketStructureDecisionContext {
  schemaVersion: typeof MARKET_STRUCTURE_DECISION_CONTEXT_SCHEMA_VERSION;
  ruleId: typeof MARKET_STRUCTURE_DECISION_CONTEXT_RULE_ID;
  marketState: DecisionMarketStateSection;
  primary: DecisionScenarioSection;
  alternative: DecisionScenarioSection;
  whatWouldChange: DecisionWhatWouldChangeSection;
  marketLocationSection: DecisionMarketLocationSection;
  structureSnapshot: DecisionStructureSnapshotSection;
  liquidity: DecisionLiquiditySection;
  timeline: DecisionTimelineSection;
  decisionSummary: DecisionSummarySection;
  limitations: readonly string[];
  researchFlags: readonly string[];
  unresolved: readonly { code: string; message: string }[];
}

export interface BuildMarketStructureDecisionContextInput {
  scenarioInterpretation: MarketStructureScenarioInterpretationContext;
  scenarioTimeline?: ScenarioTimelineReadModelV1 | null;
  marketLocation?: MarketStructureMarketLocationContext | null;
  structureSurface?: MarketStructureDescriptiveConfluenceSurfaceContext | null;
}
