import type { MarketStructureStructuralAlertCandidateContext } from "../wave/market-structure/market-structure-structural-alert-candidate-context-types";
import type { MarketStructureUiStructuralAlertCandidateContextPanel } from "./market-structure-ui-structural-alert-candidate-context-types";

const DISCLAIMER =
  "STRUCTURAL ALERT CANDIDATE ONLY · REVIEW REQUIRED · NO TRADING SIGNAL · NO PREDICTION · NO AUTOMATED TRADE";

const IMPORTANT =
  "Alert candidate indicates a descriptive structural change worth opening the app to review. It is not a trade signal.";

function label(s: string | null | undefined): string {
  return s ? s.replace(/_/g, " ") : "—";
}

export function presentStructuralAlertCandidateContextPanel(
  ctx: MarketStructureStructuralAlertCandidateContext | null
): MarketStructureUiStructuralAlertCandidateContextPanel {
  if (!ctx) {
    return {
      disclaimer: DISCLAIMER,
      researchBanner: "STRUCTURAL ALERT CANDIDATE",
      state: "—",
      isCandidate: false,
      priority: "—",
      alertType: "—",
      summary: "—",
      whyLines: [],
      whatChanged: [],
      reviewTargets: [],
      currentHtf: "—",
      currentLtf: "—",
      currentPrimary: "—",
      currentAlternative: "—",
      planningSide: "—",
      planningStatus: "—",
      structuralCondition: "—",
      fingerprint: "—",
      suppressed: false,
      suppressionReason: "—",
      notificationTitle: "—",
      importantNote: IMPORTANT,
    };
  }

  const c = ctx.currentContext;
  return {
    disclaimer: DISCLAIMER,
    researchBanner: "STRUCTURAL ALERT CANDIDATE",
    state: label(ctx.alertCandidate.state),
    isCandidate: ctx.alertCandidate.isCandidate,
    priority: label(ctx.alertCandidate.priority),
    alertType: label(ctx.alertCandidate.alertType),
    summary: ctx.notificationContext.summary,
    whyLines: ctx.reasons.map((r) => r.description),
    whatChanged: ctx.changes.map((ch) => ({
      field: ch.field,
      previous: label(ch.previous),
      current: label(ch.current),
    })),
    reviewTargets: ctx.reviewTargets.map((t) => label(t)),
    currentHtf: `${label(c.htfTimeframeId)} · ${label(c.htfTrend)}`,
    currentLtf: `${label(c.ltfTimeframeId)} · ${label(c.ltfTrend)}`,
    currentPrimary: label(c.primaryScenarioFamily),
    currentAlternative: label(c.alternativeScenarioFamily),
    planningSide: label(ctx.planningContext.planningSide),
    planningStatus: label(ctx.planningContext.planningStatus),
    structuralCondition: label(ctx.planningContext.structuralConditionStatus),
    fingerprint: ctx.deduplication.fingerprint || "—",
    suppressed: ctx.deduplication.suppressed,
    suppressionReason: ctx.deduplication.suppressionReason ?? "—",
    notificationTitle: ctx.notificationContext.title,
    importantNote: IMPORTANT,
  };
}
