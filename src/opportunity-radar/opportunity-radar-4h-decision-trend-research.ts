/**
 * READ-ONLY: 4H Professional Decision Trend research (not wired to production).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Candle } from "../wave/types";
import type { TrendDirection } from "../wave/types";
import { BinanceFuturesOhlcvProvider } from "../providers/binance-ohlcv";
import type {
  OpportunityRadarSymbol,
  OpportunityStructureSignificanceBand,
} from "./opportunity-radar-types";
import { buildTimeframeStructureSnapshot } from "./opportunity-radar-structure";
import {
  OPPORTUNITY_RADAR_SWING_CONFIG,
  OPPORTUNITY_RADAR_SYMBOLS,
  closedEvaluationBarIndex,
} from "./opportunity-radar-config";
import { fetchOpportunityRadarCandles } from "./opportunity-radar-evaluator";
import { buildTrendDecisionExplanation } from "./opportunity-radar-structure-visual";
import { describeLocationForSnapshot } from "./opportunity-radar-location";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import {
  activeLegFromSwings,
  bandDistribution,
  pairLegProfileLabel,
  pairRowFromSnapshot,
} from "./opportunity-radar-structural-validation";
import { computeAtrSeries } from "../wave/swing-detector";
import {
  classify4hLongContextV1,
  computeVisibleBearishStructure4h,
} from "./opportunity-radar-4h-long-context";

export const DECISION_TREND_RESEARCH_RULE_ID = "OR_4H_PROFESSIONAL_DECISION_TREND_RESEARCH_V1" as const;

export interface ProfessionalDecisionTrendResult {
  ruleId: typeof DECISION_TREND_RESEARCH_RULE_ID;
  mslTrend: TrendDirection;
  decisionTrend: TrendDirection;
  alignedWithMsl: boolean;
  professionalLongContext: "SUPPORTIVE" | "CAUTION" | "NOT_SUPPORTIVE";
  reason: string;
  appliedRule: string;
}

export interface FourHDecisionTrendSymbolRow {
  symbol: OpportunityRadarSymbol;
  fetchOk: boolean;
  evaluationBarIndex: number;
  evaluationClose: number;
  mslTrend: TrendDirection;
  mslExplanation: string;
  decision: ProfessionalDecisionTrendResult;
  highPairBand: OpportunityStructureSignificanceBand | null;
  lowPairBand: OpportunityStructureSignificanceBand | null;
  legBand: OpportunityStructureSignificanceBand | null;
  legDirection: "UP" | "DOWN" | null;
  pairLegProfile: string | null;
  highPairAtr: number | null;
  lowPairAtr: number | null;
  legAtr: number | null;
  pairToLegAtrRatioMax: number | null;
  locationClassification: string | null;
  windowHigh: number;
  windowLow: number;
  visibleRangePosition: number | null;
  dropFromWindowHighAtr: number | null;
  visibleBearishStructure: boolean;
  mslBullishVisibleBearishMismatch: boolean;
}

export interface FourHDecisionTrendResearchReport {
  evaluationTimeUtc: string;
  config: typeof OPPORTUNITY_RADAR_SWING_CONFIG;
  ruleId: typeof DECISION_TREND_RESEARCH_RULE_ID;
  symbolsRequested: number;
  symbolsFetchedOk: number;
  rows: FourHDecisionTrendSymbolRow[];
  researchAnswers: {
    q1_mslBullishVisibleBearishCount: number;
    q1_mslBullishVisibleBearishSymbols: OpportunityRadarSymbol[];
    q2_bullishHighPairBands: ReturnType<typeof bandDistribution>;
    q2_bullishLowPairBands: ReturnType<typeof bandDistribution>;
    q3_pairVsLegRatioAggregate: {
      count: number;
      medianRatio: number | null;
      maxRatio: number | null;
    };
    q4_microPairsExtendedLeg: {
      count: number;
      legDown: number;
      legUp: number;
      symbols: OpportunityRadarSymbol[];
    };
    q5_professionalLongSupport: {
      mslBullishCount: number;
      decisionAlsoBullish: number;
      decisionNeutral: number;
      decisionBearish: number;
      supportiveContext: number;
      notSupportive: number;
    };
  };
  recommendationsResearchOnly: string[];
  doNotChangeYet: string[];
}

function visibleRangePosition(
  close: number,
  low: number,
  high: number
): number | null {
  if (high <= low) {
    return null;
  }
  return (close - low) / (high - low);
}

function dropFromHighAtr(
  close: number,
  windowHigh: number,
  candles: readonly Candle[],
  barIndex: number
): number | null {
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const atrAt = atr[barIndex] ?? null;
  if (atrAt == null || atrAt <= 0) {
    return null;
  }
  return (windowHigh - close) / atrAt;
}

/**
 * Research-only decision trend (does NOT replace detectTrend / trendContext).
 */
