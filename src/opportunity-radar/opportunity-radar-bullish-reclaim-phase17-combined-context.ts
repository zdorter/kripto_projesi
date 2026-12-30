/**
 * Phase 17 — R-range ≥1 ATR + meaningful low context (RESEARCH ONLY).
 * Pre-specified tiers T0–T3; does not modify detector or Phase 15 markers.
 */
import type { Candle } from "../wave/types";
import { OPPORTUNITY_RADAR_SYMBOLS } from "./opportunity-radar-config";
import type { OpportunityRadarSymbol } from "./opportunity-radar-types";
import {
  PHASE12_EXTENDED_4H_LIMIT,
  PHASE12_HOLDOUT_START_RATIO,
} from "./opportunity-radar-bullish-reclaim-phase12-validation";
import { PHASE16_ATR_CONVENTION } from "./opportunity-radar-bullish-reclaim-phase16-r-range-research";
import {
  aggregateReclaimCohort,
  detectBullishReclaimCandidates,
  filterCloseReclaimOnly,
  reclaimNearMeaningfulLow,
  reclaimRedRangeAtLeastAtr,
  type AggregateRow,
  type BullishReclaimCandidate,
} from "./opportunity-radar-bullish-reclaim-research";

export const OR_BULLISH_RECLAIM_PHASE17_SCHEMA = "OR_BULLISH_RECLAIM_PHASE17_V1" as const;

export const PHASE17_R_RANGE_MIN_ATR = 1.0;

export const PHASE17_LOW_CONTEXT_DEFINITION =
  "MSL swing low OR D1.0_12 structural low within ≤1 ATR at G (Phase 12 reclaimNearMeaningfulLow)";

export type Phase17TierId = "T0" | "T1" | "T2" | "T3";

export interface Phase17TierSpec {
  tierId: Phase17TierId;
  label: string;
  definition: string;
}

export const PHASE17_TIERS: readonly Phase17TierSpec[] = [
  { tierId: "T0", label: "Baseline", definition: "CLOSE_RECLAIM" },
  {
    tierId: "T1",
    label: "R-range only",
    definition: `CLOSE_RECLAIM + R.range ≥ ${PHASE17_R_RANGE_MIN_ATR.toFixed(2)} ATR (Phase 16 T3)`,
  },
  {
    tierId: "T2",
    label: "Low context only",
    definition: `CLOSE_RECLAIM + (${PHASE17_LOW_CONTEXT_DEFINITION})`,
  },
  {
    tierId: "T3",
    label: "Combined",
    definition: `CLOSE_RECLAIM + R.range ≥ ${PHASE17_R_RANGE_MIN_ATR.toFixed(2)} ATR + (${PHASE17_LOW_CONTEXT_DEFINITION})`,
  },
] as const;

export type Phase17ResearchRecommendation =
  | "SUPPORTED"
  | "PARTIALLY_SUPPORTED"
  | "NOT_SUPPORTED"
  | "INSUFFICIENT_SAMPLE";

export interface Phase17TierValidationRow {
  tierId: Phase17TierId;
  definition: string;
  fullSample: AggregateRow;
  outOfSample: AggregateRow;
  vsT0: {
    eventCountDelta: number;
    fullSuccess1AtrLiftPp: number | null;
    oosSuccess1AtrLiftPp: number | null;
  };
  sampleFlags: {
    oosNSmall: boolean;
    oosNVerySmall: boolean;
  };
}

export interface Phase17PairwiseComparison {
  label: string;
  oosSuccess1AtrLiftPp: number | null;
  eventCountDelta: number;
}

export interface Phase17PerCoinRow {
  symbol: OpportunityRadarSymbol;
  tierId: Phase17TierId;
  events: number;
  oosEvents: number;
  success1AtrT12: number | null;
  oosSuccess1AtrT12: number | null;
  adverseFirst1AtrT12: number | null;
}

