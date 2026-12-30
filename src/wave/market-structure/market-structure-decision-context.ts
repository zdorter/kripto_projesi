import { normalizeTimeframeId } from "./market-structure-bar-timestamp";
import type { ConfluenceSurfaceTimeframeSurface } from "./market-structure-descriptive-confluence-surface-types";
import type {
  BuildMarketStructureDecisionContextInput,
  DecisionContextChangeObservation,
  DecisionLiquiditySection,
  DecisionMarketLocationSection,
  DecisionMarketStateSection,
  DecisionScenarioSection,
  DecisionStructureSnapshotSection,
  DecisionSummarySection,
  DecisionTimelineSection,
  DecisionWhatWouldChangeSection,
  MarketStructureDecisionContext,
} from "./market-structure-decision-context-types";
import {
  MARKET_STRUCTURE_DECISION_CONTEXT_RULE_ID,
  MARKET_STRUCTURE_DECISION_CONTEXT_SCHEMA_VERSION,
} from "./market-structure-decision-context-types";

export {
  MARKET_STRUCTURE_DECISION_CONTEXT_RULE_ID,
  MARKET_STRUCTURE_DECISION_CONTEXT_SCHEMA_VERSION,
} from "./market-structure-decision-context-types";
import type { ScenarioRequiredTransitionCode } from "./market-structure-scenario-interpretation-types";
import type { MarketLocationReferenceLevel } from "./market-structure-market-location-types";
import {
  assertNoForbiddenDecisionContextKeys,
  assertNoForbiddenDecisionContextTokens,
} from "./market-structure-decision-context-forbidden";

function findTfSurface(
  surfaces: readonly ConfluenceSurfaceTimeframeSurface[] | undefined,
  timeframeId: string
): ConfluenceSurfaceTimeframeSurface | null {
  if (!surfaces?.length) {
    return null;
  }
  const want = normalizeTimeframeId(timeframeId);
  return surfaces.find((s) => normalizeTimeframeId(s.timeframeId) === want) ?? null;
}

function familyLabel(family: string | null | undefined): string {
  return family ? family.replace(/_/g, " ") : "NOT ESTABLISHED";
}

function trendLabel(trend: string | null | undefined): string {
  if (!trend) {
    return "UNRESOLVED";
  }
  return trend.toUpperCase();
}

function transitionDescriptive(code: ScenarioRequiredTransitionCode): string {
  switch (code) {
    case "LTF_BULLISH_STRUCTURE_TRANSITION":
      return "LTF bullish structure transition";
    case "LTF_BEARISH_STRUCTURE_TRANSITION":
      return "LTF bearish structure transition";
    case "NONE":
      return "No required transition";
    default:
      return code;
  }
}

function referenceSummaryLine(ref: MarketLocationReferenceLevel | null, fallback: string): string {
  if (!ref) {
    return fallback;
  }
  const price =
    ref.price != null && Number.isFinite(ref.price) ? ref.price.toFixed(2) : "—";
  return `${ref.kind.replace(/_/g, " ")} · ${ref.status.replace(/_/g, " ")} · ${price}`;
}

function protectedCandidateLines(
  leg: NonNullable<BuildMarketStructureDecisionContextInput["marketLocation"]>["htfLeg"]
): string[] {
  if (!leg) {
    return [];
  }
  const lines: string[] = [];
  if (leg.protectedHighCandidateCount > 0) {
    lines.push(
      `Protected high: ${leg.protectedHighStatus.replace(/_/g, " ")} · ${leg.protectedHighCandidateCount} candidate(s)`
    );
  }
  if (leg.protectedLowCandidateCount > 0) {
    lines.push(
      `Protected low: ${leg.protectedLowStatus.replace(/_/g, " ")} · ${leg.protectedLowCandidateCount} candidate(s)`
    );
  }
  for (const r of leg.referenceLevels) {
    if (r.kind === "PROTECTED_HIGH" || r.kind === "PROTECTED_LOW") {
      lines.push(`${r.kind.replace(/_/g, " ")} · ${r.descriptiveNote}`);
    }
  }
  return lines;
}

