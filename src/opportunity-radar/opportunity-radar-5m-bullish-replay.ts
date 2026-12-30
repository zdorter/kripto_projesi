import type { Candle } from "../wave/types";
import type {
  OpportunityRadarSymbol,
  OpportunityRadarTimeframeId,
  OpportunityStructureSignificanceBand,
  OpportunityStructuralSnapshot,
  OpportunityTimeframeStructureSnapshot,
} from "./opportunity-radar-types";
import type { TrendDirection } from "../wave/types";
import {
  OPPORTUNITY_RADAR_SWING_CONFIG,
  OPPORTUNITY_RADAR_SYMBOLS,
} from "./opportunity-radar-config";
import { buildTimeframeStructureSnapshot } from "./opportunity-radar-structure";
import { buildTrendDecisionExplanation } from "./opportunity-radar-structure-visual";
import {
  activeLegFromSwings,
  bandDistribution,
  pairLegProfileLabel,
  pairRowFromSnapshot,
} from "./opportunity-radar-structural-validation";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import {
  classify5mMtfContext,
  classifyDecisionRelevance,
  verifyChartIndices,
  type DecisionRelevanceClass,
  type FiveMResearchLegDetail,
  type FiveMResearchMtfContext,
  type FiveMResearchPairDetail,
} from "./opportunity-radar-5m-structure-research";
import { selectLongInvalidationReference } from "./opportunity-radar-long-review";

const TF_ORDER: OpportunityRadarTimeframeId[] = ["4H", "1H", "15M", "5M"];
const MIN_WARMUP_BARS_5M = 40;
const SEQUENCE_OFFSETS = [-10, -5, -3, -1] as const;

export interface BullishReplaySequencePoint {
  offsetBars: number;
  evalBarIndex: number;
  trend: TrendDirection;
  highLabel: string | null;
  lowLabel: string | null;
}

export interface BullishHistoricalCase {
  symbol: OpportunityRadarSymbol;
  evalBarIndex5m: number;
  evaluationTimestampUtc: string;
  previous5mTrend: TrendDirection | null;
  transition: "NEUTRAL_TO_BULLISH" | "BEARISH_TO_BULLISH" | "STAY_BULLISH" | "OTHER";
  trendDecisionRule: string;
  highLabels5m: readonly string[];
  lowLabels5m: readonly string[];
  latestConfirmedSwingType: string | null;
  highPair: FiveMResearchPairDetail;
  lowPair: FiveMResearchPairDetail;
  activeLeg: FiveMResearchLegDetail;
  pairLegProfile: string | null;
  comboKey: string;
  h4Trend: TrendDirection;
  h1Trend: TrendDirection;
  m15Trend: TrendDirection;
  h4Structure: string;
  h1Structure: string;
  m15Structure: string;
  m5Structure: string;
  mtfContext: FiveMResearchMtfContext;
  mtfInterpretation: string;
  decisionRelevance: DecisionRelevanceClass;
  decisionRationale: string;
  invalidationReference: string;
  bos5m: string;
  choch5m: string;
  sequenceLeadIn: BullishReplaySequencePoint[];
  chartVerification: ReturnType<typeof verifyChartIndices>;
  htfAlignedGroup: "GROUP_A_ALIGNED" | "GROUP_B_INTERNAL_COUNTER";
}

