/**
 * S/D Phase 2B — close-based narrow zone + dedup research (RESEARCH ONLY).
 * Does not modify Phase 2A production path or MSL.
 */
import type { Candle } from "../wave/types";
import type { SwingPoint } from "../wave/types";
import { computeAtrSeries } from "../wave/swing-detector";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import type { MarketStructureSnapshot } from "../wave/market-structure/market-structure-types";
import {
  OPPORTUNITY_RADAR_SWING_CONFIG,
  OPPORTUNITY_RADAR_SYMBOLS,
  OPPORTUNITY_RADAR_TIMEFRAMES,
} from "./opportunity-radar-config";
import type {
  OpportunityRadarSymbol,
  OpportunityRadarTimeframeId,
} from "./opportunity-radar-types";
import {
  validateZone,
  type LookaheadCheckResult,
  type SdResearchZone,
  type SdSourceFamily,
  type SdZoneType,
  type SdZoneValidation,
} from "./opportunity-radar-supply-demand-research";

export const OR_SD_PHASE_2B_SCHEMA_VERSION = "1.0" as const;

/** Close-based narrow geometry research IDs (not production enums). */
export type NarrowCloseGeometryId =
  | "NC_DEMAND_CLOSE_TO_OPEN"
  | "NC_SUPPLY_CLOSE_TO_OPEN"
  | "NC_CLOSE_BAND_002_ATR"
  | "NC_CLOSE_BAND_005_ATR"
  | "NC_CLOSE_BAND_010_ATR"
  | "NC_BODY_CLOSE_HALF"
  | "NC_BASE_CLOSES_ENVELOPE"
  | "NC_BASE_CLOSES_BAND_005"
  | "REF_A2_BODY";

export type DedupPolicyId =
  | "DEDUP_NONE"
  | "DEDUP_ORIGIN_BAR_NARROWEST"
  | "DEDUP_OVERLAP_IOU_50_SAME_TYPE"
  | "DEDUP_OVERLAP_IOU_80_SAME_TYPE";

export interface SdPhase2BZone extends SdResearchZone {
  narrowGeometry: NarrowCloseGeometryId;
  widthAtrAtCreation: number | null;
  validationCloseTouch: SdZoneValidation | null;
}

export interface SdPhase2BGeometryAggregate {
  geometry: NarrowCloseGeometryId;
  sourceFamily: SdSourceFamily;
  zoneCount: number;
  medianWidthAtr: number | null;
  revisitRateWick: number | null;
  revisitRateClose: number | null;
  medianReactionAtrWick: number | null;
  medianReactionAtrClose: number | null;
  breakRate: number | null;
}

export interface SdPhase2BDedupAggregate {
  policy: DedupPolicyId;
  zoneCount: number;
  medianWidthAtr: number | null;
  revisitRateClose: number | null;
  medianReactionAtrClose: number | null;
  breakRate: number | null;
}

export interface SdPhase2BResearchReport {
  schemaVersion: typeof OR_SD_PHASE_2B_SCHEMA_VERSION;
  generatedAtUtc: string;
  phase2aBaselineReference: {
    pivotMedianWidthAtr: number;
    impulseMedianWidthAtr: number;
    note: string;
  };
  narrowedGrid: {
    pivotCandidates: string[];
    impulseThreshold: string;
    impulseOrigins: string[];
  };
  rawZoneCount: number;
  aggregateByGeometry: SdPhase2BGeometryAggregate[];
  aggregateByDedup: SdPhase2BDedupAggregate[];
  aggregateByTimeframe: Record<
    OpportunityRadarTimeframeId,
    { medianWidthAtr: number | null; revisitRateClose: number | null; zoneCount: number }
  >;
  lookahead: LookaheadCheckResult[];
  bestPick: {
    geometry: NarrowCloseGeometryId;
    dedupPolicy: DedupPolicyId;
    rationale: string;
  };
  productionImplementationAllowed: false;
  recommendation: string;
}

