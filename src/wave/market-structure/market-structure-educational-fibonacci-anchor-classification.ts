import type { MeaningfulFibLegCandidate } from "./market-structure-educational-fibonacci-anchor-types";
import type { FibAnchorMeaningfulnessClass } from "./market-structure-educational-fibonacci-anchor-tuning-types";
import { atrAtBar } from "./market-structure-educational-fibonacci-anchor";
import type { Candle } from "../types";

export function legMetricSnapshot(c: MeaningfulFibLegCandidate, candles: readonly Candle[]) {
  const range = Math.abs(c.endPrice - c.startPrice);
  const mid = (Math.abs(c.startPrice) + Math.abs(c.endPrice)) / 2;
  const pct = mid > 0 ? (range / mid) * 100 : 0;
  const atr = atrAtBar(candles, c.endBarIndex);
  return {
    percentageRange: pct,
    atrMultiple: atr > 0 ? range / atr : 0,
    durationBars: c.endBarIndex - c.startBarIndex,
    priceRange: range,
  };
}

export function classifyFibLegCandidate(input: {
  candidate: MeaningfulFibLegCandidate;
  candles: readonly Candle[];
  meaningfulPool: readonly MeaningfulFibLegCandidate[];
}): FibAnchorMeaningfulnessClass {
  const m = legMetricSnapshot(input.candidate, input.candles);
  const alternatives = input.meaningfulPool
    .filter(
      (a) =>
        !(
          a.startBarIndex === input.candidate.startBarIndex &&
          a.endBarIndex === input.candidate.endBarIndex &&
          a.direction === input.candidate.direction
        )
    )
    .map((a) => legMetricSnapshot(a, input.candles));
  const largerAlt = alternatives.find((a) => a.percentageRange >= m.percentageRange * 1.5);

  if (m.percentageRange >= 4 && m.atrMultiple >= 2.5 && m.durationBars >= 8) {
    return "CLEARLY_MEANINGFUL";
  }
  if (m.percentageRange < 2.5 && m.atrMultiple < 2.5) {
    if (largerAlt) {
      return "BORDERLINE";
    }
    return "MEANINGFUL_BUT_SMALL";
  }
  if (largerAlt || (m.percentageRange >= 2 && m.percentageRange < 4)) {
    return "BORDERLINE";
  }
  return "CLEARLY_MEANINGFUL";
}
