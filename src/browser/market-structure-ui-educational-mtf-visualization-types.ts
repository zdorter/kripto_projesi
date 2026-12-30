import type { EducationalStructuralOverlayLevel } from "../wave/market-structure/market-structure-educational-structural-level-overlay-types";

export interface UiEducationalMtfVisualizationVisibility {
  masterEnabled: boolean;
  htfLevels: boolean;
  ltfStructure: boolean;
  structureLabels: boolean;
  bosChoch: boolean;
  protectedLevels: boolean;
  majorLevels: boolean;
  location: boolean;
  scenario: boolean;
  transition: boolean;
  review: boolean;
  planning: boolean;
  fibonacci: boolean;
  elliott: boolean;
}

export interface EducationalMtfChartBadge {
  id: string;
  text: string;
  anchor: "top-left" | "top-right" | "bottom-left";
  lineIndex: number;
}

export interface EducationalMtfStructureLabelMarker {
  barIndex: number;
  timeMs: number;
  price: number;
  label: string;
  timeframeId: string;
}

export interface EducationalMtfPanelSection {
  title: string;
  lines: readonly string[];
}

export interface EducationalMtfVisualizationModel {
  schemaVersion: "1.0";
  htfDataSourceLine: string;
  chartBadges: readonly EducationalMtfChartBadge[];
  structureLabelMarkers: readonly EducationalMtfStructureLabelMarker[];
  chartLevels: readonly EducationalStructuralOverlayLevel[];
  panelSections: readonly EducationalMtfPanelSection[];
  whatWouldChangeLines: readonly string[];
  enabledLayerIds: readonly string[];
  semanticGuards: {
    bullishIsNotLong: true;
    bearishIsNotShort: true;
    greenSupportIsNotLong: true;
    redResistanceIsNotShort: true;
    bosIsNotEntry: true;
    chochIsNotEntry: true;
    reviewIsNotTradeSignal: true;
  };
}
