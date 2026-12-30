import type {
  ScenarioInterpretationFamily,
  ScenarioInterpretationStatus,
  ScenarioRequiredTransitionCode,
  ScenarioStructuralInvalidationReference,
} from "./market-structure-scenario-interpretation-types";
import type { TrendDirection } from "../types";
import type {
  MtfLiquidityLifecycleAlignment,
  MtfLiquiditySideAlignment,
} from "./market-structure-mtf-liquidity-alignment-types";
import type { MtfStructureStateAlignment } from "./market-structure-mtf-structure-alignment-types";
import type { MarketStructureScenarioInterpretationContext } from "./market-structure-scenario-interpretation-types";

export const MARKET_STRUCTURE_SCENARIO_TIMELINE_SCHEMA_VERSION = "1.0" as const;

export const MARKET_STRUCTURE_SCENARIO_TIMELINE_RULE_ID =
  "MARKET_STRUCTURE_SCENARIO_TIMELINE_DESCRIPTIVE_V1" as const;

export type ScenarioTimelineChangeCode =
  | "INITIAL_SNAPSHOT"
  | "PRIMARY_CHANGED"
  | "PRIMARY_STATUS_CHANGED"
  | "ALTERNATIVE_CHANGED"
  | "ALTERNATIVE_STATUS_CHANGED"
  | "ALTERNATIVE_ADDED"
  | "ALTERNATIVE_REMOVED"
  | "HTF_TREND_CHANGED"
  | "LTF_TREND_CHANGED"
  | "REQUIRED_TRANSITION_CHANGED"
  | "INVALIDATION_CHANGED"
  | "EVIDENCE_ADDED"
  | "EVIDENCE_REMOVED"
  | "MTF_ALIGNMENT_CHANGED"
  | "LIQUIDITY_CONTEXT_CHANGED"
  | "UNRESOLVED_CHANGED";

export interface ScenarioTimelineLiquiditySnapshot {
  bslCandidateCount: number;
  sslCandidateCount: number;
  sweepCount: number;
  takenCount: number;
  reclaimCount: number;
  observedInteractionFamilies: readonly string[];
  descriptiveNote: string;
}

export interface ScenarioTimelineSnapshotV1 {
  schemaVersion: typeof MARKET_STRUCTURE_SCENARIO_TIMELINE_SCHEMA_VERSION;
  evaluationBarIndex: number;
  evaluationTimestamp: number | null;
  htfTimeframeId: string;
  ltfTimeframeId: string;
  htfTrend: TrendDirection | null;
  ltfTrend: TrendDirection | null;
  primaryFamily: ScenarioInterpretationFamily | null;
  primaryStatus: ScenarioInterpretationStatus | null;
  alternativeFamily: ScenarioInterpretationFamily | null;
  alternativeStatus: ScenarioInterpretationStatus | null;
  globalObservedEvidence: readonly string[];
  primaryObservedEvidence: readonly string[];
  alternativeObservedEvidence: readonly string[];
  requiredTransitions: readonly ScenarioRequiredTransitionCode[];
  structuralInvalidation: ScenarioStructuralInvalidationReference | null;
  liquidityContext: ScenarioTimelineLiquiditySnapshot | null;
  mtfStructureAlignment: MtfStructureStateAlignment | null;
  mtfLiquiditySideAlignment: MtfLiquiditySideAlignment | null;
  mtfLiquidityLifecycleAlignment: MtfLiquidityLifecycleAlignment | null;
  unresolved: readonly { code: string; message: string }[];
}

export interface ScenarioTimelineSnapshotDiffV1 {
  fromEvaluationBarIndex: number | null;
  toEvaluationBarIndex: number;
  changeCodes: readonly ScenarioTimelineChangeCode[];
  evidenceAdded: readonly string[];
  evidenceRemoved: readonly string[];
  unresolvedAdded: readonly string[];
  unresolvedRemoved: readonly string[];
  whatChangedLines: readonly string[];
  whyChangedLines: readonly string[];
}

export interface ScenarioTimelineEntryV1 {
  snapshot: ScenarioTimelineSnapshotV1;
  diffFromPrevious: ScenarioTimelineSnapshotDiffV1 | null;
}

export interface ScenarioTimelineReadModelV1 {
  schemaVersion: typeof MARKET_STRUCTURE_SCENARIO_TIMELINE_SCHEMA_VERSION;
  ruleId: typeof MARKET_STRUCTURE_SCENARIO_TIMELINE_RULE_ID;
  entries: readonly ScenarioTimelineEntryV1[];
  current: ScenarioTimelineSnapshotV1 | null;
  previous: ScenarioTimelineSnapshotV1 | null;
  limitations: readonly string[];
  researchFlags: readonly string[];
}

export interface ProjectScenarioTimelineSnapshotInput {
  interpretation: MarketStructureScenarioInterpretationContext;
  evaluationBarIndex: number;
}

export interface BuildScenarioTimelineReadModelInput {
  snapshots: readonly ScenarioTimelineSnapshotV1[];
}
