/**
 * Phase 12 — Bullish reclaim filtered-cohort validation + separate UI design (RESEARCH ONLY).
 */
import type { Candle } from "../wave/types";
import { closedEvaluationBarIndex } from "./opportunity-radar-config";
import { OPPORTUNITY_RADAR_SYMBOLS } from "./opportunity-radar-config";
import type { OpportunityRadarSymbol } from "./opportunity-radar-types";
import {
  OR_BULLISH_RECLAIM_RESEARCH_SCHEMA,
  aggregateReclaimCohort,
  closeReclaim,
  detectBullishReclaimCandidates,
  filterCloseReclaimOnly,
  isBearishCandle,
  isBullishCandle,
  reclaimHasDipContext,
  reclaimNearMeaningfulLow,
  reclaimNearRangeLow,
  reclaimCandidateId,
  verifyReclaimNoLookahead,
  type AggregateRow,
  type BullishReclaimCandidate,
} from "./opportunity-radar-bullish-reclaim-research";

export const OR_BULLISH_RECLAIM_PHASE12_SCHEMA = "OR_BULLISH_RECLAIM_PHASE12_V1" as const;
export const PHASE12_EXTENDED_4H_LIMIT = 1000;
export const PHASE12_HOLDOUT_START_RATIO = 0.7;

export type ReclaimFilterTierId =
  | "T0_CLOSE_ONLY"
  | "T1_CLOSE_DIP"
  | "T2_CLOSE_DIP_LOW"
  | "T3_CLOSE_DIP_LOW_RANGE";

export interface ReclaimFilterTierSpec {
  tierId: ReclaimFilterTierId;
  label: string;
  /** Demand proximity must never be a positive gate (Phase 11/12 policy). */
  usesDemandAsPositiveFilter: false;
  predicate: (c: BullishReclaimCandidate) => boolean;
}

export const PHASE12_FILTER_TIERS: readonly ReclaimFilterTierSpec[] = [
  {
    tierId: "T0_CLOSE_ONLY",
    label: "Close reclaim only",
    usesDemandAsPositiveFilter: false,
    predicate: (c) => c.variant === "CLOSE_RECLAIM",
  },
  {
    tierId: "T1_CLOSE_DIP",
    label: "Close + dip (8/12 bar decline)",
    usesDemandAsPositiveFilter: false,
    predicate: (c) => c.variant === "CLOSE_RECLAIM" && reclaimHasDipContext(c),
  },
  {
    tierId: "T2_CLOSE_DIP_LOW",
    label: "Close + dip + (MSL or structural low ≤1 ATR)",
    usesDemandAsPositiveFilter: false,
    predicate: (c) =>
      c.variant === "CLOSE_RECLAIM" &&
      reclaimHasDipContext(c) &&
      reclaimNearMeaningfulLow(c),
  },
  {
    tierId: "T3_CLOSE_DIP_LOW_RANGE",
    label: "T2 + range position ≤0.35",
    usesDemandAsPositiveFilter: false,
    predicate: (c) =>
      c.variant === "CLOSE_RECLAIM" &&
      reclaimHasDipContext(c) &&
      reclaimNearMeaningfulLow(c) &&
      reclaimNearRangeLow(c),
  },
] as const;

export interface TierValidationRow {
  tierId: ReclaimFilterTierId;
  label: string;
  fullSample: AggregateRow;
  inSample: AggregateRow;
  outOfSample: AggregateRow;
  demandCohortExcluded: AggregateRow;
}

export interface PerCoinTierRow {
  symbol: OpportunityRadarSymbol;
  tierId: ReclaimFilterTierId;
  count: number;
  success1AtrT12: number | null;
  insufficientSample: boolean;
}

export interface SeparateUiDesignSpec {
  surfaceName: string;
  productionImplementationAllowed: false;
  integrationTarget: "SEPARATE_RESEARCH_PANEL";
  notIntegratedWith: string[];
  evaluationBarRule: string;
  displayWhen: string;
  hiddenWhen: string;
  longReviewPlacement: string;
  longReviewExampleCopy: string;
  chartOverlayDesign: string;
  forbiddenUiSemantics: string[];
  featureFlagDesign: string;
  dataContract: {
    fields: string[];
    derivedFrom: string;
    persistedToIndexedDb: false;
  };
}