const MIN_EVAL_BAR = 48;
const IMPULSE_MIN_ATR = 1.5;
const PIVOT_CANDIDATES = ["PS_PRE_HL_LOW", "PS_PRE_LH_HIGH"] as const;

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

function candleBodyRange(c: Candle): { upper: number; lower: number } {
  return { upper: Math.max(c.open, c.close), lower: Math.min(c.open, c.close) };
}

function expandPin(close: number, atr: number, halfBandAtr: number): { upper: number; lower: number } {
  const w = halfBandAtr * atr;
  return { upper: close + w, lower: close - w };
}

function asymmetricCloseBand(
  type: SdZoneType,
  close: number,
  atr: number,
  halfBandAtr: number
): { upper: number; lower: number } {
  const w = halfBandAtr * atr;
  if (type === "DEMAND") {
    return { upper: close, lower: close - w * 2 };
  }
  return { upper: close + w * 2, lower: close };
}

/** Phase 3+ primary close/body zone (open↔close on anchor candle). */
export function buildCloseToOpenZoneBox(
  type: SdZoneType,
  candle: Candle,
  atr: number
): { upper: number; lower: number } | null {
  return narrowCloseBox(
    type === "DEMAND" ? "NC_DEMAND_CLOSE_TO_OPEN" : "NC_SUPPLY_CLOSE_TO_OPEN",
    type,
    [candle],
    0,
    1,
    atr
  );
}

function narrowCloseBox(
  geometry: NarrowCloseGeometryId,
  type: SdZoneType,
  candles: readonly Candle[],
  anchorIndex: number,
  baseLen: number,
  atr: number
): { upper: number; lower: number } | null {
  const c = candles[anchorIndex];
  if (!c) {
    return null;
  }
  const body = candleBodyRange(c);

  if (geometry === "REF_A2_BODY") {
    if (body.upper === body.lower) {
      return expandPin(c.close, atr, 0.02);
    }
    return body;
  }

  if (geometry === "NC_DEMAND_CLOSE_TO_OPEN" || geometry === "NC_SUPPLY_CLOSE_TO_OPEN") {
    if (type === "DEMAND") {
      if (c.close >= c.open) {
        return boundsFromPrices(c.close, c.open) ?? expandPin(c.close, atr, 0.02);
      }
      return boundsFromPrices(c.close, c.open);
    }
    if (c.close <= c.open) {
      return boundsFromPrices(c.close, c.open) ?? expandPin(c.close, atr, 0.02);
    }
    return boundsFromPrices(c.close, c.open);
  }

  if (geometry === "NC_BODY_CLOSE_HALF") {
    if (type === "DEMAND") {
      return boundsFromPrices(body.lower, c.close) ?? expandPin(c.close, atr, 0.02);
    }
    return boundsFromPrices(c.close, body.upper) ?? expandPin(c.close, atr, 0.02);
  }

  if (geometry === "NC_CLOSE_BAND_002_ATR") {
    return asymmetricCloseBand(type, c.close, atr, 0.02);
  }
  if (geometry === "NC_CLOSE_BAND_005_ATR") {
    return asymmetricCloseBand(type, c.close, atr, 0.05);
  }
  if (geometry === "NC_CLOSE_BAND_010_ATR") {
    return asymmetricCloseBand(type, c.close, atr, 0.1);
  }

  if (geometry === "NC_BASE_CLOSES_ENVELOPE" || geometry === "NC_BASE_CLOSES_BAND_005") {
    const start = anchorIndex - baseLen + 1;
    if (start < 0) {
      return null;
    }
    let minClose = Infinity;
    let maxClose = -Infinity;
    for (let i = start; i <= anchorIndex; i++) {
      const cc = candles[i]!.close;
      minClose = Math.min(minClose, cc);
      maxClose = Math.max(maxClose, cc);
    }
    if (geometry === "NC_BASE_CLOSES_ENVELOPE") {
      return boundsFromPrices(minClose, maxClose) ?? expandPin(c.close, atr, 0.02);
    }
    const pad = 0.05 * atr;
    return { upper: maxClose + pad, lower: minClose - pad };
  }

  return null;
}

