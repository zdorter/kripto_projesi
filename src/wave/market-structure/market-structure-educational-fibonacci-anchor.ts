import type { Candle } from "../types";
import { computeAtrSeries } from "../swing-detector";
import type { ChartOverlayTimeframeSliceV1 } from "./market-structure-chart-overlay-types";
import type { EducationalFibAnchor } from "./market-structure-educational-elliott-fibonacci-context-types";
import type {
  MeaningfulFibAnchorSelectionResult,
  MeaningfulFibLegCandidate,
} from "./market-structure-educational-fibonacci-anchor-types";

type SpinePivot = {
  pivotIndex: number;
  price: number;
  swingType: string;
  structureLabel: string;
  confirmationBarIndex: number;
};

const STRUCTURE_SWING_LABELS = new Set(["SH", "SL", "HH", "HL", "LH", "LL"]);

function displayStructureLabel(p: SpinePivot): string {
  if (STRUCTURE_SWING_LABELS.has(p.structureLabel)) {
    return p.structureLabel;
  }
  return p.swingType === "HIGH" ? "SH" : "SL";
}

function sourceKindForLeg(start: SpinePivot, end: SpinePivot): MeaningfulFibLegCandidate["sourceKind"] {
  const a = displayStructureLabel(start);
  const b = displayStructureLabel(end);
  if (STRUCTURE_SWING_LABELS.has(a) && STRUCTURE_SWING_LABELS.has(b)) {
    return "CONFIRMED_SWING";
  }
  return "STRUCTURE_SPINE";
}

export function atrAtBar(candles: readonly Candle[], barIndex: number, period = 14): number {
  if (!candles.length) {
    return 0;
  }
  const series = computeAtrSeries([...candles], period);
  const idx = Math.min(Math.max(barIndex, 0), series.length - 1);
  return series[idx] ?? 0;
}

/** Uses evaluation-bar ATR — no arbitrary fixed price-percent thresholds. */
export function isMeaningfulFibLeg(input: {
  startBarIndex: number;
  endBarIndex: number;
  startPrice: number;
  endPrice: number;
  atrAtEnd: number;
}): boolean {
  const barSpan = input.endBarIndex - input.startBarIndex;
  const range = Math.abs(input.endPrice - input.startPrice);
  if (barSpan < 1 || range <= 0) {
    return false;
  }
  const atr = Math.max(input.atrAtEnd, 1e-12);
  const rangeVsAtr = range / atr;
  if (rangeVsAtr < 1.25) {
    return false;
  }
  if (barSpan <= 5 && rangeVsAtr < 2.5) {
    return false;
  }
  return true;
}

function legKind(
  start: SpinePivot,
  end: SpinePivot,
  direction: "UP" | "DOWN"
): MeaningfulFibLegCandidate["legKind"] {
  const s = displayStructureLabel(start);
  const e = displayStructureLabel(end);
  if (direction === "DOWN" && start.swingType === "HIGH" && end.swingType === "LOW") {
    if (s === "SH" || s === "HH" || s === "LH") {
      return "IMPULSE_DOWN";
    }
  }
  if (direction === "UP" && start.swingType === "LOW" && end.swingType === "HIGH") {
    if (s === "SL" || s === "HL" || s === "LL") {
      return "IMPULSE_UP";
    }
  }
  return "SPINE_LEG";
}

function legPriority(kind: MeaningfulFibLegCandidate["legKind"]): number {
  switch (kind) {
    case "IMPULSE_DOWN":
      return 4;
    case "IMPULSE_UP":
      return 3;
    case "SPINE_LEG":
      return 2;
    default:
      return 0;
  }
}

function barTimeMs(candles: readonly Candle[], barIndex: number): number | null {
  return candles[barIndex]?.time ?? null;
}

