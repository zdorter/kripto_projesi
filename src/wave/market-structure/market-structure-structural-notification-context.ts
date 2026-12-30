import type { AlertReasonCode } from "./market-structure-structural-alert-candidate-context-types";
import type {
  BuildMarketStructureStructuralNotificationContextInput,
  MarketStructureStructuralNotificationContext,
  NotificationHistoryEntry,
  StructuralNotificationState,
  StructuralNotificationType,
} from "./market-structure-structural-notification-context-types";
import {
  MARKET_STRUCTURE_STRUCTURAL_NOTIFICATION_CONTEXT_RULE_ID,
  MARKET_STRUCTURE_STRUCTURAL_NOTIFICATION_CONTEXT_SCHEMA_VERSION,
} from "./market-structure-structural-notification-context-types";
import {
  assertNoForbiddenStructuralNotificationContextKeys,
  assertNoForbiddenStructuralNotificationContextTokens,
} from "./market-structure-structural-notification-context-forbidden";

const FOOTER =
  "RESEARCH ONLY\nNO TRADING SIGNAL\nNO PREDICTION\nNO AUTOMATED TRADE";

function mapReasonToNotificationType(code: AlertReasonCode): StructuralNotificationType {
  switch (code) {
    case "PRIMARY_CONTEXT_CHANGED":
      return "PRIMARY_CONTEXT_CHANGE";
    case "COUNTER_CONTEXT_OBSERVED":
      return "COUNTER_CONTEXT_CHANGE";
    case "STRUCTURAL_CONDITION_OBSERVED":
      return "STRUCTURAL_CONDITION_CHANGE";
    case "INVALIDATION_CONTEXT_CHANGED":
      return "INVALIDATION_CONTEXT_CHANGE";
    case "LOCATION_CONTEXT_CHANGED":
      return "LOCATION_CONTEXT_CHANGE";
    case "PLANNING_REFERENCE_CHANGED":
      return "PLANNING_CONTEXT_CHANGE";
    case "MTF_ALIGNMENT_CHANGED":
      return "MTF_CONTEXT_CHANGE";
    case "REASSESSMENT_REQUIRED":
      return "REASSESSMENT_REQUIRED";
    default:
      return "STRUCTURAL_REVIEW";
  }
}

function pickNotificationType(reasonCodes: readonly AlertReasonCode[]): StructuralNotificationType {
  const priority: StructuralNotificationType[] = [
    "PRIMARY_CONTEXT_CHANGE",
    "COUNTER_CONTEXT_CHANGE",
    "STRUCTURAL_CONDITION_CHANGE",
    "INVALIDATION_CONTEXT_CHANGE",
    "REASSESSMENT_REQUIRED",
    "LOCATION_CONTEXT_CHANGE",
    "PLANNING_CONTEXT_CHANGE",
    "MTF_CONTEXT_CHANGE",
    "STRUCTURAL_REVIEW",
  ];
  const mapped = reasonCodes.map(mapReasonToNotificationType);
  for (const p of priority) {
    if (mapped.includes(p)) {
      return p;
    }
  }
  return "STRUCTURAL_REVIEW";
}

function fmtTrend(t: string | null): string {
  return t ? t.replace(/_/g, " ") : "UNRESOLVED";
}

