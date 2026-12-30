import type {
  EducationalStructuralOverlayLevel,
  MarketStructureEducationalStructuralLevelOverlay,
} from "../wave/market-structure/market-structure-educational-structural-level-overlay-types";
import type { MarketStructureEducationalStructuralChartAnnotation } from "../wave/market-structure/market-structure-educational-structural-chart-annotation-types";
import type { UiEducationalStructureOverlayVisibility } from "./market-structure-ui-educational-structural-level-overlay-types";
import { MAJOR_STRUCTURE_LEVEL_KINDS } from "./market-structure-ui-educational-structural-level-overlay-types";

export function readEducationalStructureOverlayVisibilityFromDom(): UiEducationalStructureOverlayVisibility {
  if (typeof document === "undefined") {
    return { overlayEnabled: false, majorStructureLevels: true };
  }
  const chk = (id: string, fallback: boolean) => {
    const el = document.getElementById(id) as HTMLInputElement | null;
    return el ? el.checked : fallback;
  };
  return {
    overlayEnabled: chk("msl-edu-structure-overlay", false),
    majorStructureLevels: chk("msl-edu-major-structure", true),
  };
}

export function colorRoleToCss(
  role: EducationalStructuralOverlayLevel["colorRole"]
): string {
  switch (role) {
    case "GREEN_SUPPORT":
      return "#26a69a";
    case "RED_RESISTANCE":
      return "#ef5350";
    case "BLUE_HTF_NEUTRAL":
      return "#5b9cf5";
    default:
      return "#9b87f5";
  }
}

export function shortenOverlayLabel(label: string, narrow: boolean): string {
  if (!narrow) {
    return label;
  }
  const map: Record<string, string> = {
    "PROTECTED HIGH": "PH",
    "PROTECTED LOW": "PL",
    "HTF HIGH": "HTF H",
    "HTF LOW": "HTF L",
    "ANA DESTEK": "DESTEK",
    "ANA DİRENÇ": "DİRENÇ",
    "BOS UP": "BOS↑",
    "BOS DOWN": "BOS↓",
  };
  return map[label] ?? label;
}

export function filterOverlayLevelsForChart(
  overlay: MarketStructureEducationalStructuralLevelOverlay,
  visibility: UiEducationalStructureOverlayVisibility,
  options?: { narrowLabels?: boolean }
): EducationalStructuralOverlayLevel[] {
  if (!visibility.overlayEnabled) {
    return [];
  }
  const narrow = options?.narrowLabels === true;
  const filtered = overlay.levels.filter((level) => {
    if (!visibility.majorStructureLevels && MAJOR_STRUCTURE_LEVEL_KINDS.has(level.kind)) {
      return false;
    }
    return level.price != null && Number.isFinite(level.price);
  });
  return filtered.map((level) => ({
    ...level,
    shortLabel: shortenOverlayLabel(level.shortLabel, narrow),
  }));
}

export function formatEducationalOverlayLevelTooltip(level: EducationalStructuralOverlayLevel): string {
  return level.tooltipLines.join("\n");
}

export function formatContextBadgeText(
  overlay: MarketStructureEducationalStructuralLevelOverlay
): string {
  const b = overlay.contextBadge;
  return `${formatHtfTrendBadgeText(overlay)}  ${formatLtfTrendBadgeText(overlay)}`;
}

export function formatHtfTrendBadgeText(
  overlay: MarketStructureEducationalStructuralLevelOverlay
): string {
  const b = overlay.contextBadge;
  return b.htfTrendLabel
    ? `HTF ${b.htfTimeframeId} · ${b.htfTrendLabel}`
    : `HTF ${b.htfTimeframeId}`;
}

export function formatLtfTrendBadgeText(
  overlay: MarketStructureEducationalStructuralLevelOverlay
): string {
  const b = overlay.contextBadge;
  return b.ltfTrendLabel
    ? `LTF ${b.ltfTimeframeId} · ${b.ltfTrendLabel}`
    : `LTF ${b.ltfTimeframeId}`;
}

