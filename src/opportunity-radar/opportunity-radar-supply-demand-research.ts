/**
 * Supply/Demand source-family research (RESEARCH ONLY — not production S/D).
 * Families: PIVOT_STRUCTURE, IMPULSE_ORIGIN
 */
import type { Candle } from "../wave/types";
import type { SwingPoint } from "../wave/types";
import { computeAtrSeries } from "../wave/swing-detector";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import type { MarketStructureSnapshot } from "../wave/market-structure/market-structure-types";
import type { ClassifiedStructureEvent } from "../wave/market-structure/market-structure-break-types";
import {
  OPPORTUNITY_RADAR_SWING_CONFIG,
  OPPORTUNITY_RADAR_SYMBOLS,
  OPPORTUNITY_RADAR_TIMEFRAMES,
} from "./opportunity-radar-config";
import type {
  OpportunityRadarSymbol,
  OpportunityRadarTimeframeId,
} from "./opportunity-radar-types";
import { classifyStructureSignificanceBand } from "./opportunity-radar-structure-visual";
import type { OpportunityStructureSignificanceBand } from "./opportunity-radar-types";

export const OR_SD_RESEARCH_SCHEMA_VERSION = "1.0" as const;

export type SdSourceFamily = "PIVOT_STRUCTURE" | "IMPULSE_ORIGIN";

export type SdZoneType = "SUPPLY" | "DEMAND";

export type PivotGeometryId = "A1_WICK_RANGE" | "A2_BODY" | "A3_PIVOT_TO_EXTREME";

export type OriginGeometryId =
  | "O1_LAST_OPPOSITE_CANDLE"
  | "O2_BASE_RANGE"
  | "O3_FULL_CANDLE"
  | "O3_BODY"
  | "O3_WICK_RANGE";

export type DisplacementThresholdId = "B1_1_0_ATR" | "B2_1_5_ATR" | "B3_2_0_ATR" | "B4_SIGNIFICANCE";

export type SdReadinessStatus =
  | "NOT_READY"
  | "RESEARCH_CANDIDATE"
  | "PARTIALLY_SUPPORTED"
  | "PROMISING";

export interface SdResearchZone {
  symbol: OpportunityRadarSymbol;
  timeframeId: OpportunityRadarTimeframeId;
  sourceFamily: SdSourceFamily;
  candidateId: string;
  geometry: PivotGeometryId | OriginGeometryId;
  type: SdZoneType;
  upperPrice: number;
  lowerPrice: number;
  originIndex: number;
  originTimestamp: string;
  createdAtBar: number;
  triggerIndex: number | null;
  triggerTimestamp: string | null;
  displacementSize: number | null;
  displacementATR: number | null;
  confidence: number | null;
  validation: SdZoneValidation | null;
}

export interface SdZoneValidation {
  structuralRelevance: boolean;
  displacementAfterOriginAtr: number | null;
  revisitCount: number;
  reactionAtrMax: number | null;
  penetrationDepthAtr: number | null;
  brokenByClose: boolean;
  falseReactionHint: boolean;
}

export interface LookaheadCheckResult {
  barIndex: number;
  pass: boolean;
  mismatchCount: number;
  comparedCount: number;
}

export interface SdSourceFamilyResearchReport {
  schemaVersion: typeof OR_SD_RESEARCH_SCHEMA_VERSION;
  generatedAtUtc: string;
  zoneCount: number;
  zones: SdResearchZone[];
  aggregateBySource: Record<
    SdSourceFamily,
    {
      zoneCount: number;
      medianWidthAtr: number | null;
      revisitRate: number | null;
      medianReactionAtr: number | null;
      breakRate: number | null;
      readiness: SdReadinessStatus;
      lookahead: LookaheadCheckResult[];
    }
  >;
  aggregateByTimeframe: Record<
    OpportunityRadarTimeframeId,
    Record<SdSourceFamily, { zoneCount: number; medianWidthAtr: number | null }>
  >;
  comparisonTable: {
    source: SdSourceFamily;
    bestGeometry: string;
    detectionQuality: string;
    reaction: string;
    stability: string;
    lookahead: "PASS" | "FAIL" | "MIXED";
    status: SdReadinessStatus;
  }[];
  productionImplementationAllowed: false;
  recommendation: string;
}

