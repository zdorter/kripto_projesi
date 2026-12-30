import type { ScenarioStructuralInvalidationReference } from "./market-structure-scenario-interpretation-types";
import type {
  BuildScenarioTimelineReadModelInput,
  ProjectScenarioTimelineSnapshotInput,
  ScenarioTimelineChangeCode,
  ScenarioTimelineEntryV1,
  ScenarioTimelineLiquiditySnapshot,
  ScenarioTimelineReadModelV1,
  ScenarioTimelineSnapshotDiffV1,
  ScenarioTimelineSnapshotV1,
} from "./market-structure-scenario-timeline-types";
import {
  MARKET_STRUCTURE_SCENARIO_TIMELINE_RULE_ID,
  MARKET_STRUCTURE_SCENARIO_TIMELINE_SCHEMA_VERSION,
} from "./market-structure-scenario-timeline-types";

function sortedCopy(values: readonly string[]): string[] {
  return [...values].sort();
}

function liquidityFromPrimary(
  liq: NonNullable<
    import("./market-structure-scenario-interpretation-types").MarketStructureScenarioInterpretation["liquidityContext"]
  >
): ScenarioTimelineLiquiditySnapshot {
  return {
    bslCandidateCount: liq.bslCandidateCount,
    sslCandidateCount: liq.sslCandidateCount,
    sweepCount: liq.sweepCount,
    takenCount: liq.takenCount,
    reclaimCount: liq.reclaimCount,
    observedInteractionFamilies: sortedCopy(liq.observedInteractionFamilies),
    descriptiveNote: liq.descriptiveNote,
  };
}

function invKey(inv: ScenarioStructuralInvalidationReference | null): string {
  if (!inv) {
    return "null";
  }
  return [
    inv.status,
    inv.side,
    inv.referencePrice,
    inv.pivotIndex,
    inv.candidateCount,
  ].join("|");
}

function liquidityKey(liq: ScenarioTimelineLiquiditySnapshot | null): string {
  if (!liq) {
    return "null";
  }
  return [
    liq.bslCandidateCount,
    liq.sslCandidateCount,
    liq.sweepCount,
    liq.takenCount,
    liq.reclaimCount,
    sortedCopy(liq.observedInteractionFamilies).join(","),
    liq.descriptiveNote,
  ].join("|");
}

function requiredKey(values: readonly string[]): string {
  return sortedCopy(values).join("\u001f");
}

export function projectScenarioTimelineSnapshot(
  input: ProjectScenarioTimelineSnapshotInput
): ScenarioTimelineSnapshotV1 {
  const { interpretation, evaluationBarIndex } = input;
  const primary = interpretation.primaryScenario;
  const alternative = interpretation.alternativeScenario;
  return {
    schemaVersion: MARKET_STRUCTURE_SCENARIO_TIMELINE_SCHEMA_VERSION,
    evaluationBarIndex,
    evaluationTimestamp: interpretation.evaluationTimestamp,
    htfTimeframeId: interpretation.htfTimeframeId,
    ltfTimeframeId: interpretation.ltfTimeframeId,
    htfTrend: primary?.timeframeContext.htfTrendContext ?? null,
    ltfTrend: primary?.timeframeContext.ltfTrendContext ?? null,
    primaryFamily: primary?.scenarioType ?? null,
    primaryStatus: primary?.status ?? null,
    alternativeFamily: alternative?.scenarioType ?? null,
    alternativeStatus: alternative?.status ?? null,
    globalObservedEvidence: sortedCopy(interpretation.observedEvidence),
    primaryObservedEvidence: sortedCopy(primary?.observedEvidence ?? []),
    alternativeObservedEvidence: sortedCopy(alternative?.observedEvidence ?? []),
    requiredTransitions: [...(primary?.requiredTransitions ?? [])],
    structuralInvalidation: primary?.structuralInvalidation ?? null,
    liquidityContext: primary ? liquidityFromPrimary(primary.liquidityContext) : null,
    mtfStructureAlignment: primary?.mtfContext?.structureAlignment ?? null,
    mtfLiquiditySideAlignment: primary?.mtfContext?.liquiditySideAlignment ?? null,
    mtfLiquidityLifecycleAlignment: primary?.mtfContext?.liquidityLifecycleAlignment ?? null,
    unresolved: [...interpretation.unresolved].sort((a, b) => {
      if (a.code !== b.code) {
        return a.code.localeCompare(b.code);
      }
      return a.message.localeCompare(b.message);
    }),
  };
}