/** Location classification only — never encodes trend (MSL-35). */
export function formatLocationBadgeText(classification: string): string {
  const readable = classification.replace(/_/g, " ");
  return `LOCATION · ${readable}`;
}

function htfBoundaryLevelFromZone(
  kind: "HTF_HIGH" | "HTF_LOW",
  price: number,
  htfTimeframeId: string
): EducationalStructuralOverlayLevel {
  const isHigh = kind === "HTF_HIGH";
  return {
    id: `chart-display-${kind.toLowerCase().replace("_", "-")}`,
    kind,
    priority: isHigh ? 4 : 5,
    price,
    shortLabel: isHigh ? "HTF HIGH" : "HTF LOW",
    fullLabel: isHigh ? "HTF HIGH" : "HTF LOW",
    colorRole: "BLUE_HTF_NEUTRAL",
    source: "HTF structural range (MSL-27 zone — chart display restore)",
    timeframeId: htfTimeframeId,
    status: "CONFIRMED",
    barIndex: null,
    ambiguous: false,
    tooltipLines: [
      isHigh ? "HTF HIGH" : "HTF LOW",
      `Price: ${price}`,
      "Source: HTF_STRUCTURAL_RANGE zone",
      `TF: ${htfTimeframeId}`,
      "Status: CONFIRMED",
    ],
  };
}

/**
 * MSL-27 may dedupe HTF_HIGH/HTF_LOW when price-proximate to major levels.
 * The HTF_STRUCTURAL_RANGE zone still carries bounds — restore for chart only.
 */
export function augmentHtfBoundaryLevelsForChartDisplay(
  levels: readonly EducationalStructuralOverlayLevel[],
  overlay: MarketStructureEducationalStructuralLevelOverlay | null,
  visibility: UiEducationalStructureOverlayVisibility,
  options?: { narrowLabels?: boolean }
): EducationalStructuralOverlayLevel[] {
  const narrow = options?.narrowLabels === true;
  let result = levels.map((level) => ({
    ...level,
    shortLabel: shortenOverlayLabel(level.shortLabel, narrow),
  }));
  if (!overlay || !visibility.overlayEnabled || !visibility.majorStructureLevels) {
    return result;
  }
  const zone = overlay.zones.find((z) => z.kind === "HTF_STRUCTURAL_RANGE");
  if (!zone) {
    return result;
  }
  const htfTf = overlay.timeframe.htfTimeframe;
  const hasKind = (kind: "HTF_HIGH" | "HTF_LOW") => result.some((l) => l.kind === kind);
  if (!hasKind("HTF_HIGH") && Number.isFinite(zone.topPrice)) {
    result = [
      ...result,
      htfBoundaryLevelFromZone("HTF_HIGH", zone.topPrice, htfTf),
    ];
  }
  if (!hasKind("HTF_LOW") && Number.isFinite(zone.bottomPrice)) {
    result = [
      ...result,
      htfBoundaryLevelFromZone("HTF_LOW", zone.bottomPrice, htfTf),
    ];
  }
  return result.sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
}

function swingLevelFromAnnotation(
  kind: "SH" | "SL",
  spec: { barIndex: number; price: number; label: string | null },
  chartTimeframeId: string
): EducationalStructuralOverlayLevel {
  const isSh = kind === "SH";
  const source = spec.label ?? (isSh ? "CONFIRMED_SWING" : "CONFIRMED_SWING");
  const status = "CONFIRMED";
  const tooltipLines = [
    kind,
    `Price: ${spec.price}`,
    `Source: ${source}`,
    `TF: ${chartTimeframeId}`,
    `Status: ${status}`,
    `Bar: ${spec.barIndex}`,
  ];
  return {
    id: `chart-display-${kind.toLowerCase()}`,
    kind,
    priority: 8,
    price: spec.price,
    shortLabel: kind,
    fullLabel: isSh ? "SWING HIGH" : "SWING LOW",
    colorRole: isSh ? "RED_RESISTANCE" : "GREEN_SUPPORT",
    source,
    timeframeId: chartTimeframeId,
    status,
    barIndex: spec.barIndex,
    ambiguous: false,
    tooltipLines,
  };
}