export interface Phase17BullishReclaimCombinedReport {
  schemaVersion: typeof OR_BULLISH_RECLAIM_PHASE17_SCHEMA;
  productionImplementationAllowed: false;
  generatedAtUtc: string;
  dataset: {
    symbols: OpportunityRadarSymbol[];
    timeframe: "4H";
    extended4hLimit: number;
    holdoutStartRatio: number;
    rRangeConvention: string;
    lowContextDefinition: string;
    frozenDetector: "detectBullishReclaimCandidates + filterCloseReclaimOnly (unchanged)";
  };
  tierValidation: Phase17TierValidationRow[];
  pairwiseComparisons: Phase17PairwiseComparison[];
  perCoin: Phase17PerCoinRow[];
  crossSymbolStability: {
    unstableTiers: Phase17TierId[];
    dominantSymbolWarnings: string[];
    oosSpreadByTier: Partial<Record<Phase17TierId, number | null>>;
    notes: string[];
  };
  researchInterpretation: {
    case: "A" | "B" | "C" | "D" | "INSUFFICIENT";
    summary: string;
  };
  decision: {
    recommendation: Phase17ResearchRecommendation;
    confidence: "LOW" | "MEDIUM" | "HIGH";
    rationale: string[];
  };
  productionSafety: Record<string, string>;
}

export function phase17TierPredicate(
  tierId: Phase17TierId,
  candlesBySymbol: Record<OpportunityRadarSymbol, readonly Candle[]>
): (c: BullishReclaimCandidate) => boolean {
  return (c) => {
    if (c.variant !== "CLOSE_RECLAIM") {
      return false;
    }
    const candles = candlesBySymbol[c.symbol];
    if (!candles?.length) {
      return false;
    }
    const rRangeOk = reclaimRedRangeAtLeastAtr(c, candles, PHASE17_R_RANGE_MIN_ATR);
    const lowOk = reclaimNearMeaningfulLow(c);
    switch (tierId) {
      case "T0":
        return true;
      case "T1":
        return rRangeOk;
      case "T2":
        return lowOk;
      case "T3":
        return rRangeOk && lowOk;
      default:
        return false;
    }
  };
}

function tierRow(
  all: BullishReclaimCandidate[],
  tierId: Phase17TierId,
  candlesBySymbol: Record<OpportunityRadarSymbol, readonly Candle[]>,
  sliceFilter?: (c: BullishReclaimCandidate) => boolean
): AggregateRow {
  const spec = PHASE17_TIERS.find((t) => t.tierId === tierId)!;
  const pool = sliceFilter ? all.filter(sliceFilter) : all;
  const pred = phase17TierPredicate(tierId, candlesBySymbol);
  return aggregateReclaimCohort(spec.label, pool, pred);
}

function liftPp(a: number | null | undefined, b: number | null | undefined): number | null {
  if (a == null || b == null) {
    return null;
  }
  return (a - b) * 100;
}

