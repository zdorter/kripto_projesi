import type { EducationalFibLevel } from "../wave/market-structure/market-structure-educational-elliott-fibonacci-context-types";
import type {
  EducationalFibOptionalLevelVisibility,
  EducationalFibVisualDensityClass,
} from "./market-structure-ui-educational-fibonacci-visual-simplification-types";
import {
  DEFAULT_EDUCATIONAL_FIB_OPTIONAL_LEVEL_VISIBILITY,
  EDUCATIONAL_FIB_CORE_CHART_RATIOS,
  EDUCATIONAL_FIB_EXTENSION_CHART_RATIOS,
  EDUCATIONAL_FIB_LEGACY_PRIORITY_CHART_RATIOS,
  EDUCATIONAL_FIB_OPTIONAL_CHART_RATIOS,
} from "./market-structure-ui-educational-fibonacci-visual-simplification-types";

const RATIO_EPS = 1e-6;

export function fibRatioMatches(a: number, b: number): boolean {
  return Math.abs(a - b) <= RATIO_EPS;
}

export function normalizeFibRatioKey(ratio: number): string {
  return ratio.toFixed(3);
}

export function readEducationalFibOptionalLevelVisibilityFromDom(): EducationalFibOptionalLevelVisibility {
  if (typeof document === "undefined") {
    return { ...DEFAULT_EDUCATIONAL_FIB_OPTIONAL_LEVEL_VISIBILITY };
  }
  const chk = (id: string) => {
    const el = document.getElementById(id) as HTMLInputElement | null;
    return el?.checked === true;
  };
  return {
    ratio0236: chk("msl-edu-ef-fib-0236"),
    ratio0786: chk("msl-edu-ef-fib-0786"),
    extension1272: chk("msl-edu-ef-fib-1272"),
    extension1618: chk("msl-edu-ef-fib-1618"),
  };
}

export function allowedFibChartRatiosForPresentation(input: {
  chartTimeframeId: "1H" | "4H" | "15M" | string;
  optional: EducationalFibOptionalLevelVisibility;
  useLegacyPresentation?: boolean;
}): number[] {
  if (input.useLegacyPresentation || input.chartTimeframeId === "4H") {
    return [...EDUCATIONAL_FIB_LEGACY_PRIORITY_CHART_RATIOS];
  }
  if (input.chartTimeframeId !== "1H") {
    return [...EDUCATIONAL_FIB_LEGACY_PRIORITY_CHART_RATIOS];
  }
  const allowed = [...EDUCATIONAL_FIB_CORE_CHART_RATIOS];
  if (input.optional.ratio0236) {
    allowed.push(EDUCATIONAL_FIB_OPTIONAL_CHART_RATIOS[0]!);
  }
  if (input.optional.ratio0786) {
    allowed.push(EDUCATIONAL_FIB_OPTIONAL_CHART_RATIOS[1]!);
  }
  if (input.optional.extension1272) {
    allowed.push(EDUCATIONAL_FIB_EXTENSION_CHART_RATIOS[0]!);
  }
  if (input.optional.extension1618) {
    allowed.push(EDUCATIONAL_FIB_EXTENSION_CHART_RATIOS[1]!);
  }
  return allowed;
}

export function filterEducationalFibLevelsForChartPresentation(
  levels: readonly EducationalFibLevel[],
  input: {
    chartTimeframeId: "1H" | "4H" | "15M" | string;
    optional?: EducationalFibOptionalLevelVisibility;
    useLegacyPresentation?: boolean;
  }
): EducationalFibLevel[] {
  const optional = input.optional ?? readEducationalFibOptionalLevelVisibilityFromDom();
  const allowed = allowedFibChartRatiosForPresentation({
    chartTimeframeId: input.chartTimeframeId,
    optional,
    useLegacyPresentation: input.useLegacyPresentation,
  });
  const picked: EducationalFibLevel[] = [];
  for (const target of allowed) {
    const match = levels.find((l) => fibRatioMatches(l.ratio, target));
    if (match) {
      picked.push(match);
    }
  }
  return picked.length > 0 ? picked : [...levels];
}

export function capFibLevelsLegacyPriority(
  levels: readonly EducationalFibLevel[],
  maxLevels: number
): EducationalFibLevel[] {
  if (levels.length <= maxLevels) {
    return [...levels];
  }
  const priority = new Set(EDUCATIONAL_FIB_LEGACY_PRIORITY_CHART_RATIOS);
  const preferred = levels.filter((l) =>
    [...priority].some((p) => fibRatioMatches(l.ratio, p))
  );
  return preferred.length >= 4 ? preferred : levels.slice(0, maxLevels);
}

export function classifyEducationalFibVisualDensity(
  structureMarkerCount: number,
  structurePriceLineCount: number,
  fibLineCount: number
): EducationalFibVisualDensityClass {
  const layers = structurePriceLineCount + fibLineCount;
  if (structureMarkerCount > 55 || layers + structureMarkerCount > 62) {
    return "TOO_DENSE";
  }
  if (structureMarkerCount > 42 || layers > 10) {
    return "DENSE";
  }
  if (structureMarkerCount <= 12 && layers <= 6) {
    return "LOW";
  }
  return "NORMAL";
}
