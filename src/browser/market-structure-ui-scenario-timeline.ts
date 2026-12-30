import type { ScenarioTimelineReadModelV1, ScenarioTimelineSnapshotV1 } from "../wave/market-structure/market-structure-scenario-timeline-types";
import type {
  MarketStructureUiScenarioTimelineEntryView,
  MarketStructureUiScenarioTimelinePanel,
  MarketStructureUiScenarioTimelineSnapshotView,
} from "./market-structure-ui-scenario-timeline-types";

const TIMELINE_DISCLAIMER =
  "RESEARCH ONLY · No trading signal · No prediction · No entry/exit · Descriptive scenario timeline at evaluation.";

function formatUtcTimestamp(ms: number | null | undefined): string | null {
  if (ms == null || !Number.isFinite(ms)) {
    return null;
  }
  return new Date(ms).toISOString().replace("T", " ").replace(".000Z", " UTC");
}

function label(value: string | null | undefined): string {
  return value ? value.replace(/_/g, " ") : "—";
}

function formatSnapshotView(snapshot: ScenarioTimelineSnapshotV1): MarketStructureUiScenarioTimelineSnapshotView {
  const ts = formatUtcTimestamp(snapshot.evaluationTimestamp) ?? "—";
  const inv = snapshot.structuralInvalidation;
  const liq = snapshot.liquidityContext;
  const liqParts: string[] = [];
  if (liq) {
    if (liq.bslCandidateCount) {
      liqParts.push(`BSL ${liq.bslCandidateCount}`);
    }
    if (liq.sslCandidateCount) {
      liqParts.push(`SSL ${liq.sslCandidateCount}`);
    }
    if (liq.sweepCount) {
      liqParts.push(`sweep ${liq.sweepCount}`);
    }
    if (liq.takenCount) {
      liqParts.push(`taken ${liq.takenCount}`);
    }
    if (liq.reclaimCount) {
      liqParts.push(`reclaim ${liq.reclaimCount}`);
    }
  }
  return {
    evaluationHeader: `E=${snapshot.evaluationBarIndex} · ${ts}`,
    htfTrend: `${snapshot.htfTimeframeId} ${snapshot.htfTrend ?? "—"}`,
    ltfTrend: `${snapshot.ltfTimeframeId} ${snapshot.ltfTrend ?? "—"}`,
    primaryLine: `${label(snapshot.primaryFamily)} · ${label(snapshot.primaryStatus)}`,
    alternativeLine: snapshot.alternativeFamily
      ? `${label(snapshot.alternativeFamily)} · ${label(snapshot.alternativeStatus)}`
      : "—",
    requiredTransitions: snapshot.requiredTransitions.map((t) => t.replace(/_/g, " ")),
    invalidationSummary: inv ? label(inv.status) : "—",
    invalidationNote: inv?.descriptiveNote ?? "—",
    liquiditySummary: liqParts.length ? liqParts.join(" · ") : "—",
    mtfAlignmentSummary: [
      snapshot.mtfStructureAlignment ?? "—",
      snapshot.mtfLiquiditySideAlignment ?? "—",
      snapshot.mtfLiquidityLifecycleAlignment ?? "—",
    ].join(" / "),
    unresolvedItems: snapshot.unresolved.map((u) => `${u.code}: ${u.message}`),
  };
}

function renderEntryHeader(snapshot: ScenarioTimelineSnapshotV1): string {
  const ts = formatUtcTimestamp(snapshot.evaluationTimestamp) ?? "—";
  return `[E=${snapshot.evaluationBarIndex} | ${ts}]`;
}

export function presentScenarioTimelinePanel(
  model: ScenarioTimelineReadModelV1
): MarketStructureUiScenarioTimelinePanel {
  if (!model.current) {
    return {
      availability: "EMPTY",
      disclaimer: TIMELINE_DISCLAIMER,
      researchBanner: "SCENARIO TIMELINE · MANUAL REVIEW",
      current: null,
      previous: null,
      changeCodes: [],
      whatChanged: [],
      whyChanged: [],
      evidenceAdded: [],
      evidenceRemoved: [],
      recentEntries: [],
      descriptiveObservationNote:
        "Timeline populates as you refresh live data at new closed-bar evaluations (session memory only).",
    };
  }

  const current = formatSnapshotView(model.current);
  const previous = model.previous ? formatSnapshotView(model.previous) : null;
  const lastEntry = model.entries[model.entries.length - 1];
  const diff = lastEntry?.diffFromPrevious;

  const recentEntries: MarketStructureUiScenarioTimelineEntryView[] = model.entries
    .slice(-6)
    .reverse()
    .map((entry) => {
      const codes = entry.diffFromPrevious?.changeCodes ?? [];
      const summary =
        codes.length === 0
          ? "No semantic change from previous snapshot."
          : (entry.diffFromPrevious?.whatChangedLines ?? []).join(" ");
      return {
        evaluationHeader: renderEntryHeader(entry.snapshot),
        changeCodes: [...codes],
        changeSummary: summary || "—",
      };
    });

  return {
    availability: model.entries.length <= 1 ? "SINGLE" : "MULTI",
    disclaimer: TIMELINE_DISCLAIMER,
    researchBanner: "SCENARIO TIMELINE · MANUAL REVIEW",
    current,
    previous,
    changeCodes: [...(diff?.changeCodes ?? [])],
    whatChanged: [...(diff?.whatChangedLines ?? [])],
    whyChanged: [...(diff?.whyChangedLines ?? [])],
    evidenceAdded: [...(diff?.evidenceAdded ?? [])],
    evidenceRemoved: [...(diff?.evidenceRemoved ?? [])],
    recentEntries,
    descriptiveObservationNote:
      "All lines are descriptive observations from MSL-16 fields at evaluation; not trade instructions.",
  };
}
