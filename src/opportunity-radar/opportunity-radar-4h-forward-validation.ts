/**
 * READ-ONLY: Forward structural validation for 4H MSL BULLISH cohorts.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Candle } from "../wave/types";
import type { TrendDirection } from "../wave/types";
import { BinanceFuturesOhlcvProvider } from "../providers/binance-ohlcv";
import { buildTimeframeStructureSnapshot } from "./opportunity-radar-structure";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import { describeLocationForSnapshot } from "./opportunity-radar-location";
import {
  activeLegFromSwings,
  pairRowFromSnapshot,
} from "./opportunity-radar-structural-validation";
import { computeRangeWindowMetrics } from "./opportunity-radar-4h-supportive-research";
import type { EnrichedBullishEvaluation } from "./opportunity-radar-4h-supportive-research";
import type { CohortKind } from "./opportunity-radar-4h-supportive-research";
import { OPPORTUNITY_RADAR_SWING_CONFIG, OPPORTUNITY_RADAR_SYMBOLS } from "./opportunity-radar-config";

export const FORWARD_4H_OFFSETS = [1, 3, 6, 12, 24] as const;
export type Forward4hOffset = (typeof FORWARD_4H_OFFSETS)[number];

const EXTENDED_4H_LIMIT = 1000;

export interface StructuralCheckpointSnapshot {
  offsetBars: Forward4hOffset | 0;
  status: "OK" | "UNAVAILABLE";
  evalBarIndex: number;
  evaluationTimestampUtc: string;
  mslTrend: TrendDirection | null;
  latestHighLabel: string | null;
  latestLowLabel: string | null;
  lastSwingType: string | null;
  bosCount: number | null;
  chochCount: number | null;
  latestBos: string | null;
  latestChoch: string | null;
  activeLegDirection: "UP" | "DOWN" | null;
  activeLegBand: string | null;
  referenceSh: number | null;
  referenceSl: number | null;
  rangePosition299Pct: number | null;
  close: number | null;
}

export interface ForwardStructuralCase {
  symbol: string;
  evaluationTimestampUtc: string;
  cohort: CohortKind;
  nonSupportiveSub: string | null;
  t0BarIndexExtended: number;
  t0: StructuralCheckpointSnapshot;
  forward: Record<Forward4hOffset, StructuralCheckpointSnapshot>;
  outcomes: {
    closeChangePct: Record<Forward4hOffset, number | null>;
    trendStillBullish: Record<Forward4hOffset, boolean | null>;
    trendBearish: Record<Forward4hOffset, boolean | null>;
    stillHHHL: Record<Forward4hOffset, boolean | null>;
    priceBelowT0Sl: Record<Forward4hOffset, boolean | null>;
  };
}

export interface ForwardValidationReport {
  evaluationTimeUtc: string;
  sourceCohortPath: string;
  extendedCandleLimit: number;
  forwardOffsets: readonly Forward4hOffset[];
  totalCases: number;
  unavailableByOffset: Record<string, number>;
  cases: ForwardStructuralCase[];
  cohortComparison: Record<
    string,
    {
      supportive: number | null;
      nonSupportive: number | null;
      difference: number | null;
    }
  >;
  checkpointTables: Record<
    Forward4hOffset,
    {
      supportiveStillBullishPct: number | null;
      nonSupportiveStillBullishPct: number | null;
      supportiveBearishPct: number | null;
      nonSupportiveBearishPct: number | null;
      supportiveMedianCloseChangePct: number | null;
      nonSupportiveMedianCloseChangePct: number | null;
      supportiveStillHHHLPct: number | null;
      nonSupportiveStillHHHLPct: number | null;
      nSupportive: number;
      nNonSupportive: number;
      nUnavailableSupportive: number;
      nUnavailableNonSupportive: number;
    }
  >;
  researchAnswers: Record<string, string>;
  limitations: string[];
  nextResearch: string[];
}

export function findEvalBarIndex(
  candles: readonly Candle[],
  evaluationTimestampUtc: string
): number {
  const target = Date.parse(evaluationTimestampUtc);
  if (!Number.isFinite(target)) {
    return -1;
  }
  for (let i = 0; i < candles.length; i++) {
    if (candles[i]!.time === target) {
      return i;
    }
  }
  for (let i = candles.length - 1; i >= 0; i--) {
    if (candles[i]!.time <= target) {
      return i;
    }
  }
  return -1;
}

export function buildStructuralCheckpoint(
  symbol: string,
  candles: readonly Candle[],
  endBarIndex: number,
  offsetBars: Forward4hOffset | 0
): StructuralCheckpointSnapshot {
  if (
    !Array.isArray(candles) ||
    endBarIndex < 0 ||
    endBarIndex >= candles.length
  ) {
    return unavailableCheckpoint(offsetBars);
  }
  const slice = candles.slice(0, endBarIndex + 1);
  const E = slice.length - 1;
  const snap = buildTimeframeStructureSnapshot("4H", slice);
  const msl = buildMarketStructureSnapshotAtBar({
    candles: [...slice],
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  const loc = describeLocationForSnapshot(
    msl,
    E,
    slice[E]!.close,
    "4H"
  );
  const leg = activeLegFromSwings(symbol as import("./opportunity-radar-types").OpportunityRadarSymbol, "4H", msl.confirmedSwings, slice);
  const range = computeRangeWindowMetrics(candles, endBarIndex, 299);
  const bos =
    snap.latestBosDirection && snap.latestBosBarIndex != null
      ? `BOS ${snap.latestBosDirection} @${snap.latestBosBarIndex}`
      : null;
  const choch =
    snap.latestChochDirection && snap.latestChochBarIndex != null
      ? `CHoCH ${snap.latestChochDirection} @${snap.latestChochBarIndex}`
      : null;
  return {
    offsetBars,
    status: "OK",
    evalBarIndex: endBarIndex,
    evaluationTimestampUtc: new Date(slice[E]!.time).toISOString(),
    mslTrend: snap.trendContext,
    latestHighLabel:
      snap.highStructureLabels[snap.highStructureLabels.length - 1] ?? null,
    latestLowLabel:
      snap.lowStructureLabels[snap.lowStructureLabels.length - 1] ?? null,
    lastSwingType: snap.latestConfirmedSwingType,
    bosCount: snap.bosCount,
    chochCount: snap.chochCount,
    latestBos: bos,
    latestChoch: choch,
    activeLegDirection: leg?.direction ?? null,
    activeLegBand: leg?.band ?? null,
    referenceSh: loc?.referenceSh ?? null,
    referenceSl: loc?.referenceSl ?? null,
    rangePosition299Pct: range?.rangePositionPct ?? null,
    close: slice[E]!.close,
  };
}

function unavailableCheckpoint(
  offsetBars: Forward4hOffset | 0
): StructuralCheckpointSnapshot {
  return {
    offsetBars,
    status: "UNAVAILABLE",
    evalBarIndex: -1,
    evaluationTimestampUtc: "",
    mslTrend: null,
    latestHighLabel: null,
    latestLowLabel: null,
    lastSwingType: null,
    bosCount: null,
    chochCount: null,
    latestBos: null,
    latestChoch: null,
    activeLegDirection: null,
    activeLegBand: null,
    referenceSh: null,
    referenceSl: null,
    rangePosition299Pct: null,
    close: null,
  };
}

export function buildForwardStructuralCase(
  enriched: EnrichedBullishEvaluation,
  candlesExtended: readonly Candle[]
): ForwardStructuralCase | null {
  const E0 = findEvalBarIndex(candlesExtended, enriched.evaluationTimestampUtc);
  if (E0 < 0) {
    return null;
  }
  const t0 = buildStructuralCheckpoint(enriched.symbol, candlesExtended, E0, 0);
  const forward = {} as Record<Forward4hOffset, StructuralCheckpointSnapshot>;
  for (const off of FORWARD_4H_OFFSETS) {
    const end = E0 + off;
    if (end >= candlesExtended.length) {
      forward[off] = unavailableCheckpoint(off);
    } else {
      forward[off] = buildStructuralCheckpoint(
        enriched.symbol,
        candlesExtended,
        end,
        off
      );
    }
  }
  const closeChangePct = {} as Record<Forward4hOffset, number | null>;
  const trendStillBullish = {} as Record<Forward4hOffset, boolean | null>;
  const trendBearish = {} as Record<Forward4hOffset, boolean | null>;
  const stillHHHL = {} as Record<Forward4hOffset, boolean | null>;
  const priceBelowT0Sl = {} as Record<Forward4hOffset, boolean | null>;
  const t0Close = t0.close;
  const t0Sl = t0.referenceSl;
  for (const off of FORWARD_4H_OFFSETS) {
    const cp = forward[off];
    if (cp.status === "UNAVAILABLE" || t0Close == null || cp.close == null) {
      closeChangePct[off] = null;
      trendStillBullish[off] = null;
      trendBearish[off] = null;
      stillHHHL[off] = null;
      priceBelowT0Sl[off] = null;
      continue;
    }
    closeChangePct[off] = ((cp.close - t0Close) / t0Close) * 100;
    trendStillBullish[off] = cp.mslTrend === "BULLISH";
    trendBearish[off] = cp.mslTrend === "BEARISH";
    stillHHHL[off] =
      cp.latestHighLabel === "HH" && cp.latestLowLabel === "HL";
    priceBelowT0Sl[off] =
      t0Sl != null ? cp.close != null && cp.close < t0Sl : null;
  }
  return {
    symbol: enriched.symbol,
    evaluationTimestampUtc: enriched.evaluationTimestampUtc,
    cohort: enriched.cohort,
    nonSupportiveSub: enriched.nonSupportiveSub,
    t0BarIndexExtended: E0,
    t0,
    forward,
    outcomes: {
      closeChangePct,
      trendStillBullish,
      trendBearish,
      stillHHHL,
      priceBelowT0Sl,
    },
  };
}

function pct(n: number, d: number): number | null {
  return d > 0 ? (n / d) * 100 : null;
}

export function median(nums: (number | null)[]): number | null {
  const v = nums.filter((x): x is number => x != null && isFinite(x)).sort((a, b) => a - b);
  if (!v.length) {
    return null;
  }
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m]! : (v[m - 1]! + v[m]!) / 2;
}

export function percentile(nums: (number | null)[], p: number): number | null {
  const v = nums.filter((x): x is number => x != null && isFinite(x)).sort((a, b) => a - b);
  if (!v.length) {
    return null;
  }
  const idx = (p / 100) * (v.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) {
    return v[lo]!;
  }
  const w = idx - lo;
  return v[lo]! * (1 - w) + v[hi]! * w;
}

/** Descriptive path excursion from T0 close over bars (E+1)…(E+N); not a trade metric. */
export function computeForwardPathExcursion(
  candles: readonly Candle[],
  evalBarIndexT0: number,
  forwardBars: number,
  t0Close: number
): { mfePct: number; maePct: number } | null {
  if (!Array.isArray(candles) || t0Close <= 0 || forwardBars < 1) {
    return null;
  }
  const start = evalBarIndexT0 + 1;
  const end = evalBarIndexT0 + forwardBars;
  if (start >= candles.length || end >= candles.length) {
    return null;
  }
  let maxHigh = -Infinity;
  let minLow = Infinity;
  for (let i = start; i <= end; i++) {
    maxHigh = Math.max(maxHigh, candles[i]!.high);
    minLow = Math.min(minLow, candles[i]!.low);
  }
  if (!isFinite(maxHigh) || !isFinite(minLow)) {
    return null;
  }
  return {
    mfePct: ((maxHigh - t0Close) / t0Close) * 100,
    maePct: ((t0Close - minLow) / t0Close) * 100,
  };
}