function fmtPrice(n: number | null): string {
  if (n == null || !Number.isFinite(n)) {
    return "—";
  }
  return n.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function fmtTimestamp(ms: number | null): string {
  if (ms == null) {
    return "—";
  }
  return new Date(ms).toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC");
}

function historyHasFingerprint(
  history: readonly NotificationHistoryEntry[],
  symbol: string | null,
  fingerprint: string
): boolean {
  return history.some(
    (h) => h.fingerprint === fingerprint && (h.symbol ?? null) === (symbol ?? null)
  );
}

function buildSummary(symbol: string | null, alertSummary: string): string {
  const sym = symbol ?? "Symbol";
  if (alertSummary.includes(sym)) {
    return alertSummary;
  }
  return `${sym}: ${alertSummary.replace(/^[A-Z]+:\s*/i, "")}`;
}

function buildDetailedMessage(
  symbol: string | null,
  alert: BuildMarketStructureStructuralNotificationContextInput["alertCandidate"],
  whyLines: readonly string[],
  applicationUrl: string | null
): string {
  const c = alert.currentContext;
  const sym = symbol ?? c.symbol ?? "SYMBOL";
  const lines: string[] = [
    "STRUCTURAL REVIEW CANDIDATE",
    "",
    `${sym} · ${c.ltfTimeframeId ?? "LTF"} / ${c.htfTimeframeId ?? "HTF"}`,
    "",
    "Primary:",
    fmtTrend(c.primaryScenarioFamily),
    "",
    "Alternative:",
    fmtTrend(c.alternativeScenarioFamily),
    "",
    "HTF:",
    fmtTrend(c.htfTrend),
    "",
    "LTF:",
    fmtTrend(c.ltfTrend),
    "",
    "Structural context:",
    fmtTrend(c.contextTransitionState ?? c.structuralConditionStatus),
    "",
    "Why review:",
    ...whyLines.map((w) => w.trim()).filter(Boolean),
    "",
    "What changed:",
    ...(alert.changes.length
      ? alert.changes.map((ch) => `${ch.field}: ${fmtTrend(ch.previous)} → ${fmtTrend(ch.current)}`)
      : alert.notificationContext.reasons),
    "",
    "Review:",
    ...alert.reviewTargets.map((t) => `- ${t.replace(/_/g, " ")}`),
    "",
    "Evaluation:",
    c.evaluationBarIndex != null ? `E=${c.evaluationBarIndex}` : fmtTimestamp(c.evaluationTimestamp),
    "",
    "Price:",
    fmtPrice(c.evaluationPrice),
    "",
    applicationUrl
      ? `Open the application and review the current context:\n${applicationUrl}`
      : "Open the application and review the current context.",
    "",
    FOOTER,
  ];
  return lines.join("\n");
}

function resolveBaseState(
  input: BuildMarketStructureStructuralNotificationContextInput
): {
  state: StructuralNotificationState;
  suppressed: boolean;
  suppressionReason: string | null;
  fingerprint: string;
} {
  const alert = input.alertCandidate;
  const fingerprint = alert.deduplication.fingerprint;
  const symbol = input.symbol ?? alert.currentContext.symbol ?? null;
  const history = input.notificationHistory ?? [];

  if (alert.unresolved.length > 0 || alert.alertCandidate.state === "CONTEXT_UNRESOLVED") {
    return {
      state: "CONTEXT_UNRESOLVED",
      suppressed: false,
      suppressionReason: null,
      fingerprint,
    };
  }

  if (
    alert.alertCandidate.state === "INITIAL" ||
    alert.alertCandidate.state === "NO_CANDIDATE" ||
    !alert.alertCandidate.isCandidate
  ) {
    return {
      state: "NOT_AVAILABLE",
      suppressed: false,
      suppressionReason: null,
      fingerprint,
    };
  }

  if (
    alert.alertCandidate.state === "CANDIDATE_SUPPRESSED" ||
    alert.deduplication.suppressed
  ) {
    return {
      state: "NOTIFICATION_SUPPRESSED",
      suppressed: true,
      suppressionReason:
        alert.deduplication.suppressionReason ??
        "Alert candidate was suppressed by structural fingerprint deduplication.",
      fingerprint,
    };
  }

  const prevFp = input.previousNotificationContext?.fingerprint ?? null;
  if (fingerprint && prevFp === fingerprint) {
    return {
      state: "NOTIFICATION_SUPPRESSED",
      suppressed: true,
      suppressionReason: "Same structural event fingerprint was already notified.",
      fingerprint,
    };
  }

  if (fingerprint && historyHasFingerprint(history, symbol, fingerprint)) {
    return {
      state: "NOTIFICATION_SUPPRESSED",
      suppressed: true,
      suppressionReason: "Notification history already contains this fingerprint for the symbol.",
      fingerprint,
    };
  }

  return {
    state: "NOTIFICATION_READY",
    suppressed: false,
    suppressionReason: null,
    fingerprint,
  };
}

export function buildMarketStructureStructuralNotificationContext(
  input: BuildMarketStructureStructuralNotificationContextInput
): MarketStructureStructuralNotificationContext {
  const researchFlags = [
    "STRUCTURAL_NOTIFICATION_ONLY",
    "NO_TRADING_SIGNAL",
    "NO_PREDICTION",
    "NO_AUTOMATED_TRADE",
  ];
  const limitations = [
    "Notification context is descriptive review-only. Telegram delivery requires a separate transport layer with secrets outside the browser bundle.",
  ];

  const alert = input.alertCandidate;
  const channel = input.channel ?? "TELEGRAM";
  const symbol = input.symbol ?? alert.currentContext.symbol ?? null;
  const reasonCodes = alert.reasons.map((r) => r.code);
  const notificationType = pickNotificationType(reasonCodes);
  const base = resolveBaseState(input);

  let notificationState = base.state;
  if (input.telegramDeliveryResult?.status === "SENT" && base.state === "NOTIFICATION_READY") {
    notificationState = "NOTIFICATION_SENT";
  } else if (input.telegramDeliveryResult?.status === "FAILED" && base.state === "NOTIFICATION_READY") {
    notificationState = "NOTIFICATION_FAILED";
  }

  const whyReview = alert.reasons.map((r) => r.description);
  const notificationSummary = buildSummary(symbol, alert.notificationContext.summary);
  const notificationMessage = buildDetailedMessage(
    symbol,
    alert,
    whyReview.length ? whyReview : alert.notificationContext.reasons,
    input.applicationUrl ?? null
  );

  const payload = {
    channel,
    notificationType,
    symbol,
    evaluationTimestamp: alert.currentContext.evaluationTimestamp,
    evaluationBarIndex: alert.currentContext.evaluationBarIndex,
    evaluationPrice: alert.currentContext.evaluationPrice,
    title: alert.notificationContext.title,
    summary: notificationSummary,
    message: notificationMessage,
    reasons: alert.reasons.map((r) => r.description),
    reasonCodes,
    reviewTargets: alert.reviewTargets.map((t) => t.replace(/_/g, " ")),
    fingerprint: base.fingerprint,
    priority: alert.alertCandidate.priority,
    applicationUrl: input.applicationUrl ?? null,
  };

  const delivery = {
    status:
      notificationState === "NOTIFICATION_SENT"
        ? ("SENT" as const)
        : notificationState === "NOTIFICATION_FAILED"
          ? ("FAILED" as const)
          : notificationState === "NOTIFICATION_READY"
            ? ("READY" as const)
            : ("NOT_ATTEMPTED" as const),
    provider: channel,
    messageId: input.telegramDeliveryResult?.messageId ?? null,
    errorCode: input.telegramDeliveryResult?.errorCode ?? null,
    errorCategory: input.telegramDeliveryResult?.errorCategory ?? null,
  };

  const content = {
    symbol,
    evaluationTimestamp: alert.currentContext.evaluationTimestamp,
    evaluationBarIndex: alert.currentContext.evaluationBarIndex,
    evaluationPrice: alert.currentContext.evaluationPrice,
    htfTimeframeId: alert.currentContext.htfTimeframeId,
    ltfTimeframeId: alert.currentContext.ltfTimeframeId,
    htfTrend: alert.currentContext.htfTrend,
    ltfTrend: alert.currentContext.ltfTrend,
    primaryScenarioFamily: alert.currentContext.primaryScenarioFamily,
    alternativeScenarioFamily: alert.currentContext.alternativeScenarioFamily,
    marketLocation: alert.currentContext.marketLocation,
    transitionState: alert.currentContext.contextTransitionState,
    planningSide: alert.planningContext.planningSide,
    reviewState: alert.currentContext.reviewState,
    alertState: alert.alertCandidate.state,
    priority: alert.alertCandidate.priority,
    whatChanged: alert.changes.map(
      (c) => `${c.field}: ${c.previous ?? "—"} → ${c.current ?? "—"}`
    ),
    whyReview,
  };

  const out: MarketStructureStructuralNotificationContext = {
    schemaVersion: MARKET_STRUCTURE_STRUCTURAL_NOTIFICATION_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_STRUCTURAL_NOTIFICATION_CONTEXT_RULE_ID,
    channel,
    notificationState,
    notificationType,
    notificationSummary,
    notificationMessage,
    payload,
    content,
    delivery,
    fingerprint: base.fingerprint,
    deduplicationSuppressed: base.suppressed,
    suppressionReason: base.suppressionReason,
    limitations,
    researchFlags,
    unresolved: alert.unresolved,
  };

  assertNoForbiddenStructuralNotificationContextKeys(out);
  assertNoForbiddenStructuralNotificationContextTokens(JSON.stringify(out));
  return out;
}
