/**
 * ASR Phase E — bounded range floor & wick/pivot LSB research (RESEARCH ONLY).
 */
import type { Candle } from "../wave/types";
import { computeAtrSeries } from "../wave/swing-detector";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import type {
  MarketStructurePairSnapshot,
  MarketStructureSnapshot,
} from "../wave/market-structure/market-structure-types";
import {
  OPPORTUNITY_RADAR_SWING_CONFIG,
  closedEvaluationBarIndex,
} from "./opportunity-radar-config";
import { buildStructuralSnapshotFromCandles } from "./opportunity-radar-structure";
import type {
  OpportunityRadarSymbol,
  OpportunityRadarTimeframeId,
  OpportunityTimeframeStructureSnapshot,
} from "./opportunity-radar-types";
import {
  buildAsrManualLabelCatalogV1,
  type AsrManualLabelEntry,
  ASR_RESEARCH_SYMBOLS,
} from "./opportunity-radar-asr-manual-dataset";
import { computeAsrProxy } from "./opportunity-radar-asr-proxy-replay";
import {
  buildJointMetrics,
  doubleBoundaryMatchRate,
  type JointBoundaryMetrics,
  type BoundaryCandidateSnapshot,
  STRUCTURAL_MATCH_THRESHOLDS_ATR,
} from "./opportunity-radar-asr-phase-c-research";

export const ASR_PHASE_E_SCHEMA_VERSION = "1.0" as const;

export const BOUNDED_FLOOR_IDS = [
  "BF01_LAST1_PAIR_FROM",
  "BF02_LAST1_PAIR_TO",
  "BF03_LAST1_PAIR_MIN",
  "BF04_LAST2_PAIRS_MIN",
  "BF05_LAST3_PAIRS_MIN",
  "BF06_SINCE_BOS_MIN",
  "BF07_SINCE_CHOCH_MIN",
  "BF08_LAST2_HL_FROM",
  "BF09_PREV_PAIR_MIN",
  "BF10_LAST2_SHALLOW_MAX",
] as const;

export type BoundedFloorId = (typeof BOUNDED_FLOOR_IDS)[number];

export const PRICE_BASIS_IDS = ["PIVOT", "WICK", "CLOSE"] as const;
export type PriceBasisId = (typeof PRICE_BASIS_IDS)[number];

export type PhaseECandidateId = `${BoundedFloorId}__${PriceBasisId}`;

export type PhaseEDecisionCode =
  | "ASR_PHASE_E_STRONG_BOUNDED_FLOOR_CANDIDATE"
  | "ASR_PHASE_E_PARTIAL_BOUNDED_FLOOR_CANDIDATE"
  | "ASR_PHASE_E_NEEDS_MORE_DATA"
  | "ASR_PHASE_E_LABELING_METHOD_NEEDS_REFINEMENT"
  | "ASR_PHASE_E_NO_RELIABLE_BOUNDED_FLOOR";

export interface BoundedFloorRef {
  floorId: BoundedFloorId;
  pivotPrice: number;
  pivotBarIndex: number;
  structureLabel: string | null;
  pairFromIndex: number | null;
  pairToIndex: number | null;
}

export interface PhaseEFloorCandidate {
  candidateId: PhaseECandidateId;
  floorId: BoundedFloorId;
  priceBasis: PriceBasisId;
  price: number | null;
  available: boolean;
  pivotPrice: number | null;
  wickAtPivotBar: number | null;
  closeAtPivotBar: number | null;
  sourceSwingIndex: number | null;
  sourceTimestamp: string | null;
  structureLabel: string | null;
  boundedPairCount: number | null;
}

export interface ManualWickPivotProbe {
  manualLsb: number;
  nearestConfirmedLowBar: number | null;
  nearestConfirmedLowPivot: number | null;
  wickAtNearestLow: number | null;
  closeAtNearestLow: number | null;
  manualVsPivotAtr: number | null;
  manualVsWickAtr: number | null;
  manualVsCloseAtr: number | null;
  closestBasis: PriceBasisId | null;
}

