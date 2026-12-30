import type { MarketStructureDecisionContext } from "./market-structure-decision-context-types";
import type {
  BuildMarketStructureStructuralReviewContextInput,
  MarketStructureStructuralReviewContext,
  StructuralReviewComparisonField,
  StructuralReviewContextSnapshot,
  StructuralReviewEvent,
  StructuralReviewPriority,
  StructuralReviewReason,
  StructuralReviewReasonCode,
  StructuralReviewState,
  StructuralReviewTarget,
} from "./market-structure-structural-review-context-types";
import {
  MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_RULE_ID,
  MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_SCHEMA_VERSION,
} from "./market-structure-structural-review-context-types";
import type { MarketStructureTradePlanningContext } from "./market-structure-trade-planning-context-types";
import type { ScenarioTimelineChangeCode } from "./market-structure-scenario-timeline-types";
import {
  assertNoForbiddenStructuralReviewContextKeys,
  assertNoForbiddenStructuralReviewContextTokens,
} from "./market-structure-structural-review-context-forbidden";

const STATE_PRIORITY: Record<StructuralReviewState, number> = {
  PRIMARY_CONTEXT_CHANGED: 1,
  COUNTER_CONTEXT_REVIEW: 2,
  INVALIDATION_CONTEXT_CHANGED: 3,
  STRUCTURAL_CONDITION_REVIEW: 4,
  LOCATION_CONTEXT_CHANGED: 5,
  PLANNING_REFERENCE_CHANGED: 6,
  REVIEW_REQUIRED: 7,
  NO_REVIEW_CHANGE: 8,
  CONTEXT_UNRESOLVED: 9,
  INITIAL: 10,
};

const REASON_META: Record<
  StructuralReviewReasonCode,
  { label: string; buildDescription: (ctx: ReasonBuildContext) => string }
> = {
  HTF_TREND_CHANGED: {
    label: "HTF trend changed",
    buildDescription: (c) =>
      `HTF trend changed from ${c.prevHtf ?? "UNRESOLVED"} to ${c.currHtf ?? "UNRESOLVED"}.`,
  },
  LTF_TREND_CHANGED: {
    label: "LTF trend changed",
    buildDescription: (c) =>
      `LTF trend changed from ${c.prevLtf ?? "UNRESOLVED"} to ${c.currLtf ?? "UNRESOLVED"}.`,
  },
  PRIMARY_SCENARIO_CHANGED: {
    label: "Primary scenario changed",
    buildDescription: (c) =>
      `Primary scenario changed from ${c.prevPrimary ?? "NOT ESTABLISHED"} to ${c.currPrimary ?? "NOT ESTABLISHED"}.`,
  },
  ALTERNATIVE_CONTEXT_OBSERVED: {
    label: "Alternative context observed",
    buildDescription: () =>
      "Alternative scenario structural evidence or status changed relative to the prior snapshot.",
  },
  COUNTER_TRANSITION_OBSERVED: {
    label: "Counter transition observed",
    buildDescription: () =>
      "A counter-direction LTF structural transition was observed against the current primary context.",
  },
  SUPPORTING_TRANSITION_OBSERVED: {
    label: "Supporting transition observed",
    buildDescription: () =>
      "A structural transition observation aligned with the primary scenario context was recorded.",
  },
  STRUCTURAL_CONDITION_CHANGED: {
    label: "Structural condition changed",
    buildDescription: (c) =>
      `Structural condition status changed from ${c.prevCondition ?? "NOT ESTABLISHED"} to ${c.currCondition ?? "NOT ESTABLISHED"}.`,
  },
  INVALIDATION_REFERENCE_CHANGED: {
    label: "Invalidation reference changed",
    buildDescription: (c) =>
      c.invalidationAmbiguous
        ? "Structural invalidation reference became ambiguous relative to the prior snapshot."
        : "Structural invalidation reference changed relative to the prior snapshot.",
  },
  LOCATION_CHANGED: {
    label: "Market location changed",
    buildDescription: (c) =>
      `Market location changed from ${c.prevLocation ?? "UNRESOLVED"} to ${c.currLocation ?? "UNRESOLVED"}.`,
  },
  MTF_ALIGNMENT_CHANGED: {
    label: "MTF alignment changed",
    buildDescription: (c) =>
      `Structure alignment changed from ${c.prevAlignment ?? "UNRESOLVED"} to ${c.currAlignment ?? "UNRESOLVED"}.`,
  },
  PLANNING_REFERENCE_CHANGED: {
    label: "Planning reference changed",
    buildDescription: () => "Planning reference prices or reaction reference set changed.",
  },
  EVIDENCE_CHANGED: {
    label: "Evidence changed",
    buildDescription: () => "New scenario evidence was recorded on the timeline.",
  },
  REASSESSMENT_REQUIRED: {
    label: "Reassessment required",
    buildDescription: (c) => c.reassessmentReason ?? "Context transition reassessment flag is set.",
  },
  CONTEXT_STABLE: {
    label: "Context stable",
    buildDescription: () => "No material structural context change was observed.",
  },
  UNRESOLVED_CHANGE: {
    label: "Unresolved change",
    buildDescription: () => "Change could not be classified with available read-model inputs.",
  },
};

