/**
 * READ-ONLY: 1H SETUP context research (not wired to production).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Candle } from "../wave/types";
import type { TrendDirection } from "../wave/types";
import { BinanceFuturesOhlcvProvider } from "../providers/binance-ohlcv";
import {
  OPPORTUNITY_RADAR_SWING_CONFIG,
  OPPORTUNITY_RADAR_SYMBOLS,
} from "./opportunity-radar-config";
import { buildTimeframeStructureSnapshot } from "./opportunity-radar-structure";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import { describeLocationForSnapshot } from "./opportunity-radar-location";
import {
  activeLegFromSwings,
  bandDistribution,
  pairLegProfileLabel,
  pairRowFromSnapshot,
} from "./opportunity-radar-structural-validation";
import { computeRangeWindowMetrics } from "./opportunity-radar-4h-supportive-research";
import type { OpportunityRadarSymbol, OpportunityStructureSignificanceBand } from "./opportunity-radar-types";
import {
  ONE_H_REFERENCE_WINDOW,
  build1hSnapshotAtWindow,
  resolveLatestBreakKind,
  scanHistorical1hBullishCases,
  visibleRangeRegion,
  type LatestBreakKind,
  type OneHBullishReplayCase,
  type VisibleRangeRegion,
} from "./opportunity-radar-1h-bullish-replay";
import { htfClosedBarIndexAtRef } from "./opportunity-radar-5m-bullish-replay";

export const OR_1H_SETUP_CONTEXT_CANDIDATE_V1 = "OR_1H_SETUP_CONTEXT_CANDIDATE_V1" as const;

export type SetupContextLabel = "SUPPORTIVE" | "NEUTRAL" | "NOT_SUPPORTIVE";

export interface Classify1hSetupCandidateInput {
  mslTrend: TrendDirection;
  highPairBand: OpportunityStructureSignificanceBand | null;
  lowPairBand: OpportunityStructureSignificanceBand | null;
  legBand: OpportunityStructureSignificanceBand | null;
  legDirection: "UP" | "DOWN" | null;
  locationClassification: string | null;
  visibleBearishStructure: boolean;
}

export interface Classify1hSetupCandidateResult {
  ruleId: typeof OR_1H_SETUP_CONTEXT_CANDIDATE_V1;
  label: SetupContextLabel;
  reason: string;
  appliedRule: string;
  alignedWithMsl: boolean;
}

/**
 * Research-only candidate (parallel structure to frozen 4H LONG CONTEXT V1 — not production).
 */
export function classify1hSetupContextCandidateV1(
  input: Classify1hSetupCandidateInput
): Classify1hSetupCandidateResult {
  const {
    mslTrend,
    highPairBand,
    lowPairBand,
    legBand,
    legDirection,
    locationClassification,
    visibleBearishStructure,
  } = input;
  const bothMicro = highPairBand === "MICRO" && lowPairBand === "MICRO";
  const legExtended = legBand === "EXTENDED" || legBand === "STRUCTURAL";
  const belowSpine = locationClassification === "BELOW_STRUCTURE_RANGE";

  if (mslTrend !== "BULLISH") {
    return {
      ruleId: OR_1H_SETUP_CONTEXT_CANDIDATE_V1,
      label: mslTrend === "BEARISH" ? "NOT_SUPPORTIVE" : "NEUTRAL",
      alignedWithMsl: true,
      reason: "MSL not BULLISH — SETUP context follows MSL (descriptive).",
      appliedRule: "R1H-PASS-THROUGH",
    };
  }

  if (bothMicro && legExtended && legDirection === "DOWN") {
    return {
      ruleId: OR_1H_SETUP_CONTEXT_CANDIDATE_V1,
      label: "NOT_SUPPORTIVE",
      alignedWithMsl: false,
      reason:
        "MICRO HH+HL while active leg extended DOWN — internal labels inside larger bearish leg.",
      appliedRule: "R1H-1-MICRO-PAIRS-EXTENDED-DOWN-LEG",
    };
  }

  if (visibleBearishStructure && bothMicro) {
    return {
      ruleId: OR_1H_SETUP_CONTEXT_CANDIDATE_V1,
      label: "NOT_SUPPORTIVE",
      alignedWithMsl: false,
      reason:
        "MSL BULLISH on MICRO pairs with price in lower visible 1H range and material drop from window high.",
      appliedRule: "R1H-2-MICRO-BULLISH-VISIBLE-BEARISH-RANGE",
    };
  }

  if (belowSpine) {
    return {
      ruleId: OR_1H_SETUP_CONTEXT_CANDIDATE_V1,
      label: "NEUTRAL",
      alignedWithMsl: false,
      reason: "Price BELOW_STRUCTURE_RANGE vs spine SL — BULLISH MSL does not imply supportive SETUP.",
      appliedRule: "R1H-3-BELOW-SPINE",
    };
  }

  if (bothMicro && legExtended && legDirection === "UP") {
    return {
      ruleId: OR_1H_SETUP_CONTEXT_CANDIDATE_V1,
      label: "NEUTRAL",
      alignedWithMsl: false,
      reason: "MICRO HH+HL on extended UP leg — shallow internal bounce, not structural SETUP.",
      appliedRule: "R1H-4-MICRO-PAIRS-EXTENDED-UP-LEG",
    };
  }

  if (
    (highPairBand === "STRUCTURAL" || highPairBand === "EXTENDED") &&
    (lowPairBand === "STRUCTURAL" || lowPairBand === "EXTENDED") &&
    legDirection === "UP"
  ) {
    return {
      ruleId: OR_1H_SETUP_CONTEXT_CANDIDATE_V1,
      label: "SUPPORTIVE",
      alignedWithMsl: true,
      reason:
        "MSL BULLISH with non-micro STRUCTURAL/EXTENDED pairs and UP active leg — supportive SETUP profile.",
      appliedRule: "R1H-5-STRUCTURAL-PAIRS-UP-LEG",
    };
  }

  return {
    ruleId: OR_1H_SETUP_CONTEXT_CANDIDATE_V1,
    label: "NEUTRAL",
    alignedWithMsl: false,
    reason:
      "MSL BULLISH without structural pair + UP leg profile that supports supportive SETUP context.",
    appliedRule: "R1H-DEFAULT-NEUTRAL",
  };
}

