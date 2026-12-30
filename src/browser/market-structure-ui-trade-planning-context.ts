import type { MarketStructureTradePlanningContext } from "../wave/market-structure/market-structure-trade-planning-context-types";
import type { MarketStructureUiTradePlanningContextPanel } from "./market-structure-ui-trade-planning-context-types";

const DISCLAIMER =
  "RESEARCH / PLANNING CONTEXT ONLY · No automated trade · No signal · No prediction · No guaranteed outcome.";

const IMPORTANT =
  "Planning references are descriptive structural references. They are not trading signals.";

function label(s: string | null | undefined): string {
  return s ? s.replace(/_/g, " ") : "—";
}

function fmtPrice(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 8 });
}

export function presentTradePlanningContextPanel(
  ctx: MarketStructureTradePlanningContext | null
): MarketStructureUiTradePlanningContextPanel {
  if (!ctx) {
    return {
      disclaimer: DISCLAIMER,
      researchBanner: "TRADE PLANNING CONTEXT",
      htfTrend: "—",
      ltfTrend: "—",
      primaryScenario: "—",
      alternativeScenario: "—",
      planningSide: "—",
      structuralCondition: "—",
      structuralConditionStatus: "—",
      invalidationSummary: "—",
      invalidationStatus: "—",
      invalidationCandidates: [],
      currentPrice: "—",
      planningReferenceKind: "—",
      structuralReferences: [],
      potentialReactions: [],
      riskDistance: "—",
      riskRewardRows: [],
      planningStatus: "—",
      reassessmentRequired: false,
      reassessmentReason: "—",
      alternativePlanningSide: "—",
      alternativeCondition: "—",
      importantNote: IMPORTANT,
    };
  }

  const p = ctx.primaryPlanning;
  const a = ctx.alternativePlanning;
  const inv = p?.structuralInvalidation;

  const invalidationCandidates =
    inv?.candidates.map(
      (c) => `${c.kind.replace(/_/g, " ")} @ ${fmtPrice(c.price)} · ${c.status.replace(/_/g, " ")}`
    ) ?? [];

  const structuralReferences = ctx.structuralPriceReferences.map(
    (r) => `${r.kind} @ ${fmtPrice(r.price)} (${r.source.replace("MSL-9F_", "")})`
  );

  const potentialReactions = ctx.potentialReactionReferences
    .filter((r) => r.price != null)
    .map((r) => `${r.kind} @ ${fmtPrice(r.price)} · ${r.descriptiveNote}`);

  const riskRewardRows = ctx.riskReward.rows.map(
    (r) =>
      `${r.targetKind} @ ${fmtPrice(r.targetPrice)} · risk ${fmtPrice(r.riskDistance)} · reward ${fmtPrice(r.rewardDistance)} · R:R ${r.ratio ?? "—"}`
  );

  return {
    disclaimer: DISCLAIMER,
    researchBanner: "TRADE PLANNING CONTEXT",
    htfTrend: label(ctx.marketContext.htfTrend),
    ltfTrend: label(ctx.marketContext.ltfTrend),
    primaryScenario: label(ctx.marketContext.primaryScenarioFamily),
    alternativeScenario: label(ctx.marketContext.alternativeScenarioFamily),
    planningSide: label(p?.planningSide),
    structuralCondition: p?.structuralCondition.descriptiveLabel ?? "—",
    structuralConditionStatus: label(p?.structuralCondition.status),
    invalidationSummary: inv?.descriptiveNote ?? "—",
    invalidationStatus: label(inv?.status),
    invalidationCandidates,
    currentPrice: fmtPrice(ctx.candidatePlanningReference.price),
    planningReferenceKind: label(ctx.candidatePlanningReference.kind),
    structuralReferences,
    potentialReactions,
    riskDistance:
      ctx.riskReward.riskDistanceStatus === "ESTABLISHED"
        ? fmtPrice(ctx.riskReward.riskDistance)
        : "NOT ESTABLISHED",
    riskRewardRows,
    planningStatus: label(ctx.planningStatus),
    reassessmentRequired: ctx.reassessment.required,
    reassessmentReason: ctx.reassessment.reason,
    alternativePlanningSide: label(a?.planningSide),
    alternativeCondition: a?.structuralCondition.descriptiveLabel ?? "—",
    importantNote: IMPORTANT,
  };
}