function buildMarketState(input: BuildMarketStructureDecisionContextInput): DecisionMarketStateSection {
  const scenario = input.scenarioInterpretation;
  const primary = scenario.primaryScenario;
  const alternative = scenario.alternativeScenario;
  const loc = input.marketLocation ?? null;

  const locationSummary =
    loc?.ltfLeg?.classification != null
      ? loc.ltfLeg.classification.replace(/_/g, " ")
      : loc?.htfLeg?.classification != null
        ? loc.htfLeg.classification.replace(/_/g, " ")
        : null;

  return {
    htfTimeframeId: scenario.htfTimeframeId,
    ltfTimeframeId: scenario.ltfTimeframeId,
    htfTrend: primary?.timeframeContext.htfTrendContext ?? null,
    ltfTrend: primary?.timeframeContext.ltfTrendContext ?? null,
    structureAlignment: primary?.mtfContext?.structureAlignment ?? null,
    primaryScenarioFamily: primary?.scenarioType ?? null,
    primaryScenarioStatus: primary?.status ?? null,
    alternativeScenarioFamily: alternative?.scenarioType ?? null,
    alternativeScenarioStatus: alternative?.status ?? null,
    currentMarketLocationSummary: locationSummary,
  };
}

function buildScenarioSection(
  scenario: BuildMarketStructureDecisionContextInput["scenarioInterpretation"]["primaryScenario"]
): DecisionScenarioSection {
  return {
    present: scenario != null,
    scenario: scenario ?? null,
  };
}

function buildWhatWouldChange(
  input: BuildMarketStructureDecisionContextInput
): DecisionWhatWouldChangeSection {
  const primary = input.scenarioInterpretation.primaryScenario;
  const alternative = input.scenarioInterpretation.alternativeScenario;
  const primaryRequired = (primary?.requiredTransitions ?? []).filter((c) => c !== "NONE");
  const alternativeRequired = (alternative?.requiredTransitions ?? []).filter((c) => c !== "NONE");

  const contextChangeObservations: DecisionContextChangeObservation[] = [];
  const timeline = input.scenarioTimeline ?? null;
  const latestEntry =
    timeline?.entries.length ? timeline.entries[timeline.entries.length - 1]! : null;
  const diff = latestEntry?.diffFromPrevious ?? null;

  if (diff) {
    for (const line of diff.whatChangedLines) {
      contextChangeObservations.push({
        code: "TIMELINE_WHAT_CHANGED",
        descriptiveLine: line,
      });
    }
    for (const code of diff.changeCodes) {
      if (code === "EVIDENCE_ADDED" || code === "REQUIRED_TRANSITION_CHANGED") {
        contextChangeObservations.push({
          code,
          descriptiveLine: `Timeline change code: ${code.replace(/_/g, " ")}`,
        });
      }
    }
  }

  for (const ev of primary?.observedEvidence ?? []) {
    const lower = ev.toLowerCase();
    if (lower.includes("transition") && lower.includes("observed")) {
      contextChangeObservations.push({
        code: "OBSERVED_EVIDENCE",
        descriptiveLine: ev,
      });
    }
  }

  const watchLines: string[] = [
    "Monitor whether the current structural context remains consistent with the primary scenario.",
  ];
  if (alternative) {
    watchLines.push(
      "Monitor whether structural transitions align with the alternative scenario context."
    );
  }
  if (primary?.status === "WAITING_FOR_TRANSITION") {
    for (const code of primaryRequired) {
      watchLines.push(`Primary context awaiting: ${transitionDescriptive(code)}.`);
    }
  }

  return {
    primaryRequiredTransitions: primaryRequired,
    alternativeRequiredTransitions: alternativeRequired,
    contextChangeObservations,
    structuralInvalidation: primary?.structuralInvalidation ?? null,
    watchLines,
  };
}

