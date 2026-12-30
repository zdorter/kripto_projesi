/**
 * READ-ONLY: 15M PULLBACK state research (not production).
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
  pairRowFromSnapshot,
} from "./opportunity-radar-structural-validation";
import type {
  Opportunity4hLongContextLabel,
  OpportunityRadarSymbol,
  OpportunityRadarTimeframeId,
} from "./opportunity-radar-types";
import { build4hLongContext } from "./opportunity-radar-4h-long-context";
import { htfClosedBarIndexAtRef } from "./opportunity-radar-5m-bullish-replay";
import {
  FIFTEEN_M_CONTEXT_WINDOW,
  computeVisibleRangeMetrics,
  resolveLatestBreakKind,
  scan15mEvaluationIndices,
  slice15mEvaluationWindow,
  visibleRangeRegion,
  type LatestBreakKind,
  type VisibleRangeRegion,
} from "./opportunity-radar-15m-pullback-replay";

export const OR_15M_PULLBACK_RESEARCH_V1 = "OR_15M_PULLBACK_RESEARCH_V1" as const;

export type TopDown4hCohort =
  | "H4_SUPPORTIVE"
  | "H4_BULLISH_NOT_SUPPORTIVE"
  | "H4_BULLISH_NEUTRAL"
  | "H4_NOT_BULLISH";

export type PullbackResearchState =
  | "PULLBACK_IN_PROGRESS"
  | "PULLBACK_RESOLUTION"
  | "STRUCTURAL_FAILURE"
  | "NO_CLEAR_STATE";

export const FORWARD_15M_OFFSETS = [1, 3, 6, 12, 24] as const;
export type Forward15mOffset = (typeof FORWARD_15M_OFFSETS)[number];

export const EXTENDED_15M_LIMIT = 1000;

export interface FifteenMEnrichedRow {
  symbol: OpportunityRadarSymbol;
  evalBarIndex15m: number;
  evaluationTimestampUtc: string;
  topDown4hCohort: TopDown4hCohort;
  strongTopDown: boolean;
  h4Trend: TrendDirection;
  h4LongContext: Opportunity4hLongContextLabel | null;
  h1Trend: TrendDirection | null;
  m15Trend: TrendDirection;
  latestHighLabel: string | null;
  latestLowLabel: string | null;
  pairCombo: string;
  lastSwingType: "HIGH" | "LOW" | null;
  highPairBand: string | null;
  lowPairBand: string | null;
  activeLegDirection: "UP" | "DOWN" | null;
  activeLegBand: string | null;
  locationClassification: string | null;
  visibleRangeRegion: VisibleRangeRegion | null;
  latestBreakKind: LatestBreakKind;
  m5TrendAtRef: TrendDirection | null;
  researchState: PullbackResearchState;
  stateReason: string;
}

export interface FifteenMPullbackResearchReport {
  evaluationTimeUtc: string;
  researchId: typeof OR_15M_PULLBACK_RESEARCH_V1;
  syncMethod: string;
  candleLimitStandard: number;
  extended15mLimit: number;
  symbolsFetchedOk: number;
  total15mEvaluations: number;
  topDownCohortCounts: Record<TopDown4hCohort, number>;
  strongTopDownCount: number;
  researchStateCounts: Record<PullbackResearchState, number>;
  researchStateCountsTopDown: Record<PullbackResearchState, number>;
  r15_1_anatomy: Record<string, unknown>;
  r15_2_pullbackVsReversal: Record<string, unknown>;
  r15_3_lhLlVsLhHl: Record<string, unknown>;
  r15_4_significance: Record<string, unknown>;
  r15_5_activeLeg: Record<string, unknown>;
  r15_6_location: Record<string, unknown>;
  r15_7_breakContext: Record<string, unknown>;
  r15_8_m5Relationship: Record<string, unknown>;
  forwardValidation: Record<string, unknown>;
  manualReviewComparison: Record<string, unknown>;
  limitations: string[];
  decisionGate: "SUPPORTED" | "PARTIALLY_SUPPORTED" | "NOT_SUPPORTED" | "INSUFFICIENT_DATA";
  recommendationsResearchOnly: string[];
}

export function resolveTopDown4hCohort(
  h4Trend: TrendDirection,
  h4LongLabel: Opportunity4hLongContextLabel | null
): TopDown4hCohort {
  if (h4Trend !== "BULLISH") {
    return "H4_NOT_BULLISH";
  }
  if (h4LongLabel === "SUPPORTIVE") {
    return "H4_SUPPORTIVE";
  }
  if (h4LongLabel === "NOT_SUPPORTIVE") {
    return "H4_BULLISH_NOT_SUPPORTIVE";
  }
  return "H4_BULLISH_NEUTRAL";
}

/**
 * Research-only state model (hypothesis — forward-validated, not optimized).
 */