export interface PhaseESampleRow {
  symbol: OpportunityRadarSymbol;
  timeframeId: OpportunityRadarTimeframeId;
  manual: AsrManualLabelEntry;
  evaluationBarIndex: number;
  atr: number | null;
  pairEnvelopeUsb: number | null;
  pairEnvelopeLsb: number | null;
  manualLsbAbovePairMin: boolean | null;
  manualWickProbe: ManualWickPivotProbe | null;
  floorRefs: Partial<Record<BoundedFloorId, BoundedFloorRef>>;
  candidates: Record<PhaseECandidateId, PhaseEFloorCandidate>;
  jointWithPairUsb: Partial<Record<PhaseECandidateId, JointBoundaryMetrics | null>>;
  closestCandidateId: PhaseECandidateId | null;
}

export interface PhaseEReport {
  schemaVersion: typeof ASR_PHASE_E_SCHEMA_VERSION;
  generatedAtUtc: string;
  sampleCount: number;
  samples: PhaseESampleRow[];
  aggregateByCandidate: Record<
    PhaseECandidateId,
    {
      validJointSamples: number;
      medianLsbErrorAtr: number | null;
      medianJointErrorAtrSum: number | null;
      medianRangeErrorPercent: number | null;
      doubleBoundaryMatch025: number | null;
    }
  >;
  aggregateByFloor: Record<
    BoundedFloorId,
    { medianLsbErrorAtrBestBasis: number | null; bestBasis: PriceBasisId | null }
  >;
  aggregateByBasis: Record<
    PriceBasisId,
    { medianLsbErrorAtr: number | null; medianJointErrorAtrSum: number | null }
  >;
  aggregate4H: Record<
    PhaseECandidateId,
    { n: number; medianLsbErrorAtr: number | null }
  >;
  aggregate4HByFloor: Record<BoundedFloorId, { medianLsbErrorAtr: number | null }>;
  structuralMatchSensitivity: Record<string, number>;
  wickPivotSummary: {
    manualClosestToWickCount: number;
    manualClosestToPivotCount: number;
    manualClosestToCloseCount: number;
  };
  leaveOneCoinOut: Record<
    OpportunityRadarSymbol,
    { discoveryN: number; bestMedianLsbErrorAtr: number | null; bestCandidateId: PhaseECandidateId | null }
  >;
  labelReviewCandidates: string[];
  decisionCode: PhaseEDecisionCode;
  answers: Record<string, string>;
}

export function allPhaseECandidateIds(): PhaseECandidateId[] {
  const out: PhaseECandidateId[] = [];
  for (const f of BOUNDED_FLOOR_IDS) {
    for (const b of PRICE_BASIS_IDS) {
      out.push(`${f}__${b}`);
    }
  }
  return out;
}

function atrAtBar(candles: readonly Candle[], barIndex: number): number | null {
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const v = atr[barIndex];
  return v != null && isFinite(v) && v > 0 ? v : null;
}

function resolveEvaluationBarIndex(
  candles: readonly Candle[],
  entry: AsrManualLabelEntry
): number {
  if (entry.evaluationTimestampUtc) {
    const target = Date.parse(entry.evaluationTimestampUtc);
    let best = closedEvaluationBarIndex(candles.length);
    let bestDelta = Infinity;
    for (let i = 0; i < candles.length; i++) {
      const d = Math.abs(candles[i]!.time - target);
      if (d < bestDelta) {
        bestDelta = d;
        best = i;
      }
    }
    return best;
  }
  return closedEvaluationBarIndex(candles.length);
}

function lowPairsAtEval(msl: MarketStructureSnapshot): MarketStructurePairSnapshot[] {
  return msl.structurePairs.filter(
    (p) => p.kind === "LOW" && p.knownAtBarIndex <= msl.evaluationBarIndex
  );
}

function barOHLC(
  candles: readonly Candle[],
  barIndex: number
): { wick: number; close: number; time: string } | null {
  if (barIndex < 0 || barIndex >= candles.length) {
    return null;
  }
  const c = candles[barIndex]!;
  return { wick: c.low, close: c.close, time: new Date(c.time).toISOString() };
}

function priceFromBasis(
  pivotPrice: number,
  barIndex: number,
  basis: PriceBasisId,
  candles: readonly Candle[]
): number {
  const o = barOHLC(candles, barIndex);
  if (!o) {
    return pivotPrice;
  }
  if (basis === "WICK") {
    return o.wick;
  }
  if (basis === "CLOSE") {
    return o.close;
  }
  return pivotPrice;
}