function buildMarketLocationSection(
  loc: BuildMarketStructureDecisionContextInput["marketLocation"]
): DecisionMarketLocationSection {
  if (!loc?.ltfLeg && !loc?.htfLeg) {
    return {
      availability: "NOT_AVAILABLE",
      htfClassification: null,
      ltfClassification: null,
      locationComparison: null,
      locationComparisonNote: null,
      protectedReferenceSummary: [],
      confirmedSwingSummary: [],
    };
  }

  const protectedLines = [
    ...protectedCandidateLines(loc.htfLeg),
    ...protectedCandidateLines(loc.ltfLeg),
  ];

  const confirmed: string[] = [];
  if (loc.htfLeg?.latestConfirmedSh) {
    confirmed.push(`HTF ${referenceSummaryLine(loc.htfLeg.latestConfirmedSh, "—")}`);
  }
  if (loc.htfLeg?.latestConfirmedSl) {
    confirmed.push(`HTF ${referenceSummaryLine(loc.htfLeg.latestConfirmedSl, "—")}`);
  }
  if (loc.ltfLeg?.latestConfirmedSh) {
    confirmed.push(`LTF ${referenceSummaryLine(loc.ltfLeg.latestConfirmedSh, "—")}`);
  }
  if (loc.ltfLeg?.latestConfirmedSl) {
    confirmed.push(`LTF ${referenceSummaryLine(loc.ltfLeg.latestConfirmedSl, "—")}`);
  }

  return {
    availability: "ACTIVE",
    htfClassification: loc.htfLeg?.classification.replace(/_/g, " ") ?? null,
    ltfClassification: loc.ltfLeg?.classification.replace(/_/g, " ") ?? null,
    locationComparison: loc.locationComparison,
    locationComparisonNote: loc.locationComparisonNote,
    protectedReferenceSummary: protectedLines,
    confirmedSwingSummary: confirmed,
  };
}

function buildStructureSnapshot(
  input: BuildMarketStructureDecisionContextInput
): DecisionStructureSnapshotSection {
  const surface = input.structureSurface;
  if (!surface) {
    return {
      availability: "NOT_AVAILABLE",
      htfBosCount: null,
      htfChochCount: null,
      ltfBosCount: null,
      ltfChochCount: null,
      htfStructurePairCount: null,
      ltfStructurePairCount: null,
      htfProtectedHighCount: null,
      htfProtectedLowCount: null,
      ltfProtectedHighCount: null,
      ltfProtectedLowCount: null,
      ltfBslCount: null,
      ltfSslCount: null,
      ltfEqhCount: null,
      ltfEqlCount: null,
    };
  }

  const htf = findTfSurface(surface.timeframeSurfaces, input.scenarioInterpretation.htfTimeframeId);
  const ltf = findTfSurface(surface.timeframeSurfaces, input.scenarioInterpretation.ltfTimeframeId);

  return {
    availability: "ACTIVE",
    htfBosCount: htf?.structure.bosEvents.length ?? null,
    htfChochCount: htf?.structure.chochEvents.length ?? null,
    ltfBosCount: ltf?.structure.bosEvents.length ?? null,
    ltfChochCount: ltf?.structure.chochEvents.length ?? null,
    htfStructurePairCount: htf?.structure.structurePairCount ?? null,
    ltfStructurePairCount: ltf?.structure.structurePairCount ?? null,
    htfProtectedHighCount: htf?.protected.protectedHighs.length ?? null,
    htfProtectedLowCount: htf?.protected.protectedLows.length ?? null,
    ltfProtectedHighCount: ltf?.protected.protectedHighs.length ?? null,
    ltfProtectedLowCount: ltf?.protected.protectedLows.length ?? null,
    ltfBslCount: ltf?.liquidity.bslCandidates.length ?? null,
    ltfSslCount: ltf?.liquidity.sslCandidates.length ?? null,
    ltfEqhCount: ltf?.liquidity.equalHighObservations.length ?? null,
    ltfEqlCount: ltf?.liquidity.equalLowObservations.length ?? null,
  };
}