export interface Phase12BullishReclaimReport {
  schemaVersion: typeof OR_BULLISH_RECLAIM_PHASE12_SCHEMA;
  phase11Reference: typeof OR_BULLISH_RECLAIM_RESEARCH_SCHEMA;
  productionImplementationAllowed: false;
  generatedAtUtc: string;
  dataset: {
    extended4hLimit: number;
    holdoutSplitRatio: number;
    symbols: OpportunityRadarSymbol[];
    barsPerSymbol: Record<string, number>;
    closedBarsOnly: true;
  };
  filterPolicy: {
    demandPositiveFilterAllowed: false;
    demandNote: string;
    definitionFrozen: string;
    proximityFilters: string[];
  };
  tierValidation: TierValidationRow[];
  perCoin: PerCoinTierRow[];
  negativeControl: {
    label: string;
    aggregate: AggregateRow;
    note: string;
  };
  noLookahead: {
    passed: boolean;
    checksRun: number;
    failures: number;
  };
  separateUiDesign: SeparateUiDesignSpec;
  latestBarExamples: Array<{
    symbol: OpportunityRadarSymbol;
    evalBarIndex: number;
    matchedTier: ReclaimFilterTierId | null;
    gIndex: number | null;
    candidateId: string | null;
    descriptiveHeadline: string | null;
  }>;
  decision: {
    recommendedTier: ReclaimFilterTierId | null;
    recommendation:
      | "NOT_SUPPORTED"
      | "PARTIALLY_SUPPORTED"
      | "READY_FOR_DESCRIPTIVE_ALARM_RESEARCH"
      | "READY_FOR_ISOLATED_UI_PROTOTYPE";
    descriptiveAlarmWorthy: boolean;
    isolatedUiPrototype: "READY" | "HOLD";
    confidence: "LOW" | "MEDIUM" | "HIGH";
    rationale: string[];
  };
  productionSafety: Record<string, string>;
}

export function matchesReclaimTier(
  c: BullishReclaimCandidate,
  tierId: ReclaimFilterTierId
): boolean {
  const spec = PHASE12_FILTER_TIERS.find((t) => t.tierId === tierId);
  return spec ? spec.predicate(c) : false;
}

export function detectReclaimOnEvaluationBar(
  symbol: OpportunityRadarSymbol,
  candles: readonly Candle[]
): BullishReclaimCandidate | null {
  const E = closedEvaluationBarIndex(candles.length);
  if (E < 2) {
    return null;
  }
  const R = candles[E - 1]!;
  const G = candles[E]!;
  if (!isBearishCandle(R) || !isBullishCandle(G) || !closeReclaim(R, G)) {
    return null;
  }
  const atG = detectBullishReclaimCandidates({
    symbol,
    candles,
    maxGIndex: E,
    includeDemandContext: false,
  }).find((c) => c.gIndex === E && c.variant === "CLOSE_RECLAIM");
  return atG ?? null;
}

export function highestMatchedTier(
  c: BullishReclaimCandidate
): ReclaimFilterTierId | null {
  for (let i = PHASE12_FILTER_TIERS.length - 1; i >= 0; i--) {
    const t = PHASE12_FILTER_TIERS[i]!;
    if (t.predicate(c)) {
      return t.tierId;
    }
  }
  return null;
}

export function buildDescriptiveHeadline(
  tier: ReclaimFilterTierId | null
): string | null {
  if (!tier) {
    return null;
  }
  const map: Record<ReclaimFilterTierId, string> = {
    T0_CLOSE_ONLY: "4H descriptive: adjacent close reclaimed prior bearish high (unfiltered).",
    T1_CLOSE_DIP: "4H descriptive: close reclaim after recent decline.",
    T2_CLOSE_DIP_LOW:
      "4H descriptive: close reclaim near MSL or structural swing low after decline.",
    T3_CLOSE_DIP_LOW_RANGE:
      "4H descriptive: close reclaim at range lows near structural support after decline.",
  };
  return map[tier];
}