function evidenceDelta(
  before: readonly string[],
  after: readonly string[]
): { added: string[]; removed: string[] } {
  const b = new Set(before);
  const a = new Set(after);
  return {
    added: [...a].filter((c) => !b.has(c)).sort(),
    removed: [...b].filter((c) => !a.has(c)).sort(),
  };
}

function unresolvedCodeDelta(
  before: readonly { code: string }[],
  after: readonly { code: string }[]
): { added: string[]; removed: string[] } {
  const b = new Set(before.map((u) => u.code));
  const a = new Set(after.map((u) => u.code));
  return {
    added: [...a].filter((c) => !b.has(c)).sort(),
    removed: [...b].filter((c) => !a.has(c)).sort(),
  };
}

function formatTrend(value: string | null): string {
  return value ?? "UNRESOLVED";
}

function buildWhatChangedLines(
  codes: readonly ScenarioTimelineChangeCode[],
  prev: ScenarioTimelineSnapshotV1 | null,
  next: ScenarioTimelineSnapshotV1,
  evidenceAdded: readonly string[],
  evidenceRemoved: readonly string[]
): string[] {
  const lines: string[] = [];
  if (codes.includes("INITIAL_SNAPSHOT")) {
    lines.push("Initial scenario timeline snapshot at this evaluation.");
    return lines;
  }
  if (!prev) {
    return lines;
  }
  if (codes.includes("HTF_TREND_CHANGED")) {
    lines.push(`HTF trend: ${formatTrend(prev.htfTrend)} → ${formatTrend(next.htfTrend)}.`);
  }
  if (codes.includes("LTF_TREND_CHANGED")) {
    lines.push(`LTF trend: ${formatTrend(prev.ltfTrend)} → ${formatTrend(next.ltfTrend)}.`);
  }
  if (codes.includes("PRIMARY_CHANGED")) {
    lines.push(
      `Primary family: ${prev.primaryFamily ?? "—"} → ${next.primaryFamily ?? "—"}.`
    );
  }
  if (codes.includes("PRIMARY_STATUS_CHANGED")) {
    lines.push(
      `Primary status: ${prev.primaryStatus ?? "—"} → ${next.primaryStatus ?? "—"}.`
    );
  }
  if (codes.includes("ALTERNATIVE_ADDED")) {
    lines.push(`Alternative scenario appeared (${next.alternativeFamily ?? "—"}).`);
  }
  if (codes.includes("ALTERNATIVE_REMOVED")) {
    lines.push("Alternative scenario no longer present.");
  }
  if (codes.includes("ALTERNATIVE_CHANGED")) {
    lines.push(
      `Alternative family: ${prev.alternativeFamily ?? "—"} → ${next.alternativeFamily ?? "—"}.`
    );
  }
  if (codes.includes("ALTERNATIVE_STATUS_CHANGED")) {
    lines.push(
      `Alternative status: ${prev.alternativeStatus ?? "—"} → ${next.alternativeStatus ?? "—"}.`
    );
  }
  if (codes.includes("REQUIRED_TRANSITION_CHANGED")) {
    lines.push(
      `Required transition list changed (${requiredKey(prev.requiredTransitions)} → ${requiredKey(next.requiredTransitions)}).`
    );
  }
  if (codes.includes("INVALIDATION_CHANGED")) {
    lines.push("Structural invalidation reference changed (descriptive reference only).");
  }
  if (codes.includes("MTF_ALIGNMENT_CHANGED")) {
    lines.push("MTF alignment passthrough changed.");
  }
  if (codes.includes("LIQUIDITY_CONTEXT_CHANGED")) {
    lines.push("Liquidity context counts or observed interaction families changed.");
  }
  if (codes.includes("UNRESOLVED_CHANGED")) {
    lines.push("Unresolved items changed.");
  }
  if (evidenceAdded.length) {
    lines.push(`Evidence added: ${evidenceAdded.join(", ")}.`);
  }
  if (evidenceRemoved.length) {
    lines.push(`Evidence removed: ${evidenceRemoved.join(", ")}.`);
  }
  return lines;
}