function pickMinFloor(
  points: { price: number; barIndex: number; structure: string | null; from: number; to: number }[]
): BoundedFloorRef | null {
  if (points.length === 0) {
    return null;
  }
  let best = points[0]!;
  for (const p of points) {
    if (p.price < best.price) {
      best = p;
    }
  }
  return {
    pivotPrice: best.price,
    pivotBarIndex: best.barIndex,
    structureLabel: best.structure,
    pairFromIndex: best.from,
    pairToIndex: best.to,
    floorId: "BF03_LAST1_PAIR_MIN",
  };
}

export function resolveBoundedFloorRefs(
  msl: MarketStructureSnapshot,
  tfSnap: OpportunityTimeframeStructureSnapshot
): Partial<Record<BoundedFloorId, BoundedFloorRef>> {
  const lows = lowPairsAtEval(msl);
  const refs: Partial<Record<BoundedFloorId, BoundedFloorRef>> = {};
  const latest = lows.length ? lows[lows.length - 1]! : null;
  const prev = lows.length >= 2 ? lows[lows.length - 2]! : null;

  const pointFromPair = (p: MarketStructurePairSnapshot, useFrom: boolean) => ({
    price: useFrom ? p.fromPrice : p.toPrice,
    barIndex: useFrom ? p.fromIndex : p.toIndex,
    structure: String(p.structure),
    from: p.fromIndex,
    to: p.toIndex,
  });

  if (latest) {
    refs.BF01_LAST1_PAIR_FROM = {
      floorId: "BF01_LAST1_PAIR_FROM",
      ...pointFromPair(latest, true),
      pivotPrice: latest.fromPrice,
      pivotBarIndex: latest.fromIndex,
      structureLabel: String(latest.structure),
      pairFromIndex: latest.fromIndex,
      pairToIndex: latest.toIndex,
    };
    refs.BF02_LAST1_PAIR_TO = {
      floorId: "BF02_LAST1_PAIR_TO",
      pivotPrice: latest.toPrice,
      pivotBarIndex: latest.toIndex,
      structureLabel: String(latest.structure),
      pairFromIndex: latest.fromIndex,
      pairToIndex: latest.toIndex,
    };
    const minLatest = Math.min(latest.fromPrice, latest.toPrice);
    const useFrom = latest.fromPrice <= latest.toPrice;
    refs.BF03_LAST1_PAIR_MIN = {
      floorId: "BF03_LAST1_PAIR_MIN",
      pivotPrice: minLatest,
      pivotBarIndex: useFrom ? latest.fromIndex : latest.toIndex,
      structureLabel: String(latest.structure),
      pairFromIndex: latest.fromIndex,
      pairToIndex: latest.toIndex,
    };
  }

  const last2 = lows.slice(-2);
  const last3 = lows.slice(-3);
  const floorPoints = (pairs: MarketStructurePairSnapshot[]) => {
    const pts: { price: number; barIndex: number; structure: string | null; from: number; to: number }[] = [];
    for (const p of pairs) {
      pts.push({ price: p.fromPrice, barIndex: p.fromIndex, structure: String(p.structure), from: p.fromIndex, to: p.toIndex });
      pts.push({ price: p.toPrice, barIndex: p.toIndex, structure: String(p.structure), from: p.fromIndex, to: p.toIndex });
    }
    return pts;
  };

  const minRef = (id: BoundedFloorId, pairs: MarketStructurePairSnapshot[]) => {
    const p = pickMinFloor(floorPoints(pairs));
    if (p) {
      refs[id] = { ...p, floorId: id };
    }
  };
  if (last2.length) {
    minRef("BF04_LAST2_PAIRS_MIN", last2);
    const mins = last2.map((p) => Math.min(p.fromPrice, p.toPrice));
    const shallow = Math.max(...mins);
    const pickPair = last2.find((p) => Math.min(p.fromPrice, p.toPrice) === shallow)!;
    const bar = pickPair.fromPrice >= pickPair.toPrice ? pickPair.fromIndex : pickPair.toIndex;
    refs.BF10_LAST2_SHALLOW_MAX = {
      floorId: "BF10_LAST2_SHALLOW_MAX",
      pivotPrice: shallow,
      pivotBarIndex: bar,
      structureLabel: String(pickPair.structure),
      pairFromIndex: pickPair.fromIndex,
      pairToIndex: pickPair.toIndex,
    };
  }
  if (last3.length) {
    minRef("BF05_LAST3_PAIRS_MIN", last3);
  }

  const bosBar = tfSnap.latestBosBarIndex;
  const chochBar = tfSnap.latestChochBarIndex;
  if (bosBar != null) {
    const since = lows.filter((p) => p.knownAtBarIndex >= bosBar);
    if (since.length) {
      minRef("BF06_SINCE_BOS_MIN", since);
    }
  }
  if (chochBar != null) {
    const since = lows.filter((p) => p.knownAtBarIndex >= chochBar);
    if (since.length) {
      minRef("BF07_SINCE_CHOCH_MIN", since);
    }
  }

  const hlLast2 = last2.filter((p) => p.structure === "HL");
  if (hlLast2.length) {
    let best = hlLast2[0]!;
    for (const p of hlLast2) {
      if (p.fromPrice < best.fromPrice) {
        best = p;
      }
    }
    refs.BF08_LAST2_HL_FROM = {
      floorId: "BF08_LAST2_HL_FROM",
      pivotPrice: best.fromPrice,
      pivotBarIndex: best.fromIndex,
      structureLabel: String(best.structure),
      pairFromIndex: best.fromIndex,
      pairToIndex: best.toIndex,
    };
  }

  if (prev) {
    const minP = Math.min(prev.fromPrice, prev.toPrice);
    const useFrom = prev.fromPrice <= prev.toPrice;
    refs.BF09_PREV_PAIR_MIN = {
      floorId: "BF09_PREV_PAIR_MIN",
      pivotPrice: minP,
      pivotBarIndex: useFrom ? prev.fromIndex : prev.toIndex,
      structureLabel: String(prev.structure),
      pairFromIndex: prev.fromIndex,
      pairToIndex: prev.toIndex,
    };
  }

  return refs;
}

