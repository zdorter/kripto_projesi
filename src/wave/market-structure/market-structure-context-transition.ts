import type { MarketStructureDecisionContext } from "./market-structure-decision-context-types";
import type {
  BuildMarketStructureContextTransitionInput,
  ContextTransitionCategory,
  ContextTransitionState,
  ContextTransitionSummary,
  MarketStructureContextTransition,
} from "./market-structure-context-transition-types";
import {
  MARKET_STRUCTURE_CONTEXT_TRANSITION_RULE_ID,
  MARKET_STRUCTURE_CONTEXT_TRANSITION_SCHEMA_VERSION,
} from "./market-structure-context-transition-types";
import type { ScenarioTimelineSnapshotV1 } from "./market-structure-scenario-timeline-types";
import type { ScenarioTimelineChangeCode } from "./market-structure-scenario-timeline-types";
import {
  assertNoForbiddenContextTransitionKeys,
  assertNoForbiddenContextTransitionTokens,
} from "./market-structure-context-transition-forbidden";

const EVIDENCE_BULLISH_LTF = "LTF_BULLISH_STRUCTURE_TRANSITION_OBSERVED";
const EVIDENCE_BEARISH_LTF = "LTF_BEARISH_STRUCTURE_TRANSITION_OBSERVED";
const EVIDENCE_COUNTER_BULL_BEAR = "COUNTER_HTF_BULLISH_LTF_BEARISH_TRANSITION_OBSERVED";
const EVIDENCE_COUNTER_BEAR_BULL = "COUNTER_HTF_BEARISH_LTF_BULLISH_TRANSITION_OBSERVED";

function summaryFromDecision(ctx: MarketStructureDecisionContext): ContextTransitionSummary {
  const ms = ctx.marketState;
  const loc = ctx.marketLocationSection;
  return {
    primaryFamily: ms.primaryScenarioFamily,
    primaryStatus: ms.primaryScenarioStatus,
    alternativeFamily: ms.alternativeScenarioFamily,
    alternativeStatus: ms.alternativeScenarioStatus,
    htfTrend: ms.htfTrend,
    ltfTrend: ms.ltfTrend,
    structureAlignment: ms.structureAlignment,
    marketLocation: loc.ltfClassification ?? loc.htfClassification,
    evaluationBarIndex: null,
  };
}

function summaryFromTimeline(snap: ScenarioTimelineSnapshotV1): ContextTransitionSummary {
  return {
    primaryFamily: snap.primaryFamily,
    primaryStatus: snap.primaryStatus,
    alternativeFamily: snap.alternativeFamily,
    alternativeStatus: snap.alternativeStatus,
    htfTrend: snap.htfTrend,
    ltfTrend: snap.ltfTrend,
    structureAlignment: snap.mtfStructureAlignment,
    marketLocation: null,
    evaluationBarIndex: snap.evaluationBarIndex,
  };
}

function mergePreviousSummary(
  input: BuildMarketStructureContextTransitionInput
): ContextTransitionSummary | null {
  if (input.previousDecisionContext) {
    const s = summaryFromDecision(input.previousDecisionContext);
    if (input.previousTimelineSnapshot) {
      return { ...s, evaluationBarIndex: input.previousTimelineSnapshot.evaluationBarIndex };
    }
    return s;
  }
  if (input.previousTimelineSnapshot) {
    return summaryFromTimeline(input.previousTimelineSnapshot);
  }
  return null;
}

function currentSummary(input: BuildMarketStructureContextTransitionInput): ContextTransitionSummary {
  const s = summaryFromDecision(input.currentDecisionContext);
  if (input.currentTimelineSnapshot) {
    return { ...s, evaluationBarIndex: input.currentTimelineSnapshot.evaluationBarIndex };
  }
  return s;
}

function evidenceSet(input: BuildMarketStructureContextTransitionInput): readonly string[] {
  const fromScenario = input.scenarioInterpretation?.observedEvidence ?? [];
  const fromTimeline = input.currentTimelineSnapshot?.globalObservedEvidence ?? [];
  const fromPrimary = input.currentTimelineSnapshot?.primaryObservedEvidence ?? [];
  const fromDecisionPrimary = input.currentDecisionContext.primary.scenario?.observedEvidence ?? [];
  return [...new Set([...fromScenario, ...fromTimeline, ...fromPrimary, ...fromDecisionPrimary])].sort(
    (a, b) => a.localeCompare(b)
  );
}

