import type { MarketStructureDescriptiveConfluenceSurfaceContext } from "./market-structure-descriptive-confluence-surface-types";
import type { MarketStructureScenarioInterpretationContext } from "./market-structure-scenario-interpretation-types";
import type { TrendDirection } from "../types";

export const MARKET_STRUCTURE_MARKET_LOCATION_SCHEMA_VERSION = "1.0" as const;

export const MARKET_STRUCTURE_MARKET_LOCATION_RULE_ID =
  "MARKET_STRUCTURE_MARKET_LOCATION_DESCRIPTIVE_V1" as const;

export type MarketLocationClassification =
  | "ABOVE_STRUCTURE_RANGE"
  | "BELOW_STRUCTURE_RANGE"
  | "UPPER_STRUCTURE_REGION"
  | "LOWER_STRUCTURE_REGION"
  | "MIDDLE_STRUCTURE_REGION"
  | "BETWEEN_CONFIRMED_SWINGS"
  | "NO_ESTABLISHED_LOCATION";

export type MarketLocationComparisonRelationship = "ALIGNED" | "DIFFERENT" | "UNRESOLVED";

export type MarketLocationReferenceKind =
  | "PROTECTED_HIGH"
  | "PROTECTED_LOW"
  | "CONFIRMED_SH"
  | "CONFIRMED_SL";

export type MarketLocationReferenceStatus =
  | "SINGLE_REFERENCE"
  | "AMBIGUOUS"
  | "NOT_ESTABLISHED"
  | "ACTIVE"
  | "CANDIDATE"
  | "UNRESOLVED";

export interface MarketLocationReferenceLevel {
  kind: MarketLocationReferenceKind;
  timeframeId: string;
  price: number | null;
  pivotIndex: number | null;
  source: "MSL-9F_PROTECTED" | "MSL-9F_CHART_SPINE";
  status: MarketLocationReferenceStatus;
  candidateCount: number;
  structureLabel: string | null;
  descriptiveNote: string;
}

export interface MarketLocationTimeframeLeg {
  timeframeId: string;
  trendContext: TrendDirection | null;
  classification: MarketLocationClassification;
  classificationNote: string;
  referenceLevels: readonly MarketLocationReferenceLevel[];
  protectedHighStatus: MarketLocationReferenceStatus;
  protectedLowStatus: MarketLocationReferenceStatus;
  protectedHighCandidateCount: number;
  protectedLowCandidateCount: number;
  latestConfirmedSh: MarketLocationReferenceLevel | null;
  latestConfirmedSl: MarketLocationReferenceLevel | null;
  unresolvedNotes: readonly string[];
}

export interface MarketLocationScenarioSummary {
  primaryFamily: string | null;
  primaryStatus: string | null;
  alternativeFamily: string | null;
  alternativeStatus: string | null;
  descriptiveNote: string;
}

export interface MarketLocationLiquidityPassthrough {
  bslCandidateCount: number;
  sslCandidateCount: number;
  eqhObservationCount: number;
  eqlObservationCount: number;
  sweepCount: number;
  takenCount: number;
  reclaimCount: number;
  observedInteractionFamilies: readonly string[];
  descriptiveNote: string;
}

export interface MarketStructureMarketLocationContext {
  schemaVersion: typeof MARKET_STRUCTURE_MARKET_LOCATION_SCHEMA_VERSION;
  ruleId: typeof MARKET_STRUCTURE_MARKET_LOCATION_RULE_ID;
  evaluationBarIndex: number;
  evaluationTimestamp: number | null;
  evaluationPrice: number;
  htfTimeframeId: string;
  ltfTimeframeId: string;
  scenario: MarketLocationScenarioSummary;
  htfLeg: MarketLocationTimeframeLeg | null;
  ltfLeg: MarketLocationTimeframeLeg | null;
  locationComparison: MarketLocationComparisonRelationship;
  locationComparisonNote: string;
  liquidityContext: MarketLocationLiquidityPassthrough | null;
  limitations: readonly string[];
  researchFlags: readonly string[];
  unresolved: readonly { code: string; message: string }[];
}

export interface BuildMarketStructureMarketLocationContextInput {
  scenarioInterpretation: MarketStructureScenarioInterpretationContext;
  structureSurface: MarketStructureDescriptiveConfluenceSurfaceContext;
  evaluationPrice: number;
  /**
   * Chart overlay source from the same 9F bundle build (spine prices at E).
   * Not a separate swing detection pass.
   */
  chartOverlaySource?: import("./market-structure-chart-overlay-types").MarketStructureChartOverlaySourceV1 | null;
}
