import type { UiEducationalMasterModes } from "./market-structure-ui-educational-mode-consolidation-types";

export const MARKET_STRUCTURE_FINAL_EDUCATIONAL_UX_SCHEMA_VERSION =
  "MSL-48_FINAL_EDUCATIONAL_UX_V1" as const;

export const DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES: UiEducationalMasterModes = {
  structure: true,
  educationalReading: false,
  elliottFibonacci: false,
  advancedResearch: false,
};

export interface FinalEducationalUxViewMetrics {
  chartTimeframeId: "1H" | "4H";
  masterModes: UiEducationalMasterModes;
  visiblePriceLineKinds: readonly string[];
  priceLineCount: number;
  structureMarkerCount: number;
  htfHighVisible: boolean;
  htfLowVisible: boolean;
  majorSupportVisible: boolean;
  majorResistanceVisible: boolean;
  shVisible: boolean;
  slVisible: boolean;
  elliottCanvasVisible: boolean;
  fibCanvasVisible: boolean;
  collisionPairsResolved: readonly string[];
  panelSections: readonly string[];
}

export interface FinalEducationalUxReport {
  schemaVersion: typeof MARKET_STRUCTURE_FINAL_EDUCATIONAL_UX_SCHEMA_VERSION;
  fetchedAt: string;
  defaultMasters: UiEducationalMasterModes;
  symbols: Record<
    string,
    {
      structureView: FinalEducationalUxViewMetrics;
      readingView: FinalEducationalUxViewMetrics;
      efiView: FinalEducationalUxViewMetrics;
      advancedView: FinalEducationalUxViewMetrics;
    }
  >;
  frozenBtcResearchChecksum: string;
  finalDecision: "EDUCATIONAL_UX_READY" | "NEEDS_PRESENTATION_TUNING" | "NEEDS_DATA_INVESTIGATION";
  newMslLayerRequired: false;
}
