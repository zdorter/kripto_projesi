export interface MarketStructureUiTradePlanningContextPanel {
  disclaimer: string;
  researchBanner: string;
  htfTrend: string;
  ltfTrend: string;
  primaryScenario: string;
  alternativeScenario: string;
  planningSide: string;
  structuralCondition: string;
  structuralConditionStatus: string;
  invalidationSummary: string;
  invalidationStatus: string;
  invalidationCandidates: readonly string[];
  currentPrice: string;
  planningReferenceKind: string;
  structuralReferences: readonly string[];
  potentialReactions: readonly string[];
  riskDistance: string;
  riskRewardRows: readonly string[];
  planningStatus: string;
  reassessmentRequired: boolean;
  reassessmentReason: string;
  alternativePlanningSide: string;
  alternativeCondition: string;
  importantNote: string;
}