interface ReasonBuildContext {
  prevHtf: string | null;
  currHtf: string | null;
  prevLtf: string | null;
  currLtf: string | null;
  prevPrimary: string | null;
  currPrimary: string | null;
  prevCondition: string | null;
  currCondition: string | null;
  prevLocation: string | null;
  currLocation: string | null;
  prevAlignment: string | null;
  currAlignment: string | null;
  invalidationAmbiguous: boolean;
  reassessmentReason: string | null;
}

interface DetectedReviewItem {
  state: StructuralReviewState;
  code: StructuralReviewReasonCode;
  targets: StructuralReviewTarget[];
}

function mapChangeCode(code: ScenarioTimelineChangeCode | string): string | null {
  switch (code) {
    case "HTF_TREND_CHANGED":
      return "HTF trend changed";
    case "LTF_TREND_CHANGED":
      return "LTF trend changed";
    case "PRIMARY_CHANGED":
      return "Primary scenario changed";
    case "PRIMARY_STATUS_CHANGED":
      return "Primary status changed";
    case "ALTERNATIVE_CHANGED":
      return "Alternative changed";
    case "ALTERNATIVE_STATUS_CHANGED":
      return "Alternative status changed";
    case "ALTERNATIVE_ADDED":
      return "Alternative context became available";
    case "ALTERNATIVE_REMOVED":
      return "Alternative removed";
    case "MTF_ALIGNMENT_CHANGED":
      return "MTF alignment changed";
    case "INVALIDATION_CHANGED":
      return "Invalidation changed";
    case "EVIDENCE_ADDED":
      return "Evidence added";
    case "EVIDENCE_REMOVED":
      return "Evidence removed";
    case "LIQUIDITY_CONTEXT_CHANGED":
      return "Liquidity context changed";
    case "INITIAL_SNAPSHOT":
      return null;
    default:
      return String(code).replace(/_/g, " ").toLowerCase();
  }
}

function snapshotFromDecision(
  decision: MarketStructureDecisionContext,
  planning: MarketStructureTradePlanningContext | null | undefined
): StructuralReviewContextSnapshot {
  const ms = decision.marketState;
  const loc = decision.marketLocationSection;
  const primaryPlan = planning?.primaryPlanning;
  return {
    htfTrend: ms.htfTrend,
    ltfTrend: ms.ltfTrend,
    primaryScenarioFamily: ms.primaryScenarioFamily,
    primaryScenarioStatus: ms.primaryScenarioStatus,
    alternativeScenarioFamily: ms.alternativeScenarioFamily,
    alternativeScenarioStatus: ms.alternativeScenarioStatus,
    structureAlignment: ms.structureAlignment,
    marketLocation: loc.ltfClassification ?? loc.htfClassification ?? ms.currentMarketLocationSummary,
    structuralConditionStatus: primaryPlan?.structuralCondition.status ?? null,
    structuralConditionLabel: primaryPlan?.structuralCondition.descriptiveLabel ?? null,
    invalidationStatus: primaryPlan?.structuralInvalidation.status ?? null,
    planningReferenceKind: planning?.candidatePlanningReference.kind ?? null,
  };
}

