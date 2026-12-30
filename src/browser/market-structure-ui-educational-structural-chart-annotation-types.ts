import type { MarketStructureEducationalStructuralChartAnnotation } from "../wave/market-structure/market-structure-educational-structural-chart-annotation-types";

export type UiEducationalAnnotationVisibility = {
  enabled: boolean;
  structure: boolean;
  scenarios: boolean;
  watch: boolean;
  htfLtf: boolean;
  location: boolean;
  review: boolean;
  timeline: boolean;
};

export interface MarketStructureUiEducationalStructuralChartAnnotationPanel {
  annotation: MarketStructureEducationalStructuralChartAnnotation;
  visibility: UiEducationalAnnotationVisibility;
}