export function inferPullbackResearchState(input: {
  topDown4hCohort: TopDown4hCohort;
  m15Trend: TrendDirection;
  latestHighLabel: string | null;
  latestLowLabel: string | null;
  activeLegDirection: "UP" | "DOWN" | null;
  activeLegBand: string | null;
  locationClassification: string | null;
  latestBreakKind: LatestBreakKind;
}): { state: PullbackResearchState; reason: string } {
  const topDownLong = input.topDown4hCohort !== "H4_NOT_BULLISH";
  const hi = input.latestHighLabel;
  const lo = input.latestLowLabel;
  const legDownExt =
    input.activeLegDirection === "DOWN" &&
    (input.activeLegBand === "EXTENDED" || input.activeLegBand === "STRUCTURAL");

  if (input.locationClassification === "BELOW_STRUCTURE_RANGE") {
    return {
      state: "STRUCTURAL_FAILURE",
      reason: "15M price BELOW_STRUCTURE_RANGE vs spine SL.",
    };
  }

  if (
    topDownLong &&
    input.m15Trend === "BEARISH" &&
    hi === "LH" &&
    lo === "LL" &&
    (input.latestBreakKind === "BOS_DOWN" ||
      input.latestBreakKind === "CHoCH_DOWN" ||
      legDownExt)
  ) {
    return {
      state: "STRUCTURAL_FAILURE",
      reason: "HTF LONG cohort + LH/LL + bearish break or extended DOWN leg.",
    };
  }

  if (
    input.latestBreakKind === "CHoCH_UP" ||
    input.latestBreakKind === "BOS_UP"
  ) {
    if (lo === "HL" || input.m15Trend === "BULLISH") {
      return {
        state: "PULLBACK_RESOLUTION",
        reason: `Recovery break ${input.latestBreakKind} with HL or BULLISH MSL.`,
      };
    }
  }

  if (input.m15Trend === "BULLISH" && hi === "HH" && lo === "HL") {
    return {
      state: "PULLBACK_RESOLUTION",
      reason: "BULLISH MSL with HH+HL (resolution profile).",
    };
  }

  if (hi === "LH" && lo === "HL") {
    if (input.m15Trend === "NEUTRAL" || input.m15Trend === "BEARISH") {
      return {
        state: topDownLong ? "PULLBACK_IN_PROGRESS" : "NO_CLEAR_STATE",
        reason: "LH+HL with non-bullish 15M MSL — developing pullback/recovery mix.",
      };
    }
  }

  if (
    topDownLong &&
    (input.m15Trend === "BEARISH" || input.m15Trend === "NEUTRAL") &&
    lo === "HL" &&
    hi === "LH"
  ) {
    return {
      state: "PULLBACK_IN_PROGRESS",
      reason: "HTF LONG cohort + weakening 15M MSL with LH+HL containment.",
    };
  }

  if (topDownLong && input.m15Trend === "BEARISH" && lo === "HL" && !legDownExt) {
    return {
      state: "PULLBACK_IN_PROGRESS",
      reason: "BEARISH 15M with HL held — pullback without extended failure leg.",
    };
  }

  return { state: "NO_CLEAR_STATE", reason: "No research state rule matched." };
}

