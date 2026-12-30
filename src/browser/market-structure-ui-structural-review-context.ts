import type { MarketStructureStructuralReviewContext } from "../wave/market-structure/market-structure-structural-review-context-types";
import type { MarketStructureUiStructuralReviewContextPanel } from "./market-structure-ui-structural-review-context-types";

const DISCLAIMER =
  "RESEARCH / REVIEW CONTEXT ONLY · NO TRADING SIGNAL · NO PREDICTION · NO ENTRY / EXIT · NO AUTOMATED TRADE";

const IMPORTANT =
  "Review required describes descriptive structural change only. It is not a trade signal or entry instruction.";

function label(s: string | null | undefined): string {
  return s ? s.replace(/_/g, " ") : "—";
}

export function presentStructuralReviewContextPanel(
  ctx: MarketStructureStructuralReviewContext | null
): MarketStructureUiStructuralReviewContextPanel {
  if (!ctx) {
    return {
      disclaimer: DISCLAIMER,
      researchBanner: "STRUCTURAL REVIEW CONTEXT",
      state: "—",
      reviewRequired: false,
      reviewPriority: "—",
      htfTrend: "—",
      ltfTrend: "—",
      primaryScenario: "—",
      primaryStatus: "—",
      alternativeScenario: "—",
      alternativeStatus: "—",
      whyReview: [],
      whatChanged: [],
      reviewTargets: [],
      comparisonRows: [],
      previousHtf: "—",
      currentHtf: "—",
      previousLtf: "—",
      currentLtf: "—",
      previousPrimary: "—",
      currentPrimary: "—",
      previousLocation: "—",
      currentLocation: "—",
      previousCondition: "—",
      currentCondition: "—",
      reassessmentRequired: false,
      reassessmentReason: "—",
      timelineAvailable: false,
      reasons: [],
      importantNote: IMPORTANT,
    };
  }

  const ev = ctx.reviewEvent;
  const prev = ev.previous;
  const curr = ev.current;

  return {
    disclaimer: DISCLAIMER,
    researchBanner: "STRUCTURAL REVIEW CONTEXT",
    state: label(ev.state),
    reviewRequired: ev.required,
    reviewPriority: label(ev.priority),
    htfTrend: label(curr.htfTrend),
    ltfTrend: label(curr.ltfTrend),
    primaryScenario: label(ctx.primaryScenarioFamily),
    primaryStatus: label(ctx.primaryScenarioStatus),
    alternativeScenario: label(ctx.alternativeScenarioFamily),
    alternativeStatus: label(ctx.alternativeScenarioStatus),
    whyReview: [...ev.why],
    whatChanged: [...ev.whatChanged],
    reviewTargets: ev.reviewTargets.map((t) => label(t)),
    comparisonRows: ctx.comparison.map((r) => ({
      field: r.field,
      previous: label(r.previous),
      current: label(r.current),
    })),
    previousHtf: label(prev?.htfTrend),
    currentHtf: label(curr.htfTrend),
    previousLtf: label(prev?.ltfTrend),
    currentLtf: label(curr.ltfTrend),
    previousPrimary: label(prev?.primaryScenarioFamily),
    currentPrimary: label(curr.primaryScenarioFamily),
    previousLocation: label(prev?.marketLocation),
    currentLocation: label(curr.marketLocation),
    previousCondition: label(prev?.structuralConditionStatus),
    currentCondition: label(curr.structuralConditionStatus),
    reassessmentRequired: ctx.reassessmentRequired,
    reassessmentReason: ctx.reassessmentReason ?? "—",
    timelineAvailable: ctx.timelineAvailable,
    reasons: ev.reasons.map((r) => ({
      code: r.code,
      label: r.label,
      description: r.description,
    })),
    importantNote: IMPORTANT,
  };
}