export type ForwardStructureTrajectory =
  | "STRUCTURE_IMPROVING"
  | "STRUCTURE_STABLE"
  | "STRUCTURE_DETERIORATING";

export function t0HadHHHL(t0: StructuralCheckpointSnapshot): boolean {
  return t0.latestHighLabel === "HH" && t0.latestLowLabel === "HL";
}

/** Forward structural trajectory vs T0 HH+HL baseline (research-only labels). */
export function classifyForwardStructureTrajectory(input: {
  t0: StructuralCheckpointSnapshot;
  checkpointAvailable: boolean;
  trendStillBullish: boolean | null;
  trendBearish: boolean | null;
  stillHHHL: boolean | null;
}): ForwardStructureTrajectory | null {
  if (!input.checkpointAvailable || input.trendStillBullish == null) {
    return null;
  }
  if (input.trendBearish || !input.trendStillBullish) {
    return "STRUCTURE_DETERIORATING";
  }
  if (input.stillHHHL) {
    return t0HadHHHL(input.t0) ? "STRUCTURE_STABLE" : "STRUCTURE_IMPROVING";
  }
  return "STRUCTURE_DETERIORATING";
}

export function buildForwardValidationReport(input: {
  enriched: EnrichedBullishEvaluation[];
  candlesBySymbol: Partial<Record<string, readonly Candle[]>>;
  evaluationTimeUtc: string;
  sourceCohortPath: string;
}): ForwardValidationReport {
  const cases: ForwardStructuralCase[] = [];
  const unavailableByOffset: Record<string, number> = {};
  for (const off of FORWARD_4H_OFFSETS) {
    unavailableByOffset[`T+${off}`] = 0;
  }
  for (const e of input.enriched) {
    const candles = input.candlesBySymbol[e.symbol];
    if (!candles) {
      continue;
    }
    const fc = buildForwardStructuralCase(e, candles);
    if (!fc) {
      continue;
    }
    cases.push(fc);
    for (const off of FORWARD_4H_OFFSETS) {
      if (fc.forward[off].status === "UNAVAILABLE") {
        unavailableByOffset[`T+${off}`] = (unavailableByOffset[`T+${off}`] ?? 0) + 1;
      }
    }
  }

  const sup = cases.filter((c) => c.cohort === "SUPPORTIVE");
  const non = cases.filter((c) => c.cohort === "NON_SUPPORTIVE");

  const checkpointTables = {} as ForwardValidationReport["checkpointTables"];
  for (const off of FORWARD_4H_OFFSETS) {
    checkpointTables[off] = checkpointStats(sup, non, off);
  }

  const t6 = checkpointTables[6]!;
  const researchAnswers: Record<string, string> = {
    Q1_supportive_more_bullish_forward: describeCompare(
      "MSL still BULLISH",
      t6.supportiveStillBullishPct,
      t6.nonSupportiveStillBullishPct
    ),
    Q2_structure_HH_HL_persistence: describeCompare(
      "HH+HL labels retained",
      t6.supportiveStillHHHLPct,
      t6.nonSupportiveStillHHHLPct
    ),
    Q3_bearish_flip: describeCompare(
      "MSL BEARISH",
      t6.supportiveBearishPct,
      t6.nonSupportiveBearishPct
    ),
    Q4_close_change_descriptive: describeCompare(
      "Median close change % (not a trade metric)",
      t6.supportiveMedianCloseChangePct,
      t6.nonSupportiveMedianCloseChangePct
    ),
    Q5_data_limit: `UNAVAILABLE counts rise at T+24 because extended fetch uses ${EXTENDED_4H_LIMIT} closed 4H bars; evaluations near series end lack future bars.`,
  };

  return {
    evaluationTimeUtc: input.evaluationTimeUtc,
    sourceCohortPath: input.sourceCohortPath,
    extendedCandleLimit: EXTENDED_4H_LIMIT,
    forwardOffsets: FORWARD_4H_OFFSETS,
    totalCases: cases.length,
    unavailableByOffset,
    cases,
    cohortComparison: flattenCheckpointCompare(checkpointTables),
    checkpointTables,
    researchAnswers,
    limitations: [
      "Forward snapshots use MSL on candles[0..T+N] only; T0 classification frozen from prior cohort JSON.",
      "Close change is descriptive price movement, not TP/SL/PnL/win-rate validation.",
      "Extended history may not cover full T+24 for all evaluations.",
      "No statistical significance claims.",
    ],
    nextResearch: [
      "Longer Binance history fetch for deeper T+24 coverage (read-only).",
      "Separate NOT_SUPPORTIVE (9) vs NEUTRAL forward paths.",
      "Event-level BOS/CHoCH after T0 (delta) as descriptive follow-up.",
    ],
  };
}