export function enrich15mEvaluation(
  symbol: OpportunityRadarSymbol,
  evalBarIndex15m: number,
  refTimeMs: number,
  byTf: Record<OpportunityRadarTimeframeId, readonly Candle[]>
): FifteenMEnrichedRow | null {
  const c15 = byTf["15M"];
  const c4 = byTf["4H"];
  const c1 = byTf["1H"];
  const c5 = byTf["5M"];
  if (!c15 || evalBarIndex15m >= c15.length) {
    return null;
  }
  const slice15 = slice15mEvaluationWindow(c15, evalBarIndex15m);
  const E15 = slice15.length - 1;
  if (E15 < 34) {
    return null;
  }
  const snap15 = buildTimeframeStructureSnapshot("15M", slice15);
  const msl15 = buildMarketStructureSnapshotAtBar({
    candles: [...slice15],
    evaluationBarIndex: E15,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  const hi = pairRowFromSnapshot(symbol, snap15, "HIGH");
  const lo = pairRowFromSnapshot(symbol, snap15, "LOW");
  const leg = activeLegFromSwings(symbol, "15M", msl15.confirmedSwings, slice15);
  const loc = describeLocationForSnapshot(msl15, E15, slice15[E15]!.close, "15M");
  const range = computeVisibleRangeMetrics(c15, evalBarIndex15m, FIFTEEN_M_CONTEXT_WINDOW);

  let h4Trend: TrendDirection = "NEUTRAL";
  let h4Long: Opportunity4hLongContextLabel | null = null;
  let h1Trend: TrendDirection | null = null;
  if (c4?.length) {
    const i4 = htfClosedBarIndexAtRef(c4, refTimeMs);
    if (i4 >= 20) {
      const slice4 = c4.slice(0, i4 + 1);
      const snap4 = buildTimeframeStructureSnapshot("4H", slice4);
      h4Trend = snap4.trendContext;
      h4Long = build4hLongContext(symbol, slice4, snap4).label;
    }
  }
  if (c1?.length) {
    const i1 = htfClosedBarIndexAtRef(c1, refTimeMs);
    if (i1 >= 20) {
      h1Trend = buildTimeframeStructureSnapshot("1H", c1.slice(0, i1 + 1)).trendContext;
    }
  }
  let m5Trend: TrendDirection | null = null;
  if (c5?.length) {
    const i5 = htfClosedBarIndexAtRef(c5, refTimeMs);
    if (i5 >= 20) {
      m5Trend = buildTimeframeStructureSnapshot("5M", c5.slice(0, i5 + 1)).trendContext;
    }
  }

  const topDown4hCohort = resolveTopDown4hCohort(h4Trend, h4Long);
  const strongTopDown =
    topDown4hCohort === "H4_SUPPORTIVE" && h1Trend === "BULLISH";

  const latestHighLabel =
    snap15.highStructureLabels[snap15.highStructureLabels.length - 1] ?? null;
  const latestLowLabel =
    snap15.lowStructureLabels[snap15.lowStructureLabels.length - 1] ?? null;

  const inferred = inferPullbackResearchState({
    topDown4hCohort,
    m15Trend: snap15.trendContext,
    latestHighLabel,
    latestLowLabel,
    activeLegDirection: leg?.direction ?? null,
    activeLegBand: leg?.band ?? null,
    locationClassification: loc?.classification ?? null,
    latestBreakKind: resolveLatestBreakKind(snap15),
  });

  return {
    symbol,
    evalBarIndex15m,
    evaluationTimestampUtc: new Date(refTimeMs).toISOString(),
    topDown4hCohort,
    strongTopDown,
    h4Trend,
    h4LongContext: h4Long,
    h1Trend,
    m15Trend: snap15.trendContext,
    latestHighLabel,
    latestLowLabel,
    pairCombo: `${latestHighLabel ?? "—"}+${latestLowLabel ?? "—"}`,
    lastSwingType: snap15.latestConfirmedSwingType,
    highPairBand: hi?.band ?? snap15.latestHighPairMetrics?.significanceBand ?? null,
    lowPairBand: lo?.band ?? snap15.latestLowPairMetrics?.significanceBand ?? null,
    activeLegDirection: leg?.direction ?? null,
    activeLegBand: leg?.band ?? null,
    locationClassification: loc?.classification ?? null,
    visibleRangeRegion: visibleRangeRegion(range?.rangePositionPct ?? null),
    latestBreakKind: resolveLatestBreakKind(snap15),
    m5TrendAtRef: m5Trend,
    researchState: inferred.state,
    stateReason: inferred.reason,
  };
}

function pct(n: number, d: number): number | null {
  return d > 0 ? (n / d) * 100 : null;
}

function countBy<T extends string>(rows: FifteenMEnrichedRow[], pick: (r: FifteenMEnrichedRow) => T): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const k = pick(r);
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

function forward15mAt(
  candles15m: readonly Candle[],
  t0: number,
  offset: Forward15mOffset
): {
  ok: boolean;
  m15Trend: TrendDirection | null;
  stillHHHL: boolean | null;
  pairCombo: string | null;
} {
  const tN = t0 + offset;
  if (tN >= candles15m.length) {
    return { ok: false, m15Trend: null, stillHHHL: null, pairCombo: null };
  }
  const slice = slice15mEvaluationWindow(candles15m, tN);
  const snap = buildTimeframeStructureSnapshot("15M", slice);
  const hi = snap.highStructureLabels[snap.highStructureLabels.length - 1] ?? "";
  const lo = snap.lowStructureLabels[snap.lowStructureLabels.length - 1] ?? "";
  return {
    ok: true,
    m15Trend: snap.trendContext,
    stillHHHL: /HH|HL/i.test(hi) && /HL|HH/i.test(lo),
    pairCombo: `${hi}+${lo}`,
  };
}

export function buildFifteenMPullbackResearchReport(input: {
  evaluationTimeUtc: string;
  candleLimitStandard: number;
  bySymbol: Partial<
    Record<OpportunityRadarSymbol, Record<OpportunityRadarTimeframeId, readonly Candle[]>>
  >;
  extended15m?: Partial<Record<OpportunityRadarSymbol, readonly Candle[]>>;
}): FifteenMPullbackResearchReport {
  const rows: FifteenMEnrichedRow[] = [];
  let fetchedOk = 0;
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const pack = input.bySymbol[symbol];
    const c15 = pack?.["15M"];
    if (!pack || !c15?.length) {
      continue;
    }
    fetchedOk++;
    const maxE = c15.length - 25;
    for (const idx of scan15mEvaluationIndices(symbol, c15, { maxEvalIndex: maxE, step: 1 })) {
      const row = enrich15mEvaluation(
        symbol,
        idx.evalBarIndex15m,
        idx.refTimeMs,
        pack
      );
      if (row) {
        rows.push(row);
      }
    }
  }

  const total = rows.length;
  const topDownCohortCounts = countBy(rows, (r) => r.topDown4hCohort) as Record<TopDown4hCohort, number>;
  const strongTopDownCount = rows.filter((r) => r.strongTopDown).length;
  const topDownRows = rows.filter((r) => r.topDown4hCohort !== "H4_NOT_BULLISH");
  const researchStateCounts = countBy(rows, (r) => r.researchState) as Record<PullbackResearchState, number>;
  const researchStateCountsTopDown = countBy(topDownRows, (r) => r.researchState) as Record<
    PullbackResearchState,
    number
  >;

  const r15_1 = {
    m15TrendDistribution: countBy(rows, (r) => r.m15Trend),
    pairComboTop12: Object.entries(countBy(rows, (r) => r.pairCombo))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12),
    breakKind: countBy(rows, (r) => r.latestBreakKind),
    lastSwing: countBy(rows, (r) => r.lastSwingType ?? "null"),
    topDownSubsetTrend: countBy(topDownRows, (r) => r.m15Trend),
  };

  const patternA = topDownRows.filter(
    (r) =>
      (r.m15Trend === "BEARISH" || r.m15Trend === "NEUTRAL") &&
      r.locationClassification !== "BELOW_STRUCTURE_RANGE"
  );
  const patternB = topDownRows.filter(
    (r) =>
      r.locationClassification === "BELOW_STRUCTURE_RANGE" ||
      (r.m15Trend === "BEARISH" && r.latestLowLabel === "LL")
  );
  const patternC = topDownRows.filter(
    (r) =>
      (r.latestBreakKind === "CHoCH_UP" || r.latestBreakKind === "BOS_UP") &&
      r.latestLowLabel === "HL"
  );

  const r15_2 = {
    topDownRelevantN: topDownRows.length,
    patternA_containedWeakening: patternA.length,
    patternA_pct: pct(patternA.length, topDownRows.length),
    patternB_invalidation: patternB.length,
    patternB_pct: pct(patternB.length, topDownRows.length),
    patternC_recoveryBreak: patternC.length,
    patternC_pct: pct(patternC.length, topDownRows.length),
    researchStateInTopDown: researchStateCountsTopDown,
  };

  const lhHl = topDownRows.filter((r) => r.latestHighLabel === "LH" && r.latestLowLabel === "HL");
  const lhLl = topDownRows.filter((r) => r.latestHighLabel === "LH" && r.latestLowLabel === "LL");
  const r15_3 = {
    lhHlCount: lhHl.length,
    lhLlCount: lhLl.length,
    lhHlM15Trend: countBy(lhHl, (r) => r.m15Trend),
    lhLlM15Trend: countBy(lhLl, (r) => r.m15Trend),
    lhHlResearchState: countBy(lhHl, (r) => r.researchState),
    lhLlResearchState: countBy(lhLl, (r) => r.researchState),
    lhHlBreak: countBy(lhHl, (r) => r.latestBreakKind),
    lhLlBreak: countBy(lhLl, (r) => r.latestBreakKind),
  };

  const sigCombos = countBy(topDownRows, (r) =>
    `LH_${r.highPairBand ?? "NA"}_HL_${r.lowPairBand ?? "NA"}`
  );
  const r15_4 = {
    highPairBands: bandDistribution(
      topDownRows.map((r) => r.highPairBand as import("./opportunity-radar-types").OpportunityStructureSignificanceBand | null)
    ),
    lowPairBands: bandDistribution(
      topDownRows.map((r) => r.lowPairBand as import("./opportunity-radar-types").OpportunityStructureSignificanceBand | null)
    ),
    legBands: bandDistribution(
      topDownRows.map((r) => r.activeLegBand as import("./opportunity-radar-types").OpportunityStructureSignificanceBand | null)
    ),
    lhHlBandCombosTop10: Object.entries(sigCombos)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10),
    lhExtendedHlLocal: topDownRows.filter(
      (r) =>
        r.latestHighLabel === "LH" &&
        r.latestLowLabel === "HL" &&
        r.highPairBand === "EXTENDED" &&
        r.lowPairBand === "LOCAL"
    ).length,
  };

  const extDown = topDownRows.filter(
    (r) => r.activeLegDirection === "DOWN" && r.activeLegBand === "EXTENDED"
  );
  const upRecovery = topDownRows.filter(
    (r) =>
      r.activeLegDirection === "UP" &&
      (r.activeLegBand === "LOCAL" || r.activeLegBand === "STRUCTURAL") &&
      r.latestLowLabel === "HL" &&
      (r.latestBreakKind === "BOS_UP" || r.latestBreakKind === "CHoCH_UP")
  );
  const r15_5 = {
    extendedDownLegCount: extDown.length,
    extendedDownLegPct: pct(extDown.length, topDownRows.length),
    extendedDownWithBearishM15: extDown.filter((r) => r.m15Trend === "BEARISH").length,
    extendedDownWithFailureState: extDown.filter((r) => r.researchState === "STRUCTURAL_FAILURE")
      .length,
    upRecoveryLegBreakCount: upRecovery.length,
    upRecoverySampleFlag: upRecovery.length < 30 ? "SMALL_SAMPLE" : "OK",
  };

  const strong = rows.filter((r) => r.strongTopDown);
  const r15_6 = {
    strongTopDownN: strong.length,
    strongTopDownSampleFlag: strong.length < 30 ? "SMALL_SAMPLE" : "OK",
    regionAllTopDown: countBy(topDownRows, (r) => r.visibleRangeRegion ?? "UNKNOWN"),
    regionStrongTopDown: countBy(strong, (r) => r.visibleRangeRegion ?? "UNKNOWN"),
    regionStrongByState: countBy(strong, (r) => `${r.visibleRangeRegion ?? "?"}|${r.researchState}`),
  };

  const r15_7 = {
    breakInTopDown: countBy(topDownRows, (r) => r.latestBreakKind),
    chochUpCount: topDownRows.filter((r) => r.latestBreakKind === "CHoCH_UP").length,
    bosUpCount: topDownRows.filter((r) => r.latestBreakKind === "BOS_UP").length,
    chochDownCount: topDownRows.filter((r) => r.latestBreakKind === "CHoCH_DOWN").length,
    bosDownCount: topDownRows.filter((r) => r.latestBreakKind === "BOS_DOWN").length,
    resolutionWithChochUp: topDownRows.filter(
      (r) => r.researchState === "PULLBACK_RESOLUTION" && r.latestBreakKind === "CHoCH_UP"
    ).length,
    resolutionWithBosUp: topDownRows.filter(
      (r) => r.researchState === "PULLBACK_RESOLUTION" && r.latestBreakKind === "BOS_UP"
    ).length,
    bullishM15NotResolution: topDownRows.filter(
      (r) => r.m15Trend === "BULLISH" && r.researchState !== "PULLBACK_RESOLUTION"
    ).length,
    bullishM15Total: topDownRows.filter((r) => r.m15Trend === "BULLISH").length,
  };

  const r15_8 = {
    m5TrendByResearchState: Object.fromEntries(
      (["PULLBACK_IN_PROGRESS", "PULLBACK_RESOLUTION", "STRUCTURAL_FAILURE", "NO_CLEAR_STATE"] as const).map(
        (s) => [
          s,
          countBy(
            topDownRows.filter((r) => r.researchState === s),
            (r) => r.m5TrendAtRef ?? "UNKNOWN"
          ),
        ]
      )
    ),
    m5BullishRateByState: Object.fromEntries(
      (["PULLBACK_IN_PROGRESS", "PULLBACK_RESOLUTION", "STRUCTURAL_FAILURE", "NO_CLEAR_STATE"] as const).map(
        (s) => {
          const subset = topDownRows.filter((r) => r.researchState === s);
          const n = subset.length;
          const bull = subset.filter((r) => r.m5TrendAtRef === "BULLISH").length;
          return [s, { n, m5BullishPct: pct(bull, n) }];
        }
      )
    ),
  };

  const extended = input.extended15m ?? {};
  const forwardByState: Record<string, Record<string, unknown>> = {};
  for (const off of FORWARD_15M_OFFSETS) {
    const clockMin = off * 15;
    const accum: Record<
      PullbackResearchState,
      { n: number; stillBull: number; stillHHHL: number; bear: number }
    > = {
      PULLBACK_IN_PROGRESS: { n: 0, stillBull: 0, stillHHHL: 0, bear: 0 },
      PULLBACK_RESOLUTION: { n: 0, stillBull: 0, stillHHHL: 0, bear: 0 },
      STRUCTURAL_FAILURE: { n: 0, stillBull: 0, stillHHHL: 0, bear: 0 },
      NO_CLEAR_STATE: { n: 0, stillBull: 0, stillHHHL: 0, bear: 0 },
    };
    for (const row of topDownRows) {
      const c15 = extended[row.symbol] ?? input.bySymbol[row.symbol]?.["15M"];
      if (!c15) {
        continue;
      }
      const f = forward15mAt(c15, row.evalBarIndex15m, off);
      if (!f.ok) {
        continue;
      }
      const a = accum[row.researchState];
      a.n++;
      if (f.m15Trend === "BULLISH") {
        a.stillBull++;
      }
      if (f.stillHHHL) {
        a.stillHHHL++;
      }
      if (f.m15Trend === "BEARISH") {
        a.bear++;
      }
    }
    forwardByState[`T+${off}`] = {
      clockTimeApprox: `~${clockMin} minutes`,
      byState: Object.fromEntries(
        (Object.keys(accum) as PullbackResearchState[]).map((k) => [
          k,
          {
            n: accum[k].n,
            stillBullishPct: pct(accum[k].stillBull, accum[k].n),
            stillHHHLPct: pct(accum[k].stillHHHL, accum[k].n),
            bearishPct: pct(accum[k].bear, accum[k].n),
            sampleFlag: accum[k].n < 15 ? "EXPLORATORY" : accum[k].n < 30 ? "SMALL_SAMPLE" : "OK",
          },
        ])
      ),
    };
  }

  const bullishEqualsResolution = topDownRows.filter((r) => r.m15Trend === "BULLISH").length;
  const overlapBullishResolution = topDownRows.filter(
    (r) => r.m15Trend === "BULLISH" && r.researchState === "PULLBACK_RESOLUTION"
  ).length;

  const manualReviewComparison = {
    totalTopDown: topDownRows.length,
    researchStateAssigned: topDownRows.length - (researchStateCountsTopDown.NO_CLEAR_STATE ?? 0),
    noClearStatePct: pct(researchStateCountsTopDown.NO_CLEAR_STATE ?? 0, topDownRows.length),
    m15BullishCount: bullishEqualsResolution,
    overlapBullishAndResolution: overlapBullishResolution,
    overlapPctOfBullish: pct(overlapBullishResolution, bullishEqualsResolution),
    m15BearishCount: topDownRows.filter((r) => r.m15Trend === "BEARISH").length,
    bearishLabeledInProgress: topDownRows.filter(
      (r) => r.m15Trend === "BEARISH" && r.researchState === "PULLBACK_IN_PROGRESS"
    ).length,
    bearishLabeledFailure: topDownRows.filter(
      (r) => r.m15Trend === "BEARISH" && r.researchState === "STRUCTURAL_FAILURE"
    ).length,
    conclusionHint:
      "If NO_CLEAR_STATE dominates or state ≈ MSL trend, raw manual fields likely sufficient.",
  };

  const t6 = forwardByState["T+6"]?.byState as Record<
    string,
    { n: number; stillBullishPct: number | null }
  >;
  const prog = t6?.PULLBACK_IN_PROGRESS;
  const res = t6?.PULLBACK_RESOLUTION;
  const fail = t6?.STRUCTURAL_FAILURE;
  let decisionGate: FifteenMPullbackResearchReport["decisionGate"] = "INSUFFICIENT_DATA";
  if (total < 100 || topDownRows.length < 50) {
    decisionGate = "INSUFFICIENT_DATA";
  } else if (
    (res?.n ?? 0) >= 30 &&
    (prog?.n ?? 0) >= 30 &&
    res!.stillBullishPct != null &&
    prog!.stillBullishPct != null &&
    res.stillBullishPct - prog.stillBullishPct >= 10
  ) {
    decisionGate = "SUPPORTED";
  } else if (
    ((res?.n ?? 0) >= 15 || (fail?.n ?? 0) >= 15) &&
    (manualReviewComparison.noClearStatePct ?? 100) < 70
  ) {
    decisionGate = "PARTIALLY_SUPPORTED";
  } else if ((manualReviewComparison.noClearStatePct ?? 0) > 55) {
    decisionGate = "NOT_SUPPORTED";
  } else {
    decisionGate = "PARTIALLY_SUPPORTED";
  }

  const recommendations =
    decisionGate === "SUPPORTED" || decisionGate === "PARTIALLY_SUPPORTED"
      ? [
          "Further research may refine pullback states; do not productionize without larger strong-top-down samples.",
          "Keep distinguishing MSL trend from pullback state in UI copy.",
        ]
      : [
          "Prefer existing raw 15M structural fields in LONG REVIEW (trend, pairs, leg, location, breaks).",
          "Do not map 15M BULLISH to pullback resolved without additional structure.",
        ];

  return {
    evaluationTimeUtc: input.evaluationTimeUtc,
    researchId: OR_15M_PULLBACK_RESEARCH_V1,
    syncMethod:
      "At each 15M bar T0, refTime = 15M candle open time; 4H/1H/5M use htfClosedBarIndexAtRef (last HTF bar with time <= refTime); snapshots built on candles[0..hi] only.",
    candleLimitStandard: input.candleLimitStandard,
    extended15mLimit: EXTENDED_15M_LIMIT,
    symbolsFetchedOk: fetchedOk,
    total15mEvaluations: total,
    topDownCohortCounts,
    strongTopDownCount,
    researchStateCounts,
    researchStateCountsTopDown,
    r15_1_anatomy: r15_1,
    r15_2_pullbackVsReversal: r15_2,
    r15_3_lhLlVsLhHl: r15_3,
    r15_4_significance: r15_4,
    r15_5_activeLeg: r15_5,
    r15_6_location: r15_6,
    r15_7_breakContext: r15_7,
    r15_8_m5Relationship: r15_8,
    forwardValidation: forwardByState,
    manualReviewComparison,
    limitations: [
      "300-bar fetch limits historical depth; extended 15M used for forward paths.",
      "Research states are hypothesis rules — not threshold-optimized on forward outcomes.",
      "Strong top-down cohort (4H SUPPORTIVE + 1H BULLISH) may be small-sample.",
      "1H has no production SETUP classifier — 1H MSL + structure only.",
    ],
    decisionGate,
    recommendationsResearchOnly: recommendations,
  };
}

