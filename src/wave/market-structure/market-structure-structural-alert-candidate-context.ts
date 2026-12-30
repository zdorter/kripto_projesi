import type { MarketStructureDecisionContext } from "./market-structure-decision-context-types";
import type {
  AlertCandidatePriority,
  AlertCandidateState,
  AlertChangeLine,
  AlertContextSnapshot,
  AlertReason,
  AlertReasonCode,
  AlertType,
  BuildMarketStructureStructuralAlertCandidateContextInput,
  MarketStructureStructuralAlertCandidateContext,
} from "./market-structure-structural-alert-candidate-context-types";
import {
  MARKET_STRUCTURE_STRUCTURAL_ALERT_CANDIDATE_CONTEXT_RULE_ID,
  MARKET_STRUCTURE_STRUCTURAL_ALERT_CANDIDATE_CONTEXT_SCHEMA_VERSION,
} from "./market-structure-structural-alert-candidate-context-types";
import type { MarketStructureStructuralReviewContext } from "./market-structure-structural-review-context-types";
import type { StructuralReviewReasonCode } from "./market-structure-structural-review-context-types";
import type { StructuralReviewTarget } from "./market-structure-structural-review-context-types";
import type { MarketStructureTradePlanningContext } from "./market-structure-trade-planning-context-types";
import {
  assertNoForbiddenStructuralAlertCandidateContextKeys,
  assertNoForbiddenStructuralAlertCandidateContextTokens,
} from "./market-structure-structural-alert-candidate-context-forbidden";

const REASON_META: Record<
  AlertReasonCode,
  { label: string; priority: AlertCandidatePriority; alertType: AlertType }
> = {
  PRIMARY_CONTEXT_CHANGED: {
    label: "Primary context changed",
    priority: "IMPORTANT",
    alertType: "STRUCTURAL_CONTEXT_CHANGE",
  },
  COUNTER_CONTEXT_OBSERVED: {
    label: "Counter context observed",
    priority: "IMPORTANT",
    alertType: "COUNTER_CONTEXT_CHANGE",
  },
  STRUCTURAL_CONDITION_OBSERVED: {
    label: "Structural condition observed",
    priority: "IMPORTANT",
    alertType: "STRUCTURAL_CONDITION_CHANGE",
  },
  INVALIDATION_CONTEXT_CHANGED: {
    label: "Invalidation context changed",
    priority: "IMPORTANT",
    alertType: "INVALIDATION_CONTEXT_CHANGE",
  },
  LOCATION_CONTEXT_CHANGED: {
    label: "Location context changed",
    priority: "NORMAL",
    alertType: "LOCATION_CONTEXT_CHANGE",
  },
  PLANNING_REFERENCE_CHANGED: {
    label: "Planning reference changed",
    priority: "NORMAL",
    alertType: "PLANNING_CONTEXT_CHANGE",
  },
  HTF_CONTEXT_CHANGED: {
    label: "HTF context changed",
    priority: "IMPORTANT",
    alertType: "STRUCTURAL_CONTEXT_CHANGE",
  },
  LTF_CONTEXT_CHANGED: {
    label: "LTF context changed",
    priority: "NORMAL",
    alertType: "STRUCTURAL_CONTEXT_CHANGE",
  },
  MTF_ALIGNMENT_CHANGED: {
    label: "MTF alignment changed",
    priority: "NORMAL",
    alertType: "MTF_CONTEXT_CHANGE",
  },
  REASSESSMENT_REQUIRED: {
    label: "Reassessment required",
    priority: "IMPORTANT",
    alertType: "STRUCTURAL_CONTEXT_CHANGE",
  },
  LIQUIDITY_CONTEXT_CHANGE: {
    label: "Liquidity context changed",
    priority: "NORMAL",
    alertType: "STRUCTURAL_CONTEXT_CHANGE",
  },
};

const PRIORITY_RANK: Record<AlertCandidatePriority, number> = {
  IMPORTANT: 1,
  NORMAL: 2,
  NONE: 3,
};