function planningFingerprint(plan: MarketStructureTradePlanningContext | null | undefined): string {
  if (!plan) {
    return "";
  }
  const p = plan.primaryPlanning;
  const inv = p?.structuralInvalidation;
  const invPart = inv
    ? `${inv.status}|${inv.candidateCount}|${inv.referencePrice}|${inv.candidates.map((c) => `${c.kind}:${c.price}`).join(",")}`
    : "";
  const reactions = plan.potentialReactionReferences
    .map((r) => `${r.referenceId}:${r.price}`)
    .sort()
    .join("|");
  const cond = p?.structuralCondition.status ?? "";
  const cand = `${plan.candidatePlanningReference.kind}:${plan.candidatePlanningReference.price}`;
  return `${cond}#${invPart}#${reactions}#${cand}`;
}

function invalidationAmbiguityIncreased(
  prev: MarketStructureTradePlanningContext | null | undefined,
  curr: MarketStructureTradePlanningContext | null | undefined
): boolean {
  const pCount = prev?.primaryPlanning?.structuralInvalidation.candidateCount ?? 0;
  const cCount = curr?.primaryPlanning?.structuralInvalidation.candidateCount ?? 0;
  const pStatus = prev?.primaryPlanning?.structuralInvalidation.status ?? "";
  const cStatus = curr?.primaryPlanning?.structuralInvalidation.status ?? "";
  return (
    cCount > pCount ||
    (cStatus.includes("AMBIGUOUS") && !pStatus.includes("AMBIGUOUS")) ||
    curr?.planningStatus === "STRUCTURAL_REFERENCE_AMBIGUOUS"
  );
}

function targetsForCode(code: StructuralReviewReasonCode): StructuralReviewTarget[] {
  switch (code) {
    case "HTF_TREND_CHANGED":
      return ["HTF_STRUCTURE", "SCENARIO", "MTF_ALIGNMENT"];
    case "LTF_TREND_CHANGED":
      return ["LTF_STRUCTURE", "SCENARIO", "MTF_ALIGNMENT"];
    case "PRIMARY_SCENARIO_CHANGED":
      return ["SCENARIO", "HTF_STRUCTURE", "LTF_STRUCTURE", "PLANNING_CONTEXT"];
    case "ALTERNATIVE_CONTEXT_OBSERVED":
      return ["SCENARIO", "ALTERNATIVE_CONTEXT", "LTF_STRUCTURE"];
    case "COUNTER_TRANSITION_OBSERVED":
      return ["SCENARIO", "LTF_STRUCTURE", "ALTERNATIVE_CONTEXT", "PLANNING_CONTEXT"];
    case "SUPPORTING_TRANSITION_OBSERVED":
      return ["SCENARIO", "LTF_STRUCTURE", "STRUCTURAL_CONDITION", "PLANNING_CONTEXT"];
    case "STRUCTURAL_CONDITION_CHANGED":
      return ["STRUCTURAL_CONDITION", "LTF_STRUCTURE", "PLANNING_REFERENCES"];
    case "INVALIDATION_REFERENCE_CHANGED":
      return ["INVALIDATION_REFERENCE", "PLANNING_REFERENCES", "SCENARIO"];
    case "LOCATION_CHANGED":
      return ["MARKET_LOCATION", "SCENARIO"];
    case "MTF_ALIGNMENT_CHANGED":
      return ["MTF_ALIGNMENT", "HTF_STRUCTURE", "LTF_STRUCTURE"];
    case "PLANNING_REFERENCE_CHANGED":
      return ["PLANNING_REFERENCES", "PLANNING_CONTEXT"];
    case "EVIDENCE_CHANGED":
      return ["SCENARIO", "LTF_STRUCTURE"];
    case "REASSESSMENT_REQUIRED":
      return ["SCENARIO", "PLANNING_CONTEXT", "LTF_STRUCTURE"];
    default:
      return ["SCENARIO"];
  }
}

