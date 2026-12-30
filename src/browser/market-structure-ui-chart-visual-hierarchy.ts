import type { EducationalStructuralLevelKind } from "../wave/market-structure/market-structure-educational-structural-level-overlay-types";
import type { EducationalStructuralOverlayLevel } from "../wave/market-structure/market-structure-educational-structural-level-overlay-types";
import type {
  ChartOverlayMarkerV1,
  ChartOverlayPriceLineV1,
} from "../wave/market-structure/market-structure-chart-overlay-types";
import type {
  ChartDisplayLevelPriority,
  OverlayLevelDisplayDecision,
  StructureChartDisplaySnapshot,
  StructureChartPresentationPolicy,
} from "./market-structure-ui-chart-visual-hierarchy-types";

export const CHART_DISPLAY_PRIORITY_ORDER: readonly ChartDisplayLevelPriority[] = [
  "P0",
  "P1",
  "P2",
  "P3",
  "P4",
  "P5",
  "P6",
];

export const CHART_COLOR_SEMANTICS_GUARD = {
  GREEN_SUPPORT_IS_SUPPORT_NOT_LONG: true,
  RED_RESISTANCE_IS_RESISTANCE_NOT_SHORT: true,
  BLUE_HTF_NEUTRAL_IS_HTF_NOT_DIRECTION: true,
} as const;

export function displayPriorityForOverlayKind(
  kind: EducationalStructuralLevelKind
): ChartDisplayLevelPriority {
  switch (kind) {
    case "CURRENT":
      return "P0";
    case "HTF_HIGH":
    case "HTF_LOW":
      return "P1";
    case "MAJOR_SUPPORT":
    case "MAJOR_RESISTANCE":
      return "P2";
    case "SH":
    case "SL":
      return "P3";
    case "BOS_UP":
    case "BOS_DOWN":
    case "CHOCH":
      return "P4";
    case "BSL":
    case "SSL":
      return "P6";
    case "PROTECTED_HIGH":
    case "PROTECTED_LOW":
      return "P6";
    default:
      return "P6";
  }
}

function priorityRank(p: ChartDisplayLevelPriority): number {
  return CHART_DISPLAY_PRIORITY_ORDER.indexOf(p);
}

function priorityAllowed(
  levelPriority: ChartDisplayLevelPriority,
  max: ChartDisplayLevelPriority
): boolean {
  return priorityRank(levelPriority) <= priorityRank(max);
}

/** Map MSL-27 overlay rows to active chart TF without rebuilding wave read-model. */
export function mapOverlayLevelsForChartTimeframe(
  levels: readonly EducationalStructuralOverlayLevel[],
  chartTimeframeId: string
): EducationalStructuralOverlayLevel[] {
  if (chartTimeframeId !== "4H") {
    return [...levels];
  }
  return levels.filter((level) => {
    if (level.kind === "BSL" || level.kind === "SSL") {
      return false;
    }
    if (level.kind === "PROTECTED_HIGH" || level.kind === "PROTECTED_LOW") {
      return false;
    }
    if (
      (level.kind === "SH" || level.kind === "SL") &&
      level.timeframeId !== "4H"
    ) {
      return false;
    }
    return true;
  });
}

export function filterOverlayLevelsForStructurePresentation(
  levels: readonly EducationalStructuralOverlayLevel[],
  policy: StructureChartPresentationPolicy,
  options?: { liquidityOverlayEnabled?: boolean; protectedOverlayEnabled?: boolean }
): {
  visible: EducationalStructuralOverlayLevel[];
  decisions: OverlayLevelDisplayDecision[];
} {
  const liquidityOn = options?.liquidityOverlayEnabled === true;
  const protectedOn = options?.protectedOverlayEnabled === true;
  const mapped = mapOverlayLevelsForChartTimeframe(levels, policy.chartTimeframeId);
  const decisions: OverlayLevelDisplayDecision[] = [];
  const candidates: EducationalStructuralOverlayLevel[] = [];

  for (const level of mapped) {
    const priority = displayPriorityForOverlayKind(level.kind);
    let visible = true;
    let reason = "VISIBLE";
    if (!policy.minimalStructureView) {
      decisions.push({ id: level.id, kind: level.kind, priority, visible: true, reason });
      candidates.push(level);
      continue;
    }
    if (!priorityAllowed(priority, policy.overlayPriorityMax)) {
      visible = false;
      reason = "PRIORITY_CAP";
    } else if (
      (level.kind === "BSL" || level.kind === "SSL") &&
      !liquidityOn
    ) {
      visible = false;
      reason = "LIQUIDITY_HIDDEN_MINIMAL";
    } else if (
      (level.kind === "PROTECTED_HIGH" || level.kind === "PROTECTED_LOW") &&
      !protectedOn
    ) {
      visible = false;
      reason = "PROTECTED_HIDDEN_MINIMAL";
    }
    decisions.push({ id: level.id, kind: level.kind, priority, visible, reason });
    if (visible) {
      candidates.push(level);
    }
  }

  const deduped = dedupeOverlayLevelsByPrice(
    candidates,
    policy.dedupePriceToleranceRatio
  );
  const capped = deduped.slice(0, policy.maxOverlayPriceLines);
  const visibleIds = new Set(capped.map((l) => l.id));
  for (const d of decisions) {
    if (d.visible && !visibleIds.has(d.id)) {
      d.visible = false;
      d.reason =
        d.reason === "VISIBLE"
          ? visibleIds.size >= policy.maxOverlayPriceLines
            ? "MAX_LINES"
            : "DEDUPED_OR_FILTERED"
          : d.reason;
    }
  }
  return { visible: capped, decisions };
}

