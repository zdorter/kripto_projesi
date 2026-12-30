import type { ChartOverlayMarkerV1 } from "../wave/market-structure/market-structure-chart-overlay-types";

export const MSL54_1H_STRUCTURE_FOCUS_SCHEMA = "MSL-54_1H_STRUCTURE_FOCUS_V1" as const;

export type StructureMarkerImportanceClass = "P0" | "P1" | "P2" | "P3" | "P4";

export type EducationalStructureVisualDensityClass = "LOW" | "NORMAL" | "DENSE" | "TOO_DENSE";

export interface Educational1hStructureMarkerAuditRow {
  id: string;
  barTime: number;
  price: number;
  kind: string;
  importance: StructureMarkerImportanceClass;
  latestRepresentativeOfKind: boolean;
  sameBarPeerKinds: string[];
  representedByPriceLine: boolean;
}

export interface Msl54StructureFocusChartSnapshot {
  symbol: string;
  timeframe: "1H" | "4H";
  beforeMarkerCount: number;
  afterMarkerCount: number;
  markerKindCounts: Record<string, number>;
  latestSH: { time: number; price: number } | null;
  latestSL: { time: number; price: number } | null;
  representativeSequence: string[];
  priceLineCount: number;
  fibLineCount: number;
  densityBefore: EducationalStructureVisualDensityClass;
  densityAfter: EducationalStructureVisualDensityClass;
  sequenceReadable: boolean;
  latestStructureVisible: boolean;
  graySquareCount: number;
  masterIsolation: { pass: boolean; notes: string[] };
  readModelUnchanged: boolean;
}