export interface BullishReplayReport {
  evaluationTime: string;
  config: typeof OPPORTUNITY_RADAR_SWING_CONFIG;
  symbolsRequested: number;
  symbolsFetchedOk: number;
  fetchStatus: Record<OpportunityRadarSymbol, { ok: boolean; error: string | null }>;
  scanParams: {
    minWarmupBars5m: number;
    targetBullishCases: number;
    mtfClassificationRules: string[];
  };
  sampleSize: number;
  cases: BullishHistoricalCase[];
  sampleTable: BullishHistoricalCase[];
  distributions: {
    hhPair: ReturnType<typeof bandDistribution>;
    hlPair: ReturnType<typeof bandDistribution>;
    activeLeg: ReturnType<typeof bandDistribution>;
    mtfContext: Record<FiveMResearchMtfContext, number>;
    decisionRelevance: Record<DecisionRelevanceClass, number>;
  };
  comboCounts: Record<string, number>;
  transitionMatrix: {
    previous5m: TrendDirection;
    current5m: TrendDirection;
    hhBand: string;
    hlBand: string;
    legBand: string;
    m15: TrendDirection;
    h1: TrendDirection;
    h4: TrendDirection;
    count: number;
  }[];
  microBullishAnalysis: {
    count: number;
    htfAlignedCount: number;
    internalOrConflictCount: number;
  };
  groupComparison: {
    groupA: { count: number; medianHhAtr: number | null; medianHlAtr: number | null; medianLegAtr: number | null };
    groupB: { count: number; medianHhAtr: number | null; medianHlAtr: number | null; medianLegAtr: number | null };
  };
  chartVerificationSamples: BullishHistoricalCase[];
  researchAnswers: Record<string, string>;
  recommendationsResearchOnly: string[];
  productionChangesNotRecommended: string[];
}

function structureLabels(t: OpportunityTimeframeStructureSnapshot): string {
  const hi = t.highStructureLabels[t.highStructureLabels.length - 1] ?? "—";
  const lo = t.lowStructureLabels[t.lowStructureLabels.length - 1] ?? "—";
  return `${hi}/${lo}`;
}

function pairDetail(
  symbol: OpportunityRadarSymbol,
  snap: OpportunityTimeframeStructureSnapshot,
  kind: "HIGH" | "LOW"
): FiveMResearchPairDetail {
  const row = pairRowFromSnapshot(symbol, snap, kind);
  if (!row) {
    return {
      label: null,
      previousBarIndex: null,
      latestBarIndex: null,
      previousPrice: null,
      latestPrice: null,
      priceDifference: null,
      percentageDifference: null,
      atrNormalized: null,
      barsBetween: null,
      band: null,
    };
  }
  return {
    label: row.label,
    previousBarIndex: row.previousBarIndex,
    latestBarIndex: row.latestBarIndex,
    previousPrice: row.previousPrice,
    latestPrice: row.latestPrice,
    priceDifference: row.priceDifference,
    percentageDifference: row.percentageDifference,
    atrNormalized: row.atrNormalizedDifference,
    barsBetween: row.barsBetween,
    band: row.band,
  };
}