/** Close-touch validation (research metric for close-based zones). */
export function validateZoneCloseTouch(
  candles: readonly Candle[],
  zone: Pick<SdResearchZone, "createdAtBar" | "type" | "upperPrice" | "lowerPrice">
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
    const closeInside = c.close <= zone.upperPrice && c.close >= zone.lowerPrice;

    if (zone.type === "DEMAND") {
      if (c.close < zone.lowerPrice) {
        brokenByClose = true;
      }
      if (!leftZone && c.close > zone.upperPrice) {
        leftZone = true;
      }
      if (leftZone && closeInside) {
        revisitCount++;
        const reaction = (c.high - zone.upperPrice) / atr;
        if (reactionAtrMax == null || reaction > reactionAtrMax) {
          reactionAtrMax = reaction;
        }
        if (c.close < zone.lowerPrice) {
          falseReactionHint = true;
        }
      }
      if (c.low <= zone.upperPrice && c.high >= zone.lowerPrice) {
        const pen = (zone.lowerPrice - c.low) / atr;
        if (penetrationDepthAtr == null || pen > penetrationDepthAtr) {
          penetrationDepthAtr = Math.max(0, pen);
        }
      }
    } else {
      if (c.close > zone.upperPrice) {
        brokenByClose = true;
      }
      if (!leftZone && c.close < zone.lowerPrice) {
        leftZone = true;
      }
      if (leftZone && closeInside) {
        revisitCount++;
        const reaction = (zone.lowerPrice - c.low) / atr;
        if (reactionAtrMax == null || reaction > reactionAtrMax) {
          reactionAtrMax = reaction;
        }
        if (c.close > zone.upperPrice) {
          falseReactionHint = true;
        }
      }
      if (c.low <= zone.upperPrice && c.high >= zone.lowerPrice) {
        const pen = (c.high - zone.upperPrice) / atr;
        if (penetrationDepthAtr == null || pen > penetrationDepthAtr) {
          penetrationDepthAtr = Math.max(0, pen);
        }
      }
    }
  }

  return {
    structuralRelevance: true,
    displacementAfterOriginAtr: null,
    revisitCount,
    reactionAtrMax,
    penetrationDepthAtr,
    brokenByClose,
    falseReactionHint,
  };
}

const NARROW_GEOMETRIES: NarrowCloseGeometryId[] = [
  "NC_DEMAND_CLOSE_TO_OPEN",
  "NC_SUPPLY_CLOSE_TO_OPEN",
  "NC_CLOSE_BAND_002_ATR",
  "NC_CLOSE_BAND_005_ATR",
  "NC_CLOSE_BAND_010_ATR",
  "NC_BODY_CLOSE_HALF",
  "NC_BASE_CLOSES_ENVELOPE",
  "NC_BASE_CLOSES_BAND_005",
  "REF_A2_BODY",
];

function geometriesForZone(type: SdZoneType, isBase: boolean): NarrowCloseGeometryId[] {
  const out: NarrowCloseGeometryId[] = [];
  for (const g of NARROW_GEOMETRIES) {
    if (g === "NC_DEMAND_CLOSE_TO_OPEN" && type !== "DEMAND") {
      continue;
    }
    if (g === "NC_SUPPLY_CLOSE_TO_OPEN" && type !== "SUPPLY") {
      continue;
    }
    if ((g === "NC_BASE_CLOSES_ENVELOPE" || g === "NC_BASE_CLOSES_BAND_005") && !isBase) {
      continue;
    }
    if (g.startsWith("NC_BASE") && isBase) {
      out.push(g);
      continue;
    }
    if (!g.startsWith("NC_BASE")) {
      out.push(g);
    }
  }
  return out;
}