function checkpointStats(
  sup: ForwardStructuralCase[],
  non: ForwardStructuralCase[],
  off: Forward4hOffset
) {
  const avail = (list: ForwardStructuralCase[]) =>
    list.filter((c) => c.forward[off].status === "OK");
  const s = avail(sup);
  const n = avail(non);
  return {
    supportiveStillBullishPct: pct(
      s.filter((c) => c.outcomes.trendStillBullish[off] === true).length,
      s.length
    ),
    nonSupportiveStillBullishPct: pct(
      n.filter((c) => c.outcomes.trendStillBullish[off] === true).length,
      n.length
    ),
    supportiveBearishPct: pct(
      s.filter((c) => c.outcomes.trendBearish[off] === true).length,
      s.length
    ),
    nonSupportiveBearishPct: pct(
      n.filter((c) => c.outcomes.trendBearish[off] === true).length,
      n.length
    ),
    supportiveMedianCloseChangePct: median(
      s.map((c) => c.outcomes.closeChangePct[off])
    ),
    nonSupportiveMedianCloseChangePct: median(
      n.map((c) => c.outcomes.closeChangePct[off])
    ),
    supportiveStillHHHLPct: pct(
      s.filter((c) => c.outcomes.stillHHHL[off] === true).length,
      s.length
    ),
    nonSupportiveStillHHHLPct: pct(
      n.filter((c) => c.outcomes.stillHHHL[off] === true).length,
      n.length
    ),
    nSupportive: sup.length,
    nNonSupportive: non.length,
    nUnavailableSupportive: sup.length - s.length,
    nUnavailableNonSupportive: non.length - n.length,
  };
}