function stateForCode(code: StructuralReviewReasonCode): StructuralReviewState {
  switch (code) {
    case "PRIMARY_SCENARIO_CHANGED":
      return "PRIMARY_CONTEXT_CHANGED";
    case "COUNTER_TRANSITION_OBSERVED":
      return "COUNTER_CONTEXT_REVIEW";
    case "INVALIDATION_REFERENCE_CHANGED":
      return "INVALIDATION_CONTEXT_CHANGED";
    case "STRUCTURAL_CONDITION_CHANGED":
      return "STRUCTURAL_CONDITION_REVIEW";
    case "LOCATION_CHANGED":
      return "LOCATION_CONTEXT_CHANGED";
    case "PLANNING_REFERENCE_CHANGED":
      return "PLANNING_REFERENCE_CHANGED";
    case "ALTERNATIVE_CONTEXT_OBSERVED":
      return "COUNTER_CONTEXT_REVIEW";
    case "SUPPORTING_TRANSITION_OBSERVED":
      return "STRUCTURAL_CONDITION_REVIEW";
    case "HTF_TREND_CHANGED":
    case "LTF_TREND_CHANGED":
    case "MTF_ALIGNMENT_CHANGED":
    case "EVIDENCE_CHANGED":
    case "REASSESSMENT_REQUIRED":
      return "REVIEW_REQUIRED";
    default:
      return "REVIEW_REQUIRED";
  }
}

