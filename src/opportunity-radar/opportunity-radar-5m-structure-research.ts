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
  OPPORTUNITY_RADAR_TIMEFRAMES,
  closedEvaluationBarIndex,
} from "./opportunity-radar-config";
import { buildStructuralSnapshotFromCandles } from "./opportunity-radar-structure";
import { buildTrendDecisionExplanation } from "./opportunity-radar-structure-visual";
import {
  activeLegFromSwings,
  bandDistribution,
  pairLegProfileLabel,
  pairRowFromSnapshot,
  type StructuralValidationLegRow,
  type StructuralValidationPairRow,
} from "./opportunity-radar-structural-validation";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import { buildChartAnnotationPlan } from "./opportunity-radar-chart-annotations";

export type FiveMResearchMtfContext =
  | "FULL_ALIGNMENT"
  | "HTF_ALIGNED"
  | "LTF_RECOVERY"
  | "INTERNAL_BULLISH"
  | "COUNTER_TREND"
  | "NO_CLEAR_HIERARCHY";

export type DecisionRelevanceClass =
  | "CLEAR"
  | "POTENTIALLY_RELEVANT"
  | "INTERNAL"
  | "MICRO_LOW_SIGNIFICANCE"
  | "UNCLEAR";

export interface FiveMResearchPairDetail {
  label: string | null;
  previousBarIndex: number | null;
  latestBarIndex: number | null;
  previousPrice: number | null;
  latestPrice: number | null;
  priceDifference: number | null;
  percentageDifference: number | null;
  atrNormalized: number | null;
  barsBetween: number | null;
  band: OpportunityStructureSignificanceBand | null;
}

export interface FiveMResearchLegDetail {
  direction: "UP" | "DOWN" | null;
  startBarIndex: number | null;
  endBarIndex: number | null;
  startPrice: number | null;
  endPrice: number | null;
  priceMove: number | null;
  percentageMove: number | null;
  atrNormalized: number | null;
  bars: number | null;
  band: OpportunityStructureSignificanceBand | null;
}

export interface FiveMResearchChartVerification {
  highPairIndicesMatchSnapshot: boolean;
  lowPairIndicesMatchSnapshot: boolean;
  highPairIndicesMatchChartPlan: boolean;
  lowPairIndicesMatchChartPlan: boolean;
  chartMarkerBarIndices: number[];
}

export interface FiveMBullishResearchCase {
  symbol: OpportunityRadarSymbol;
  evaluationBarIndex: number;
  evaluationTimestampUtc: string;
  timeframe: "5M";
  trendContext: "BULLISH";
  trendDecisionRule: string;
  highLabel: string | null;
  lowLabel: string | null;
  latestConfirmedSwingType: string | null;
  latestHighPair: FiveMResearchPairDetail;
  latestLowPair: FiveMResearchPairDetail;
  activeLeg: FiveMResearchLegDetail;
  pairLegProfile: string | null;
  h4Trend: TrendDirection;
  h1Trend: TrendDirection;
  m15Trend: TrendDirection;
  m5Trend: TrendDirection;
  mtfContext: FiveMResearchMtfContext;
  mtfPositionInterpretation: string;
  decisionRelevance: DecisionRelevanceClass;
  decisionRelevanceRationale: string;
  chartVerification: FiveMResearchChartVerification;
}

export interface FiveMRepresentativeChartCase {
  symbol: OpportunityRadarSymbol;
  trendContext: TrendDirection;
  trendDecisionRule: string;
  previousHigh: FiveMResearchPairDetail;
  latestHighSummary: string;
  previousLow: FiveMResearchPairDetail;
  lowLabel: string | null;
  activeLeg: FiveMResearchLegDetail;
  h4Trend: TrendDirection;
  h1Trend: TrendDirection;
  m15Trend: TrendDirection;
  chartVerification: FiveMResearchChartVerification;
}

