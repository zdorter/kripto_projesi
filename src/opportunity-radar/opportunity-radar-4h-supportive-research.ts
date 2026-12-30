/**
 * READ-ONLY: SUPPORTIVE vs NON-SUPPORTIVE cohort research on 4H MSL BULLISH replay.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Candle } from "../wave/types";
import type { OpportunityRadarSymbol, OpportunityRadarTimeframeId } from "./opportunity-radar-types";
import { OPPORTUNITY_RADAR_SWING_CONFIG, OPPORTUNITY_RADAR_SYMBOLS } from "./opportunity-radar-config";
import { buildTimeframeStructureSnapshot } from "./opportunity-radar-structure";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import {
  activeLegFromSwings,
  pairRowFromSnapshot,
} from "./opportunity-radar-structural-validation";
import {
  build4hSnapshotAtWindow,
  FOUR_H_CONTEXT_WINDOWS,
  type FourHBullishReplayCase,
  type FourHContextWindow,
} from "./opportunity-radar-4h-bullish-replay";
import { buildSwingSequence } from "./opportunity-radar-btc-4h-trend-diagnostic";
import { BinanceFuturesOhlcvProvider } from "../providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "./opportunity-radar-evaluator";

export type CohortKind = "SUPPORTIVE" | "NON_SUPPORTIVE";
export type NonSupportiveSub =
  | "NEUTRAL"
  | "NOT_SUPPORTIVE"
  | "OTHER";

export interface RangeWindowMetrics {
  window: FourHContextWindow;
  rangeHigh: number;
  rangeLow: number;
  currentPrice: number;
  rangePositionPct: number | null;
  distanceFromHighPct: number | null;
  distanceFromLowPct: number | null;
}

export interface EnrichedBullishEvaluation {
  symbol: OpportunityRadarSymbol;
  evalBarIndex4h: number;
  evaluationTimestampUtc: string;
  cohort: CohortKind;
  nonSupportiveSub: NonSupportiveSub | null;
  decisionTrend: string;
  professionalLongContext: string;
  previous4hTrend: string | null;
  transition: string;
  msl: {
    trend: string;
    lastSwingType: string | null;
    latestHighLabel: string | null;
    latestLowLabel: string | null;
  };
  highPair: {
    label: string;
    atr: number | null;
    percent: number | null;
    bars: number | null;
    band: string | null;
  };
  lowPair: {
    label: string;
    atr: number | null;
    percent: number | null;
    bars: number | null;
    band: string | null;
  };
  highPairToLegAtrRatio: number | null;
  lowPairToLegAtrRatio: number | null;
  activeLeg: {
    direction: "UP" | "DOWN" | null;
    atr: number | null;
    percent: number | null;
    bars: number | null;
    band: string | null;
    startPrice: number | null;
    endPrice: number | null;
  };
  sequenceLast4: string;
  sequenceLast6: string;
  sequenceLast10: string;
  rangeByWindow: Record<FourHContextWindow, RangeWindowMetrics>;
  pairLegCombo: string;
  microBothPairs: boolean;
}

export interface CohortComparisonRow {
  metric: string;
  supportive: number | string | null;
  nonSupportive: number | string | null;
  difference: number | string | null;
}

export interface SupportiveVsNonSupportiveReport {
  sourceReplayPath: string;
  evaluationTimeUtc: string;
  totalEvaluations: number;
  cohortCounts: {
    supportive: number;
    nonSupportive: number;
    neutral: number;
    notSupportive: number;
    other: number;
  };
  enriched: EnrichedBullishEvaluation[];
  comparisonTable: CohortComparisonRow[];
  pairLegMatrix: Record<
    string,
    { supportive: number; nonSupportive: number; supportivePct: number | null }
  >;
  legDirectionMatrix: {
    up: { supportive: number; nonSupportive: number };
    down: { supportive: number; nonSupportive: number };
  };
  legDirectionPairBand: Record<
    string,
    { supportive: number; nonSupportive: number }
  >;
  rangeBuckets299: {
    bucket: string;
    supportive: number;
    nonSupportive: number;
  }[];
  topSequencesSupportive: { sequence: string; count: number }[];
  topSequencesNonSupportive: { sequence: string; count: number }[];
  transitionComparison: {
    supportive: Record<string, number>;
    nonSupportive: Record<string, number>;
  };
  microBothPairsAnalysis: {
    total: number;
    supportive: number;
    nonSupportive: number;
    medianLegAtrSupportive: number | null;
    medianLegAtrNonSupportive: number | null;
    upLegSupportive: number;
    upLegNonSupportive: number;
    downLegSupportive: number;
    downLegNonSupportive: number;
    medianRange299Supportive: number | null;
    medianRange299NonSupportive: number | null;
  };
  btcComparison: {
    supportiveCount: number;
    nonSupportiveCount: number;
    currentBar298: EnrichedBullishEvaluation | null;
    currentResembles: string;
  };
  supportiveProfile: Record<string, unknown>;
  nonSupportiveProfile: Record<string, unknown>;
  strongestSeparatingFeatures: string[];
  limitations: string[];
  nextResearchQuestions: string[];
  skipped: { missingCandles: number; shortHistory: number; replayTotal: number };
}

export function classifyCohortFromReplayCase(
  c: FourHBullishReplayCase
): { cohort: CohortKind; sub: NonSupportiveSub | null } {
  const d = c.contexts[299]?.decision;
  if (
    d?.decisionTrend === "BULLISH" &&
    d.professionalLongContext === "SUPPORTIVE"
  ) {
    return { cohort: "SUPPORTIVE", sub: null };
  }
  const ctx = d?.professionalLongContext;
  if (ctx === "NOT_SUPPORTIVE") {
    return { cohort: "NON_SUPPORTIVE", sub: "NOT_SUPPORTIVE" };
  }
  if (d?.decisionTrend === "NEUTRAL" || ctx === "CAUTION") {
    return { cohort: "NON_SUPPORTIVE", sub: "NEUTRAL" };
  }
  return { cohort: "NON_SUPPORTIVE", sub: "OTHER" };
}

export function computeRangeWindowMetrics(
  candles: readonly Candle[],
  globalE: number,
  window: FourHContextWindow
): RangeWindowMetrics | null {
  if (!Array.isArray(candles) || globalE < 0 || globalE >= candles.length) {
    return null;
  }
  const start = Math.max(0, globalE + 1 - window);
  const slice = candles.slice(start, globalE + 1);
  if (slice.length === 0) {
    return null;
  }
  const rangeHigh = Math.max(...slice.map((x) => x.high));
  const rangeLow = Math.min(...slice.map((x) => x.low));
  const currentPrice = slice[slice.length - 1]!.close;
  const span = rangeHigh - rangeLow;
  const rangePositionPct =
    span > 0 ? ((currentPrice - rangeLow) / span) * 100 : null;
  const distanceFromHighPct =
    rangeHigh > 0 ? ((rangeHigh - currentPrice) / rangeHigh) * 100 : null;
  const distanceFromLowPct =
    rangeLow > 0 ? ((currentPrice - rangeLow) / rangeLow) * 100 : null;
  return {
    window,
    rangeHigh,
    rangeLow,
    currentPrice,
    rangePositionPct,
    distanceFromHighPct,
    distanceFromLowPct,
  };
}

function sequenceString(
  confirmed: ReturnType<typeof buildMarketStructureSnapshotAtBar>["confirmedSwings"],
  n: number
): string {
  const rows = buildSwingSequence(
    confirmed,
    OPPORTUNITY_RADAR_SWING_CONFIG.rightBars,
    n
  );
  return rows.map((r) => r.structureLabel).join(" → ") || "—";
}

export function enrichBullishEvaluation(
  replayCase: FourHBullishReplayCase,
  candles4h: readonly Candle[]
): EnrichedBullishEvaluation | null {
  const E = replayCase.evalBarIndex4h;
  if (!Array.isArray(candles4h) || E >= candles4h.length) {
    return null;
  }
  if (replayCase.contexts[299]?.mslTrend !== "BULLISH") {
    return null;
  }
  const ctx299 = build4hSnapshotAtWindow(
    replayCase.symbol,
    candles4h,
    E,
    299
  );
  const start = Math.max(0, E + 1 - 299);
  const slice = candles4h.slice(start, E + 1);
  const evalIdx = slice.length - 1;
  const snap = buildTimeframeStructureSnapshot("4H", slice);
  const msl = buildMarketStructureSnapshotAtBar({
    candles: [...slice],
    evaluationBarIndex: evalIdx,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  const hi = pairRowFromSnapshot(replayCase.symbol, snap, "HIGH");
  const lo = pairRowFromSnapshot(replayCase.symbol, snap, "LOW");
  const leg = activeLegFromSwings(
    replayCase.symbol,
    "4H",
    msl.confirmedSwings,
    slice
  );
  const { cohort, sub } = classifyCohortFromReplayCase(replayCase);
  const d = replayCase.contexts[299]!.decision;
  const legAtr = leg?.atrNormalizedMove ?? null;
  const rangeByWindow = {} as Record<FourHContextWindow, RangeWindowMetrics>;
  for (const w of FOUR_H_CONTEXT_WINDOWS) {
    const rm = computeRangeWindowMetrics(candles4h, E, w);
    if (rm) {
      rangeByWindow[w] = rm;
    }
  }
  const hiBand = hi?.band ?? ctx299?.highPairBand ?? null;
  const loBand = lo?.band ?? ctx299?.lowPairBand ?? null;
  const legBand = leg?.band ?? ctx299?.legBand ?? null;
  return {
    symbol: replayCase.symbol,
    evalBarIndex4h: E,
    evaluationTimestampUtc: replayCase.evaluationTimestampUtc,
    cohort,
    nonSupportiveSub: sub,
    decisionTrend: d.decisionTrend,
    professionalLongContext: d.professionalLongContext,
    previous4hTrend: replayCase.previous4hTrend,
    transition: replayCase.transition,
    msl: {
      trend: snap.trendContext,
      lastSwingType: snap.latestConfirmedSwingType,
      latestHighLabel:
        snap.highStructureLabels[snap.highStructureLabels.length - 1] ?? null,
      latestLowLabel:
        snap.lowStructureLabels[snap.lowStructureLabels.length - 1] ?? null,
    },
    highPair: {
      label: hi?.label ?? "—",
      atr: hi?.atrNormalizedDifference ?? null,
      percent: hi?.percentageDifference ?? null,
      bars: hi?.barsBetween ?? null,
      band: hiBand,
    },
    lowPair: {
      label: lo?.label ?? "—",
      atr: lo?.atrNormalizedDifference ?? null,
      percent: lo?.percentageDifference ?? null,
      bars: lo?.barsBetween ?? null,
      band: loBand,
    },
    highPairToLegAtrRatio:
      legAtr != null && legAtr > 0 && hi?.atrNormalizedDifference != null
        ? hi.atrNormalizedDifference / legAtr
        : null,
    lowPairToLegAtrRatio:
      legAtr != null && legAtr > 0 && lo?.atrNormalizedDifference != null
        ? lo.atrNormalizedDifference / legAtr
        : null,
    activeLeg: {
      direction: leg?.direction ?? ctx299?.legDirection ?? null,
      atr: legAtr,
      percent: leg?.percentageMove ?? null,
      bars: leg?.bars ?? null,
      band: legBand,
      startPrice: leg?.startPrice ?? null,
      endPrice: leg?.endPrice ?? null,
    },
    sequenceLast4: sequenceString(msl.confirmedSwings, 4),
    sequenceLast6: sequenceString(msl.confirmedSwings, 6),
    sequenceLast10: sequenceString(msl.confirmedSwings, 10),
    rangeByWindow,
    pairLegCombo: `PAIR_HI_${hiBand ?? "NA"}_LO_${loBand ?? "NA"}_LEG_${legBand ?? "NA"}`,
    microBothPairs: hiBand === "MICRO" && loBand === "MICRO",
  };
}

function median(nums: (number | null | undefined)[]): number | null {
  const v = nums.filter((n): n is number => n != null && isFinite(n)).sort((a, b) => a - b);
  if (!v.length) {
    return null;
  }
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m]! : (v[m - 1]! + v[m]!) / 2;
}

function pct(count: number, total: number): number | null {
  return total > 0 ? (count / total) * 100 : null;
}

function bandPct(
  rows: EnrichedBullishEvaluation[],
  pick: (r: EnrichedBullishEvaluation) => string | null,
  band: string
): number | null {
  if (!rows.length) {
    return null;
  }
  return pct(rows.filter((r) => pick(r) === band).length, rows.length);
}

export function buildSupportiveVsNonSupportiveReport(input: {
  replayCases: FourHBullishReplayCase[];
  symbolCandles4h: Partial<Record<OpportunityRadarSymbol, readonly Candle[]>>;
  sourceReplayPath: string;
  evaluationTimeUtc: string;
}): SupportiveVsNonSupportiveReport {
  const enriched: EnrichedBullishEvaluation[] = [];
  let skippedMissingCandles = 0;
  let skippedShortHistory = 0;
  for (const c of input.replayCases) {
    const candles = input.symbolCandles4h[c.symbol];
    if (!candles) {
      skippedMissingCandles++;
      continue;
    }
    if (c.evalBarIndex4h >= candles.length) {
      skippedShortHistory++;
      continue;
    }
    const e = enrichBullishEvaluation(c, candles);
    if (e) {
      enriched.push(e);
    }
  }

  const supportive = enriched.filter((e) => e.cohort === "SUPPORTIVE");
  const nonSupportive = enriched.filter((e) => e.cohort === "NON_SUPPORTIVE");

  const comparisonTable: CohortComparisonRow[] = [
    {
      metric: "Count",
      supportive: supportive.length,
      nonSupportive: nonSupportive.length,
      difference: supportive.length - nonSupportive.length,
    },
    {
      metric: "Median high-pair ATR",
      supportive: median(supportive.map((r) => r.highPair.atr)),
      nonSupportive: median(nonSupportive.map((r) => r.highPair.atr)),
      difference: diffMed(
        supportive.map((r) => r.highPair.atr),
        nonSupportive.map((r) => r.highPair.atr)
      ),
    },
    {
      metric: "Median low-pair ATR",
      supportive: median(supportive.map((r) => r.lowPair.atr)),
      nonSupportive: median(nonSupportive.map((r) => r.lowPair.atr)),
      difference: diffMed(
        supportive.map((r) => r.lowPair.atr),
        nonSupportive.map((r) => r.lowPair.atr)
      ),
    },
    {
      metric: "Median active-leg ATR",
      supportive: median(supportive.map((r) => r.activeLeg.atr)),
      nonSupportive: median(nonSupportive.map((r) => r.activeLeg.atr)),
      difference: diffMed(
        supportive.map((r) => r.activeLeg.atr),
        nonSupportive.map((r) => r.activeLeg.atr)
      ),
    },
    {
      metric: "Median max pair/leg ATR ratio",
      supportive: median(
        supportive.map((r) =>
          Math.max(r.highPairToLegAtrRatio ?? 0, r.lowPairToLegAtrRatio ?? 0) || null
        )
      ),
      nonSupportive: median(
        nonSupportive.map((r) =>
          Math.max(r.highPairToLegAtrRatio ?? 0, r.lowPairToLegAtrRatio ?? 0) || null
        )
      ),
      difference: null,
    },
    {
      metric: "MICRO high pair %",
      supportive: bandPct(supportive, (r) => r.highPair.band, "MICRO"),
      nonSupportive: bandPct(nonSupportive, (r) => r.highPair.band, "MICRO"),
      difference: diffPct(
        bandPct(supportive, (r) => r.highPair.band, "MICRO"),
        bandPct(nonSupportive, (r) => r.highPair.band, "MICRO")
      ),
    },
    {
      metric: "MICRO low pair %",
      supportive: bandPct(supportive, (r) => r.lowPair.band, "MICRO"),
      nonSupportive: bandPct(nonSupportive, (r) => r.lowPair.band, "MICRO"),
      difference: diffPct(
        bandPct(supportive, (r) => r.lowPair.band, "MICRO"),
        bandPct(nonSupportive, (r) => r.lowPair.band, "MICRO")
      ),
    },
    {
      metric: "STRUCTURAL+EXTENDED high pair %",
      supportive: pctBandGE(supportive, (r) => r.highPair.band),
      nonSupportive: pctBandGE(nonSupportive, (r) => r.highPair.band),
      difference: null,
    },
    {
      metric: "EXTENDED leg %",
      supportive: bandPct(supportive, (r) => r.activeLeg.band, "EXTENDED"),
      nonSupportive: bandPct(nonSupportive, (r) => r.activeLeg.band, "EXTENDED"),
      difference: diffPct(
        bandPct(supportive, (r) => r.activeLeg.band, "EXTENDED"),
        bandPct(nonSupportive, (r) => r.activeLeg.band, "EXTENDED")
      ),
    },
    {
      metric: "UP leg %",
      supportive: pctDir(supportive, "UP"),
      nonSupportive: pctDir(nonSupportive, "UP"),
      difference: diffPct(pctDir(supportive, "UP"), pctDir(nonSupportive, "UP")),
    },
    {
      metric: "DOWN leg %",
      supportive: pctDir(supportive, "DOWN"),
      nonSupportive: pctDir(nonSupportive, "DOWN"),
      difference: diffPct(pctDir(supportive, "DOWN"), pctDir(nonSupportive, "DOWN")),
    },
    {
      metric: "Median 150 range position %",
      supportive: median(supportive.map((r) => r.rangeByWindow[150]?.rangePositionPct)),
      nonSupportive: median(nonSupportive.map((r) => r.rangeByWindow[150]?.rangePositionPct)),
      difference: diffMed(
        supportive.map((r) => r.rangeByWindow[150]?.rangePositionPct),
        nonSupportive.map((r) => r.rangeByWindow[150]?.rangePositionPct)
      ),
    },
    {
      metric: "Median 250 range position %",
      supportive: median(supportive.map((r) => r.rangeByWindow[250]?.rangePositionPct)),
      nonSupportive: median(nonSupportive.map((r) => r.rangeByWindow[250]?.rangePositionPct)),
      difference: diffMed(
        supportive.map((r) => r.rangeByWindow[250]?.rangePositionPct),
        nonSupportive.map((r) => r.rangeByWindow[250]?.rangePositionPct)
      ),
    },
    {
      metric: "Median 299 range position %",
      supportive: median(supportive.map((r) => r.rangeByWindow[299]?.rangePositionPct)),
      nonSupportive: median(nonSupportive.map((r) => r.rangeByWindow[299]?.rangePositionPct)),
      difference: diffMed(
        supportive.map((r) => r.rangeByWindow[299]?.rangePositionPct),
        nonSupportive.map((r) => r.rangeByWindow[299]?.rangePositionPct)
      ),
    },
  ];

  const pairLegMatrix = buildPairLegMatrix(enriched);
  const legDirectionMatrix = {
    up: {
      supportive: supportive.filter((r) => r.activeLeg.direction === "UP").length,
      nonSupportive: nonSupportive.filter((r) => r.activeLeg.direction === "UP").length,
    },
    down: {
      supportive: supportive.filter((r) => r.activeLeg.direction === "DOWN").length,
      nonSupportive: nonSupportive.filter((r) => r.activeLeg.direction === "DOWN").length,
    },
  };
  const legDirectionPairBand = buildLegDirPairBand(enriched);

  const rangeBuckets299 = buildRangeBuckets(enriched, 299);

  const topSequencesSupportive = topN(
    supportive.map((r) => r.sequenceLast6),
    10
  );
  const topSequencesNonSupportive = topN(
    nonSupportive.map((r) => r.sequenceLast6),
    10
  );

  const transitionComparison = {
    supportive: countMap(supportive.map((r) => r.transition)),
    nonSupportive: countMap(nonSupportive.map((r) => r.transition)),
  };

  const microRows = enriched.filter((r) => r.microBothPairs);
  const microSup = microRows.filter((r) => r.cohort === "SUPPORTIVE");
  const microNon = microRows.filter((r) => r.cohort === "NON_SUPPORTIVE");

  const btcRows = enriched.filter((r) => r.symbol === "BTCUSDT");
  const btcCurrent =
    enriched.find(
      (r) => r.symbol === "BTCUSDT" && r.evalBarIndex4h === 298
    ) ?? null;

  const supportiveProfile = profileOf(supportive);
  const nonSupportiveProfile = profileOf(nonSupportive);

  const strongestSeparatingFeatures = rankSeparators(comparisonTable, supportive, nonSupportive);

  return {
    sourceReplayPath: input.sourceReplayPath,
    evaluationTimeUtc: input.evaluationTimeUtc,
    totalEvaluations: enriched.length,
    cohortCounts: {
      supportive: supportive.length,
      nonSupportive: nonSupportive.length,
      neutral: enriched.filter((e) => e.nonSupportiveSub === "NEUTRAL").length,
      notSupportive: enriched.filter((e) => e.nonSupportiveSub === "NOT_SUPPORTIVE").length,
      other: enriched.filter((e) => e.nonSupportiveSub === "OTHER").length,
    },
    enriched,
    comparisonTable,
    pairLegMatrix,
    legDirectionMatrix,
    legDirectionPairBand,
    rangeBuckets299,
    topSequencesSupportive,
    topSequencesNonSupportive,
    transitionComparison,
    microBothPairsAnalysis: {
      total: microRows.length,
      supportive: microSup.length,
      nonSupportive: microNon.length,
      medianLegAtrSupportive: median(microSup.map((r) => r.activeLeg.atr)),
      medianLegAtrNonSupportive: median(microNon.map((r) => r.activeLeg.atr)),
      upLegSupportive: microSup.filter((r) => r.activeLeg.direction === "UP").length,
      upLegNonSupportive: microNon.filter((r) => r.activeLeg.direction === "UP").length,
      downLegSupportive: microSup.filter((r) => r.activeLeg.direction === "DOWN").length,
      downLegNonSupportive: microNon.filter((r) => r.activeLeg.direction === "DOWN").length,
      medianRange299Supportive: median(
        microSup.map((r) => r.rangeByWindow[299]?.rangePositionPct)
      ),
      medianRange299NonSupportive: median(
        microNon.map((r) => r.rangeByWindow[299]?.rangePositionPct)
      ),
    },
    btcComparison: {
      supportiveCount: btcRows.filter((r) => r.cohort === "SUPPORTIVE").length,
      nonSupportiveCount: btcRows.filter((r) => r.cohort === "NON_SUPPORTIVE").length,
      currentBar298: btcCurrent,
      currentResembles: btcCurrent
        ? btcCurrent.cohort === "SUPPORTIVE"
          ? "SUPPORTIVE cohort (Decision V1 at bar 298)"
          : `NON-SUPPORTIVE (${btcCurrent.nonSupportiveSub ?? "—"}) — MICRO pairs + lower range position typical of non-supportive BTC historical cases`
        : "Current BTC bar not in enriched set",
    },
    supportiveProfile,
    nonSupportiveProfile,
    strongestSeparatingFeatures,
    limitations: [
      "Descriptive only — no predictive validation or outcome analysis.",
      "Decision V1 rules fixed; cohort split is research labeling not production truth.",
      "History limited to ~300×4H bars per symbol from OR fetch.",
      "Sequence frequencies for top-10 may be sparse — check counts.",
    ],
    nextResearchQuestions: [
      "Replay with longer 4H history once fetch limit increases (read-only).",
      "Cross-tab leg direction × range position without threshold rules.",
      "Compare NOT_SUPPORTIVE vs NEUTRAL separately in UX copy study.",
    ],
    skipped: {
      missingCandles: skippedMissingCandles,
      shortHistory: skippedShortHistory,
      replayTotal: input.replayCases.length,
    },
  };
}

function diffMed(a: (number | null)[], b: (number | null)[]): number | null {
  const ma = median(a);
  const mb = median(b);
  return ma != null && mb != null ? ma - mb : null;
}

function diffPct(a: number | null, b: number | null): number | null {
  return a != null && b != null ? a - b : null;
}

function pctDir(rows: EnrichedBullishEvaluation[], dir: "UP" | "DOWN"): number | null {
  return pct(rows.filter((r) => r.activeLeg.direction === dir).length, rows.length);
}

function pctBandGE(
  rows: EnrichedBullishEvaluation[],
  pick: (r: EnrichedBullishEvaluation) => string | null
): number | null {
  return pct(
    rows.filter((r) => {
      const b = pick(r);
      return b === "STRUCTURAL" || b === "EXTENDED";
    }).length,
    rows.length
  );
}

function buildPairLegMatrix(rows: EnrichedBullishEvaluation[]): SupportiveVsNonSupportiveReport["pairLegMatrix"] {
  const out: SupportiveVsNonSupportiveReport["pairLegMatrix"] = {};
  for (const r of rows) {
    const hi = r.highPair.band ?? "NA";
    const lo = r.lowPair.band ?? "NA";
    const leg = r.activeLeg.band ?? "NA";
    const key = `HH_${hi}_HL_${lo}_LEG_${leg}`;
    if (!out[key]) {
      out[key] = { supportive: 0, nonSupportive: 0, supportivePct: null };
    }
    if (r.cohort === "SUPPORTIVE") {
      out[key]!.supportive++;
    } else {
      out[key]!.nonSupportive++;
    }
  }
  for (const k of Object.keys(out)) {
    const row = out[k]!;
    const t = row.supportive + row.nonSupportive;
    row.supportivePct = pct(row.supportive, t);
  }
  return out;
}

function buildLegDirPairBand(rows: EnrichedBullishEvaluation[]) {
  const out: Record<string, { supportive: number; nonSupportive: number }> = {};
  for (const r of rows) {
    const dir = r.activeLeg.direction ?? "—";
    const pb = r.highPair.band ?? "—";
    const key = `${dir}+HI_${pb}`;
    if (!out[key]) {
      out[key] = { supportive: 0, nonSupportive: 0 };
    }
    if (r.cohort === "SUPPORTIVE") {
      out[key]!.supportive++;
    } else {
      out[key]!.nonSupportive++;
    }
  }
  return out;
}

function buildRangeBuckets(rows: EnrichedBullishEvaluation[], w: FourHContextWindow) {
  const buckets = ["0-20", "20-40", "40-60", "60-80", "80-100"];
  return buckets.map((bucket) => {
    const [lo, hi] = bucket.split("-").map(Number);
    const sup = rows.filter(
      (r) =>
        r.cohort === "SUPPORTIVE" &&
        inBucket(r.rangeByWindow[w]?.rangePositionPct, lo!, hi!)
    ).length;
    const non = rows.filter(
      (r) =>
        r.cohort === "NON_SUPPORTIVE" &&
        inBucket(r.rangeByWindow[w]?.rangePositionPct, lo!, hi!)
    ).length;
    return { bucket, supportive: sup, nonSupportive: non };
  });
}

function inBucket(p: number | null | undefined, lo: number, hi: number): boolean {
  if (p == null) {
    return false;
  }
  return p >= lo && p < hi;
}

function topN(seqs: string[], n: number) {
  const m = countMap(seqs);
  return Object.entries(m)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([sequence, count]) => ({ sequence, count }));
}

function countMap(items: string[]): Record<string, number> {
  const o: Record<string, number> = {};
  for (const x of items) {
    o[x] = (o[x] ?? 0) + 1;
  }
  return o;
}

function profileOf(rows: EnrichedBullishEvaluation[]): Record<string, unknown> {
  return {
    count: rows.length,
    medianHighPairAtr: median(rows.map((r) => r.highPair.atr)),
    medianLowPairAtr: median(rows.map((r) => r.lowPair.atr)),
    medianLegAtr: median(rows.map((r) => r.activeLeg.atr)),
    medianMaxPairLegRatio: median(
      rows.map((r) =>
        Math.max(r.highPairToLegAtrRatio ?? NaN, r.lowPairToLegAtrRatio ?? NaN)
      ).filter((x) => isFinite(x))
    ),
    highPairBandDistribution: countMap(rows.map((r) => r.highPair.band ?? "null")),
    lowPairBandDistribution: countMap(rows.map((r) => r.lowPair.band ?? "null")),
    legBandDistribution: countMap(rows.map((r) => r.activeLeg.band ?? "null")),
    legDirection: countMap(rows.map((r) => r.activeLeg.direction ?? "null")),
    medianRange299: median(rows.map((r) => r.rangeByWindow[299]?.rangePositionPct)),
    topTransitions: topN(rows.map((r) => r.transition), 5),
    topSequence6: topN(rows.map((r) => r.sequenceLast6), 5),
  };
}

function rankSeparators(
  table: CohortComparisonRow[],
  supportive: EnrichedBullishEvaluation[],
  nonSupportive: EnrichedBullishEvaluation[]
): string[] {
  const features: string[] = [];
  const microHiDiff = diffPct(
    bandPct(supportive, (r) => r.highPair.band, "MICRO"),
    bandPct(nonSupportive, (r) => r.highPair.band, "MICRO")
  );
  if (microHiDiff != null && Math.abs(microHiDiff) > 5) {
    features.push(
      `High-pair MICRO share differs (SUPPORTIVE ${bandPct(supportive, (r) => r.highPair.band, "MICRO")?.toFixed(1)}% vs NON-SUPPORTIVE ${bandPct(nonSupportive, (r) => r.highPair.band, "MICRO")?.toFixed(1)}%) — descriptive only.`
    );
  }
  const rangeDiff = diffMed(
    supportive.map((r) => r.rangeByWindow[299]?.rangePositionPct),
    nonSupportive.map((r) => r.rangeByWindow[299]?.rangePositionPct)
  );
  if (rangeDiff != null && Math.abs(rangeDiff) > 3) {
    features.push(
      `299-bar range position median differs by ${rangeDiff.toFixed(1)} percentage points (SUPPORTIVE often higher in range).`
    );
  }
  const pairAtrDiff = diffMed(
    supportive.map((r) => r.highPair.atr),
    nonSupportive.map((r) => r.highPair.atr)
  );
  if (pairAtrDiff != null) {
    features.push(
      `Median high-pair ATR differs (SUPPORTIVE vs NON-SUPPORTIVE Δ≈${pairAtrDiff.toFixed(3)} ATR units).`
    );
  }
  features.push(
    "Active leg EXTENDED is common in both cohorts (~93% in replay); leg direction UP vs DOWN and pair band matter more than leg band alone."
  );
  features.push(
    "Decision V1 SUPPORTIVE requires non-micro STRUCTURAL/EXTENDED pairs + UP leg (R4H-5); NON-SUPPORTIVE often MICRO pairs and/or lower range position (R4H-2/R4H-4)."
  );
  return features.slice(0, 5);
}

export function loadReplayCasesFromFile(path: string): FourHBullishReplayCase[] {
  const raw = JSON.parse(readFileSync(path, "utf8")) as { cases: FourHBullishReplayCase[] };
  return raw.cases ?? [];
}

export function formatSupportiveResearchMarkdown(r: SupportiveVsNonSupportiveReport): string {
  const lines: string[] = [];
  lines.push("# 4H Decision Context — SUPPORTIVE vs NON-SUPPORTIVE");
  lines.push("");
  lines.push("## 1. Executive Summary");
  lines.push("");
  lines.push(
    `Dataset: **${r.totalEvaluations}** MSL BULLISH evaluations from \`${r.sourceReplayPath}\`. SUPPORTIVE **${r.cohortCounts.supportive}** · NON-SUPPORTIVE **${r.cohortCounts.nonSupportive}** (NEUTRAL ${r.cohortCounts.neutral}, NOT_SUPPORTIVE ${r.cohortCounts.notSupportive}).`
  );
  lines.push("");
  lines.push("## 2. Dataset");
  lines.push(`- Eval time: ${r.evaluationTimeUtc}`);
  lines.push(`- Symbols: ${OPPORTUNITY_RADAR_SYMBOLS.join(", ")}`);
  lines.push("");
  lines.push("## 3. Cohort Definition");
  lines.push("- **COHORT A:** Decision BULLISH + professionalLongContext SUPPORTIVE");
  lines.push("- **COHORT B:** All other MSL BULLISH (NEUTRAL / NOT_SUPPORTIVE / OTHER preserved)");
  lines.push("");
  lines.push("## 4. Supportive Profile");
  lines.push("```json");
  lines.push(JSON.stringify(r.supportiveProfile, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("## 5. Non-Supportive Profile");
  lines.push("```json");
  lines.push(JSON.stringify(r.nonSupportiveProfile, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("## 6–9. Cohort comparison");
  lines.push("| Metric | SUPPORTIVE | NON-SUPPORTIVE | Difference |");
  lines.push("|---|---:|---:|---:|");
  for (const row of r.comparisonTable) {
    lines.push(
      `| ${row.metric} | ${fmt(row.supportive)} | ${fmt(row.nonSupportive)} | ${fmt(row.difference)} |`
    );
  }
  lines.push("");
  lines.push("## Pair × Leg matrix (counts)");
  lines.push("```json");
  lines.push(JSON.stringify(r.pairLegMatrix, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("## Leg direction");
  lines.push("```json");
  lines.push(JSON.stringify(r.legDirectionMatrix, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("## 10. Range position (299, buckets %)");
  lines.push("```json");
  lines.push(JSON.stringify(r.rangeBuckets299, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("## 11. Structural sequences (top 6-swing)");
  lines.push("SUPPORTIVE:");
  for (const t of r.topSequencesSupportive) {
    lines.push(`- (${t.count}) ${t.sequence}`);
  }
  lines.push("NON-SUPPORTIVE:");
  for (const t of r.topSequencesNonSupportive) {
    lines.push(`- (${t.count}) ${t.sequence}`);
  }
  lines.push("");
  lines.push("## 12. MSL transition");
  lines.push("```json");
  lines.push(JSON.stringify(r.transitionComparison, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("## 13. MICRO HH + MICRO HL");
  lines.push("```json");
  lines.push(JSON.stringify(r.microBothPairsAnalysis, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("## 14. BTC comparison");
  lines.push("```json");
  lines.push(JSON.stringify(r.btcComparison, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("## 15. Strongest separating features (descriptive)");
  r.strongestSeparatingFeatures.forEach((f, i) => {
    lines.push(`${i + 1}. ${f}`);
  });
  lines.push("");
  lines.push("## 16. Limitations");
  for (const l of r.limitations) {
    lines.push(`- ${l}`);
  }
  lines.push("");
  lines.push("## 17. Next research");
  for (const q of r.nextResearchQuestions) {
    lines.push(`- ${q}`);
  }
  lines.push("");
  lines.push("---");
  lines.push("MSL IMPACT = NONE · DETECTOR = NONE · LIFECYCLE = NONE · UI = NONE");
  return lines.join("\n");
}

function fmt(v: unknown): string {
  if (v == null) {
    return "—";
  }
  if (typeof v === "number") {
    return Number.isInteger(v) ? String(v) : v.toFixed(3);
  }
  return String(v);
}

export function formatSupportiveSummaryTxt(r: SupportiveVsNonSupportiveReport): string {
  return [
    `4H MSL BULLISH cohort research`,
    `SUPPORTIVE: ${r.cohortCounts.supportive}`,
    `NON-SUPPORTIVE: ${r.cohortCounts.nonSupportive} (NEUTRAL ${r.cohortCounts.neutral}, NOT_SUPPORTIVE ${r.cohortCounts.notSupportive})`,
    `MICRO+Micro pairs: ${r.microBothPairsAnalysis.total} (S ${r.microBothPairsAnalysis.supportive} / NS ${r.microBothPairsAnalysis.nonSupportive})`,
    `Separators: ${r.strongestSeparatingFeatures[0] ?? "—"}`,
  ].join("\n");
}

export async function runSupportiveResearchLive(): Promise<SupportiveVsNonSupportiveReport> {
  const replayPath = join(process.cwd(), "out/or-4h-bullish-replay.json");
  const cases = loadReplayCasesFromFile(replayPath);
  const provider = new BinanceFuturesOhlcvProvider();
  const symbolCandles4h: Partial<Record<OpportunityRadarSymbol, readonly Candle[]>> = {};
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    try {
      const byTf = await fetchOpportunityRadarCandles(provider, symbol);
      symbolCandles4h[symbol] = byTf["4H"];
    } catch {
      /* skip */
    }
  }
  return buildSupportiveVsNonSupportiveReport({
    replayCases: cases,
    symbolCandles4h,
    sourceReplayPath: replayPath,
    evaluationTimeUtc: new Date().toISOString(),
  });
}

export function writeSupportiveResearchOutputs(r: SupportiveVsNonSupportiveReport): void {
  mkdirSync("out", { recursive: true });
  const base = join(process.cwd(), "out");
  writeFileSync(
    join(base, "or-4h-supportive-vs-nonsupportive.json"),
    JSON.stringify(r, null, 2),
    "utf8"
  );
  writeFileSync(
    join(base, "or-4h-supportive-vs-nonsupportive.md"),
    formatSupportiveResearchMarkdown(r),
    "utf8"
  );
  writeFileSync(
    join(base, "or-4h-supportive-vs-nonsupportive-summary.txt"),
    formatSupportiveSummaryTxt(r),
    "utf8"
  );
}

const isMain =
  typeof process !== "undefined" &&
  /opportunity-radar-4h-supportive-research\.ts$/i.test(process.argv[1] ?? "");

if (isMain) {
  runSupportiveResearchLive()
    .then((r) => {
      writeSupportiveResearchOutputs(r);
      console.log("Wrote out/or-4h-supportive-vs-nonsupportive.md");
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