function detectItems(input: BuildMarketStructureStructuralReviewContextInput): DetectedReviewItem[] {
  const items: DetectedReviewItem[] = [];
  const prev = input.previousDecisionContext;
  const curr = input.currentDecisionContext;
  if (!prev) {
    return items;
  }

  const prevMs = prev.marketState;
  const currMs = curr.marketState;
  const reasonCtx: ReasonBuildContext = {
    prevHtf: prevMs.htfTrend,
    currHtf: currMs.htfTrend,
    prevLtf: prevMs.ltfTrend,
    currLtf: currMs.ltfTrend,
    prevPrimary: prevMs.primaryScenarioFamily,
    currPrimary: currMs.primaryScenarioFamily,
    prevCondition:
      input.previousTradePlanningContext?.primaryPlanning?.structuralCondition.status ?? null,
    currCondition:
      input.currentTradePlanningContext?.primaryPlanning?.structuralCondition.status ?? null,
    prevLocation:
      prev.marketLocationSection.ltfClassification ?? prev.marketLocationSection.htfClassification,
    currLocation:
      curr.marketLocationSection.ltfClassification ?? curr.marketLocationSection.htfClassification,
    prevAlignment: prevMs.structureAlignment,
    currAlignment: currMs.structureAlignment,
    invalidationAmbiguous: invalidationAmbiguityIncreased(
      input.previousTradePlanningContext,
      input.currentTradePlanningContext
    ),
    reassessmentReason:
      input.currentContextTransition?.reassessment.reason ??
      input.currentTradePlanningContext?.reassessment.reason ??
      null,
  };

  const push = (code: StructuralReviewReasonCode) => {
    items.push({
      code,
      state: stateForCode(code),
      targets: targetsForCode(code),
    });
  };

  if (prevMs.htfTrend !== currMs.htfTrend) {
    push("HTF_TREND_CHANGED");
  }
  if (prevMs.ltfTrend !== currMs.ltfTrend) {
    push("LTF_TREND_CHANGED");
  }
  if (prevMs.primaryScenarioFamily !== currMs.primaryScenarioFamily) {
    push("PRIMARY_SCENARIO_CHANGED");
  }
  if (prevMs.structureAlignment !== currMs.structureAlignment) {
    push("MTF_ALIGNMENT_CHANGED");
  }

  const prevLoc = reasonCtx.prevLocation;
  const currLoc = reasonCtx.currLocation;
  if (prevLoc && currLoc && prevLoc !== currLoc) {
    push("LOCATION_CHANGED");
  }

  const transitionState = input.currentContextTransition?.state;
  if (transitionState === "COUNTER_TRANSITION_OBSERVED") {
    push("COUNTER_TRANSITION_OBSERVED");
  }
  if (transitionState === "SUPPORTING_TRANSITION_OBSERVED") {
    push("SUPPORTING_TRANSITION_OBSERVED");
  }
  if (transitionState === "ALTERNATIVE_CONTEXT_OBSERVED") {
    push("ALTERNATIVE_CONTEXT_OBSERVED");
  }

  const reassessment =
    input.currentContextTransition?.reassessment.required === true ||
    input.currentTradePlanningContext?.reassessment.required === true;
  if (reassessment) {
    push("REASSESSMENT_REQUIRED");
  }

  const prevCond = reasonCtx.prevCondition;
  const currCond = reasonCtx.currCondition;
  if (prevCond && currCond && prevCond !== currCond) {
    push("STRUCTURAL_CONDITION_CHANGED");
  } else if (prevCond === "NOT_OBSERVED" && currCond === "OBSERVED") {
    push("STRUCTURAL_CONDITION_CHANGED");
  }

  const prevInv = input.previousTradePlanningContext?.primaryPlanning?.structuralInvalidation;
  const currInv = input.currentTradePlanningContext?.primaryPlanning?.structuralInvalidation;
  if (prevInv && currInv) {
    const invChanged =
      prevInv.status !== currInv.status ||
      prevInv.referencePrice !== currInv.referencePrice ||
      prevInv.candidateCount !== currInv.candidateCount;
    if (invChanged || reasonCtx.invalidationAmbiguous) {
      push("INVALIDATION_REFERENCE_CHANGED");
    }
  }

  const prevFp = planningFingerprint(input.previousTradePlanningContext);
  const currFp = planningFingerprint(input.currentTradePlanningContext);
  if (prevFp && currFp && prevFp !== currFp) {
    const alreadyInv =
      items.some((i) => i.code === "INVALIDATION_REFERENCE_CHANGED") ||
      items.some((i) => i.code === "STRUCTURAL_CONDITION_CHANGED");
    if (!alreadyInv) {
      push("PLANNING_REFERENCE_CHANGED");
    }
  }

  if (curr.timeline.evidenceAdded.length > 0) {
    const onlyEvidence =
      items.length === 0 &&
      curr.timeline.changeCodes.some((c) => c === "EVIDENCE_ADDED" || c === "EVIDENCE_REMOVED");
    if (onlyEvidence || curr.timeline.evidenceAdded.length > 0) {
      const hasStructuralEvidence = curr.timeline.evidenceAdded.some(
        (e) => e.includes("TRANSITION") || e.includes("COUNTER")
      );
      if (hasStructuralEvidence && !items.some((i) => i.code.includes("TRANSITION"))) {
        push("EVIDENCE_CHANGED");
      }
    }
  }

  return items;
}

function pickState(items: DetectedReviewItem[]): StructuralReviewState {
  if (!items.length) {
    return "NO_REVIEW_CHANGE";
  }
  let best: StructuralReviewState = "NO_REVIEW_CHANGE";
  let bestP = STATE_PRIORITY.NO_REVIEW_CHANGE;
  for (const item of items) {
    const p = STATE_PRIORITY[item.state];
    if (p < bestP) {
      bestP = p;
      best = item.state;
    }
  }
  return best;
}

