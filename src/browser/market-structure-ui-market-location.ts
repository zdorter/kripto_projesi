import type { MarketStructureMarketLocationContext } from "../wave/market-structure/market-structure-market-location-types";
import type {
  MarketStructureUiMarketLocationLegView,
  MarketStructureUiMarketLocationPanel,
  MarketStructureUiMarketLocationReferenceRow,
} from "./market-structure-ui-market-location-types";

const DISCLAIMER =
  "RESEARCH ONLY · Descriptive market structure context · No trading signal · No prediction · No entry/exit.";

function fmtPrice(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) {
    return "—";
  }
  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 8 });
}

function label(s: string | null | undefined): string {
  return s ? s.replace(/_/g, " ") : "—";
}

function legView(
  leg: NonNullable<MarketStructureMarketLocationContext["htfLeg"]>
): MarketStructureUiMarketLocationLegView {
  const referenceRows: MarketStructureUiMarketLocationReferenceRow[] = leg.referenceLevels.map((r) => ({
    label: `${r.kind.replace(/_/g, " ")} (${r.source.replace("MSL-9F_", "")})`,
    price: fmtPrice(r.price),
    status: r.status.replace(/_/g, " "),
    note: r.descriptiveNote,
  }));

  const ph =
    leg.protectedHighStatus === "AMBIGUOUS"
      ? `AMBIGUOUS · ${leg.protectedHighCandidateCount} candidates`
      : leg.protectedHighStatus.replace(/_/g, " ");
  const pl =
    leg.protectedLowStatus === "AMBIGUOUS"
      ? `AMBIGUOUS · ${leg.protectedLowCandidateCount} candidates`
      : leg.protectedLowStatus.replace(/_/g, " ");

  return {
    timeframeLabel: leg.timeframeId,
    trend: label(leg.trendContext),
    classification: label(leg.classification),
    classificationNote: leg.classificationNote,
    referenceRows,
    protectedHighSummary: ph,
    protectedLowSummary: pl,
  };
}

export function presentMarketLocationPanel(
  ctx: MarketStructureMarketLocationContext | null
): MarketStructureUiMarketLocationPanel {
  if (!ctx) {
    return {
      disclaimer: DISCLAIMER,
      researchBanner: "MARKET LOCATION",
      evaluationPrice: "—",
      evaluationHeader: "—",
      scenarioPrimary: "—",
      scenarioAlternative: "—",
      htf: null,
      ltf: null,
      locationComparison: "UNRESOLVED",
      locationComparisonNote: "Location unavailable.",
      liquiditySummary: "—",
      liquidityInteractions: "—",
      descriptiveNote: "Market location requires evaluation price and structure surface.",
    };
  }

  const liq = ctx.liquidityContext;
  const liqParts: string[] = [];
  if (liq) {
    liqParts.push(`BSL ${liq.bslCandidateCount}`, `SSL ${liq.sslCandidateCount}`);
    if (liq.eqhObservationCount) {
      liqParts.push(`EQH ${liq.eqhObservationCount}`);
    }
    if (liq.eqlObservationCount) {
      liqParts.push(`EQL ${liq.eqlObservationCount}`);
    }
  }

  return {
    disclaimer: DISCLAIMER,
    researchBanner: "MARKET LOCATION",
    evaluationPrice: fmtPrice(ctx.evaluationPrice),
    evaluationHeader: `E=${ctx.evaluationBarIndex}`,
    scenarioPrimary: `${label(ctx.scenario.primaryFamily)} · ${label(ctx.scenario.primaryStatus)}`,
    scenarioAlternative: ctx.scenario.alternativeFamily
      ? `${label(ctx.scenario.alternativeFamily)} · ${label(ctx.scenario.alternativeStatus)}`
      : "—",
    htf: ctx.htfLeg ? legView(ctx.htfLeg) : null,
    ltf: ctx.ltfLeg ? legView(ctx.ltfLeg) : null,
    locationComparison: ctx.locationComparison,
    locationComparisonNote: ctx.locationComparisonNote,
    liquiditySummary: liqParts.length ? liqParts.join(" · ") : "—",
    liquidityInteractions: liq?.observedInteractionFamilies.length
      ? liq.observedInteractionFamilies.join(", ")
      : "—",
    descriptiveNote:
      "Trend describes structure bias; location describes price vs references. Neither implies a trade action.",
  };
}