function pushPhase2BZone(
  out: SdPhase2BZone[],
  base: Omit<SdPhase2BZone, "validation" | "validationCloseTouch" | "confidence" | "widthAtrAtCreation">,
  candles: readonly Candle[],
  fullCandles: readonly Candle[]
): void {
  if (base.upperPrice <= base.lowerPrice) {
    return;
  }
  const atr = atrAt(candles, base.createdAtBar);
  const widthAtr =
    atr != null ? (base.upperPrice - base.lowerPrice) / atr : null;
  const z: SdPhase2BZone = {
    ...base,
    widthAtrAtCreation: widthAtr,
    confidence: base.displacementATR != null ? Math.min(1, base.displacementATR / 3) : 0.35,
    validation: validateZone(fullCandles, base),
    validationCloseTouch: validateZoneCloseTouch(fullCandles, base),
  };
  out.push(z);
}

function detectPivotNarrowAtE(
  symbol: OpportunityRadarSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  candles: readonly Candle[],
  msl: MarketStructureSnapshot,
  E: number,
  fullCandles: readonly Candle[]
): SdPhase2BZone[] {
  const out: SdPhase2BZone[] = [];
  const swings = msl.confirmedSwings;
  const atr = atrAt(candles, E);
  if (atr == null) {
    return out;
  }

  const emit = (candidateId: string, type: SdZoneType, pivot: SwingPoint, triggerIndex: number | null) => {
    for (const g of geometriesForZone(type, false)) {
      const box = narrowCloseBox(g, type, candles, pivot.index, 1, atr);
      if (!box || box.upper <= box.lower) {
        continue;
      }
      pushPhase2BZone(
        out,
        {
          symbol,
          timeframeId,
          sourceFamily: "PIVOT_STRUCTURE",
          candidateId,
          geometry: "O3_BODY",
          narrowGeometry: g,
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
          displacementATR: null,
        },
        candles,
        fullCandles
      );
    }
  };

  for (const p of msl.structurePairs) {
    if (p.knownAtBarIndex !== E) {
      continue;
    }
    if (p.kind === "LOW" && p.structure === "HL") {
      const pivot = swings.find((s) => s.index === p.fromIndex && s.type === "LOW");
      if (pivot) {
        emit("PS_PRE_HL_LOW", "DEMAND", pivot, p.toIndex);
      }
    }
    if (p.kind === "HIGH" && p.structure === "LH") {
      const pivot = swings.find((s) => s.index === p.fromIndex && s.type === "HIGH");
      if (pivot) {
        emit("PS_PRE_LH_HIGH", "SUPPLY", pivot, p.toIndex);
      }
    }
  }
  return out;
}

