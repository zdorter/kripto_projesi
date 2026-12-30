import type { Candle } from "../wave/types";
import type { SwingPoint } from "../wave/types";
import { computeAtrSeries } from "../wave/swing-detector";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import type { ClassifiedStructureEvent } from "../wave/market-structure/market-structure-break-types";
import {
  OPPORTUNITY_RADAR_SWING_CONFIG,
  closedEvaluationBarIndex,
} from "./opportunity-radar-config";
import type { OpportunityRadarSymbol, OpportunityRadarTimeframeId } from "./opportunity-radar-types";
import { OPPORTUNITY_RADAR_SD_V1 } from "./opportunity-radar-supply-demand-config";
import type {
  SupplyDemandBosState,
  SupplyDemandCandidate,
  SupplyDemandSourceFamily,
  SupplyDemandStrengthLevel,
  SupplyDemandStrengthMetrics,
  SupplyDemandZoneType,
} from "./opportunity-radar-supply-demand-types";
import { OPPORTUNITY_RADAR_SD_SCHEMA_VERSION } from "./opportunity-radar-supply-demand-types";
import { advanceSupplyDemandLifecycle } from "./opportunity-radar-supply-demand-lifecycle";

const MIN_EVAL_BAR = 48;

function atrAt(candles: readonly Candle[], bar: number): number | null {
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const v = atr[bar];
  return v != null && v > 0 && isFinite(v) ? v : null;
}

export function supplyDemandIdentityKey(parts: {
  symbol: OpportunityRadarSymbol;
  timeframeId: OpportunityRadarTimeframeId;
  sourceFamily: SupplyDemandSourceFamily;
  type: SupplyDemandZoneType;
  originIndex: number;
}): string {
  return [
    parts.symbol,
    parts.timeframeId,
    parts.sourceFamily,
    parts.type,
    String(parts.originIndex),
  ].join("|");
}

export function supplyDemandStableId(parts: {
  symbol: OpportunityRadarSymbol;
  timeframeId: OpportunityRadarTimeframeId;
  sourceFamily: SupplyDemandSourceFamily;
  type: SupplyDemandZoneType;
  originIndex: number;
}): string {
  return [
    "OR_SD",
    parts.symbol,
    parts.timeframeId,
    parts.sourceFamily,
    parts.type,
    `origin_${parts.originIndex}`,
  ].join("_");
}

export function closeToOpenZone(
  type: SupplyDemandZoneType,
  candle: Candle
): { upper: number; lower: number } | null {
  const upper = Math.max(candle.open, candle.close);
  const lower = Math.min(candle.open, candle.close);
  if (upper <= lower) {
    const pin = candle.close;
    return { upper: pin + 1e-8, lower: pin - 1e-8 };
  }
  return { upper, lower };
}

export function computeSupplyDemandStrengthMetrics(
  candles: readonly Candle[],
  originIndex: number,
  extremeIndex: number,
  extremePrice: number,
  direction: "BULLISH" | "BEARISH",
  atr: number
): SupplyDemandStrengthMetrics {
  let maxBodyAtr = 0;
  let bodyRatioSum = 0;
  let n = 0;
  let consecutive = 0;
  let maxConsecutive = 0;
  const start = Math.min(originIndex, extremeIndex);
  const end = Math.max(originIndex, extremeIndex);
  for (let i = start; i <= end; i++) {
    const c = candles[i]!;
    const body = Math.abs(c.close - c.open);
    maxBodyAtr = Math.max(maxBodyAtr, body / atr);
    const range = c.high - c.low;
    bodyRatioSum += range > 0 ? body / range : 0;
    n++;
    const bull = c.close > c.open;
    const bear = c.close < c.open;
    if ((direction === "BULLISH" && bull) || (direction === "BEARISH" && bear)) {
      consecutive++;
      maxConsecutive = Math.max(maxConsecutive, consecutive);
    } else {
      consecutive = 0;
    }
  }
  const originClose = candles[originIndex]!.close;
  const originToExtremeATR = Math.abs(extremePrice - originClose) / atr;
  return {
    displacementATR: originToExtremeATR,
    bodyATR: maxBodyAtr,
    bodyRatio: n ? bodyRatioSum / n : 0,
    consecutiveCandles: maxConsecutive,
    duration: Math.max(1, end - start + 1),
    originToExtremeATR,
  };
}