function describeCompare(
  label: string,
  a: number | null,
  b: number | null
): string {
  if (a == null || b == null) {
    return `${label}: insufficient forward data.`;
  }
  return `${label} at T+6 — SUPPORTIVE ${a.toFixed(1)}% vs NON-SUPPORTIVE ${b.toFixed(1)}% (descriptive).`;
}

function flattenCheckpointCompare(
  tables: ForwardValidationReport["checkpointTables"]
): ForwardValidationReport["cohortComparison"] {
  const out: ForwardValidationReport["cohortComparison"] = {};
  for (const off of FORWARD_4H_OFFSETS) {
    const t = tables[off]!;
    out[`T+${off} still BULLISH %`] = {
      supportive: t.supportiveStillBullishPct,
      nonSupportive: t.nonSupportiveStillBullishPct,
      difference:
        t.supportiveStillBullishPct != null &&
        t.nonSupportiveStillBullishPct != null
          ? t.supportiveStillBullishPct - t.nonSupportiveStillBullishPct
          : null,
    };
  }
  return out;
}

export function loadEnrichedFromSupportiveJson(path: string): EnrichedBullishEvaluation[] {
  const raw = JSON.parse(readFileSync(path, "utf8")) as {
    enriched: EnrichedBullishEvaluation[];
  };
  return raw.enriched ?? [];
}

