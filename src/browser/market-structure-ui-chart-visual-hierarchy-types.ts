import type { UiEducationalMasterModes } from "./market-structure-ui-educational-mode-consolidation-types";

export type ChartDisplayLevelPriority =
  | "P0"
  | "P1"
  | "P2"
  | "P3"
  | "P4"
  | "P5"
  | "P6";

export interface StructureChartPresentationPolicy {
  minimalStructureView: boolean;
  chartTimeframeId: string;
  maxOverlayPriceLines: number;
  overlayPriorityMax: ChartDisplayLevelPriority;
  maxBreakMarkers: number;
  maxStructureLabelMarkers: number;
  maxTotalStructureMarkers: number;
  maxRepresentativeLabelsPerKind: number;
  maxShMarkers: number;
  maxSlMarkers: number;
  structureLabelMinTimeGapMs: number;
  dedupePriceToleranceRatio: number;
}

export interface OverlayLevelDisplayDecision {
  id: string;
  kind: string;
  priority: ChartDisplayLevelPriority;
  visible: boolean;
  reason: string;
}

export interface StructureChartDisplaySnapshot {
  schemaVersion: "MSL-41_CHART_MARKER_DENSITY_V1" | "MSL-40_CHART_VISUAL_HIERARCHY_V1";
  symbol: string;
  chartTimeframeId: string;
  structureMasterOn: boolean;
  visibleLevelKinds: string[];
  hiddenLevelKinds: string[];
  visibleOverlayLevelIds: string[];
  hiddenOverlayDecisions: OverlayLevelDisplayDecision[];
  markerCounts: {
    structure: number;
    break: number;
    liquidityEvent: number;
    total: number;
  };
  markerCountsBeforeThinning?: {
    structure: number;
    total: number;
  };
  markerKindCounts?: Record<string, number>;
  graySquareCount?: number;
  levelPriorityApplied: boolean;
  checksum: string;
  validationStatus: "PASS" | "FAIL";
}

export function resolveStructureChartPresentationPolicy(input: {
  masterModes: UiEducationalMasterModes;
  chartTimeframeId: string;
}): StructureChartPresentationPolicy {
  const chartTimeframeId = input.chartTimeframeId;
  const minimal = input.masterModes.structure;
  const is4h = chartTimeframeId === "4H";
  return {
    minimalStructureView: minimal,
    chartTimeframeId,
    maxOverlayPriceLines: minimal ? (is4h ? 8 : 14) : 256,
    overlayPriorityMax: minimal ? (is4h ? "P3" : "P4") : "P6",
    maxBreakMarkers: minimal ? (is4h ? 2 : 3) : 256,
    maxStructureLabelMarkers: minimal ? (is4h ? 8 : 36) : 80,
    maxTotalStructureMarkers: minimal ? (is4h ? 22 : 55) : 999,
    maxRepresentativeLabelsPerKind: minimal ? (is4h ? 2 : 8) : 999,
    maxShMarkers: minimal ? (is4h ? 1 : 14) : 999,
    maxSlMarkers: minimal ? (is4h ? 1 : 14) : 999,
    structureLabelMinTimeGapMs: minimal ? (is4h ? 4 * 4 * 3600 * 1000 : 3 * 3600 * 1000) : 0,
    dedupePriceToleranceRatio: 0.00015,
  };
}
