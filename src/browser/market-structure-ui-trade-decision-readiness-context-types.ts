export interface MarketStructureUiTradeDecisionReadinessChecklistRow {
  mark: string;
  label: string;
  status: string;
  description: string;
}

export interface MarketStructureUiTradeDecisionReadinessPanel {
  disclaimer: string;
  researchBanner: string;
  readinessState: string;
  structureReadableNote: string;
  chartBadgeLabel: string | null;
  headline: string;
  currentContext: string;
  htf: string;
  ltf: string;
  alignment: string;
  location: string;
  primary: string;
  alternative: string;
  checklist: readonly MarketStructureUiTradeDecisionReadinessChecklistRow[];
  confirmed: readonly string[];
  notConfirmed: readonly string[];
  whatWouldClarify: readonly string[];
  warnings: readonly string[];
  supplementaryFib: string;
  supplementaryElliott: string;
  supplementaryLiquidity: string;
  educationalConclusion: string;
}
