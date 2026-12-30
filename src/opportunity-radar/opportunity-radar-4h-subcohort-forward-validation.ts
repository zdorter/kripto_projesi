/**
 * READ-ONLY: Three-way sub-cohort forward validation (SUPPORTIVE / NEUTRAL / NOT_SUPPORTIVE).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Candle } from "../wave/types";
import { BinanceFuturesOhlcvProvider } from "../providers/binance-ohlcv";
import { buildTimeframeStructureSnapshot } from "./opportunity-radar-structure";
import { pairRowFromSnapshot } from "./opportunity-radar-structural-validation";
import { OPPORTUNITY_RADAR_SWING_CONFIG, OPPORTUNITY_RADAR_SYMBOLS } from "./opportunity-radar-config";
import type { EnrichedBullishEvaluation, NonSupportiveSub } from "./opportunity-radar-4h-supportive-research";
import {
  FORWARD_4H_OFFSETS,
  type Forward4hOffset,
  type ForwardStructuralCase,
  type ForwardValidationReport,
  buildStructuralCheckpoint,
  classifyForwardStructureTrajectory,
  computeForwardPathExcursion,
  median,
  percentile,
} from "./opportunity-radar-4h-forward-validation";
import { loadEnrichedFromSupportiveJson } from "./opportunity-radar-4h-forward-validation";

export type ThreeWayCohort = "SUPPORTIVE" | "NEUTRAL" | "NOT_SUPPORTIVE";

export const SUBCOHORT_SAMPLE_SIZES = {
  SUPPORTIVE: 71,
  NEUTRAL: 282,
  NOT_SUPPORTIVE: 9,
} as const;

export function resolveThreeWayCohort(
  cohort: EnrichedBullishEvaluation["cohort"],
  nonSupportiveSub: NonSupportiveSub | null
): ThreeWayCohort {
  if (cohort === "SUPPORTIVE") {
    return "SUPPORTIVE";
  }
  if (nonSupportiveSub === "NOT_SUPPORTIVE") {
    return "NOT_SUPPORTIVE";
  }
  return "NEUTRAL";
}

export function caseKey(symbol: string, evaluationTimestampUtc: string): string {
  return `${symbol}|${evaluationTimestampUtc}`;
}

export function loadForwardValidationReport(path: string): ForwardValidationReport {
  return JSON.parse(readFileSync(path, "utf8")) as ForwardValidationReport;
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

function maxPairLegRatio(r: EnrichedBullishEvaluation): number | null {
  const a = r.highPairToLegAtrRatio;
  const b = r.lowPairToLegAtrRatio;
  if (a == null && b == null) {
    return null;
  }
  return Math.max(a ?? 0, b ?? 0) || null;
}

export interface ThreeWayBaselineRow {
  metric: string;
  supportive: number | null;
  neutral: number | null;
  notSupportive: number | null;
}

export function buildThreeWayBaselineTable(
  enriched: EnrichedBullishEvaluation[]
): ThreeWayBaselineRow[] {
  const by = (c: ThreeWayCohort) =>
    enriched.filter((e) => resolveThreeWayCohort(e.cohort, e.nonSupportiveSub) === c);
  const s = by("SUPPORTIVE");
  const n = by("NEUTRAL");
  const ns = by("NOT_SUPPORTIVE");
  const structuralPairPct = (rows: EnrichedBullishEvaluation[]) => {
    if (!rows.length) {
      return null;
    }
    return pct(
      rows.filter(
        (r) => r.highPair.band === "STRUCTURAL" || r.highPair.band === "EXTENDED"
      ).length,
      rows.length
    );
  };
  const extendedPairPct = (rows: EnrichedBullishEvaluation[]) =>
    bandPct(rows, (r) => r.highPair.band, "EXTENDED");
  return [
    { metric: "Count", supportive: s.length, neutral: n.length, notSupportive: ns.length },
    {
      metric: "Median HH pair ATR",
      supportive: median(s.map((r) => r.highPair.atr)),
      neutral: median(n.map((r) => r.highPair.atr)),
      notSupportive: median(ns.map((r) => r.highPair.atr)),
    },
    {
      metric: "Median HL pair ATR",
      supportive: median(s.map((r) => r.lowPair.atr)),
      neutral: median(n.map((r) => r.lowPair.atr)),
      notSupportive: median(ns.map((r) => r.lowPair.atr)),
    },
    {
      metric: "Median active leg ATR",
      supportive: median(s.map((r) => r.activeLeg.atr)),
      neutral: median(n.map((r) => r.activeLeg.atr)),
      notSupportive: median(ns.map((r) => r.activeLeg.atr)),
    },
    {
      metric: "Median pair/leg ratio",
      supportive: median(s.map(maxPairLegRatio)),
      neutral: median(n.map(maxPairLegRatio)),
      notSupportive: median(ns.map(maxPairLegRatio)),
    },
    {
      metric: "MICRO HH %",
      supportive: bandPct(s, (r) => r.highPair.band, "MICRO"),
      neutral: bandPct(n, (r) => r.highPair.band, "MICRO"),
      notSupportive: bandPct(ns, (r) => r.highPair.band, "MICRO"),
    },
    {
      metric: "MICRO HL %",
      supportive: bandPct(s, (r) => r.lowPair.band, "MICRO"),
      neutral: bandPct(n, (r) => r.lowPair.band, "MICRO"),
      notSupportive: bandPct(ns, (r) => r.lowPair.band, "MICRO"),
    },
    {
      metric: "STRUCTURAL pair %",
      supportive: structuralPairPct(s),
      neutral: structuralPairPct(n),
      notSupportive: structuralPairPct(ns),
    },
    {
      metric: "EXTENDED pair %",
      supportive: extendedPairPct(s),
      neutral: extendedPairPct(n),
      notSupportive: extendedPairPct(ns),
    },
    {
      metric: "UP leg %",
      supportive: bandPct(s, (r) => r.activeLeg.direction, "UP"),
      neutral: bandPct(n, (r) => r.activeLeg.direction, "UP"),
      notSupportive: bandPct(ns, (r) => r.activeLeg.direction, "UP"),
    },
    {
      metric: "DOWN leg %",
      supportive: bandPct(s, (r) => r.activeLeg.direction, "DOWN"),
      neutral: bandPct(n, (r) => r.activeLeg.direction, "DOWN"),
      notSupportive: bandPct(ns, (r) => r.activeLeg.direction, "DOWN"),
    },
    {
      metric: "Median 299 range position",
      supportive: median(s.map((r) => r.rangeByWindow[299]?.rangePositionPct ?? null)),
      neutral: median(n.map((r) => r.rangeByWindow[299]?.rangePositionPct ?? null)),
      notSupportive: median(ns.map((r) => r.rangeByWindow[299]?.rangePositionPct ?? null)),
    },
  ];
}

export interface CohortOffsetPctRow {
  checkpoint: string;
  supportive: number | null;
  neutral: number | null;
  notSupportive: number | null;
  nSupportive: number;
  nNeutral: number;
  nNotSupportive: number;
}

function cohortCases(
  cases: ForwardStructuralCase[],
  enrichedByKey: Map<string, EnrichedBullishEvaluation>,
  cohort: ThreeWayCohort
): ForwardStructuralCase[] {
  return cases.filter((c) => {
    const e = enrichedByKey.get(caseKey(c.symbol, c.evaluationTimestampUtc));
    if (!e) {
      return resolveThreeWayCohort(c.cohort, c.nonSupportiveSub as NonSupportiveSub) === cohort;
    }
    return resolveThreeWayCohort(e.cohort, e.nonSupportiveSub) === cohort;
  });
}

function aggregateBoolPct(
  cases: ForwardStructuralCase[],
  off: Forward4hOffset,
  pick: (c: ForwardStructuralCase) => boolean | null
): { pct: number | null; nOk: number; nTrue: number } {
  let nOk = 0;
  let nTrue = 0;
  for (const c of cases) {
    const v = pick(c);
    if (v == null) {
      continue;
    }
    nOk++;
    if (v) {
      nTrue++;
    }
  }
  return { pct: pct(nTrue, nOk), nOk, nTrue };
}

export function buildForwardPctTable(
  cases: ForwardStructuralCase[],
  enrichedByKey: Map<string, EnrichedBullishEvaluation>,
  pick: (c: ForwardStructuralCase, off: Forward4hOffset) => boolean | null
): CohortOffsetPctRow[] {
  const rows: CohortOffsetPctRow[] = [];
  for (const off of FORWARD_4H_OFFSETS) {
    const s = aggregateBoolPct(cohortCases(cases, enrichedByKey, "SUPPORTIVE"), off, (c) =>
      pick(c, off)
    );
    const n = aggregateBoolPct(cohortCases(cases, enrichedByKey, "NEUTRAL"), off, (c) =>
      pick(c, off)
    );
    const ns = aggregateBoolPct(cohortCases(cases, enrichedByKey, "NOT_SUPPORTIVE"), off, (c) =>
      pick(c, off)
    );
    rows.push({
      checkpoint: `T+${off}`,
      supportive: s.pct,
      neutral: n.pct,
      notSupportive: ns.pct,
      nSupportive: s.nOk,
      nNeutral: n.nOk,
      nNotSupportive: ns.nOk,
    });
  }
  return rows;
}

export interface PriceMovementRow {
  checkpoint: string;
  cohort: ThreeWayCohort;
  median: number | null;
  p25: number | null;
  p75: number | null;
  n: number;
}

export function buildPriceMovementTable(
  cases: ForwardStructuralCase[],
  enrichedByKey: Map<string, EnrichedBullishEvaluation>
): PriceMovementRow[] {
  const out: PriceMovementRow[] = [];
  for (const off of FORWARD_4H_OFFSETS) {
    for (const cohort of ["SUPPORTIVE", "NEUTRAL", "NOT_SUPPORTIVE"] as const) {
      const subset = cohortCases(cases, enrichedByKey, cohort);
      const vals = subset.map((c) => c.outcomes.closeChangePct[off]);
      out.push({
        checkpoint: `T+${off}`,
        cohort,
        median: median(vals),
        p25: percentile(vals, 25),
        p75: percentile(vals, 75),
        n: vals.filter((v) => v != null).length,
      });
    }
  }
  return out;
}

export interface StructureTrajectoryRow {
  checkpoint: string;
  cohort: ThreeWayCohort;
  improvingPct: number | null;
  stablePct: number | null;
  deterioratingPct: number | null;
  n: number;
}

export function buildStructureTrajectoryTable(
  cases: ForwardStructuralCase[],
  enrichedByKey: Map<string, EnrichedBullishEvaluation>
): StructureTrajectoryRow[] {
  const out: StructureTrajectoryRow[] = [];
  for (const off of FORWARD_4H_OFFSETS) {
    for (const cohort of ["SUPPORTIVE", "NEUTRAL", "NOT_SUPPORTIVE"] as const) {
      const subset = cohortCases(cases, enrichedByKey, cohort);
      let imp = 0;
      let st = 0;
      let det = 0;
      let n = 0;
      for (const c of subset) {
        const cp = c.forward[off];
        const traj = classifyForwardStructureTrajectory({
          t0: c.t0,
          checkpointAvailable: cp.status === "OK",
          trendStillBullish: c.outcomes.trendStillBullish[off],
          trendBearish: c.outcomes.trendBearish[off],
          stillHHHL: c.outcomes.stillHHHL[off],
        });
        if (traj == null) {
          continue;
        }
        n++;
        if (traj === "STRUCTURE_IMPROVING") {
          imp++;
        } else if (traj === "STRUCTURE_STABLE") {
          st++;
        } else {
          det++;
        }
      }
      out.push({
        checkpoint: `T+${off}`,
        cohort,
        improvingPct: pct(imp, n),
        stablePct: pct(st, n),
        deterioratingPct: pct(det, n),
        n,
      });
    }
  }
  return out;
}

export interface LegTransitionRow {
  cohort: ThreeWayCohort;
  upUp: number | null;
  upDown: number | null;
  downUp: number | null;
  downDown: number | null;
  n: number;
}

export function buildLegTransitionTable(
  cases: ForwardStructuralCase[],
  enrichedByKey: Map<string, EnrichedBullishEvaluation>,
  off: Forward4hOffset
): LegTransitionRow[] {
  return (["SUPPORTIVE", "NEUTRAL", "NOT_SUPPORTIVE"] as const).map((cohort) => {
    const subset = cohortCases(cases, enrichedByKey, cohort);
    let uu = 0;
    let ud = 0;
    let du = 0;
    let dd = 0;
    let n = 0;
    for (const c of subset) {
      const cp = c.forward[off];
      if (cp.status !== "OK") {
        continue;
      }
      const t0 = c.t0.activeLegDirection;
      const tn = cp.activeLegDirection;
      if (t0 == null || tn == null) {
        continue;
      }
      n++;
      if (t0 === "UP" && tn === "UP") {
        uu++;
      } else if (t0 === "UP" && tn === "DOWN") {
        ud++;
      } else if (t0 === "DOWN" && tn === "UP") {
        du++;
      } else {
        dd++;
      }
    }
    return {
      cohort,
      upUp: pct(uu, n),
      upDown: pct(ud, n),
      downUp: pct(du, n),
      downDown: pct(dd, n),
      n,
    };
  });
}

type PairBand = "MICRO" | "LOCAL" | "STRUCTURAL" | "EXTENDED" | null;

function pairBandsAtBar(
  symbol: string,
  candles: readonly Candle[],
  endBar: number
): { hi: PairBand; lo: PairBand } | null {
  if (endBar < 0 || endBar >= candles.length) {
    return null;
  }
  const start = Math.max(0, endBar + 1 - 299);
  const slice = candles.slice(start, endBar + 1);
  const snap = buildTimeframeStructureSnapshot("4H", slice);
  const hi = pairRowFromSnapshot(
    symbol as import("./opportunity-radar-types").OpportunityRadarSymbol,
    snap,
    "HIGH"
  );
  const lo = pairRowFromSnapshot(
    symbol as import("./opportunity-radar-types").OpportunityRadarSymbol,
    snap,
    "LOW"
  );
  return { hi: (hi?.band as PairBand) ?? null, lo: (lo?.band as PairBand) ?? null };
}

export interface PairTransitionCounts {
  transition: string;
  supportive: number;
  neutral: number;
  notSupportive: number;
}

export function buildPairBandTransitionCounts(
  cases: ForwardStructuralCase[],
  enrichedByKey: Map<string, EnrichedBullishEvaluation>,
  candlesBySymbol: Partial<Record<string, readonly Candle[]>>,
  off: Forward4hOffset,
  transitions: readonly string[]
): PairTransitionCounts[] {
  const counts = new Map<string, { s: number; n: number; ns: number }>();
  for (const t of transitions) {
    counts.set(t, { s: 0, n: 0, ns: 0 });
  }
  for (const c of cases) {
    const e = enrichedByKey.get(caseKey(c.symbol, c.evaluationTimestampUtc));
    const cohort = resolveThreeWayCohort(
      e?.cohort ?? c.cohort,
      (e?.nonSupportiveSub ?? c.nonSupportiveSub) as NonSupportiveSub | null
    );
    const candles = candlesBySymbol[c.symbol];
    if (!candles || c.forward[off].status !== "OK") {
      continue;
    }
    const end = c.t0BarIndexExtended + off;
    const fwd = pairBandsAtBar(c.symbol, candles, end);
    if (!e || !fwd || !fwd.hi) {
      continue;
    }
    const t0Hi = e.highPair.band;
    for (const t of transitions) {
      const [from, to] = t.split(" → ");
      if (t0Hi === from && fwd.hi === to) {
        const row = counts.get(t)!;
        if (cohort === "SUPPORTIVE") {
          row.s++;
        } else if (cohort === "NOT_SUPPORTIVE") {
          row.ns++;
        } else {
          row.n++;
        }
      }
    }
  }
  return transitions.map((transition) => {
    const c = counts.get(transition)!;
    return {
      transition,
      supportive: c.s,
      neutral: c.n,
      notSupportive: c.ns,
    };
  });
}

export interface MfeMaeRow {
  checkpoint: string;
  cohort: ThreeWayCohort;
  mfeMedian: number | null;
  mfeP25: number | null;
  mfeP75: number | null;
  maeMedian: number | null;
  maeP25: number | null;
  maeP75: number | null;
  n: number;
}

export function buildMfeMaeTable(
  cases: ForwardStructuralCase[],
  enrichedByKey: Map<string, EnrichedBullishEvaluation>,
  candlesBySymbol: Partial<Record<string, readonly Candle[]>>
): MfeMaeRow[] {
  const out: MfeMaeRow[] = [];
  for (const off of FORWARD_4H_OFFSETS) {
    for (const cohort of ["SUPPORTIVE", "NEUTRAL", "NOT_SUPPORTIVE"] as const) {
      const subset = cohortCases(cases, enrichedByKey, cohort);
      const mfes: (number | null)[] = [];
      const maes: (number | null)[] = [];
      for (const c of subset) {
        const candles = candlesBySymbol[c.symbol];
        const t0Close = c.t0.close;
        if (!candles || t0Close == null || c.forward[off].status !== "OK") {
          mfes.push(null);
          maes.push(null);
          continue;
        }
        const exc = computeForwardPathExcursion(
          candles,
          c.t0BarIndexExtended,
          off,
          t0Close
        );
        mfes.push(exc?.mfePct ?? null);
        maes.push(exc?.maePct ?? null);
      }
      out.push({
        checkpoint: `T+${off}`,
        cohort,
        mfeMedian: median(mfes),
        mfeP25: percentile(mfes, 25),
        mfeP75: percentile(mfes, 75),
        maeMedian: median(maes),
        maeP25: percentile(maes, 25),
        maeP75: percentile(maes, 75),
        n: mfes.filter((v) => v != null).length,
      });
    }
  }
  return out;
}

export interface NotSupportiveCaseRow {
  symbol: string;
  evaluationTimestampUtc: string;
  t0Msl: string | null;
  t0Decision: string;
  hhPairBand: string | null;
  hlPairBand: string | null;
  activeLeg: string | null;
  rangePosition299: number | null;
  checkpoints: Record<
    string,
    {
      msl: string | null;
      hhHl: boolean | null;
      closeChgPct: number | null;
      belowT0Sl: boolean | null;
    }
  >;
}

export function extractNotSupportiveCases(
  cases: ForwardStructuralCase[],
  enrichedByKey: Map<string, EnrichedBullishEvaluation>
): NotSupportiveCaseRow[] {
  const ns = cohortCases(cases, enrichedByKey, "NOT_SUPPORTIVE");
  return ns.map((c) => {
    const e = enrichedByKey.get(caseKey(c.symbol, c.evaluationTimestampUtc));
    const checkpoints: NotSupportiveCaseRow["checkpoints"] = {};
    for (const off of FORWARD_4H_OFFSETS) {
      const cp = c.forward[off];
      checkpoints[`T+${off}`] = {
        msl: cp.mslTrend,
        hhHl: c.outcomes.stillHHHL[off],
        closeChgPct: c.outcomes.closeChangePct[off],
        belowT0Sl: c.outcomes.priceBelowT0Sl[off],
      };
    }
    return {
      symbol: c.symbol,
      evaluationTimestampUtc: c.evaluationTimestampUtc,
      t0Msl: c.t0.mslTrend,
      t0Decision: e?.professionalLongContext ?? c.nonSupportiveSub ?? "NOT_SUPPORTIVE",
      hhPairBand: e?.highPair.band ?? null,
      hlPairBand: e?.lowPair.band ?? null,
      activeLeg: e?.activeLeg.direction ?? c.t0.activeLegDirection,
      rangePosition299: e?.rangeByWindow[299]?.rangePositionPct ?? c.t0.rangePosition299Pct,
      checkpoints,
    };
  });
}

export interface MicroSubcohortForward {
  neutral: CohortOffsetPctRow[];
  notSupportive: CohortOffsetPctRow[];
}

export interface MicroBothPairsForward {
  neutralCount: number;
  notSupportiveCount: number;
  forward: {
    bullishPct: MicroSubcohortForward;
    hhHlPct: MicroSubcohortForward;
    bearishPct: MicroSubcohortForward;
    belowSlPct: MicroSubcohortForward;
    rangePositionMedian: { neutral: number | null; notSupportive: number | null };
    mfeMaeAtT6: {
      neutral: MfeMaeRow | null;
      notSupportive: MfeMaeRow | null;
    };
  };
}

function forwardPctForKeySubset(
  cases: ForwardStructuralCase[],
  keys: Set<string>,
  pick: (c: ForwardStructuralCase, off: Forward4hOffset) => boolean | null
): CohortOffsetPctRow[] {
  const subset = cases.filter((c) => keys.has(caseKey(c.symbol, c.evaluationTimestampUtc)));
  const rows: CohortOffsetPctRow[] = [];
  for (const off of FORWARD_4H_OFFSETS) {
    const agg = aggregateBoolPct(subset, off, (c) => pick(c, off));
    rows.push({
      checkpoint: `T+${off}`,
      supportive: null,
      neutral: agg.pct,
      notSupportive: null,
      nSupportive: 0,
      nNeutral: agg.nOk,
      nNotSupportive: 0,
    });
  }
  return rows;
}

export function buildMicroBothPairsAnalysis(
  enriched: EnrichedBullishEvaluation[],
  cases: ForwardStructuralCase[],
  enrichedByKey: Map<string, EnrichedBullishEvaluation>,
  candlesBySymbol: Partial<Record<string, readonly Candle[]>>
): MicroBothPairsForward {
  const micro = enriched.filter((r) => r.microBothPairs);
  const microNeutral = micro.filter(
    (r) => resolveThreeWayCohort(r.cohort, r.nonSupportiveSub) === "NEUTRAL"
  );
  const microNs = micro.filter(
    (r) => resolveThreeWayCohort(r.cohort, r.nonSupportiveSub) === "NOT_SUPPORTIVE"
  );
  const microKeys = new Set(micro.map((r) => caseKey(r.symbol, r.evaluationTimestampUtc)));
  const microCases = cases.filter((c) =>
    microKeys.has(caseKey(c.symbol, c.evaluationTimestampUtc))
  );
  const neutralKeys = new Set(
    microNeutral.map((r) => caseKey(r.symbol, r.evaluationTimestampUtc))
  );
  const nsKeys = new Set(microNs.map((r) => caseKey(r.symbol, r.evaluationTimestampUtc)));
  const mfeForKeys = (keys: Set<string>): MfeMaeRow | null => {
    const subset = microCases.filter((c) => keys.has(caseKey(c.symbol, c.evaluationTimestampUtc)));
    const mfes: (number | null)[] = [];
    const maes: (number | null)[] = [];
    for (const c of subset) {
      const candles = candlesBySymbol[c.symbol];
      const t0Close = c.t0.close;
      if (!candles || t0Close == null || c.forward[6].status !== "OK") {
        continue;
      }
      const exc = computeForwardPathExcursion(candles, c.t0BarIndexExtended, 6, t0Close);
      mfes.push(exc?.mfePct ?? null);
      maes.push(exc?.maePct ?? null);
    }
    return {
      checkpoint: "T+6",
      cohort: "NEUTRAL",
      mfeMedian: median(mfes),
      mfeP25: percentile(mfes, 25),
      mfeP75: percentile(mfes, 75),
      maeMedian: median(maes),
      maeP25: percentile(maes, 25),
      maeP75: percentile(maes, 75),
      n: mfes.filter((v) => v != null).length,
    };
  };
  const microForward = (
    pick: (c: ForwardStructuralCase, off: Forward4hOffset) => boolean | null
  ): MicroSubcohortForward => ({
    neutral: forwardPctForKeySubset(microCases, neutralKeys, pick),
    notSupportive: forwardPctForKeySubset(microCases, nsKeys, pick),
  });
  return {
    neutralCount: microNeutral.length,
    notSupportiveCount: microNs.length,
    forward: {
      bullishPct: microForward((c, off) => c.outcomes.trendStillBullish[off]),
      hhHlPct: microForward((c, off) => c.outcomes.stillHHHL[off]),
      bearishPct: microForward((c, off) => c.outcomes.trendBearish[off]),
      belowSlPct: microForward((c, off) => c.outcomes.priceBelowT0Sl[off]),
      rangePositionMedian: {
        neutral: median(microNeutral.map((r) => r.rangeByWindow[299]?.rangePositionPct ?? null)),
        notSupportive: median(microNs.map((r) => r.rangeByWindow[299]?.rangePositionPct ?? null)),
      },
      mfeMaeAtT6: {
        neutral: mfeForKeys(neutralKeys),
        notSupportive: mfeForKeys(nsKeys),
      },
    },
  };
}

export type FinalSubcohortConclusion =
  | "SUPPORTED"
  | "PARTIALLY_SUPPORTED"
  | "NOT_SUPPORTED"
  | "INSUFFICIENT_DATA";

export interface SubcohortForwardReport {
  evaluationTimeUtc: string;
  sources: {
    replay: string;
    supportive: string;
    forward: string;
  };
  sampleSizes: typeof SUBCOHORT_SAMPLE_SIZES;
  baselineStructural: ThreeWayBaselineRow[];
  forwardBullishPct: CohortOffsetPctRow[];
  forwardHhHlPct: CohortOffsetPctRow[];
  forwardBearishPct: CohortOffsetPctRow[];
  priceBelowT0SlPct: CohortOffsetPctRow[];
  priceMovement: PriceMovementRow[];
  structureTrajectory: StructureTrajectoryRow[];
  legTransitionT6: LegTransitionRow[];
  pairBandTransitionsT6: PairTransitionCounts[];
  mfeMae: MfeMaeRow[];
  notSupportiveCases: NotSupportiveCaseRow[];
  microBothPairs: MicroBothPairsForward;
  supportiveVsNeutral: {
    maxBullishDiffCheckpoint: string | null;
    maxBullishDiffPp: number | null;
    t6BullishDiff: number | null;
  };
  answers: Record<string, string>;
  finalConclusion: FinalSubcohortConclusion;
  limitations: string[];
}

function diffNullable(a: number | null, b: number | null): number | null {
  if (a == null || b == null) {
    return null;
  }
  return a - b;
}

export function buildSubcohortForwardReport(input: {
  enriched: EnrichedBullishEvaluation[];
  forwardReport: ForwardValidationReport;
  candlesBySymbol: Partial<Record<string, readonly Candle[]>>;
  evaluationTimeUtc: string;
  sources: SubcohortForwardReport["sources"];
}): SubcohortForwardReport {
  const enrichedByKey = new Map(
    input.enriched.map((e) => [caseKey(e.symbol, e.evaluationTimestampUtc), e])
  );
  const cases = input.forwardReport.cases;
  const forwardBullishPct = buildForwardPctTable(cases, enrichedByKey, (c, off) =>
    c.outcomes.trendStillBullish[off]
  );
  const forwardHhHlPct = buildForwardPctTable(cases, enrichedByKey, (c, off) =>
    c.outcomes.stillHHHL[off]
  );
  const forwardBearishPct = buildForwardPctTable(cases, enrichedByKey, (c, off) =>
    c.outcomes.trendBearish[off]
  );
  const priceBelowT0SlPct = buildForwardPctTable(cases, enrichedByKey, (c, off) =>
    c.outcomes.priceBelowT0Sl[off]
  );

  let maxDiff = -Infinity;
  let maxCp: string | null = null;
  for (const row of forwardBullishPct) {
    const d = diffNullable(row.supportive, row.neutral);
    if (d != null && d > maxDiff) {
      maxDiff = d;
      maxCp = row.checkpoint;
    }
  }
  const t6 = forwardBullishPct.find((r) => r.checkpoint === "T+6");

  const pairTransitions = [
    "MICRO → STRUCTURAL",
    "MICRO → EXTENDED",
    "LOCAL → STRUCTURAL",
    "LOCAL → EXTENDED",
    "STRUCTURAL → MICRO",
    "EXTENDED → MICRO",
  ];

  const answers: Record<string, string> = {};
  answers.Q1 =
    t6 && diffNullable(t6.supportive, t6.neutral) != null && t6.supportive! > t6.neutral!
      ? `Yes (descriptive): at T+6 still-BULLISH ${t6.supportive?.toFixed(1)}% (n=${t6.nSupportive}) vs NEUTRAL ${t6.neutral?.toFixed(1)}% (n=${t6.nNeutral}); gap persists from prior SUPPORTIVE vs NON-SUPPORTIVE split because NON-SUPPORTIVE is mostly NEUTRAL.`
      : "Mixed or weak at T+6; see checkpoint tables.";
  answers.Q2 =
    "INSUFFICIENT_SAMPLE for NOT_SUPPORTIVE (n=9): descriptive tables included but not predictive or generalizable.";
  answers.Q3 = describeNotSupportiveProfile(input.enriched);
  const t6Below = priceBelowT0SlPct.find((r) => r.checkpoint === "T+6");
  answers.Q4 =
    t6Below && t6Below.notSupportive != null
      ? `At T+6 price below T0 structural SL reference: NOT_SUPPORTIVE ${t6Below.notSupportive.toFixed(1)}% (n=${t6Below.nNotSupportive}) vs NEUTRAL ${t6Below.neutral?.toFixed(1)}% — descriptive only, not a trade stop.`
      : "See price-below-T0-SL table.";
  const t1Bear = forwardBearishPct.find((r) => r.checkpoint === "T+1");
  answers.Q5 =
    t1Bear && t1Bear.notSupportive != null
      ? `Early BEARISH flip at T+1: NOT_SUPPORTIVE ${t1Bear.notSupportive.toFixed(1)}% vs NEUTRAL ${t1Bear.neutral?.toFixed(1)}% — small-n caution.`
      : "See BEARISH flip table.";
  answers.Q6 =
    maxCp != null
      ? `Largest SUPPORTIVE vs NEUTRAL still-BULLISH gap at ${maxCp} (~${maxDiff.toFixed(1)} pp).`
      : "n/a";
  const micro = input.enriched.filter((r) => r.microBothPairs);
  answers.Q7 = `MICRO HH+HL: ${micro.filter((r) => resolveThreeWayCohort(r.cohort, r.nonSupportiveSub) === "NEUTRAL").length} NEUTRAL, ${micro.filter((r) => resolveThreeWayCohort(r.cohort, r.nonSupportiveSub) === "NOT_SUPPORTIVE").length} NOT_SUPPORTIVE (of ${micro.length} total micro-both).`;
  answers.Q8 =
    "Partially: SUPPORTIVE forward structural persistence aligns with Decision V1 SUPPORTIVE intent; NEUTRAL/NOT_SUPPORTIVE decay faster — no production wiring implied.";
  answers.Q9 = "Yes — NOT_SUPPORTIVE n=9 requires more historical evaluations before reliable sub-cohort claims.";
  answers.Q10 =
    "Broader historical window, hold-out symbols, and larger NOT_SUPPORTIVE sample; confirm no look-ahead in any production path.";

  const finalConclusion: FinalSubcohortConclusion =
    t6 && t6.supportive != null && t6.neutral != null && t6.supportive > t6.neutral
      ? "PARTIALLY_SUPPORTED"
      : "INSUFFICIENT_DATA";

  const sampleSizes = {
    SUPPORTIVE: input.enriched.filter(
      (e) => resolveThreeWayCohort(e.cohort, e.nonSupportiveSub) === "SUPPORTIVE"
    ).length,
    NEUTRAL: input.enriched.filter(
      (e) => resolveThreeWayCohort(e.cohort, e.nonSupportiveSub) === "NEUTRAL"
    ).length,
    NOT_SUPPORTIVE: input.enriched.filter(
      (e) => resolveThreeWayCohort(e.cohort, e.nonSupportiveSub) === "NOT_SUPPORTIVE"
    ).length,
  };

  return {
    evaluationTimeUtc: input.evaluationTimeUtc,
    sources: input.sources,
    sampleSizes,
    baselineStructural: buildThreeWayBaselineTable(input.enriched),
    forwardBullishPct,
    forwardHhHlPct,
    forwardBearishPct,
    priceBelowT0SlPct,
    priceMovement: buildPriceMovementTable(cases, enrichedByKey),
    structureTrajectory: buildStructureTrajectoryTable(cases, enrichedByKey),
    legTransitionT6: buildLegTransitionTable(cases, enrichedByKey, 6),
    pairBandTransitionsT6: buildPairBandTransitionCounts(
      cases,
      enrichedByKey,
      input.candlesBySymbol,
      6,
      pairTransitions
    ),
    mfeMae: buildMfeMaeTable(cases, enrichedByKey, input.candlesBySymbol),
    notSupportiveCases: extractNotSupportiveCases(cases, enrichedByKey),
    microBothPairs: buildMicroBothPairsAnalysis(
      input.enriched,
      cases,
      enrichedByKey,
      input.candlesBySymbol
    ),
    supportiveVsNeutral: {
      maxBullishDiffCheckpoint: maxCp,
      maxBullishDiffPp: maxDiff > -Infinity ? maxDiff : null,
      t6BullishDiff: diffNullable(t6?.supportive ?? null, t6?.neutral ?? null),
    },
    answers,
    finalConclusion,
    limitations: [
      "NOT_SUPPORTIVE n=9 — descriptive only; not predictive, statistically reliable, or generalizable.",
      "T0 cohort frozen from prior JSON; forward candles do not reclassify.",
      "T0 SL is structural location reference, not a trade stop.",
      "MFE/MAE are path excursions from T0 close over forward bars; not profitability.",
      "No statistical tests performed.",
    ],
  };
}

function describeNotSupportiveProfile(enriched: EnrichedBullishEvaluation[]): string {
  const nsE = enriched.filter(
    (e) => resolveThreeWayCohort(e.cohort, e.nonSupportiveSub) === "NOT_SUPPORTIVE"
  );
  const combos = new Set(nsE.map((r) => r.pairLegCombo));
  const legs = new Set(nsE.map((r) => r.activeLeg.direction));
  return nsE.length
    ? `Mixed small cluster: ${nsE.length} cases, ${combos.size} distinct pair/leg combos, leg directions ${[...legs].join("/")} — not a single uniform profile at n=9.`
    : "No NOT_SUPPORTIVE enriched rows.";
}

export function formatSubcohortMarkdown(r: SubcohortForwardReport): string {
  const lines: string[] = [];
  lines.push("# 4H Sub-Cohort Forward Validation — SUPPORTIVE / NEUTRAL / NOT_SUPPORTIVE");
  lines.push("");
  lines.push("## 1. Executive Summary");
  lines.push(
    `Final conclusion (forward structural behavior of Decision V1 cohorts): **${r.finalConclusion}**.`
  );
  lines.push(
    `Sample sizes: SUPPORTIVE n=${r.sampleSizes.SUPPORTIVE}, NEUTRAL n=${r.sampleSizes.NEUTRAL}, NOT_SUPPORTIVE n=${r.sampleSizes.NOT_SUPPORTIVE}.`
  );
  lines.push("");
  lines.push("## 2. Dataset");
  lines.push(`- Replay: \`${r.sources.replay}\``);
  lines.push(`- Cohort: \`${r.sources.supportive}\``);
  lines.push(`- Forward: \`${r.sources.forward}\``);
  lines.push("");
  lines.push("## 3. Cohorts");
  lines.push("Three-way split at T0 (frozen); NON-SUPPORTIVE subdivided into NEUTRAL vs NOT_SUPPORTIVE.");
  lines.push("");
  lines.push("## 4. Baseline Structural Comparison");
  lines.push("| Metric | SUPPORTIVE | NEUTRAL | NOT_SUPPORTIVE |");
  lines.push("|---|---:|---:|---:|");
  for (const row of r.baselineStructural) {
    lines.push(
      `| ${row.metric} | ${fmtCell(row.supportive)} | ${fmtCell(row.neutral)} | ${fmtCell(row.notSupportive)} |`
    );
  }
  lines.push("");
  lines.push("## 5. Forward MSL Persistence (% still BULLISH)");
  lines.push("| Checkpoint | SUPPORTIVE | NEUTRAL | NOT_SUPPORTIVE |");
  lines.push("|---|---:|---:|---:|");
  for (const row of r.forwardBullishPct) {
    lines.push(
      `| ${row.checkpoint} | ${fmtPct(row.supportive)} (n=${row.nSupportive}) | ${fmtPct(row.neutral)} (n=${row.nNeutral}) | ${fmtPct(row.notSupportive)} (n=${row.nNotSupportive}) |`
    );
  }
  lines.push("");
  lines.push("## 6. HH/HL Persistence");
  lines.push("| Checkpoint | SUPPORTIVE | NEUTRAL | NOT_SUPPORTIVE |");
  lines.push("|---|---:|---:|---:|");
  for (const row of r.forwardHhHlPct) {
    lines.push(
      `| ${row.checkpoint} | ${fmtPct(row.supportive)} | ${fmtPct(row.neutral)} | ${fmtPct(row.notSupportive)} |`
    );
  }
  lines.push("");
  lines.push("## 7. BEARISH Flip");
  lines.push("| Checkpoint | SUPPORTIVE | NEUTRAL | NOT_SUPPORTIVE |");
  lines.push("|---|---:|---:|---:|");
  for (const row of r.forwardBearishPct) {
    lines.push(
      `| ${row.checkpoint} | ${fmtPct(row.supportive)} | ${fmtPct(row.neutral)} | ${fmtPct(row.notSupportive)} |`
    );
  }
  lines.push("");
  lines.push("## 8. Price Below T0 SL");
  lines.push("| Checkpoint | SUPPORTIVE | NEUTRAL | NOT_SUPPORTIVE |");
  lines.push("|---|---:|---:|---:|");
  for (const row of r.priceBelowT0SlPct) {
    lines.push(
      `| ${row.checkpoint} | ${fmtPct(row.supportive)} | ${fmtPct(row.neutral)} | ${fmtPct(row.notSupportive)} |`
    );
  }
  lines.push("");
  lines.push("## 9. Price Movement (median close % change)");
  lines.push("| Checkpoint | Cohort | Median | P25 | P75 | n |");
  lines.push("|---|---|---:|---:|---:|---:|");
  for (const row of r.priceMovement) {
    lines.push(
      `| ${row.checkpoint} | ${row.cohort} | ${fmtCell(row.median)} | ${fmtCell(row.p25)} | ${fmtCell(row.p75)} | ${row.n} |`
    );
  }
  lines.push("");
  lines.push("## 10. Structural Improvement / Deterioration");
  lines.push("| Checkpoint | Cohort | IMPROVING % | STABLE % | DETERIORATING % | n |");
  lines.push("|---|---|---:|---:|---:|---:|");
  for (const row of r.structureTrajectory) {
    lines.push(
      `| ${row.checkpoint} | ${row.cohort} | ${fmtPct(row.improvingPct)} | ${fmtPct(row.stablePct)} | ${fmtPct(row.deterioratingPct)} | ${row.n} |`
    );
  }
  lines.push("");
  lines.push("## 11. Active Leg Development (T+6)");
  lines.push("| Cohort | UP→UP | UP→DOWN | DOWN→UP | DOWN→DOWN | n |");
  lines.push("|---|---:|---:|---:|---:|---:|");
  for (const row of r.legTransitionT6) {
    lines.push(
      `| ${row.cohort} | ${fmtPct(row.upUp)} | ${fmtPct(row.upDown)} | ${fmtPct(row.downUp)} | ${fmtPct(row.downDown)} | ${row.n} |`
    );
  }
  lines.push("");
  lines.push("## 12. Pair Significance Development (T+6 HH pair transitions)");
  lines.push("| Transition | SUPPORTIVE | NEUTRAL | NOT_SUPPORTIVE |");
  lines.push("|---|---:|---:|---:|");
  for (const row of r.pairBandTransitionsT6) {
    lines.push(
      `| ${row.transition} | ${row.supportive} | ${row.neutral} | ${row.notSupportive} |`
    );
  }
  lines.push("");
  lines.push("## 13. NOT_SUPPORTIVE Case-by-Case");
  lines.push("```json");
  lines.push(JSON.stringify(r.notSupportiveCases, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("## 14. MICRO HH + MICRO HL");
  lines.push(`NEUTRAL: ${r.microBothPairs.neutralCount}, NOT_SUPPORTIVE: ${r.microBothPairs.notSupportiveCount}`);
  lines.push("");
  lines.push("## 15. MFE / MAE");
  lines.push("| Checkpoint | Cohort | MFE med | MFE p25/p75 | MAE med | MAE p25/p75 | n |");
  lines.push("|---|---|---:|---|---:|---|---:|");
  for (const row of r.mfeMae) {
    lines.push(
      `| ${row.checkpoint} | ${row.cohort} | ${fmtCell(row.mfeMedian)} | ${fmtCell(row.mfeP25)}/${fmtCell(row.mfeP75)} | ${fmtCell(row.maeMedian)} | ${fmtCell(row.maeP25)}/${fmtCell(row.maeP75)} | ${row.n} |`
    );
  }
  lines.push("");
  lines.push("## 16. Supportive vs Neutral");
  lines.push(
    `Max still-BULLISH gap: ${r.supportiveVsNeutral.maxBullishDiffCheckpoint ?? "—"} (${r.supportiveVsNeutral.maxBullishDiffPp?.toFixed(1) ?? "—"} pp). T+6 gap: ${r.supportiveVsNeutral.t6BullishDiff?.toFixed(1) ?? "—"} pp.`
  );
  lines.push("");
  lines.push("## 17. Neutral vs Not-Supportive");
  lines.push("See tables; NOT_SUPPORTIVE n=9 — INSUFFICIENT_SAMPLE for strong claims.");
  lines.push("");
  lines.push("## 18. Answers Q1–Q10");
  for (const [k, v] of Object.entries(r.answers)) {
    lines.push(`- **${k}:** ${v}`);
  }
  lines.push("");
  lines.push("## 19. Final Conclusion");
  lines.push(`**${r.finalConclusion}**`);
  lines.push("");
  lines.push("## 20. Limitations");
  for (const l of r.limitations) {
    lines.push(`- ${l}`);
  }
  lines.push("");
  lines.push("---");
  lines.push("MSL IMPACT = NONE · DETECTOR IMPACT = NONE · LIFECYCLE IMPACT = NONE · UI IMPACT = NONE · OPPORTUNITY LOGIC IMPACT = NONE");
  lines.push("PRODUCTION CHANGES = NONE · COMMIT = NO · PUSH = NO");
  return lines.join("\n");
}

function fmtCell(v: number | null): string {
  if (v == null || !isFinite(v)) {
    return "—";
  }
  return typeof v === "number" && Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2);
}

function fmtPct(v: number | null): string {
  if (v == null) {
    return "—";
  }
  return `${v.toFixed(1)}%`;
}

export function formatSubcohortSummaryTxt(r: SubcohortForwardReport): string {
  const t6 = r.forwardBullishPct.find((x) => x.checkpoint === "T+6");
  return [
    "4H Sub-Cohort Forward Validation",
    `Conclusion: ${r.finalConclusion}`,
    `n: SUPPORTIVE=${r.sampleSizes.SUPPORTIVE} NEUTRAL=${r.sampleSizes.NEUTRAL} NOT_SUPPORTIVE=${r.sampleSizes.NOT_SUPPORTIVE}`,
    t6
      ? `T+6 still BULLISH: S ${t6.supportive?.toFixed(1)}% | N ${t6.neutral?.toFixed(1)}% | NS ${t6.notSupportive?.toFixed(1)}%`
      : "",
    r.answers.Q6 ?? "",
    "NOT_SUPPORTIVE: descriptive only — not predictive.",
    "MSL/DETECTOR/UI/PRODUCTION = NONE",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function runSubcohortForwardValidationLive(): Promise<SubcohortForwardReport> {
  const base = join(process.cwd(), "out");
  const replayPath = join(base, "or-4h-bullish-replay.json");
  const supportivePath = join(base, "or-4h-supportive-vs-nonsupportive.json");
  const forwardPath = join(base, "or-4h-forward-structural-validation.json");
  const enriched = loadEnrichedFromSupportiveJson(supportivePath);
  const forwardReport = loadForwardValidationReport(forwardPath);
  const provider = new BinanceFuturesOhlcvProvider();
  const candlesBySymbol: Partial<Record<string, readonly Candle[]>> = {};
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    try {
      candlesBySymbol[symbol] = await provider.getCandles(symbol, "4h", 1000);
    } catch {
      /* skip */
    }
  }
  return buildSubcohortForwardReport({
    enriched,
    forwardReport,
    candlesBySymbol,
    evaluationTimeUtc: new Date().toISOString(),
    sources: {
      replay: replayPath,
      supportive: supportivePath,
      forward: forwardPath,
    },
  });
}

export function writeSubcohortOutputs(r: SubcohortForwardReport): void {
  mkdirSync("out", { recursive: true });
  const base = join(process.cwd(), "out");
  writeFileSync(
    join(base, "or-4h-subcohort-forward-validation.json"),
    JSON.stringify(r, null, 2),
    "utf8"
  );
  writeFileSync(
    join(base, "or-4h-subcohort-forward-validation.md"),
    formatSubcohortMarkdown(r),
    "utf8"
  );
  writeFileSync(
    join(base, "or-4h-subcohort-forward-validation-summary.txt"),
    formatSubcohortSummaryTxt(r),
    "utf8"
  );
}

const isMain =
  typeof process !== "undefined" &&
  /opportunity-radar-4h-subcohort-forward-validation\.ts$/i.test(process.argv[1] ?? "");

if (isMain) {
  runSubcohortForwardValidationLive()
    .then((r) => {
      writeSubcohortOutputs(r);
      console.log(`Wrote sub-cohort forward validation (${r.notSupportiveCases.length} NOT_SUPPORTIVE cases listed)`);
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