export const FORWARD_1H_OFFSETS = [1, 3, 6, 12, 24] as const;
export type Forward1hOffset = (typeof FORWARD_1H_OFFSETS)[number];

export const EXTENDED_1H_LIMIT = 1000;

export interface OneHEnrichedEvaluation {
  symbol: OpportunityRadarSymbol;
  evalBarIndex1h: number;
  evaluationTimestampUtc: string;
  transition: OneHBullishReplayCase["transition"];
  mslTrend: TrendDirection;
  lastSwingType: "HIGH" | "LOW" | null;
  latestHighLabel: string | null;
  latestLowLabel: string | null;
  highPair: { band: string | null; atr: number | null; label: string };
  lowPair: { band: string | null; atr: number | null; label: string };
  activeLeg: {
    direction: "UP" | "DOWN" | null;
    band: string | null;
    atr: number | null;
  };
  highPairToLegRatio: number | null;
  lowPairToLegRatio: number | null;
  pairLegProfile: string | null;
  locationClassification: string | null;
  rangePosition299Pct: number | null;
  distanceFromHighPct: number | null;
  distanceFromLowPct: number | null;
  visibleRangeRegion: VisibleRangeRegion | null;
  visibleBearishStructure: boolean;
  latestBreakKind: LatestBreakKind;
  h4TrendAtRef: TrendDirection | null;
  setupContext: SetupContextLabel;
  setupReason: string;
  setupRule: string;
  microBothPairs: boolean;
}

export interface OneHSetupContextResearchReport {
  evaluationTimeUtc: string;
  ruleId: typeof OR_1H_SETUP_CONTEXT_CANDIDATE_V1;
  candleLimitStandard: number;
  extended1hLimit: number;
  symbolsRequested: number;
  symbolsFetchedOk: number;
  total1hBullishEvaluations: number;
  enrichedRows: OneHEnrichedEvaluation[];
  r1_mslBullishMisleading: Record<string, number | string>;
  r2_microStructure: Record<string, number | string>;
  r3_pairVsLeg: Record<string, number | string>;
  r4_location: Record<string, number | string>;
  r5_breakContext: Record<string, number | string>;
  r6_lastSwing: Record<string, number | string>;
  setupContextCounts: Record<SetupContextLabel, number>;
  mslVsCandidateComparison: Record<string, number | string>;
  forwardValidation: Forward1hValidationSummary;
  decisionGate: "SUPPORTED" | "PARTIALLY_SUPPORTED" | "NOT_SUPPORTED" | "INSUFFICIENT_DATA";
  limitations: string[];
  recommendationsResearchOnly: string[];
}

export interface Forward1hOffsetStats {
  n: number;
  stillBullishPct: number | null;
  stillHHHLPct: number | null;
  bearishPct: number | null;
  medianCloseChangePct: number | null;
}

export interface Forward1hValidationSummary {
  casesAttempted: number;
  byOffset: Record<
    Forward1hOffset,
    {
      casesOk: number;
      byLabel: Record<SetupContextLabel, Forward1hOffsetStats>;
      mslBullishBaseline: Forward1hOffsetStats;
      supportiveVsNeutralStillBullishSpread: number | null;
    }
  >;
  notes: string[];
}

