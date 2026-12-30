import type { Candle } from "../types";
import type { ChartOverlayTimeframeSliceV1 } from "./market-structure-chart-overlay-types";
import {
  atrAtBar,
  educationalFibAnchorFromCandidate,
  pickMeaningfulFibonacciAnchorForTimeframe,
  rankMeaningfulFibLegCandidates,
  spinePivotFromOverlaySlice,
} from "./market-structure-educational-fibonacci-anchor";
import type { MeaningfulFibLegCandidate } from "./market-structure-educational-fibonacci-anchor-types";
import { classifyFibLegCandidate, legMetricSnapshot } from "./market-structure-educational-fibonacci-anchor-classification";
import type {
  FibAnchorTuningComparison,
  FibAnchorTuningSelectionReason,
} from "./market-structure-educational-fibonacci-anchor-tuning-types";

function sameCandidate(a: MeaningfulFibLegCandidate, b: MeaningfulFibLegCandidate): boolean {
  return (
    a.startBarIndex === b.startBarIndex &&
    a.endBarIndex === b.endBarIndex &&
    a.direction === b.direction
  );
}

/** Same direction; ends near legacy completion; not an ancient unrelated swing. */
function structurallyConnected(
  legacy: MeaningfulFibLegCandidate,
  candidate: MeaningfulFibLegCandidate,
  evaluationBarIndex: number
): boolean {
  if (candidate.direction !== legacy.direction) {
    return false;
  }
  if (candidate.endBarIndex > evaluationBarIndex) {
    return false;
  }
  const endDelta = Math.abs(candidate.endBarIndex - legacy.endBarIndex);
  if (endDelta > 6) {
    return false;
  }
  const span = legacy.endBarIndex - legacy.startBarIndex;
  const maxLookback = Math.min(160, Math.max(span * 3, 48));
  if (legacy.endBarIndex - candidate.startBarIndex > maxLookback) {
    return false;
  }
  if (evaluationBarIndex - candidate.endBarIndex > 40) {
    return false;
  }
  if (legacy.direction === "DOWN") {
    return (
      candidate.startBarIndex <= legacy.startBarIndex &&
      candidate.startPrice >= legacy.startPrice * 0.995 &&
      candidate.endPrice <= legacy.endPrice * 1.005
    );
  }
  return (
    candidate.startBarIndex <= legacy.startBarIndex &&
    candidate.startPrice <= legacy.startPrice * 1.005 &&
    candidate.endPrice >= legacy.endPrice * 0.995
  );
}

function meaningfullyWider(
  legacy: MeaningfulFibLegCandidate,
  candidate: MeaningfulFibLegCandidate,
  candles: readonly Candle[]
): boolean {
  const l = legMetricSnapshot(legacy, candles);
  const c = legMetricSnapshot(candidate, candles);
  if (c.priceRange <= l.priceRange) {
    return false;
  }
  const atr = atrAtBar(candles, candidate.endBarIndex);
  const minExtra = Math.max(l.priceRange * 0.12, atr * 0.75);
  return c.priceRange >= l.priceRange + minExtra;
}

function rankTunedCandidate(
  candidate: MeaningfulFibLegCandidate,
  legacy: MeaningfulFibLegCandidate,
  evaluationBarIndex: number,
  candles: readonly Candle[],
  classRank: number
): number {
  const m = legMetricSnapshot(candidate, candles);
  const endProximity = 30 - Math.min(30, Math.abs(candidate.endBarIndex - legacy.endBarIndex) * 4);
  const recency = 20 - Math.min(20, (evaluationBarIndex - candidate.endBarIndex) * 0.5);
  const startPenalty = Math.min(40, (legacy.endBarIndex - candidate.startBarIndex) * 0.15);
  return classRank * 100 + m.percentageRange * 4 + m.atrMultiple * 2 + endProximity + recency - startPenalty;
}