export function formatForwardValidationMarkdown(r: ForwardValidationReport): string {
  const lines: string[] = [];
  lines.push("# 4H Forward Structural Validation — SUPPORTIVE vs NON-SUPPORTIVE");
  lines.push("");
  lines.push("## Executive Summary");
  lines.push(`Cases: **${r.totalCases}** · Extended 4H limit **${r.extendedCandleLimit}** · Offsets: ${r.forwardOffsets.join(", ")} bars.`);
  lines.push("");
  for (const [k, v] of Object.entries(r.researchAnswers)) {
    lines.push(`- **${k}:** ${v}`);
  }
  lines.push("");
  lines.push("## UNAVAILABLE by offset");
  lines.push("```json");
  lines.push(JSON.stringify(r.unavailableByOffset, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("## Checkpoint tables");
  for (const off of FORWARD_4H_OFFSETS) {
    lines.push(`### T+${off} (≈${off * 4}h)`);
    lines.push("```json");
    lines.push(JSON.stringify(r.checkpointTables[off], null, 2));
    lines.push("```");
  }
  lines.push("");
  lines.push("## Cohort comparison (still BULLISH %)");
  lines.push("```json");
  lines.push(JSON.stringify(r.cohortComparison, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("## Limitations");
  for (const l of r.limitations) {
    lines.push(`- ${l}`);
  }
  lines.push("");
  lines.push("---");
  lines.push("MSL IMPACT = NONE · DETECTOR = NONE · PRODUCTION = NONE");
  return lines.join("\n");
}

export async function runForwardValidationLive(): Promise<ForwardValidationReport> {
  const cohortPath = join(process.cwd(), "out/or-4h-supportive-vs-nonsupportive.json");
  const enriched = loadEnrichedFromSupportiveJson(cohortPath);
  const provider = new BinanceFuturesOhlcvProvider();
  const candlesBySymbol: Partial<Record<string, readonly Candle[]>> = {};
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    try {
      candlesBySymbol[symbol] = await provider.getCandles(symbol, "4h", EXTENDED_4H_LIMIT);
    } catch {
      /* skip */
    }
  }
  return buildForwardValidationReport({
    enriched,
    candlesBySymbol,
    evaluationTimeUtc: new Date().toISOString(),
    sourceCohortPath: cohortPath,
  });
}

export function writeForwardValidationOutputs(r: ForwardValidationReport): void {
  mkdirSync("out", { recursive: true });
  const base = join(process.cwd(), "out");
  writeFileSync(
    join(base, "or-4h-forward-structural-validation.json"),
    JSON.stringify(r, null, 2),
    "utf8"
  );
  writeFileSync(
    join(base, "or-4h-forward-structural-validation.md"),
    formatForwardValidationMarkdown(r),
    "utf8"
  );
}

const isMain =
  typeof process !== "undefined" &&
  /opportunity-radar-4h-forward-validation\.ts$/i.test(process.argv[1] ?? "");

if (isMain) {
  runForwardValidationLive()
    .then((r) => {
      writeForwardValidationOutputs(r);
      console.log(`Wrote forward validation (${r.totalCases} cases)`);
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
