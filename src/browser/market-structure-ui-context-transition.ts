import type { MarketStructureContextTransition } from "../wave/market-structure/market-structure-context-transition-types";
import type { MarketStructureUiContextTransitionPanel } from "./market-structure-ui-context-transition-types";

const DISCLAIMER =
  "RESEARCH ONLY · Descriptive structure context · No trading signal · No prediction · No entry/exit.";

function label(s: string | null | undefined): string {
  return s ? s.replace(/_/g, " ") : "—";
}

export function presentContextTransitionPanel(
  ctx: MarketStructureContextTransition | null
): MarketStructureUiContextTransitionPanel {
  if (!ctx) {
    return {
      disclaimer: DISCLAIMER,
      researchBanner: "STRUCTURAL CONTEXT TRANSITION",
      state: "—",
      previousPrimary: "—",
      currentPrimary: "—",
      previousHtfTrend: "—",
      currentHtfTrend: "—",
      previousLtfTrend: "—",
      currentLtfTrend: "—",
      transitionDetected: false,
      transitionCategory: "—",
      whatChanged: [],
      whyChanged: [],
      observations: [],
      primaryFamily: "—",
      primaryStatus: "—",
      alternativeFamily: "—",
      alternativeStatus: "—",
      alternativeObserved: false,
      reassessmentRequired: false,
      reassessmentReason: "—",
      marketLocationPrevious: "—",
      marketLocationCurrent: "—",
      locationChanged: false,
      timelineAvailable: false,
      timelineChangeCodes: [],
    };
  }

  const prev = ctx.previousContext;
  const curr = ctx.currentContext;

  return {
    disclaimer: DISCLAIMER,
    researchBanner: "STRUCTURAL CONTEXT TRANSITION",
    state: label(ctx.state),
    previousPrimary: label(prev?.primaryFamily),
    currentPrimary: label(curr.primaryFamily),
    previousHtfTrend: label(prev?.htfTrend),
    currentHtfTrend: label(curr.htfTrend),
    previousLtfTrend: label(prev?.ltfTrend),
    currentLtfTrend: label(curr.ltfTrend),
    transitionDetected: ctx.transition.detected,
    transitionCategory: label(ctx.transition.category),
    whatChanged: [...ctx.transition.changes],
    whyChanged: [...ctx.transition.reasons],
    observations: [...ctx.transition.observations],
    primaryFamily: label(curr.primaryFamily),
    primaryStatus: label(curr.primaryStatus),
    alternativeFamily: label(curr.alternativeFamily),
    alternativeStatus: label(curr.alternativeStatus),
    alternativeObserved: ctx.alternative.observed,
    reassessmentRequired: ctx.reassessment.required,
    reassessmentReason: ctx.reassessment.reason,
    marketLocationPrevious: ctx.structuralContext.previousMarketLocation ?? "—",
    marketLocationCurrent: ctx.structuralContext.marketLocation ?? "—",
    locationChanged: ctx.structuralContext.locationChanged,
    timelineAvailable: ctx.timeline.available,
    timelineChangeCodes: ctx.timeline.changeCodes.map((c) => c.replace(/_/g, " ")),
  };
}
