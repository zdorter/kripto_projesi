import type { Candle } from "../wave/types";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import type { ClassifiedStructureEvent } from "../wave/market-structure/market-structure-break-types";
import type {
  OpportunityLocationInfo,
  OpportunityRadarSymbol,
  OpportunityRadarTimeframeId,
  OpportunityStructuralLevelRef,
  OpportunityTimeframeStructureSnapshot,
  OpportunityTrendComparisonPair,
} from "./opportunity-radar-types";
import { build4hLongContext } from "./opportunity-radar-4h-long-context";
import type { MarketStructurePairSnapshot } from "../wave/market-structure/market-structure-types";
import {
  OPPORTUNITY_RADAR_SWING_CONFIG,
  closedEvaluationBarIndex,
} from "./opportunity-radar-config";
import { describeLocationForSnapshot } from "./opportunity-radar-location";
import { summarizeLiquidityForSnapshot } from "./opportunity-radar-liquidity";
import {
  computeActiveLegMetrics,
  computeStructurePairMetrics,
} from "./opportunity-radar-structure-visual";

function latestSpineSwing(
  snapshot: ReturnType<typeof buildMarketStructureSnapshotAtBar>,
  type: "HIGH" | "LOW"
): OpportunityStructuralLevelRef | null {
  const spine = snapshot.zigzag.externalStructure.filter((s) => s.type === type);
  const last = spine[spine.length - 1];
  if (!last) {
    return null;
  }
  const label = last.structureLabel;
  const kind =
    label === "HH" || label === "HL" || label === "LH" || label === "LL"
      ? label
      : type === "HIGH"
        ? "SH"
        : "SL";
  return {
    kind,
    barIndex: last.pivotIndex,
    price: last.price,
  };
}

function comparisonPairFromSnapshot(
  pair: MarketStructurePairSnapshot
): OpportunityTrendComparisonPair {
  const latestKind =
    pair.structure === "HH" ||
    pair.structure === "HL" ||
    pair.structure === "LH" ||
    pair.structure === "LL"
      ? pair.structure
      : "UNKNOWN";
  const prevKind = pair.kind === "HIGH" ? "SH" : "SL";
  return {
    structureLabel: String(pair.structure),
    previous: {
      kind: prevKind,
      barIndex: pair.fromIndex,
      price: pair.fromPrice,
    },
    latest: {
      kind: latestKind,
      barIndex: pair.toIndex,
      price: pair.toPrice,
    },
  };
}

function latestStructurePair(
  pairs: readonly MarketStructurePairSnapshot[],
  kind: "HIGH" | "LOW"
): OpportunityTrendComparisonPair | null {
  let last: MarketStructurePairSnapshot | null = null;
  for (const p of pairs) {
    if (p.kind === kind) {
      last = p;
    }
  }
  return last ? comparisonPairFromSnapshot(last) : null;
}

function latestBos(
  events: readonly ClassifiedStructureEvent[],
  evaluationBarIndex: number
): { direction: "UP" | "DOWN"; barIndex: number } | null {
  let best: ClassifiedStructureEvent | null = null;
  for (const e of events) {
    if (e.eventType !== "BOS") {
      continue;
    }
    if (e.knownAtBarIndex > evaluationBarIndex) {
      continue;
    }
    if (!best || e.knownAtBarIndex > best.knownAtBarIndex) {
      best = e;
    }
  }
  if (!best) {
    return null;
  }
  return { direction: best.direction, barIndex: best.triggerBarIndex };
}

function latestChoch(
  events: readonly ClassifiedStructureEvent[],
  evaluationBarIndex: number
): { direction: "UP" | "DOWN"; barIndex: number } | null {
  let best: ClassifiedStructureEvent | null = null;
  for (const e of events) {
    if (e.eventType !== "CHoCH") {
      continue;
    }
    if (e.knownAtBarIndex > evaluationBarIndex) {
      continue;
    }
    if (!best || e.knownAtBarIndex > best.knownAtBarIndex) {
      best = e;
    }
  }
  if (!best) {
    return null;
  }
  return { direction: best.direction, barIndex: best.triggerBarIndex };
}

function summaryLine(
  tf: OpportunityRadarTimeframeId,
  trend: string,
  bos: number,
  choch: number
): string {
  return `${tf} ${trend} · BOS ${bos} · CHoCH ${choch}`;
}

