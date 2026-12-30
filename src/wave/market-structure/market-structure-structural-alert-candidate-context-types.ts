import type { MarketStructureContextTransition } from "./market-structure-context-transition-types";
import type { MarketStructureDecisionContext } from "./market-structure-decision-context-types";
import type { MarketStructureStructuralReviewContext } from "./market-structure-structural-review-context-types";
import type { StructuralReviewTarget } from "./market-structure-structural-review-context-types";
import type { MarketStructureTradePlanningContext } from "./market-structure-trade-planning-context-types";
import type { ScenarioTimelineSnapshotV1 } from "./market-structure-scenario-timeline-types";
import type { TrendDirection } from "../types";

export const MARKET_STRUCTURE_STRUCTURAL_ALERT_CANDIDATE_CONTEXT_SCHEMA_VERSION = "1.0" as const;

export const MARKET_STRUCTURE_STRUCTURAL_ALERT_CANDIDATE_CONTEXT_RULE_ID =
  "MARKET_STRUCTURE_STRUCTURAL_ALERT_CANDIDATE_CONTEXT_DESCRIPTIVE_V1" as const;

export type AlertCandidateState =
  | "INITIAL"
  | "NO_CANDIDATE"
  | "CANDIDATE"
  | "CANDIDATE_UPDATED"
  | "CANDIDATE_SUPPRESSED"
  | "CONTEXT_UNRESOLVED";

export type AlertCandidatePriority = "NONE" | "NORMAL" | "IMPORTANT";

export type AlertType =
  | "STRUCTURAL_CONTEXT_CHANGE"
  | "COUNTER_CONTEXT_CHANGE"
  | "STRUCTURAL_CONDITION_CHANGE"
  | "INVALIDATION_CONTEXT_CHANGE"
  | "LOCATION_CONTEXT_CHANGE"
  | "PLANNING_CONTEXT_CHANGE"
  | "MTF_CONTEXT_CHANGE";

export type AlertReasonCode =
  | "PRIMARY_CONTEXT_CHANGED"
  | "COUNTER_CONTEXT_OBSERVED"
  | "STRUCTURAL_CONDITION_OBSERVED"
  | "INVALIDATION_CONTEXT_CHANGED"
  | "LOCATION_CONTEXT_CHANGED"
  | "PLANNING_REFERENCE_CHANGED"
  | "HTF_CONTEXT_CHANGED"
  | "LTF_CONTEXT_CHANGED"
  | "MTF_ALIGNMENT_CHANGED"
  | "REASSESSMENT_REQUIRED"
  | "LIQUIDITY_CONTEXT_CHANGE";

export interface AlertReason {
  code: AlertReasonCode;
  label: string;
  description: string;
}

export interface AlertContextSnapshot {
  symbol: string | null;
  evaluationTimestamp: number | null;
  evaluationBarIndex: number | null;
  evaluationPrice: number | null;
  htfTimeframeId: string | null;
  ltfTimeframeId: string | null;
  htfTrend: TrendDirection | null;
  ltfTrend: TrendDirection | null;
  primaryScenarioFamily: string | null;
  primaryScenarioStatus: string | null;
  alternativeScenarioFamily: string | null;
  alternativeScenarioStatus: string | null;
  marketLocation: string | null;
  contextTransitionState: string | null;
  planningSide: string | null;
  structuralConditionStatus: string | null;
  reviewState: string | null;
}

export interface AlertChangeLine {
  field: string;
  previous: string | null;
  current: string | null;
}

export interface AlertCandidateTrigger {
  isCandidate: boolean;
  state: AlertCandidateState;
  priority: AlertCandidatePriority;
  alertType: AlertType | null;
}

export interface AlertDeduplication {
  fingerprint: string;
  suppressed: boolean;
  suppressionReason: string | null;
  lifecycle: "NEW" | "CANDIDATE" | "SUPPRESSED";
}

export interface AlertNotificationContext {
  title: string;
  summary: string;
  reasons: readonly string[];
  reviewTargets: readonly string[];
}

export interface AlertNotificationPayload {
  channel: "STRUCTURAL_REVIEW";
  symbol: string | null;
  timestamp: number | null;
  evaluationPrice: number | null;
  title: string;
  summary: string;
  reasons: readonly string[];
  reviewTargets: readonly string[];
  fingerprint: string;
}

export interface AlertPlanningContextView {
  planningSide: string | null;
  structuralConditionLabel: string | null;
  structuralConditionStatus: string | null;
  invalidationStatus: string | null;
  planningStatus: string | null;
}

export interface MarketStructureStructuralAlertCandidateContext {
  schemaVersion: typeof MARKET_STRUCTURE_STRUCTURAL_ALERT_CANDIDATE_CONTEXT_SCHEMA_VERSION;
  ruleId: typeof MARKET_STRUCTURE_STRUCTURAL_ALERT_CANDIDATE_CONTEXT_RULE_ID;
  alertCandidate: AlertCandidateTrigger;
  trigger: AlertCandidateTrigger;
  currentContext: AlertContextSnapshot;
  previousContext: AlertContextSnapshot | null;
  changes: readonly AlertChangeLine[];
  reasons: readonly AlertReason[];
  reviewTargets: readonly StructuralReviewTarget[];
  planningContext: AlertPlanningContextView;
  deduplication: AlertDeduplication;
  notificationContext: AlertNotificationContext;
  notificationPayload: AlertNotificationPayload;
  limitations: readonly string[];
  researchFlags: readonly string[];
  unresolved: readonly { code: string; message: string }[];
}

export interface BuildMarketStructureStructuralAlertCandidateContextInput {
  currentReviewContext: MarketStructureStructuralReviewContext;
  previousReviewContext?: MarketStructureStructuralReviewContext | null;
  currentDecisionContext?: MarketStructureDecisionContext | null;
  previousDecisionContext?: MarketStructureDecisionContext | null;
  currentContextTransition?: MarketStructureContextTransition | null;
  previousContextTransition?: MarketStructureContextTransition | null;
  currentTradePlanningContext?: MarketStructureTradePlanningContext | null;
  previousTradePlanningContext?: MarketStructureTradePlanningContext | null;
  currentTimelineSnapshot?: ScenarioTimelineSnapshotV1 | null;
  previousTimelineSnapshot?: ScenarioTimelineSnapshotV1 | null;
  evaluationPrice?: number | null;
  /** Presenter passthrough for fingerprint / messaging (compose-only module). */
  symbol?: string | null;
  /** Last emitted candidate fingerprint from presenter session (no module-global state). */
  previousAlertFingerprint?: string | null;
}