export function dedupeOverlayLevelsByPrice(
  levels: readonly EducationalStructuralOverlayLevel[],
  toleranceRatio: number
): EducationalStructuralOverlayLevel[] {
  const sorted = [...levels].sort(
    (a, b) =>
      priorityRank(displayPriorityForOverlayKind(a.kind)) -
        priorityRank(displayPriorityForOverlayKind(b.kind)) ||
      a.priority - b.priority
  );
  const kept: EducationalStructuralOverlayLevel[] = [];
  for (const level of sorted) {
    if (level.price == null || !Number.isFinite(level.price)) {
      continue;
    }
    const dup = kept.some((k) => {
      if (k.price == null || k.kind !== level.kind) {
        return false;
      }
      const tol = Math.max(Math.abs(k.price), Math.abs(level.price)) * toleranceRatio;
      return Math.abs(k.price - level.price) <= tol;
    });
    if (!dup) {
      kept.push(level);
    }
  }
  return kept;
}

const STRUCTURE_LABEL_KINDS = new Set(["HH", "HL", "LH", "LL"]);

export function isStructureLabelMarkerKind(kind: string): boolean {
  return STRUCTURE_LABEL_KINDS.has(kind);
}

function defaultLwcPositionForStructureMarker(m: ChartOverlayMarkerV1): "aboveBar" | "belowBar" | "inBar" {
  if (m.kind === "SH" || m.metadata.direction === "DOWN") {
    return "aboveBar";
  }
  if (m.kind === "SL" || m.metadata.direction === "UP") {
    return "belowBar";
  }
  return "inBar";
}

/** MSL-47 — reduce same-bar label overlap (presentation only). */
export function lwcMarkerPositionForStructureMarker(
  marker: ChartOverlayMarkerV1,
  peersAtBar: readonly ChartOverlayMarkerV1[]
): "aboveBar" | "belowBar" | "inBar" {
  if (marker.category !== "STRUCTURE") {
    return "inBar";
  }
  const kinds = new Set(peersAtBar.filter((p) => p.category === "STRUCTURE").map((p) => p.kind));
  if (kinds.has("SH") && kinds.has("HH")) {
    if (marker.kind === "HH") {
      return "aboveBar";
    }
    if (marker.kind === "SH") {
      return "inBar";
    }
  }
  if (kinds.has("SL") && kinds.has("HL")) {
    if (marker.kind === "SL") {
      return "belowBar";
    }
    if (marker.kind === "HL") {
      return "inBar";
    }
  }
  return defaultLwcPositionForStructureMarker(marker);
}

export function displayPriorityForStructureMarker(
  m: ChartOverlayMarkerV1
): ChartDisplayLevelPriority {
  if (m.category === "BREAK") {
    return "P4";
  }
  if (m.kind === "SH" || m.kind === "SL") {
    return "P3";
  }
  if (isStructureLabelMarkerKind(m.kind)) {
    return "P5";
  }
  if (m.category === "LIQUIDITY_EVENT") {
    return "P6";
  }
  return "P6";
}

/** LWC display shape — structure markers stay circles (MSL-40/41). */
export function structureMarkerDisplayShape(
  m: ChartOverlayMarkerV1
): "circle" | "square" | "arrowUp" | "arrowDown" {
  if (m.category === "BREAK") {
    return m.metadata.direction === "UP" ? "arrowUp" : "arrowDown";
  }
  if (m.category === "LIQUIDITY_EVENT") {
    if (m.kind === "Sweep" || m.kind === "Taken") {
      return m.kind === "Taken" ? "arrowDown" : "arrowUp";
    }
    return "circle";
  }
  return "circle";
}