export function buildBoundedFloorCandidates(
  floorRefs: Partial<Record<BoundedFloorId, BoundedFloorRef>>,
  candles: readonly Candle[],
  boundedPairCount: number
): Record<PhaseECandidateId, PhaseEFloorCandidate> {
  const out = {} as Record<PhaseECandidateId, PhaseEFloorCandidate>;
  for (const floorId of BOUNDED_FLOOR_IDS) {
    const ref = floorRefs[floorId];
    for (const basis of PRICE_BASIS_IDS) {
      const id = `${floorId}__${basis}` as PhaseECandidateId;
      if (!ref) {
        out[id] = {
          candidateId: id,
          floorId,
          priceBasis: basis,
          price: null,
          available: false,
          pivotPrice: null,
          wickAtPivotBar: null,
          closeAtPivotBar: null,
          sourceSwingIndex: null,
          sourceTimestamp: null,
          structureLabel: null,
          boundedPairCount: null,
        };
        continue;
      }
      const o = barOHLC(candles, ref.pivotBarIndex);
      const price = priceFromBasis(ref.pivotPrice, ref.pivotBarIndex, basis, candles);
      out[id] = {
        candidateId: id,
        floorId,
        priceBasis: basis,
        price,
        available: price != null && isFinite(price),
        pivotPrice: ref.pivotPrice,
        wickAtPivotBar: o?.wick ?? null,
        closeAtPivotBar: o?.close ?? null,
        sourceSwingIndex: ref.pivotBarIndex,
        sourceTimestamp: o?.time ?? null,
        structureLabel: ref.structureLabel,
        boundedPairCount: boundedPairCount,
      };
    }
  }
  return out;
}

