import type { MarketStructureDecisionContext } from "../wave/market-structure/market-structure-decision-context-types";
import type { MarketStructureUiDecisionContextPanel } from "./market-structure-ui-decision-context-types";

const DISCLAIMER =
  "RESEARCH ONLY · Descriptive structure context · No trading signal · No prediction · No entry/exit.";

function label(s: string | null | undefined): string {
  return s ? s.replace(/_/g, " ") : "—";
}

function trend(s: string | null | undefined): string {
  if (!s) {
    return "UNRESOLVED";
  }
  return s.toUpperCase();
}

export function presentDecisionContextPanel(
  ctx: MarketStructureDecisionContext | null
): MarketStructureUiDecisionContextPanel {
  if (!ctx) {
    return {
      disclaimer: DISCLAIMER,
      researchBanner: "STRUCTURE DECISION CONTEXT",
      htfTimeframeLabel: "—",
      htfTrend: "—",
      ltfTimeframeLabel: "—",
      ltfTrend: "—",
      structureAlignment: "—",
      primaryFamily: "—",
      primaryStatus: "—",
      alternativeFamily: "NOT ESTABLISHED",
      alternativeStatus: "—",
      marketLocationHtf: "—",
      marketLocationLtf: "—",
      locationComparison: "—",
      locationComparisonNote: "Decision context unavailable.",
      currentStructuralContext: [],
      watchLines: [],
      contextChangeLines: [],
      primaryRequiredLines: [],
      alternativeRequiredLines: [],
      invalidationSummary: "—",
      latestChangeSummary: [],
      timelineAvailability: "NOT AVAILABLE",
      liquiditySummary: "—",
      liquidityNote: "—",
      structureCountsSummary: "—",
      headlineLines: [],
      alternativePresent: false,
    };
  }

  const ms = ctx.marketState;
  const loc = ctx.marketLocationSection;
  const liq = ctx.liquidity;
  const snap = ctx.structureSnapshot;

  const primaryRequiredLines = ctx.whatWouldChange.primaryRequiredTransitions.map(
    (c) => `PRIMARY REQUIRED: ${c.replace(/_/g, " ").toLowerCase()}`
  );
  const alternativeRequiredLines = ctx.whatWouldChange.alternativeRequiredTransitions.map(
    (c) => `ALTERNATIVE REQUIRED: ${c.replace(/_/g, " ").toLowerCase()}`
  );
  const contextChangeLines = ctx.whatWouldChange.contextChangeObservations.map(
    (o) => o.descriptiveLine
  );

  const inv = ctx.whatWouldChange.structuralInvalidation;
  const invalidationSummary = inv
    ? `${inv.status.replace(/_/g, " ")} · ${inv.descriptiveNote}`
    : "—";

  const structureCountsSummary =
    snap.availability === "ACTIVE"
      ? `HTF BOS ${snap.htfBosCount ?? 0} · CHoCH ${snap.htfChochCount ?? 0} · pairs ${snap.htfStructurePairCount ?? 0} · LTF BOS ${snap.ltfBosCount ?? 0} · CHoCH ${snap.ltfChochCount ?? 0} · pairs ${snap.ltfStructurePairCount ?? 0}`
      : "Structure snapshot not available.";

  const liquiditySummary =
    liq.availability === "ACTIVE"
      ? `BSL ${liq.bslCandidateCount} · SSL ${liq.sslCandidateCount} · EQH ${liq.eqhObservationCount} · EQL ${liq.eqlObservationCount} · sweep ${liq.sweepCount} · taken ${liq.takenCount} · reclaim ${liq.reclaimCount}`
      : "—";

  const latestChangeSummary =
    ctx.timeline.availability === "ACTIVE"
      ? [
          ...ctx.timeline.whatChanged,
          ...ctx.timeline.whyChanged.map((w) => `Why: ${w}`),
        ]
      : ["Timeline: NOT AVAILABLE"];

  return {
    disclaimer: DISCLAIMER,
    researchBanner: "STRUCTURE DECISION CONTEXT",
    htfTimeframeLabel: ms.htfTimeframeId,
    htfTrend: trend(ms.htfTrend),
    ltfTimeframeLabel: ms.ltfTimeframeId,
    ltfTrend: trend(ms.ltfTrend),
    structureAlignment: label(ms.structureAlignment),
    primaryFamily: label(ms.primaryScenarioFamily),
    primaryStatus: label(ms.primaryScenarioStatus),
    alternativeFamily: ctx.alternative.present
      ? label(ms.alternativeScenarioFamily)
      : "NOT ESTABLISHED",
    alternativeStatus: ctx.alternative.present ? label(ms.alternativeScenarioStatus) : "—",
    marketLocationHtf: loc.htfClassification ?? "—",
    marketLocationLtf: loc.ltfClassification ?? "—",
    locationComparison: loc.locationComparison ?? "—",
    locationComparisonNote: loc.locationComparisonNote ?? "—",
    currentStructuralContext: [...ctx.decisionSummary.currentStructuralContext],
    watchLines: [...ctx.decisionSummary.watchLines],
    contextChangeLines,
    primaryRequiredLines,
    alternativeRequiredLines,
    invalidationSummary,
    latestChangeSummary,
    timelineAvailability:
      ctx.timeline.availability === "ACTIVE" ? "ACTIVE" : "NOT AVAILABLE",
    liquiditySummary,
    liquidityNote: liq.descriptiveNote,
    structureCountsSummary,
    headlineLines: [...ctx.decisionSummary.headlineLines],
    alternativePresent: ctx.alternative.present,
  };
}
