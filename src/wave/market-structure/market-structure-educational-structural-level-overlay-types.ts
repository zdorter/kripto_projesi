import type { MarketStructureDescriptiveConfluenceSurfaceContext } from "./market-structure-descriptive-confluence-surface-types";
import type { MarketStructureScenarioInterpretationContext } from "./market-structure-scenario-interpretation-types";
import type { ScenarioTimelineReadModelV1 } from "./market-structure-scenario-timeline-types";
import type { MarketStructureMarketLocationContext } from "./market-structure-market-location-types";
import type { MarketStructureDecisionContext } from "./market-structure-decision-context-types";
import type { MarketStructureContextTransition } from "./market-structure-context-transition-types";
import type { MarketStructureTradePlanningContext } from "./market-structure-trade-planning-context-types";
import type { MarketStructureStructuralReviewContext } from "./market-structure-structural-review-context-types";
import type { MarketStructureStructuralAlertCandidateContext } from "./market-structure-structural-alert-candidate-context-types";
import type { MarketStructureStructuralNotificationContext } from "./market-structure-structural-notification-context-types";
import type { MarketStructureEducationalOhlcvWindow } from "./market-structure-educational-ohlcv-window-types";
import type { MarketStructureChartOverlaySourceV1 } from "./market-structure-chart-overlay-types";

export const MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_LEVEL_OVERLAY_SCHEMA_VERSION =
  "1.0" as const;

export const MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_LEVEL_OVERLAY_RULE_ID =
  "MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_LEVEL_OVERLAY_DESCRIPTIVE_V1" as const;

/** Descriptive structural color — not trade direction. */
export type EducationalStructuralLevelColorRole =
  | "GREEN_SUPPORT"
  | "RED_RESISTANCE"
  | "BLUE_HTF_NEUTRAL"
  | "NEUTRAL_META";

export type EducationalStructuralLevelKind =
  | "CURRENT"
  | "MAJOR_SUPPORT"
  | "MAJOR_RESISTANCE"
  | "HTF_HIGH"
  | "HTF_LOW"
  | "PROTECTED_HIGH"
  | "PROTECTED_LOW"
  | "SH"
  | "SL"
  | "BOS_UP"
  | "BOS_DOWN"
  | "CHOCH"
  | "BSL"
  | "SSL";

export interface EducationalStructuralOverlayLevel {
  id: string;
  kind: EducationalStructuralLevelKind;
  priority: number;
  price: number | null;
  shortLabel: string;
  fullLabel: string;
  colorRole: EducationalStructuralLevelColorRole;
  source: string;
  timeframeId: string;
  status: string;
  barIndex: number | null;
  ambiguous: boolean;
  tooltipLines: readonly string[];
}

export type EducationalStructuralOverlayZoneKind = "HTF_STRUCTURAL_RANGE" | "LTF_STRUCTURAL_RANGE";

export interface EducationalStructuralOverlayZone {
  id: string;
  kind: EducationalStructuralOverlayZoneKind;
  topPrice: number;
  bottomPrice: number;
  shortLabel: string;
  colorRole: EducationalStructuralLevelColorRole;
}

export interface EducationalStructuralOverlayContextBadge {
  htfTimeframeId: string;
  ltfTimeframeId: string;
  htfTrendLabel: string | null;
  ltfTrendLabel: string | null;
  disclaimer: string;
}

export interface BuildMarketStructureEducationalStructuralLevelOverlayInput {
  symbol: string | null;
  evaluationBarIndex: number;
  evaluationPrice: number | null;
  evaluationTime: number | null;
  chartTimeframeId?: string;
  htfTimeframeId?: string;
  ltfTimeframeId?: string;
  structureSurface: MarketStructureDescriptiveConfluenceSurfaceContext | null;
  chartOverlaySource?: MarketStructureChartOverlaySourceV1 | null;
  scenarioInterpretation: MarketStructureScenarioInterpretationContext | null;
  scenarioTimeline: ScenarioTimelineReadModelV1 | null;
  marketLocation: MarketStructureMarketLocationContext | null;
  decisionContext: MarketStructureDecisionContext | null;
  contextTransition: MarketStructureContextTransition | null;
  tradePlanning: MarketStructureTradePlanningContext | null;
  structuralReview: MarketStructureStructuralReviewContext | null;
  structuralAlertCandidate: MarketStructureStructuralAlertCandidateContext | null;
  structuralNotification: MarketStructureStructuralNotificationContext | null;
  educationalOhlcvWindow: MarketStructureEducationalOhlcvWindow | null;
}

export interface MarketStructureEducationalStructuralLevelOverlay {
  schemaVersion: typeof MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_LEVEL_OVERLAY_SCHEMA_VERSION;
  ruleId: typeof MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_LEVEL_OVERLAY_RULE_ID;
  symbol: string | null;
  evaluation: {
    evaluationBarIndex: number;
    evaluationTime: number | null;
    evaluationPrice: number | null;
  };
  timeframe: {
    chartTimeframe: string;
    htfTimeframe: string;
    ltfTimeframe: string;
  };
  researchFlags: readonly string[];
  limitations: readonly string[];
  unresolved: readonly string[];
  contextBadge: EducationalStructuralOverlayContextBadge;
  levels: readonly EducationalStructuralOverlayLevel[];
  zones: readonly EducationalStructuralOverlayZone[];
  colorSemantics: {
    greenSupportMeans: string;
    redResistanceMeans: string;
    blueHtfMeans: string;
    notTradeDirection: true;
  };
}