function previousEvidenceSet(input: BuildMarketStructureContextTransitionInput): readonly string[] {
  const fromPrevDecision = input.previousDecisionContext?.primary.scenario?.observedEvidence ?? [];
  const fromPrevTimeline = input.previousTimelineSnapshot?.globalObservedEvidence ?? [];
  return [...new Set([...fromPrevDecision, ...fromPrevTimeline])].sort((a, b) => a.localeCompare(b));
}

function addedEvidence(input: BuildMarketStructureContextTransitionInput): string[] {
  const timelineAdded = input.currentDecisionContext.timeline.evidenceAdded;
  if (timelineAdded.length) {
    return [...timelineAdded];
  }
  const prev = new Set(previousEvidenceSet(input));
  return evidenceSet(input).filter((e) => !prev.has(e));
}

function primaryFamily(ctx: ContextTransitionSummary | null): string | null {
  return ctx?.primaryFamily ?? null;
}

function hasCounterEvidence(evidence: readonly string[]): boolean {
  return evidence.includes(EVIDENCE_COUNTER_BULL_BEAR) || evidence.includes(EVIDENCE_COUNTER_BEAR_BULL);
}

function hasSupportingEvidenceForPrimary(
  primaryFamilyName: string | null,
  evidence: readonly string[]
): boolean {
  if (!primaryFamilyName) {
    return false;
  }
  if (primaryFamilyName.includes("BULLISH") && evidence.includes(EVIDENCE_BULLISH_LTF)) {
    return true;
  }
  if (primaryFamilyName.includes("BEARISH") && evidence.includes(EVIDENCE_BEARISH_LTF)) {
    return true;
  }
  return false;
}

function alternativeObserved(input: BuildMarketStructureContextTransitionInput): boolean {
  const prevStatus =
    input.previousDecisionContext?.marketState.alternativeScenarioStatus ??
    input.previousTimelineSnapshot?.alternativeStatus ??
    null;
  const currStatus =
    input.currentDecisionContext.marketState.alternativeScenarioStatus ??
    input.currentTimelineSnapshot?.alternativeStatus ??
    input.currentDecisionContext.alternative.scenario?.status ??
    null;
  if (currStatus === "ACTIVE_CONTEXT" && prevStatus != null && prevStatus !== "ACTIVE_CONTEXT") {
    return true;
  }
  const alt = input.currentDecisionContext.alternative.scenario;
  if (!alt) {
    return false;
  }
  const altEvidence = input.currentTimelineSnapshot?.alternativeObservedEvidence ?? alt.observedEvidence;
  const added = addedEvidence(input);
  return altEvidence.some((e) => added.includes(e) && e.includes("TRANSITION"));
}

function mapChangeCode(code: ScenarioTimelineChangeCode | string): string | null {
  switch (code) {
    case "HTF_TREND_CHANGED":
      return "HTF trend changed";
    case "LTF_TREND_CHANGED":
      return "LTF trend changed";
    case "PRIMARY_CHANGED":
      return "Primary changed";
    case "PRIMARY_STATUS_CHANGED":
      return "Primary status changed";
    case "ALTERNATIVE_CHANGED":
      return "Alternative changed";
    case "ALTERNATIVE_STATUS_CHANGED":
      return "Alternative status changed";
    case "ALTERNATIVE_ADDED":
      return "Alternative added";
    case "ALTERNATIVE_REMOVED":
      return "Alternative removed";
    case "REQUIRED_TRANSITION_CHANGED":
      return "Required transition changed";
    case "INVALIDATION_CHANGED":
      return "Invalidation changed";
    case "EVIDENCE_ADDED":
      return "Evidence added";
    case "EVIDENCE_REMOVED":
      return "Evidence removed";
    case "MTF_ALIGNMENT_CHANGED":
      return "MTF alignment changed";
    case "LIQUIDITY_CONTEXT_CHANGED":
      return "Liquidity context changed";
    case "UNRESOLVED_CHANGED":
      return "Unresolved changed";
    case "INITIAL_SNAPSHOT":
      return null;
    default:
      return String(code).replace(/_/g, " ").toLowerCase();
  }
}

