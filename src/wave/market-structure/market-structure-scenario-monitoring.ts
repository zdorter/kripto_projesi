import { createHash } from "node:crypto";
import type { MarketStructureScenarioInterpretationContext } from "./market-structure-scenario-interpretation-types";
import type {
  BuildScenarioInterpretationSnapshotInput,
  BuildScenarioMonitoringTimelineFromSnapshotsInput,
  ScenarioInterpretationSnapshot,
  ScenarioMonitoringTimeline,
  ScenarioMonitoringTransition,
  ScenarioMonitoringTransitionCode,
  ScenarioMonitoringTransitionRole,
} from "./market-structure-scenario-monitoring-types";
import {
  MARKET_STRUCTURE_SCENARIO_MONITORING_RULE_ID,
  MARKET_STRUCTURE_SCENARIO_MONITORING_SCHEMA_VERSION,
} from "./market-structure-scenario-monitoring-types";

function stableSortedJoin(values: readonly string[]): string {
  return [...values].sort().join("\u001f");
}

function fingerprintDigest(parts: Record<string, string | number | null>): string {
  const canonical = Object.keys(parts)
    .sort()
    .map((k) => `${k}=${parts[k]}`)
    .join("|");
  return createHash("sha256").update(canonical).digest("hex");
}

function scenarioRoleFingerprintPrefix(role: "primary" | "alternative"): string {
  return role;
}

function buildRoleFingerprintParts(
  role: "primary" | "alternative",
  ctx: MarketStructureScenarioInterpretationContext
): Record<string, string | number | null> {
  const scenario = role === "primary" ? ctx.primaryScenario : ctx.alternativeScenario;
  const prefix = scenarioRoleFingerprintPrefix(role);
  if (!scenario) {
    return {
      [`${prefix}Present`]: 0,
    };
  }
  const inv = scenario.structuralInvalidation;
  const mtf = scenario.mtfContext;
  return {
    [`${prefix}Present`]: 1,
    [`${prefix}Type`]: scenario.scenarioType,
    [`${prefix}Status`]: scenario.status,
    [`${prefix}HtfTrend`]: scenario.timeframeContext.htfTrendContext,
    [`${prefix}LtfTrend`]: scenario.timeframeContext.ltfTrendContext,
    [`${prefix}Required`]: stableSortedJoin(scenario.requiredTransitions),
    [`${prefix}Evidence`]: stableSortedJoin(scenario.observedEvidence),
    [`${prefix}InvStatus`]: inv.status,
    [`${prefix}InvSide`]: inv.side,
    [`${prefix}InvPrice`]: inv.referencePrice,
    [`${prefix}InvPivot`]: inv.pivotIndex,
    [`${prefix}InvCandidates`]: inv.candidateCount,
    [`${prefix}MtfStruct`]: mtf?.structureAlignment ?? null,
    [`${prefix}MtfLiqSide`]: mtf?.liquiditySideAlignment ?? null,
    [`${prefix}MtfLiqLife`]: mtf?.liquidityLifecycleAlignment ?? null,
  };
}

export function computeScenarioMonitoringSnapshotFingerprint(
  interpretation: MarketStructureScenarioInterpretationContext
): string {
  const parts: Record<string, string | number | null> = {
    ruleId: interpretation.ruleId,
    schemaVersion: interpretation.schemaVersion,
    htfTf: interpretation.htfTimeframeId,
    ltfTf: interpretation.ltfTimeframeId,
    globalEvidence: stableSortedJoin(interpretation.observedEvidence),
    unresolvedCount: interpretation.unresolved.length,
    unresolvedCodes: stableSortedJoin(interpretation.unresolved.map((u) => u.code)),
    ...buildRoleFingerprintParts("primary", interpretation),
    ...buildRoleFingerprintParts("alternative", interpretation),
  };
  return fingerprintDigest(parts);
}