function mapReviewReasonToAlert(code: StructuralReviewReasonCode): AlertReasonCode | null {
  switch (code) {
    case "PRIMARY_SCENARIO_CHANGED":
      return "PRIMARY_CONTEXT_CHANGED";
    case "COUNTER_TRANSITION_OBSERVED":
    case "ALTERNATIVE_CONTEXT_OBSERVED":
      return "COUNTER_CONTEXT_OBSERVED";
    case "STRUCTURAL_CONDITION_CHANGED":
    case "SUPPORTING_TRANSITION_OBSERVED":
      return "STRUCTURAL_CONDITION_OBSERVED";
    case "INVALIDATION_REFERENCE_CHANGED":
      return "INVALIDATION_CONTEXT_CHANGED";
    case "LOCATION_CHANGED":
      return "LOCATION_CONTEXT_CHANGED";
    case "PLANNING_REFERENCE_CHANGED":
      return "PLANNING_REFERENCE_CHANGED";
    case "HTF_TREND_CHANGED":
      return "HTF_CONTEXT_CHANGED";
    case "LTF_TREND_CHANGED":
      return "LTF_CONTEXT_CHANGED";
    case "MTF_ALIGNMENT_CHANGED":
      return "MTF_ALIGNMENT_CHANGED";
    case "REASSESSMENT_REQUIRED":
      return "REASSESSMENT_REQUIRED";
    case "EVIDENCE_CHANGED":
      return null;
    case "CONTEXT_STABLE":
    case "UNRESOLVED_CHANGE":
      return null;
    default:
      return null;
  }
}

function mapReviewStateToAlertReasons(
  review: MarketStructureStructuralReviewContext
): AlertReasonCode[] {
  const codes = new Set<AlertReasonCode>();
  for (const r of review.reviewEvent.reasons) {
    const mapped = mapReviewReasonToAlert(r.code);
    if (mapped) {
      codes.add(mapped);
    }
  }
  const state = review.reviewEvent.state;
  if (state === "PRIMARY_CONTEXT_CHANGED") {
    codes.add("PRIMARY_CONTEXT_CHANGED");
  }
  if (state === "COUNTER_CONTEXT_REVIEW") {
    codes.add("COUNTER_CONTEXT_OBSERVED");
  }
  if (state === "STRUCTURAL_CONDITION_REVIEW") {
    codes.add("STRUCTURAL_CONDITION_OBSERVED");
  }
  if (state === "INVALIDATION_CONTEXT_CHANGED") {
    codes.add("INVALIDATION_CONTEXT_CHANGED");
  }
  if (state === "LOCATION_CONTEXT_CHANGED") {
    codes.add("LOCATION_CONTEXT_CHANGED");
  }
  if (state === "PLANNING_REFERENCE_CHANGED") {
    codes.add("PLANNING_REFERENCE_CHANGED");
  }
  if (review.reassessmentRequired) {
    codes.add("REASSESSMENT_REQUIRED");
  }
  for (const line of review.reviewEvent.whatChanged) {
    if (line.toLowerCase().includes("liquidity")) {
      codes.add("LIQUIDITY_CONTEXT_CHANGE");
    }
  }
  return [...codes].sort();
}

function targetsForAlertReason(code: AlertReasonCode): StructuralReviewTarget[] {
  switch (code) {
    case "PRIMARY_CONTEXT_CHANGED":
      return ["SCENARIO", "HTF_STRUCTURE", "LTF_STRUCTURE", "PLANNING_CONTEXT"];
    case "COUNTER_CONTEXT_OBSERVED":
      return ["SCENARIO", "LTF_STRUCTURE", "ALTERNATIVE_CONTEXT", "PLANNING_CONTEXT"];
    case "STRUCTURAL_CONDITION_OBSERVED":
      return ["STRUCTURAL_CONDITION", "LTF_STRUCTURE", "PLANNING_CONTEXT"];
    case "INVALIDATION_CONTEXT_CHANGED":
      return ["INVALIDATION_REFERENCE", "PLANNING_CONTEXT"];
    case "LOCATION_CONTEXT_CHANGED":
      return ["MARKET_LOCATION", "PLANNING_CONTEXT"];
    case "PLANNING_REFERENCE_CHANGED":
      return ["PLANNING_REFERENCES", "PLANNING_CONTEXT"];
    case "HTF_CONTEXT_CHANGED":
      return ["HTF_STRUCTURE", "SCENARIO", "MTF_ALIGNMENT"];
    case "LTF_CONTEXT_CHANGED":
      return ["LTF_STRUCTURE", "SCENARIO", "MTF_ALIGNMENT"];
    case "MTF_ALIGNMENT_CHANGED":
      return ["MTF_ALIGNMENT", "HTF_STRUCTURE", "LTF_STRUCTURE"];
    case "REASSESSMENT_REQUIRED":
      return ["SCENARIO", "PLANNING_CONTEXT", "LTF_STRUCTURE"];
    case "LIQUIDITY_CONTEXT_CHANGE":
      return ["LIQUIDITY_CONTEXT", "SCENARIO"];
    default:
      return ["SCENARIO"];
  }
}

