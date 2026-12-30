export const MSL55_FINAL_READING_FLOW_SCHEMA = "MSL-55_FINAL_READING_FLOW_V1" as const;

export const FINAL_READING_FLOW_STEP_COUNT = 14 as const;

export type FinalReadingStepAvailability =
  | "ANSWERABLE"
  | "UNRESOLVED"
  | "NOT_AVAILABLE"
  | "NOT ESTABLISHED";

export interface FinalReadingFlowStep {
  stepNumber: number;
  stepId: string;
  title: string;
  availability: FinalReadingStepAvailability;
  lines: readonly string[];
  hint?: string;
}

export interface FinalReadingFlowModel {
  schemaVersion: typeof MSL55_FINAL_READING_FLOW_SCHEMA;
  symbol: string;
  chartTimeframeId: "1H" | "4H";
  disclaimer: string;
  currentStepNumber: number;
  showAllSteps: boolean;
  steps: readonly FinalReadingFlowStep[];
  nextRecommendedStep: number | null;
  elliottCanvasVisible: false;
  fibHint: string;
  elliottHint: string;
}

export interface FinalReadingFlowUiState {
  currentStepNumber: number;
  showAllSteps: boolean;
}
