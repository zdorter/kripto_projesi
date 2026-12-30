import type { EducationalFibAnchorDirection } from "./market-structure-educational-elliott-fibonacci-context-types";

export type EducationalFibAnchorSourceKind =
  | "CONFIRMED_SWING"
  | "STRUCTURE_SPINE"
  | "MAJOR_OVERLAY_REFERENCE";

export type EducationalFibAnchorStatusKind =
  | "MEANINGFUL_COMPLETED_SWING"
  | "NOT_ESTABLISHED"
  | "REJECT_MICRO_SWING";

export interface MeaningfulFibAnchorSelectionResult {
  anchor: import("./market-structure-educational-elliott-fibonacci-context-types").EducationalFibAnchor | null;
  microSwingRejected: boolean;
  educationalNote: string | null;
  rejectedReason: "REJECT_MICRO_SWING" | "NO_CONFIRMED_PAIR" | null;
}

export interface MeaningfulFibLegCandidate {
  direction: EducationalFibAnchorDirection;
  startBarIndex: number;
  endBarIndex: number;
  startPrice: number;
  endPrice: number;
  startStructureLabel: string;
  endStructureLabel: string;
  startTimeMs: number | null;
  endTimeMs: number | null;
  sourceKind: EducationalFibAnchorSourceKind;
  legKind: "IMPULSE_DOWN" | "IMPULSE_UP" | "SPINE_LEG";
}
