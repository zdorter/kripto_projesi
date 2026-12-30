/**
 * Phase 16 — Bearish R candle range (high−low) filter research (RESEARCH ONLY).
 * Does not modify detectBullishReclaimCandidates or Phase 13/15 UI filters.
 */
import type { Candle } from "../wave/types";
import { OPPORTUNITY_RADAR_SYMBOLS } from "./opportunity-radar-config";
import type { OpportunityRadarSymbol } from "./opportunity-radar-types";
import {
  PHASE12_EXTENDED_4H_LIMIT,
  PHASE12_HOLDOUT_START_RATIO,
} from "./opportunity-radar-bullish-reclaim-phase12-validation";
import {
  aggregateReclaimCohort,
  detectBullishReclaimCandidates,
  filterCloseReclaimOnly,
  reclaimRedRangeAtLeastAtr,
  type AggregateRow,
  type BullishReclaimCandidate,
} from "./opportunity-radar-bullish-reclaim-research";

export const OR_BULLISH_RECLAIM_PHASE16_SCHEMA = "OR_BULLISH_RECLAIM_PHASE16_V1" as const;

export type Phase16RRangeTierId = "T0" | "T1" | "T2" | "T3" | "T4";

export interface Phase16RRangeTierSpec {
  tierId: Phase16RRangeTierId;
  rRangeThresholdAtr: number | null;
  label: string;
}

export const PHASE16_R_RANGE_TIERS: readonly Phase16RRangeTierSpec[] = [
  { tierId: "T0", rRangeThresholdAtr: null, label: "CLOSE_RECLAIM baseline" },
  { tierId: "T1", rRangeThresholdAtr: 0.5, label: "CLOSE_RECLAIM + R.range ≥ 0.50 ATR" },
  { tierId: "T2", rRangeThresholdAtr: 0.75, label: "CLOSE_RECLAIM + R.range ≥ 0.75 ATR" },
  { tierId: "T3", rRangeThresholdAtr: 1.0, label: "CLOSE_RECLAIM + R.range ≥ 1.00 ATR" },
  { tierId: "T4", rRangeThresholdAtr: 1.5, label: "CLOSE_RECLAIM + R.range ≥ 1.50 ATR" },
] as const;

export const PHASE16_ATR_CONVENTION =
  "R.range = R.high − R.low; R.rangeATR = R.range / ATR at R bar (computeAtrSeries, OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod)";

export interface Phase16TierValidationRow {
  tierId: Phase16RRangeTierId;
  rRangeThresholdAtr: number | null;
  label: string;
  fullSample: AggregateRow;
  outOfSample: AggregateRow;
}

export interface Phase16PerCoinRow {
  symbol: OpportunityRadarSymbol;
  tierId: Phase16RRangeTierId;
  events: number;
  success1AtrT12: number | null;
  adverseFirst1AtrT12: number | null;
  insufficientSample: boolean;
}

export type Phase16ResearchRecommendation =
  | "SUPPORTED"
  | "PARTIALLY_SUPPORTED"
  | "NOT_SUPPORTED"
  | "INSUFFICIENT_SAMPLE";

export interface Phase16BullishReclaimRRangeReport {
  schemaVersion: typeof OR_BULLISH_RECLAIM_PHASE16_SCHEMA;
  productionImplementationAllowed: false;
  generatedAtUtc: string;
  dataset: {
    symbols: OpportunityRadarSymbol[];
    timeframe: "4H";
    extended4hLimit: number;
    holdoutStartRatio: number;
    atrConvention: string;
    frozenDetector: "detectBullishReclaimCandidates + filterCloseReclaimOnly (unchanged)";
  };
  tierValidation: Phase16TierValidationRow[];
  perCoin: Phase16PerCoinRow[];
  vsBaseline: {
    baselineTierId: "T0";
    rows: {
      tierId: Phase16RRangeTierId;
      eventCountDelta: number;
      fullSuccess1AtrLiftPp: number | null;
      oosSuccess1AtrLiftPp: number | null;
    }[];
  };
  crossSymbolStability: {
    unstableTiers: Phase16RRangeTierId[];
    notes: string[];
  };
  decision: {
    recommendation: Phase16ResearchRecommendation;
    rRange1AtrHypothesisSupported: boolean;
    confidence: "LOW" | "MEDIUM" | "HIGH";
    rationale: string[];
  };
  productionSafety: Record<string, string>;
}

