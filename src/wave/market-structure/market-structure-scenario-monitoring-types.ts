import type { MarketStructureScenarioInterpretationContext } from "./market-structure-scenario-interpretation-types";

export const MARKET_STRUCTURE_SCENARIO_MONITORING_SCHEMA_VERSION = "1.0" as const;

export const MARKET_STRUCTURE_SCENARIO_MONITORING_RULE_ID =
  "MARKET_STRUCTURE_SCENARIO_MONITORING_DESCRIPTIVE_V1" as const;

export type ScenarioMonitoringTransitionRole =
  | "PRIMARY"
  | "ALTERNATIVE"
  | "BOTH"
  | "GLOBAL";

export type ScenarioMonitoringTransitionCode =
  | "HTF_TREND_CHANGED"
  | "LTF_TREND_CHANGED"
  | "PRIMARY_FAMILY_CHANGED"
  | "ALTERNATIVE_FAMILY_CHANGED"
  | "ALTERNATIVE_ADDED"
  | "ALTERNATIVE_REMOVED"
  | "PRIMARY_STATUS_WAITING_TO_ACTIVE"
  | "PRIMARY_STATUS_ACTIVE_TO_WAITING"
  | "PRIMARY_STATUS_CHANGED"
  | "ALTERNATIVE_STATUS_WAITING_TO_ACTIVE"
  | "ALTERNATIVE_STATUS_ACTIVE_TO_WAITING"
  | "ALTERNATIVE_STATUS_CHANGED"
  | "REQUIRED_TRANSITION_OBSERVED"
  | "INVALIDATION_REFERENCE_CHANGED"
  | "MTF_STRUCTURE_ALIGNMENT_CHANGED"
  | "MTF_LIQUIDITY_SIDE_ALIGNMENT_CHANGED"
  | "MTF_LIQUIDITY_LIFECYCLE_ALIGNMENT_CHANGED"
  | "EVIDENCE_CHANGED"
  | "UNRESOLVED_INCREASED"
  | "GLOBAL_SNAPSHOT_CHANGED";

export interface ScenarioInterpretationSnapshot {
  schemaVersion: typeof MARKET_STRUCTURE_SCENARIO_MONITORING_SCHEMA_VERSION;
  evaluationBarIndex: number;
  evaluationTimestamp: number | null;
  symbol: string | null;
  htfTimeframeId: string;
  ltfTimeframeId: string;
  interpretation: MarketStructureScenarioInterpretationContext;
  snapshotFingerprint: string;
}

export interface ScenarioMonitoringTransition {
  fromEvaluationBarIndex: number;
  toEvaluationBarIndex: number;
  fromFingerprint: string;
  toFingerprint: string;
  role: ScenarioMonitoringTransitionRole;
  transitionCodes: readonly ScenarioMonitoringTransitionCode[];
  observedChanges: readonly string[];
  descriptiveNote: string;
}

export interface ScenarioMonitoringTimeline {
  schemaVersion: typeof MARKET_STRUCTURE_SCENARIO_MONITORING_SCHEMA_VERSION;
  ruleId: typeof MARKET_STRUCTURE_SCENARIO_MONITORING_RULE_ID;
  symbol: string | null;
  htfTimeframeId: string;
  ltfTimeframeId: string;
  snapshots: readonly ScenarioInterpretationSnapshot[];
  transitions: readonly ScenarioMonitoringTransition[];
  limitations: readonly string[];
  unresolved: readonly { code: string; message: string }[];
  researchFlags: readonly string[];
}

export interface BuildScenarioInterpretationSnapshotInput {
  interpretation: MarketStructureScenarioInterpretationContext;
  evaluationBarIndex: number;
  symbol?: string | null;
}

export interface BuildScenarioMonitoringTimelineFromSnapshotsInput {
  snapshots: readonly ScenarioInterpretationSnapshot[];
  symbol?: string | null;
}