function buildChanges(
  input: BuildMarketStructureContextTransitionInput,
  prev: ContextTransitionSummary | null,
  curr: ContextTransitionSummary
): string[] {
  const changes: string[] = [];
  const timeline = input.currentDecisionContext.timeline;

  for (const code of timeline.changeCodes) {
    const mapped = mapChangeCode(code);
    if (mapped) {
      changes.push(mapped);
    }
  }
  for (const line of timeline.whatChanged) {
    if (!changes.includes(line)) {
      changes.push(line);
    }
  }

  if (prev) {
    if (prev.htfTrend !== curr.htfTrend) {
      changes.push(`HTF trend: ${prev.htfTrend ?? "UNRESOLVED"} → ${curr.htfTrend ?? "UNRESOLVED"}`);
    }
    if (prev.ltfTrend !== curr.ltfTrend) {
      changes.push(`LTF trend: ${prev.ltfTrend ?? "UNRESOLVED"} → ${curr.ltfTrend ?? "UNRESOLVED"}`);
    }
    if (prev.primaryFamily !== curr.primaryFamily) {
      changes.push(
        `Primary: ${prev.primaryFamily ?? "NOT ESTABLISHED"} → ${curr.primaryFamily ?? "NOT ESTABLISHED"}`
      );
    }
    if (prev.primaryStatus !== curr.primaryStatus) {
      changes.push(
        `Primary status: ${prev.primaryStatus ?? "—"} → ${curr.primaryStatus ?? "—"}`
      );
    }
    if (prev.alternativeFamily !== curr.alternativeFamily) {
      changes.push(
        `Alternative: ${prev.alternativeFamily ?? "NOT ESTABLISHED"} → ${curr.alternativeFamily ?? "NOT ESTABLISHED"}`
      );
    }
    if (prev.structureAlignment !== curr.structureAlignment) {
      changes.push(
        `Structure alignment: ${prev.structureAlignment ?? "UNRESOLVED"} → ${curr.structureAlignment ?? "UNRESOLVED"}`
      );
    }
    const prevLoc = prev.marketLocation ?? input.previousDecisionContext?.marketLocationSection.ltfClassification;
    const currLoc = curr.marketLocation ?? input.currentDecisionContext.marketLocationSection.ltfClassification;
    if (prevLoc && currLoc && prevLoc !== currLoc) {
      changes.push(`Market location: ${prevLoc} → ${currLoc}`);
    }
  }

  const added = addedEvidence(input);
  for (const ev of added) {
    if (ev.includes("TRANSITION") || ev.includes("COUNTER")) {
      const line = ev.replace(/_/g, " ").toLowerCase();
      if (!changes.some((c) => c.toLowerCase().includes(line))) {
        changes.push(line);
      }
    }
  }

  return [...new Set(changes)].sort((a, b) => a.localeCompare(b));
}

function summariesEqual(a: ContextTransitionSummary, b: ContextTransitionSummary): boolean {
  return (
    a.htfTrend === b.htfTrend &&
    a.ltfTrend === b.ltfTrend &&
    a.primaryFamily === b.primaryFamily &&
    a.primaryStatus === b.primaryStatus &&
    a.alternativeFamily === b.alternativeFamily &&
    a.alternativeStatus === b.alternativeStatus &&
    a.structureAlignment === b.structureAlignment &&
    (a.marketLocation ?? null) === (b.marketLocation ?? null)
  );
}

function classifyState(
  input: BuildMarketStructureContextTransitionInput,
  prev: ContextTransitionSummary | null,
  curr: ContextTransitionSummary,
  changes: readonly string[]
): { state: ContextTransitionState; category: ContextTransitionCategory } {
  if (!input.currentDecisionContext?.primary.present && !curr.primaryFamily) {
    return { state: "CONTEXT_UNRESOLVED", category: "INSUFFICIENT_DATA" };
  }

  if (!prev) {
    return { state: "INITIAL", category: "INITIAL" };
  }

  if (prev.primaryFamily !== curr.primaryFamily) {
    return { state: "PRIMARY_CONTEXT_CHANGED", category: "PRIMARY_CHANGED" };
  }

  const added = addedEvidence(input);
  const allEvidence = evidenceSet(input);
  const prevEv = previousEvidenceSet(input);

  if (alternativeObserved(input)) {
    return { state: "ALTERNATIVE_CONTEXT_OBSERVED", category: "ALTERNATIVE_STRUCTURE" };
  }

  if (
    added.some((e) => e.includes("COUNTER")) ||
    (hasCounterEvidence(allEvidence) && !hasCounterEvidence(prevEv))
  ) {
    return { state: "COUNTER_TRANSITION_OBSERVED", category: "COUNTER_STRUCTURE" };
  }

  if (
    added.some(
      (e) =>
        e.includes("TRANSITION") &&
        !e.includes("COUNTER") &&
        hasSupportingEvidenceForPrimary(curr.primaryFamily, [e])
    ) ||
    (hasSupportingEvidenceForPrimary(curr.primaryFamily, allEvidence) &&
      !hasSupportingEvidenceForPrimary(curr.primaryFamily, prevEv))
  ) {
    return { state: "SUPPORTING_TRANSITION_OBSERVED", category: "SUPPORTING_STRUCTURE" };
  }

  if (summariesEqual(prev, curr)) {
    return { state: "CONTEXT_STABLE", category: "NO_CHANGE" };
  }

  if (
    prev.htfTrend === curr.htfTrend &&
    prev.ltfTrend === curr.ltfTrend &&
    prev.primaryFamily === curr.primaryFamily &&
    prev.alternativeFamily === curr.alternativeFamily &&
    prev.primaryStatus === curr.primaryStatus &&
    changes.length === 0
  ) {
    return { state: "CONTEXT_STABLE", category: "NO_CHANGE" };
  }

  if (
    prev.htfTrend === curr.htfTrend &&
    prev.ltfTrend === curr.ltfTrend &&
    prev.primaryFamily === curr.primaryFamily &&
    prev.alternativeFamily === curr.alternativeFamily &&
    prev.primaryStatus === curr.primaryStatus &&
    changes.length > 0 &&
    changes.every((c) => c.startsWith("Market location:"))
  ) {
    return { state: "CONTEXT_STABLE", category: "NO_CHANGE" };
  }

  if (changes.length === 0) {
    return { state: "CONTEXT_STABLE", category: "NO_CHANGE" };
  }

  return { state: "CONTEXT_UNRESOLVED", category: "NO_CHANGE" };
}