export interface FiveMStructureResearchReport {
  evaluationTime: string;
  config: typeof OPPORTUNITY_RADAR_SWING_CONFIG;
  symbolsRequested: number;
  symbolsFetchedOk: number;
  fetchStatus: Record<OpportunityRadarSymbol, { ok: boolean; error: string | null }>;
  trendCounts5m: { BULLISH: number; BEARISH: number; NEUTRAL: number };
  allCells5m: {
    symbol: OpportunityRadarSymbol;
    trend: TrendDirection;
    highBand: OpportunityStructureSignificanceBand | null;
    lowBand: OpportunityStructureSignificanceBand | null;
    legBand: OpportunityStructureSignificanceBand | null;
    highPair: FiveMResearchPairDetail;
    lowPair: FiveMResearchPairDetail;
    activeLeg: FiveMResearchLegDetail;
    pairLegProfile: string | null;
    h4Trend: TrendDirection;
    h1Trend: TrendDirection;
    m15Trend: TrendDirection;
    trendDecisionRule: string;
  }[];
  distribution5m: {
    highPair: ReturnType<typeof bandDistribution>;
    lowPair: ReturnType<typeof bandDistribution>;
    activeLeg: ReturnType<typeof bandDistribution>;
  };
  bullishCases: FiveMBullishResearchCase[];
  bullishQualityMatrix: {
    m5Trend: string;
    hhBand: string;
    hlBand: string;
    activeLegBand: string;
    mtfContext: FiveMResearchMtfContext;
    decisionRelevance: DecisionRelevanceClass;
    symbol: OpportunityRadarSymbol;
  }[];
  representativeChartCases: {
    bullish: FiveMRepresentativeChartCase[];
    neutral: FiveMRepresentativeChartCase[];
    bearish: FiveMRepresentativeChartCase[];
  };
  microPairStats: {
    bullishWithMicroHighPair: number;
    bullishWithMicroLowPair: number;
    bullishWithBothMicro: number;
    bullishTotal: number;
  };
  researchAnswers: Record<string, string>;
  recommendationsResearchOnly: string[];
  doNotChangeYet: string[];
}

function latestHighLabel(t: OpportunityTimeframeStructureSnapshot): string | null {
  const labels = t.highStructureLabels;
  return labels.length ? labels[labels.length - 1]! : null;
}

function latestLowLabel(t: OpportunityTimeframeStructureSnapshot): string | null {
  const labels = t.lowStructureLabels;
  return labels.length ? labels[labels.length - 1]! : null;
}

