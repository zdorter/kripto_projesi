import type { MarketStructureStructuralAlertCandidateContext } from "./market-structure-structural-alert-candidate-context-types";
import type { AlertReasonCode } from "./market-structure-structural-alert-candidate-context-types";
import type { StructuralReviewTarget } from "./market-structure-structural-review-context-types";

export const MARKET_STRUCTURE_STRUCTURAL_NOTIFICATION_CONTEXT_SCHEMA_VERSION = "1.0" as const;

export const MARKET_STRUCTURE_STRUCTURAL_NOTIFICATION_CONTEXT_RULE_ID =
  "MARKET_STRUCTURE_STRUCTURAL_NOTIFICATION_CONTEXT_DESCRIPTIVE_V1" as const;

export type NotificationChannel = "TELEGRAM";

export type StructuralNotificationState =
  | "NOT_AVAILABLE"
  | "NOTIFICATION_READY"
  | "NOTIFICATION_SUPPRESSED"
  | "NOTIFICATION_SENT"
  | "NOTIFICATION_FAILED"
  | "CONTEXT_UNRESOLVED";

export type StructuralNotificationType =
  | "STRUCTURAL_REVIEW"
  | "PRIMARY_CONTEXT_CHANGE"
  | "COUNTER_CONTEXT_CHANGE"
  | "STRUCTURAL_CONDITION_CHANGE"
  | "INVALIDATION_CONTEXT_CHANGE"
  | "LOCATION_CONTEXT_CHANGE"
  | "PLANNING_CONTEXT_CHANGE"
  | "MTF_CONTEXT_CHANGE"
  | "REASSESSMENT_REQUIRED";

export type NotificationDeliveryStatus = "READY" | "NOT_ATTEMPTED" | "SENT" | "FAILED";

export interface NotificationHistoryEntry {
  fingerprint: string;
  symbol: string | null;
  timestamp: number | null;
  notificationType: StructuralNotificationType;
  state: StructuralNotificationState;
}

export interface StructuralNotificationPayload {
  channel: NotificationChannel;
  notificationType: StructuralNotificationType;
  symbol: string | null;
  evaluationTimestamp: number | null;
  evaluationBarIndex: number | null;
  evaluationPrice: number | null;
  title: string;
  summary: string;
  message: string;
  reasons: readonly string[];
  reasonCodes: readonly AlertReasonCode[];
  reviewTargets: readonly string[];
  fingerprint: string;
  priority: string;
  applicationUrl: string | null;
}

export interface NotificationDeliveryView {
  status: NotificationDeliveryStatus;
  provider: NotificationChannel | null;
  messageId: string | null;
  errorCode: string | null;
  errorCategory: string | null;
}

export interface StructuralNotificationContent {
  symbol: string | null;
  evaluationTimestamp: number | null;
  evaluationBarIndex: number | null;
  evaluationPrice: number | null;
  htfTimeframeId: string | null;
  ltfTimeframeId: string | null;
  htfTrend: string | null;
  ltfTrend: string | null;
  primaryScenarioFamily: string | null;
  alternativeScenarioFamily: string | null;
  marketLocation: string | null;
  transitionState: string | null;
  planningSide: string | null;
  reviewState: string | null;
  alertState: string | null;
  priority: string | null;
  whatChanged: readonly string[];
  whyReview: readonly string[];
}

export interface MarketStructureStructuralNotificationContext {
  schemaVersion: typeof MARKET_STRUCTURE_STRUCTURAL_NOTIFICATION_CONTEXT_SCHEMA_VERSION;
  ruleId: typeof MARKET_STRUCTURE_STRUCTURAL_NOTIFICATION_CONTEXT_RULE_ID;
  channel: NotificationChannel;
  notificationState: StructuralNotificationState;
  notificationType: StructuralNotificationType;
  notificationSummary: string;
  notificationMessage: string;
  payload: StructuralNotificationPayload;
  content: StructuralNotificationContent;
  delivery: NotificationDeliveryView;
  fingerprint: string;
  deduplicationSuppressed: boolean;
  suppressionReason: string | null;
  limitations: readonly string[];
  researchFlags: readonly string[];
  unresolved: readonly { code: string; message: string }[];
}

export interface TelegramDeliveryResult {
  status: "SENT" | "FAILED";
  provider: "TELEGRAM";
  messageId?: string | null;
  errorCode?: string | null;
  errorCategory?:
    | "NOT_CONFIGURED"
    | "INVALID_CONFIGURATION"
    | "NETWORK_ERROR"
    | "TELEGRAM_API_ERROR"
    | "RATE_LIMITED"
    | "TIMEOUT"
    | "UNKNOWN_ERROR"
    | null;
}

export interface BuildMarketStructureStructuralNotificationContextInput {
  alertCandidate: MarketStructureStructuralAlertCandidateContext;
  previousNotificationContext?: MarketStructureStructuralNotificationContext | null;
  notificationHistory?: readonly NotificationHistoryEntry[];
  symbol?: string | null;
  channel?: NotificationChannel;
  applicationUrl?: string | null;
  /** Set only after transport completes; builder never fabricates SENT. */
  telegramDeliveryResult?: TelegramDeliveryResult | null;
}