function assignStrengthLevel(
  displacementATR: number,
  history: readonly number[]
): { level: SupplyDemandStrengthLevel; note: string | null } {
  if (history.length < OPPORTUNITY_RADAR_SD_V1.strengthMinSamplesForTfQuartiles) {
    return { level: levelFromFixedBands(displacementATR), note: "GLOBAL_BANDS_INSUFFICIENT_TF_SAMPLES" };
  }
  const s = [...history].sort((a, b) => a - b);
  const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]!;
  const weakMax = q(0.25);
  const moderateMax = q(0.5);
  const strongMax = q(0.75);
  if (displacementATR <= weakMax) {
    return { level: "D1_WEAK", note: null };
  }
  if (displacementATR <= moderateMax) {
    return { level: "D2_MODERATE", note: null };
  }
  if (displacementATR <= strongMax) {
    return { level: "D3_STRONG", note: null };
  }
  return { level: "D4_VERY_STRONG", note: null };
}

/** Deterministic fallback bands (not Phase 3 research constants — coarse V1 only). */
function levelFromFixedBands(d: number): SupplyDemandStrengthLevel {
  if (d < 0.85) {
    return "D1_WEAK";
  }
  if (d < 1.35) {
    return "D2_MODERATE";
  }
  if (d < 2.0) {
    return "D3_STRONG";
  }
  return "D4_VERY_STRONG";
}

function bosAtBar(events: readonly ClassifiedStructureEvent[], E: number, dir: "UP" | "DOWN"): boolean {
  return events.some((e) => e.eventType === "BOS" && e.direction === dir && e.knownAtBarIndex === E);
}

function lastOppositeIndex(candles: readonly Candle[], start: number, type: SupplyDemandZoneType): number | null {
  for (let i = start - 1; i >= 0; i--) {
    const c = candles[i]!;
    if (type === "DEMAND" && c.close < c.open) {
      return i;
    }
    if (type === "SUPPLY" && c.close > c.open) {
      return i;
    }
  }
  return null;
}

function swingBeforeIndex(swings: readonly SwingPoint[], idx: number, type: "HIGH" | "LOW"): SwingPoint | null {
  let best: SwingPoint | null = null;
  for (const s of swings) {
    if (s.type !== type || s.index >= idx) {
      continue;
    }
    if (!best || s.index > best.index) {
      best = s;
    }
  }
  return best;
}

interface RawEmit {
  sourceFamily: SupplyDemandSourceFamily;
  type: SupplyDemandZoneType;
  originIndex: number;
  createdAtBar: number;
  bosStateAtCreation: SupplyDemandBosState;
  metrics: SupplyDemandStrengthMetrics;
}