export function educationalFibAnchorFromCandidate(
  c: MeaningfulFibLegCandidate,
  educationalNote?: string | null
): EducationalFibAnchor {
  const range = Math.abs(c.endPrice - c.startPrice);
  const mid = (Math.abs(c.startPrice) + Math.abs(c.endPrice)) / 2;
  const pct = mid > 0 ? (range / mid) * 100 : 0;
  return {
    direction: c.direction,
    startBarIndex: c.startBarIndex,
    startPrice: c.startPrice,
    endBarIndex: c.endBarIndex,
    endPrice: c.endPrice,
    source: c.sourceKind,
    status: "MEANINGFUL_COMPLETED_SWING",
    startTimeMs: c.startTimeMs,
    endTimeMs: c.endTimeMs,
    startStructureLabel: c.startStructureLabel,
    endStructureLabel: c.endStructureLabel,
    priceRange: range,
    priceRangePercent: pct,
    microSwingRejected: false,
    educationalNote: educationalNote ?? null,
  };
}

function buildAnchorFromCandidate(c: MeaningfulFibLegCandidate): EducationalFibAnchor {
  return educationalFibAnchorFromCandidate(c, null);
}

export function enumerateConfirmedSpineLegCandidates(
  spine: readonly SpinePivot[],
  candles: readonly Candle[],
  E: number
): MeaningfulFibLegCandidate[] {
  const confirmed = spine
    .filter((p) => p.confirmationBarIndex <= E && p.pivotIndex <= E)
    .sort((a, b) => a.pivotIndex - b.pivotIndex);
  const out: MeaningfulFibLegCandidate[] = [];
  for (let i = 0; i < confirmed.length; i++) {
    for (let j = i + 1; j < confirmed.length; j++) {
      const start = confirmed[i]!;
      const end = confirmed[j]!;
      if (start.swingType === end.swingType) {
        continue;
      }
      let direction: "UP" | "DOWN" | null = null;
      if (start.swingType === "LOW" && end.swingType === "HIGH" && start.price < end.price) {
        direction = "UP";
      } else if (start.swingType === "HIGH" && end.swingType === "LOW" && start.price > end.price) {
        direction = "DOWN";
      }
      if (!direction) {
        continue;
      }
      out.push({
        direction,
        startBarIndex: start.pivotIndex,
        endBarIndex: end.pivotIndex,
        startPrice: start.price,
        endPrice: end.price,
        startStructureLabel: displayStructureLabel(start),
        endStructureLabel: displayStructureLabel(end),
        startTimeMs: barTimeMs(candles, start.pivotIndex),
        endTimeMs: barTimeMs(candles, end.pivotIndex),
        sourceKind: sourceKindForLeg(start, end),
        legKind: legKind(start, end, direction),
      });
    }
  }
  return out;
}

export function rankMeaningfulFibLegCandidates(input: {
  spine: readonly SpinePivot[];
  candles: readonly Candle[];
  evaluationBarIndex: number;
}): {
  meaningfulSorted: MeaningfulFibLegCandidate[];
  microSwingRejected: boolean;
} {
  const E = input.evaluationBarIndex;
  const candidates = enumerateConfirmedSpineLegCandidates(input.spine, input.candles, E);
  let microSwingRejected = false;
  const meaningful: MeaningfulFibLegCandidate[] = [];
  for (const c of candidates) {
    const atrEnd = atrAtBar(input.candles, c.endBarIndex);
    if (
      isMeaningfulFibLeg({
        startBarIndex: c.startBarIndex,
        endBarIndex: c.endBarIndex,
        startPrice: c.startPrice,
        endPrice: c.endPrice,
        atrAtEnd: atrEnd,
      })
    ) {
      meaningful.push(c);
    } else {
      microSwingRejected = true;
    }
  }
  meaningful.sort((a, b) => {
    if (b.endBarIndex !== a.endBarIndex) {
      return b.endBarIndex - a.endBarIndex;
    }
    const pri = legPriority(b.legKind) - legPriority(a.legKind);
    if (pri !== 0) {
      return pri;
    }
    return Math.abs(b.endPrice - b.startPrice) - Math.abs(a.endPrice - a.startPrice);
  });
  return { meaningfulSorted: meaningful, microSwingRejected };
}