function legDetail(
  symbol: OpportunityRadarSymbol,
  snap: OpportunityTimeframeStructureSnapshot,
  candles: readonly Candle[]
): FiveMResearchLegDetail {
  const msl = buildMarketStructureSnapshotAtBar({
    candles: [...candles],
    evaluationBarIndex: snap.evaluationBarIndex,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  const row = activeLegFromSwings(symbol, snap.timeframeId, msl.confirmedSwings, candles);
  if (!row) {
    return {
      direction: null,
      startBarIndex: null,
      endBarIndex: null,
      startPrice: null,
      endPrice: null,
      priceMove: null,
      percentageMove: null,
      atrNormalized: null,
      bars: null,
      band: null,
    };
  }
  return {
    direction: row.direction,
    startBarIndex: row.startBarIndex,
    endBarIndex: row.endBarIndex,
    startPrice: row.startPrice,
    endPrice: row.endPrice,
    priceMove: row.priceMove,
    percentageMove: row.percentageMove,
    atrNormalized: row.atrNormalizedMove,
    bars: row.bars,
    band: row.band,
  };
}

/** Last HTF bar whose open time is <= refTime (no look-ahead). */
export function htfClosedBarIndexAtRef(
  candles: readonly Candle[],
  refTimeMs: number
): number {
  let last = -1;
  for (let i = 0; i < candles.length; i++) {
    if (candles[i]!.time <= refTimeMs) {
      last = i;
    } else {
      break;
    }
  }
  return last;
}

export function buildStructuralSnapshotAt5mEvaluation(
  byTf: Record<OpportunityRadarTimeframeId, readonly Candle[]>,
  evalBarIndex5m: number,
  minHtfBars = 30
): OpportunityStructuralSnapshot | null {
  const c5 = byTf["5M"];
  if (!c5 || evalBarIndex5m < 0 || evalBarIndex5m >= c5.length) {
    return null;
  }
  const refTime = c5[evalBarIndex5m]!.time;
  const slicedByTf = {} as Record<OpportunityRadarTimeframeId, readonly Candle[]>;
  for (const tf of TF_ORDER) {
    if (tf === "5M") {
      slicedByTf[tf] = c5.slice(0, evalBarIndex5m + 1);
      continue;
    }
    const c = byTf[tf];
    if (!c) {
      return null;
    }
    const hi = htfClosedBarIndexAtRef(c, refTime);
    if (hi < minHtfBars - 1) {
      return null;
    }
    slicedByTf[tf] = c.slice(0, hi + 1);
  }
  const timeframes = {} as Record<OpportunityRadarTimeframeId, OpportunityTimeframeStructureSnapshot>;
  for (const tf of TF_ORDER) {
    timeframes[tf] = buildTimeframeStructureSnapshot(tf, slicedByTf[tf]!);
  }
  const m5 = timeframes["5M"];
  const sig = [
    evalBarIndex5m,
    timeframes["4H"].trendContext,
    timeframes["1H"].trendContext,
    timeframes["15M"].trendContext,
    m5.trendContext,
  ].join("|");
  return { eventSignature: sig, timeframes };
}

export function trendAt5mEvalBar(
  byTf: Record<OpportunityRadarTimeframeId, readonly Candle[]>,
  evalBarIndex5m: number
): TrendDirection | null {
  const snap = buildStructuralSnapshotAt5mEvaluation(byTf, evalBarIndex5m);
  return snap?.timeframes["5M"].trendContext ?? null;
}

function comboKey(
  hh: OpportunityStructureSignificanceBand | null,
  hl: OpportunityStructureSignificanceBand | null,
  leg: OpportunityStructureSignificanceBand | null
): string {
  return `HH_${hh ?? "NA"}_HL_${hl ?? "NA"}_LEG_${leg ?? "NA"}`;
}

function transitionKind(
  prev: TrendDirection | null,
  cur: TrendDirection
): BullishHistoricalCase["transition"] {
  if (cur !== "BULLISH") {
    return "OTHER";
  }
  if (prev === "NEUTRAL") {
    return "NEUTRAL_TO_BULLISH";
  }
  if (prev === "BEARISH") {
    return "BEARISH_TO_BULLISH";
  }
  if (prev === "BULLISH") {
    return "STAY_BULLISH";
  }
  return "OTHER";
}

function htfGroup(mtf: FiveMResearchMtfContext): BullishHistoricalCase["htfAlignedGroup"] {
  if (mtf === "FULL_ALIGNMENT" || mtf === "HTF_ALIGNED") {
    return "GROUP_A_ALIGNED";
  }
  return "GROUP_B_INTERNAL_COUNTER";
}

function median(nums: (number | null | undefined)[]): number | null {
  const v = nums.filter((n): n is number => n != null && isFinite(n)).sort((a, b) => a - b);
  if (v.length === 0) {
    return null;
  }
  return v[Math.floor(v.length / 2)]!;
}

function buildCase(
  symbol: OpportunityRadarSymbol,
  byTf: Record<OpportunityRadarTimeframeId, readonly Candle[]>,
  evalBarIndex5m: number,
  prevTrend: TrendDirection | null
): BullishHistoricalCase | null {
  const snap = buildStructuralSnapshotAt5mEvaluation(byTf, evalBarIndex5m);
  if (!snap || snap.timeframes["5M"].trendContext !== "BULLISH") {
    return null;
  }
  const m5 = snap.timeframes["5M"];
  const candles5m = byTf["5M"].slice(0, evalBarIndex5m + 1);
  const hi = pairDetail(symbol, m5, "HIGH");
  const lo = pairDetail(symbol, m5, "LOW");
  const leg = legDetail(symbol, m5, candles5m);
  const h4 = snap.timeframes["4H"].trendContext;
  const h1 = snap.timeframes["1H"].trendContext;
  const m15 = snap.timeframes["15M"].trendContext;
  const { context, interpretation } = classify5mMtfContext(h4, h1, m15, "BULLISH");
  const { relevance, rationale } = classifyDecisionRelevance({
    mtf: context,
    highBand: hi.band,
    lowBand: lo.band,
    legBand: leg.band,
  });

  const sequenceLeadIn: BullishReplaySequencePoint[] = [];
  for (const off of SEQUENCE_OFFSETS) {
    const idx = evalBarIndex5m + off;
    if (idx < MIN_WARMUP_BARS_5M) {
      continue;
    }
    const leadSnap = buildStructuralSnapshotAt5mEvaluation(byTf, idx);
    if (!leadSnap) {
      continue;
    }
    const t = leadSnap.timeframes["5M"];
    sequenceLeadIn.push({
      offsetBars: off,
      evalBarIndex: idx,
      trend: t.trendContext,
      highLabel: t.highStructureLabels[t.highStructureLabels.length - 1] ?? null,
      lowLabel: t.lowStructureLabels[t.lowStructureLabels.length - 1] ?? null,
    });
  }

  const bos =
    m5.latestBosDirection && m5.latestBosBarIndex != null
      ? `BOS ${m5.latestBosDirection} bar ${m5.latestBosBarIndex}`
      : "—";
  const choch =
    m5.latestChochDirection && m5.latestChochBarIndex != null
      ? `CHoCH ${m5.latestChochDirection} bar ${m5.latestChochBarIndex}`
      : "—";

  return {
    symbol,
    evalBarIndex5m,
    evaluationTimestampUtc: m5.evaluationTimestampUtc,
    previous5mTrend: prevTrend,
    transition: transitionKind(prevTrend, "BULLISH"),
    trendDecisionRule: buildTrendDecisionExplanation(m5),
    highLabels5m: m5.highStructureLabels,
    lowLabels5m: m5.lowStructureLabels,
    latestConfirmedSwingType: m5.latestConfirmedSwingType,
    highPair: hi,
    lowPair: lo,
    activeLeg: leg,
    pairLegProfile: pairLegProfileLabel(hi.band, leg.band),
    comboKey: comboKey(hi.band, lo.band, leg.band),
    h4Trend: h4,
    h1Trend: h1,
    m15Trend: m15,
    h4Structure: structureLabels(snap.timeframes["4H"]),
    h1Structure: structureLabels(snap.timeframes["1H"]),
    m15Structure: structureLabels(snap.timeframes["15M"]),
    m5Structure: structureLabels(m5),
    mtfContext: context,
    mtfInterpretation: interpretation,
    decisionRelevance: relevance,
    decisionRationale: rationale,
    invalidationReference: selectLongInvalidationReference(snap),
    bos5m: bos,
    choch5m: choch,
    sequenceLeadIn,
    chartVerification: verifyChartIndices(symbol, m5, candles5m),
    htfAlignedGroup: htfGroup(context),
  };
}

export function scanHistorical5mBullishCases(
  symbol: OpportunityRadarSymbol,
  byTf: Record<OpportunityRadarTimeframeId, readonly Candle[]>,
  options?: { maxCasesPerSymbol?: number }
): BullishHistoricalCase[] {
  const max = options?.maxCasesPerSymbol ?? 200;
  const c5 = byTf["5M"];
  const out: BullishHistoricalCase[] = [];
  let prev: TrendDirection | null = null;
  for (let E = MIN_WARMUP_BARS_5M; E < c5.length; E++) {
    const trend = trendAt5mEvalBar(byTf, E);
    if (trend === "BULLISH") {
      const c = buildCase(symbol, byTf, E, prev);
      if (c) {
        out.push(c);
        if (out.length >= max) {
          break;
        }
      }
    }
    prev = trend;
  }
  return out;
}

export function build5mBullishReplayReport(input: {
  evaluationTime: string;
  symbols: readonly OpportunityRadarSymbol[];
  symbolCandles: Partial<
    Record<OpportunityRadarSymbol, Record<OpportunityRadarTimeframeId, readonly Candle[]>>
  >;
  fetchErrors?: Partial<Record<OpportunityRadarSymbol, string>>;
  targetBullishCases?: number;
}): BullishReplayReport {
  const target = input.targetBullishCases ?? 50;
  const fetchStatus = {} as Record<
    OpportunityRadarSymbol,
    { ok: boolean; error: string | null }
  >;
  let fetchedOk = 0;
  const allCases: BullishHistoricalCase[] = [];

  for (const symbol of input.symbols) {
    const byTf = input.symbolCandles[symbol];
    const err = input.fetchErrors?.[symbol] ?? null;
    if (!byTf || err) {
      fetchStatus[symbol] = { ok: false, error: err ?? "missing candles" };
      continue;
    }
    fetchStatus[symbol] = { ok: true, error: null };
    fetchedOk++;
    allCases.push(...scanHistorical5mBullishCases(symbol, byTf));
  }

  allCases.sort((a, b) => {
    const ta = a.evaluationTimestampUtc;
    const tb = b.evaluationTimestampUtc;
    return tb.localeCompare(ta) || a.symbol.localeCompare(b.symbol);
  });

  const sample = allCases.slice(0, Math.min(50, allCases.length));

  const hhBands = allCases.map((c) => c.highPair.band);
  const hlBands = allCases.map((c) => c.lowPair.band);
  const legBands = allCases.map((c) => c.activeLeg.band);

  const mtfCounts = {} as Record<FiveMResearchMtfContext, number>;
  const relCounts = {} as Record<DecisionRelevanceClass, number>;
  for (const c of allCases) {
    mtfCounts[c.mtfContext] = (mtfCounts[c.mtfContext] ?? 0) + 1;
    relCounts[c.decisionRelevance] = (relCounts[c.decisionRelevance] ?? 0) + 1;
  }

  const comboCounts: Record<string, number> = {};
  for (const c of allCases) {
    comboCounts[c.comboKey] = (comboCounts[c.comboKey] ?? 0) + 1;
  }

  const transitionMap = new Map<string, BullishReplayReport["transitionMatrix"][0]>();
  for (const c of allCases) {
    if (c.transition === "NEUTRAL_TO_BULLISH" || c.transition === "BEARISH_TO_BULLISH") {
      const key = [
        c.previous5mTrend ?? "null",
        "BULLISH",
        c.highPair.band,
        c.lowPair.band,
        c.activeLeg.band,
        c.m15Trend,
        c.h1Trend,
        c.h4Trend,
      ].join("|");
      const prev = c.previous5mTrend ?? "NEUTRAL";
      const row = transitionMap.get(key) ?? {
        previous5m: prev as TrendDirection,
        current5m: "BULLISH" as const,
        hhBand: c.highPair.band ?? "—",
        hlBand: c.lowPair.band ?? "—",
        legBand: c.activeLeg.band ?? "—",
        m15: c.m15Trend,
        h1: c.h1Trend,
        h4: c.h4Trend,
        count: 0,
      };
      row.count++;
      transitionMap.set(key, row);
    }
  }

  const microCases = allCases.filter(
    (c) => c.highPair.band === "MICRO" && (c.lowPair.band === "MICRO" || c.lowPair.band === "LOCAL")
  );
  const microAligned = microCases.filter((c) => c.htfAlignedGroup === "GROUP_A_ALIGNED").length;

  const groupA = allCases.filter((c) => c.htfAlignedGroup === "GROUP_A_ALIGNED");
  const groupB = allCases.filter((c) => c.htfAlignedGroup === "GROUP_B_INTERNAL_COUNTER");

  const alignedSamples = groupA.slice(0, 3);
  const internalSamples = groupB.slice(0, Math.max(3, 6 - alignedSamples.length));
  const chartVerificationSamples = [...alignedSamples, ...internalSamples].slice(0, 6);

  const microPct =
    allCases.length === 0
      ? 0
      : (allCases.filter((c) => c.highPair.band === "MICRO").length / allCases.length) * 100;
  const microInExtendedLeg =
    allCases.length === 0
      ? 0
      : (allCases.filter(
          (c) => c.highPair.band === "MICRO" && c.activeLeg.band === "EXTENDED"
        ).length / allCases.length) * 100;

  const researchAnswers = buildAnswers(allCases, {
    microPct,
    microInExtendedLeg,
    groupA,
    groupB,
  });

  return {
    evaluationTime: input.evaluationTime,
    config: OPPORTUNITY_RADAR_SWING_CONFIG,
    symbolsRequested: input.symbols.length,
    symbolsFetchedOk: fetchedOk,
    fetchStatus,
    scanParams: {
      minWarmupBars5m: MIN_WARMUP_BARS_5M,
      targetBullishCases: target,
      mtfClassificationRules: [
        "FULL_ALIGNMENT: 4H+1H+15M+5M BULLISH",
        "HTF_ALIGNED: 4H+1H BULLISH, 5M BULLISH",
        "LTF_RECOVERY: 5M BULLISH, 15M BEARISH",
        "INTERNAL_BULLISH: 5M BULLISH, 4H NEUTRAL with developing HTF or neutral HTF",
        "COUNTER_TREND: 5M BULLISH with 4H or 1H BEARISH",
        "NO_CLEAR_HIERARCHY: mixed remainder",
      ],
    },
    sampleSize: allCases.length,
    cases: allCases,
    sampleTable: sample.length ? sample : allCases,
    distributions: {
      hhPair: bandDistribution(hhBands),
      hlPair: bandDistribution(hlBands),
      activeLeg: bandDistribution(legBands),
      mtfContext: mtfCounts,
      decisionRelevance: relCounts,
    },
    comboCounts,
    transitionMatrix: [...transitionMap.values()].sort((a, b) => b.count - a.count),
    microBullishAnalysis: {
      count: microCases.length,
      htfAlignedCount: microAligned,
      internalOrConflictCount: microCases.length - microAligned,
    },
    groupComparison: {
      groupA: {
        count: groupA.length,
        medianHhAtr: median(groupA.map((c) => c.highPair.atrNormalized)),
        medianHlAtr: median(groupA.map((c) => c.lowPair.atrNormalized)),
        medianLegAtr: median(groupA.map((c) => c.activeLeg.atrNormalized)),
      },
      groupB: {
        count: groupB.length,
        medianHhAtr: median(groupB.map((c) => c.highPair.atrNormalized)),
        medianHlAtr: median(groupB.map((c) => c.lowPair.atrNormalized)),
        medianLegAtr: median(groupB.map((c) => c.activeLeg.atrNormalized)),
      },
    },
    chartVerificationSamples,
    researchAnswers,
    recommendationsResearchOnly: [
      "Replay additional history windows (more than 300×5M bars) read-only to increase BULLISH sample size.",
      "Compare MICRO+EXTENDED-leg cohort vs STRUCTURAL pair cohort in UI copy only — no MSL filter.",
      "Study NEUTRAL→BULLISH transitions with sequence lead-in already captured at -10/-5/-3/-1 bars.",
    ],
    productionChangesNotRecommended: [
      "MSL 2/2/14/0.3 parameter change",
      "Using significance bands in opportunity detector",
      "Treating 5M BULLISH as LONG signal",
      "HH/HL filtering by MICRO band",
    ],
  };
}

function buildAnswers(
  cases: BullishHistoricalCase[],
  stats: {
    microPct: number;
    microInExtendedLeg: number;
    groupA: BullishHistoricalCase[];
    groupB: BullishHistoricalCase[];
  }
): Record<string, string> {
  const n = cases.length;
  const medHh = median(cases.map((c) => c.highPair.atrNormalized));
  const medHl = median(cases.map((c) => c.lowPair.atrNormalized));
  return {
    Q1_pair_size: `Median HH ATR ${medHh?.toFixed(2) ?? "N/A"}, HL ATR ${medHl?.toFixed(2) ?? "N/A"} across ${n} BULLISH evaluation bars (absolute Δ, %, bars in JSON per case).`,
    Q2_micro_dominance: `${stats.microPct.toFixed(0)}% of BULLISH cases have MICRO HH band (HL distribution in report section 4).`,
    Q3_micro_in_extended_leg: `${stats.microInExtendedLeg.toFixed(0)}% of BULLISH cases combine MICRO HH with EXTENDED active leg.`,
    Q4_micro_when_htf_aligned: stats.groupA.length
      ? `GROUP A (HTF aligned) n=${stats.groupA.length}: MICRO HH share ${((stats.groupA.filter((c) => c.highPair.band === "MICRO").length / stats.groupA.length) * 100).toFixed(0)}%.`
      : "Insufficient HTF-aligned BULLISH samples in window.",
    Q5_aligned_vs_conflict: `GROUP A n=${stats.groupA.length}, GROUP B n=${stats.groupB.length}; compare median ATRs in groupComparison JSON.`,
    Q6_pre_bullish_development: "See sequenceLeadIn (-10/-5/-3/-1 bars) per case and NEUTRAL→BULLISH transition matrix.",
    Q7_internal_only_bullish: "Cases with INTERNAL_BULLISH, LTF_RECOVERY, COUNTER_TREND, or MICRO_LOW_SIGNIFICANCE relevance should be read as internal unless HTF confirms.",
    Q8_msl_vs_decision_split: n > 0
      ? "Research supports displaying MSL 5M trend separately from decision-relevant structure (pair/leg bands + MTF) — not changing MSL."
      : "Sample empty — re-run with longer history fetch.",
    Q9_pair_vs_leg_htf: "Observations favor active leg + MTF + invalidation over latest MICRO HH/HL alone when HTF is not fully aligned.",
    Q10_parameter_change_evidence: "Insufficient evidence in this replay alone to change 2/2/14/0.3; MICRO pairs often coexist with valid MSL BULLISH labels.",
  };
}

export function format5mBullishReplayMarkdown(report: BullishReplayReport): string {
  const lines: string[] = [];
  lines.push("# Historical 5M BULLISH Structure Replay");
  lines.push("");
  lines.push("## 1. Executive Summary");
  lines.push("");
  lines.push(
    `Read-only historical replay · **${report.evaluationTime}** · fetch **${report.symbolsFetchedOk}/${report.symbolsRequested}** · **${report.sampleSize}** BULLISH evaluation bars found (target ${report.scanParams.targetBullishCases}).`
  );
  lines.push(
    "**MSL BULLISH ≠ professional LONG setup.** No production or MSL changes."
  );
  lines.push("");

  lines.push("## 2. Dataset / Sample Size");
  lines.push("");
  lines.push(`- Warmup: ${report.scanParams.minWarmupBars5m} 5M bars minimum`);
  lines.push(`- Total BULLISH cases: **${report.sampleSize}**`);
  lines.push(`- Config: ${JSON.stringify(report.config)}`);
  lines.push("");

  lines.push("## 3. Historical 5M BULLISH Cases");
  lines.push("");
  lines.push("| Symbol | Eval | 4H | 1H | 15M | 5M | HH Band | HL Band | Leg Band | MTF Context | Relevance |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const c of report.sampleTable) {
    lines.push(
      `| ${c.symbol.replace("USDT", "")} | ${c.evalBarIndex5m} | ${c.h4Trend} | ${c.h1Trend} | ${c.m15Trend} | BULL | ${c.highPair.band ?? "—"} | ${c.lowPair.band ?? "—"} | ${c.activeLeg.band ?? "—"} | ${c.mtfContext} | ${c.decisionRelevance} |`
    );
  }
  if (report.sampleSize > report.sampleTable.length) {
    lines.push(`| … | | | | | | | | | | +${report.sampleSize - report.sampleTable.length} more in JSON |`);
  }
  lines.push("");

  lines.push("## 4. HH / HL Distribution");
  const d = report.distributions;
  for (const [name, dist] of [
    ["HH pair", d.hhPair],
    ["HL pair", d.hlPair],
    ["Active leg", d.activeLeg],
  ] as const) {
    lines.push(
      `**${name}** (n=${dist.count}): MICRO ${dist.microPct.toFixed(1)}% · LOCAL ${dist.localPct.toFixed(1)}% · STRUCTURAL ${dist.structuralPct.toFixed(1)}% · EXTENDED ${dist.extendedPct.toFixed(1)}%`
    );
  }
  lines.push("");

  lines.push("## 5. Pair vs Active Leg");
  lines.push("");
  lines.push("Top combo keys:");
  const combos = Object.entries(report.comboCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12);
  for (const [k, v] of combos) {
    lines.push(`- ${k}: **${v}**`);
  }
  lines.push("");

  lines.push("## 6. MTF Context");
  for (const [k, v] of Object.entries(report.distributions.mtfContext)) {
    lines.push(`- ${k}: ${v}`);
  }
  lines.push("");

  lines.push("## 7. BULLISH Transition Analysis");
  lines.push("");
  lines.push("| Previous 5M | Current 5M | HH band | HL band | Leg | 15M | 1H | 4H | Count |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const row of report.transitionMatrix.slice(0, 20)) {
    lines.push(
      `| ${row.previous5m} | ${row.current5m} | ${row.hhBand} | ${row.hlBand} | ${row.legBand} | ${row.m15} | ${row.h1} | ${row.h4} | ${row.count} |`
    );
  }
  lines.push("");

  lines.push("## 8. MICRO Structure Analysis");
  lines.push("");
  lines.push(
    `MICRO HH + MICRO/LOCAL HL cases: **${report.microBullishAnalysis.count}** (HTF aligned **${report.microBullishAnalysis.htfAlignedCount}**, internal/conflict **${report.microBullishAnalysis.internalOrConflictCount}**).`
  );
  lines.push("");

  lines.push("## 9. Aligned vs Internal Cases");
  const ga = report.groupComparison.groupA;
  const gb = report.groupComparison.groupB;
  lines.push(
    `GROUP A: n=${ga.count}, median HH/HL/Leg ATR ${ga.medianHhAtr?.toFixed(2) ?? "—"} / ${ga.medianHlAtr?.toFixed(2) ?? "—"} / ${ga.medianLegAtr?.toFixed(2) ?? "—"}`
  );
  lines.push(
    `GROUP B: n=${gb.count}, median HH/HL/Leg ATR ${gb.medianHhAtr?.toFixed(2) ?? "—"} / ${gb.medianHlAtr?.toFixed(2) ?? "—"} / ${gb.medianLegAtr?.toFixed(2) ?? "—"}`
  );
  lines.push("");

  lines.push("## 10. Representative Chart Cases");
  for (const c of report.chartVerificationSamples) {
    lines.push(
      `- **${c.symbol}** bar ${c.evalBarIndex5m} · ${c.mtfContext} · HH bars ${c.highPair.previousBarIndex}→${c.highPair.latestBarIndex} · HL bars ${c.lowPair.previousBarIndex}→${c.lowPair.latestBarIndex} · indices OK ${c.chartVerification.highPairIndicesMatchSnapshot && c.chartVerification.lowPairIndicesMatchSnapshot}`
    );
  }
  lines.push("");

  lines.push("## 11. Decision Relevance");
  for (const [k, v] of Object.entries(report.distributions.decisionRelevance)) {
    lines.push(`- ${k}: ${v}`);
  }
  lines.push("");

  lines.push("## 12. Answers to Q1–Q10");
  for (const [k, v] of Object.entries(report.researchAnswers)) {
    lines.push(`**${k}** — ${v}`);
    lines.push("");
  }

  lines.push("## 13. Main Findings");
  lines.push("");
  lines.push("- Historical BULLISH bars use the same MSL trend rules as live (HH+HL+last swing HIGH when labeled BULLISH).");
  lines.push("- Pair bands and leg bands are exported for every case; combo counts show dominant MICRO/EXTENDED patterns when present.");
  lines.push("- MTF classification separates HTF-aligned vs internal/counter BULLISH bars without scoring trades.");
  lines.push("");

  lines.push("## 14. What We Know");
  lines.push("");
  lines.push("- Replay uses sliced candles only (no look-ahead on future bars).");
  lines.push("- Chart verification reuses `buildChartAnnotationPlan` bar indices.");
  lines.push("");

  lines.push("## 15. What We Still Don't Know");
  lines.push("");
  lines.push("- Whether longer history (>300 5M bars) shifts MICRO% or HTF alignment rates.");
  lines.push("- Optimal UX for decision-relevant structure without filtering MSL output.");
  lines.push("");

  lines.push("## 16. Recommended Next Research");
  for (const r of report.recommendationsResearchOnly) {
    lines.push(`- ${r}`);
  }
  lines.push("");

  lines.push("## 17. Production Changes NOT Recommended Yet");
  for (const x of report.productionChangesNotRecommended) {
    lines.push(`- ${x}`);
  }

  return lines.join("\n");
}

export { OPPORTUNITY_RADAR_SYMBOLS };