function buildWhyChangedLines(
  codes: readonly ScenarioTimelineChangeCode[],
  prev: ScenarioTimelineSnapshotV1 | null,
  next: ScenarioTimelineSnapshotV1
): string[] {
  if (codes.includes("INITIAL_SNAPSHOT") || !prev) {
    return [
      "Descriptive snapshot at evaluation; no prior snapshot in this timeline window.",
    ];
  }
  const lines: string[] = [];

  if (codes.includes("PRIMARY_CHANGED")) {
    if (codes.includes("HTF_TREND_CHANGED")) {
      lines.push(
        `Primary scenario changed from ${prev.primaryFamily ?? "—"} to ${next.primaryFamily ?? "—"} because HTF trend changed from ${formatTrend(prev.htfTrend)} to ${formatTrend(next.htfTrend)}.`
      );
    } else if (codes.includes("LTF_TREND_CHANGED")) {
      lines.push(
        `Primary scenario changed from ${prev.primaryFamily ?? "—"} to ${next.primaryFamily ?? "—"} with LTF trend change from ${formatTrend(prev.ltfTrend)} to ${formatTrend(next.ltfTrend)} (field observation only).`
      );
    } else {
      lines.push(
        `Primary scenario family changed from ${prev.primaryFamily ?? "—"} to ${next.primaryFamily ?? "—"} based on observed MSL-16 scenario fields.`
      );
    }
  } else if (
    next.primaryFamily === prev.primaryFamily &&
    (codes.includes("EVIDENCE_ADDED") || codes.includes("EVIDENCE_REMOVED"))
  ) {
    lines.push(
      `Primary scenario remains ${next.primaryFamily ?? "—"}; observed evidence changed.`
    );
  }

  if (codes.includes("PRIMARY_STATUS_CHANGED") && !codes.includes("PRIMARY_CHANGED")) {
    lines.push(
      `Primary status changed from ${prev.primaryStatus ?? "—"} to ${next.primaryStatus ?? "—"} based on LTF structure transition fields in MSL-16.`
    );
  }

  if (codes.includes("ALTERNATIVE_ADDED")) {
    lines.push(
      `Alternative scenario is present because HTF trend context supports an alternative family (${next.alternativeFamily ?? "—"}).`
    );
  }
  if (codes.includes("ALTERNATIVE_REMOVED")) {
    lines.push(
      "Alternative scenario is absent because MSL-16 alternative read-model is null at this evaluation."
    );
  }
  if (codes.includes("ALTERNATIVE_CHANGED")) {
    lines.push(
      `Alternative scenario family changed from ${prev.alternativeFamily ?? "—"} to ${next.alternativeFamily ?? "—"} (descriptive field change).`
    );
  }

  if (codes.includes("REQUIRED_TRANSITION_CHANGED")) {
    lines.push(
      "Required transition list reflects MSL-16 continuation/reversal rules at this evaluation."
    );
  }
  if (codes.includes("INVALIDATION_CHANGED")) {
    lines.push(
      "Structural invalidation reference updated from HTF protected level candidates (not a trade stop). "
    );
  }
  if (codes.includes("MTF_ALIGNMENT_CHANGED")) {
    lines.push("MTF alignment passthrough fields changed; not recomputed in timeline layer.");
  }
  if (codes.includes("LIQUIDITY_CONTEXT_CHANGED")) {
    lines.push("Liquidity context is descriptive observation from MSL-16 liquidityContext.");
  }
  if (codes.includes("UNRESOLVED_CHANGED")) {
    lines.push("Unresolved list changed from MSL-16 surface/scenario unresolved items.");
  }

  if (lines.length === 0 && codes.length === 0) {
    lines.push("No semantic field changes detected between consecutive snapshots.");
  }

  return lines;
}