function detectRawAtBar(candles: readonly Candle[], E: number): RawEmit[] {
  const msl = buildMarketStructureSnapshotAtBar({
    candles,
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  const atr = atrAt(candles, E);
  if (atr == null) {
    return [];
  }
  const out: RawEmit[] = [];
  const swings = msl.confirmedSwings;
  const events = msl.break.classifiedEvents;

  if (swings.length >= 2) {
    const cur = swings[swings.length - 1]!;
    const prev = swings[swings.length - 2]!;
    if (cur.index + OPPORTUNITY_RADAR_SWING_CONFIG.rightBars === E) {
      const type: SupplyDemandZoneType = cur.type === "HIGH" ? "DEMAND" : "SUPPLY";
      const dir = type === "DEMAND" ? "UP" : "DOWN";
      const o1 = lastOppositeIndex(candles, cur.index, type);
      if (o1 != null) {
        const metrics = computeSupplyDemandStrengthMetrics(
          candles,
          o1,
          cur.index,
          cur.price,
          type === "DEMAND" ? "BULLISH" : "BEARISH",
          atr
        );
        if (metrics.displacementATR >= OPPORTUNITY_RADAR_SD_V1.minDisplacementAtr) {
          out.push({
            sourceFamily: "IMPULSE_ORIGIN",
            type,
            originIndex: o1,
            createdAtBar: E,
            bosStateAtCreation: bosAtBar(events, E, dir) ? "BOS_CONFIRMED" : "PRE_BOS",
            metrics,
          });
        }
      }
    }
  }

  const bosUp = events.find((e) => e.eventType === "BOS" && e.direction === "UP" && e.knownAtBarIndex === E);
  if (bosUp) {
    const low = swingBeforeIndex(swings, bosUp.triggerBarIndex, "LOW");
    if (low) {
      const metrics = computeSupplyDemandStrengthMetrics(
        candles,
        low.index,
        bosUp.triggerBarIndex,
        candles[bosUp.triggerBarIndex]!.high,
        "BULLISH",
        atr
      );
      if (metrics.displacementATR >= OPPORTUNITY_RADAR_SD_V1.minDisplacementAtr) {
        out.push({
          sourceFamily: "PIVOT_STRUCTURE",
          type: "DEMAND",
          originIndex: low.index,
          createdAtBar: E,
          bosStateAtCreation: "BOS_CONFIRMED",
          metrics,
        });
      }
    }
  }

  const bosDown = events.find(
    (e) => e.eventType === "BOS" && e.direction === "DOWN" && e.knownAtBarIndex === E
  );
  if (bosDown) {
    const hi = swingBeforeIndex(swings, bosDown.triggerBarIndex, "HIGH");
    if (hi) {
      const metrics = computeSupplyDemandStrengthMetrics(
        candles,
        hi.index,
        bosDown.triggerBarIndex,
        candles[bosDown.triggerBarIndex]!.low,
        "BEARISH",
        atr
      );
      if (metrics.displacementATR >= OPPORTUNITY_RADAR_SD_V1.minDisplacementAtr) {
        out.push({
          sourceFamily: "PIVOT_STRUCTURE",
          type: "SUPPLY",
          originIndex: hi.index,
          createdAtBar: E,
          bosStateAtCreation: "BOS_CONFIRMED",
          metrics,
        });
      }
    }
  }

  for (const p of msl.structurePairs) {
    if (p.knownAtBarIndex !== E) {
      continue;
    }
    if (p.kind === "LOW" && p.structure === "HL") {
      const pivot = swings.find((s) => s.index === p.fromIndex && s.type === "LOW");
      if (pivot && p.toIndex != null) {
        const metrics = computeSupplyDemandStrengthMetrics(
          candles,
          pivot.index,
          p.toIndex,
          candles[p.toIndex]!.high,
          "BULLISH",
          atr
        );
        if (
          metrics.displacementATR >= OPPORTUNITY_RADAR_SD_V1.minDisplacementAtr &&
          !bosAtBar(events, E, "UP")
        ) {
          out.push({
            sourceFamily: "PIVOT_STRUCTURE",
            type: "DEMAND",
            originIndex: pivot.index,
            createdAtBar: E,
            bosStateAtCreation: "PRE_BOS",
            metrics,
          });
        }
      }
    }
    if (p.kind === "HIGH" && p.structure === "LH") {
      const pivot = swings.find((s) => s.index === p.fromIndex && s.type === "HIGH");
      if (pivot && p.toIndex != null) {
        const metrics = computeSupplyDemandStrengthMetrics(
          candles,
          pivot.index,
          p.toIndex,
          candles[p.toIndex]!.low,
          "BEARISH",
          atr
        );
        if (
          metrics.displacementATR >= OPPORTUNITY_RADAR_SD_V1.minDisplacementAtr &&
          !bosAtBar(events, E, "DOWN")
        ) {
          out.push({
            sourceFamily: "PIVOT_STRUCTURE",
            type: "SUPPLY",
            originIndex: pivot.index,
            createdAtBar: E,
            bosStateAtCreation: "PRE_BOS",
            metrics,
          });
        }
      }
    }
  }

  return out;
}

function buildBosTimeline(candles: readonly Candle[]): ClassifiedStructureEvent[] {
  const all: ClassifiedStructureEvent[] = [];
  for (let E = MIN_EVAL_BAR; E < candles.length; E++) {
    const slice = candles.slice(0, E + 1);
    const msl = buildMarketStructureSnapshotAtBar({
      candles: slice,
      evaluationBarIndex: E,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    });
    for (const e of msl.break.classifiedEvents) {
      if (e.eventType === "BOS" && e.knownAtBarIndex === E) {
        all.push(e);
      }
    }
  }
  return all;
}

function resolveBosState(
  candles: readonly Candle[],
  createdAtBar: number,
  type: SupplyDemandZoneType,
  atCreation: SupplyDemandBosState,
  bosTimeline: readonly ClassifiedStructureEvent[]
): { resolved: SupplyDemandBosState; bar: number | null } {
  if (atCreation === "BOS_CONFIRMED") {
    return { resolved: "BOS_CONFIRMED", bar: createdAtBar };
  }
  const dir = type === "DEMAND" ? "UP" : "DOWN";
  for (let i = createdAtBar + 1; i < candles.length; i++) {
    if (bosTimeline.some((e) => e.knownAtBarIndex === i && e.direction === dir)) {
      return { resolved: "BOS_CONFIRMED", bar: i };
    }
  }
  return { resolved: "PRE_BOS", bar: null };
}

export function detectSupplyDemandCandidates(
  symbol: OpportunityRadarSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  candles: readonly Candle[]
): SupplyDemandCandidate[] {
  if (candles.length <= MIN_EVAL_BAR) {
    return [];
  }
  const evalEnd = closedEvaluationBarIndex(candles.length);
  const closed = candles.slice(0, evalEnd + 1);
  const registry = new Map<string, RawEmit>();
  const displacementsByBar: { bar: number; d: number }[] = [];

  for (let E = MIN_EVAL_BAR; E <= evalEnd; E++) {
    const slice = closed.slice(0, E + 1);
    for (const raw of detectRawAtBar(slice, E)) {
      const key = supplyDemandIdentityKey({
        symbol,
        timeframeId,
        sourceFamily: raw.sourceFamily,
        type: raw.type,
        originIndex: raw.originIndex,
      });
      if (!registry.has(key)) {
        registry.set(key, raw);
      }
      displacementsByBar.push({ bar: E, d: raw.metrics.displacementATR });
    }
  }

  const bosTimeline = buildBosTimeline(closed);
  const nowIso = new Date().toISOString();
  const candidates: SupplyDemandCandidate[] = [];

  for (const raw of registry.values()) {
    const anchor = closed[raw.originIndex];
    if (!anchor) {
      continue;
    }
    const atr = atrAt(closed, raw.createdAtBar);
    if (atr == null) {
      continue;
    }
    const box = closeToOpenZone(raw.type, anchor);
    if (!box || box.upper <= box.lower) {
      continue;
    }

    const causalHistory = displacementsByBar
      .filter((x) => x.bar <= raw.createdAtBar)
      .map((x) => x.d);
    const { level, note } = assignStrengthLevel(raw.metrics.displacementATR, causalHistory);
    const strengthTf = assignStrengthLevel(raw.metrics.displacementATR, causalHistory);

    const bos = resolveBosState(
      closed,
      raw.createdAtBar,
      raw.type,
      raw.bosStateAtCreation,
      bosTimeline
    );
    const life = advanceSupplyDemandLifecycle(closed, {
      createdAtBar: raw.createdAtBar,
      type: raw.type,
      zoneUpper: box.upper,
      zoneLower: box.lower,
    });

    const stable = supplyDemandStableId({
      symbol,
      timeframeId,
      sourceFamily: raw.sourceFamily,
      type: raw.type,
      originIndex: raw.originIndex,
    });

    candidates.push({
      schemaVersion: OPPORTUNITY_RADAR_SD_SCHEMA_VERSION,
      candidateId: stable,
      identityKey: supplyDemandIdentityKey({
        symbol,
        timeframeId,
        sourceFamily: raw.sourceFamily,
        type: raw.type,
        originIndex: raw.originIndex,
      }),
      symbol,
      timeframeId,
      sourceFamily: raw.sourceFamily,
      type: raw.type,
      originIndex: raw.originIndex,
      originTimestamp: new Date(anchor.time).toISOString(),
      createdAtBar: raw.createdAtBar,
      zoneUpper: box.upper,
      zoneLower: box.lower,
      zoneWidthATR: (box.upper - box.lower) / atr,
      bosStateAtCreation: raw.bosStateAtCreation,
      bosStateResolved: bos.resolved,
      bosStateResolvedBar: bos.bar,
      strengthMetrics: raw.metrics,
      strengthLevel: level,
      strengthLevelTf: strengthTf.level,
      strengthClassifierNote: note ?? strengthTf.note,
      lifecycleState: life.lifecycleState,
      flags: life.flags,
      crossSourceRelation: "NONE",
      relatedCandidateIds: [],
      createdAtUtc: nowIso,
      updatedAtUtc: nowIso,
    });
  }

  markCrossSourceRelations(candidates);
  return candidates;
}

function markCrossSourceRelations(candidates: SupplyDemandCandidate[]): void {
  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const a = candidates[i]!;
      const b = candidates[j]!;
      if (a.sourceFamily === b.sourceFamily || a.type !== b.type) {
        continue;
      }
      if (Math.abs(a.originIndex - b.originIndex) > 3) {
        continue;
      }
      const interLow = Math.max(a.zoneLower, b.zoneLower);
      const interHigh = Math.min(a.zoneUpper, b.zoneUpper);
      if (interHigh <= interLow) {
        continue;
      }
      a.crossSourceRelation = "CROSS_SOURCE_RELATED";
      b.crossSourceRelation = "CROSS_SOURCE_RELATED";
      if (!a.relatedCandidateIds.includes(b.candidateId)) {
        a.relatedCandidateIds.push(b.candidateId);
      }
      if (!b.relatedCandidateIds.includes(a.candidateId)) {
        b.relatedCandidateIds.push(a.candidateId);
      }
    }
  }
}