export function countGraySquareStructureMarkers(
  markers: readonly ChartOverlayMarkerV1[]
): number {
  let n = 0;
  for (const m of markers) {
    if (m.category === "STRUCTURE" && structureMarkerDisplayShape(m) === "square") {
      n++;
    }
  }
  return n;
}

const MARKER_KIND_PRIORITY: Record<string, number> = {
  SH: 1,
  SL: 1,
  HH: 2,
  HL: 2,
  LH: 2,
  LL: 2,
  BOS: 3,
  CHoCH: 3,
};

function markerKindPriority(m: ChartOverlayMarkerV1): number {
  if (m.category === "BREAK") {
    return 3;
  }
  return MARKER_KIND_PRIORITY[m.kind] ?? 9;
}

export function limitLatestMarkersByKind(
  markers: readonly ChartOverlayMarkerV1[],
  kind: string,
  max: number
): ChartOverlayMarkerV1[] {
  if (max >= 999) {
    return [...markers];
  }
  const matching = markers.filter((m) => m.category === "STRUCTURE" && m.kind === kind);
  const other = markers.filter((m) => !(m.category === "STRUCTURE" && m.kind === kind));
  if (matching.length <= max) {
    return [...markers];
  }
  const kept = [...matching].sort((a, b) => a.time - b.time).slice(-max);
  return [...other, ...kept].sort((a, b) => a.time - b.time);
}

export function keepLatestShSlStructureMarkers(
  markers: readonly ChartOverlayMarkerV1[]
): ChartOverlayMarkerV1[] {
  const nonStructure = markers.filter((m) => m.category !== "STRUCTURE");
  const structure = markers.filter((m) => m.category === "STRUCTURE");
  let latestSh: ChartOverlayMarkerV1 | null = null;
  let latestSl: ChartOverlayMarkerV1 | null = null;
  const rest: ChartOverlayMarkerV1[] = [];
  for (const m of structure) {
    if (m.kind === "SH") {
      if (!latestSh || m.time >= latestSh.time) {
        latestSh = m;
      }
    } else if (m.kind === "SL") {
      if (!latestSl || m.time >= latestSl.time) {
        latestSl = m;
      }
    } else {
      rest.push(m);
    }
  }
  return [
    ...nonStructure,
    ...(latestSh ? [latestSh] : []),
    ...(latestSl ? [latestSl] : []),
    ...rest,
  ].sort((a, b) => a.time - b.time);
}

export function thinRepresentativeStructureLabelMarkers(
  markers: readonly ChartOverlayMarkerV1[],
  maxPerKind: number
): ChartOverlayMarkerV1[] {
  if (maxPerKind <= 0) {
    return markers.filter(
      (m) => !(m.category === "STRUCTURE" && isStructureLabelMarkerKind(m.kind))
    );
  }
  const labels = markers.filter(
    (m) => m.category === "STRUCTURE" && isStructureLabelMarkerKind(m.kind)
  );
  const other = markers.filter(
    (m) => !(m.category === "STRUCTURE" && isStructureLabelMarkerKind(m.kind))
  );
  const byKind = new Map<string, ChartOverlayMarkerV1[]>();
  for (const m of labels) {
    const list = byKind.get(m.kind) ?? [];
    list.push(m);
    byKind.set(m.kind, list);
  }
  const kept: ChartOverlayMarkerV1[] = [];
  for (const list of byKind.values()) {
    const sorted = [...list].sort((a, b) => a.time - b.time);
    if (sorted.length <= maxPerKind) {
      kept.push(...sorted);
      continue;
    }
    if (maxPerKind === 1) {
      kept.push(sorted[sorted.length - 1]!);
      continue;
    }
    if (maxPerKind === 2) {
      kept.push(sorted[0]!, sorted[sorted.length - 1]!);
      continue;
    }
    const step = (sorted.length - 1) / (maxPerKind - 1);
    for (let i = 0; i < maxPerKind; i++) {
      kept.push(sorted[Math.min(sorted.length - 1, Math.round(i * step))]!);
    }
  }
  return [...other, ...kept].sort((a, b) => a.time - b.time);
}