export function diffScenarioTimelineSnapshots(
  previous: ScenarioTimelineSnapshotV1 | null,
  next: ScenarioTimelineSnapshotV1
): ScenarioTimelineSnapshotDiffV1 {
  if (!previous) {
    return {
      fromEvaluationBarIndex: null,
      toEvaluationBarIndex: next.evaluationBarIndex,
      changeCodes: ["INITIAL_SNAPSHOT"],
      evidenceAdded: [],
      evidenceRemoved: [],
      unresolvedAdded: [],
      unresolvedRemoved: [],
      whatChangedLines: buildWhatChangedLines(["INITIAL_SNAPSHOT"], null, next, [], []),
      whyChangedLines: buildWhyChangedLines(["INITIAL_SNAPSHOT"], null, next),
    };
  }

  const codes: ScenarioTimelineChangeCode[] = [];
  const primaryEvidence = evidenceDelta(previous.primaryObservedEvidence, next.primaryObservedEvidence);
  const globalEvidence = evidenceDelta(previous.globalObservedEvidence, next.globalObservedEvidence);
  const evidenceAdded = sortedCopy([
    ...new Set([...primaryEvidence.added, ...globalEvidence.added]),
  ]);
  const evidenceRemoved = sortedCopy([
    ...new Set([...primaryEvidence.removed, ...globalEvidence.removed]),
  ]);
  const unresolvedDelta = unresolvedCodeDelta(previous.unresolved, next.unresolved);

  if (previous.htfTrend !== next.htfTrend) {
    codes.push("HTF_TREND_CHANGED");
  }
  if (previous.ltfTrend !== next.ltfTrend) {
    codes.push("LTF_TREND_CHANGED");
  }
  if (previous.primaryFamily !== next.primaryFamily) {
    codes.push("PRIMARY_CHANGED");
  } else if (previous.primaryStatus !== next.primaryStatus) {
    codes.push("PRIMARY_STATUS_CHANGED");
  }
  if (!previous.alternativeFamily && next.alternativeFamily) {
    codes.push("ALTERNATIVE_ADDED");
  } else if (previous.alternativeFamily && !next.alternativeFamily) {
    codes.push("ALTERNATIVE_REMOVED");
  } else if (previous.alternativeFamily !== next.alternativeFamily) {
    codes.push("ALTERNATIVE_CHANGED");
  } else if (previous.alternativeStatus !== next.alternativeStatus) {
    codes.push("ALTERNATIVE_STATUS_CHANGED");
  }
  if (requiredKey(previous.requiredTransitions) !== requiredKey(next.requiredTransitions)) {
    codes.push("REQUIRED_TRANSITION_CHANGED");
  }
  if (invKey(previous.structuralInvalidation) !== invKey(next.structuralInvalidation)) {
    codes.push("INVALIDATION_CHANGED");
  }
  if (
    previous.mtfStructureAlignment !== next.mtfStructureAlignment ||
    previous.mtfLiquiditySideAlignment !== next.mtfLiquiditySideAlignment ||
    previous.mtfLiquidityLifecycleAlignment !== next.mtfLiquidityLifecycleAlignment
  ) {
    codes.push("MTF_ALIGNMENT_CHANGED");
  }
  if (liquidityKey(previous.liquidityContext) !== liquidityKey(next.liquidityContext)) {
    codes.push("LIQUIDITY_CONTEXT_CHANGED");
  }
  if (evidenceAdded.length) {
    codes.push("EVIDENCE_ADDED");
  }
  if (evidenceRemoved.length) {
    codes.push("EVIDENCE_REMOVED");
  }
  if (
    unresolvedDelta.added.length ||
    unresolvedDelta.removed.length ||
    previous.unresolved.length !== next.unresolved.length
  ) {
    codes.push("UNRESOLVED_CHANGED");
  }

  const uniqueCodes = [...new Set(codes)] as ScenarioTimelineChangeCode[];

  return {
    fromEvaluationBarIndex: previous.evaluationBarIndex,
    toEvaluationBarIndex: next.evaluationBarIndex,
    changeCodes: uniqueCodes,
    evidenceAdded,
    evidenceRemoved,
    unresolvedAdded: unresolvedDelta.added,
    unresolvedRemoved: unresolvedDelta.removed,
    whatChangedLines: buildWhatChangedLines(
      uniqueCodes,
      previous,
      next,
      evidenceAdded,
      evidenceRemoved
    ),
    whyChangedLines: buildWhyChangedLines(uniqueCodes, previous, next),
  };
}