function lastOppositeIndex(
  candles: readonly Candle[],
  impulseStart: number,
  type: SdZoneType
): number | null {
  for (let i = impulseStart - 1; i >= 0; i--) {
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

function detectImpulseNarrowAtE(
  symbol: OpportunityRadarSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  candles: readonly Candle[],
  msl: MarketStructureSnapshot,
  E: number,
  fullCandles: readonly Candle[]
): SdPhase2BZone[] {
  const out: SdPhase2BZone[] = [];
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
  if (legAtr < IMPULSE_MIN_ATR) {
    return out;
  }

  const type: SdZoneType = cur.type === "HIGH" ? "DEMAND" : "SUPPLY";
  const impulseStart = cur.index;

  const o1Idx = lastOppositeIndex(candles, impulseStart, type);
  if (o1Idx != null) {
    for (const g of geometriesForZone(type, false)) {
      const box = narrowCloseBox(g, type, candles, o1Idx, 1, atr);
      if (!box || box.upper <= box.lower) {
        continue;
      }
      pushPhase2BZone(
        out,
        {
          symbol,
          timeframeId,
          sourceFamily: "IMPULSE_ORIGIN",
          candidateId: "IO_B2_1_5_ATR_O1",
          geometry: "O1_LAST_OPPOSITE_CANDLE",
          narrowGeometry: g,
          type,
          upperPrice: box.upper,
          lowerPrice: box.lower,
          originIndex: o1Idx,
          originTimestamp: new Date(candles[o1Idx]!.time).toISOString(),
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

  for (const baseLen of [1, 2]) {
    const anchor = impulseStart - 1;
    if (anchor < 0) {
      continue;
    }
    for (const g of geometriesForZone(type, true)) {
      const box = narrowCloseBox(g, type, candles, anchor, baseLen, atr);
      if (!box || box.upper <= box.lower) {
        continue;
      }
      pushPhase2BZone(
        out,
        {
          symbol,
          timeframeId,
          sourceFamily: "IMPULSE_ORIGIN",
          candidateId: `IO_B2_1_5_ATR_BASE${baseLen}`,
          geometry: "O2_BASE_RANGE",
          narrowGeometry: g,
          type,
          upperPrice: box.upper,
          lowerPrice: box.lower,
          originIndex: anchor - baseLen + 1,
          originTimestamp: new Date(candles[anchor - baseLen + 1]!.time).toISOString(),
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
    for (const g of geometriesForZone(type, false)) {
      const box = narrowCloseBox(g, type, candles, anchor, baseLen, atr);
      if (!box || box.upper <= box.lower) {
        continue;
      }
      pushPhase2BZone(
        out,
        {
          symbol,
          timeframeId,
          sourceFamily: "IMPULSE_ORIGIN",
          candidateId: `IO_B2_1_5_ATR_BASE${baseLen}`,
          geometry: "O2_BASE_RANGE",
          narrowGeometry: g,
          type,
          upperPrice: box.upper,
          lowerPrice: box.lower,
          originIndex: anchor - baseLen + 1,
          originTimestamp: new Date(candles[anchor - baseLen + 1]!.time).toISOString(),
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

  return out;
}

export function detectPhase2BZonesAtBar(
  symbol: OpportunityRadarSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  fullCandles: readonly Candle[],
  E: number
): SdPhase2BZone[] {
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
    ...detectPivotNarrowAtE(symbol, timeframeId, candles, msl, E, fullCandles),
    ...detectImpulseNarrowAtE(symbol, timeframeId, candles, msl, E, fullCandles),
  ];
}

export function detectAllPhase2BZones(
  symbol: OpportunityRadarSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  candles: readonly Candle[]
): SdPhase2BZone[] {
  const all: SdPhase2BZone[] = [];
  for (let E = MIN_EVAL_BAR; E < candles.length; E++) {
    all.push(...detectPhase2BZonesAtBar(symbol, timeframeId, candles, E));
  }
  return all;
}

function zoneFingerprint2B(z: SdPhase2BZone): string {
  return [
    z.sourceFamily,
    z.candidateId,
    z.narrowGeometry,
    z.type,
    z.originIndex,
    z.createdAtBar,
    z.upperPrice.toFixed(8),
    z.lowerPrice.toFixed(8),
  ].join("|");
}

export function runPhase2BLookaheadCheck(
  symbol: OpportunityRadarSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  candles: readonly Candle[],
  cutBar: number
): LookaheadCheckResult {
  const short = candles.slice(0, cutBar + 1);
  const shortZones = detectPhase2BZonesAtBar(symbol, timeframeId, short, cutBar);
  const fullZones = detectAllPhase2BZones(symbol, timeframeId, candles).filter(
    (z) => z.createdAtBar === cutBar
  );
  const shortFp = new Set(shortZones.map(zoneFingerprint2B));
  let mismatch = 0;
  for (const z of fullZones) {
    if (!shortFp.has(zoneFingerprint2B(z))) {
      mismatch++;
    }
  }
  return {
    barIndex: cutBar,
    pass: mismatch === 0 && shortZones.length === fullZones.length,
    mismatchCount: mismatch,
    comparedCount: fullZones.length,
  };
}

function iou(a: SdPhase2BZone, b: SdPhase2BZone): number {
  if (a.symbol !== b.symbol || a.timeframeId !== b.timeframeId || a.type !== b.type) {
    return 0;
  }
  const interLow = Math.max(a.lowerPrice, b.lowerPrice);
  const interHigh = Math.min(a.upperPrice, b.upperPrice);
  if (interHigh <= interLow) {
    return 0;
  }
  const inter = interHigh - interLow;
  const union = Math.max(a.upperPrice, b.upperPrice) - Math.min(a.lowerPrice, b.lowerPrice);
  return union > 0 ? inter / union : 0;
}

export function applyDedupPolicy(
  zones: readonly SdPhase2BZone[],
  policy: DedupPolicyId
): SdPhase2BZone[] {
  if (policy === "DEDUP_NONE") {
    return [...zones];
  }

  if (policy === "DEDUP_ORIGIN_BAR_NARROWEST") {
    const map = new Map<string, SdPhase2BZone>();
    for (const z of zones) {
      const key = [z.symbol, z.timeframeId, z.sourceFamily, z.type, z.originIndex, z.createdAtBar].join(
        "|"
      );
      const prev = map.get(key);
      const w = z.widthAtrAtCreation ?? Infinity;
      if (!prev || (prev.widthAtrAtCreation ?? Infinity) > w) {
        map.set(key, z);
      }
    }
    return [...map.values()];
  }

  const threshold = policy === "DEDUP_OVERLAP_IOU_50_SAME_TYPE" ? 0.5 : 0.8;
  const sorted = [...zones].sort((a, b) => a.createdAtBar - b.createdAtBar);
  const kept: SdPhase2BZone[] = [];
  for (const z of sorted) {
    let merged = false;
    for (let i = 0; i < kept.length; i++) {
      const k = kept[i]!;
      if (k.createdAtBar !== z.createdAtBar) {
        continue;
      }
      if (iou(k, z) >= threshold) {
        const wK = k.widthAtrAtCreation ?? Infinity;
        const wZ = z.widthAtrAtCreation ?? Infinity;
        if (wZ < wK) {
          kept[i] = z;
        }
        merged = true;
        break;
      }
    }
    if (!merged) {
      kept.push(z);
    }
  }
  return kept;
}

function median(nums: number[]): number | null {
  if (!nums.length) {
    return null;
  }
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

function aggregateZones(subset: readonly SdPhase2BZone[]): {
  zoneCount: number;
  medianWidthAtr: number | null;
  revisitRateWick: number | null;
  revisitRateClose: number | null;
  medianReactionAtrWick: number | null;
  medianReactionAtrClose: number | null;
  breakRate: number | null;
} {
  const widths = subset.map((z) => z.widthAtrAtCreation).filter((x): x is number => x != null);
  const revW = subset.filter((z) => (z.validation?.revisitCount ?? 0) > 0);
  const revC = subset.filter((z) => (z.validationCloseTouch?.revisitCount ?? 0) > 0);
  const reactW = subset.map((z) => z.validation?.reactionAtrMax).filter((x): x is number => x != null);
  const reactC = subset
    .map((z) => z.validationCloseTouch?.reactionAtrMax)
    .filter((x): x is number => x != null);
  const breaks = subset.filter((z) => z.validation?.brokenByClose);
  return {
    zoneCount: subset.length,
    medianWidthAtr: median(widths),
    revisitRateWick: subset.length ? revW.length / subset.length : null,
    revisitRateClose: subset.length ? revC.length / subset.length : null,
    medianReactionAtrWick: median(reactW),
    medianReactionAtrClose: median(reactC),
    breakRate: subset.length ? breaks.length / subset.length : null,
  };
}

export function buildSdPhase2BResearchReport(
  candlesBySymbol: Map<
    OpportunityRadarSymbol,
    Record<OpportunityRadarTimeframeId, Candle[]>
  >
): SdPhase2BResearchReport {
  const raw: SdPhase2BZone[] = [];
  const lookahead: LookaheadCheckResult[] = [];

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
      raw.push(...detectAllPhase2BZones(symbol, tf, candles));
      for (const cut of [100, 150, 200].filter((b) => b < candles.length - 1)) {
        lookahead.push(runPhase2BLookaheadCheck(symbol, tf, candles, cut));
      }
    }
  }

  const aggregateByGeometry: SdPhase2BGeometryAggregate[] = [];
  for (const src of ["PIVOT_STRUCTURE", "IMPULSE_ORIGIN"] as const) {
    for (const g of NARROW_GEOMETRIES) {
      const subset = raw.filter((z) => z.sourceFamily === src && z.narrowGeometry === g);
      if (!subset.length) {
        continue;
      }
      const a = aggregateZones(subset);
      aggregateByGeometry.push({
        geometry: g,
        sourceFamily: src,
        ...a,
      });
    }
  }

  const dedupPolicies: DedupPolicyId[] = [
    "DEDUP_NONE",
    "DEDUP_ORIGIN_BAR_NARROWEST",
    "DEDUP_OVERLAP_IOU_50_SAME_TYPE",
    "DEDUP_OVERLAP_IOU_80_SAME_TYPE",
  ];
  const aggregateByDedup: SdPhase2BDedupAggregate[] = dedupPolicies.map((policy) => {
    const deduped = applyDedupPolicy(raw, policy);
    const a = aggregateZones(deduped);
    return {
      policy,
      zoneCount: a.zoneCount,
      medianWidthAtr: a.medianWidthAtr,
      revisitRateClose: a.revisitRateClose,
      medianReactionAtrClose: a.medianReactionAtrClose,
      breakRate: a.breakRate,
    };
  });

  const aggregateByTimeframe = {} as SdPhase2BResearchReport["aggregateByTimeframe"];
  for (const tf of OPPORTUNITY_RADAR_TIMEFRAMES) {
    const subset = raw.filter((z) => z.timeframeId === tf);
    const a = aggregateZones(subset);
    aggregateByTimeframe[tf] = {
      zoneCount: a.zoneCount,
      medianWidthAtr: a.medianWidthAtr,
      revisitRateClose: a.revisitRateClose,
    };
  }

  const lhPass = lookahead.length > 0 && lookahead.every((x) => x.pass);

  const scored = aggregateByGeometry
    .filter((g) => g.geometry !== "REF_A2_BODY")
    .map((g) => {
      const width = g.medianWidthAtr ?? 999;
      const reaction = g.medianReactionAtrClose ?? 0;
      const revisit = g.revisitRateClose ?? 0;
      const score = reaction * 2 + revisit - width * 0.5;
      return { ...g, score };
    })
    .sort((a, b) => b.score - a.score);
  const bestGeo = scored[0];

  const bestDedup =
    aggregateByDedup.find((d) => d.policy === "DEDUP_ORIGIN_BAR_NARROWEST") ?? aggregateByDedup[0]!;

  return {
    schemaVersion: OR_SD_PHASE_2B_SCHEMA_VERSION,
    generatedAtUtc: new Date().toISOString(),
    phase2aBaselineReference: {
      pivotMedianWidthAtr: 1.0,
      impulseMedianWidthAtr: 1.11,
      note: "Phase 2A full-grid wick/body geometries; Phase 2B narrowed triggers + close-based boxes",
    },
    narrowedGrid: {
      pivotCandidates: [...PIVOT_CANDIDATES],
      impulseThreshold: "B2_1_5_ATR",
      impulseOrigins: ["O1_LAST_OPPOSITE", "O2_BASE_1", "O2_BASE_2"],
    },
    rawZoneCount: raw.length,
    aggregateByGeometry,
    aggregateByDedup,
    aggregateByTimeframe,
    lookahead,
    bestPick: {
      geometry: bestGeo?.geometry ?? "NC_CLOSE_BAND_005_ATR",
      dedupPolicy: "DEDUP_ORIGIN_BAR_NARROWEST",
      rationale: bestGeo
        ? `Highest close-touch score among narrow geometries (med width ${bestGeo.medianWidthAtr?.toFixed(3) ?? "n/a"} ATR vs 2A ~1.0 ATR). Lookahead ${lhPass ? "PASS" : "FAIL"}.`
        : "Insufficient zones",
    },
    productionImplementationAllowed: false,
    recommendation:
      "Adopt close-based narrow geometry candidate for Phase 2C lifecycle research; keep DEDUP_ORIGIN_BAR_NARROWEST for causal cardinality reduction. Do not wire production UI until break-rate and false-reaction improve vs 2A.",
  };
}