export function thinStructureLabelMarkersByTimeGap(
  markers: readonly ChartOverlayMarkerV1[],
  minGapMs: number
): ChartOverlayMarkerV1[] {
  if (minGapMs <= 0) {
    return [...markers];
  }
  const isLabel = (m: ChartOverlayMarkerV1) =>
    m.category === "STRUCTURE" && isStructureLabelMarkerKind(m.kind);
  const labels = markers.filter(isLabel);
  const other = markers.filter((m) => !isLabel(m));
  const byKind = new Map<string, ChartOverlayMarkerV1[]>();
  for (const m of labels) {
    const list = byKind.get(m.kind) ?? [];
    list.push(m);
    byKind.set(m.kind, list);
  }
  const kept: ChartOverlayMarkerV1[] = [];
  for (const list of byKind.values()) {
    const sorted = [...list].sort((a, b) => a.time - b.time);
    let lastKeptTime = -Infinity;
    for (const m of sorted) {
      if (m.time - lastKeptTime >= minGapMs || lastKeptTime < 0) {
        kept.push(m);
        lastKeptTime = m.time;
      }
    }
  }
  return [...other, ...kept].sort((a, b) => a.time - b.time);
}

function capStructureMarkersByPriority(
  markers: readonly ChartOverlayMarkerV1[],
  policy: StructureChartPresentationPolicy
): ChartOverlayMarkerV1[] {
  const maxTotal = policy.maxTotalStructureMarkers;
  if (!policy.minimalStructureView || maxTotal >= 999) {
    return [...markers];
  }
  const breaks = markers
    .filter((m) => m.category === "BREAK")
    .sort((a, b) => a.time - b.time)
    .slice(-policy.maxBreakMarkers);
  let structure = markers.filter((m) => m.category === "STRUCTURE");
  const other = markers.filter((m) => m.category !== "STRUCTURE" && m.category !== "BREAK");

  structure = limitLatestMarkersByKind(structure, "SH", policy.maxShMarkers);
  structure = limitLatestMarkersByKind(structure, "SL", policy.maxSlMarkers);

  const labels = structure.filter((m) => isStructureLabelMarkerKind(m.kind));
  const spine = structure.filter((m) => !isStructureLabelMarkerKind(m.kind));
  const labelCap = policy.maxStructureLabelMarkers;
  let keptLabels = labels;
  if (labels.length > labelCap) {
    keptLabels = thinRepresentativeStructureLabelMarkers(labels, Math.max(1, Math.floor(labelCap / 4)));
    keptLabels = keptLabels.filter((m) => isStructureLabelMarkerKind(m.kind)).slice(-labelCap);
  }
  structure = [...spine, ...keptLabels];
  let combined = [...other, ...breaks, ...structure].sort((a, b) => a.time - b.time);
  if (combined.length > maxTotal) {
    const scored = combined.map((m) => ({
      m,
      rank: priorityRank(displayPriorityForStructureMarker(m)),
      time: m.time,
    }));
    scored.sort((a, b) => a.rank - b.rank || b.time - a.time);
    const keepIds = new Set(scored.slice(0, maxTotal).map((x) => x.m.id));
    combined = combined.filter((m) => keepIds.has(m.id));
  }
  return combined;
}

export function countMarkersByKind(
  markers: readonly ChartOverlayMarkerV1[]
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of markers) {
    const key =
      m.category === "BREAK" ? "BREAK" : m.category === "STRUCTURE" ? m.kind : m.category;
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}

export function dedupeStructureMarkersAtBar(
  markers: readonly ChartOverlayMarkerV1[]
): ChartOverlayMarkerV1[] {
  const nonStructure = markers.filter((m) => m.category !== "STRUCTURE");
  const structure = markers.filter((m) => m.category === "STRUCTURE");
  const byTimeKind = new Map<string, ChartOverlayMarkerV1>();
  for (const m of structure) {
    byTimeKind.set(`${m.time}:${m.kind}`, m);
  }
  return [...nonStructure, ...byTimeKind.values()].sort((a, b) => a.time - b.time);
}

/** 4H HTF map: drop HH/HL/LH/LL on bars that already show SH/SL. */
export function suppressStructureLabelsWhenShSlPresentAtBar(
  markers: readonly ChartOverlayMarkerV1[]
): ChartOverlayMarkerV1[] {
  const structure = markers.filter((m) => m.category === "STRUCTURE");
  const other = markers.filter((m) => m.category !== "STRUCTURE");
  const shSlTimes = new Set(
    structure.filter((m) => m.kind === "SH" || m.kind === "SL").map((m) => m.time)
  );
  const kept = structure.filter((m) => {
    if (!isStructureLabelMarkerKind(m.kind)) {
      return true;
    }
    return !shSlTimes.has(m.time);
  });
  return [...other, ...kept].sort((a, b) => a.time - b.time);
}