function buildSnapshot(
  input: BuildMarketStructureStructuralAlertCandidateContextInput,
  role: "current" | "previous"
): AlertContextSnapshot | null {
  const decision =
    role === "current" ? input.currentDecisionContext : input.previousDecisionContext;
  const planning =
    role === "current" ? input.currentTradePlanningContext : input.previousTradePlanningContext;
  const transition =
    role === "current" ? input.currentContextTransition : input.previousContextTransition;
  const timeline =
    role === "current" ? input.currentTimelineSnapshot : input.previousTimelineSnapshot;
  const review =
    role === "current" ? input.currentReviewContext : input.previousReviewContext;

  if (!decision && !review) {
    return null;
  }

  const ms = decision?.marketState;
  const snap = review?.reviewEvent.current;
  const prevSnap = review?.reviewEvent.previous;

  const useSnap = role === "current" ? snap : prevSnap;

  return {
    symbol: input.symbol ?? null,
    evaluationTimestamp: timeline?.evaluationTimestamp ?? null,
    evaluationBarIndex: timeline?.evaluationBarIndex ?? null,
    evaluationPrice: input.evaluationPrice ?? planning?.marketContext.evaluationPrice ?? null,
    htfTimeframeId: ms?.htfTimeframeId ?? null,
    ltfTimeframeId: ms?.ltfTimeframeId ?? null,
    htfTrend: useSnap?.htfTrend ?? ms?.htfTrend ?? null,
    ltfTrend: useSnap?.ltfTrend ?? ms?.ltfTrend ?? null,
    primaryScenarioFamily: useSnap?.primaryScenarioFamily ?? ms?.primaryScenarioFamily ?? null,
    primaryScenarioStatus: useSnap?.primaryScenarioStatus ?? ms?.primaryScenarioStatus ?? null,
    alternativeScenarioFamily:
      useSnap?.alternativeScenarioFamily ?? ms?.alternativeScenarioFamily ?? null,
    alternativeScenarioStatus:
      useSnap?.alternativeScenarioStatus ?? ms?.alternativeScenarioStatus ?? null,
    marketLocation: useSnap?.marketLocation ?? ms?.currentMarketLocationSummary ?? null,
    contextTransitionState: transition?.state ?? null,
    planningSide: planning?.primaryPlanning?.planningSide ?? null,
    structuralConditionStatus:
      useSnap?.structuralConditionStatus ??
      planning?.primaryPlanning?.structuralCondition.status ??
      null,
    reviewState: review?.reviewEvent.state ?? null,
  };
}

function buildChanges(
  input: BuildMarketStructureStructuralAlertCandidateContextInput
): AlertChangeLine[] {
  const review = input.currentReviewContext;
  const lines: AlertChangeLine[] = review.comparison.map((c) => ({
    field: c.field,
    previous: c.previous,
    current: c.current,
  }));
  const prev = review.reviewEvent.previous;
  const curr = review.reviewEvent.current;
  if (prev && lines.length === 0) {
    const add = (field: string, p: string | null | undefined, c: string | null | undefined) => {
      if ((p ?? null) !== (c ?? null)) {
        lines.push({ field, previous: p ?? null, current: c ?? null });
      }
    };
    add("HTF", prev.htfTrend, curr.htfTrend);
    add("LTF", prev.ltfTrend, curr.ltfTrend);
    add("Primary", prev.primaryScenarioFamily, curr.primaryScenarioFamily);
    add("Location", prev.marketLocation, curr.marketLocation);
    add("Structural condition", prev.structuralConditionStatus, curr.structuralConditionStatus);
  }
  return lines;
}

