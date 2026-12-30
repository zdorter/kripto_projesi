import type { MarketStructureUiScenarioInterpretationPanel } from "./market-structure-ui-presenter-types";

export const MARKET_STRUCTURE_EDUCATIONAL_SCENARIO_CLARITY_SCHEMA_VERSION =
  "MSL-43_EDUCATIONAL_SCENARIO_CLARITY_V1" as const;

export type ScenarioSlotAvailability = "AVAILABLE" | "NOT_AVAILABLE";

export type ScenarioQuestionHAnswerability =
  | "ANSWERABLE"
  | "NOT_ESTABLISHED_DATA_NOT_AVAILABLE";

export interface EducationalScenarioClarityModel {
  schemaVersion: typeof MARKET_STRUCTURE_EDUCATIONAL_SCENARIO_CLARITY_SCHEMA_VERSION;
  panelPresent: boolean;
  primaryStatus: ScenarioSlotAvailability;
  alternativeStatus: ScenarioSlotAvailability;
  whatWouldChangeStatus: ScenarioSlotAvailability;
  primaryTypeLabel: string | null;
  alternativeTypeLabel: string | null;
  readingScenarioLines: readonly string[];
  questionH: ScenarioQuestionHAnswerability;
  questionHEvidence: string;
}

export interface BuildEducationalScenarioClarityInput {
  panel: MarketStructureUiScenarioInterpretationPanel | null;
  whatWouldChangeLines: readonly string[];
}

export interface Msl43EvaluationScenarioSnapshot {
  evaluationBarIndex: number;
  primaryStatus: ScenarioSlotAvailability;
  alternativeStatus: ScenarioSlotAvailability;
  whatWouldChangeStatus: ScenarioSlotAvailability;
  readingScenarioStatus: "PASS" | "NEEDS_UI_TUNING";
  answerabilityH: ScenarioQuestionHAnswerability;
  primaryTypeLabel: string | null;
  alternativeTypeLabel: string | null;
}

export interface Msl43ValidationSnapshot {
  schemaVersion: typeof MARKET_STRUCTURE_EDUCATIONAL_SCENARIO_CLARITY_SCHEMA_VERSION;
  symbol: string;
  checksum: string;
  evaluations: readonly Msl43EvaluationScenarioSnapshot[];
  validationStatus: "PASS" | "FAIL";
  regressionStatus: "PASS" | "FAIL";
  finalDecision:
    | "PRIMARY_ALTERNATIVE_CLARITY_FIXED"
    | "PRIMARY_ALTERNATIVE_DATA_NOT_AVAILABLE"
    | "NEEDS_FURTHER_UI_TUNING";
}