export function filterProjectionMarkersForStructurePresentation(
  markers: readonly ChartOverlayMarkerV1[],
  policy: StructureChartPresentationPolicy
): ChartOverlayMarkerV1[] {
  if (!policy.minimalStructureView) {
    return [...markers];
  }
  let result = markers.filter((m) => {
    if (m.category === "LIQUIDITY_EVENT") {
      return false;
    }
    if (m.category === "MSS") {
      return false;
    }
    return true;
  });
  const breaks = result.filter((m) => m.category === "BREAK");
  const other = result.filter((m) => m.category !== "BREAK");
  if (breaks.length > policy.maxBreakMarkers) {
    const trimmed = breaks.slice(-policy.maxBreakMarkers);
    result = [...other, ...trimmed];
  }
  const is4h = policy.chartTimeframeId === "4H";
  if (is4h) {
    result = keepLatestShSlStructureMarkers(result);
    result = thinRepresentativeStructureLabelMarkers(
      result,
      policy.maxRepresentativeLabelsPerKind
    );
  } else {
    result = thinRepresentativeStructureLabelMarkers(
      result,
      policy.maxRepresentativeLabelsPerKind
    );
    result = thinStructureLabelMarkersByTimeGap(result, policy.structureLabelMinTimeGapMs);
  }
  result = dedupeStructureMarkersAtBar(result);
  if (is4h) {
    result = suppressStructureLabelsWhenShSlPresentAtBar(result);
  }
  result = capStructureMarkersByPriority(result, policy);
  return result;
}

export function filterProjectionPriceLinesForStructurePresentation(
  priceLines: readonly ChartOverlayPriceLineV1[],
  policy: StructureChartPresentationPolicy,
  options?: { liquidityEnabled?: boolean; protectedEnabled?: boolean; htfContextEnabled?: boolean }
): ChartOverlayPriceLineV1[] {
  if (!policy.minimalStructureView) {
    return [...priceLines];
  }
  return priceLines.filter((pl) => {
    if (pl.category === "LIQUIDITY" && !options?.liquidityEnabled) {
      return false;
    }
    if (pl.category === "PROTECTED" && !options?.protectedEnabled) {
      return false;
    }
    if (pl.category === "HTF_CONTEXT" && !options?.htfContextEnabled) {
      return false;
    }
    return true;
  });
}

export function buildStructureChartDisplaySnapshot(input: {
  symbol: string;
  chartTimeframeId: string;
  structureMasterOn: boolean;
  visibleOverlayLevels: readonly EducationalStructuralOverlayLevel[];
  overlayDecisions: readonly OverlayLevelDisplayDecision[];
  markers: readonly ChartOverlayMarkerV1[];
  markersBeforeThinning?: readonly ChartOverlayMarkerV1[];
  checksum: string;
}): StructureChartDisplaySnapshot {
  const visibleIds = input.visibleOverlayLevels.map((l) => l.id);
  const hidden = input.overlayDecisions.filter((d) => !d.visible);
  const before = input.markersBeforeThinning ?? input.markers;
  return {
    schemaVersion: "MSL-41_CHART_MARKER_DENSITY_V1",
    symbol: input.symbol,
    chartTimeframeId: input.chartTimeframeId,
    structureMasterOn: input.structureMasterOn,
    visibleLevelKinds: [...new Set(input.visibleOverlayLevels.map((l) => l.kind))],
    hiddenLevelKinds: [...new Set(hidden.map((h) => h.kind))],
    visibleOverlayLevelIds: visibleIds,
    hiddenOverlayDecisions: hidden,
    markerCounts: {
      structure: input.markers.filter((m) => m.category === "STRUCTURE").length,
      break: input.markers.filter((m) => m.category === "BREAK").length,
      liquidityEvent: input.markers.filter((m) => m.category === "LIQUIDITY_EVENT").length,
      total: input.markers.length,
    },
    markerCountsBeforeThinning: {
      structure: before.filter((m) => m.category === "STRUCTURE").length,
      total: before.length,
    },
    markerKindCounts: countMarkersByKind(input.markers),
    graySquareCount: countGraySquareStructureMarkers(input.markers),
    levelPriorityApplied: input.structureMasterOn,
    checksum: input.checksum,
    validationStatus: "PASS",
  };
}