export function formatFifteenMPullbackResearchMarkdown(r: FifteenMPullbackResearchReport): string {
  const lines: string[] = [];
  lines.push("# OR — 15M PULLBACK Research V1");
  lines.push("");
  lines.push(`Evaluation UTC: ${r.evaluationTimeUtc}`);
  lines.push(`Research id: ${r.researchId}`);
  lines.push(`Decision gate: **${r.decisionGate}**`);
  lines.push("");
  lines.push("## 1. Objective");
  lines.push("");
  lines.push(
    "Research 15M as a **pullback state** layer under top-down LONG review — not as a generic trend classifier. Respect 1H research outcome (NOT_SUPPORTED for separate 1H SETUP CONTEXT)."
  );
  lines.push("");
  lines.push("## 2. Top-down methodology");
  lines.push("");
  lines.push("Cohorts by production **4H LONG CONTEXT** + MSL:");
  for (const [k, v] of Object.entries(r.topDownCohortCounts)) {
    lines.push(`- **${k}:** ${v}`);
  }
  lines.push(`- **4H SUPPORTIVE + 1H BULLISH (strong):** ${r.strongTopDownCount}`);
  lines.push("");
  lines.push("## 3. Dataset");
  lines.push("");
  lines.push(`- Symbols OK: ${r.symbolsFetchedOk} / 9`);
  lines.push(`- Total 15M evaluations: **${r.total15mEvaluations}**`);
  lines.push(`- Standard limit: ${r.candleLimitStandard} bars; extended 15M: ${r.extended15mLimit}`);
  lines.push("");
  lines.push("## 4. Timeframe synchronization");
  lines.push("");
  lines.push(r.syncMethod);
  lines.push("");
  const sections: [string, Record<string, unknown>][] = [
    ["5. R15-1 Pullback anatomy", r.r15_1_anatomy],
    ["6. R15-2 Pullback vs reversal", r.r15_2_pullbackVsReversal],
    ["7. R15-3 LH+LL vs LH+HL", r.r15_3_lhLlVsLhHl],
    ["8. R15-4 Significance analysis", r.r15_4_significance],
    ["9. R15-5 Active-leg analysis", r.r15_5_activeLeg],
    ["10. R15-6 Location analysis", r.r15_6_location],
    ["11. R15-7 Break-context analysis", r.r15_7_breakContext],
    ["12. R15-8 5M relationship", r.r15_8_m5Relationship],
  ];
  for (const [title, body] of sections) {
    lines.push(`## ${title}`);
    lines.push("");
    lines.push("```json");
    lines.push(JSON.stringify(body, null, 2));
    lines.push("```");
    lines.push("");
  }
  lines.push("## 13. Candidate state model (research labels only)");
  lines.push("");
  lines.push("All evaluations:");
  for (const [k, v] of Object.entries(r.researchStateCounts)) {
    lines.push(`- **${k}:** ${v} (${pct(v, r.total15mEvaluations)?.toFixed(1) ?? "—"}%)`);
  }
  lines.push("");
  lines.push("Top-down relevant (4H BULLISH cohorts):");
  for (const [k, v] of Object.entries(r.researchStateCountsTopDown)) {
    const td =
      r.topDownCohortCounts.H4_SUPPORTIVE +
      r.topDownCohortCounts.H4_BULLISH_NOT_SUPPORTIVE +
      r.topDownCohortCounts.H4_BULLISH_NEUTRAL;
    lines.push(`- **${k}:** ${v} (${pct(v, td)?.toFixed(1) ?? "—"}%)`);
  }
  lines.push("");
  lines.push("## 14. Forward validation");
  lines.push("");
  lines.push("```json");
  lines.push(JSON.stringify(r.forwardValidation, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("## 15. Comparison with current manual-review fields");
  lines.push("");
  lines.push("```json");
  lines.push(JSON.stringify(r.manualReviewComparison, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("## 16. Limitations");
  for (const x of r.limitations) {
    lines.push(`- ${x}`);
  }
  lines.push("");
  lines.push("## 17. Final decision");
  lines.push("");
  lines.push(`**${r.decisionGate}**`);
  lines.push("");
  lines.push("## 18. Recommended next step");
  lines.push("");
  for (const x of r.recommendationsResearchOnly) {
    lines.push(`- ${x}`);
  }
  lines.push("");
  lines.push("---");
  lines.push("MSL = unchanged · 4H LONG CONTEXT = unchanged · 15M production classifier = NOT IMPLEMENTED");
  return lines.join("\n");
}

export function writeFifteenMPullbackResearchOutputs(r: FifteenMPullbackResearchReport): void {
  mkdirSync("out", { recursive: true });
  mkdirSync("docs", { recursive: true });
  writeFileSync(
    join(process.cwd(), "out/or-15m-pullback-research.json"),
    JSON.stringify(r, null, 2),
    "utf8"
  );
  writeFileSync(
    join(process.cwd(), "docs/OR_15M_PULLBACK_RESEARCH_V1.md"),
    formatFifteenMPullbackResearchMarkdown(r),
    "utf8"
  );
}

export async function runFifteenMPullbackResearchLive(): Promise<FifteenMPullbackResearchReport> {
  const provider = new BinanceFuturesOhlcvProvider();
  const { OPPORTUNITY_RADAR_CANDLE_LIMIT } = await import("./opportunity-radar-config");
  const bySymbol: Partial<
    Record<OpportunityRadarSymbol, Record<OpportunityRadarTimeframeId, readonly Candle[]>>
  > = {};
  const extended15m: Partial<Record<OpportunityRadarSymbol, readonly Candle[]>> = {};
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    try {
      bySymbol[symbol] = {
        "4H": await provider.getCandles(symbol, "4h", OPPORTUNITY_RADAR_CANDLE_LIMIT),
        "1H": await provider.getCandles(symbol, "1h", OPPORTUNITY_RADAR_CANDLE_LIMIT),
        "15M": await provider.getCandles(symbol, "15m", OPPORTUNITY_RADAR_CANDLE_LIMIT),
        "5M": await provider.getCandles(symbol, "5m", OPPORTUNITY_RADAR_CANDLE_LIMIT),
      };
      extended15m[symbol] = await provider.getCandles(symbol, "15m", EXTENDED_15M_LIMIT);
    } catch {
      /* skip */
    }
  }
  return buildFifteenMPullbackResearchReport({
    evaluationTimeUtc: new Date().toISOString(),
    candleLimitStandard: OPPORTUNITY_RADAR_CANDLE_LIMIT,
    bySymbol,
    extended15m,
  });
}

const isMain =
  typeof process !== "undefined" &&
  /opportunity-radar-15m-pullback-research\.ts$/i.test(process.argv[1] ?? "");

if (isMain) {
  runFifteenMPullbackResearchLive()
    .then((r) => {
      writeFifteenMPullbackResearchOutputs(r);
      console.log(
        `Wrote docs/OR_15M_PULLBACK_RESEARCH_V1.md (${r.total15mEvaluations} evals, gate=${r.decisionGate})`
      );
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