export function enrichOneHBullishCase(
  replayCase: OneHBullishReplayCase,
  candles1h: readonly Candle[],
  candles4h?: readonly Candle[] | null
): OneHEnrichedEvaluation | null {
  const E = replayCase.evalBarIndex1h;
  if (!Array.isArray(candles1h) || E >= candles1h.length) {
    return null;
  }
  const ctx = build1hSnapshotAtWindow(
    replayCase.symbol,
    candles1h,
    E,
    ONE_H_REFERENCE_WINDOW
  );
  if (ctx?.mslTrend !== "BULLISH") {
    return null;
  }
  const start = Math.max(0, E + 1 - ONE_H_REFERENCE_WINDOW);
  const slice = candles1h.slice(start, E + 1);
  const evalIdx = slice.length - 1;
  const snap = buildTimeframeStructureSnapshot("1H", slice);
  const msl = buildMarketStructureSnapshotAtBar({
    candles: [...slice],
    evaluationBarIndex: evalIdx,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  const hi = pairRowFromSnapshot(replayCase.symbol, snap, "HIGH");
  const lo = pairRowFromSnapshot(replayCase.symbol, snap, "LOW");
  const leg = activeLegFromSwings(
    replayCase.symbol,
    "1H",
    msl.confirmedSwings,
    slice
  );
  const legAtr = leg?.atrNormalizedMove ?? null;
  const range = computeRangeWindowMetrics(candles1h, E, ONE_H_REFERENCE_WINDOW);
  const candidate = classify1hSetupContextCandidateV1({
    mslTrend: snap.trendContext,
    highPairBand: hi?.band ?? ctx.highPairBand,
    lowPairBand: lo?.band ?? ctx.lowPairBand,
    legBand: leg?.band ?? ctx.legBand,
    legDirection: leg?.direction ?? ctx.legDirection,
    locationClassification: ctx.locationClassification,
    visibleBearishStructure: ctx.visibleBearishStructure,
  });

  let h4: TrendDirection | null = null;
  if (candles4h?.length) {
    const hi4 = htfClosedBarIndexAtRef(candles4h, candles1h[E]!.time);
    if (hi4 >= 20) {
      h4 = buildTimeframeStructureSnapshot("4H", candles4h.slice(0, hi4 + 1)).trendContext;
    }
  }

  const hiBand = hi?.band ?? ctx.highPairBand;
  const loBand = lo?.band ?? ctx.lowPairBand;

  return {
    symbol: replayCase.symbol,
    evalBarIndex1h: E,
    evaluationTimestampUtc: replayCase.evaluationTimestampUtc,
    transition: replayCase.transition,
    mslTrend: snap.trendContext,
    lastSwingType: snap.latestConfirmedSwingType,
    latestHighLabel:
      snap.highStructureLabels[snap.highStructureLabels.length - 1] ?? null,
    latestLowLabel:
      snap.lowStructureLabels[snap.lowStructureLabels.length - 1] ?? null,
    highPair: {
      band: hiBand,
      atr: hi?.atrNormalizedDifference ?? null,
      label: hi?.label ?? "—",
    },
    lowPair: {
      band: loBand,
      atr: lo?.atrNormalizedDifference ?? null,
      label: lo?.label ?? "—",
    },
    activeLeg: {
      direction: leg?.direction ?? ctx.legDirection,
      band: leg?.band ?? ctx.legBand,
      atr: legAtr,
    },
    highPairToLegRatio:
      legAtr != null && legAtr > 0 && hi?.atrNormalizedDifference != null
        ? hi.atrNormalizedDifference / legAtr
        : null,
    lowPairToLegRatio:
      legAtr != null && legAtr > 0 && lo?.atrNormalizedDifference != null
        ? lo.atrNormalizedDifference / legAtr
        : null,
    pairLegProfile:
      hiBand && loBand && (leg?.band ?? ctx.legBand)
        ? `HH_${hiBand}_HL_${loBand}_LEG_${leg?.band ?? ctx.legBand}`
        : pairLegProfileLabel(hiBand ?? null, leg?.band ?? ctx.legBand ?? null),
    locationClassification: ctx.locationClassification,
    rangePosition299Pct: range?.rangePositionPct ?? null,
    distanceFromHighPct: range?.distanceFromHighPct ?? null,
    distanceFromLowPct: range?.distanceFromLowPct ?? null,
    visibleRangeRegion: visibleRangeRegion(range?.rangePositionPct ?? null),
    visibleBearishStructure: ctx.visibleBearishStructure,
    latestBreakKind: resolveLatestBreakKind(snap),
    h4TrendAtRef: h4,
    setupContext: candidate.label,
    setupReason: candidate.reason,
    setupRule: candidate.appliedRule,
    microBothPairs: hiBand === "MICRO" && loBand === "MICRO",
  };
}

export function median(nums: (number | null | undefined)[]): number | null {
  const v = nums.filter((n): n is number => n != null && Number.isFinite(n)).sort((a, b) => a - b);
  if (!v.length) {
    return null;
  }
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m]! : (v[m - 1]! + v[m]!) / 2;
}

function pct(count: number, total: number): number | null {
  return total > 0 ? (count / total) * 100 : null;
}

function countBy<T extends string>(
  rows: OneHEnrichedEvaluation[],
  pick: (r: OneHEnrichedEvaluation) => T | null
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const k = pick(r) ?? "UNKNOWN";
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

function forwardOutcomesAtOffset(
  candles: readonly Candle[],
  t0Index: number,
  offset: Forward1hOffset
): {
  ok: boolean;
  stillBullish: boolean | null;
  stillHHHL: boolean | null;
  bearish: boolean | null;
  closeChangePct: number | null;
} {
  const tN = t0Index + offset;
  if (tN >= candles.length || t0Index < 0) {
    return { ok: false, stillBullish: null, stillHHHL: null, bearish: null, closeChangePct: null };
  }
  const slice = candles.slice(0, tN + 1);
  const E = slice.length - 1;
  const snap = buildTimeframeStructureSnapshot("1H", slice);
  const c0 = candles[t0Index]!.close;
  const cN = candles[tN]!.close;
  const closeChangePct = c0 > 0 ? ((cN - c0) / c0) * 100 : null;
  const hi = snap.highStructureLabels[snap.highStructureLabels.length - 1] ?? "";
  const lo = snap.lowStructureLabels[snap.lowStructureLabels.length - 1] ?? "";
  const stillHHHL = /HH|HL/i.test(hi) && /HL|HH/i.test(lo);
  return {
    ok: true,
    stillBullish: snap.trendContext === "BULLISH",
    stillHHHL,
    bearish: snap.trendContext === "BEARISH",
    closeChangePct,
  };
}

function statsFromAccum(
  accum: Record<
    SetupContextLabel,
    { bull: boolean[]; hhhl: boolean[]; bear: boolean[]; close: number[] }
  >,
  baseline: { bull: boolean[]; hhhl: boolean[] }
): {
  byLabel: Record<SetupContextLabel, Forward1hOffsetStats>;
  mslBullishBaseline: Forward1hOffsetStats;
  supportiveVsNeutralStillBullishSpread: number | null;
} {
  const byLabel = {} as Record<SetupContextLabel, Forward1hOffsetStats>;
  for (const label of ["SUPPORTIVE", "NEUTRAL", "NOT_SUPPORTIVE"] as const) {
    const a = accum[label];
    byLabel[label] = {
      n: a.bull.length,
      stillBullishPct: pct(a.bull.filter(Boolean).length, a.bull.length),
      stillHHHLPct: pct(a.hhhl.filter(Boolean).length, a.hhhl.length),
      bearishPct: pct(a.bear.filter(Boolean).length, a.bear.length),
      medianCloseChangePct: median(a.close),
    };
  }
  const mslBullishBaseline: Forward1hOffsetStats = {
    n: baseline.bull.length,
    stillBullishPct: pct(baseline.bull.filter(Boolean).length, baseline.bull.length),
    stillHHHLPct: pct(baseline.hhhl.filter(Boolean).length, baseline.hhhl.length),
    bearishPct: null,
    medianCloseChangePct: null,
  };
  const s = byLabel.SUPPORTIVE.stillBullishPct;
  const n = byLabel.NEUTRAL.stillBullishPct;
  return {
    byLabel,
    mslBullishBaseline,
    supportiveVsNeutralStillBullishSpread: s != null && n != null ? s - n : null,
  };
}

export function buildForward1hValidationSummary(
  rows: OneHEnrichedEvaluation[],
  candlesBySymbol: Partial<Record<OpportunityRadarSymbol, readonly Candle[]>>
): Forward1hValidationSummary {
  let attempted = 0;
  const byOffset = {} as Forward1hValidationSummary["byOffset"];

  for (const off of FORWARD_1H_OFFSETS) {
    const accum: Record<
      SetupContextLabel,
      { bull: boolean[]; hhhl: boolean[]; bear: boolean[]; close: number[] }
    > = {
      SUPPORTIVE: { bull: [], hhhl: [], bear: [], close: [] },
      NEUTRAL: { bull: [], hhhl: [], bear: [], close: [] },
      NOT_SUPPORTIVE: { bull: [], hhhl: [], bear: [], close: [] },
    };
    const baseline = { bull: [] as boolean[], hhhl: [] as boolean[] };
    let casesOk = 0;

    for (const row of rows) {
      const candles = candlesBySymbol[row.symbol];
      if (!candles?.length) {
        continue;
      }
      if (off === FORWARD_1H_OFFSETS[0]) {
        attempted++;
      }
      const out = forwardOutcomesAtOffset(candles, row.evalBarIndex1h, off);
      if (!out.ok) {
        continue;
      }
      casesOk++;
      accum[row.setupContext].bull.push(out.stillBullish === true);
      accum[row.setupContext].hhhl.push(out.stillHHHL === true);
      accum[row.setupContext].bear.push(out.bearish === true);
      if (out.closeChangePct != null) {
        accum[row.setupContext].close.push(out.closeChangePct);
      }
      baseline.bull.push(out.stillBullish === true);
      baseline.hhhl.push(out.stillHHHL === true);
    }

    const st = statsFromAccum(accum, baseline);
    byOffset[off] = { casesOk, ...st };
  }

  return {
    casesAttempted: attempted,
    byOffset,
    notes: [
      "Forward inspection uses closed 1H candles through T+N only; T0 SETUP label frozen.",
      "Close change is descriptive price movement, not trading PnL.",
    ],
  };
}

function decideGate(report: Omit<OneHSetupContextResearchReport, "decisionGate">): OneHSetupContextResearchReport["decisionGate"] {
  const n = report.total1hBullishEvaluations;
  if (n < 50) {
    return "INSUFFICIENT_DATA";
  }
  const s = report.setupContextCounts.SUPPORTIVE;
  const ns = report.setupContextCounts.NOT_SUPPORTIVE;
  if (s < 5 || ns < 3) {
    return "INSUFFICIENT_DATA";
  }
  const fv = report.forwardValidation;
  const t6 = fv.byOffset[6];
  const sup = t6?.byLabel.SUPPORTIVE;
  const neu = t6?.byLabel.NEUTRAL;
  if ((t6?.casesOk ?? 0) < 30) {
    return "INSUFFICIENT_DATA";
  }
  const gap = t6?.supportiveVsNeutralStillBullishSpread ?? null;
  if (gap != null && gap >= 8 && (sup?.n ?? 0) >= 10) {
    return "SUPPORTED";
  }
  if (gap != null && gap >= 4) {
    return "PARTIALLY_SUPPORTED";
  }
  if (gap != null && gap < 0) {
    return "NOT_SUPPORTED";
  }
  const microPct = report.r2_microStructure.microBothPairsPct;
  if (typeof microPct === "number" && microPct > 40) {
    return "PARTIALLY_SUPPORTED";
  }
  return "NOT_SUPPORTED";
}

export function buildOneHSetupContextResearchReport(input: {
  evaluationTimeUtc: string;
  candleLimitStandard: number;
  symbolCandles1h: Partial<Record<OpportunityRadarSymbol, readonly Candle[]>>;
  symbolCandles4h?: Partial<Record<OpportunityRadarSymbol, readonly Candle[]>>;
  extended1h?: Partial<Record<OpportunityRadarSymbol, readonly Candle[]>>;
}): OneHSetupContextResearchReport {
  const allCases: OneHBullishReplayCase[] = [];
  let fetchedOk = 0;
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const c1 = input.symbolCandles1h[symbol];
    if (!c1?.length) {
      continue;
    }
    fetchedOk++;
    const maxEval =
      input.extended1h?.[symbol]?.length != null
        ? Math.min(c1.length - 25, c1.length - 1)
        : Math.min(c1.length - 25, c1.length - 1);
    allCases.push(
      ...scanHistorical1hBullishCases(symbol, c1, { maxEvalIndex: maxEval })
    );
  }

  const enriched: OneHEnrichedEvaluation[] = [];
  for (const c of allCases) {
    const candles = input.symbolCandles1h[c.symbol];
    if (!candles) {
      continue;
    }
    const e = enrichOneHBullishCase(c, candles, input.symbolCandles4h?.[c.symbol] ?? null);
    if (e) {
      enriched.push(e);
    }
  }

  const total = enriched.length;
  const setupContextCounts: Record<SetupContextLabel, number> = {
    SUPPORTIVE: enriched.filter((r) => r.setupContext === "SUPPORTIVE").length,
    NEUTRAL: enriched.filter((r) => r.setupContext === "NEUTRAL").length,
    NOT_SUPPORTIVE: enriched.filter((r) => r.setupContext === "NOT_SUPPORTIVE").length,
  };

  const microBoth = enriched.filter((r) => r.microBothPairs).length;
  const structuralBoth = enriched.filter(
    (r) =>
      (r.highPair.band === "STRUCTURAL" || r.highPair.band === "EXTENDED") &&
      (r.lowPair.band === "STRUCTURAL" || r.lowPair.band === "EXTENDED")
  ).length;

  const r1 = {
    total1hMslBullish: total,
    candidateNotSupportive: setupContextCounts.NOT_SUPPORTIVE,
    candidateNotSupportivePct: pct(setupContextCounts.NOT_SUPPORTIVE, total),
    candidateNeutral: setupContextCounts.NEUTRAL,
    candidateNeutralPct: pct(setupContextCounts.NEUTRAL, total),
    candidateSupportive: setupContextCounts.SUPPORTIVE,
    candidateSupportivePct: pct(setupContextCounts.SUPPORTIVE, total),
    microBothPairs: microBoth,
    microBothPct: pct(microBoth, total),
    visibleBearishWhileBullish: enriched.filter((r) => r.visibleBearishStructure).length,
    belowSpine: enriched.filter((r) => r.locationClassification === "BELOW_STRUCTURE_RANGE").length,
    legDownWhileBullish: enriched.filter((r) => r.activeLeg.direction === "DOWN").length,
    medianHighPairAtr: median(enriched.map((r) => r.highPair.atr)),
    medianLowPairAtr: median(enriched.map((r) => r.lowPair.atr)),
    medianLegAtr: median(enriched.map((r) => r.activeLeg.atr)),
  };

  const pairComboCounts = countBy(enriched, (r) =>
    `HH_${r.highPair.band ?? "NA"}_HL_${r.lowPair.band ?? "NA"}`
  );
  const legBandDist = bandDistribution(enriched.map((r) => r.activeLeg.band as OpportunityStructureSignificanceBand | null));

  const r2 = {
    microBothPairsCount: microBoth,
    microBothPairsPct: pct(microBoth, total),
    structuralBothPairsCount: structuralBoth,
    structuralBothPairsPct: pct(structuralBoth, total),
    highPairBandDistribution: bandDistribution(
      enriched.map((r) => r.highPair.band as OpportunityStructureSignificanceBand | null)
    ),
    lowPairBandDistribution: bandDistribution(
      enriched.map((r) => r.lowPair.band as OpportunityStructureSignificanceBand | null)
    ),
    legBandDistribution: legBandDist,
    topPairCombos: Object.entries(pairComboCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([k, v]) => `${k}: ${v}`),
    microWithExtendedLeg: enriched.filter(
      (r) =>
        r.microBothPairs &&
        (r.activeLeg.band === "EXTENDED" || r.activeLeg.band === "STRUCTURAL")
    ).length,
  };

  const supportive = enriched.filter((r) => r.setupContext === "SUPPORTIVE");
  const notSupportive = enriched.filter((r) => r.setupContext === "NOT_SUPPORTIVE");
  const r3 = {
    medianMaxPairLegRatioAll: median(
      enriched.map((r) =>
        Math.max(r.highPairToLegRatio ?? 0, r.lowPairToLegRatio ?? 0) || null
      )
    ),
    medianMaxPairLegRatioSupportive: median(
      supportive.map((r) =>
        Math.max(r.highPairToLegRatio ?? 0, r.lowPairToLegRatio ?? 0) || null
      )
    ),
    medianMaxPairLegRatioNotSupportive: median(
      notSupportive.map((r) =>
        Math.max(r.highPairToLegRatio ?? 0, r.lowPairToLegRatio ?? 0) || null
      )
    ),
    pairLegProfileCounts: countBy(enriched, (r) => r.pairLegProfile),
  };

  const regionCounts = countBy(enriched, (r) => r.visibleRangeRegion);
  const r4 = {
    lowerRegion: regionCounts.LOWER ?? 0,
    middleRegion: regionCounts.MIDDLE ?? 0,
    upperRegion: regionCounts.UPPER ?? 0,
    lowerPct: pct(regionCounts.LOWER ?? 0, total),
    middlePct: pct(regionCounts.MIDDLE ?? 0, total),
    upperPct: pct(regionCounts.UPPER ?? 0, total),
    belowSpineCount: enriched.filter((r) => r.locationClassification === "BELOW_STRUCTURE_RANGE").length,
    supportiveInUpper: supportive.filter((r) => r.visibleRangeRegion === "UPPER").length,
    notSupportiveInLower: notSupportive.filter((r) => r.visibleRangeRegion === "LOWER").length,
  };

  const breakCounts = countBy(enriched, (r) => r.latestBreakKind);
  const bullishChochDown = enriched.filter(
    (r) => r.latestBreakKind === "CHoCH_DOWN"
  ).length;
  const bullishBosUp = enriched.filter((r) => r.latestBreakKind === "BOS_UP").length;
  const r5 = {
    breakKindCounts: breakCounts,
    bullishWithChochDown: bullishChochDown,
    bullishWithChochDownPct: pct(bullishChochDown, total),
    bullishWithBosUp: bullishBosUp,
    bullishWithBosUpPct: pct(bullishBosUp, total),
    notSupportiveWithChochDown: notSupportive.filter((r) => r.latestBreakKind === "CHoCH_DOWN").length,
    supportiveWithBosUp: supportive.filter((r) => r.latestBreakKind === "BOS_UP").length,
  };

  const lastHigh = enriched.filter((r) => r.lastSwingType === "HIGH").length;
  const lastLow = enriched.filter((r) => r.lastSwingType === "LOW").length;
  const r6 = {
    lastSwingHigh: lastHigh,
    lastSwingHighPct: pct(lastHigh, total),
    lastSwingLow: lastLow,
    lastSwingLowPct: pct(lastLow, total),
    supportiveLastSwingHigh: supportive.filter((r) => r.lastSwingType === "HIGH").length,
    supportiveLastSwingLow: supportive.filter((r) => r.lastSwingType === "LOW").length,
    notSupportiveLastSwingHigh: notSupportive.filter((r) => r.lastSwingType === "HIGH").length,
  };

  const mslVsCandidateComparison = {
    mslBullishOnlyWouldShow: total,
    addsNotSupportiveLabel: setupContextCounts.NOT_SUPPORTIVE,
    addsNeutralLabel: setupContextCounts.NEUTRAL,
    relabelsToSupportiveSubset: setupContextCounts.SUPPORTIVE,
    pctWhereMslAloneMisleading:
      pct(setupContextCounts.NOT_SUPPORTIVE + setupContextCounts.NEUTRAL, total),
    h4AlsoBullish: enriched.filter((r) => r.h4TrendAtRef === "BULLISH").length,
    h4NotBullishWhile1hBullish: enriched.filter(
      (r) => r.h4TrendAtRef != null && r.h4TrendAtRef !== "BULLISH"
    ).length,
  };

  const extended = input.extended1h ?? input.symbolCandles1h;
  const forwardValidation = buildForward1hValidationSummary(enriched, extended);

  const partial = {
    evaluationTimeUtc: input.evaluationTimeUtc,
    ruleId: OR_1H_SETUP_CONTEXT_CANDIDATE_V1,
    candleLimitStandard: input.candleLimitStandard,
    extended1hLimit: EXTENDED_1H_LIMIT,
    symbolsRequested: OPPORTUNITY_RADAR_SYMBOLS.length,
    symbolsFetchedOk: fetchedOk,
    total1hBullishEvaluations: total,
    enrichedRows: enriched,
    r1_mslBullishMisleading: r1,
    r2_microStructure: r2,
    r3_pairVsLeg: r3,
    r4_location: r4,
    r5_breakContext: r5,
    r6_lastSwing: r6,
    setupContextCounts,
    mslVsCandidateComparison,
    forwardValidation,
    limitations: [
      "Research uses Binance Futures closed 1H candles; window ends at each evaluation bar.",
      "Candidate V1 mirrors frozen 4H LONG CONTEXT rule shape — validated separately for 1H SETUP.",
      "Forward metrics describe structural persistence, not trade expectancy.",
      "Standard fetch limit caps historical depth unless extended series supplied.",
    ],
    recommendationsResearchOnly: [] as string[],
  };

  const decisionGate = decideGate(partial);
  const recommendations =
    decisionGate === "SUPPORTED" || decisionGate === "PARTIALLY_SUPPORTED"
      ? [
          "Consider production 1H SETUP CONTEXT as descriptive LONG REVIEW layer (separate task).",
          "Keep MSL trendContext unchanged; show SETUP context beside 1H MSL BULLISH/NEUTRAL/BEARISH.",
        ]
      : [
          "Do not productionize separate 1H SETUP CONTEXT until stronger separation or more history.",
          "Continue showing 1H MSL trend with expanded manual-review copy only.",
        ];

  return { ...partial, decisionGate, recommendationsResearchOnly: recommendations };
}

export function formatOneHSetupContextResearchMarkdown(r: OneHSetupContextResearchReport): string {
  const lines: string[] = [];
  lines.push("# OR — 1H SETUP CONTEXT Research V1");
  lines.push("");
  lines.push(`Evaluation UTC: ${r.evaluationTimeUtc}`);
  lines.push(`Rule id (candidate): ${r.ruleId}`);
  lines.push(`Decision gate: **${r.decisionGate}**`);
  lines.push("");
  lines.push("## 1. Objective");
  lines.push("");
  lines.push(
    "Determine whether 1H MSL BULLISH/NEUTRAL/BEARISH alone is sufficient for manual LONG **SETUP** review, or whether a separate descriptive SETUP context (SUPPORTIVE / NEUTRAL / NOT_SUPPORTIVE) adds material clarity — without changing MSL."
  );
  lines.push("");
  lines.push("## 2. Dataset");
  lines.push("");
  lines.push(`- Symbols requested: ${r.symbolsRequested} (Opportunity Radar universe)`);
  lines.push(`- Symbols with 1H data: ${r.symbolsFetchedOk}`);
  lines.push(`- Standard candle limit: ${r.candleLimitStandard} closed bars per TF fetch`);
  lines.push(`- Extended 1H limit (forward): ${r.extended1hLimit}`);
  lines.push(`- Total 1H MSL BULLISH evaluations (299-bar context): **${r.total1hBullishEvaluations}**`);
  lines.push("");
  lines.push("## 3. Existing MSL assumptions");
  lines.push("");
  lines.push("- Unchanged swing config, pivot confirmation, detectTrend, BOS/CHoCH, significance bands.");
  lines.push("- Each evaluation uses candles `[0..E]` only (no future leak).");
  lines.push("");
  lines.push("## 4. R1 — Is 1H MSL BULLISH frequently misleading?");
  lines.push("");
  for (const [k, v] of Object.entries(r.r1_mslBullishMisleading)) {
    lines.push(`- **${k}:** ${v}`);
  }
  lines.push("");
  lines.push("## 5. R2 — MICRO structure");
  lines.push("");
  for (const [k, v] of Object.entries(r.r2_microStructure)) {
    if (k === "topPairCombos" || k === "highPairBandDistribution" || k === "lowPairBandDistribution" || k === "legBandDistribution") {
      lines.push(`- **${k}:**`);
      lines.push("```json");
      lines.push(JSON.stringify(v, null, 2));
      lines.push("```");
    } else {
      lines.push(`- **${k}:** ${v}`);
    }
  }
  lines.push("");
  lines.push("## 6. R3 — Pair vs leg");
  lines.push("");
  for (const [k, v] of Object.entries(r.r3_pairVsLeg)) {
    lines.push(`- **${k}:** ${typeof v === "object" ? JSON.stringify(v) : v}`);
  }
  lines.push("");
  lines.push("## 7. R4 — Location");
  lines.push("");
  for (const [k, v] of Object.entries(r.r4_location)) {
    lines.push(`- **${k}:** ${v}`);
  }
  lines.push("");
  lines.push("## 8. R5 — Break context");
  lines.push("");
  for (const [k, v] of Object.entries(r.r5_breakContext)) {
    lines.push(`- **${k}:** ${typeof v === "object" ? JSON.stringify(v) : v}`);
  }
  lines.push("");
  lines.push("## 9. R6 — Last swing");
  lines.push("");
  for (const [k, v] of Object.entries(r.r6_lastSwing)) {
    lines.push(`- **${k}:** ${v}`);
  }
  lines.push("");
  lines.push("## 10. Candidate classifier");
  lines.push("");
  lines.push(`Counts: SUPPORTIVE **${r.setupContextCounts.SUPPORTIVE}** / NEUTRAL **${r.setupContextCounts.NEUTRAL}** / NOT_SUPPORTIVE **${r.setupContextCounts.NOT_SUPPORTIVE}** (of ${r.total1hBullishEvaluations})`);
  lines.push("");
  lines.push("Rule chain: R1H-1 … R1H-5 + default NEUTRAL (research-only `classify1hSetupContextCandidateV1`).");
  lines.push("");
  lines.push("## 11. Forward validation (structural persistence, not trading)");
  lines.push("");
  lines.push(`Cases attempted: ${r.forwardValidation.casesAttempted}`);
  for (const off of FORWARD_1H_OFFSETS) {
    const block = r.forwardValidation.byOffset[off];
    lines.push(`### T+${off} (n OK = ${block.casesOk})`);
    for (const label of ["SUPPORTIVE", "NEUTRAL", "NOT_SUPPORTIVE"] as const) {
      const b = block.byLabel[label];
      lines.push(
        `- **${label}** (n=${b.n}): still BULLISH ${b.stillBullishPct?.toFixed(1) ?? "—"}% · HH+HL ${b.stillHHHLPct?.toFixed(1) ?? "—"}% · BEARISH ${b.bearishPct?.toFixed(1) ?? "—"}% · median close Δ ${b.medianCloseChangePct?.toFixed(2) ?? "—"}%`
      );
    }
    lines.push(
      `- **MSL BULLISH baseline** (n=${block.mslBullishBaseline.n}): still BULLISH ${block.mslBullishBaseline.stillBullishPct?.toFixed(1) ?? "—"}% · HH+HL ${block.mslBullishBaseline.stillHHHLPct?.toFixed(1) ?? "—"}% · spread S−N ${block.supportiveVsNeutralStillBullishSpread?.toFixed(1) ?? "—"} pp`
    );
    lines.push("");
  }
  lines.push(
    "- **R6 note:** At T0, 1H MSL BULLISH implies last confirmed swing HIGH by MSL definition — last-swing LOW splits are empty in this cohort."
  );
  lines.push(
    "- **R1 note:** `pctWhereMslAloneMisleading` counts evaluations where candidate ≠ SUPPORTIVE; most are NEUTRAL default, not proof that MSL trend label is wrong."
  );
  lines.push("");
  lines.push("## 12. MSL BULLISH vs candidate SETUP context");
  lines.push("");
  for (const [k, v] of Object.entries(r.mslVsCandidateComparison)) {
    lines.push(`- **${k}:** ${v}`);
  }
  lines.push("");
  lines.push("## 13. Limitations");
  lines.push("");
  for (const x of r.limitations) {
    lines.push(`- ${x}`);
  }
  lines.push("");
  lines.push("## 14. Final conclusion");
  lines.push("");
  lines.push(`**${r.decisionGate}** — ${r.recommendationsResearchOnly.join(" ")}`);
  lines.push("");
  lines.push("---");
  lines.push("MSL IMPACT = NONE · PRODUCTION SETUP CONTEXT = NOT IMPLEMENTED · COMMIT = NONE");
  return lines.join("\n");
}

export function writeOneHSetupContextResearchOutputs(r: OneHSetupContextResearchReport): void {
  mkdirSync("out", { recursive: true });
  mkdirSync("docs", { recursive: true });
  const slim = {
    ...r,
    enrichedRows: r.enrichedRows.map((row) => ({
      symbol: row.symbol,
      evaluationTimestampUtc: row.evaluationTimestampUtc,
      setupContext: row.setupContext,
      setupRule: row.setupRule,
      highPair: row.highPair.band,
      lowPair: row.lowPair.band,
      leg: row.activeLeg.band,
      break: row.latestBreakKind,
      region: row.visibleRangeRegion,
    })),
  };
  writeFileSync(
    join(process.cwd(), "out/or-1h-setup-context-research.json"),
    JSON.stringify(slim, null, 2),
    "utf8"
  );
  writeFileSync(
    join(process.cwd(), "docs/OR_1H_SETUP_CONTEXT_RESEARCH_V1.md"),
    formatOneHSetupContextResearchMarkdown(r),
    "utf8"
  );
}

export async function runOneHSetupContextResearchLive(): Promise<OneHSetupContextResearchReport> {
  const provider = new BinanceFuturesOhlcvProvider();
  const { OPPORTUNITY_RADAR_CANDLE_LIMIT } = await import("./opportunity-radar-config");
  const symbolCandles1h: Partial<Record<OpportunityRadarSymbol, readonly Candle[]>> = {};
  const symbolCandles4h: Partial<Record<OpportunityRadarSymbol, readonly Candle[]>> = {};
  const extended1h: Partial<Record<OpportunityRadarSymbol, readonly Candle[]>> = {};
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    try {
      symbolCandles1h[symbol] = await provider.getCandles(symbol, "1h", OPPORTUNITY_RADAR_CANDLE_LIMIT);
      symbolCandles4h[symbol] = await provider.getCandles(symbol, "4h", OPPORTUNITY_RADAR_CANDLE_LIMIT);
      extended1h[symbol] = await provider.getCandles(symbol, "1h", EXTENDED_1H_LIMIT);
    } catch {
      /* skip symbol */
    }
  }
  return buildOneHSetupContextResearchReport({
    evaluationTimeUtc: new Date().toISOString(),
    candleLimitStandard: OPPORTUNITY_RADAR_CANDLE_LIMIT,
    symbolCandles1h,
    symbolCandles4h,
    extended1h,
  });
}

const isMain =
  typeof process !== "undefined" &&
  /opportunity-radar-1h-setup-context-research\.ts$/i.test(process.argv[1] ?? "");

if (isMain) {
  runOneHSetupContextResearchLive()
    .then((r) => {
      writeOneHSetupContextResearchOutputs(r);
      console.log(
        `Wrote docs/OR_1H_SETUP_CONTEXT_RESEARCH_V1.md (${r.total1hBullishEvaluations} 1H BULLISH evals, gate=${r.decisionGate})`
      );
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
