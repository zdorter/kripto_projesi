import type { EducationalStructuralLevelKind } from "../wave/market-structure/market-structure-educational-structural-level-overlay-types";

export interface UiEducationalStructureOverlayVisibility {
  overlayEnabled: boolean;
  majorStructureLevels: boolean;
}

export const MAJOR_STRUCTURE_LEVEL_KINDS: ReadonlySet<EducationalStructuralLevelKind> = new Set([
  "SH",
  "SL",
]);