function invalidationFingerprint(planning: MarketStructureTradePlanningContext | null | undefined): string {
  const inv = planning?.primaryPlanning?.structuralInvalidation;
  if (!inv) {
    return "";
  }
  return `${inv.status}|${inv.candidateCount}|${inv.referencePrice}`;
}

function buildFingerprint(
  input: BuildMarketStructureStructuralAlertCandidateContextInput,
  alertType: AlertType,
  reasonCodes: readonly AlertReasonCode[]
): string {
  const symbol = input.symbol ?? "UNKNOWN";
  const bar = input.currentTimelineSnapshot?.evaluationBarIndex ?? "NA";
  const review = input.currentReviewContext;
  const curr = review.reviewEvent.current;
  const prev = review.reviewEvent.previous;
  const primaryDelta = `${prev?.primaryScenarioFamily ?? "—"}>${curr.primaryScenarioFamily ?? "—"}`;
  const changeCodes = (input.currentDecisionContext?.timeline.changeCodes ?? []).join(",");
  const inv = invalidationFingerprint(input.currentTradePlanningContext);
  return [
    alertType,
    symbol,
    `E=${bar}`,
    reasonCodes.join("+"),
    primaryDelta,
    curr.structuralConditionStatus ?? "",
    inv,
    curr.marketLocation ?? "",
    changeCodes,
  ].join("|");
}

function pickAlertType(reasonCodes: readonly AlertReasonCode[]): AlertType {
  for (const code of reasonCodes) {
    const t = REASON_META[code]?.alertType;
    if (t && t !== "STRUCTURAL_CONTEXT_CHANGE") {
      return t;
    }
  }
  return "STRUCTURAL_CONTEXT_CHANGE";
}

function pickPriority(reasonCodes: readonly AlertReasonCode[]): AlertCandidatePriority {
  let best: AlertCandidatePriority = "NONE";
  let rank = PRIORITY_RANK.NONE;
  for (const code of reasonCodes) {
    const p = REASON_META[code]?.priority ?? "NORMAL";
    const r = PRIORITY_RANK[p];
    if (r < rank) {
      rank = r;
      best = p;
    }
  }
  return reasonCodes.length ? best : "NONE";
}

function buildReasons(
  codes: readonly AlertReasonCode[],
  review: MarketStructureStructuralReviewContext
): AlertReason[] {
  const reviewByAlert = new Map<AlertReasonCode, string>();
  for (const rr of review.reviewEvent.reasons) {
    const mapped = mapReviewReasonToAlert(rr.code);
    if (mapped && !reviewByAlert.has(mapped)) {
      reviewByAlert.set(mapped, rr.description);
    }
  }
  return codes.map((code) => ({
    code,
    label: REASON_META[code].label,
    description:
      reviewByAlert.get(code) ??
      review.reviewEvent.why.find((w) => w.toLowerCase().includes(code.replace(/_/g, " ").toLowerCase())) ??
      REASON_META[code].label,
  }));
}

function buildSummary(
  symbol: string | null,
  reasons: readonly AlertReason[],
  review: MarketStructureStructuralReviewContext
): string {
  const sym = symbol ?? "Symbol";
  if (!reasons.length) {
    return `${sym}: No new structural alert candidate was observed.`;
  }
  const primary = reasons.find((r) => r.code === "PRIMARY_CONTEXT_CHANGED");
  if (primary) {
    return `${sym}: Primary scenario context changed. ${primary.description} Review required.`;
  }
  const counter = reasons.find((r) => r.code === "COUNTER_CONTEXT_OBSERVED");
  if (counter) {
    return `${sym}: Counter-direction structural evidence was observed. Review primary and alternative scenarios.`;
  }
  const cond = reasons.find((r) => r.code === "STRUCTURAL_CONDITION_OBSERVED");
  if (cond) {
    return `${sym}: Structural context changed. ${cond.description} Review the current scenario and planning context.`;
  }
  const first = reasons[0]!;
  return `${sym}: Structural context changed. ${first.description}`;
}