export function buildPhase17CombinedContextReport(
  candlesBySymbol: Record<OpportunityRadarSymbol, readonly Candle[]>
): Phase17BullishReclaimCombinedReport {
  const barsPerSymbol: Record<string, number> = {};
  const allClose: BullishReclaimCandidate[] = [];

  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const candles = candlesBySymbol[symbol] ?? [];
    barsPerSymbol[symbol] = candles.length;
    allClose.push(
      ...filterCloseReclaimOnly(
        detectBullishReclaimCandidates({ symbol, candles, includeDemandContext: false })
      )
    );
  }

  const oosFilter = (c: BullishReclaimCandidate) => {
    const n = barsPerSymbol[c.symbol] ?? 0;
    const cut = Math.floor(n * PHASE12_HOLDOUT_START_RATIO);
    return c.gIndex >= cut;
  };
  const tierValidation: Phase17TierValidationRow[] = PHASE17_TIERS.map((spec) => {
    const full = tierRow(allClose, spec.tierId, candlesBySymbol);
    const oos = tierRow(allClose, spec.tierId, candlesBySymbol, oosFilter);
    const t0Full = tierRow(allClose, "T0", candlesBySymbol);
    const t0Oos = tierRow(allClose, "T0", candlesBySymbol, oosFilter);
    return {
      tierId: spec.tierId,
      definition: spec.definition,
      fullSample: full,
      outOfSample: oos,
      vsT0: {
        eventCountDelta: full.candidates - t0Full.candidates,
        fullSuccess1AtrLiftPp: liftPp(full.successRate["1"], t0Full.successRate["1"]),
        oosSuccess1AtrLiftPp: liftPp(oos.successRate["1"], t0Oos.successRate["1"]),
      },
      sampleFlags: {
        oosNSmall: oos.candidates < 20,
        oosNVerySmall: oos.candidates < 10,
      },
    };
  });

  const getTier = (id: Phase17TierId) => tierValidation.find((t) => t.tierId === id)!;

  const pairwiseComparisons: Phase17PairwiseComparison[] = [
    { label: "T1 vs T0", oosSuccess1AtrLiftPp: getTier("T1").vsT0.oosSuccess1AtrLiftPp, eventCountDelta: getTier("T1").vsT0.eventCountDelta },
    { label: "T2 vs T0", oosSuccess1AtrLiftPp: getTier("T2").vsT0.oosSuccess1AtrLiftPp, eventCountDelta: getTier("T2").vsT0.eventCountDelta },
    { label: "T3 vs T0", oosSuccess1AtrLiftPp: getTier("T3").vsT0.oosSuccess1AtrLiftPp, eventCountDelta: getTier("T3").vsT0.eventCountDelta },
    {
      label: "T3 vs T1",
      oosSuccess1AtrLiftPp: liftPp(
        getTier("T3").outOfSample.successRate["1"],
        getTier("T1").outOfSample.successRate["1"]
      ),
      eventCountDelta:
        getTier("T3").fullSample.candidates - getTier("T1").fullSample.candidates,
    },
    {
      label: "T3 vs T2",
      oosSuccess1AtrLiftPp: liftPp(
        getTier("T3").outOfSample.successRate["1"],
        getTier("T2").outOfSample.successRate["1"]
      ),
      eventCountDelta:
        getTier("T3").fullSample.candidates - getTier("T2").fullSample.candidates,
    },
  ];

  const perCoin: Phase17PerCoinRow[] = [];
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const candles = candlesBySymbol[symbol] ?? [];
    for (const spec of PHASE17_TIERS) {
      const pred = phase17TierPredicate(spec.tierId, candlesBySymbol);
      const rows = allClose.filter((c) => c.symbol === symbol && pred(c));
      const oosRows = rows.filter(oosFilter);
      const t12 = rows.map((c) => c.forward.find((f) => f.horizon === 12)).filter(Boolean);
      const oosT12 = oosRows.map((c) => c.forward.find((f) => f.horizon === 12)).filter(Boolean);
      const hits = t12.filter((f) => f!.successByAtr["1"]).length;
      const oosHits = oosT12.filter((f) => f!.successByAtr["1"]).length;
      const adverse = t12.filter((f) => f!.adverseFirstByAtr["1"]).length;
      perCoin.push({
        symbol,
        tierId: spec.tierId,
        events: rows.length,
        oosEvents: oosRows.length,
        success1AtrT12: t12.length ? hits / t12.length : null,
        oosSuccess1AtrT12: oosT12.length ? oosHits / oosT12.length : null,
        adverseFirst1AtrT12: t12.length ? adverse / t12.length : null,
      });
    }
  }

  const unstableTiers: Phase17TierId[] = [];
  const dominantSymbolWarnings: string[] = [];
  const oosSpreadByTier: Partial<Record<Phase17TierId, number | null>> = {};
  const stabilityNotes: string[] = [];

  for (const spec of PHASE17_TIERS) {
    if (spec.tierId === "T0") {
      continue;
    }
    const rates = perCoin
      .filter((p) => p.tierId === spec.tierId && p.oosSuccess1AtrT12 != null && p.oosEvents >= 3)
      .map((p) => p.oosSuccess1AtrT12!);
    if (rates.length >= 2) {
      const spread = Math.max(...rates) - Math.min(...rates);
      oosSpreadByTier[spec.tierId] = spread;
      if (spread > 0.35) {
        unstableTiers.push(spec.tierId);
        stabilityNotes.push(`${spec.tierId}: OOS +1 ATR spread ${(spread * 100).toFixed(0)}pp across symbols.`);
      }
    }
    const t3full = getTier(spec.tierId).fullSample.candidates;
    if (t3full > 0 && spec.tierId === "T3") {
      const bySym = perCoin.filter((p) => p.tierId === "T3" && p.events > 0);
      const top = [...bySym].sort((a, b) => b.events - a.events)[0];
      if (top && top.events / t3full > 0.35) {
        dominantSymbolWarnings.push(
          `${top.symbol} contributes ${((top.events / t3full) * 100).toFixed(0)}% of T3 events (${top.events}/${t3full}).`
        );
      }
    }
  }

  const t0 = getTier("T0");
  const t1 = getTier("T1");
  const t2 = getTier("T2");
  const t3 = getTier("T3");

  const t3vs1Oos = liftPp(t3.outOfSample.successRate["1"], t1.outOfSample.successRate["1"]);
  const t3vs2Oos = liftPp(t3.outOfSample.successRate["1"], t2.outOfSample.successRate["1"]);
  const material = 5;

  let researchCase: Phase17BullishReclaimCombinedReport["researchInterpretation"]["case"] =
    "INSUFFICIENT";
  let caseSummary = "OOS sample too small for T3 comparison.";

  if (t3.outOfSample.candidates < 10) {
    researchCase = "INSUFFICIENT";
    caseSummary = "T3 OOS n < 10 — cannot assess combined hypothesis.";
  } else if (t3vs1Oos != null && t3vs2Oos != null) {
    if (t3vs1Oos >= material && t3vs2Oos >= material) {
      researchCase = "A";
      caseSummary = "T3 materially exceeds both T1 and T2 on OOS +1 ATR.";
    } else if (Math.abs(t3vs1Oos) < 3) {
      researchCase = "B";
      caseSummary = "T3 ≈ T1 — low context adds little beyond R-range on OOS.";
    } else if (Math.abs(t3vs2Oos) < 3) {
      researchCase = "C";
      caseSummary = "T3 ≈ T2 — R-range adds little beyond low context on OOS.";
    } else if (t3vs1Oos < -3 && t3vs2Oos < -3) {
      researchCase = "D";
      caseSummary = "T3 worse than both T1 and T2 on OOS.";
    } else {
      researchCase = "INSUFFICIENT";
      caseSummary = "Mixed OOS lifts — no clear Case A–D separation.";
    }
  }

  let recommendation: Phase17ResearchRecommendation = "NOT_SUPPORTED";
  let confidence: "LOW" | "MEDIUM" | "HIGH" = "LOW";
  const rationale: string[] = [
    PHASE16_ATR_CONVENTION,
    PHASE17_LOW_CONTEXT_DEFINITION,
    `Hold-out: first ${(PHASE12_HOLDOUT_START_RATIO * 100).toFixed(0)}% IS / remainder OOS.`,
    `T0 n=${t0.fullSample.candidates}, OOS n=${t0.outOfSample.candidates}.`,
    `T3 OOS n=${t3.outOfSample.candidates} (small if <20, very small if <10).`,
    caseSummary,
  ];

  if (t3.outOfSample.candidates < 10) {
    recommendation = "INSUFFICIENT_SAMPLE";
  } else if (
    researchCase === "A" &&
    t3.outOfSample.candidates >= 20 &&
    !unstableTiers.includes("T3")
  ) {
    recommendation = "SUPPORTED";
    confidence = "MEDIUM";
  } else if (
    researchCase === "A" ||
    (t3vs1Oos != null && t3vs1Oos >= 3 && t3.outOfSample.candidates >= 15)
  ) {
    recommendation = "PARTIALLY_SUPPORTED";
    confidence = "LOW";
  } else if (t3.outOfSample.candidates < 20) {
    recommendation = "INSUFFICIENT_SAMPLE";
  } else {
    recommendation = "NOT_SUPPORTED";
  }

  if (t3.sampleFlags.oosNSmall) {
    rationale.push("T3 OOS N < 20 — interpret success rates with caution.");
  }

  return {
    schemaVersion: OR_BULLISH_RECLAIM_PHASE17_SCHEMA,
    productionImplementationAllowed: false,
    generatedAtUtc: new Date().toISOString(),
    dataset: {
      symbols: [...OPPORTUNITY_RADAR_SYMBOLS],
      timeframe: "4H",
      extended4hLimit: PHASE12_EXTENDED_4H_LIMIT,
      holdoutStartRatio: PHASE12_HOLDOUT_START_RATIO,
      rRangeConvention: PHASE16_ATR_CONVENTION,
      lowContextDefinition: PHASE17_LOW_CONTEXT_DEFINITION,
      frozenDetector: "detectBullishReclaimCandidates + filterCloseReclaimOnly (unchanged)",
    },
    tierValidation,
    pairwiseComparisons,
    perCoin,
    crossSymbolStability: {
      unstableTiers,
      dominantSymbolWarnings,
      oosSpreadByTier,
      notes: stabilityNotes,
    },
    researchInterpretation: { case: researchCase, summary: caseSummary },
    decision: { recommendation, confidence, rationale },
    productionSafety: {
      productionImplementationAllowed: "false",
      mslChanged: "NO",
      structuralLayerChanged: "NO",
      detectorChanged: "NO",
      phase15HistoricalMarkersChanged: "NO",
      scannerChanged: "NO",
      commitAllowed: "NO",
      pushAllowed: "NO",
    },
  };
}
