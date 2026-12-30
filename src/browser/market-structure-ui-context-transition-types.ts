export interface MarketStructureUiContextTransitionPanel {
  disclaimer: string;
  researchBanner: string;
  state: string;
  previousPrimary: string;
  currentPrimary: string;
  previousHtfTrend: string;
  currentHtfTrend: string;
  previousLtfTrend: string;
  currentLtfTrend: string;
  transitionDetected: boolean;
  transitionCategory: string;
  whatChanged: readonly string[];
  whyChanged: readonly string[];
  observations: readonly string[];
  primaryFamily: string;
  primaryStatus: string;
  alternativeFamily: string;
  alternativeStatus: string;
  alternativeObserved: boolean;
  reassessmentRequired: boolean;
  reassessmentReason: string;
  marketLocationPrevious: string;
  marketLocationCurrent: string;
  locationChanged: boolean;
  timelineAvailable: boolean;
  timelineChangeCodes: readonly string[];
}