export function buildTimeframeStructureSnapshot(
  timeframeId: OpportunityRadarTimeframeId,
  candles: readonly Candle[],
  options?: { symbol?: OpportunityRadarSymbol }
): OpportunityTimeframeStructureSnapshot {
  const E = closedEvaluationBarIndex(candles.length);
  const snapshot = buildMarketStructureSnapshotAtBar({
    candles: [...candles],
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  const bos = snapshot.break.classifiedEvents.filter((e) => e.eventType === "BOS");
  const choch = snapshot.break.classifiedEvents.filter((e) => e.eventType === "CHoCH");
  const bosLatest = latestBos(snapshot.break.classifiedEvents, E);
  const chochLatest = latestChoch(snapshot.break.classifiedEvents, E);
  const trend = snapshot.protected.trendContext;
  const lastConfirmed = snapshot.confirmedSwings[snapshot.confirmedSwings.length - 1];
  const location: OpportunityLocationInfo | null = describeLocationForSnapshot(
    snapshot,
    snapshot.evaluationBarIndex,
    candles[E]!.close,
    timeframeId
  );
  const latestHighPair = latestStructurePair(snapshot.structurePairs, "HIGH");
  const latestLowPair = latestStructurePair(snapshot.structurePairs, "LOW");

  const base = {
    timeframeId,
    trendContext: trend,
    evaluationBarIndex: E,
    evaluationTimestampUtc: new Date(snapshot.evaluationTimestamp).toISOString(),
    evaluationPrice: candles[E]!.close,
    highStructureLabels: [...snapshot.highStructure],
    lowStructureLabels: [...snapshot.lowStructure],
    latestConfirmedSwingType: lastConfirmed?.type ?? null,
    structurePairCount: snapshot.structurePairs.length,
    bosCount: bos.length,
    chochCount: choch.length,
    latestSpineHigh: latestSpineSwing(snapshot, "HIGH"),
    latestSpineLow: latestSpineSwing(snapshot, "LOW"),
    latestHighPair,
    latestLowPair,
    latestHighPairMetrics: computeStructurePairMetrics(latestHighPair, candles),
    latestLowPairMetrics: computeStructurePairMetrics(latestLowPair, candles),
    activeLegMetrics: computeActiveLegMetrics(snapshot.confirmedSwings, candles),
    latestBosDirection: bosLatest?.direction ?? null,
    latestBosBarIndex: bosLatest?.barIndex ?? null,
    latestChochDirection: chochLatest?.direction ?? null,
    latestChochBarIndex: chochLatest?.barIndex ?? null,
    summaryLine: summaryLine(timeframeId, trend, bos.length, choch.length),
    location,
    liquiditySummary: summarizeLiquidityForSnapshot(snapshot),
  };

  if (timeframeId === "4H" && options?.symbol) {
    return {
      ...base,
      longContext: build4hLongContext(options.symbol, candles, base),
    };
  }
  return base;
}

export function buildStructuralSnapshotFromCandles(
  byTf: Record<OpportunityRadarTimeframeId, readonly Candle[]>,
  symbol?: OpportunityRadarSymbol
): import("./opportunity-radar-types").OpportunityStructuralSnapshot {
  const timeframes = {} as Record<
    OpportunityRadarTimeframeId,
    OpportunityTimeframeStructureSnapshot
  >;
  for (const tf of ["4H", "1H", "15M", "5M"] as const) {
    timeframes[tf] = buildTimeframeStructureSnapshot(tf, byTf[tf], {
      symbol: tf === "4H" ? symbol : undefined,
    });
  }
  const m5 = timeframes["5M"];
  const sig = [
    timeframes["4H"].trendContext,
    timeframes["1H"].trendContext,
    timeframes["15M"].trendContext,
    m5.trendContext,
    m5.latestConfirmedSwingType ?? "none",
    m5.lowStructureLabels[m5.lowStructureLabels.length - 1] ?? "none",
    m5.highStructureLabels[m5.highStructureLabels.length - 1] ?? "none",
    m5.latestChochBarIndex ?? -1,
    m5.latestChochDirection ?? "none",
    timeframes["4H"].latestChochBarIndex ?? -1,
  ].join("|");
  return { eventSignature: sig, timeframes };
}