function tierPredicate(
  tier: Phase16RRangeTierSpec,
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
    if (tier.rRangeThresholdAtr == null) {
      return true;
    }
    return reclaimRedRangeAtLeastAtr(c, candles, tier.rRangeThresholdAtr);
  };
}

function tierRow(
  all: BullishReclaimCandidate[],
  tier: Phase16RRangeTierSpec,
  candlesBySymbol: Record<OpportunityRadarSymbol, readonly Candle[]>,
  sliceFilter?: (c: BullishReclaimCandidate) => boolean
): AggregateRow {
  const pred = tierPredicate(tier, candlesBySymbol);
  const pool = sliceFilter ? all.filter(sliceFilter) : all;
  return aggregateReclaimCohort(tier.label, pool, pred);
}

export function buildPhase16RRangeResearchReport(
  candlesBySymbol: Record<OpportunityRadarSymbol, readonly Candle[]>
): Phase16BullishReclaimRRangeReport {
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

  const tierValidation: Phase16TierValidationRow[] = PHASE16_R_RANGE_TIERS.map((tier) => ({
    tierId: tier.tierId,
    rRangeThresholdAtr: tier.rRangeThresholdAtr,
    label: tier.label,
    fullSample: tierRow(allClose, tier, candlesBySymbol),
    outOfSample: tierRow(allClose, tier, candlesBySymbol, oosFilter),
  }));

  const perCoin: Phase16PerCoinRow[] = [];
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const candles = candlesBySymbol[symbol] ?? [];
    for (const tier of PHASE16_R_RANGE_TIERS) {
      const pred = tierPredicate(tier, candlesBySymbol);
      const rows = allClose.filter((c) => c.symbol === symbol && pred(c));
      const t12 = rows
        .map((c) => c.forward.find((f) => f.horizon === 12))
        .filter(Boolean);
      const hits = t12.filter((f) => f!.successByAtr["1"]).length;
      const adverse = t12.filter((f) => f!.adverseFirstByAtr["1"]).length;
      perCoin.push({
        symbol,
        tierId: tier.tierId,
        events: rows.length,
        success1AtrT12: t12.length ? hits / t12.length : null,
        adverseFirst1AtrT12: t12.length ? adverse / t12.length : null,
        insufficientSample: rows.length < 20,
      });
    }
  }

  const baseline = tierValidation.find((t) => t.tierId === "T0")!;
  const baseFull = baseline.fullSample.successRate["1"] ?? 0;
  const baseOos = baseline.outOfSample.successRate["1"] ?? 0;
  const baseN = baseline.fullSample.candidates;

  const vsBaseline = {
    baselineTierId: "T0" as const,
    rows: tierValidation.map((t) => ({
      tierId: t.tierId,
      eventCountDelta: t.fullSample.candidates - baseN,
      fullSuccess1AtrLiftPp:
        t.fullSample.successRate["1"] != null
          ? (t.fullSample.successRate["1"]! - baseFull) * 100
          : null,
      oosSuccess1AtrLiftPp:
        t.outOfSample.successRate["1"] != null
          ? (t.outOfSample.successRate["1"]! - baseOos) * 100
          : null,
    })),
  };

  const unstableTiers: Phase16RRangeTierId[] = [];
  const stabilityNotes: string[] = [];
  for (const tier of PHASE16_R_RANGE_TIERS) {
    if (tier.tierId === "T0") {
      continue;
    }
    const rates = perCoin
      .filter((p) => p.tierId === tier.tierId && p.success1AtrT12 != null && p.events >= 5)
      .map((p) => p.success1AtrT12!);
    if (rates.length >= 2) {
      const spread = Math.max(...rates) - Math.min(...rates);
      if (spread > 0.35) {
        unstableTiers.push(tier.tierId);
        stabilityNotes.push(
          `${tier.tierId}: cross-symbol +1 ATR spread ${(spread * 100).toFixed(0)}pp (>35pp).`
        );
      }
    }
  }

  const t3 = tierValidation.find((t) => t.tierId === "T3")!;
  const t3Full = t3.fullSample.successRate["1"];
  const t3Oos = t3.outOfSample.successRate["1"];
  const t3N = t3.fullSample.candidates;
  const t3OosN = t3.outOfSample.candidates;

  let recommendation: Phase16ResearchRecommendation = "NOT_SUPPORTED";
  let confidence: "LOW" | "MEDIUM" | "HIGH" = "LOW";
  const rationale: string[] = [
    PHASE16_ATR_CONVENTION,
    `Hold-out split: first ${(PHASE12_HOLDOUT_START_RATIO * 100).toFixed(0)}% in-sample / remainder OOS (Phase 12 frozen).`,
    `T0 CLOSE_RECLAIM n=${baseN}, full +1 ATR ${(baseFull * 100).toFixed(1)}%, OOS ${(baseOos * 100).toFixed(1)}%.`,
  ];

  if (baseN < 40) {
    recommendation = "INSUFFICIENT_SAMPLE";
    rationale.push("Baseline event count too small for reliable tier comparison.");
  } else {
    const bestTier = [...tierValidation]
      .filter((t) => t.tierId !== "T0")
      .sort((a, b) => (b.outOfSample.successRate["1"] ?? 0) - (a.outOfSample.successRate["1"] ?? 0))[0];

    const oosLift =
      bestTier && bestTier.outOfSample.successRate["1"] != null
        ? bestTier.outOfSample.successRate["1"]! - baseOos
        : 0;

    if (
      bestTier &&
      bestTier.outOfSample.candidates >= 25 &&
      oosLift >= 0.05 &&
      !unstableTiers.includes(bestTier.tierId)
    ) {
      recommendation = "SUPPORTED";
      confidence = "MEDIUM";
      rationale.push(
        `${bestTier.tierId} OOS +1 ATR lift ${(oosLift * 100).toFixed(1)}pp with n=${bestTier.outOfSample.candidates}.`
      );
    } else if (bestTier && bestTier.outOfSample.candidates >= 15 && oosLift >= 0.02) {
      recommendation = "PARTIALLY_SUPPORTED";
      confidence = "LOW";
      rationale.push(
        `${bestTier.tierId} shows modest OOS lift ${(oosLift * 100).toFixed(1)}pp; limited stability or sample.`
      );
    } else if (t3N < 20) {
      recommendation = "INSUFFICIENT_SAMPLE";
      rationale.push("T3 (≥1.00 ATR R-range) has insufficient events for judgment.");
    } else {
      recommendation = "NOT_SUPPORTED";
      rationale.push("No tier shows meaningful OOS improvement over T0 with adequate sample.");
    }
  }

  const rRange1AtrHypothesisSupported =
    recommendation === "SUPPORTED" ||
    (t3Full != null &&
      t3Oos != null &&
      t3Oos >= baseOos + 0.03 &&
      t3OosN >= 20 &&
      !unstableTiers.includes("T3"));

  if (t3N >= 5) {
    rationale.push(
      `T3 (≥1.00 ATR R-range): full +1 ATR ${t3Full != null ? (t3Full * 100).toFixed(1) : "—"}%, OOS ${t3Oos != null ? (t3Oos * 100).toFixed(1) : "—"}% (n=${t3N}, OOS n=${t3OosN}).`
    );
  }

  return {
    schemaVersion: OR_BULLISH_RECLAIM_PHASE16_SCHEMA,
    productionImplementationAllowed: false,
    generatedAtUtc: new Date().toISOString(),
    dataset: {
      symbols: [...OPPORTUNITY_RADAR_SYMBOLS],
      timeframe: "4H",
      extended4hLimit: PHASE12_EXTENDED_4H_LIMIT,
      holdoutStartRatio: PHASE12_HOLDOUT_START_RATIO,
      atrConvention: PHASE16_ATR_CONVENTION,
      frozenDetector: "detectBullishReclaimCandidates + filterCloseReclaimOnly (unchanged)",
    },
    tierValidation,
    perCoin,
    vsBaseline,
    crossSymbolStability: {
      unstableTiers,
      notes: stabilityNotes,
    },
    decision: {
      recommendation,
      rRange1AtrHypothesisSupported,
      confidence,
      rationale,
    },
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