function buildObservations(
  input: BuildMarketStructureContextTransitionInput,
  state: ContextTransitionState
): string[] {
  const obs: string[] = [];
  const added = addedEvidence(input);
  for (const ev of added) {
    if (ev.includes("TRANSITION") || ev.includes("COUNTER")) {
      obs.push(ev.replace(/_/g, " ").toLowerCase());
    }
  }
  if (state === "CONTEXT_STABLE") {
    obs.push("No material scenario-context change observed.");
  }
  return [...new Set(obs)].sort((a, b) => a.localeCompare(b));
}

function buildReasons(
  input: BuildMarketStructureContextTransitionInput,
  prev: ContextTransitionSummary | null,
  curr: ContextTransitionSummary,
  state: ContextTransitionState,
  changes: readonly string[]
): string[] {
  const reasons: string[] = [];
  const timelineWhy = input.currentDecisionContext.timeline.whyChanged;
  reasons.push(...timelineWhy);

  if (state === "INITIAL") {
    reasons.push("No previous structural context snapshot was available for comparison.");
  } else if (state === "CONTEXT_STABLE") {
    reasons.push("No material context change was observed between the two snapshots.");
  } else if (state === "PRIMARY_CONTEXT_CHANGED" && prev) {
    if (prev.htfTrend !== curr.htfTrend) {
      reasons.push(
        `Primary context changed because HTF trend changed from ${prev.htfTrend ?? "UNRESOLVED"} to ${curr.htfTrend ?? "UNRESOLVED"}.`
      );
    } else {
      reasons.push(
        `Primary context changed from ${prev.primaryFamily ?? "NOT ESTABLISHED"} to ${curr.primaryFamily ?? "NOT ESTABLISHED"}.`
      );
    }
  } else if (state === "COUNTER_TRANSITION_OBSERVED") {
    reasons.push(
      "Counter-direction structural evidence was observed on the LTF while the HTF trend context remains unchanged relative to the primary scenario."
    );
  } else if (state === "SUPPORTING_TRANSITION_OBSERVED") {
    reasons.push(
      "A structural transition observation aligned with the primary scenario required transition context was recorded."
    );
  } else if (state === "ALTERNATIVE_CONTEXT_OBSERVED") {
    reasons.push("Alternative scenario has observed counter-direction or reversal structural evidence.");
  }

  for (const c of changes) {
    if (c.startsWith("Market location:")) {
      reasons.push(`Market location classification changed (${c}).`);
    }
  }

  return [...new Set(reasons)].sort((a, b) => a.localeCompare(b));
}