export function buildScenarioInterpretationSnapshot(
  input: BuildScenarioInterpretationSnapshotInput
): ScenarioInterpretationSnapshot {
  const { interpretation, evaluationBarIndex, symbol = null } = input;
  return {
    schemaVersion: MARKET_STRUCTURE_SCENARIO_MONITORING_SCHEMA_VERSION,
    evaluationBarIndex,
    evaluationTimestamp: interpretation.evaluationTimestamp,
    symbol,
    htfTimeframeId: interpretation.htfTimeframeId,
    ltfTimeframeId: interpretation.ltfTimeframeId,
    interpretation,
    snapshotFingerprint: computeScenarioMonitoringSnapshotFingerprint(interpretation),
  };
}

function evidenceDiff(before: readonly string[], after: readonly string[]): readonly string[] {
  const beforeSet = new Set(before);
  const afterSet = new Set(after);
  const added = [...afterSet].filter((c) => !beforeSet.has(c)).sort();
  const removed = [...beforeSet].filter((c) => !afterSet.has(c)).sort();
  const lines: string[] = [];
  for (const c of added) {
    lines.push(`+${c}`);
  }
  for (const c of removed) {
    lines.push(`-${c}`);
  }
  return lines;
}

function unresolvedCodes(ctx: MarketStructureScenarioInterpretationContext): Set<string> {
  return new Set(ctx.unresolved.map((u) => u.code));
}

function pushStatusTransitionCodes(
  codes: ScenarioMonitoringTransitionCode[],
  role: "PRIMARY" | "ALTERNATIVE",
  before: string | undefined,
  after: string | undefined
): void {
  if (before === after || after === undefined) {
    return;
  }
  if (before === "WAITING_FOR_TRANSITION" && after === "ACTIVE_CONTEXT") {
    codes.push(
      role === "PRIMARY" ? "PRIMARY_STATUS_WAITING_TO_ACTIVE" : "ALTERNATIVE_STATUS_WAITING_TO_ACTIVE"
    );
    return;
  }
  if (before === "ACTIVE_CONTEXT" && after === "WAITING_FOR_TRANSITION") {
    codes.push(
      role === "PRIMARY" ? "PRIMARY_STATUS_ACTIVE_TO_WAITING" : "ALTERNATIVE_STATUS_ACTIVE_TO_WAITING"
    );
    return;
  }
  codes.push(role === "PRIMARY" ? "PRIMARY_STATUS_CHANGED" : "ALTERNATIVE_STATUS_CHANGED");
}

function invalidationChanged(
  before: MarketStructureScenarioInterpretationContext["primaryScenario"],
  after: MarketStructureScenarioInterpretationContext["primaryScenario"]
): boolean {
  const b = before?.structuralInvalidation;
  const a = after?.structuralInvalidation;
  if (!b && !a) {
    return false;
  }
  if (!b || !a) {
    return true;
  }
  return (
    b.status !== a.status ||
    b.side !== a.side ||
    b.referencePrice !== a.referencePrice ||
    b.pivotIndex !== a.pivotIndex ||
    b.candidateCount !== a.candidateCount
  );
}

function mtfChanged(
  before: MarketStructureScenarioInterpretationContext["primaryScenario"],
  after: MarketStructureScenarioInterpretationContext["primaryScenario"]
): {
  structure: boolean;
  liquiditySide: boolean;
  liquidityLifecycle: boolean;
} {
  const b = before?.mtfContext;
  const a = after?.mtfContext;
  return {
    structure: (b?.structureAlignment ?? null) !== (a?.structureAlignment ?? null),
    liquiditySide: (b?.liquiditySideAlignment ?? null) !== (a?.liquiditySideAlignment ?? null),
    liquidityLifecycle:
      (b?.liquidityLifecycleAlignment ?? null) !== (a?.liquidityLifecycleAlignment ?? null),
  };
}