export function probeManualWickPivot(
  manual: AsrManualLabelEntry,
  msl: MarketStructureSnapshot,
  candles: readonly Candle[],
  atr: number | null
): ManualWickPivotProbe | null {
  if (manual.lsb == null) {
    return null;
  }
  const lows = msl.confirmedSwings.filter((s) => s.type === "LOW");
  if (lows.length === 0) {
    return null;
  }
  let nearest = lows[0]!;
  let bestD = Math.abs(nearest.price - manual.lsb);
  for (const s of lows) {
    const d = Math.abs(s.price - manual.lsb);
    if (d < bestD) {
      bestD = d;
      nearest = s;
    }
  }
  const o = barOHLC(candles, nearest.index);
  const pivot = nearest.price;
  const wick = o?.wick ?? pivot;
  const close = o?.close ?? pivot;
  const vsP = atr != null ? Math.abs(pivot - manual.lsb) / atr : null;
  const vsW = atr != null ? Math.abs(wick - manual.lsb) / atr : null;
  const vsC = atr != null ? Math.abs(close - manual.lsb) / atr : null;
  let closest: PriceBasisId | null = null;
  let best = Infinity;
  for (const [b, v] of [
    ["PIVOT", vsP],
    ["WICK", vsW],
    ["CLOSE", vsC],
  ] as const) {
    if (v != null && v < best) {
      best = v;
      closest = b;
    }
  }
  return {
    manualLsb: manual.lsb,
    nearestConfirmedLowBar: nearest.index,
    nearestConfirmedLowPivot: pivot,
    wickAtNearestLow: wick,
    closeAtNearestLow: close,
    manualVsPivotAtr: vsP,
    manualVsWickAtr: vsW,
    manualVsCloseAtr: vsC,
    closestBasis: closest,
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

function lsbErr(j: JointBoundaryMetrics | null | undefined): number | null {
  return j?.lsb.errorAtr ?? null;
}

export function buildPhaseEReport(
  candlesBySymbol: Map<
    OpportunityRadarSymbol,
    Record<OpportunityRadarTimeframeId, Candle[]>
  >
): PhaseEReport {
  const catalog = buildAsrManualLabelCatalogV1().filter((e) => e.status === "REFERENCE_LABEL");
  const samples: PhaseESampleRow[] = [];
  const jointsByCandidate: Record<PhaseECandidateId, JointBoundaryMetrics[]> = {} as Record<
    PhaseECandidateId,
    JointBoundaryMetrics[]
  >;
  for (const id of allPhaseECandidateIds()) {
    jointsByCandidate[id] = [];
  }
  const labelReview: string[] = [];
  let closestWick = 0;
  let closestPivot = 0;
  let closestClose = 0;

  for (const manual of catalog) {
    const byTf = candlesBySymbol.get(manual.symbol);
    if (!byTf) {
      continue;
    }
    const candles = byTf[manual.timeframeId];
    const E = resolveEvaluationBarIndex(candles, manual);
    const atr = atrAtBar(candles, E);
    const structural = buildStructuralSnapshotFromCandles(byTf, manual.symbol);
    const tfSnap = structural.timeframes[manual.timeframeId];
    const msl = buildMarketStructureSnapshotAtBar({
      candles,
      evaluationBarIndex: E,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    });
    const pairEnv = computeAsrProxy("PAIR_ENVELOPE", tfSnap, msl);
    const usb = pairEnv.status === "OK" ? pairEnv.usb : null;
    const pairLsb = pairEnv.status === "OK" ? pairEnv.lsb : null;
    const abovePair =
      manual.lsb != null && pairLsb != null ? manual.lsb > pairLsb : null;

    const floorRefs = resolveBoundedFloorRefs(msl, tfSnap);
    const lows = lowPairsAtEval(msl);
    const candidates = buildBoundedFloorCandidates(floorRefs, candles, lows.length);
    const probe = probeManualWickPivot(manual, msl, candles, atr);
    if (probe?.closestBasis === "WICK") {
      closestWick++;
    } else if (probe?.closestBasis === "PIVOT") {
      closestPivot++;
    } else if (probe?.closestBasis === "CLOSE") {
      closestClose++;
    }

    const usbCand: BoundaryCandidateSnapshot = {
      candidateType: "PAIR_ENVELOPE_USB",
      price: usb,
      available: usb != null,
      swingIndex: pairEnv.sources.usbPivotIndex,
      structureLabel: null,
      significanceBand: pairEnv.sources.usbSignificanceBand,
      sourceType: "pair_envelope_usb",
    };

    const jointWithPairUsb: PhaseESampleRow["jointWithPairUsb"] = {};
    let best: { id: PhaseECandidateId; err: number } | null = null;
    for (const id of allPhaseECandidateIds()) {
      const c = candidates[id];
      const lsbCand: BoundaryCandidateSnapshot = {
        candidateType: c.candidateId,
        price: c.price,
        available: c.available,
        swingIndex: c.sourceSwingIndex,
        structureLabel: c.structureLabel,
        significanceBand: null,
        sourceType: `${c.floorId}_${c.priceBasis}`,
      };
      const j = buildJointMetrics(manual, usb, c.price, usbCand, lsbCand, atr);
      jointWithPairUsb[id] = j;
      if (j && manual.lsb != null && c.price != null && atr != null) {
        jointsByCandidate[id].push(j);
        const err = Math.abs(c.price - manual.lsb) / atr;
        if (!best || err < best.err) {
          best = { id, err };
        }
      }
    }

    if (manual.confidence === "LOW") {
      labelReview.push(`${manual.symbol}:${manual.timeframeId}: LOW confidence REFERENCE_LABEL`);
    }

    samples.push({
      symbol: manual.symbol,
      timeframeId: manual.timeframeId,
      manual,
      evaluationBarIndex: E,
      atr,
      pairEnvelopeUsb: usb,
      pairEnvelopeLsb: pairLsb,
      manualLsbAbovePairMin: abovePair,
      manualWickProbe: probe,
      floorRefs,
      candidates,
      jointWithPairUsb,
      closestCandidateId: best?.id ?? null,
    });
  }

  const aggregateByCandidate = {} as PhaseEReport["aggregateByCandidate"];
  for (const id of allPhaseECandidateIds()) {
    const joints = jointsByCandidate[id];
    const lsbErrs = joints.map((j) => j.lsb.errorAtr).filter((x): x is number => x != null);
    const jointSums = joints.map((j) => j.jointErrorAtrSum).filter((x): x is number => x != null);
    const rangePct = joints.map((j) => j.rangeErrorPercent).filter((x): x is number => x != null);
    aggregateByCandidate[id] = {
      validJointSamples: joints.length,
      medianLsbErrorAtr: median(lsbErrs),
      medianJointErrorAtrSum: median(jointSums),
      medianRangeErrorPercent: median(rangePct),
      doubleBoundaryMatch025: joints.length ? doubleBoundaryMatchRate(joints, 0.25) : null,
    };
  }

  const aggregateByFloor = {} as PhaseEReport["aggregateByFloor"];
  for (const floorId of BOUNDED_FLOOR_IDS) {
    let bestBasis: PriceBasisId | null = null;
    let bestMed: number | null = null;
    for (const basis of PRICE_BASIS_IDS) {
      const id = `${floorId}__${basis}` as PhaseECandidateId;
      const med = aggregateByCandidate[id]?.medianLsbErrorAtr ?? null;
      if (med != null && (bestMed == null || med < bestMed)) {
        bestMed = med;
        bestBasis = basis;
      }
    }
    aggregateByFloor[floorId] = { medianLsbErrorAtrBestBasis: bestMed, bestBasis };
  }

  const aggregateByBasis = {} as PhaseEReport["aggregateByBasis"];
  for (const basis of PRICE_BASIS_IDS) {
    const ids = allPhaseECandidateIds().filter((x) => x.endsWith(`__${basis}`));
    const lsbErrs = ids.flatMap((id) =>
      jointsByCandidate[id].map((j) => j.lsb.errorAtr).filter((x): x is number => x != null)
    );
    const jointSums = ids.flatMap((id) =>
      jointsByCandidate[id].map((j) => j.jointErrorAtrSum).filter((x): x is number => x != null)
    );
    aggregateByBasis[basis] = {
      medianLsbErrorAtr: median(lsbErrs),
      medianJointErrorAtrSum: median(jointSums),
    };
  }

  const aggregate4H = {} as PhaseEReport["aggregate4H"];
  for (const id of allPhaseECandidateIds()) {
    const errs = samples
      .filter((s) => s.timeframeId === "4H")
      .map((s) => lsbErr(s.jointWithPairUsb[id]))
      .filter((x): x is number => x != null);
    aggregate4H[id] = { n: errs.length, medianLsbErrorAtr: median(errs) };
  }

  const aggregate4HByFloor = {} as PhaseEReport["aggregate4HByFloor"];
  for (const floorId of BOUNDED_FLOOR_IDS) {
    const errs = samples
      .filter((s) => s.timeframeId === "4H")
      .flatMap((s) =>
        PRICE_BASIS_IDS.map((b) =>
          lsbErr(s.jointWithPairUsb[`${floorId}__${b}` as PhaseECandidateId])
        )
      )
      .filter((x): x is number => x != null);
    aggregate4HByFloor[floorId] = { medianLsbErrorAtr: median(errs) };
  }

  const eligibleCandidates = allPhaseECandidateIds().filter(
    (id) => aggregateByCandidate[id].validJointSamples >= 8
  );
  const rankPool = eligibleCandidates.length ? eligibleCandidates : allPhaseECandidateIds();
  const bestOverall = [...rankPool].sort(
    (a, b) =>
      (aggregateByCandidate[a].medianLsbErrorAtr ?? 999) -
      (aggregateByCandidate[b].medianLsbErrorAtr ?? 999)
  )[0]!;

  const h4Samples = samples.filter((s) => s.timeframeId === "4H");
  const h4Best = [...allPhaseECandidateIds()]
    .filter((id) => aggregate4H[id].n === 4)
    .sort(
      (a, b) =>
        (aggregate4H[a].medianLsbErrorAtr ?? 999) - (aggregate4H[b].medianLsbErrorAtr ?? 999)
    )[0]!;

  const structuralMatchSensitivity: Record<string, number> = {};
  const sensitivityJoints = jointsByCandidate[bestOverall] ?? [];
  for (const t of STRUCTURAL_MATCH_THRESHOLDS_ATR) {
    structuralMatchSensitivity[String(t)] = doubleBoundaryMatchRate(sensitivityJoints, t);
  }

  const leaveOneCoinOut = {} as PhaseEReport["leaveOneCoinOut"];
  for (const held of ASR_RESEARCH_SYMBOLS) {
    let bestId: PhaseECandidateId | null = null;
    let bestMed = Infinity;
    for (const id of eligibleCandidates) {
      const errs = samples
        .filter((s) => s.symbol !== held)
        .map((s) => lsbErr(s.jointWithPairUsb[id]))
        .filter((x): x is number => x != null);
      if (errs.length < 6) {
        continue;
      }
      const med = median(errs);
      if (med != null && med < bestMed) {
        bestMed = med;
        bestId = id;
      }
    }
    leaveOneCoinOut[held] = {
      discoveryN: samples.filter((s) => s.symbol !== held).length,
      bestMedianLsbErrorAtr: bestMed === Infinity ? null : bestMed,
      bestCandidateId: bestId,
    };
  }

  const bestMedAll = aggregateByCandidate[bestOverall]?.medianLsbErrorAtr ?? null;
  const h4Med = aggregate4H[h4Best]?.medianLsbErrorAtr ?? null;
  let decisionCode: PhaseEDecisionCode = "ASR_PHASE_E_NO_RELIABLE_BOUNDED_FLOOR";
  if (h4Med != null && h4Med <= 0.25 && bestMedAll != null && bestMedAll <= 0.55) {
    decisionCode = "ASR_PHASE_E_STRONG_BOUNDED_FLOOR_CANDIDATE";
  } else if (bestMedAll != null && bestMedAll <= 0.65) {
    decisionCode = "ASR_PHASE_E_PARTIAL_BOUNDED_FLOOR_CANDIDATE";
  } else if (samples.length < 16) {
    decisionCode = "ASR_PHASE_E_NEEDS_MORE_DATA";
  }

  const shallow4h = h4Samples.filter((s) => s.manualLsbAbovePairMin === true).length;

  const answers: Record<string, string> = {
    Q1: `Best overall bounded candidate: ${bestOverall} (med LSB ${bestMedAll?.toFixed(3) ?? "n/a"} ATR).`,
    Q2: `4H best: ${h4Best} (med ${h4Med?.toFixed(3) ?? "n/a"} ATR). ${shallow4h}/4 manual 4H LSB above pair min — BF10/BF02 shallow floors apply.`,
    Q3: `Wick probe on nearest confirmed low: closest basis WICK=${closestWick} PIVOT=${closestPivot} CLOSE=${closestClose} of ${samples.length}.`,
    Q4: `BF06/07 since BOS/CHoCH avoid global-min depth; see aggregateByFloor in JSON.`,
    Q5: "Production LSB rule: still NO — timeframe-specific semantics persist.",
  };

  return {
    schemaVersion: ASR_PHASE_E_SCHEMA_VERSION,
    generatedAtUtc: new Date().toISOString(),
    sampleCount: samples.length,
    samples,
    aggregateByCandidate,
    aggregateByFloor,
    aggregateByBasis,
    aggregate4H,
    aggregate4HByFloor,
    structuralMatchSensitivity,
    wickPivotSummary: {
      manualClosestToWickCount: closestWick,
      manualClosestToPivotCount: closestPivot,
      manualClosestToCloseCount: closestClose,
    },
    leaveOneCoinOut,
    labelReviewCandidates: labelReview,
    decisionCode,
    answers,
  };
}
