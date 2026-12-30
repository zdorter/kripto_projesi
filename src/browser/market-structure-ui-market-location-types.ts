export interface MarketStructureUiMarketLocationReferenceRow {
  label: string;
  price: string;
  status: string;
  note: string;
}

export interface MarketStructureUiMarketLocationLegView {
  timeframeLabel: string;
  trend: string;
  classification: string;
  classificationNote: string;
  referenceRows: readonly MarketStructureUiMarketLocationReferenceRow[];
  protectedHighSummary: string;
  protectedLowSummary: string;
}

export interface MarketStructureUiMarketLocationPanel {
  disclaimer: string;
  researchBanner: string;
  evaluationPrice: string;
  evaluationHeader: string;
  scenarioPrimary: string;
  scenarioAlternative: string;
  htf: MarketStructureUiMarketLocationLegView | null;
  ltf: MarketStructureUiMarketLocationLegView | null;
  locationComparison: string;
  locationComparisonNote: string;
  liquiditySummary: string;
  liquidityInteractions: string;
  descriptiveNote: string;
}