function buildLiquiditySection(
  input: BuildMarketStructureDecisionContextInput
): DecisionLiquiditySection {
  const liq = input.scenarioInterpretation.primaryScenario?.liquidityContext ?? null;
  if (!liq) {
    return {
      availability: "NOT_AVAILABLE",
      bslCandidateCount: 0,
      sslCandidateCount: 0,
      eqhObservationCount: 0,
      eqlObservationCount: 0,
      sweepCount: 0,
      takenCount: 0,
      reclaimCount: 0,
      observedInteractionFamilies: [],
      descriptiveNote: "Liquidity context unavailable.",
    };
  }
  return {
    availability: "ACTIVE",
    bslCandidateCount: liq.bslCandidateCount,
    sslCandidateCount: liq.sslCandidateCount,
    eqhObservationCount: liq.eqhObservationCount,
    eqlObservationCount: liq.eqlObservationCount,
    sweepCount: liq.sweepCount,
    takenCount: liq.takenCount,
    reclaimCount: liq.reclaimCount,
    observedInteractionFamilies: [...liq.observedInteractionFamilies],
    descriptiveNote: liq.descriptiveNote,
  };
}

function buildTimelineSection(
  timeline: BuildMarketStructureDecisionContextInput["scenarioTimeline"]
): DecisionTimelineSection {
  if (!timeline?.entries.length || !timeline.current) {
    return {
      availability: "NOT_AVAILABLE",
      changeCodes: [],
      whatChanged: [],
      whyChanged: [],
      evidenceAdded: [],
      evidenceRemoved: [],
      previousPrimaryFamily: null,
      currentPrimaryFamily: timeline?.current?.primaryFamily ?? null,
    };
  }

  const latest = timeline.entries[timeline.entries.length - 1]!;
  const diff = latest.diffFromPrevious;

  return {
    availability: "ACTIVE",
    changeCodes: diff?.changeCodes ?? ["INITIAL_SNAPSHOT"],
    whatChanged: diff?.whatChangedLines ?? [],
    whyChanged: diff?.whyChangedLines ?? [],
    evidenceAdded: diff?.evidenceAdded ?? [],
    evidenceRemoved: diff?.evidenceRemoved ?? [],
    previousPrimaryFamily: timeline.previous?.primaryFamily ?? null,
    currentPrimaryFamily: timeline.current?.primaryFamily ?? null,
  };
}

function buildDecisionSummary(
  input: BuildMarketStructureDecisionContextInput,
  marketState: DecisionMarketStateSection,
  whatWouldChange: DecisionWhatWouldChangeSection,
  locationSection: DecisionMarketLocationSection
): DecisionSummarySection {
  const primary = input.scenarioInterpretation.primaryScenario;
  const alternative = input.scenarioInterpretation.alternativeScenario;

  const headlineLines = [
    `HTF: ${trendLabel(marketState.htfTrend)}`,
    `LTF: ${trendLabel(marketState.ltfTrend)}`,
    `PRIMARY: ${familyLabel(marketState.primaryScenarioFamily)}`,
    `ALTERNATIVE: ${alternative ? familyLabel(marketState.alternativeScenarioFamily) : "NOT ESTABLISHED"}`,
    `LOCATION: ${locationSection.ltfClassification ?? locationSection.htfClassification ?? "NOT AVAILABLE"}`,
    `STRUCTURE ALIGNMENT: ${marketState.structureAlignment ?? "UNRESOLVED"}`,
  ];

  const currentStructuralContext: string[] = [];
  if (primary?.interpretation) {
    currentStructuralContext.push(primary.interpretation);
  } else {
    currentStructuralContext.push("Primary scenario context is unresolved.");
  }

  if (primary?.status === "ACTIVE_CONTEXT") {
    const observed = whatWouldChange.contextChangeObservations.find((o) =>
      o.descriptiveLine.toLowerCase().includes("transition")
    );
    if (observed) {
      currentStructuralContext.push(
        `Active context note: ${observed.descriptiveLine}`
      );
    } else if (whatWouldChange.primaryRequiredTransitions.length) {
      currentStructuralContext.push(
        `Required transition context: ${whatWouldChange.primaryRequiredTransitions.map(transitionDescriptive).join("; ")}`
      );
    }
  } else if (primary?.status === "WAITING_FOR_TRANSITION") {
    for (const code of whatWouldChange.primaryRequiredTransitions) {
      currentStructuralContext.push(`Awaiting: ${transitionDescriptive(code)}`);
    }
  }

  if (!alternative) {
    currentStructuralContext.push("Alternative scenario is not established for this context.");
  }

  return {
    headlineLines,
    currentStructuralContext,
    watchLines: [...whatWouldChange.watchLines],
  };
}

