/**
 * Phase 18 — 1000-bar 4H window alignment + T0 vs T1 validation (RESEARCH ONLY).
 */
import type { Candle } from "../wave/types";
import {
  OPPORTUNITY_RADAR_4H_CANDLE_LIMIT,
  OPPORTUNITY_RADAR_CANDLE_LIMIT,
  OPPORTUNITY_RADAR_SYMBOLS,
} from "./opportunity-radar-config";
import type { OpportunityRadarSymbol } from "./opportunity-radar-types";
import {
  PHASE12_EXTENDED_4H_LIMIT,
  PHASE12_HOLDOUT_START_RATIO,
} from "./opportunity-radar-bullish-reclaim-phase12-validation";
import { PHASE16_ATR_CONVENTION } from "./opportunity-radar-bullish-reclaim-phase16-r-range-research";
import { PHASE17_R_RANGE_MIN_ATR } from "./opportunity-radar-bullish-reclaim-phase17-combined-context";
import {
  aggregateReclaimCohort,
  detectBullishReclaimCandidates,
  filterCloseReclaimOnly,
  reclaimRedRangeAtLeastAtr,
  type AggregateRow,
  type BullishReclaimCandidate,
} from "./opportunity-radar-bullish-reclaim-research";

export const OR_BULLISH_RECLAIM_PHASE18_SCHEMA = "OR_BULLISH_RECLAIM_PHASE18_V1" as const;

export type Phase18Classification =
  | "PROMISING_RESEARCH_RESULT"
  | "NOT_SUPPORTED"
  | "INSUFFICIENT_SAMPLE";

export interface Phase18TierRow {
  tierId: "T0" | "T1";
  definition: string;
  fullSample: AggregateRow;
  outOfSample: AggregateRow;
  vsT0: {
    fullSuccess1AtrLiftPp: number | null;
    oosSuccess1AtrLiftPp: number | null;
    eventCountDelta: number;
  };
  sampleFlags: { oosNSmall: boolean; oosNVerySmall: boolean };
}

export interface Phase18BullishReclaimWindowReport {
  schemaVersion: typeof OR_BULLISH_RECLAIM_PHASE18_SCHEMA;
  productionImplementationAllowed: false;
  generatedAtUtc: string;
  applicationWindow: {
    opportunityRadar4hCandleLimit: number;
    ltfCandleLimit: number;
    researchDatasetBarsPerSymbol: number;
    note: "Live 4H charts fetch via opportunityRadarCandleLimitForTimeframe(4H)";
  };
  dataset: {
    symbols: OpportunityRadarSymbol[];
    timeframe: "4H";
    holdoutStartRatio: number;
    rRangeConvention: string;
    frozenDetector: "detectBullishReclaimCandidates + filterCloseReclaimOnly (unchanged)";
    comparableToPhase17: true;
  };
  tiers: Phase18TierRow[];
  t1OosLiftVsT0Pp: number | null;
  crossSymbol: {
    t1OosSpreadPp: number | null;
    t1EventsPerSymbolMin: number;
    t1EventsPerSymbolMax: number;
    t1OosEventsPerSymbolMin: number;
    t1OosEventsPerSymbolMax: number;
    unstable: boolean;
  };
  decision: {
    classification: Phase18Classification;
    confidence: "LOW" | "MEDIUM" | "HIGH";
    rationale: string[];
  };
  productionSafety: Record<string, string>;
}

function liftPp(a: number | null | undefined, b: number | null | undefined): number | null {
  if (a == null || b == null) {
    return null;
  }
  return (a - b) * 100;
}

function tierPredicate(
  tierId: "T0" | "T1",
  candlesBySymbol: Record<OpportunityRadarSymbol, readonly Candle[]>
): (c: BullishReclaimCandidate) => boolean {
  return (c) => {
    if (c.variant !== "CLOSE_RECLAIM") {
      return false;
    }
    if (tierId === "T0") {
      return true;
    }
    const candles = candlesBySymbol[c.symbol];
    return candles?.length ? reclaimRedRangeAtLeastAtr(c, candles, PHASE17_R_RANGE_MIN_ATR) : false;
  };
}

