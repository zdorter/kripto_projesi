import type { EducationalFibAnchor } from "./market-structure-educational-elliott-fibonacci-context-types";
import type { MeaningfulFibAnchorSelectionResult } from "./market-structure-educational-fibonacci-anchor-types";

export type FibAnchorMeaningfulnessClass =
  | "CLEARLY_MEANINGFUL"
  | "MEANINGFUL_BUT_SMALL"
  | "BORDERLINE"
  | "NOT_MEANINGFUL";

export type FibAnchorTuningSelectionReason =
  | "LEGACY_RETAINED_CLEARLY_MEANINGFUL"
  | "LEGACY_RETAINED_NO_BETTER_CANDIDATE"
  | "TUNED_WIDER_CLEARLY_MEANINGFUL_IN_CONTEXT"
  | "TUNED_IMPROVED_BORDERLINE_CONTEXT"
  | "LEGACY_ONLY_NO_ANCHOR";

export interface FibAnchorTuningComparison {
  legacySelection: MeaningfulFibAnchorSelectionResult;
  legacyAnchor: EducationalFibAnchor | null;
  tunedAnchor: EducationalFibAnchor | null;
  anchorChanged: boolean;
  applyTunedToProduction: boolean;
  selectionReason: FibAnchorTuningSelectionReason;
  legacyClassification: FibAnchorMeaningfulnessClass;
  tunedClassification: FibAnchorMeaningfulnessClass;
}