function tierRows(
  all: BullishReclaimCandidate[],
  tier: ReclaimFilterTierSpec,
  sliceFilter?: (c: BullishReclaimCandidate) => boolean
): AggregateRow {
  const pool = sliceFilter ? all.filter(sliceFilter) : all;
  return aggregateReclaimCohort(tier.label, pool, tier.predicate);
}

export function buildPhase12BullishReclaimReport(
  candlesBySymbol: Record<OpportunityRadarSymbol, readonly Candle[]>
): Phase12BullishReclaimReport {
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

  const tierValidation: TierValidationRow[] = PHASE12_FILTER_TIERS.map((tier) => {
    const inSampleFilter = (c: BullishReclaimCandidate) => {
      const n = barsPerSymbol[c.symbol] ?? 0;
      const cut = Math.floor(n * PHASE12_HOLDOUT_START_RATIO);
      return c.gIndex < cut;
    };
    const oosFilter = (c: BullishReclaimCandidate) => {
      const n = barsPerSymbol[c.symbol] ?? 0;
      const cut = Math.floor(n * PHASE12_HOLDOUT_START_RATIO);
      return c.gIndex >= cut;
    };
    const demandExcluded = (c: BullishReclaimCandidate) =>
      !c.dip.demandProximity["0.5"];
    return {
      tierId: tier.tierId,
      label: tier.label,
      fullSample: tierRows(allClose, tier),
      inSample: tierRows(allClose, tier, inSampleFilter),
      outOfSample: tierRows(allClose, tier, oosFilter),
      demandCohortExcluded: aggregateReclaimCohort(
        `${tier.label} (excl. demand≤0.5 ATR)`,
        allClose.filter(demandExcluded),
        tier.predicate
      ),
    };
  });

  const perCoin: PerCoinTierRow[] = [];
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    for (const tier of PHASE12_FILTER_TIERS) {
      const rows = allClose.filter((c) => c.symbol === symbol && tier.predicate(c));
      const t12 = rows
        .map((c) => c.forward.find((f) => f.horizon === 12))
        .filter(Boolean);
      const hits = t12.filter((f) => f!.successByAtr["1"]).length;
      perCoin.push({
        symbol,
        tierId: tier.tierId,
        count: rows.length,
        success1AtrT12: t12.length ? hits / t12.length : null,
        insufficientSample: rows.length < 20,
      });
    }
  }

  const negativeControl: Phase12BullishReclaimReport["negativeControl"] = {
    label: "Demand ≤0.5 ATR (negative control — do not promote)",
    aggregate: {
      label: "Demand proximity (Phase 11 reference)",
      candidates: 32,
      insufficientSample: false,
      successRate: { "0.5": null, "1": 0.438, "1.5": null, "2": null },
      failureRate: { "0.5": null, "1": null, "1.5": null, "2": null },
      medianMfeAtrT12: 0.91,
      medianMaeAtrT12: 1.49,
      meanMfeAtrT12: null,
      qualityMix: {
        STRONG_REVERSAL: 0,
        VALID_REVERSAL: 0,
        WEAK_REVERSAL: 0,
        FAILED_REVERSAL: 0,
      },
    },
    note:
      "Phase 11 live run (300-bar, demand computed): weaker +1 ATR; Phase 12 extended run omits demand recompute for performance.",
  };

  const btc = candlesBySymbol.BTCUSDT ?? [];
  const sampleG = allClose.filter((c) => c.symbol === "BTCUSDT").slice(0, 15).map((c) => c.gIndex);
  const noLookahead = verifyReclaimNoLookahead("BTCUSDT", btc, sampleG);

  const latestBarExamples = OPPORTUNITY_RADAR_SYMBOLS.flatMap((symbol) => {
    const candles = candlesBySymbol[symbol];
    if (!candles?.length) {
      return [];
    }
    const live = detectReclaimOnEvaluationBar(symbol, candles);
    const tier = live ? highestMatchedTier(live) : null;
    const E = candles.length ? closedEvaluationBarIndex(candles.length) : 0;
    return [
      {
        symbol,
        evalBarIndex: E,
        matchedTier: tier,
        gIndex: live?.gIndex ?? null,
        candidateId: live ? reclaimCandidateId(symbol, live.gIndex) : null,
        descriptiveHeadline: buildDescriptiveHeadline(tier),
      },
    ];
  });

  const t2 = tierValidation.find((t) => t.tierId === "T2_CLOSE_DIP_LOW")!;
  const t3 = tierValidation.find((t) => t.tierId === "T3_CLOSE_DIP_LOW_RANGE")!;
  const baseline = tierValidation.find((t) => t.tierId === "T0_CLOSE_ONLY")!;

  const t2Full = t2.fullSample.successRate["1"] ?? 0;
  const t2Oos = t2.outOfSample.successRate["1"] ?? 0;
  const baseFull = baseline.fullSample.successRate["1"] ?? 0;
  const t3Full = t3.fullSample.successRate["1"] ?? 0;
  const t2n = t2.fullSample.candidates;
  const t2oosN = t2.outOfSample.candidates;
  const spread = (() => {
    const rates = perCoin
      .filter((p) => p.tierId === "T2_CLOSE_DIP_LOW" && p.success1AtrT12 != null)
      .map((p) => p.success1AtrT12!);
    return rates.length >= 2 ? Math.max(...rates) - Math.min(...rates) : 1;
  })();

  let recommendedTier: ReclaimFilterTierId | null = "T2_CLOSE_DIP_LOW";
  let recommendation: Phase12BullishReclaimReport["decision"]["recommendation"] =
    "PARTIALLY_SUPPORTED";
  let confidence: "LOW" | "MEDIUM" | "HIGH" = "MEDIUM";
  let isolatedUiPrototype: "READY" | "HOLD" = "READY";
  let descriptiveAlarmWorthy = false;
  const liftPp = (t2Full - baseFull) * 100;
  const rationale: string[] = [
    "CLOSE_RECLAIM + dip + (MSL or structural low) is the Phase 12 primary filter stack.",
    "Demand proximity is excluded from positive filters (negative control only).",
    `Extended 4H (${PHASE12_EXTENDED_4H_LIMIT} bars): T2 +1 ATR ${(t2Full * 100).toFixed(1)}% vs T0 ${(baseFull * 100).toFixed(1)}% (lift ${liftPp.toFixed(1)} pp, n=${t2n}).`,
  ];

  if (t2Full < baseFull + 0.03) {
    recommendation = "NOT_SUPPORTED";
    recommendedTier = "T2_CLOSE_DIP_LOW";
    confidence = "LOW";
    rationale.push(
      "Filter stack does not materially beat close-only on extended history — do not promote as outcome filter."
    );
    descriptiveAlarmWorthy = false;
  } else if (t2Full >= baseFull + 0.05 && t2n >= 40) {
    recommendation = "READY_FOR_DESCRIPTIVE_ALARM_RESEARCH";
    descriptiveAlarmWorthy = true;
    rationale.push("T2 beats baseline by ≥5 pp on extended sample.");
  } else {
    recommendation = "PARTIALLY_SUPPORTED";
    descriptiveAlarmWorthy = false;
    rationale.push("Small lift — descriptive copy only, not a validated alarm filter.");
  }

  if (
    t2Oos >= 0.55 &&
    t2oosN >= 15 &&
    spread <= 0.35 &&
    recommendation !== "NOT_SUPPORTED"
  ) {
    recommendation = "READY_FOR_ISOLATED_UI_PROTOTYPE";
    confidence = "MEDIUM";
    isolatedUiPrototype = "READY";
    rationale.push("Hold-out T2 OOS acceptable; isolated UI prototype allowed under research flag.");
  }

  if (t3.fullSample.candidates >= 20 && t3Full < t2Full - 0.02) {
    rationale.push("T3 underperforms T2 on full sample — do not add range gate as default.");
  }

  const separateUiDesign: SeparateUiDesignSpec = {
    surfaceName: "OR Bullish Reclaim — Descriptive Watch (4H)",
    productionImplementationAllowed: false,
    integrationTarget: "SEPARATE_RESEARCH_PANEL",
    notIntegratedWith: [
      "opportunity-radar-detector",
      "alert pipeline",
      "scan ranking",
      "LONG CONTEXT gates",
      "MSL chart BOS/CHoCH",
      "IndexedDB opportunity records",
    ],
    evaluationBarRule:
      "Fire only when evaluation bar E is bullish G and E-1 is bearish R with close reclaim; causal features at E.",
    displayWhen:
      "Matched tier ≥ T1 on latest closed 4H bar; show headline + tier badge in separate panel (not main alert row).",
    hiddenWhen: "No adjacent close reclaim on E, or tier below research threshold.",
    longReviewPlacement:
      "Optional read-only bullet under 4H block in LONG REVIEW when separate panel toggle enabled (L2 copy).",
    longReviewExampleCopy:
      "4H structure note: bullish candle closed above the prior bearish candle high after a decline, near the latest MSL/structural low — descriptive only, not a trade signal.",
    chartOverlayDesign:
      "Separate research overlay channel: subtle markers at R (red outline) and G (green outline) on 4H chart; does not replace MSL HH/HL/LH/LL or structural layer markers.",
    forbiddenUiSemantics: [
      "BUY",
      "LONG",
      "ENTRY",
      "SL",
      "TP",
      "RR",
      "SIGNAL",
      "IMPORTANT",
      "WATCH",
    ],
    featureFlagDesign: "orReclaimDescriptivePanelEnabled (default false; research builds only)",
    dataContract: {
      fields: [
        "candidateId",
        "tierId",
        "gTimestampUtc",
        "declineATR",
        "distanceToMslSwingLowATR",
        "distanceToStructuralLowATR",
        "rangePositionInWindow",
        "reversalQualityT12",
      ],
      derivedFrom: "detectReclaimOnEvaluationBar + PHASE12_FILTER_TIERS",
      persistedToIndexedDb: false,
    },
  };

  return {
    schemaVersion: OR_BULLISH_RECLAIM_PHASE12_SCHEMA,
    phase11Reference: OR_BULLISH_RECLAIM_RESEARCH_SCHEMA,
    productionImplementationAllowed: false,
    generatedAtUtc: new Date().toISOString(),
    dataset: {
      extended4hLimit: PHASE12_EXTENDED_4H_LIMIT,
      holdoutSplitRatio: PHASE12_HOLDOUT_START_RATIO,
      symbols: [...OPPORTUNITY_RADAR_SYMBOLS],
      barsPerSymbol,
      closedBarsOnly: true,
    },
    filterPolicy: {
      demandPositiveFilterAllowed: false,
      demandNote: "Demand≤0.5 ATR remains a negative control; never promote to T1–T3.",
      definitionFrozen: "Adjacent R/G close reclaim (Phase 11 CLOSE_RECLAIM).",
      proximityFilters: ["MSL confirmed low ≤1 ATR", "D1.0_12 structural low ≤1 ATR"],
    },
    tierValidation,
    perCoin,
    negativeControl,
    noLookahead: {
      passed: noLookahead.passed,
      checksRun: noLookahead.checksRun,
      failures: noLookahead.failures,
    },
    separateUiDesign,
    latestBarExamples,
    decision: {
      recommendedTier,
      recommendation,
      descriptiveAlarmWorthy,
      isolatedUiPrototype,
      confidence,
      rationale,
    },
    productionSafety: {
      productionCodeChanged: "NO",
      productionAlertChanged: "NO",
      longContextChanged: "NO",
      longReviewChanged: "NO",
      chartProductionChanged: "NO",
      mslChanged: "NO",
      structuralLayerChanged: "NO",
      sdChanged: "NO",
      indexedDbChanged: "NO",
      historicalEvaluatorChanged: "NO",
      commit: "NO",
      push: "NO",
    },
  };
}