function buildWhatChanged(input: BuildMarketStructureStructuralReviewContextInput): string[] {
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
  const prev = input.previousDecisionContext;
  const curr = input.currentDecisionContext;
  if (prev) {
    const p = prev.marketState;
    const c = curr.marketState;
    if (p.htfTrend !== c.htfTrend) {
      changes.push(`HTF trend: ${p.htfTrend ?? "UNRESOLVED"} → ${c.htfTrend ?? "UNRESOLVED"}`);
    }
    if (p.ltfTrend !== c.ltfTrend) {
      changes.push(`LTF trend: ${p.ltfTrend ?? "UNRESOLVED"} → ${c.ltfTrend ?? "UNRESOLVED"}`);
    }
    if (p.primaryScenarioFamily !== c.primaryScenarioFamily) {
      changes.push(
        `Primary: ${p.primaryScenarioFamily ?? "NOT ESTABLISHED"} → ${c.primaryScenarioFamily ?? "NOT ESTABLISHED"}`
      );
    }
    const prevCond =
      input.previousTradePlanningContext?.primaryPlanning?.structuralCondition.status ?? null;
    const currCond =
      input.currentTradePlanningContext?.primaryPlanning?.structuralCondition.status ?? null;
    if (prevCond && currCond && prevCond !== currCond) {
      changes.push(`Structural condition: ${prevCond} → ${currCond}`);
    }
    const prevLoc = prev.marketLocationSection.ltfClassification;
    const currLoc = curr.marketLocationSection.ltfClassification;
    if (prevLoc && currLoc && prevLoc !== currLoc) {
      changes.push(`Location: ${prevLoc} → ${currLoc}`);
    }
  }
  return [...new Set(changes)].sort((a, b) => a.localeCompare(b));
}

function buildComparison(
  prevSnap: StructuralReviewContextSnapshot | null,
  currSnap: StructuralReviewContextSnapshot
): StructuralReviewComparisonField[] {
  const fields: StructuralReviewComparisonField[] = [];
  const add = (field: string, previous: string | null, current: string | null) => {
    if (previous !== current) {
      fields.push({ field, previous, current });
    }
  };
  if (prevSnap) {
    add("HTF", prevSnap.htfTrend, currSnap.htfTrend);
    add("LTF", prevSnap.ltfTrend, currSnap.ltfTrend);
    add("Primary", prevSnap.primaryScenarioFamily, currSnap.primaryScenarioFamily);
    add("Primary status", prevSnap.primaryScenarioStatus, currSnap.primaryScenarioStatus);
    add("Alternative", prevSnap.alternativeScenarioFamily, currSnap.alternativeScenarioFamily);
    add("Structural condition", prevSnap.structuralConditionStatus, currSnap.structuralConditionStatus);
    add("Location", prevSnap.marketLocation, currSnap.marketLocation);
    add("Invalidation", prevSnap.invalidationStatus, currSnap.invalidationStatus);
    add("MTF alignment", prevSnap.structureAlignment, currSnap.structureAlignment);
  }
  return fields;
}

function priorityForState(state: StructuralReviewState): StructuralReviewPriority {
  switch (state) {
    case "PRIMARY_CONTEXT_CHANGED":
    case "COUNTER_CONTEXT_REVIEW":
      return "IMPORTANT";
    case "LOCATION_CONTEXT_CHANGED":
    case "PLANNING_REFERENCE_CHANGED":
    case "INVALIDATION_CONTEXT_CHANGED":
    case "STRUCTURAL_CONDITION_REVIEW":
    case "REVIEW_REQUIRED":
      return "NORMAL";
    case "NO_REVIEW_CHANGE":
    case "INITIAL":
      return "NONE";
    default:
      return "NORMAL";
  }
}