export function explainMsl49FibSelectionReason(
  selected: MeaningfulFibLegCandidate,
  meaningfulSorted: readonly MeaningfulFibLegCandidate[]
): string {
  if (!meaningfulSorted.length) {
    return "OTHER";
  }
  const top = meaningfulSorted[0]!;
  if (
    top.startBarIndex === selected.startBarIndex &&
    top.endBarIndex === selected.endBarIndex &&
    top.direction === selected.direction
  ) {
    if (top.endBarIndex === Math.max(...meaningfulSorted.map((m) => m.endBarIndex))) {
      return "LATEST_COMPLETED_MEANINGFUL_LEG";
    }
    return "STRUCTURAL_SPINE_PRIORITY";
  }
  const largest = [...meaningfulSorted].sort(
    (a, b) => Math.abs(b.endPrice - b.startPrice) - Math.abs(a.endPrice - a.startPrice)
  )[0]!;
  if (
    largest.startBarIndex === selected.startBarIndex &&
    largest.endBarIndex === selected.endBarIndex
  ) {
    return "LARGER_CONFIRMED_SWING";
  }
  return "OTHER";
}

export function selectMeaningfulFibonacciAnchor(input: {
  spine: readonly SpinePivot[];
  candles: readonly Candle[];
  evaluationBarIndex: number;
}): MeaningfulFibAnchorSelectionResult {
  const E = input.evaluationBarIndex;
  const { meaningfulSorted: meaningful, microSwingRejected } = rankMeaningfulFibLegCandidates(input);

  if (!meaningful.length) {
    return {
      anchor: null,
      microSwingRejected,
      educationalNote:
        microSwingRejected
          ? "Meaningful completed swing not available (local moves rejected)."
          : "Meaningful completed swing not available.",
      rejectedReason: microSwingRejected ? "REJECT_MICRO_SWING" : "NO_CONFIRMED_PAIR",
    };
  }

  const candidates = enumerateConfirmedSpineLegCandidates(input.spine, input.candles, E);
  const lastSpine = input.spine
    .filter((p) => p.confirmationBarIndex <= E)
    .sort((a, b) => b.pivotIndex - a.pivotIndex)[0];
  let educationalNote: string | null = null;
  let chosen = meaningful[0]!;

  if (lastSpine && lastSpine.pivotIndex === chosen.endBarIndex) {
    const newerMicro = candidates.find(
      (c) =>
        c.endBarIndex >= lastSpine.pivotIndex &&
        c.startBarIndex >= chosen.endBarIndex - 2 &&
        !meaningful.some(
          (m) =>
            m.startBarIndex === c.startBarIndex &&
            m.endBarIndex === c.endBarIndex &&
            m.direction === c.direction
        )
    );
    if (newerMicro) {
      educationalNote = "CURRENT MOVE INCOMPLETE · USING LAST COMPLETED MEANINGFUL SWING";
    }
  } else if (chosen.endBarIndex < E - 2) {
    educationalNote = "USING LAST COMPLETED MEANINGFUL SWING";
  }

  const anchor = buildAnchorFromCandidate(chosen);
  if (educationalNote) {
    anchor.educationalNote = educationalNote;
  }
  return {
    anchor,
    microSwingRejected,
    educationalNote,
    rejectedReason: null,
  };
}

export function spinePivotFromOverlaySlice(
  slice: ChartOverlayTimeframeSliceV1 | undefined,
  E: number,
  windowStart: number
): SpinePivot[] {
  return (
    slice?.externalSpine
      .filter((p) => p.pivotIndex <= E && p.pivotIndex >= windowStart)
      .map((p) => ({
        pivotIndex: p.pivotIndex,
        price: p.price,
        swingType: p.swingType,
        structureLabel: p.structureLabel,
        confirmationBarIndex: p.confirmationBarIndex,
      }))
      .sort((a, b) => a.pivotIndex - b.pivotIndex) ?? []
  );
}

export function pickMeaningfulFibonacciAnchorForTimeframe(
  slice: ChartOverlayTimeframeSliceV1 | undefined,
  E: number,
  windowStart: number
): MeaningfulFibAnchorSelectionResult {
  const spine = spinePivotFromOverlaySlice(slice, E, windowStart);
  const candles = slice?.candles ?? [];
  return selectMeaningfulFibonacciAnchor({
    spine,
    candles,
    evaluationBarIndex: E,
  });
}
