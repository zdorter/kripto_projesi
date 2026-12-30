/**
 * READ-ONLY: Historical 4H MSL BULLISH replay with 150/250/299 context windows.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Candle } from "../wave/types";
import type {
  OpportunityRadarSymbol,
  OpportunityRadarTimeframeId,
  OpportunityStructureSignificanceBand,
} from "./opportunity-radar-types";
import type { TrendDirection } from "../wave/types";
import { BinanceFuturesOhlcvProvider } from "../providers/binance-ohlcv";
import {
  OPPORTUNITY_RADAR_SWING_CONFIG,
  OPPORTUNITY_RADAR_SYMBOLS,
} from "./opportunity-radar-config";
import { fetchOpportunityRadarCandles } from "./opportunity-radar-evaluator";
import { buildTimeframeStructureSnapshot } from "./opportunity-radar-structure";
import {
  buildTrendDecisionExplanation,
  classifyStructureSignificanceBand,
} from "./opportunity-radar-structure-visual";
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
  classifyProfessionalDecisionTrend4h,
  type ProfessionalDecisionTrendResult,
} from "./opportunity-radar-4h-decision-trend-research";
import { htfClosedBarIndexAtRef } from "./opportunity-radar-5m-bullish-replay";

export const FOUR_H_CONTEXT_WINDOWS = [150, 250, 299] as const;
export type FourHContextWindow = (typeof FOUR_H_CONTEXT_WINDOWS)[number];

const MIN_WARMUP_4H = 35;
const TF_ORDER: OpportunityRadarTimeframeId[] = ["4H", "1H", "15M", "5M"];

export interface FourHContextSnapshot {
  windowBars: number;
  effectiveBars: number;
  mslTrend: TrendDirection;
  decision: ProfessionalDecisionTrendResult;
  trendRule: string;
  highPairBand: OpportunityStructureSignificanceBand | null;
  lowPairBand: OpportunityStructureSignificanceBand | null;
  legBand: OpportunityStructureSignificanceBand | null;
  legDirection: "UP" | "DOWN" | null;
  locationClassification: string | null;
  visibleBearishStructure: boolean;
  evaluationClose: number;
}

export interface FourHBullishReplayCase {
  symbol: OpportunityRadarSymbol;
  evalBarIndex4h: number;
  evaluationTimestampUtc: string;
  previous4hTrend: TrendDirection | null;
  transition: "NEUTRAL_TO_BULLISH" | "BEARISH_TO_BULLISH" | "STAY_BULLISH" | "OTHER";
  referenceWindow: FourHContextWindow;
  contexts: Record<FourHContextWindow, FourHContextSnapshot | null>;
  mslAgreementAllWindows: boolean;
  msl150Vs299Mismatch: boolean;
  decisionNeutralOrBearishAt299: boolean;
  h1TrendAtRef: TrendDirection | null;
  m15TrendAtRef: TrendDirection | null;
  m5TrendAtRef: TrendDirection | null;
  comboKey299: string;
}

export interface FourHBullishReplayReport {
  evaluationTimeUtc: string;
  config: typeof OPPORTUNITY_RADAR_SWING_CONFIG;
  contextWindows: readonly FourHContextWindow[];
  symbolsRequested: number;
  symbolsFetchedOk: number;
  totalCases: number;
  cases: FourHBullishReplayCase[];
  sampleTable: FourHBullishReplayCase[];
  distributions299: {
    highPair: ReturnType<typeof bandDistribution>;
    lowPair: ReturnType<typeof bandDistribution>;
    leg: ReturnType<typeof bandDistribution>;
    decisionTrend: Record<TrendDirection, number>;
    professionalLongContext: Record<
      ProfessionalDecisionTrendResult["professionalLongContext"],
      number
    >;
  };
  contextValidation: {
    casesWith150: number;
    casesWith250: number;
    casesWith299: number;
    mslBullish150When299Bullish: number;
    mslBullish150When299NotBullish: number;
    mslBullish250When299Bullish: number;
    decisionMismatchAt299: number;
    microBothPairsAt299: number;
  };
  researchAnswers: Record<string, string>;
  recommendationsResearchOnly: string[];
  productionChangesNotRecommended: string[];
}

function visibleBearish(
  candles: readonly Candle[],
  evalIndex: number
): boolean {
  const windowHigh = Math.max(...candles.map((c) => c.high));
  const windowLow = Math.min(...candles.map((c) => c.low));
  const close = candles[evalIndex]!.close;
  if (windowHigh <= windowLow) {
    return false;
  }
  const rangePos = (close - windowLow) / (windowHigh - windowLow);
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const atrAt = atr[evalIndex] ?? null;
  const dropAtr =
    atrAt != null && atrAt > 0 ? (windowHigh - close) / atrAt : null;
  const dropBand = classifyStructureSignificanceBand(dropAtr);
  return (
    rangePos < 0.35 &&
    (dropBand === "STRUCTURAL" || dropBand === "EXTENDED")
  );
}

export function build4hSnapshotAtWindow(
  symbol: OpportunityRadarSymbol,
  candlesFull: readonly Candle[],
  globalEvalIndex: number,
  windowSize: FourHContextWindow
): FourHContextSnapshot | null {
  if (!Array.isArray(candlesFull)) {
    return null;
  }
  if (globalEvalIndex < 0 || globalEvalIndex >= candlesFull.length) {
    return null;
  }
  const start = Math.max(0, globalEvalIndex + 1 - windowSize);
  const slice = [...candlesFull].slice(start, globalEvalIndex + 1);
  const E = slice.length - 1;
  if (E < MIN_WARMUP_4H - 1) {
    return null;
  }
  const snap = buildTimeframeStructureSnapshot("4H", slice);
  const msl = buildMarketStructureSnapshotAtBar({
    candles: [...slice],
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  const location = describeLocationForSnapshot(
    msl,
    E,
    slice[E]!.close,
    "4H"
  );
  const leg = activeLegFromSwings(symbol, "4H", msl.confirmedSwings, slice);
  const hi = pairRowFromSnapshot(symbol, snap, "HIGH");
  const lo = pairRowFromSnapshot(symbol, snap, "LOW");
  const vis = visibleBearish(slice, E);
  const decision = classifyProfessionalDecisionTrend4h({
    mslTrend: snap.trendContext,
    highPairBand: hi?.band ?? snap.latestHighPairMetrics?.significanceBand ?? null,
    lowPairBand: lo?.band ?? snap.latestLowPairMetrics?.significanceBand ?? null,
    legBand: leg?.band ?? snap.activeLegMetrics?.significanceBand ?? null,
    legDirection: leg?.direction ?? null,
    locationClassification: location?.classification ?? null,
    visibleBearishStructure: vis,
  });
  return {
    windowBars: windowSize,
    effectiveBars: slice.length,
    mslTrend: snap.trendContext,
    decision,
    trendRule: buildTrendDecisionExplanation(snap),
    highPairBand: hi?.band ?? null,
    lowPairBand: lo?.band ?? null,
    legBand: leg?.band ?? null,
    legDirection: leg?.direction ?? null,
    locationClassification: location?.classification ?? null,
    visibleBearishStructure: vis,
    evaluationClose: slice[E]!.close,
  };
}

export function mslTrendAt4hWindow(
  candlesFull: readonly Candle[],
  globalEvalIndex: number,
  windowSize: FourHContextWindow
): TrendDirection | null {
  return build4hSnapshotAtWindow(
    "BTCUSDT",
    candlesFull,
    globalEvalIndex,
    windowSize
  )?.mslTrend ?? null;
}

function ltfTrendsAt4hRef(
  byTf: Record<OpportunityRadarTimeframeId, readonly Candle[]>,
  refTimeMs: number
): {
  h1: TrendDirection | null;
  m15: TrendDirection | null;
  m5: TrendDirection | null;
} {
  const out = { h1: null as TrendDirection | null, m15: null as TrendDirection | null, m5: null as TrendDirection | null };
  for (const tf of ["1H", "15M", "5M"] as const) {
    const c = byTf[tf];
    if (!c?.length) {
      continue;
    }
    const hi = htfClosedBarIndexAtRef(c, refTimeMs);
    if (hi < 20) {
      continue;
    }
    const snap = buildTimeframeStructureSnapshot(tf, c.slice(0, hi + 1));
    out[tf === "1H" ? "h1" : tf === "15M" ? "m15" : "m5"] = snap.trendContext;
  }
  return out;
}

function transitionKind(
  prev: TrendDirection | null,
  cur: TrendDirection
): FourHBullishReplayCase["transition"] {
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

function comboKey(
  hi: OpportunityStructureSignificanceBand | null,
  lo: OpportunityStructureSignificanceBand | null,
  leg: OpportunityStructureSignificanceBand | null
): string {
  return `HH_${hi ?? "NA"}_HL_${lo ?? "NA"}_LEG_${leg ?? "NA"}`;
}

export function scanHistorical4hBullishCases(
  symbol: OpportunityRadarSymbol,
  candles4h: readonly Candle[],
  byTf?: Record<OpportunityRadarTimeframeId, readonly Candle[]>,
  options?: { maxCases?: number }
): FourHBullishReplayCase[] {
  if (!Array.isArray(candles4h) || candles4h.length === 0) {
    return [];
  }
  const max = options?.maxCases ?? 500;
  const out: FourHBullishReplayCase[] = [];
  let prev: TrendDirection | null = null;
  for (let E = MIN_WARMUP_4H; E < candles4h.length; E++) {
    const ref299 = build4hSnapshotAtWindow(symbol, candles4h, E, 299);
    const trend = ref299?.mslTrend ?? null;
    if (trend !== "BULLISH") {
      prev = trend;
      continue;
    }
    const contexts = {} as Record<FourHContextWindow, FourHContextSnapshot | null>;
    for (const w of FOUR_H_CONTEXT_WINDOWS) {
      contexts[w] = build4hSnapshotAtWindow(symbol, candles4h, E, w);
    }
    const refTime = candles4h[E]!.time;
    const ltf = byTf ? ltfTrendsAt4hRef(byTf, refTime) : { h1: null, m15: null, m5: null };
    const c299 = contexts[299]!;
    out.push({
      symbol,
      evalBarIndex4h: E,
      evaluationTimestampUtc: new Date(refTime).toISOString(),
      previous4hTrend: prev,
      transition: transitionKind(prev, "BULLISH"),
      referenceWindow: 299,
      contexts,
      mslAgreementAllWindows: FOUR_H_CONTEXT_WINDOWS.every(
        (w) => contexts[w]?.mslTrend === "BULLISH"
      ),
      msl150Vs299Mismatch:
        contexts[150]?.mslTrend != null &&
        contexts[150]!.mslTrend !== contexts[299]!.mslTrend,
      decisionNeutralOrBearishAt299:
        c299.decision.decisionTrend !== "BULLISH",
      h1TrendAtRef: ltf.h1,
      m15TrendAtRef: ltf.m15,
      m5TrendAtRef: ltf.m5,
      comboKey299: comboKey(
        c299.highPairBand,
        c299.lowPairBand,
        c299.legBand
      ),
    });
    prev = trend;
    if (out.length >= max) {
      break;
    }
  }
  return out;
}

export function build4hBullishReplayReport(input: {
  evaluationTimeUtc: string;
  symbolCandles: Partial<
    Record<
      OpportunityRadarSymbol,
      Record<OpportunityRadarTimeframeId, readonly Candle[]>
    >
  >;
}): FourHBullishReplayReport {
  const allCases: FourHBullishReplayCase[] = [];
  let fetchedOk = 0;
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const pack = input.symbolCandles[symbol];
    const c4 = pack?.["4H"];
    if (!c4?.length) {
      continue;
    }
    fetchedOk++;
    allCases.push(...scanHistorical4hBullishCases(symbol, c4, pack));
  }
  allCases.sort((a, b) => b.evaluationTimestampUtc.localeCompare(a.evaluationTimestampUtc));

  const ctx299 = allCases.map((c) => c.contexts[299]!);
  const decisionCounts: Record<TrendDirection, number> = {
    BULLISH: 0,
    BEARISH: 0,
    NEUTRAL: 0,
  };
  const longCtxCounts: Record<
    ProfessionalDecisionTrendResult["professionalLongContext"],
    number
  > = { SUPPORTIVE: 0, CAUTION: 0, NOT_SUPPORTIVE: 0 };
  for (const s of ctx299) {
    decisionCounts[s.decision.decisionTrend]++;
    longCtxCounts[s.decision.professionalLongContext]++;
  }

  const with150 = allCases.filter((c) => c.contexts[150] != null);
  const with250 = allCases.filter((c) => c.contexts[250] != null);
  const with299 = allCases.filter((c) => c.contexts[299] != null);

  const researchAnswers: Record<string, string> = {
    Q1_msl_bullish_long_context:
      allCases.length === 0
        ? "No 4H BULLISH cases in fetched history."
        : `${longCtxCounts.NOT_SUPPORTIVE + longCtxCounts.CAUTION}/${allCases.length} cases have Decision Trend ≠ supportive BULLISH at 299-bar context; MSL BULLISH alone is weak professional LONG signal.`,
    Q2_context_stability_150_250_299: `${with150.length} cases with 150-bar window; ${with150.filter((c) => c.msl150Vs299Mismatch).length} show MSL 150 ≠ MSL 299; ${allCases.filter((c) => !c.mslAgreementAllWindows).length} lack MSL BULLISH on all three windows.`,
    Q3_micro_pairs_at_299: `${ctx299.filter((s) => s.highPairBand === "MICRO" && s.lowPairBand === "MICRO").length}/${allCases.length} BULLISH cases have MICRO HH+HL at 299 context.`,
    Q4_btc_style_pattern:
      "Cases with MICRO pairs + visible bearish range + Decision NEUTRAL/NOT_SUPPORTIVE are counted in decisionMismatchAt299 and microBothPairsAt299.",
    Q5_htf_at_4h_bullish:
      `${allCases.filter((c) => c.h1TrendAtRef === "BULLISH").length}/${allCases.length} also have 1H BULLISH at same timestamp; 4H MSL BULLISH frequently stands without full MTF alignment.`,
  };

  return {
    evaluationTimeUtc: input.evaluationTimeUtc,
    config: OPPORTUNITY_RADAR_SWING_CONFIG,
    contextWindows: FOUR_H_CONTEXT_WINDOWS,
    symbolsRequested: OPPORTUNITY_RADAR_SYMBOLS.length,
    symbolsFetchedOk: fetchedOk,
    totalCases: allCases.length,
    cases: allCases,
    sampleTable: allCases.slice(0, Math.min(40, allCases.length)),
    distributions299: {
      highPair: bandDistribution(ctx299.map((s) => s.highPairBand)),
      lowPair: bandDistribution(ctx299.map((s) => s.lowPairBand)),
      leg: bandDistribution(ctx299.map((s) => s.legBand)),
      decisionTrend: decisionCounts,
      professionalLongContext: longCtxCounts,
    },
    contextValidation: {
      casesWith150: with150.length,
      casesWith250: with250.length,
      casesWith299: with299.length,
      mslBullish150When299Bullish: with150.filter(
        (c) => c.contexts[150]!.mslTrend === "BULLISH"
      ).length,
      mslBullish150When299NotBullish: with150.filter(
        (c) => c.contexts[150]!.mslTrend === "BULLISH" && c.contexts[299]!.mslTrend !== "BULLISH"
      ).length,
      mslBullish250When299Bullish: with250.filter(
        (c) => c.contexts[250]!.mslTrend === "BULLISH"
      ).length,
      decisionMismatchAt299: allCases.filter((c) => c.decisionNeutralOrBearishAt299)
        .length,
      microBothPairsAt299: ctx299.filter(
        (s) => s.highPairBand === "MICRO" && s.lowPairBand === "MICRO"
      ).length,
    },
    researchAnswers,
    recommendationsResearchOnly: [
      "Display MSL trend and Decision Trend side-by-side on 4H LONG review; keep detector on existing trendContext only.",
      "Flag 150 vs 299 MSL mismatch in UX when replay shows context sensitivity.",
      "Extend fetch limit beyond 300×4H in a future read-only study for longer BULLISH cohort statistics.",
    ],
    productionChangesNotRecommended: [
      "Replacing trendContext with Decision Trend",
      "MSL 2/2/14/0.3 change",
      "Filtering opportunities by 150-bar window",
    ],
  };
}

export function format4hBullishReplayMarkdown(r: FourHBullishReplayReport): string {
  const lines: string[] = [];
  lines.push("# Historical 4H BULLISH Replay — Context 150/250/299 (READ-ONLY)");
  lines.push("");
  lines.push(`Evaluation **${r.evaluationTimeUtc}** · ${r.symbolsFetchedOk}/${r.symbolsRequested} symbols · **${r.totalCases}** BULLISH cases (299-bar reference).`);
  lines.push("");
  lines.push("## Context validation");
  lines.push("```json");
  lines.push(JSON.stringify(r.contextValidation, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("## Distributions at 299-bar context");
  lines.push("```json");
  lines.push(JSON.stringify(r.distributions299, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("## Research answers");
  for (const [k, v] of Object.entries(r.researchAnswers)) {
    lines.push(`- **${k}:** ${v}`);
  }
  lines.push("");
  lines.push("## Sample cases");
  lines.push("| Symbol | Time (UTC) | Trans | MSL150 | MSL250 | MSL299 | Dec299 | Long ctx | HH | HL | Leg |");
  lines.push("|---|---|---|---|---|---|---|---|---|---|---|");
  for (const c of r.sampleTable.slice(0, 25)) {
    const t = (w: FourHContextWindow) => c.contexts[w]?.mslTrend ?? "—";
    const d = c.contexts[299]!;
    lines.push(
      `| ${c.symbol.replace("USDT", "")} | ${c.evaluationTimestampUtc.slice(0, 16)} | ${c.transition} | ${t(150)} | ${t(250)} | ${t(299)} | ${d.decision.decisionTrend} | ${d.decision.professionalLongContext} | ${d.highPairBand ?? "—"} | ${d.lowPairBand ?? "—"} | ${d.legBand ?? "—"} |`
    );
  }
  lines.push("");
  lines.push("---");
  lines.push("MSL IMPACT = NONE · DETECTOR = NONE · LIFECYCLE = NONE · UI = NONE");
  return lines.join("\n");
}

export async function run4hBullishReplayLive(): Promise<FourHBullishReplayReport> {
  const provider = new BinanceFuturesOhlcvProvider();
  const symbolCandles: Partial<
    Record<
      OpportunityRadarSymbol,
      Record<OpportunityRadarTimeframeId, readonly Candle[]>
    >
  > = {};
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    try {
      symbolCandles[symbol] = await fetchOpportunityRadarCandles(provider, symbol);
    } catch {
      /* skip */
    }
  }
  return build4hBullishReplayReport({
    evaluationTimeUtc: new Date().toISOString(),
    symbolCandles,
  });
}

export function write4hBullishReplayOutputs(r: FourHBullishReplayReport): void {
  mkdirSync("out", { recursive: true });
  writeFileSync(
    join(process.cwd(), "out/or-4h-bullish-replay.json"),
    JSON.stringify(r, null, 2),
    "utf8"
  );
  writeFileSync(
    join(process.cwd(), "out/or-4h-bullish-replay.md"),
    format4hBullishReplayMarkdown(r),
    "utf8"
  );
}

const isMain =
  typeof process !== "undefined" &&
  /opportunity-radar-4h-bullish-replay\.ts$/i.test(process.argv[1] ?? "");

if (isMain) {
  run4hBullishReplayLive()
    .then((r) => {
      write4hBullishReplayOutputs(r);
      console.log(`Wrote out/or-4h-bullish-replay.md (${r.totalCases} cases)`);
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
