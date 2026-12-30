export interface MarketStructureUiScenarioTimelineSnapshotView {
  evaluationHeader: string;
  htfTrend: string;
  ltfTrend: string;
  primaryLine: string;
  alternativeLine: string;
  requiredTransitions: readonly string[];
  invalidationSummary: string;
  invalidationNote: string;
  liquiditySummary: string;
  mtfAlignmentSummary: string;
  unresolvedItems: readonly string[];
}

export interface MarketStructureUiScenarioTimelineEntryView {
  evaluationHeader: string;
  changeCodes: readonly string[];
  changeSummary: string;
}

export interface MarketStructureUiScenarioTimelinePanel {
  availability: "EMPTY" | "SINGLE" | "MULTI";
  disclaimer: string;
  researchBanner: string;
  current: MarketStructureUiScenarioTimelineSnapshotView | null;
  previous: MarketStructureUiScenarioTimelineSnapshotView | null;
  changeCodes: readonly string[];
  whatChanged: readonly string[];
  whyChanged: readonly string[];
  evidenceAdded: readonly string[];
  evidenceRemoved: readonly string[];
  recentEntries: readonly MarketStructureUiScenarioTimelineEntryView[];
  descriptiveObservationNote: string;
}