export function diffScenarioMonitoringSnapshots(
  from: ScenarioInterpretationSnapshot,
  to: ScenarioInterpretationSnapshot
): ScenarioMonitoringTransition {
  const fromCtx = from.interpretation;
  const toCtx = to.interpretation;
  const codes: ScenarioMonitoringTransitionCode[] = [];
  const observedChanges: string[] = [];
  let role: ScenarioMonitoringTransitionRole = "GLOBAL";

  if (from.snapshotFingerprint !== to.snapshotFingerprint) {
    codes.push("GLOBAL_SNAPSHOT_CHANGED");
  }

  const globalEvidenceDelta = evidenceDiff(fromCtx.observedEvidence, toCtx.observedEvidence);
  if (globalEvidenceDelta.length > 0) {
    codes.push("EVIDENCE_CHANGED");
    observedChanges.push(...globalEvidenceDelta.map((l) => `global:${l}`));
  }

  const beforeUnresolved = unresolvedCodes(fromCtx);
  const afterUnresolved = unresolvedCodes(toCtx);
  const newUnresolved = [...afterUnresolved].filter((c) => !beforeUnresolved.has(c));
  if (newUnresolved.length > 0) {
    codes.push("UNRESOLVED_INCREASED");
    for (const c of newUnresolved.sort()) {
      observedChanges.push(`unresolved:+${c}`);
    }
  }

  const pBefore = fromCtx.primaryScenario;
  const pAfter = toCtx.primaryScenario;
  const aBefore = fromCtx.alternativeScenario;
  const aAfter = toCtx.alternativeScenario;

  if ((pBefore?.timeframeContext.htfTrendContext ?? null) !== (pAfter?.timeframeContext.htfTrendContext ?? null)) {
    codes.push("HTF_TREND_CHANGED");
    role = "PRIMARY";
  }
  if ((pBefore?.timeframeContext.ltfTrendContext ?? null) !== (pAfter?.timeframeContext.ltfTrendContext ?? null)) {
    codes.push("LTF_TREND_CHANGED");
    role = role === "GLOBAL" ? "PRIMARY" : role;
  }

  if ((pBefore?.scenarioType ?? null) !== (pAfter?.scenarioType ?? null)) {
    codes.push("PRIMARY_FAMILY_CHANGED");
    role = "PRIMARY";
  }

  if (!aBefore && aAfter) {
    codes.push("ALTERNATIVE_ADDED");
    role = role === "PRIMARY" ? "BOTH" : role === "GLOBAL" ? "ALTERNATIVE" : role;
  } else if (aBefore && !aAfter) {
    codes.push("ALTERNATIVE_REMOVED");
    role = role === "PRIMARY" ? "BOTH" : role === "GLOBAL" ? "ALTERNATIVE" : role;
  } else if ((aBefore?.scenarioType ?? null) !== (aAfter?.scenarioType ?? null)) {
    codes.push("ALTERNATIVE_FAMILY_CHANGED");
    role = role === "PRIMARY" ? "BOTH" : "ALTERNATIVE";
  }

  pushStatusTransitionCodes(codes, "PRIMARY", pBefore?.status, pAfter?.status);
  if (pBefore?.status !== pAfter?.status) {
    role = role === "GLOBAL" ? "PRIMARY" : role;
    if (
      pBefore?.status === "WAITING_FOR_TRANSITION" &&
      pAfter?.status === "ACTIVE_CONTEXT" &&
      (pAfter?.requiredTransitions.length ?? 0) > 0 &&
      !(pAfter?.requiredTransitions.length === 1 && pAfter.requiredTransitions[0] === "NONE")
    ) {
      codes.push("REQUIRED_TRANSITION_OBSERVED");
    }
  }

  pushStatusTransitionCodes(codes, "ALTERNATIVE", aBefore?.status, aAfter?.status);
  if (aBefore?.status !== aAfter?.status && aAfter) {
    role = role === "PRIMARY" ? "BOTH" : role === "GLOBAL" ? "ALTERNATIVE" : role;
  }

  if (invalidationChanged(pBefore, pAfter)) {
    codes.push("INVALIDATION_REFERENCE_CHANGED");
    role = role === "GLOBAL" ? "PRIMARY" : role;
  }

  const mtf = mtfChanged(pBefore, pAfter);
  if (mtf.structure) {
    codes.push("MTF_STRUCTURE_ALIGNMENT_CHANGED");
  }
  if (mtf.liquiditySide) {
    codes.push("MTF_LIQUIDITY_SIDE_ALIGNMENT_CHANGED");
  }
  if (mtf.liquidityLifecycle) {
    codes.push("MTF_LIQUIDITY_LIFECYCLE_ALIGNMENT_CHANGED");
  }

  const primaryEvidenceDelta = evidenceDiff(
    pBefore?.observedEvidence ?? [],
    pAfter?.observedEvidence ?? []
  );
  if (primaryEvidenceDelta.length > 0) {
    if (!codes.includes("EVIDENCE_CHANGED")) {
      codes.push("EVIDENCE_CHANGED");
    }
    observedChanges.push(...primaryEvidenceDelta.map((l) => `primary:${l}`));
  }

  const alternativeEvidenceDelta = evidenceDiff(
    aBefore?.observedEvidence ?? [],
    aAfter?.observedEvidence ?? []
  );
  if (alternativeEvidenceDelta.length > 0) {
    if (!codes.includes("EVIDENCE_CHANGED")) {
      codes.push("EVIDENCE_CHANGED");
    }
    observedChanges.push(...alternativeEvidenceDelta.map((l) => `alternative:${l}`));
  }

  const uniqueCodes = [...new Set(codes)] as ScenarioMonitoringTransitionCode[];

  return {
    fromEvaluationBarIndex: from.evaluationBarIndex,
    toEvaluationBarIndex: to.evaluationBarIndex,
    fromFingerprint: from.snapshotFingerprint,
    toFingerprint: to.snapshotFingerprint,
    role,
    transitionCodes: uniqueCodes,
    observedChanges,
    descriptiveNote:
      uniqueCodes.length === 0
        ? "No observed scenario monitoring change between evaluations."
        : "Observed descriptive scenario monitoring change between evaluations (not causal).",
  };
}