export function classifyProfessionalDecisionTrend4h(input: {
  mslTrend: TrendDirection;
  highPairBand: OpportunityStructureSignificanceBand | null;
  lowPairBand: OpportunityStructureSignificanceBand | null;
  legBand: OpportunityStructureSignificanceBand | null;
  legDirection: "UP" | "DOWN" | null;
  locationClassification: string | null;
  visibleBearishStructure: boolean;
}): ProfessionalDecisionTrendResult {
  const r = classify4hLongContextV1(input);
  const professionalLongContext: ProfessionalDecisionTrendResult["professionalLongContext"] =
    r.label === "SUPPORTIVE"
      ? "SUPPORTIVE"
      : r.label === "NOT_SUPPORTIVE"
        ? "NOT_SUPPORTIVE"
        : "CAUTION";
  return {
    ruleId: DECISION_TREND_RESEARCH_RULE_ID,
    mslTrend: input.mslTrend,
    decisionTrend: r.decisionTrend,
    alignedWithMsl: r.alignedWithMsl,
    professionalLongContext,
    reason: r.reason,
    appliedRule: r.appliedRule,
  };
}

function buildSymbolRow(
  symbol: OpportunityRadarSymbol,
  candles4h: readonly Candle[]
): FourHDecisionTrendSymbolRow {
  const E = closedEvaluationBarIndex(candles4h.length);
  const snap = buildTimeframeStructureSnapshot("4H", candles4h);
  const msl = buildMarketStructureSnapshotAtBar({
    candles: [...candles4h],
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  const location = describeLocationForSnapshot(
    msl,
    E,
    candles4h[E]!.close,
    "4H"
  );
  const leg = activeLegFromSwings(symbol, "4H", msl.confirmedSwings, candles4h);
  const hi = pairRowFromSnapshot(symbol, snap, "HIGH");
  const lo = pairRowFromSnapshot(symbol, snap, "LOW");

  const windowHigh = Math.max(...candles4h.map((c) => c.high));
  const windowLow = Math.min(...candles4h.map((c) => c.low));
  const close = candles4h[E]!.close;
  const rangePos = visibleRangePosition(close, windowLow, windowHigh);
  const dropAtr = dropFromHighAtr(close, windowHigh, candles4h, E);
  const visibleBearishStructure = computeVisibleBearishStructure4h(candles4h, E);

  const decision = classifyProfessionalDecisionTrend4h({
    mslTrend: snap.trendContext,
    highPairBand: hi?.band ?? snap.latestHighPairMetrics?.significanceBand ?? null,
    lowPairBand: lo?.band ?? snap.latestLowPairMetrics?.significanceBand ?? null,
    legBand: leg?.band ?? snap.activeLegMetrics?.significanceBand ?? null,
    legDirection: leg?.direction ?? null,
    locationClassification: location?.classification ?? null,
    visibleBearishStructure,
  });

  const highAtr = hi?.atrNormalizedDifference ?? snap.latestHighPairMetrics?.atrNormalized ?? null;
  const lowAtr = lo?.atrNormalizedDifference ?? snap.latestLowPairMetrics?.atrNormalized ?? null;
  const legAtr = leg?.atrNormalizedMove ?? snap.activeLegMetrics?.atrNormalized ?? null;
  const ratios = [highAtr, lowAtr]
    .filter((x): x is number => x != null && legAtr != null && legAtr > 0)
    .map((p) => p / legAtr);
  const pairToLegAtrRatioMax =
    ratios.length > 0 ? Math.max(...ratios) : null;

  return {
    symbol,
    fetchOk: true,
    evaluationBarIndex: E,
    evaluationClose: close,
    mslTrend: snap.trendContext,
    mslExplanation: buildTrendDecisionExplanation(snap),
    decision,
    highPairBand: hi?.band ?? null,
    lowPairBand: lo?.band ?? null,
    legBand: leg?.band ?? null,
    legDirection: leg?.direction ?? null,
    pairLegProfile: pairLegProfileLabel(
      hi?.band ?? null,
      leg?.band ?? null
    ),
    highPairAtr: highAtr,
    lowPairAtr: lowAtr,
    legAtr,
    pairToLegAtrRatioMax,
    locationClassification: location?.classification ?? null,
    windowHigh,
    windowLow,
    visibleRangePosition: rangePos,
    dropFromWindowHighAtr: dropAtr,
    visibleBearishStructure,
    mslBullishVisibleBearishMismatch:
      snap.trendContext === "BULLISH" && visibleBearishStructure,
  };
}

function median(nums: number[]): number | null {
  if (nums.length === 0) {
    return null;
  }
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export function buildFourHDecisionTrendResearchReport(input: {
  evaluationTimeUtc: string;
  symbolCandles: Partial<
    Record<OpportunityRadarSymbol, readonly Candle[]>
  >;
}): FourHDecisionTrendResearchReport {
  const rows: FourHDecisionTrendSymbolRow[] = [];
  let fetchedOk = 0;
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const c = input.symbolCandles[symbol];
    if (!c?.length) {
      rows.push({
        symbol,
        fetchOk: false,
        evaluationBarIndex: -1,
        evaluationClose: 0,
        mslTrend: "NEUTRAL",
        mslExplanation: "",
        decision: classifyProfessionalDecisionTrend4h({
          mslTrend: "NEUTRAL",
          highPairBand: null,
          lowPairBand: null,
          legBand: null,
          legDirection: null,
          locationClassification: null,
          visibleBearishStructure: false,
        }),
        highPairBand: null,
        lowPairBand: null,
        legBand: null,
        legDirection: null,
        pairLegProfile: null,
        highPairAtr: null,
        lowPairAtr: null,
        legAtr: null,
        pairToLegAtrRatioMax: null,
        locationClassification: null,
        windowHigh: 0,
        windowLow: 0,
        visibleRangePosition: null,
        dropFromWindowHighAtr: null,
        visibleBearishStructure: false,
        mslBullishVisibleBearishMismatch: false,
      });
      continue;
    }
    fetchedOk++;
    rows.push(buildSymbolRow(symbol, c));
  }

  const bullish = rows.filter((r) => r.fetchOk && r.mslTrend === "BULLISH");
  const mismatch = bullish.filter((r) => r.mslBullishVisibleBearishMismatch);

  const q4 = bullish.filter(
    (r) =>
      r.highPairBand === "MICRO" &&
      r.lowPairBand === "MICRO" &&
      (r.legBand === "EXTENDED" || r.legBand === "STRUCTURAL")
  );

  const ratios = bullish
    .map((r) => r.pairToLegAtrRatioMax)
    .filter((x): x is number => x != null);

  const decisionCounts = {
    mslBullishCount: bullish.length,
    decisionAlsoBullish: bullish.filter((r) => r.decision.decisionTrend === "BULLISH")
      .length,
    decisionNeutral: bullish.filter((r) => r.decision.decisionTrend === "NEUTRAL")
      .length,
    decisionBearish: bullish.filter((r) => r.decision.decisionTrend === "BEARISH")
      .length,
    supportiveContext: bullish.filter(
      (r) => r.decision.professionalLongContext === "SUPPORTIVE"
    ).length,
    notSupportive: bullish.filter(
      (r) => r.decision.professionalLongContext === "NOT_SUPPORTIVE"
    ).length,
  };

  return {
    evaluationTimeUtc: input.evaluationTimeUtc,
    config: OPPORTUNITY_RADAR_SWING_CONFIG,
    ruleId: DECISION_TREND_RESEARCH_RULE_ID,
    symbolsRequested: OPPORTUNITY_RADAR_SYMBOLS.length,
    symbolsFetchedOk: fetchedOk,
    rows,
    researchAnswers: {
      q1_mslBullishVisibleBearishCount: mismatch.length,
      q1_mslBullishVisibleBearishSymbols: mismatch.map((r) => r.symbol),
      q2_bullishHighPairBands: bandDistribution(
        bullish.map((r) => r.highPairBand)
      ),
      q2_bullishLowPairBands: bandDistribution(
        bullish.map((r) => r.lowPairBand)
      ),
      q3_pairVsLegRatioAggregate: {
        count: ratios.length,
        medianRatio: median(ratios),
        maxRatio: ratios.length ? Math.max(...ratios) : null,
      },
      q4_microPairsExtendedLeg: {
        count: q4.length,
        legDown: q4.filter((r) => r.legDirection === "DOWN").length,
        legUp: q4.filter((r) => r.legDirection === "UP").length,
        symbols: q4.map((r) => r.symbol),
      },
      q5_professionalLongSupport: decisionCounts,
    },
    recommendationsResearchOnly: [
      "Keep production trendContext = detectTrend only; expose Decision Trend as separate read-only field in future UX study.",
      "When MSL BULLISH + MICRO pairs + extended leg, show pair/leg profile next to trend (BTC case: R4H-1 or R4H-2).",
      "Clarify SH/SL spine vs professional invalidation in LONG review copy — do not wire Decision Trend into detector until replay study passes.",
    ],
    doNotChangeYet: [
      "detectTrend",
      "MSL swing 2/2/14/0.3",
      "Opportunity detector and lifecycle",
      "Using Decision Trend as filter without multi-week replay",
    ],
  };
}

export function formatFourHDecisionTrendResearchMarkdown(
  report: FourHDecisionTrendResearchReport
): string {
  const a = report.researchAnswers;
  const lines: string[] = [];
  lines.push("# 4H Professional Decision Trend Research (READ-ONLY)");
  lines.push("");
  lines.push("## Executive Summary");
  lines.push("");
  lines.push(
    `Evaluation **${report.evaluationTimeUtc}** · ${report.symbolsFetchedOk}/${report.symbolsRequested} symbols · rule **${report.ruleId}** · MSL config **${report.config.leftBars}/${report.config.rightBars}/${report.config.atrPeriod}/${report.config.minAtrMultiplier}** unchanged.`
  );
  lines.push("");
  lines.push(
    "**MSL Trend** (`detectTrend`) and **Professional Decision Trend** (this report) are separate. Decision Trend is **not** production."
  );
  lines.push("");
  lines.push("## Research Answers");
  lines.push("");
  lines.push("### Q1 — MSL BULLISH vs visible bearish structure");
  lines.push(
    `- Count: **${a.q1_mslBullishVisibleBearishCount}** / ${a.q5_professionalLongSupport.mslBullishCount} MSL-BULLISH rows`
  );
  lines.push(
    `- Symbols: ${a.q1_mslBullishVisibleBearishSymbols.join(", ") || "—"}`
  );
  lines.push("");
  lines.push("### Q2 — MSL BULLISH pair bands");
  lines.push("");
  lines.push("HIGH pair bands:");
  lines.push("```json");
  lines.push(JSON.stringify(a.q2_bullishHighPairBands, null, 2));
  lines.push("```");
  lines.push("LOW pair bands:");
  lines.push("```json");
  lines.push(JSON.stringify(a.q2_bullishLowPairBands, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("### Q3 — Latest pair ATR vs active leg ATR (max pair/leg ratio)");
  lines.push("```json");
  lines.push(JSON.stringify(a.q3_pairVsLegRatioAggregate, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("### Q4 — MICRO HH+HL with EXTENDED/STRUCTURAL leg");
  lines.push("```json");
  lines.push(JSON.stringify(a.q4_microPairsExtendedLeg, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("### Q5 — Professional LONG context (MSL BULLISH subset)");
  lines.push("```json");
  lines.push(JSON.stringify(a.q5_professionalLongSupport, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("## Per-symbol matrix");
  lines.push("");
  lines.push(
    "| Symbol | MSL | Decision | Long ctx | Hi band | Lo band | Leg | Leg dir | Rule | Visible bearish |"
  );
  lines.push("|---|---|---|---|---|---|---|---|---|---|");
  for (const r of report.rows.filter((x) => x.fetchOk)) {
    lines.push(
      `| ${r.symbol.replace("USDT", "")} | ${r.mslTrend} | ${r.decision.decisionTrend} | ${r.decision.professionalLongContext} | ${r.highPairBand ?? "—"} | ${r.lowPairBand ?? "—"} | ${r.legBand ?? "—"} | ${r.legDirection ?? "—"} | ${r.decision.appliedRule} | ${r.visibleBearishStructure ? "yes" : "no"} |`
    );
  }
  lines.push("");
  lines.push("## BTC-style detail (when present)");
  lines.push("");
  const btc = report.rows.find((r) => r.symbol === "BTCUSDT" && r.fetchOk);
  if (btc) {
    lines.push(`- MSL: **${btc.mslTrend}** — \`${btc.mslExplanation}\``);
    lines.push(
      `- Decision: **${btc.decision.decisionTrend}** — ${btc.decision.reason}`
    );
    lines.push(
      `- Pairs: HH band ${btc.highPairBand} (${btc.highPairAtr?.toFixed(3) ?? "—"} ATR), HL band ${btc.lowPairBand} (${btc.lowPairAtr?.toFixed(3) ?? "—"} ATR), leg ${btc.legBand} ${btc.legDirection} (${btc.legAtr?.toFixed(3) ?? "—"} ATR)`
    );
    lines.push(
      `- Range position ${btc.visibleRangePosition?.toFixed(2) ?? "—"}, drop from window high ${btc.dropFromWindowHighAtr?.toFixed(2) ?? "—"} ATR`
    );
  }
  lines.push("");
  lines.push("## Recommendations (research only)");
  lines.push("");
  for (const x of report.recommendationsResearchOnly) {
    lines.push(`- ${x}`);
  }
  lines.push("");
  lines.push("## Do not change yet");
  lines.push("");
  for (const x of report.doNotChangeYet) {
    lines.push(`- ${x}`);
  }
  lines.push("");
  lines.push("---");
  lines.push("MSL IMPACT = NONE · DETECTOR = NONE · LIFECYCLE = NONE · UI = NONE");
  return lines.join("\n");
}

export async function runFourHDecisionTrendResearchLive(): Promise<FourHDecisionTrendResearchReport> {
  const provider = new BinanceFuturesOhlcvProvider();
  const symbolCandles: Partial<
    Record<OpportunityRadarSymbol, readonly Candle[]>
  > = {};
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    try {
      const byTf = await fetchOpportunityRadarCandles(provider, symbol);
      symbolCandles[symbol] = byTf["4H"];
    } catch {
      /* row marked fetchOk false */
    }
  }
  return buildFourHDecisionTrendResearchReport({
    evaluationTimeUtc: new Date().toISOString(),
    symbolCandles,
  });
}

export function writeFourHDecisionTrendResearchOutputs(
  report: FourHDecisionTrendResearchReport
): void {
  mkdirSync("out", { recursive: true });
  writeFileSync(
    join(process.cwd(), "out/or-4h-decision-trend-research.json"),
    JSON.stringify(report, null, 2),
    "utf8"
  );
  writeFileSync(
    join(process.cwd(), "out/or-4h-decision-trend-research.md"),
    formatFourHDecisionTrendResearchMarkdown(report),
    "utf8"
  );
}

const isMain =
  typeof process !== "undefined" &&
  /opportunity-radar-4h-decision-trend-research\.ts$/i.test(process.argv[1] ?? "");

if (isMain) {
  runFourHDecisionTrendResearchLive()
    .then((r) => {
      writeFourHDecisionTrendResearchOutputs(r);
      console.log("Wrote out/or-4h-decision-trend-research.md");
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