const MIN_EVAL_BAR = 48;
const DISPLACEMENT_ATR: Record<DisplacementThresholdId, number | null> = {
  B1_1_0_ATR: 1.0,
  B2_1_5_ATR: 1.5,
  B3_2_0_ATR: 2.0,
  B4_SIGNIFICANCE: null,
};
const SIGNIFICANCE_OK = new Set<OpportunityStructureSignificanceBand>([
  "LOCAL",
  "STRUCTURAL",
  "EXTENDED",
]);

function atrAt(candles: readonly Candle[], bar: number): number | null {
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const v = atr[bar];
  return v != null && v > 0 && isFinite(v) ? v : null;
}

function boundsFromPrices(a: number, b: number): { upper: number; lower: number } | null {
  if (!isFinite(a) || !isFinite(b) || a === b) {
    return null;
  }
  return { upper: Math.max(a, b), lower: Math.min(a, b) };
}

function candleWickRange(c: Candle): { upper: number; lower: number } {
  return { upper: c.high, lower: c.low };
}

function candleBodyRange(c: Candle): { upper: number; lower: number } {
  return { upper: Math.max(c.open, c.close), lower: Math.min(c.open, c.close) };
}

function pivotGeometry(
  candles: readonly Candle[],
  pivotIndex: number,
  pivotPrice: number,
  type: SdZoneType,
  geometry: PivotGeometryId,
  msl: MarketStructureSnapshot
): { upper: number; lower: number } | null {
  const c = candles[pivotIndex];
  if (!c) {
    return null;
  }
  if (geometry === "A1_WICK_RANGE") {
    return candleWickRange(c);
  }
  if (geometry === "A2_BODY") {
    const b = candleBodyRange(c);
    if (b.upper === b.lower) {
      return boundsFromPrices(pivotPrice - 1e-8, pivotPrice + 1e-8);
    }
    return b;
  }
  const swings = msl.confirmedSwings.filter((s) => s.index > pivotIndex);
  const next = swings[0];
  if (!next) {
    return candleWickRange(c);
  }
  if (type === "DEMAND") {
    return boundsFromPrices(pivotPrice, next.type === "HIGH" ? next.price : c.high);
  }
  return boundsFromPrices(next.type === "LOW" ? next.price : c.low, pivotPrice);
}

function originGeometryO1(
  candles: readonly Candle[],
  impulseStartBar: number,
  type: SdZoneType,
  variant: OriginGeometryId
): { upper: number; lower: number; originIndex: number } | null {
  for (let i = impulseStartBar - 1; i >= 0; i--) {
    const c = candles[i]!;
    const bearish = c.close < c.open;
    const bullish = c.close > c.open;
    if (type === "DEMAND" && bearish) {
      const r =
        variant === "O3_BODY"
          ? candleBodyRange(c)
          : variant === "O3_WICK_RANGE" || variant === "O1_LAST_OPPOSITE_CANDLE" || variant === "O3_FULL_CANDLE"
            ? candleWickRange(c)
            : candleWickRange(c);
      return { ...r, originIndex: i };
    }
    if (type === "SUPPLY" && bullish) {
      const r =
        variant === "O3_BODY"
          ? candleBodyRange(c)
          : candleWickRange(c);
      return { ...r, originIndex: i };
    }
  }
  return null;
}

function originGeometryO2(
  candles: readonly Candle[],
  impulseStartBar: number,
  baseLen: number,
  variant: OriginGeometryId
): { upper: number; lower: number; originIndex: number } | null {
  const start = impulseStartBar - baseLen;
  if (start < 0) {
    return null;
  }
  let upper = -Infinity;
  let lower = Infinity;
  let originIndex = start;
  for (let i = start; i < impulseStartBar; i++) {
    const c = candles[i]!;
    const r =
      variant === "O3_BODY"
        ? candleBodyRange(c)
        : variant === "O3_WICK_RANGE"
          ? candleWickRange(c)
          : candleWickRange(c);
    upper = Math.max(upper, r.upper);
    lower = Math.min(lower, r.lower);
    originIndex = i;
  }
  if (!isFinite(upper) || !isFinite(lower)) {
    return null;
  }
  return { upper, lower, originIndex };
}