function buildReassessment(
  state: ContextTransitionState,
  curr: ContextTransitionSummary
): { required: boolean; reason: string } {
  switch (state) {
    case "COUNTER_TRANSITION_OBSERVED":
      return {
        required: true,
        reason:
          "Counter-direction LTF structural transition observed against the current primary context.",
      };
    case "PRIMARY_CONTEXT_CHANGED":
      return {
        required: true,
        reason: `Primary scenario changed to ${curr.primaryFamily ?? "UNRESOLVED"}; structural context should be re-read against existing scenario rules.`,
      };
    case "ALTERNATIVE_CONTEXT_OBSERVED":
      return {
        required: true,
        reason: "Alternative scenario structural evidence was observed relative to the prior snapshot.",
      };
    case "SUPPORTING_TRANSITION_OBSERVED":
      return {
        required: false,
        reason:
          "Supporting structural observation aligns with the primary scenario; no mandatory context reassessment flag beyond descriptive monitoring.",
      };
    case "INITIAL":
      return { required: false, reason: "Initial context snapshot; no prior comparison baseline." };
    case "CONTEXT_STABLE":
      return { required: false, reason: "Context remains stable between snapshots." };
    default:
      return { required: false, reason: "Context transition state is unresolved or insufficient." };
  }
}

export function buildMarketStructureContextTransition(
  input: BuildMarketStructureContextTransitionInput
): MarketStructureContextTransition {
  if (!input.currentDecisionContext) {
    throw new Error("currentDecisionContext is required");
  }

  const prev = mergePreviousSummary(input);
  const curr = currentSummary(input);
  const changes = buildChanges(input, prev, curr);
  const { state, category } = classifyState(input, prev, curr, changes);
  const observations = buildObservations(input, state);
  const reasons = buildReasons(input, prev, curr, state, changes);

  const prevLoc =
    prev?.marketLocation ??
    input.previousDecisionContext?.marketLocationSection.ltfClassification ??
    null;
  const currLoc =
    curr.marketLocation ?? input.currentDecisionContext.marketLocationSection.ltfClassification ?? null;

  const timelineAvailable = input.currentDecisionContext.timeline.availability === "ACTIVE";

  const unresolved: { code: string; message: string }[] = [];
  if (!timelineAvailable) {
    unresolved.push({
      code: "TIMELINE_NOT_AVAILABLE",
      message: "Scenario timeline read-model was not available for transition diff.",
    });
  }
  if (!prev) {
    unresolved.push({
      code: "PREVIOUS_CONTEXT_NOT_AVAILABLE",
      message: "Previous decision context or timeline snapshot was not supplied.",
    });
  }
  unresolved.sort((a, b) => a.code.localeCompare(b.code));

  const result: MarketStructureContextTransition = {
    schemaVersion: MARKET_STRUCTURE_CONTEXT_TRANSITION_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_CONTEXT_TRANSITION_RULE_ID,
    state,
    previousContext: prev,
    currentContext: curr,
    transition: {
      detected: state !== "CONTEXT_STABLE" && state !== "INITIAL",
      category,
      changes,
      observations,
      reasons,
    },
    primary: {
      family: curr.primaryFamily,
      status: curr.primaryStatus,
      contextChanged: prev != null && prev.primaryFamily !== curr.primaryFamily,
    },
    alternative: {
      family: curr.alternativeFamily,
      status: curr.alternativeStatus,
      observed: alternativeObserved(input),
    },
    structuralContext: {
      htfTrend: curr.htfTrend,
      ltfTrend: curr.ltfTrend,
      structureAlignment: curr.structureAlignment,
      marketLocation: currLoc,
      protectedReferences: [
        ...input.currentDecisionContext.marketLocationSection.protectedReferenceSummary,
      ],
      locationChanged: Boolean(prevLoc && currLoc && prevLoc !== currLoc),
      previousMarketLocation: prevLoc,
    },
    timeline: {
      available: timelineAvailable,
      changeCodes: [...input.currentDecisionContext.timeline.changeCodes],
      whatChanged: [...input.currentDecisionContext.timeline.whatChanged],
      whyChanged: [...input.currentDecisionContext.timeline.whyChanged],
    },
    reassessment: buildReassessment(state, curr),
    limitations: [
      "Descriptive structural context transition only — not a trading signal.",
      ...input.currentDecisionContext.limitations,
    ],
    researchFlags: [
      "RESEARCH_ONLY",
      "DESCRIPTIVE_STRUCTURE_CONTEXT",
      ...input.currentDecisionContext.researchFlags,
    ],
    unresolved,
  };

  assertNoForbiddenContextTransitionKeys(result);
  assertNoForbiddenContextTransitionTokens(JSON.stringify(result));
  return result;
}

export {
  MARKET_STRUCTURE_CONTEXT_TRANSITION_RULE_ID,
  MARKET_STRUCTURE_CONTEXT_TRANSITION_SCHEMA_VERSION,
} from "./market-structure-context-transition-types";