/**
 * MSL-27 overlay may cap/dedupe SH/SL while MSL-26 annotation still references them.
 * Chart display restores latest SH/SL from annotation without mutating wave read-model.
 */
export function augmentSwingLevelsForChartDisplay(
  levels: readonly EducationalStructuralOverlayLevel[],
  annotation: MarketStructureEducationalStructuralChartAnnotation | null,
  visibility: UiEducationalStructureOverlayVisibility,
  chartTimeframeId: string,
  options?: {
    narrowLabels?: boolean;
    overlay?: MarketStructureEducationalStructuralLevelOverlay | null;
  }
): EducationalStructuralOverlayLevel[] {
  const narrow = options?.narrowLabels === true;
  let result = augmentHtfBoundaryLevelsForChartDisplay(
    levels,
    options?.overlay ?? null,
    visibility,
    { narrowLabels: narrow }
  );
  if (!visibility.overlayEnabled || !visibility.majorStructureLevels || !annotation) {
    return result;
  }
  const hasKind = (kind: "SH" | "SL") => result.some((l) => l.kind === kind);
  const sh = annotation.importantLevels.confirmedSH;
  const sl = annotation.importantLevels.confirmedSL;
  if (sh && !hasKind("SH")) {
    result = [...result, swingLevelFromAnnotation("SH", sh, chartTimeframeId)];
  }
  if (sl && !hasKind("SL")) {
    result = [...result, swingLevelFromAnnotation("SL", sl, chartTimeframeId)];
  }
  return result.sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
}

export type SwingLevelChartGapReason =
  | "VISIBLE_IN_OVERLAY"
  | "RESTORED_FROM_ANNOTATION"
  | "HIDDEN_MAJOR_TOGGLE_OFF"
  | "HIDDEN_OVERLAY_OFF"
  | "NOT_ESTABLISHED_IN_ANNOTATION";

export function describeSwingLevelChartGap(input: {
  kind: "SH" | "SL";
  overlayLevels: readonly EducationalStructuralOverlayLevel[];
  annotation: MarketStructureEducationalStructuralChartAnnotation | null;
  visibility: UiEducationalStructureOverlayVisibility;
  chartLevelsAfterAugment: readonly EducationalStructuralOverlayLevel[];
}): SwingLevelChartGapReason {
  const { kind, overlayLevels, annotation, visibility, chartLevelsAfterAugment } = input;
  if (!visibility.overlayEnabled) {
    return "HIDDEN_OVERLAY_OFF";
  }
  if (!visibility.majorStructureLevels) {
    return "HIDDEN_MAJOR_TOGGLE_OFF";
  }
  const confirmed =
    kind === "SH"
      ? annotation?.importantLevels.confirmedSH
      : annotation?.importantLevels.confirmedSL;
  if (!confirmed) {
    return "NOT_ESTABLISHED_IN_ANNOTATION";
  }
  if (overlayLevels.some((l) => l.kind === kind)) {
    return "VISIBLE_IN_OVERLAY";
  }
  if (chartLevelsAfterAugment.some((l) => l.kind === kind)) {
    return "RESTORED_FROM_ANNOTATION";
  }
  return "NOT_ESTABLISHED_IN_ANNOTATION";
}

/** Explicit semantic guard for tests — colors are not trade direction. */
export const EDUCATIONAL_OVERLAY_COLOR_NOT_TRADE_DIRECTION = {
  GREEN_SUPPORT_IS_NOT_LONG: true,
  RED_RESISTANCE_IS_NOT_SHORT: true,
  ANA_DESTEK_IS_NOT_LONG_ENTRY: true,
  ANA_DIRENC_IS_NOT_SHORT_ENTRY: true,
  BOS_UP_IS_NOT_LONG_SIGNAL: true,
  BOS_DOWN_IS_NOT_SHORT_SIGNAL: true,
} as const;