export function buildPhase18WindowValidationReport(
  candlesBySymbol: Record<OpportunityRadarSymbol, readonly Candle[]>
): Phase18BullishReclaimWindowReport {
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

  const buildRow = (tierId: "T0" | "T1", label: string): Phase18TierRow => {
    const pred = tierPredicate(tierId, candlesBySymbol);
    const full = aggregateReclaimCohort(label, allClose, pred);
    const oos = aggregateReclaimCohort(label, allClose.filter(oosFilter), pred);
    const t0 = aggregateReclaimCohort("T0", allClose, tierPredicate("T0", candlesBySymbol));
    const t0Oos = aggregateReclaimCohort(
      "T0",
      allClose.filter(oosFilter),
      tierPredicate("T0", candlesBySymbol)
    );
    return {
      tierId,
      definition:
        tierId === "T0"
          ? "CLOSE_RECLAIM"
          : `CLOSE_RECLAIM + R.range >= ${PHASE17_R_RANGE_MIN_ATR.toFixed(2)} ATR`,
      fullSample: full,
      outOfSample: oos,
      vsT0: {
        fullSuccess1AtrLiftPp: liftPp(full.successRate["1"], t0.successRate["1"]),
        oosSuccess1AtrLiftPp: liftPp(oos.successRate["1"], t0Oos.successRate["1"]),
        eventCountDelta: full.candidates - t0.candidates,
      },
      sampleFlags: {
        oosNSmall: oos.candidates < 20,
        oosNVerySmall: oos.candidates < 10,
      },
    };
  };

  const tiers = [buildRow("T0", "T0 baseline"), buildRow("T1", "T1 R-range >= 1 ATR")];
  const t0 = tiers[0]!;
  const t1 = tiers[1]!;
  const oosLift = t1.vsT0.oosSuccess1AtrLiftPp;

  const t1PerSym = OPPORTUNITY_RADAR_SYMBOLS.map((symbol) => {
    const candles = candlesBySymbol[symbol] ?? [];
    const pred = tierPredicate("T1", candlesBySymbol);
    const rows = allClose.filter((c) => c.symbol === symbol && pred(c));
    const oosRows = rows.filter(oosFilter);
    return { symbol, events: rows.length, oosEvents: oosRows.length };
  });

  const t1OosRates = t1PerSym
    .map((p) => {
      const pred = tierPredicate("T1", candlesBySymbol);
      const rows = allClose.filter((c) => c.symbol === p.symbol && pred(c) && oosFilter(c));
      const t12 = rows.map((c) => c.forward.find((f) => f.horizon === 12)).filter(Boolean);
      const hits = t12.filter((f) => f!.successByAtr["1"]).length;
      return t12.length >= 3 ? hits / t12.length : null;
    })
    .filter((r): r is number => r != null);

  const spread =
    t1OosRates.length >= 2 ? (Math.max(...t1OosRates) - Math.min(...t1OosRates)) * 100 : null;

  let classification: Phase18Classification = "NOT_SUPPORTED";
  let confidence: "LOW" | "MEDIUM" | "HIGH" = "LOW";
  const rationale: string[] = [
    PHASE16_ATR_CONVENTION,
    `Research bars/symbol: ${PHASE12_EXTENDED_4H_LIMIT}; app 4H limit: ${OPPORTUNITY_RADAR_4H_CANDLE_LIMIT}.`,
    `T0 OOS n=${t0.outOfSample.candidates}, T1 OOS n=${t1.outOfSample.candidates}.`,
    `T1 OOS lift vs T0: ${oosLift?.toFixed(1) ?? "—"} pp.`,
  ];

  if (t1.outOfSample.candidates < 20) {
    classification = "INSUFFICIENT_SAMPLE";
    rationale.push("T1 OOS N < 20 — cannot validate for production or further filters.");
  } else if (oosLift != null && oosLift >= 5 && (spread == null || spread <= 35)) {
    classification = "PROMISING_RESEARCH_RESULT";
    confidence = "MEDIUM";
    rationale.push("T1 directionally stronger than T0 on OOS with adequate T1 OOS N.");
  } else if (oosLift != null && oosLift >= 2) {
    classification = "PROMISING_RESEARCH_RESULT";
    confidence = "LOW";
    rationale.push("Modest T1 OOS lift; continue descriptive research only.");
  } else {
    classification = "NOT_SUPPORTED";
    rationale.push("T1 does not maintain meaningful OOS advantage over T0.");
  }

  if (t1.sampleFlags.oosNSmall) {
    rationale.push("T1 OOS flagged small sample (<20).");
  }

  return {
    schemaVersion: OR_BULLISH_RECLAIM_PHASE18_SCHEMA,
    productionImplementationAllowed: false,
    generatedAtUtc: new Date().toISOString(),
    applicationWindow: {
      opportunityRadar4hCandleLimit: OPPORTUNITY_RADAR_4H_CANDLE_LIMIT,
      ltfCandleLimit: OPPORTUNITY_RADAR_CANDLE_LIMIT,
      researchDatasetBarsPerSymbol: PHASE12_EXTENDED_4H_LIMIT,
      note: "Live 4H charts fetch via opportunityRadarCandleLimitForTimeframe(4H)",
    },
    dataset: {
      symbols: [...OPPORTUNITY_RADAR_SYMBOLS],
      timeframe: "4H",
      holdoutStartRatio: PHASE12_HOLDOUT_START_RATIO,
      rRangeConvention: PHASE16_ATR_CONVENTION,
      frozenDetector: "detectBullishReclaimCandidates + filterCloseReclaimOnly (unchanged)",
      comparableToPhase17: true,
    },
    tiers,
    t1OosLiftVsT0Pp: oosLift,
    crossSymbol: {
      t1OosSpreadPp: spread,
      t1EventsPerSymbolMin: Math.min(...t1PerSym.map((p) => p.events)),
      t1EventsPerSymbolMax: Math.max(...t1PerSym.map((p) => p.events)),
      t1OosEventsPerSymbolMin: Math.min(...t1PerSym.map((p) => p.oosEvents)),
      t1OosEventsPerSymbolMax: Math.max(...t1PerSym.map((p) => p.oosEvents)),
      unstable: spread != null && spread > 35,
    },
    decision: { classification, confidence, rationale },
    productionSafety: {
      productionImplementationAllowed: "false",
      productionCodeChanged: "APPLICATION_4H_WINDOW_ONLY",
      mslChanged: "NO",
      phase15HistoricalMarkersChanged: "NO",
      detectorChanged: "NO",
      indexedDbChanged: "NO",
      commitAllowed: "NO",
      pushAllowed: "NO",
    },
  };
}