function mergeUnresolved(
  input: BuildMarketStructureDecisionContextInput
): readonly { code: string; message: string }[] {
  const rows: { code: string; message: string }[] = [];
  for (const u of input.scenarioInterpretation.unresolved) {
    rows.push({ code: u.code, message: u.message });
  }
  for (const u of input.marketLocation?.unresolved ?? []) {
    rows.push({ code: u.code, message: u.message });
  }
  if (!input.marketLocation) {
    rows.push({
      code: "MARKET_LOCATION_NOT_PROVIDED",
      message: "Market location read-model was not supplied to decision context.",
    });
  }
  if (!input.scenarioTimeline?.entries.length) {
    rows.push({
      code: "SCENARIO_TIMELINE_NOT_AVAILABLE",
      message: "Scenario timeline read-model has no entries.",
    });
  }
  rows.sort((a, b) => a.code.localeCompare(b.code) || a.message.localeCompare(b.message));
  return rows;
}

function mergeLimitations(input: BuildMarketStructureDecisionContextInput): readonly string[] {
  const set = new Set<string>();
  for (const l of input.scenarioInterpretation.limitations) {
    set.add(l);
  }
  for (const l of input.marketLocation?.limitations ?? []) {
    set.add(l);
  }
  for (const l of input.scenarioTimeline?.limitations ?? []) {
    set.add(l);
  }
  set.add("Descriptive structure decision context only — not a trading signal.");
  return [...set].sort((a, b) => a.localeCompare(b));
}

function mergeResearchFlags(input: BuildMarketStructureDecisionContextInput): readonly string[] {
  const set = new Set<string>(["RESEARCH_ONLY", "DESCRIPTIVE_STRUCTURE_CONTEXT"]);
  for (const f of input.scenarioInterpretation.researchFlags) {
    set.add(f);
  }
  for (const f of input.marketLocation?.researchFlags ?? []) {
    set.add(f);
  }
  for (const f of input.scenarioTimeline?.researchFlags ?? []) {
    set.add(f);
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

export function buildMarketStructureDecisionContext(
  input: BuildMarketStructureDecisionContextInput
): MarketStructureDecisionContext {
  if (!input.scenarioInterpretation) {
    throw new Error("scenarioInterpretation is required");
  }

  const marketState = buildMarketState(input);
  const primary = buildScenarioSection(input.scenarioInterpretation.primaryScenario);
  const alternativeScenario = input.scenarioInterpretation.alternativeScenario;
  const alternative: DecisionScenarioSection = {
    present: alternativeScenario != null,
    scenario: alternativeScenario ?? null,
  };
  const whatWouldChange = buildWhatWouldChange(input);
  const marketLocationSection = buildMarketLocationSection(input.marketLocation ?? null);
  const structureSnapshot = buildStructureSnapshot(input);
  const liquidity = buildLiquiditySection(input);
  const timeline = buildTimelineSection(input.scenarioTimeline ?? null);
  const decisionSummary = buildDecisionSummary(
    input,
    marketState,
    whatWouldChange,
    marketLocationSection
  );

  const ctx: MarketStructureDecisionContext = {
    schemaVersion: MARKET_STRUCTURE_DECISION_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_DECISION_CONTEXT_RULE_ID,
    marketState,
    primary,
    alternative,
    whatWouldChange,
    marketLocationSection,
    structureSnapshot,
    liquidity,
    timeline,
    decisionSummary,
    limitations: mergeLimitations(input),
    researchFlags: mergeResearchFlags(input),
    unresolved: mergeUnresolved(input),
  };

  assertNoForbiddenDecisionContextKeys(ctx);
  assertNoForbiddenDecisionContextTokens(JSON.stringify(ctx));
  return ctx;
}

export function formatDecisionRequiredTransitionLine(
  prefix: "PRIMARY REQUIRED" | "ALTERNATIVE REQUIRED" | "CONTEXT CHANGE OBSERVATION",
  code: ScenarioRequiredTransitionCode
): string {
  return `${prefix}: ${transitionDescriptive(code)}`;
}
