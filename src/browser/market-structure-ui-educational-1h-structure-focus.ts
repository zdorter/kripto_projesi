import type { ChartOverlayMarkerV1 } from "../wave/market-structure/market-structure-chart-overlay-types";
import {
  countGraySquareStructureMarkers,
  isStructureLabelMarkerKind,
  keepLatestShSlStructureMarkers,
} from "./market-structure-ui-chart-visual-hierarchy";
import type {
  Educational1hStructureMarkerAuditRow,
  StructureMarkerImportanceClass,
} from "./market-structure-ui-educational-1h-structure-focus-types";

const LABEL_KINDS = ["HH", "HL", "LH", "LL"] as const;

function latestMarkerByKind(
  markers: readonly ChartOverlayMarkerV1[],
  kind: string
): ChartOverlayMarkerV1 | null {
  let best: ChartOverlayMarkerV1 | null = null;
  for (const m of markers) {
    if (m.category !== "STRUCTURE" || m.kind !== kind) {
      continue;
    }
    if (!best || m.time >= best.time) {
      best = m;
    }
  }
  return best;
}

function structureLabels(markers: readonly ChartOverlayMarkerV1[]): ChartOverlayMarkerV1[] {
  return markers
    .filter((m) => m.category === "STRUCTURE" && isStructureLabelMarkerKind(m.kind))
    .sort((a, b) => a.time - b.time);
}

/** Alternation chain from the latest label backward (structural sequence, not last-N). */
export function selectStructureSequenceRepresentativeLabels(
  labels: readonly ChartOverlayMarkerV1[]
): ChartOverlayMarkerV1[] {
  if (!labels.length) {
    return [];
  }
  const sorted = [...labels].sort((a, b) => a.time - b.time);
  const latestByKind = new Map<string, ChartOverlayMarkerV1>();
  for (const m of sorted) {
    latestByKind.set(m.kind, m);
  }
  const chain: ChartOverlayMarkerV1[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const m = sorted[i]!;
    if (!chain.length) {
      chain.unshift(m);
      continue;
    }
    if (m.kind !== chain[0]!.kind) {
      chain.unshift(m);
    }
  }
  const byId = new Map<string, ChartOverlayMarkerV1>();
  for (const m of latestByKind.values()) {
    byId.set(m.id, m);
  }
  for (const m of chain) {
    byId.set(m.id, m);
  }
  let kept = [...byId.values()].sort((a, b) => a.time - b.time);
  const softCap = 24;
  if (kept.length > softCap) {
    const protectedIds = new Set(latestByKind.values().map((m) => m.id));
    const trimmable = kept.filter((m) => !protectedIds.has(m.id));
    const need = kept.length - softCap;
    const remove = new Set(trimmable.slice(0, need).map((m) => m.id));
    kept = kept.filter((m) => !remove.has(m.id));
  }
  return kept;
}

export function classifyStructureMarkerImportance(
  marker: ChartOverlayMarkerV1,
  context: {
    latestByKind: Map<string, ChartOverlayMarkerV1 | null>;
    sequenceIds: Set<string>;
    shSlTimes: Set<number>;
  }
): StructureMarkerImportanceClass {
  if (marker.category !== "STRUCTURE") {
    return "P2";
  }
  if (marker.kind === "SH" || marker.kind === "SL") {
    const latest = context.latestByKind.get(marker.kind);
    return latest?.id === marker.id ? "P0" : "P4";
  }
  if (!isStructureLabelMarkerKind(marker.kind)) {
    return "P2";
  }
  const latest = context.latestByKind.get(marker.kind);
  if (latest?.id === marker.id) {
    return "P1";
  }
  if (context.sequenceIds.has(marker.id)) {
    return "P2";
  }
  return "P3";
}