function swingSignificance(
  swings: readonly SwingPoint[],
  idx: number,
  candles: readonly Candle[]
): OpportunityStructureSignificanceBand | null {
  const s = swings.find((x) => x.index === idx);
  if (!s) {
    return null;
  }
  const prev = swings.filter((x) => x.index < idx).pop();
  if (!prev) {
    return null;
  }
  const atr = atrAt(candles, idx);
  if (atr == null) {
    return null;
  }
  return classifyStructureSignificanceBand(Math.abs(s.price - prev.price) / atr);
}

function lastEventAtBar(
  events: readonly ClassifiedStructureEvent[],
  E: number,
  type: "BOS" | "CHoCH",
  direction: "UP" | "DOWN"
): ClassifiedStructureEvent | null {
  let best: ClassifiedStructureEvent | null = null;
  for (const e of events) {
    if (e.eventType !== type || e.direction !== direction) {
      continue;
    }
    if (e.knownAtBarIndex !== E) {
      continue;
    }
    best = e;
  }
  return best;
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

function pushZone(
  out: SdResearchZone[],
  base: Omit<SdResearchZone, "validation" | "confidence">,
  candles: readonly Candle[],
  fullCandles: readonly Candle[]
): void {
  if (base.upperPrice <= base.lowerPrice) {
    return;
  }
  const z: SdResearchZone = {
    ...base,
    confidence: base.displacementATR != null ? Math.min(1, base.displacementATR / 3) : 0.3,
    validation: validateZone(fullCandles, base),
  };
  out.push(z);
}

export function validateZone(
  candles: readonly Candle[],
  zone: Pick<
    SdResearchZone,
    "createdAtBar" | "type" | "upperPrice" | "lowerPrice" | "originIndex"
  >
): SdZoneValidation {
  const E = zone.createdAtBar;
  let revisitCount = 0;
  let reactionAtrMax: number | null = null;
  let penetrationDepthAtr: number | null = null;
  let brokenByClose = false;
  let leftZone = false;
  let falseReactionHint = false;
  const atr = atrAt(candles, E) ?? 1;

  for (let i = E + 1; i < candles.length; i++) {
    const c = candles[i]!;
    const inside = c.low <= zone.upperPrice && c.high >= zone.lowerPrice;
    const closeInside = c.close <= zone.upperPrice && c.close >= zone.lowerPrice;

    if (zone.type === "DEMAND") {
      if (c.close < zone.lowerPrice) {
        brokenByClose = true;
      }
      if (!leftZone && c.low > zone.upperPrice) {
        leftZone = true;
      }
      if (leftZone && inside) {
        revisitCount++;
        const reaction = (c.high - zone.upperPrice) / atr;
        if (reactionAtrMax == null || reaction > reactionAtrMax) {
          reactionAtrMax = reaction;
        }
        if (c.close < zone.lowerPrice) {
          falseReactionHint = true;
        }
      }
      if (inside) {
        const pen = (zone.lowerPrice - c.low) / atr;
        if (penetrationDepthAtr == null || pen > penetrationDepthAtr) {
          penetrationDepthAtr = Math.max(0, pen);
        }
      }
    } else {
      if (c.close > zone.upperPrice) {
        brokenByClose = true;
      }
      if (!leftZone && c.high < zone.lowerPrice) {
        leftZone = true;
      }
      if (leftZone && inside) {
        revisitCount++;
        const reaction = (zone.lowerPrice - c.low) / atr;
        if (reactionAtrMax == null || reaction > reactionAtrMax) {
          reactionAtrMax = reaction;
        }
        if (c.close > zone.upperPrice) {
          falseReactionHint = true;
        }
      }
      if (inside) {
        const pen = (c.high - zone.upperPrice) / atr;
        if (penetrationDepthAtr == null || pen > penetrationDepthAtr) {
          penetrationDepthAtr = Math.max(0, pen);
        }
      }
    }
    if (brokenByClose && closeInside) {
      /* continue scanning */
    }
  }

  const disp =
    zone.type === "DEMAND"
      ? candles.slice(E + 1, Math.min(E + 30, candles.length)).reduce(
          (m, c) => Math.max(m, c.high),
          zone.lowerPrice
        ) - zone.upperPrice
      : zone.upperPrice -
        candles.slice(E + 1, Math.min(E + 30, candles.length)).reduce(
          (m, c) => Math.min(m, c.low),
          zone.upperPrice
        );

  return {
    structuralRelevance: true,
    displacementAfterOriginAtr: disp / atr,
    revisitCount,
    reactionAtrMax,
    penetrationDepthAtr,
    brokenByClose,
    falseReactionHint,
  };
}

function detectPivotStructureAtE(
  symbol: OpportunityRadarSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  candles: readonly Candle[],
  msl: MarketStructureSnapshot,
  E: number,
  fullCandles: readonly Candle[]
): SdResearchZone[] {
  const out: SdResearchZone[] = [];
  const swings = msl.confirmedSwings;
  const events = msl.break.classifiedEvents;
  const geometries: PivotGeometryId[] = ["A1_WICK_RANGE", "A2_BODY", "A3_PIVOT_TO_EXTREME"];

  const emitPivot = (
    candidateId: string,
    type: SdZoneType,
    pivot: SwingPoint,
    triggerIndex: number | null,
    displacementATR: number | null
  ) => {
    for (const g of geometries) {
      const box = pivotGeometry(candles, pivot.index, pivot.price, type, g, msl);
      if (!box) {
        continue;
      }
      pushZone(
        out,
        {
          symbol,
          timeframeId,
          sourceFamily: "PIVOT_STRUCTURE",
          candidateId,
          geometry: g,
          type,
          upperPrice: box.upper,
          lowerPrice: box.lower,
          originIndex: pivot.index,
          originTimestamp: new Date(candles[pivot.index]!.time).toISOString(),
          createdAtBar: E,
          triggerIndex,
          triggerTimestamp:
            triggerIndex != null ? new Date(candles[triggerIndex]!.time).toISOString() : null,
          displacementSize: null,
          displacementATR,
        },
        candles,
        fullCandles
      );
    }
  };

  const lastLow = swings.filter((s) => s.type === "LOW").pop();
  const lastHigh = swings.filter((s) => s.type === "HIGH").pop();
  if (lastLow && lastLow.index + OPPORTUNITY_RADAR_SWING_CONFIG.rightBars === E) {
    const sig = swingSignificance(swings, lastLow.index, candles);
    if (sig && sig !== "MICRO") {
      emitPivot("PS_MEANINGFUL_SWING_LOW", "DEMAND", lastLow, E, null);
    }
  }
  if (lastHigh && lastHigh.index + OPPORTUNITY_RADAR_SWING_CONFIG.rightBars === E) {
    const sig = swingSignificance(swings, lastHigh.index, candles);
    if (sig && sig !== "MICRO") {
      emitPivot("PS_MEANINGFUL_SWING_HIGH", "SUPPLY", lastHigh, E, null);
    }
  }

  const bosUp = lastEventAtBar(events, E, "BOS", "UP");
  if (bosUp) {
    const low = swingBeforeIndex(swings, bosUp.triggerBarIndex, "LOW");
    if (low) {
      const atr = atrAt(candles, E);
      const disp = atr != null ? (candles[bosUp.triggerBarIndex]!.high - low.price) / atr : null;
      emitPivot("PS_PRE_BOS_UP_LOW", "DEMAND", low, bosUp.triggerBarIndex, disp);
    }
  }
  const bosDown = lastEventAtBar(events, E, "BOS", "DOWN");
  if (bosDown) {
    const hi = swingBeforeIndex(swings, bosDown.triggerBarIndex, "HIGH");
    if (hi) {
      const atr = atrAt(candles, E);
      const disp = atr != null ? (hi.price - candles[bosDown.triggerBarIndex]!.low) / atr : null;
      emitPivot("PS_PRE_BOS_DOWN_HIGH", "SUPPLY", hi, bosDown.triggerBarIndex, disp);
    }
  }

  for (const p of msl.structurePairs) {
    if (p.knownAtBarIndex !== E) {
      continue;
    }
    if (p.kind === "LOW" && p.structure === "HL") {
      const pivot = swings.find((s) => s.index === p.fromIndex && s.type === "LOW");
      if (pivot) {
        emitPivot("PS_PRE_HL_LOW", "DEMAND", pivot, p.toIndex, null);
      }
    }
    if (p.kind === "HIGH" && p.structure === "LH") {
      const pivot = swings.find((s) => s.index === p.fromIndex && s.type === "HIGH");
      if (pivot) {
        emitPivot("PS_PRE_LH_HIGH", "SUPPLY", pivot, p.toIndex, null);
      }
    }
  }

  if (swings.length >= 2) {
    const cur = swings[swings.length - 1]!;
    const prev = swings[swings.length - 2]!;
    if (cur.index + OPPORTUNITY_RADAR_SWING_CONFIG.rightBars === E) {
      const atr = atrAt(candles, E);
      const leg = atr != null ? Math.abs(cur.price - prev.price) / atr : null;
      if (leg != null && leg >= 1.0) {
        if (cur.type === "HIGH" && prev.type === "LOW") {
          emitPivot("PS_PRE_DISPLACEMENT_LOW", "DEMAND", prev, cur.index, leg);
        }
        if (cur.type === "LOW" && prev.type === "HIGH") {
          emitPivot("PS_PRE_DISPLACEMENT_HIGH", "SUPPLY", prev, cur.index, leg);
        }
      }
    }
  }

  return out;
}

function detectImpulseOriginAtE(
  symbol: OpportunityRadarSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  candles: readonly Candle[],
  msl: MarketStructureSnapshot,
  E: number,
  fullCandles: readonly Candle[]
): SdResearchZone[] {
  const out: SdResearchZone[] = [];
  const swings = msl.confirmedSwings;
  if (swings.length < 2) {
    return out;
  }
  const cur = swings[swings.length - 1]!;
  const prev = swings[swings.length - 2]!;
  if (cur.index + OPPORTUNITY_RADAR_SWING_CONFIG.rightBars !== E) {
    return out;
  }
  const atr = atrAt(candles, E);
  if (atr == null) {
    return out;
  }
  const legAtr = Math.abs(cur.price - prev.price) / atr;
  const sig = classifyStructureSignificanceBand(legAtr);

  const thresholds: DisplacementThresholdId[] = [
    "B1_1_0_ATR",
    "B2_1_5_ATR",
    "B3_2_0_ATR",
    "B4_SIGNIFICANCE",
  ];

  for (const th of thresholds) {
    const minAtr = DISPLACEMENT_ATR[th];
    if (minAtr != null && legAtr < minAtr) {
      continue;
    }
    if (th === "B4_SIGNIFICANCE" && (!sig || !SIGNIFICANCE_OK.has(sig))) {
      continue;
    }

    const type: SdZoneType = cur.type === "HIGH" ? "DEMAND" : "SUPPLY";
    const impulseStart = cur.index;
    const o1Variants: OriginGeometryId[] = [
      "O1_LAST_OPPOSITE_CANDLE",
      "O3_FULL_CANDLE",
      "O3_BODY",
      "O3_WICK_RANGE",
    ];
    for (const ov of o1Variants) {
      const g = originGeometryO1(candles, impulseStart, type, ov);
      if (!g) {
        continue;
      }
      pushZone(
        out,
        {
          symbol,
          timeframeId,
          sourceFamily: "IMPULSE_ORIGIN",
          candidateId: `IO_${th}_${ov}`,
          geometry: ov,
          type,
          upperPrice: g.upper,
          lowerPrice: g.lower,
          originIndex: g.originIndex,
          originTimestamp: new Date(candles[g.originIndex]!.time).toISOString(),
          createdAtBar: E,
          triggerIndex: impulseStart,
          triggerTimestamp: new Date(candles[impulseStart]!.time).toISOString(),
          displacementSize: Math.abs(cur.price - prev.price),
          displacementATR: legAtr,
        },
        candles,
        fullCandles
      );
    }
    for (const baseLen of [1, 2, 3, 4]) {
      for (const ov of ["O2_BASE_RANGE", "O3_BODY", "O3_WICK_RANGE"] as OriginGeometryId[]) {
        const g = originGeometryO2(candles, impulseStart, baseLen, ov);
        if (!g) {
          continue;
        }
        pushZone(
          out,
          {
            symbol,
            timeframeId,
            sourceFamily: "IMPULSE_ORIGIN",
            candidateId: `IO_${th}_BASE${baseLen}_${ov}`,
            geometry: ov === "O2_BASE_RANGE" ? "O2_BASE_RANGE" : ov,
            type,
            upperPrice: g.upper,
            lowerPrice: g.lower,
            originIndex: g.originIndex,
            originTimestamp: new Date(candles[g.originIndex]!.time).toISOString(),
            createdAtBar: E,
            triggerIndex: impulseStart,
            triggerTimestamp: new Date(candles[impulseStart]!.time).toISOString(),
            displacementSize: Math.abs(cur.price - prev.price),
            displacementATR: legAtr,
          },
          candles,
          fullCandles
        );
      }
    }
  }

  return out;
}

export function detectSupplyDemandZonesAtBar(
  symbol: OpportunityRadarSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  fullCandles: readonly Candle[],
  E: number
): SdResearchZone[] {
  if (E < MIN_EVAL_BAR || E >= fullCandles.length) {
    return [];
  }
  const candles = fullCandles.slice(0, E + 1);
  const msl = buildMarketStructureSnapshotAtBar({
    candles,
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  return [
    ...detectPivotStructureAtE(symbol, timeframeId, candles, msl, E, fullCandles),
    ...detectImpulseOriginAtE(symbol, timeframeId, candles, msl, E, fullCandles),
  ];
}

export function detectAllSupplyDemandZones(
  symbol: OpportunityRadarSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  candles: readonly Candle[]
): SdResearchZone[] {
  const all: SdResearchZone[] = [];
  for (let E = MIN_EVAL_BAR; E < candles.length; E++) {
    all.push(...detectSupplyDemandZonesAtBar(symbol, timeframeId, candles, E));
  }
  return all;
}

function zoneFingerprint(z: SdResearchZone): string {
  return [
    z.sourceFamily,
    z.candidateId,
    z.geometry,
    z.type,
    z.originIndex,
    z.createdAtBar,
    z.upperPrice.toFixed(8),
    z.lowerPrice.toFixed(8),
  ].join("|");
}

export function runLookaheadCheck(
  symbol: OpportunityRadarSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  candles: readonly Candle[],
  cutBar: number
): LookaheadCheckResult {
  const short = candles.slice(0, cutBar + 1);
  const shortZones = detectSupplyDemandZonesAtBar(symbol, timeframeId, short, cutBar);
  const fullZones = detectAllSupplyDemandZones(symbol, timeframeId, candles).filter(
    (z) => z.createdAtBar === cutBar
  );
  const shortFp = new Set(shortZones.map(zoneFingerprint));
  let mismatch = 0;
  for (const z of fullZones) {
    if (!shortFp.has(zoneFingerprint(z))) {
      mismatch++;
    }
  }
  const compared = fullZones.length;
  return {
    barIndex: cutBar,
    pass: mismatch === 0 && shortZones.length === fullZones.length,
    mismatchCount: mismatch,
    comparedCount: compared,
  };
}

function median(nums: number[]): number | null {
  if (!nums.length) {
    return null;
  }
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

function readinessFromMetrics(
  lookaheadPass: boolean,
  revisitRate: number | null,
  reaction: number | null
): SdReadinessStatus {
  if (!lookaheadPass) {
    return "NOT_READY";
  }
  if (revisitRate != null && revisitRate > 0.15 && reaction != null && reaction > 0.3) {
    return "PROMISING";
  }
  if (revisitRate != null && revisitRate > 0.08) {
    return "PARTIALLY_SUPPORTED";
  }
  if (reaction != null && reaction > 0.2) {
    return "RESEARCH_CANDIDATE";
  }
  return "NOT_READY";
}

export function buildSdSourceFamilyResearchReport(
  candlesBySymbol: Map<
    OpportunityRadarSymbol,
    Record<OpportunityRadarTimeframeId, Candle[]>
  >
): SdSourceFamilyResearchReport {
  const zones: SdResearchZone[] = [];
  const lookaheadBySource: Record<SdSourceFamily, LookaheadCheckResult[]> = {
    PIVOT_STRUCTURE: [],
    IMPULSE_ORIGIN: [],
  };

  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const byTf = candlesBySymbol.get(symbol);
    if (!byTf) {
      continue;
    }
    for (const tf of OPPORTUNITY_RADAR_TIMEFRAMES) {
      const candles = byTf[tf];
      if (!candles || candles.length < MIN_EVAL_BAR + 5) {
        continue;
      }
      zones.push(...detectAllSupplyDemandZones(symbol, tf, candles));
      for (const cut of [100, 150, 200].filter((b) => b < candles.length - 1)) {
        const r = runLookaheadCheck(symbol, tf, candles, cut);
        lookaheadBySource.PIVOT_STRUCTURE.push(r);
        lookaheadBySource.IMPULSE_ORIGIN.push(r);
      }
    }
  }

  const aggregateBySource = {} as SdSourceFamilyResearchReport["aggregateBySource"];
  for (const src of ["PIVOT_STRUCTURE", "IMPULSE_ORIGIN"] as const) {
    const subset = zones.filter((z) => z.sourceFamily === src);
    const widths = subset.map((z) => {
      const atr = atrAt(
        candlesBySymbol.get(z.symbol)![z.timeframeId]!,
        z.createdAtBar
      );
      return atr != null ? (z.upperPrice - z.lowerPrice) / atr : null;
    }).filter((x): x is number => x != null);
    const revisits = subset.filter((z) => (z.validation?.revisitCount ?? 0) > 0);
    const reactions = subset
      .map((z) => z.validation?.reactionAtrMax)
      .filter((x): x is number => x != null);
    const breaks = subset.filter((z) => z.validation?.brokenByClose);
    const lh = lookaheadBySource[src];
    const lhPass = lh.length > 0 && lh.every((x) => x.pass);
    aggregateBySource[src] = {
      zoneCount: subset.length,
      medianWidthAtr: median(widths),
      revisitRate: subset.length ? revisits.length / subset.length : null,
      medianReactionAtr: median(reactions),
      breakRate: subset.length ? breaks.length / subset.length : null,
      readiness: readinessFromMetrics(
        lhPass,
        subset.length ? revisits.length / subset.length : null,
        median(reactions)
      ),
      lookahead: lh,
    };
  }

  const aggregateByTimeframe = {} as SdSourceFamilyResearchReport["aggregateByTimeframe"];
  for (const tf of OPPORTUNITY_RADAR_TIMEFRAMES) {
    aggregateByTimeframe[tf] = {
      PIVOT_STRUCTURE: { zoneCount: 0, medianWidthAtr: null },
      IMPULSE_ORIGIN: { zoneCount: 0, medianWidthAtr: null },
    };
    for (const src of ["PIVOT_STRUCTURE", "IMPULSE_ORIGIN"] as const) {
      const subset = zones.filter((z) => z.timeframeId === tf && z.sourceFamily === src);
      const widths = subset.map((z) => {
        const atr = atrAt(
          candlesBySymbol.get(z.symbol)![z.timeframeId]!,
          z.createdAtBar
        );
        return atr != null ? (z.upperPrice - z.lowerPrice) / atr : null;
      }).filter((x): x is number => x != null);
      aggregateByTimeframe[tf][src] = {
        zoneCount: subset.length,
        medianWidthAtr: median(widths),
      };
    }
  }

  function bestGeometry(src: SdSourceFamily): string {
    const counts = new Map<string, number>();
    for (const z of zones.filter((x) => x.sourceFamily === src)) {
      counts.set(z.geometry, (counts.get(z.geometry) ?? 0) + 1);
    }
    let best = "—";
    let n = 0;
    for (const [g, c] of counts) {
      if (c > n) {
        best = g;
        n = c;
      }
    }
    return best;
  }

  const comparisonTable = (["PIVOT_STRUCTURE", "IMPULSE_ORIGIN"] as const).map((src) => {
    const agg = aggregateBySource[src];
    const lhStatus =
      agg.lookahead.length === 0
        ? "MIXED"
        : agg.lookahead.every((x) => x.pass)
          ? "PASS"
          : agg.lookahead.some((x) => x.pass)
            ? "MIXED"
            : "FAIL";
    return {
      source: src,
      bestGeometry: bestGeometry(src),
      detectionQuality: `${agg.zoneCount} zones · med width ${agg.medianWidthAtr?.toFixed(2) ?? "n/a"} ATR`,
      reaction: `revisit ${((agg.revisitRate ?? 0) * 100).toFixed(1)}% · med reaction ${agg.medianReactionAtr?.toFixed(2) ?? "n/a"} ATR`,
      stability: `break ${((agg.breakRate ?? 0) * 100).toFixed(1)}%`,
      lookahead: lhStatus as "PASS" | "FAIL" | "MIXED",
      status: agg.readiness,
    };
  });

  return {
    schemaVersion: OR_SD_RESEARCH_SCHEMA_VERSION,
    generatedAtUtc: new Date().toISOString(),
    zoneCount: zones.length,
    zones,
    aggregateBySource,
    aggregateByTimeframe,
    comparisonTable,
    productionImplementationAllowed: false,
    recommendation:
      "Continue research-only comparison; no chart/production S/D until family rules stabilize and lookahead remains PASS on extended samples.",
  };
}
