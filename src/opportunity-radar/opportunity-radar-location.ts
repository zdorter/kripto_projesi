import type { MarketStructureSnapshot } from "../wave/market-structure/market-structure-types";
import type { OpportunityLocationInfo, OpportunityRadarTimeframeId } from "./opportunity-radar-types";

/**
 * Per-timeframe location from spine SH/SL at evaluation (same spine semantics as MSL-18).
 * Does not mix HTF/LTF legs — label includes explicit timeframeId.
 */
export function describeLocationForSnapshot(
  snapshot: MarketStructureSnapshot,
  evaluationBarIndex: number,
  evaluationPrice: number,
  timeframeId: OpportunityRadarTimeframeId
): OpportunityLocationInfo | null {
  const spineHigh = [...snapshot.zigzag.externalStructure]
    .filter((s) => s.type === "HIGH" && s.confirmationBarIndex <= evaluationBarIndex)
    .sort((a, b) => a.pivotIndex - b.pivotIndex)
    .pop();
  const spineLow = [...snapshot.zigzag.externalStructure]
    .filter((s) => s.type === "LOW" && s.confirmationBarIndex <= evaluationBarIndex)
    .sort((a, b) => a.pivotIndex - b.pivotIndex)
    .pop();

  if (!spineHigh || !spineLow) {
    return {
      timeframeId,
      classification: "NO_ESTABLISHED_LOCATION",
      referenceSh: null,
      referenceSl: null,
      referenceShBar: null,
      referenceSlBar: null,
      source: "MSL-9F_CHART_SPINE",
      note: "Insufficient confirmed spine swings at evaluation.",
    };
  }

  const classification = classifyPriceInRange(
    evaluationPrice,
    spineLow.price,
    spineHigh.price
  );

  return {
    timeframeId,
    classification,
    referenceSh: spineHigh.price,
    referenceSl: spineLow.price,
    referenceShBar: spineHigh.pivotIndex,
    referenceSlBar: spineLow.pivotIndex,
    source: "MSL-9F_CHART_SPINE",
    note: `Location ${timeframeId} uses latest confirmed external spine SH/SL at evaluation.`,
  };
}

function classifyPriceInRange(price: number, sl: number, sh: number): string {
  const rangeLow = Math.min(sl, sh);
  const rangeHigh = Math.max(sl, sh);
  if (price > rangeHigh) {
    return "ABOVE_STRUCTURE_RANGE";
  }
  if (price < rangeLow) {
    return "BELOW_STRUCTURE_RANGE";
  }
  const mid = (rangeLow + rangeHigh) / 2;
  if (price >= mid) {
    return "UPPER_STRUCTURE_REGION";
  }
  return "LOWER_STRUCTURE_REGION";
}