function assertSnapshotsSorted(snapshots: readonly ScenarioTimelineSnapshotV1[]): void {
  for (let i = 1; i < snapshots.length; i++) {
    const a = snapshots[i - 1]!;
    const b = snapshots[i]!;
    if (a.evaluationBarIndex > b.evaluationBarIndex) {
      throw new Error("scenario timeline snapshots must be sorted by evaluationBarIndex ascending");
    }
    if (
      a.evaluationBarIndex === b.evaluationBarIndex &&
      (a.evaluationTimestamp ?? 0) > (b.evaluationTimestamp ?? 0)
    ) {
      throw new Error("scenario timeline snapshots with same E must be sorted by timestamp ascending");
    }
  }
}

export function buildScenarioTimelineReadModel(
  input: BuildScenarioTimelineReadModelInput
): ScenarioTimelineReadModelV1 {
  const snapshots = [...input.snapshots];
  if (snapshots.length === 0) {
    return {
      schemaVersion: MARKET_STRUCTURE_SCENARIO_TIMELINE_SCHEMA_VERSION,
      ruleId: MARKET_STRUCTURE_SCENARIO_TIMELINE_RULE_ID,
      entries: [],
      current: null,
      previous: null,
      limitations: [
        "Descriptive scenario timeline only; not a trade signal or setup detector.",
        "INVALIDATED scenario status is not emitted by MSL-16 today.",
      ],
      researchFlags: ["scenario_timeline_v1", "no_trade_signal", "no_setup", "manual_review_only"],
    };
  }

  assertSnapshotsSorted(snapshots);

  const entries: ScenarioTimelineEntryV1[] = snapshots.map((snapshot, index) => {
    const prev = index > 0 ? snapshots[index - 1]! : null;
    const diffFromPrevious = diffScenarioTimelineSnapshots(prev, snapshot);
    if (index > 0 && diffFromPrevious.changeCodes.length === 0) {
      return {
        snapshot,
        diffFromPrevious: {
          ...diffFromPrevious,
          whatChangedLines: ["No semantic field changes detected between consecutive snapshots."],
          whyChangedLines: ["Observed MSL-16 fields unchanged at consecutive evaluations."],
        },
      };
    }
    return { snapshot, diffFromPrevious };
  });

  const current = snapshots[snapshots.length - 1]!;
  const previous = snapshots.length > 1 ? snapshots[snapshots.length - 2]! : null;

  return {
    schemaVersion: MARKET_STRUCTURE_SCENARIO_TIMELINE_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_SCENARIO_TIMELINE_RULE_ID,
    entries,
    current,
    previous,
    limitations: [
      "Descriptive scenario timeline only; not a trade signal or setup detector.",
      "Explanations cite MSL-16 field changes only; not causal market forecasts.",
      "INVALIDATED scenario status is not emitted by MSL-16 today.",
    ],
    researchFlags: ["scenario_timeline_v1", "no_trade_signal", "no_setup", "manual_review_only"],
  };
}

export {
  MARKET_STRUCTURE_SCENARIO_TIMELINE_RULE_ID,
  MARKET_STRUCTURE_SCENARIO_TIMELINE_SCHEMA_VERSION,
} from "./market-structure-scenario-timeline-types";