function assertSnapshotsSorted(snapshots: readonly ScenarioInterpretationSnapshot[]): void {
  for (let i = 1; i < snapshots.length; i++) {
    if (snapshots[i]!.evaluationBarIndex <= snapshots[i - 1]!.evaluationBarIndex) {
      throw new Error(
        `scenario monitoring snapshots must be strictly increasing by evaluationBarIndex at index ${i}`
      );
    }
  }
}

export function buildScenarioMonitoringTimelineFromSnapshots(
  input: BuildScenarioMonitoringTimelineFromSnapshotsInput
): ScenarioMonitoringTimeline {
  const snapshots = [...input.snapshots];
  if (snapshots.length === 0) {
    throw new Error("scenario monitoring timeline requires at least one snapshot");
  }
  assertSnapshotsSorted(snapshots);

  const first = snapshots[0]!;
  const last = snapshots[snapshots.length - 1]!;
  const symbol = input.symbol ?? first.symbol ?? last.symbol ?? null;

  const transitions: ScenarioMonitoringTransition[] = [];
  for (let i = 1; i < snapshots.length; i++) {
    const transition = diffScenarioMonitoringSnapshots(snapshots[i - 1]!, snapshots[i]!);
    if (transition.transitionCodes.length > 0) {
      transitions.push(transition);
    }
  }

  return {
    schemaVersion: MARKET_STRUCTURE_SCENARIO_MONITORING_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_SCENARIO_MONITORING_RULE_ID,
    symbol,
    htfTimeframeId: first.htfTimeframeId,
    ltfTimeframeId: first.ltfTimeframeId,
    snapshots,
    transitions,
    limitations: [
      "Descriptive scenario monitoring only; not a trade signal or setup detector.",
      "INVALIDATED scenario status is not emitted by MSL-16; structural breach tracking is NOT ESTABLISHED.",
      "Timeline diffs consecutive evaluation snapshots; orchestration (9F/MSL-16) is outside this module.",
    ],
    unresolved: last.interpretation.unresolved,
    researchFlags: [
      "scenario_monitoring_v1",
      "no_trade_signal",
      "no_setup",
      "no_alert",
      "manual_review_only",
    ],
  };
}

export {
  MARKET_STRUCTURE_SCENARIO_MONITORING_RULE_ID,
  MARKET_STRUCTURE_SCENARIO_MONITORING_SCHEMA_VERSION,
} from "./market-structure-scenario-monitoring-types";