function unresolvedFromInput(input: BuildMarketStructureStructuralAlertCandidateContextInput): {
  code: string;
  message: string;
}[] {
  const u: { code: string; message: string }[] = [];
  if (!input.currentReviewContext) {
    u.push({ code: "REVIEW_MISSING", message: "Current structural review context is unavailable." });
  }
  if (input.currentReviewContext.reviewEvent.state === "CONTEXT_UNRESOLVED") {
    u.push({ code: "REVIEW_UNRESOLVED", message: "Structural review context is unresolved." });
  }
  return u;
}

export function buildMarketStructureStructuralAlertCandidateContext(
  input: BuildMarketStructureStructuralAlertCandidateContextInput
): MarketStructureStructuralAlertCandidateContext {
  const researchFlags = [
    "STRUCTURAL_ALERT_CANDIDATE_ONLY",
    "REVIEW_REQUIRED",
    "NO_TRADING_SIGNAL",
    "NO_PREDICTION",
    "NO_AUTOMATED_TRADE",
  ];
  const limitations: string[] = [];
  const unresolved = unresolvedFromInput(input);
  const review = input.currentReviewContext;
  const currentContext = buildSnapshot(input, "current")!;
  const previousContext = buildSnapshot(input, "previous");
  const changes = buildChanges(input);

  const emptyTrigger = (
    state: AlertCandidateState,
    priority: AlertCandidatePriority = "NONE"
  ): MarketStructureStructuralAlertCandidateContext["alertCandidate"] => ({
    isCandidate: false,
    state,
    priority,
    alertType: null,
  });

  if (!input.previousReviewContext && review.reviewEvent.state === "INITIAL") {
    const trigger = emptyTrigger("INITIAL");
    const out = assemble(input, trigger, [], [], currentContext, previousContext, changes, "", unresolved, limitations, researchFlags);
    return out;
  }

  if (review.reviewEvent.state === "CONTEXT_UNRESOLVED" || unresolved.length > 0) {
    const trigger = emptyTrigger("CONTEXT_UNRESOLVED", "NORMAL");
    const out = assemble(input, trigger, [], [], currentContext, previousContext, changes, "", unresolved, limitations, researchFlags);
    return out;
  }

  if (!review.reviewEvent.required || review.reviewEvent.state === "NO_REVIEW_CHANGE") {
    const trigger = emptyTrigger("NO_CANDIDATE");
    const out = assemble(
      input,
      trigger,
      [],
      [],
      currentContext,
      previousContext,
      changes,
      "",
      unresolved,
      limitations,
      researchFlags,
      false,
      null,
      "NEW",
      true
    );
    return out;
  }

  let reasonCodes = mapReviewStateToAlertReasons(review);
  reasonCodes = reasonCodes.filter((c) => c !== "LIQUIDITY_CONTEXT_CHANGE" || changes.some((x) => x.field.toLowerCase().includes("liquidity")));

  if (!reasonCodes.length) {
    const trigger = emptyTrigger("NO_CANDIDATE");
    const out = assemble(input, trigger, [], [], currentContext, previousContext, changes, "", unresolved, limitations, researchFlags);
    return out;
  }

  const alertType = pickAlertType(reasonCodes);
  const priority = pickPriority(reasonCodes);
  const fingerprint = buildFingerprint(input, alertType, reasonCodes);
  const reasons = buildReasons(reasonCodes, review);
  const reviewTargets = [
    ...new Set([
      ...reasonCodes.flatMap((c) => targetsForAlertReason(c)),
      ...review.reviewEvent.reviewTargets,
    ]),
  ].sort() as StructuralReviewTarget[];

  let state: AlertCandidateState = "CANDIDATE";
  let suppressed = false;
  let suppressionReason: string | null = null;
  let lifecycle: "NEW" | "CANDIDATE" | "SUPPRESSED" = "NEW";

  if (input.previousAlertFingerprint && input.previousAlertFingerprint === fingerprint) {
    state = "CANDIDATE_SUPPRESSED";
    suppressed = true;
    suppressionReason = "Same structural event fingerprint was already observed.";
    lifecycle = "SUPPRESSED";
  } else if (
    input.previousAlertFingerprint &&
    input.previousAlertFingerprint !== fingerprint
  ) {
    state = "CANDIDATE_UPDATED";
    lifecycle = "CANDIDATE";
  } else {
    lifecycle = "CANDIDATE";
  }

  const trigger = {
    isCandidate: state === "CANDIDATE" || state === "CANDIDATE_UPDATED",
    state,
    priority,
    alertType,
  };

  return assemble(
    input,
    trigger,
    reasons,
    reviewTargets,
    currentContext,
    previousContext,
    changes,
    fingerprint,
    unresolved,
    limitations,
    researchFlags,
    suppressed,
    suppressionReason,
    lifecycle
  );
}