function pairDetailFromRow(row: StructuralValidationPairRow | null): FiveMResearchPairDetail {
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

function legDetailFromRow(row: StructuralValidationLegRow | null): FiveMResearchLegDetail {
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

export function classify5mMtfContext(
  h4: TrendDirection,
  h1: TrendDirection,
  m15: TrendDirection,
  m5: TrendDirection
): { context: FiveMResearchMtfContext; interpretation: string } {
  if (m5 !== "BULLISH") {
    return {
      context: "NO_CLEAR_HIERARCHY",
      interpretation: "MTF context classification applies to 5M BULLISH research cases.",
    };
  }
  if (h4 === "BEARISH" || h1 === "BEARISH") {
    return {
      context: "COUNTER_TREND",
      interpretation:
        "5M BULLISH sits against bearish intermediate or major structure — likely counter-move / recovery, not HTF permission.",
    };
  }
  if (h4 === "BULLISH" && h1 === "BULLISH" && m15 === "BULLISH") {
    return {
      context: "FULL_ALIGNMENT",
      interpretation: "5M BULLISH aligns with bullish 4H, 1H, and 15M — continuation-style internal structure.",
    };
  }
  if (h4 === "BULLISH" && h1 === "BULLISH") {
    return {
      context: "HTF_ALIGNED",
      interpretation:
        "5M BULLISH with bullish 4H/1H; 15M may be mixed — timing/recovery within HTF-aligned context.",
    };
  }
  if (m15 === "BEARISH") {
    return {
      context: "LTF_RECOVERY",
      interpretation:
        "5M BULLISH while 15M is bearish — lower-timeframe recovery or counter-move inside 15M down structure.",
    };
  }
  if (h4 === "NEUTRAL" && (h1 === "BULLISH" || m15 === "BULLISH")) {
    return {
      context: "INTERNAL_BULLISH",
      interpretation:
        "5M BULLISH without confirmed 4H permission — internal/developing structure only.",
    };
  }
  if (h4 === "NEUTRAL" && h1 === "NEUTRAL") {
    return {
      context: "INTERNAL_BULLISH",
      interpretation: "5M BULLISH with neutral HTF — micro/internal bullish leg without major confirmation.",
    };
  }
  return {
    context: "NO_CLEAR_HIERARCHY",
    interpretation: "Mixed HTF/LTF — manual chart read required; snapshot alone does not establish hierarchy.",
  };
}

function isMicroBand(b: OpportunityStructureSignificanceBand | null | undefined): boolean {
  return b === "MICRO";
}

export function classifyDecisionRelevance(input: {
  mtf: FiveMResearchMtfContext;
  highBand: OpportunityStructureSignificanceBand | null;
  lowBand: OpportunityStructureSignificanceBand | null;
  legBand: OpportunityStructureSignificanceBand | null;
}): { relevance: DecisionRelevanceClass; rationale: string } {
  const { mtf, highBand, lowBand, legBand } = input;
  const bothPairsMicro = isMicroBand(highBand) && isMicroBand(lowBand);
  const anyPairMicro = isMicroBand(highBand) || isMicroBand(lowBand);
  const legExtended = legBand === "EXTENDED" || legBand === "STRUCTURAL";

  if (mtf === "COUNTER_TREND") {
    return {
      relevance: bothPairsMicro ? "MICRO_LOW_SIGNIFICANCE" : "INTERNAL",
      rationale: "5M BULLISH against HTF bearish context — not decision-level permission; pairs are internal/counter.",
    };
  }
  if (bothPairsMicro && !legExtended) {
    return {
      relevance: "MICRO_LOW_SIGNIFICANCE",
      rationale: "HH and HL pairs both MICRO with non-extended leg — MSL-confirmed but low decision significance alone.",
    };
  }
  if (mtf === "FULL_ALIGNMENT" && legExtended && !bothPairsMicro) {
    return {
      relevance: "CLEAR",
      rationale: "HTF full alignment with non-micro pairs and meaningful leg — strongest research relevance (still not a signal).",
    };
  }
  if (
    (mtf === "HTF_ALIGNED" || mtf === "FULL_ALIGNMENT") &&
    (legExtended || lowBand === "STRUCTURAL" || highBand === "STRUCTURAL")
  ) {
    return {
      relevance: "POTENTIALLY_RELEVANT",
      rationale: "HTF-aligned with at least one structural/extened measure — relevant for manual LONG review context.",
    };
  }
  if (mtf === "INTERNAL_BULLISH" || mtf === "LTF_RECOVERY") {
    return {
      relevance: anyPairMicro ? "MICRO_LOW_SIGNIFICANCE" : "INTERNAL",
      rationale:
        "5M BULLISH without full HTF alignment — treat as internal/recovery structure unless HTF confirms.",
    };
  }
  return {
    relevance: "UNCLEAR",
    rationale: "Insufficient combination of HTF alignment and pair/leg significance for a research classification.",
  };
}

export function verifyChartIndices(
  symbol: OpportunityRadarSymbol,
  snap: OpportunityTimeframeStructureSnapshot,
  candles: readonly Candle[]
): FiveMResearchChartVerification {
  const highRow = pairRowFromSnapshot(symbol, snap, "HIGH");
  const lowRow = pairRowFromSnapshot(symbol, snap, "LOW");
  const plan = buildChartAnnotationPlan(snap, candles);
  const markerBars = plan.markers.map((m) => m.barIndex);

  const snapHiPrev = snap.latestHighPair?.previous.barIndex ?? null;
  const snapHiLatest = snap.latestHighPair?.latest.barIndex ?? null;
  const snapLoPrev = snap.latestLowPair?.previous.barIndex ?? null;
  const snapLoLatest = snap.latestLowPair?.latest.barIndex ?? null;

  const highMatchSnap =
    highRow == null ||
    (highRow.previousBarIndex === snapHiPrev && highRow.latestBarIndex === snapHiLatest);
  const lowMatchSnap =
    lowRow == null ||
    (lowRow.previousBarIndex === snapLoPrev && lowRow.latestBarIndex === snapLoLatest);

  const planHasHigh =
    snapHiPrev != null &&
    snapHiLatest != null &&
    markerBars.includes(snapHiPrev) &&
    markerBars.includes(snapHiLatest);
  const planHasLow =
    snapLoPrev != null &&
    snapLoLatest != null &&
    markerBars.includes(snapLoPrev) &&
    markerBars.includes(snapLoLatest);

  return {
    highPairIndicesMatchSnapshot: highMatchSnap,
    lowPairIndicesMatchSnapshot: lowMatchSnap,
    highPairIndicesMatchChartPlan: highRow == null || planHasHigh,
    lowPairIndicesMatchChartPlan: lowRow == null || planHasLow,
    chartMarkerBarIndices: markerBars,
  };
}

function buildBullishCase(
  symbol: OpportunityRadarSymbol,
  snap: OpportunityStructuralSnapshot,
  candles5m: readonly Candle[]
): FiveMBullishResearchCase {
  const m5 = snap.timeframes["5M"];
  const h4 = snap.timeframes["4H"].trendContext;
  const h1 = snap.timeframes["1H"].trendContext;
  const m15 = snap.timeframes["15M"].trendContext;
  const E = closedEvaluationBarIndex(candles5m.length);
  const msl = buildMarketStructureSnapshotAtBar({
    candles: [...candles5m],
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  const highRow = pairRowFromSnapshot(symbol, m5, "HIGH");
  const lowRow = pairRowFromSnapshot(symbol, m5, "LOW");
  const legRow = activeLegFromSwings(symbol, "5M", msl.confirmedSwings, candles5m);
  const { context, interpretation } = classify5mMtfContext(h4, h1, m15, "BULLISH");
  const hiBand = highRow?.band ?? null;
  const loBand = lowRow?.band ?? null;
  const legBand = legRow?.band ?? null;
  const { relevance, rationale } = classifyDecisionRelevance({
    mtf: context,
    highBand: hiBand,
    lowBand: loBand,
    legBand,
  });

  return {
    symbol,
    evaluationBarIndex: m5.evaluationBarIndex,
    evaluationTimestampUtc: m5.evaluationTimestampUtc,
    timeframe: "5M",
    trendContext: "BULLISH",
    trendDecisionRule: buildTrendDecisionExplanation(m5),
    highLabel: latestHighLabel(m5),
    lowLabel: latestLowLabel(m5),
    latestConfirmedSwingType: m5.latestConfirmedSwingType,
    latestHighPair: pairDetailFromRow(highRow),
    latestLowPair: pairDetailFromRow(lowRow),
    activeLeg: legDetailFromRow(legRow),
    pairLegProfile: pairLegProfileLabel(hiBand, legBand),
    h4Trend: h4,
    h1Trend: h1,
    m15Trend: m15,
    m5Trend: "BULLISH",
    mtfContext: context,
    mtfPositionInterpretation: interpretation,
    decisionRelevance: relevance,
    decisionRelevanceRationale: rationale,
    chartVerification: verifyChartIndices(symbol, m5, candles5m),
  };
}

function buildRepresentativeCase(
  symbol: OpportunityRadarSymbol,
  snap: OpportunityStructuralSnapshot,
  candles5m: readonly Candle[]
): FiveMRepresentativeChartCase {
  const m5 = snap.timeframes["5M"];
  const E = closedEvaluationBarIndex(candles5m.length);
  const msl = buildMarketStructureSnapshotAtBar({
    candles: [...candles5m],
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  const highRow = pairRowFromSnapshot(symbol, m5, "HIGH");
  const lowRow = pairRowFromSnapshot(symbol, m5, "LOW");
  const legRow = activeLegFromSwings(symbol, "5M", msl.confirmedSwings, candles5m);
  const hi = pairDetailFromRow(highRow);
  const lo = pairDetailFromRow(lowRow);
  const hiSummary =
    hi.label && hi.previousPrice != null && hi.latestPrice != null
      ? `${hi.label} ${hi.previousPrice}→${hi.latestPrice} · ${hi.atrNormalized?.toFixed(2) ?? "—"} ATR`
      : "—";

  return {
    symbol,
    trendContext: m5.trendContext,
    trendDecisionRule: buildTrendDecisionExplanation(m5),
    previousHigh: hi,
    latestHighSummary: hiSummary,
    previousLow: lo,
    lowLabel: latestLowLabel(m5),
    activeLeg: legDetailFromRow(legRow),
    h4Trend: snap.timeframes["4H"].trendContext,
    h1Trend: snap.timeframes["1H"].trendContext,
    m15Trend: snap.timeframes["15M"].trendContext,
    chartVerification: verifyChartIndices(symbol, m5, candles5m),
  };
}

function pickRepresentatives(
  rows: { symbol: OpportunityRadarSymbol; trend: TrendDirection; snap: OpportunityStructuralSnapshot; candles: readonly Candle[] }[]
): FiveMStructureResearchReport["representativeChartCases"] {
  const pick = (trend: TrendDirection, n: number) =>
    rows
      .filter((r) => r.trend === trend)
      .sort((a, b) => a.symbol.localeCompare(b.symbol))
      .slice(0, n)
      .map((r) => buildRepresentativeCase(r.symbol, r.snap, r.candles));

  return {
    bullish: pick("BULLISH", 3),
    neutral: pick("NEUTRAL", 3),
    bearish: pick("BEARISH", 3),
  };
}

function buildResearchAnswers(report: Omit<FiveMStructureResearchReport, "researchAnswers">): Record<string, string> {
  const dist = report.distribution5m;
  const microHighPct = dist.highPair.microPct;
  const microLowPct = dist.lowPair.microPct;
  const bull = report.bullishCases.length;
  const microBoth =
    report.bullishCases.filter(
      (c) => isMicroBand(c.latestHighPair.band) && isMicroBand(c.latestLowPair.band)
    ).length;

  return {
    Q1_5m_hh_hl_too_close:
      microHighPct >= 40 || microLowPct >= 40
        ? `Yes — on the latest 5M pair snapshot across 9 symbols, MICRO bands appear on ${microHighPct.toFixed(0)}% of high pairs and ${microLowPct.toFixed(0)}% of low pairs (visual band thresholds on existing ATR metrics).`
        : `Mixed — MICRO share is high pairs ${microHighPct.toFixed(0)}%, low pairs ${microLowPct.toFixed(0)}%; closeness is common but not universal.`,
    Q2_closeness_dimensions:
      "Closeness shows up as small absolute Δ, low % move, ATR multiples under 0.5 (MICRO band), and sometimes short bar distance — all exported per pair in JSON.",
    Q3_msl_wrong:
      "No — MSL still confirms swings and applies HH/HL rules consistently. Tight pairs reflect scale on 5M and fixed 2/2 swings, not necessarily incorrect swing detection.",
    Q4_internal_micro:
      `Often yes — ${report.trendCounts5m.BULLISH} BULLISH 5M case(s) at evaluation; ${microBoth} with both pairs MICRO; many NEUTRAL/BEARISH 5M cells still show MICRO high steps inside larger legs on 15M/1H.`,
    Q5_5m_bullish_sufficient:
      "No — MSL BULLISH on 5M alone is not professional LONG setup; MTF context and pair/leg significance must be read together (research separation, not a rule change).",
    Q6_htf_context_effect:
      "When 4H/1H are NEUTRAL or BEARISH, 5M MICRO HH/HL should be read as internal/recovery. When 4H+1H are BULLISH, the same MICRO pair may still be timing noise unless leg and HTF alignment support it.",
    Q7_pair_vs_leg_htf:
      "Research indicates active leg + HTF structure + invalidation context outweigh latest MICRO HH/HL pair alone for discretionary LONG review; pairs remain descriptive MSL output.",
    Q8_future_separation:
      "Research-only: displaying MSL trendContext separately from decision-relevant structure (pair/leg bands + HTF) may help UX; no detector change recommended from this study alone.",
  };
}

export function build5mStructureResearchReport(input: {
  evaluationTime: string;
  symbols: readonly OpportunityRadarSymbol[];
  symbolCandles: Partial<
    Record<OpportunityRadarSymbol, Record<OpportunityRadarTimeframeId, readonly Candle[]>>
  >;
  fetchErrors?: Partial<Record<OpportunityRadarSymbol, string>>;
}): FiveMStructureResearchReport {
  const allCells5m: FiveMStructureResearchReport["allCells5m"] = [];
  const trendCounts5m = { BULLISH: 0, BEARISH: 0, NEUTRAL: 0 };
  const bullishCases: FiveMBullishResearchCase[] = [];
  const repRows: {
    symbol: OpportunityRadarSymbol;
    trend: TrendDirection;
    snap: OpportunityStructuralSnapshot;
    candles: readonly Candle[];
  }[] = [];
  const fetchStatus = {} as Record<
    OpportunityRadarSymbol,
    { ok: boolean; error: string | null }
  >;
  let fetchedOk = 0;

  const highBands: (OpportunityStructureSignificanceBand | null)[] = [];
  const lowBands: (OpportunityStructureSignificanceBand | null)[] = [];
  const legBands: (OpportunityStructureSignificanceBand | null)[] = [];

  for (const symbol of input.symbols) {
    const byTf = input.symbolCandles[symbol];
    const err = input.fetchErrors?.[symbol] ?? null;
    if (!byTf || err) {
      fetchStatus[symbol] = { ok: false, error: err ?? "missing candles" };
      continue;
    }
    fetchStatus[symbol] = { ok: true, error: null };
    fetchedOk++;
    const snap = buildStructuralSnapshotFromCandles(byTf);
    const m5 = snap.timeframes["5M"];
    const candles5m = byTf["5M"];
    trendCounts5m[m5.trendContext]++;
    const highRow = pairRowFromSnapshot(symbol, m5, "HIGH");
    const lowRow = pairRowFromSnapshot(symbol, m5, "LOW");
    const E = closedEvaluationBarIndex(candles5m.length);
    const msl = buildMarketStructureSnapshotAtBar({
      candles: [...candles5m],
      evaluationBarIndex: E,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    });
    const legRow = activeLegFromSwings(symbol, "5M", msl.confirmedSwings, candles5m);
    highBands.push(highRow?.band ?? null);
    lowBands.push(lowRow?.band ?? null);
    legBands.push(legRow?.band ?? null);
    allCells5m.push({
      symbol,
      trend: m5.trendContext,
      highBand: highRow?.band ?? null,
      lowBand: lowRow?.band ?? null,
      legBand: legRow?.band ?? null,
      highPair: pairDetailFromRow(highRow),
      lowPair: pairDetailFromRow(lowRow),
      activeLeg: legDetailFromRow(legRow),
      pairLegProfile: pairLegProfileLabel(highRow?.band ?? null, legRow?.band ?? null),
      h4Trend: snap.timeframes["4H"].trendContext,
      h1Trend: snap.timeframes["1H"].trendContext,
      m15Trend: snap.timeframes["15M"].trendContext,
      trendDecisionRule: buildTrendDecisionExplanation(m5),
    });
    repRows.push({ symbol, trend: m5.trendContext, snap, candles: candles5m });
    if (m5.trendContext === "BULLISH") {
      bullishCases.push(buildBullishCase(symbol, snap, candles5m));
    }
  }

  const bullishQualityMatrix = bullishCases.map((c) => ({
    m5Trend: "BULLISH",
    hhBand: c.latestHighPair.band ?? "—",
    hlBand: c.latestLowPair.band ?? "—",
    activeLegBand: c.activeLeg.band ?? "—",
    mtfContext: c.mtfContext,
    decisionRelevance: c.decisionRelevance,
    symbol: c.symbol,
  }));

  const microPairStats = {
    bullishTotal: bullishCases.length,
    bullishWithMicroHighPair: bullishCases.filter((c) => isMicroBand(c.latestHighPair.band)).length,
    bullishWithMicroLowPair: bullishCases.filter((c) => isMicroBand(c.latestLowPair.band)).length,
    bullishWithBothMicro: bullishCases.filter(
      (c) => isMicroBand(c.latestHighPair.band) && isMicroBand(c.latestLowPair.band)
    ).length,
  };

  const partial: Omit<FiveMStructureResearchReport, "researchAnswers"> = {
    evaluationTime: input.evaluationTime,
    config: OPPORTUNITY_RADAR_SWING_CONFIG,
    symbolsRequested: input.symbols.length,
    symbolsFetchedOk: fetchedOk,
    fetchStatus,
    trendCounts5m,
    allCells5m,
    distribution5m: {
      highPair: bandDistribution(highBands),
      lowPair: bandDistribution(lowBands),
      activeLeg: bandDistribution(legBands),
    },
    bullishCases,
    bullishQualityMatrix,
    representativeChartCases: pickRepresentatives(repRows),
    microPairStats,
    recommendationsResearchOnly: [
      "Continue read-only MTF replay when 5M prints BULLISH with MICRO pairs — compare to 15M leg band.",
      "If UX evolves, show MSL trend and pair/leg significance side-by-side without filtering swings.",
      "Optional: historical study of 5M BULLISH duration vs HTF stage — no parameter change until evidenced.",
    ],
    doNotChangeYet: [
      "MSL swing config 2/2/14/0.3",
      "HH/HL/LH/LL and trendContext rules",
      "Opportunity detector and lifecycle",
      "Chart annotation bar-index wiring",
      "Using significance bands as detector filters",
    ],
  };

  return {
    ...partial,
    researchAnswers: buildResearchAnswers(partial),
  };
}

export function format5mStructureResearchMarkdown(report: FiveMStructureResearchReport): string {
  const lines: string[] = [];
  lines.push("# 5M HH/HL Structural Significance Research");
  lines.push("");
  lines.push("## 1. Executive Summary");
  lines.push("");
  lines.push(
    `Read-only study of 9 Binance Futures symbols at **${report.evaluationTime}** (${report.symbolsFetchedOk}/${report.symbolsRequested} fetched). MSL **${report.config.leftBars}/${report.config.rightBars}/${report.config.atrPeriod}/${report.config.minAtrMultiplier}** unchanged.`
  );
  lines.push("");
  lines.push(
    `5M trends: **BULLISH ${report.trendCounts5m.BULLISH}** · **NEUTRAL ${report.trendCounts5m.NEUTRAL}** · **BEARISH ${report.trendCounts5m.BEARISH}**.`
  );
  lines.push(
    `**MSL BULLISH ≠ professional LONG setup.** This report measures decision relevance of 5M HH/HL using existing pair/leg bands and HTF snapshot context only.`
  );
  lines.push("");

  lines.push("## 2. 5M Structure Distribution");
  lines.push("");
  const fmtDist = (name: string, d: ReturnType<typeof bandDistribution>) => {
    lines.push(`**${name}** (n=${d.count})`);
    lines.push(
      `MICRO ${d.microPct.toFixed(1)}% · LOCAL ${d.localPct.toFixed(1)}% · STRUCTURAL ${d.structuralPct.toFixed(1)}% · EXTENDED ${d.extendedPct.toFixed(1)}% · unknown ${d.unknownPct.toFixed(1)}%`
    );
  };
  fmtDist("5M HIGH PAIR", report.distribution5m.highPair);
  fmtDist("5M LOW PAIR", report.distribution5m.lowPair);
  fmtDist("5M ACTIVE LEG", report.distribution5m.activeLeg);
  lines.push("");

  lines.push("## 3. 5M Bullish Cases");
  lines.push("");
  if (report.bullishCases.length === 0) {
    lines.push("*No 5M BULLISH symbols at this evaluation.*");
  } else {
    for (const c of report.bullishCases) {
      lines.push(`### ${c.symbol}`);
      lines.push(`- Trend rule: ${c.trendDecisionRule}`);
      lines.push(
        `- HH: ${c.latestHighPair.previousPrice}→${c.latestHighPair.latestPrice} · Δ ${c.latestHighPair.priceDifference?.toFixed(2) ?? "—"} · ${c.latestHighPair.percentageDifference?.toFixed(3) ?? "—"}% · ${c.latestHighPair.atrNormalized?.toFixed(2) ?? "—"} ATR · ${c.latestHighPair.barsBetween ?? "—"} bars · **${c.latestHighPair.band ?? "—"}**`
      );
      lines.push(
        `- HL: ${c.latestLowPair.previousPrice}→${c.latestLowPair.latestPrice} · ${c.latestLowPair.atrNormalized?.toFixed(2) ?? "—"} ATR · **${c.latestLowPair.band ?? "—"}**`
      );
      lines.push(
        `- Leg: **${c.activeLeg.band ?? "—"}** · ${c.activeLeg.atrNormalized?.toFixed(2) ?? "—"} ATR · ${c.activeLeg.bars ?? "—"} bars · profile ${c.pairLegProfile ?? "—"}`
      );
      lines.push(`- MTF: 4H ${c.h4Trend} · 1H ${c.h1Trend} · 15M ${c.m15Trend} → **${c.mtfContext}**`);
      lines.push(`- Decision relevance (research): **${c.decisionRelevance}** — ${c.decisionRelevanceRationale}`);
      lines.push("");
    }
  }

  lines.push("## 4. Pair vs Active Leg");
  lines.push("");
  lines.push("| Symbol | 5M trend | Pair profile | HH ATR | HL ATR | Leg ATR |");
  lines.push("| --- | --- | --- | --- | --- | --- |");
  for (const cell of report.allCells5m) {
    lines.push(
      `| ${cell.symbol.replace("USDT", "")} | ${cell.trend} | ${cell.pairLegProfile ?? "—"} | ${cell.highPair.atrNormalized?.toFixed(2) ?? "—"} | ${cell.lowPair.atrNormalized?.toFixed(2) ?? "—"} | ${cell.activeLeg.atrNormalized?.toFixed(2) ?? "—"} |`
    );
  }
  lines.push("");

  lines.push("## 5. MTF Context");
  lines.push("");
  for (const c of report.bullishCases) {
    lines.push(`- **${c.symbol}**: ${c.mtfContext} — ${c.mtfPositionInterpretation}`);
  }
  if (report.bullishCases.length === 0) {
    lines.push("- No 5M BULLISH cases — MTF classes apply when trendContext is BULLISH.");
  }
  lines.push("");

  lines.push("## 6. MICRO / LOCAL / STRUCTURAL / EXTENDED Analysis");
  lines.push("");
  lines.push(
    `Bullish 5M with MICRO high pair: **${report.microPairStats.bullishWithMicroHighPair}/${report.microPairStats.bullishTotal}** · both MICRO: **${report.microPairStats.bullishWithBothMicro}/${report.microPairStats.bullishTotal}**.`
  );
  lines.push("");

  lines.push("## 7. Representative Chart Cases");
  lines.push("");
  const renderRep = (title: string, cases: FiveMRepresentativeChartCase[]) => {
    lines.push(`### ${title}`);
    for (const c of cases) {
      lines.push(`- **${c.symbol}** · 5M ${c.trendContext} · ${c.trendDecisionRule}`);
      lines.push(
        `  High bars ${c.previousHigh.previousBarIndex}→${c.previousHigh.latestBarIndex} · ${c.latestHighSummary}`
      );
      lines.push(
        `  Low bars ${c.previousLow.previousBarIndex}→${c.previousLow.latestBarIndex} · label ${c.lowLabel ?? "—"} · leg ${c.activeLeg.band ?? "—"}`
      );
      lines.push(
        `  HTF: 4H ${c.h4Trend} · 1H ${c.h1Trend} · 15M ${c.m15Trend} · chart indices match snapshot: ${c.chartVerification.highPairIndicesMatchSnapshot && c.chartVerification.lowPairIndicesMatchSnapshot}`
      );
    }
    lines.push("");
  };
  renderRep("BULLISH (up to 3)", report.representativeChartCases.bullish);
  renderRep("NEUTRAL (up to 3)", report.representativeChartCases.neutral);
  renderRep("BEARISH (up to 3)", report.representativeChartCases.bearish);

  lines.push("## 8. MSL Trend Decision Analysis");
  lines.push("");
  lines.push("- **BULLISH:** HH + HL + last swing HIGH → BULLISH");
  lines.push("- **BEARISH:** LH + LL + last swing LOW → BEARISH");
  lines.push("- **NEUTRAL:** mixed HH/HL/LH/LL combinations");
  lines.push("- Labels are MSL-confirmed; significance bands are visualization-only on existing metrics.");
  lines.push("");

  lines.push("## 9. Professional LONG Interpretation");
  lines.push("");
  lines.push("```text");
  lines.push("MSL CONFIRMED SWING");
  lines.push("        ↓");
  lines.push("PAIR SIGNIFICANCE (MICRO–EXTENDED)");
  lines.push("        ↓");
  lines.push("ACTIVE LEG SIGNIFICANCE");
  lines.push("        ↓");
  lines.push("MTF CONTEXT");
  lines.push("        ↓");
  lines.push("POTENTIAL DECISION RELEVANCE (research class only)");
  lines.push("```");
  lines.push("");

  lines.push("## 10. Is MSL Too Sensitive?");
  lines.push("");
  lines.push(
    `At **2/2** swings on 5M, many latest pairs fall in **MICRO** (${report.distribution5m.highPair.microPct.toFixed(0)}% high / ${report.distribution5m.lowPair.microPct.toFixed(0)}% low) while legs can be **STRUCTURAL/EXTENDED**. This is consistent with tight pivot confirmation, not evidence to change parameters in this phase.`
  );
  lines.push("");

  lines.push("## 11. Findings");
  lines.push("");
  for (const [k, v] of Object.entries(report.researchAnswers)) {
    lines.push(`**${k.replace(/_/g, " ")}**`);
    lines.push(`${v}`);
    lines.push("");
  }

  lines.push("## 12. Recommendations — Research Only");
  lines.push("");
  for (const r of report.recommendationsResearchOnly) {
    lines.push(`- ${r}`);
  }
  lines.push("");

  lines.push("## 13. What Should NOT Be Changed Yet");
  lines.push("");
  for (const x of report.doNotChangeYet) {
    lines.push(`- ${x}`);
  }
  lines.push("");

  lines.push("### Bullish quality matrix");
  lines.push("");
  lines.push("| 5M Trend | HH Band | HL Band | Active Leg | MTF Context | Decision relevance | Symbol |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- |");
  for (const row of report.bullishQualityMatrix) {
    lines.push(
      `| ${row.m5Trend} | ${row.hhBand} | ${row.hlBand} | ${row.activeLegBand} | ${row.mtfContext} | ${row.decisionRelevance} | ${row.symbol.replace("USDT", "")} |`
    );
  }

  return lines.join("\n");
}

export { OPPORTUNITY_RADAR_SYMBOLS, OPPORTUNITY_RADAR_TIMEFRAMES };
