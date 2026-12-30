export const MSL53_FIB_VISUAL_SIMPLIFICATION_SCHEMA = "MSL-53_FIB_VISUAL_SIMPLIFICATION_V1" as const;

/** MSL-53 — default 1H canvas Fib ratios (presentation only). */
export const EDUCATIONAL_FIB_CORE_CHART_RATIOS = [0.382, 0.5, 0.618, 1.0] as const;

export const EDUCATIONAL_FIB_OPTIONAL_CHART_RATIOS = [0.236, 0.786] as const;

export const EDUCATIONAL_FIB_EXTENSION_CHART_RATIOS = [1.272, 1.618] as const;

export const EDUCATIONAL_FIB_LEGACY_PRIORITY_CHART_RATIOS = [
  0.236, 0.382, 0.5, 0.618, 0.786, 1.0, 1.272, 1.618,
] as const;

export interface EducationalFibOptionalLevelVisibility {
  ratio0236: boolean;
  ratio0786: boolean;
  extension1272: boolean;
  extension1618: boolean;
}

export const DEFAULT_EDUCATIONAL_FIB_OPTIONAL_LEVEL_VISIBILITY: EducationalFibOptionalLevelVisibility =
  {
    ratio0236: false,
    ratio0786: false,
    extension1272: false,
    extension1618: false,
  };

export type EducationalFibVisualDensityClass = "LOW" | "NORMAL" | "DENSE" | "TOO_DENSE";

export interface Msl53FibSimplificationChartSnapshot {
  symbol: string;
  timeframe: "1H" | "4H";
  beforeFibLineCount: number;
  afterFibLineCount: number;
  coreFibLevels: readonly number[];
  optionalFibLevels: readonly number[];
  extensionLevels: readonly number[];
  structureMarkerCountBefore: number;
  structureMarkerCountAfter: number;
  structurePriceLineCount: number;
  anchor: {
    direction: string | null;
    startBar: number | null;
    endBar: number | null;
    startPrice: number | null;
    endPrice: number | null;
    fibonacciEstablished: boolean;
  };
  direction: string | null;
  anchorTraceability: boolean;
  elliottCanvasVisible: boolean;
  densityBefore: EducationalFibVisualDensityClass;
  densityAfter: EducationalFibVisualDensityClass;
}