function assemble(
  input: BuildMarketStructureStructuralAlertCandidateContextInput,
  trigger: MarketStructureStructuralAlertCandidateContext["alertCandidate"],
  reasons: AlertReason[],
  reviewTargets: StructuralReviewTarget[],
  currentContext: AlertContextSnapshot,
  previousContext: AlertContextSnapshot | null,
  changes: AlertChangeLine[],
  fingerprint: string,
  unresolved: { code: string; message: string }[],
  limitations: string[],
  researchFlags: string[],
  suppressed = false,
  suppressionReason: string | null = null,
  lifecycle: "NEW" | "CANDIDATE" | "SUPPRESSED" = "NEW",
  noCandidateSummary = false
): MarketStructureStructuralAlertCandidateContext {
  const planning = input.currentTradePlanningContext;
  const summary = noCandidateSummary
    ? `${input.symbol ?? "Symbol"}: No new structural alert candidate was observed.`
    : buildSummary(input.symbol ?? null, reasons, input.currentReviewContext);
  const title = "STRUCTURAL REVIEW";
  const notificationContext = {
    title,
    summary,
    reasons: reasons.map((r) => r.description),
    reviewTargets: reviewTargets.map((t) => t.replace(/_/g, " ")),
  };
  const notificationPayload = {
    channel: "STRUCTURAL_REVIEW" as const,
    symbol: input.symbol ?? null,
    timestamp: currentContext.evaluationTimestamp,
    evaluationPrice: currentContext.evaluationPrice,
    title,
    summary,
    reasons: notificationContext.reasons,
    reviewTargets: notificationContext.reviewTargets,
    fingerprint,
  };

  const out: MarketStructureStructuralAlertCandidateContext = {
    schemaVersion: MARKET_STRUCTURE_STRUCTURAL_ALERT_CANDIDATE_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_STRUCTURAL_ALERT_CANDIDATE_CONTEXT_RULE_ID,
    alertCandidate: trigger,
    trigger,
    currentContext,
    previousContext,
    changes,
    reasons,
    reviewTargets,
    planningContext: {
      planningSide: planning?.primaryPlanning?.planningSide ?? null,
      structuralConditionLabel: planning?.primaryPlanning?.structuralCondition.descriptiveLabel ?? null,
      structuralConditionStatus: planning?.primaryPlanning?.structuralCondition.status ?? null,
      invalidationStatus: planning?.primaryPlanning?.structuralInvalidation.status ?? null,
      planningStatus: planning?.planningStatus ?? null,
    },
    deduplication: {
      fingerprint,
      suppressed,
      suppressionReason,
      lifecycle,
    },
    notificationContext,
    notificationPayload,
    limitations,
    researchFlags,
    unresolved,
  };

  assertNoForbiddenStructuralAlertCandidateContextKeys(out);
  assertNoForbiddenStructuralAlertCandidateContextTokens(JSON.stringify(out));
  return out;
}