export function auditEducational1hStructureMarkers(
  markers: readonly ChartOverlayMarkerV1[],
  priceLineKinds: readonly string[] = []
): Educational1hStructureMarkerAuditRow[] {
  const structure = markers.filter((m) => m.category === "STRUCTURE");
  const labels = structureLabels(structure);
  const sequence = selectStructureSequenceRepresentativeLabels(labels);
  const sequenceIds = new Set(sequence.map((m) => m.id));
  const latestByKind = new Map<string, ChartOverlayMarkerV1 | null>();
  for (const k of ["SH", "SL", ...LABEL_KINDS]) {
    latestByKind.set(k, latestMarkerByKind(structure, k));
  }
  const shSlTimes = new Set(
    structure.filter((m) => m.kind === "SH" || m.kind === "SL").map((m) => m.time)
  );
  const byTime = new Map<number, ChartOverlayMarkerV1[]>();
  for (const m of structure) {
    const list = byTime.get(m.time) ?? [];
    list.push(m);
    byTime.set(m.time, list);
  }
  const lineKindSet = new Set(priceLineKinds.map((k) => k.toUpperCase()));
  return structure.map((m) => {
    const peers = (byTime.get(m.time) ?? []).filter((p) => p.id !== m.id).map((p) => p.kind);
    const latest = latestByKind.get(m.kind);
    return {
      id: m.id,
      barTime: m.time,
      price: m.price,
      kind: m.kind,
      importance: classifyStructureMarkerImportance(m, { latestByKind, sequenceIds, shSlTimes }),
      latestRepresentativeOfKind: latest?.id === m.id,
      sameBarPeerKinds: peers,
      representedByPriceLine: lineKindSet.has(m.kind.toUpperCase()),
    };
  });
}

/**
 * MSL-54 — 1H display-only structure focus (after MSL-41 projection).
 */
export function applyEducational1hStructureMarkerFocus(
  markers: readonly ChartOverlayMarkerV1[],
  options?: { enabled?: boolean; useLegacyPresentation?: boolean }
): ChartOverlayMarkerV1[] {
  if (options?.useLegacyPresentation === true || options?.enabled === false) {
    return [...markers];
  }
  let result = keepLatestShSlStructureMarkers(markers);
  const nonStructure = result.filter((m) => m.category !== "STRUCTURE");
  const structure = result.filter((m) => m.category === "STRUCTURE");
  const labels = structureLabels(structure);
  const spine = structure.filter((m) => !isStructureLabelMarkerKind(m.kind));
  const keptLabels = selectStructureSequenceRepresentativeLabels(labels);
  return [...nonStructure, ...spine, ...keptLabels].sort((a, b) => a.time - b.time);
}

export function representativeSequenceKinds(markers: readonly ChartOverlayMarkerV1[]): string[] {
  return structureLabels(markers).map((m) => m.kind);
}

export function evaluateStructureSequenceReadable(markers: readonly ChartOverlayMarkerV1[]): boolean {
  const labels = structureLabels(markers);
  if (labels.length < 2) {
    return labels.length === 1;
  }
  const sorted = [...labels].sort((a, b) => a.time - b.time);
  const tail = sorted.slice(-Math.min(6, sorted.length));
  let changes = 0;
  for (let i = 1; i < tail.length; i++) {
    if (tail[i]!.kind !== tail[i - 1]!.kind) {
      changes++;
    }
  }
  return changes >= 1;
}

export function latestShSlVisible(markers: readonly ChartOverlayMarkerV1[]): {
  latestShVisible: boolean;
  latestSlVisible: boolean;
} {
  const after = applyEducational1hStructureMarkerFocus(markers);
  const latestSh = latestMarkerByKind(markers, "SH");
  const latestSl = latestMarkerByKind(markers, "SL");
  const ids = new Set(after.map((m) => m.id));
  return {
    latestShVisible: latestSh == null || ids.has(latestSh.id),
    latestSlVisible: latestSl == null || ids.has(latestSl.id),
  };
}

export function countStructureMarkers(markers: readonly ChartOverlayMarkerV1[]): number {
  return markers.filter((m) => m.category === "STRUCTURE").length;
}

export function countMarkersByKind(markers: readonly ChartOverlayMarkerV1[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of markers) {
    if (m.category !== "STRUCTURE") {
      continue;
    }
    out[m.kind] = (out[m.kind] ?? 0) + 1;
  }
  return out;
}

export function classifyEducationalStructureVisualDensity(
  structureMarkerCount: number,
  structurePriceLineCount: number,
  fibLineCount: number
): import("./market-structure-ui-educational-1h-structure-focus-types").EducationalStructureVisualDensityClass {
  const layers = structurePriceLineCount + fibLineCount;
  if (structureMarkerCount > 55 || structureMarkerCount + layers > 62) {
    return "TOO_DENSE";
  }
  if (structureMarkerCount > 32 || layers + structureMarkerCount > 48) {
    return "DENSE";
  }
  if (structureMarkerCount <= 12 && layers <= 8) {
    return "LOW";
  }
  return "NORMAL";
}

export { countGraySquareStructureMarkers };