export function compareLegacyAndTunedFibonacciAnchor(input: {
  slice: ChartOverlayTimeframeSliceV1 | undefined;
  evaluationBarIndex: number;
  windowStart: number;
}): FibAnchorTuningComparison {
  const legacySelection = pickMeaningfulFibonacciAnchorForTimeframe(
    input.slice,
    input.evaluationBarIndex,
    input.windowStart
  );
  const legacyAnchor = legacySelection.anchor;
  if (!legacyAnchor) {
    return {
      legacySelection,
      legacyAnchor: null,
      tunedAnchor: null,
      anchorChanged: false,
      applyTunedToProduction: false,
      selectionReason: "LEGACY_ONLY_NO_ANCHOR",
      legacyClassification: "NOT_MEANINGFUL",
      tunedClassification: "NOT_MEANINGFUL",
    };
  }

  const spine = spinePivotFromOverlaySlice(input.slice, input.evaluationBarIndex, input.windowStart);
  const candles = input.slice?.candles ?? [];
  const { meaningfulSorted } = rankMeaningfulFibLegCandidates({
    spine,
    candles,
    evaluationBarIndex: input.evaluationBarIndex,
  });
  const legacyCandidate = meaningfulSorted.find(
    (c) =>
      c.startBarIndex === legacyAnchor.startBarIndex &&
      c.endBarIndex === legacyAnchor.endBarIndex &&
      c.direction === legacyAnchor.direction
  );
  if (!legacyCandidate) {
    return {
      legacySelection,
      legacyAnchor,
      tunedAnchor: legacyAnchor,
      anchorChanged: false,
      applyTunedToProduction: false,
      selectionReason: "LEGACY_RETAINED_NO_BETTER_CANDIDATE",
      legacyClassification: "NOT_MEANINGFUL",
      tunedClassification: "NOT_MEANINGFUL",
    };
  }

  const legacyClass = classifyFibLegCandidate({
    candidate: legacyCandidate,
    candles,
    meaningfulPool: meaningfulSorted,
  });
  if (legacyClass === "CLEARLY_MEANINGFUL") {
    return {
      legacySelection,
      legacyAnchor,
      tunedAnchor: legacyAnchor,
      anchorChanged: false,
      applyTunedToProduction: false,
      selectionReason: "LEGACY_RETAINED_CLEARLY_MEANINGFUL",
      legacyClassification: legacyClass,
      tunedClassification: legacyClass,
    };
  }

  let best: MeaningfulFibLegCandidate | null = null;
  let bestScore = -Infinity;
  for (const c of meaningfulSorted) {
    if (sameCandidate(c, legacyCandidate)) {
      continue;
    }
    if (!structurallyConnected(legacyCandidate, c, input.evaluationBarIndex)) {
      continue;
    }
    if (!meaningfullyWider(legacyCandidate, c, candles)) {
      continue;
    }
    const cls = classifyFibLegCandidate({ candidate: c, candles, meaningfulPool: meaningfulSorted });
    const classRank = cls === "CLEARLY_MEANINGFUL" ? 3 : cls === "BORDERLINE" ? 1 : 0;
    if (classRank === 0) {
      continue;
    }
    const score = rankTunedCandidate(c, legacyCandidate, input.evaluationBarIndex, candles, classRank);
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }

  if (!best) {
    return {
      legacySelection,
      legacyAnchor,
      tunedAnchor: legacyAnchor,
      anchorChanged: false,
      applyTunedToProduction: false,
      selectionReason: "LEGACY_RETAINED_NO_BETTER_CANDIDATE",
      legacyClassification: legacyClass,
      tunedClassification: legacyClass,
    };
  }

  const tunedClass = classifyFibLegCandidate({
    candidate: best,
    candles,
    meaningfulPool: meaningfulSorted,
  });
  const legacyMetrics = legMetricSnapshot(legacyCandidate, candles);
  const tunedMetrics = legMetricSnapshot(best, candles);
  const note =
    legacyClass === "BORDERLINE" || legacyClass === "MEANINGFUL_BUT_SMALL"
      ? "USING WIDER COMPLETED MEANINGFUL SWING (MSL-51 tuning)"
      : null;
  const tunedAnchor = educationalFibAnchorFromCandidate(best, note);
  const applyTuned =
    tunedClass === "CLEARLY_MEANINGFUL" &&
    (legacyClass === "BORDERLINE" || legacyClass === "MEANINGFUL_BUT_SMALL") &&
    tunedMetrics.percentageRange > legacyMetrics.percentageRange &&
    tunedMetrics.priceRange > legacyMetrics.priceRange;
  const reason: FibAnchorTuningSelectionReason = applyTuned
    ? tunedClass === "CLEARLY_MEANINGFUL"
      ? "TUNED_WIDER_CLEARLY_MEANINGFUL_IN_CONTEXT"
      : "TUNED_IMPROVED_BORDERLINE_CONTEXT"
    : "LEGACY_RETAINED_NO_BETTER_CANDIDATE";

  return {
    legacySelection,
    legacyAnchor,
    tunedAnchor: applyTuned ? tunedAnchor : legacyAnchor,
    anchorChanged: applyTuned,
    applyTunedToProduction: applyTuned,
    selectionReason: applyTuned ? reason : "LEGACY_RETAINED_NO_BETTER_CANDIDATE",
    legacyClassification: legacyClass,
    tunedClassification: applyTuned ? tunedClass : legacyClass,
  };
}

export function pickEducationalFibonacciAnchorForTimeframe(input: {
  slice: ChartOverlayTimeframeSliceV1 | undefined;
  evaluationBarIndex: number;
  windowStart: number;
}): FibAnchorTuningComparison {
  return compareLegacyAndTunedFibonacciAnchor(input);
}
