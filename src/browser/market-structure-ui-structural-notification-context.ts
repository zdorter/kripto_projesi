import type { MarketStructureStructuralNotificationContext } from "../wave/market-structure/market-structure-structural-notification-context-types";
import type { MarketStructureUiStructuralNotificationContextPanel } from "./market-structure-ui-structural-notification-context-types";

const DISCLAIMER =
  "RESEARCH ONLY · NO TRADING SIGNAL · NO PREDICTION · NO AUTOMATED TRADE · Telegram secrets are not available in the browser bundle.";

const IMPORTANT =
  "Notification content is review-only. Delivery requires a server-side transport with environment-configured Telegram credentials.";

function label(s: string | null | undefined): string {
  return s ? s.replace(/_/g, " ") : "—";
}

export function presentStructuralNotificationContextPanel(
  ctx: MarketStructureStructuralNotificationContext | null
): MarketStructureUiStructuralNotificationContextPanel {
  if (!ctx) {
    return {
      disclaimer: DISCLAIMER,
      researchBanner: "STRUCTURAL NOTIFICATION",
      state: "—",
      channel: "—",
      notificationType: "—",
      priority: "—",
      summary: "—",
      primaryReason: "—",
      messagePreview: "—",
      fingerprint: "—",
      deliveryStatus: "—",
      telegramConfigured: "NOT CONFIGURED",
      suppressed: false,
      suppressionReason: "—",
      importantNote: IMPORTANT,
    };
  }

  const preview =
    ctx.notificationMessage.length > 1200
      ? `${ctx.notificationMessage.slice(0, 1200)}…`
      : ctx.notificationMessage;

  return {
    disclaimer: DISCLAIMER,
    researchBanner: "STRUCTURAL NOTIFICATION",
    state: label(ctx.notificationState),
    channel: label(ctx.channel),
    notificationType: label(ctx.notificationType),
    priority: label(ctx.content.priority),
    summary: ctx.notificationSummary,
    primaryReason: ctx.payload.reasonCodes[0] ? label(ctx.payload.reasonCodes[0]) : "—",
    messagePreview: preview,
    fingerprint: ctx.fingerprint || "—",
    deliveryStatus: label(ctx.delivery.status),
    telegramConfigured: "NOT CONFIGURED",
    suppressed: ctx.deduplicationSuppressed,
    suppressionReason: ctx.suppressionReason ?? "—",
    importantNote: IMPORTANT,
  };
}