function buildWhyReview(
  reasons: readonly StructuralReviewReason[],
  state: StructuralReviewState
): string[] {
  if (state === "NO_REVIEW_CHANGE") {
    return ["No material structural context change was observed."];
  }
  if (state === "INITIAL") {
    return ["Initial evaluation; no previous structural context snapshot for comparison."];
  }
  const lines = reasons.map((r) => {
    if (r.code === "CONTEXT_STABLE") {
      return r.description;
    }
    const desc = r.description.endsWith(".") ? r.description.slice(0, -1) : r.description;
    return `Review is required because ${desc.charAt(0).toLowerCase()}${desc.slice(1)}.`;
  });
  return [...new Set(lines)].sort((a, b) => a.localeCompare(b));
}

export function buildMarketStructureStructuralReviewContext(
  input: BuildMarketStructureStructuralReviewContextInput
): MarketStructureStructuralReviewContext {
  const unresolved: { code: string; message: string }[] = [];
  const limitations: string[] = [];
  const researchFlags = [
    "RESEARCH_REVIEW_CONTEXT_ONLY",
    "NO_TRADING_SIGNAL",
    "NO_PREDICTION",
    "NO_ENTRY_EXIT",
  ];

  const currDecision = input.currentDecisionContext;
  if (!currDecision?.marketState) {
    unresolved.push({ code: "CURRENT_DECISION_MISSING", message: "Current decision context is unavailable." });
  }

  const currentSnap = snapshotFromDecision(currDecision, input.currentTradePlanningContext);
  const previousSnap = input.previousDecisionContext
    ? snapshotFromDecision(input.previousDecisionContext, input.previousTradePlanningContext)
    : null;

  const timelineAvailable = currDecision.timeline.availability === "ACTIVE";

  if (!input.previousDecisionContext) {
    const reviewEvent: StructuralReviewEvent = {
      required: false,
      state: "INITIAL",
      priority: "NONE",
      reasons: [],
      whatChanged: [],
      why: ["Initial evaluation; no previous structural context snapshot for comparison."],
      reviewTargets: [],
      previous: null,
      current: currentSnap,
    };
    const out: MarketStructureStructuralReviewContext = {
      schemaVersion: MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_SCHEMA_VERSION,
      ruleId: MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_RULE_ID,
      reviewEvent,
      primaryScenarioFamily: currentSnap.primaryScenarioFamily,
      primaryScenarioStatus: currentSnap.primaryScenarioStatus,
      alternativeScenarioFamily: currentSnap.alternativeScenarioFamily,
      alternativeScenarioStatus: currentSnap.alternativeScenarioStatus,
      comparison: [],
      timelineAvailable,
      reassessmentRequired: false,
      reassessmentReason: null,
      limitations,
      researchFlags,
      unresolved,
    };
    assertNoForbiddenStructuralReviewContextKeys(out);
    assertNoForbiddenStructuralReviewContextTokens(JSON.stringify(out));
    return out;
  }

  if (!currDecision.primary.present && !currentSnap.primaryScenarioFamily) {
    const reviewEvent: StructuralReviewEvent = {
      required: false,
      state: "CONTEXT_UNRESOLVED",
      priority: "NORMAL",
      reasons: [
        {
          code: "UNRESOLVED_CHANGE",
          label: REASON_META.UNRESOLVED_CHANGE.label,
          description: REASON_META.UNRESOLVED_CHANGE.buildDescription({} as ReasonBuildContext),
        },
      ],
      whatChanged: [],
      why: ["Structural review context is unresolved because the current decision context is incomplete."],
      reviewTargets: ["SCENARIO"],
      previous: previousSnap,
      current: currentSnap,
    };
    const out: MarketStructureStructuralReviewContext = {
      schemaVersion: MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_SCHEMA_VERSION,
      ruleId: MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_RULE_ID,
      reviewEvent,
      primaryScenarioFamily: currentSnap.primaryScenarioFamily,
      primaryScenarioStatus: currentSnap.primaryScenarioStatus,
      alternativeScenarioFamily: currentSnap.alternativeScenarioFamily,
      alternativeScenarioStatus: currentSnap.alternativeScenarioStatus,
      comparison: buildComparison(previousSnap, currentSnap),
      timelineAvailable,
      reassessmentRequired: false,
      reassessmentReason: null,
      limitations,
      researchFlags,
      unresolved: [
        ...unresolved,
        { code: "PARTIAL_CURRENT", message: "Current decision context primary section is not established." },
      ],
    };
    assertNoForbiddenStructuralReviewContextKeys(out);
    assertNoForbiddenStructuralReviewContextTokens(JSON.stringify(out));
    return out;
  }

  const reasonCtx: ReasonBuildContext = {
    prevHtf: previousSnap?.htfTrend ?? null,
    currHtf: currentSnap.htfTrend,
    prevLtf: previousSnap?.ltfTrend ?? null,
    currLtf: currentSnap.ltfTrend,
    prevPrimary: previousSnap?.primaryScenarioFamily ?? null,
    currPrimary: currentSnap.primaryScenarioFamily,
    prevCondition: previousSnap?.structuralConditionStatus ?? null,
    currCondition: currentSnap.structuralConditionStatus,
    prevLocation: previousSnap?.marketLocation ?? null,
    currLocation: currentSnap.marketLocation,
    prevAlignment: previousSnap?.structureAlignment ?? null,
    currAlignment: currentSnap.structureAlignment,
    invalidationAmbiguous: invalidationAmbiguityIncreased(
      input.previousTradePlanningContext,
      input.currentTradePlanningContext
    ),
    reassessmentReason:
      input.currentContextTransition?.reassessment.reason ??
      input.currentTradePlanningContext?.reassessment.reason ??
      null,
  };

  const detected = detectItems(input);
  let state = pickState(detected);
  const whatChanged = buildWhatChanged(input);

  if (detected.length === 0 && whatChanged.length === 0) {
    state = "NO_REVIEW_CHANGE";
  }

  const reasonCodes = detected.length
    ? [...new Set(detected.map((d) => d.code))]
    : state === "NO_REVIEW_CHANGE"
      ? (["CONTEXT_STABLE"] as StructuralReviewReasonCode[])
      : (["UNRESOLVED_CHANGE"] as StructuralReviewReasonCode[]);

  const reasons: StructuralReviewReason[] = reasonCodes.map((code) => ({
    code,
    label: REASON_META[code].label,
    description: REASON_META[code].buildDescription(reasonCtx),
  }));

  const reviewTargets = [
    ...new Set(detected.flatMap((d) => d.targets)),
  ].sort() as StructuralReviewTarget[];

  const reviewRequired =
    state !== "NO_REVIEW_CHANGE" &&
    state !== "INITIAL" &&
    state !== "CONTEXT_UNRESOLVED" &&
    reasonCodes.some((c) => c !== "CONTEXT_STABLE");

  const reassessmentRequired =
    input.currentContextTransition?.reassessment.required === true ||
    input.currentTradePlanningContext?.reassessment.required === true;

  const reviewEvent: StructuralReviewEvent = {
    required: reviewRequired,
    state,
    priority: priorityForState(state),
    reasons,
    whatChanged,
    why: buildWhyReview(reasons, state),
    reviewTargets,
    previous: previousSnap,
    current: currentSnap,
  };

  const out: MarketStructureStructuralReviewContext = {
    schemaVersion: MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_RULE_ID,
    reviewEvent,
    primaryScenarioFamily: currentSnap.primaryScenarioFamily,
    primaryScenarioStatus: currentSnap.primaryScenarioStatus,
    alternativeScenarioFamily: currentSnap.alternativeScenarioFamily,
    alternativeScenarioStatus: currentSnap.alternativeScenarioStatus,
    comparison: buildComparison(previousSnap, currentSnap),
    timelineAvailable,
    reassessmentRequired,
    reassessmentReason: reasonCtx.reassessmentReason,
    limitations,
    researchFlags,
    unresolved,
  };

  assertNoForbiddenStructuralReviewContextKeys(out);
  assertNoForbiddenStructuralReviewContextTokens(JSON.stringify(out));
  return out;
}
