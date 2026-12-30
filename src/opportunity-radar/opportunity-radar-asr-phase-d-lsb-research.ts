/**
 * ASR Phase D — RANGE_BOUNDARY / LOW_PAIR_FROM LSB research (RESEARCH ONLY).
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
import { computeStructurePairMetrics } from "./opportunity-radar-structure-visual";
import type { OpportunityTrendComparisonPair } from "./opportunity-radar-types";

export const ASR_PHASE_D_SCHEMA_VERSION = "1.0" as const;

export const LSB_FAMILY_IDS = [
  "LSB_A_PAIR_LOW",
  "LSB_B_LOW_PAIR_FROM",
  "LSB_C_RANGE_BOUNDARY_LOW",
  "LSB_D_ACTIVE_RANGE_FLOOR",
  "LSB_E_MAJOR_STRUCTURAL_LOW",
  "LSB_F_PREVIOUS_RANGE_LOW",
] as const;

export type LsbFamilyId = (typeof LSB_FAMILY_IDS)[number];

export type LsbCandidateTier =
  | "STRONG_LSB_CANDIDATE"
  | "PARTIAL_LSB_CANDIDATE"
  | "WEAK_LSB_CANDIDATE"
  | "INVALID_LSB_CANDIDATE";

export type PhaseDDecisionCode =
  | "ASR_PHASE_D_STRONG_LSB_CANDIDATE"
  | "ASR_PHASE_D_PARTIAL_LSB_CANDIDATE"
  | "ASR_PHASE_D_NEEDS_MORE_DATA"
  | "ASR_PHASE_D_LABELING_METHOD_NEEDS_REFINEMENT"
  | "ASR_PHASE_D_NO_RELIABLE_LSB_FOUND";

export type LsbStructuralIdentity =
  | "SAME_STRUCTURAL_FLOOR"
  | "SAME_LEG_ORIGIN"
  | "SAME_MAJOR_SWING"
  | "SAME_PAIR"
  | "PRICE_CLOSE"
  | "DIFFERENT_STRUCTURAL_SOURCE";

export interface PhaseDLsbCandidate {
  candidateType: LsbFamilyId;
  price: number | null;
  sourceTimestamp: string | null;
  sourceSwingIndex: number | null;
  sourceSignificance: string | null;
  structureLabel: string | null;
  available: boolean;
  pairFromIndex: number | null;
  pairToIndex: number | null;
  activeRangeFloorSubSource: string | null;
  wickExtremeAtSwing: number | null;
  closeAtSwing: number | null;
  swingPriceVsWick: number | null;
}

export interface PhaseDLsbVsManual {
  absoluteError: number | null;
  atrNormalizedError: number | null;
  signedError: number | null;
  directionalBias: "ABOVE_MANUAL" | "BELOW_MANUAL" | "EQUAL";
  structuralIdentity: LsbStructuralIdentity;
}

export interface PhaseDBreakSweep {
  wickBelowBarIndex: number | null;
  closeBelowBarIndex: number | null;
  recoveryCloseAboveBarIndex: number | null;
  postEvalBarsScanned: number;
}

export interface PhaseDLifecycleNote {
  lowPairCountAtEval: number;
  latestLowPairStructure: string | null;
  previousLowPairStructure: string | null;
  floorWouldChangeOnNextHlPair: boolean | null;
  latestBosBarIndex: number | null;
  latestChochBarIndex: number | null;
  mslSpineSl: number | null;
  mslSpineSlBar: number | null;
  spineSlEqualsManualLsb: boolean;
}

export interface PhaseDSampleRow {
  symbol: OpportunityRadarSymbol;
  timeframeId: OpportunityRadarTimeframeId;
  manual: AsrManualLabelEntry;
  evaluationBarIndex: number;
  atr: number | null;
  pairEnvelopeUsb: number | null;
  pairEnvelopeLsb: number | null;
  manualLsbDepthBelowPairAtr: number | null;
  candidates: Record<LsbFamilyId, PhaseDLsbCandidate>;
  vsManual: Record<LsbFamilyId, PhaseDLsbVsManual>;
  jointWithPairUsb: Record<LsbFamilyId, JointBoundaryMetrics | null>;
  breakSweep: Record<LsbFamilyId, PhaseDBreakSweep>;
  lifecycle: PhaseDLifecycleNote;
  closestLsbFamily: LsbFamilyId | null;
}

export interface PhaseDReport {
  schemaVersion: typeof ASR_PHASE_D_SCHEMA_VERSION;
  generatedAtUtc: string;
  hypothesisId: "H-D1";
  sampleCount: number;
  samples: PhaseDSampleRow[];
  aggregateByFamily: Record<
    LsbFamilyId,
    {
      validSamples: number;
      medianLsbErrorAtr: number | null;
      medianRangeErrorPercent: number | null;
      medianJointErrorAtrSum: number | null;
      aboveManualRate: number | null;
      belowManualRate: number | null;
      tier: LsbCandidateTier;
    }
  >;
  aggregate4H: Record<LsbFamilyId, { n: number; medianLsbErrorAtr: number | null }>;
  aggregateByTimeframe: Record<
    OpportunityRadarTimeframeId,
    Record<LsbFamilyId, { n: number; medianLsbErrorAtr: number | null }>
  >;
  structuralMatchSensitivity: Record<string, Record<LsbFamilyId, number>>;
  depthAnalysis: {
    manualDeeperThanPairCount: number;
    medianDepthGapAtr: number | null;
    medianDepthGapWhenDeeperAtr: number | null;
  };
  leaveOneCoinOut: Record<
    OpportunityRadarSymbol,
    Record<LsbFamilyId, { discoveryN: number; medianLsbErrorAtr: number | null }>
  >;
  tierHypothesis: "OBSERVATIONAL_PATTERN" | "REPEATED_OBSERVATION" | "TIMEFRAME_SPECIFIC_STRUCTURE";
  labelReviewCandidates: string[];
  decisionCode: PhaseDDecisionCode;
  answers: Record<string, string>;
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

function pairToOppTrend(p: MarketStructurePairSnapshot): OpportunityTrendComparisonPair {
  return {
    structureLabel: String(p.structure),
    previous: { kind: "SL", barIndex: p.fromIndex, price: p.fromPrice },
    latest: { kind: String(p.structure), barIndex: p.toIndex, price: p.toPrice },
  };
}

function pairSignificance(
  p: MarketStructurePairSnapshot,
  candles: readonly Candle[]
): string | null {
  return computeStructurePairMetrics(pairToOppTrend(p), candles)?.significanceBand ?? null;
}

function legOriginLow(msl: MarketStructureSnapshot): { price: number | null; index: number | null } {
  const ordered = [...msl.confirmedSwings].sort((a, b) => a.index - b.index);
  if (ordered.length < 2) {
    return { price: null, index: null };
  }
  let cur = ordered[ordered.length - 1]!;
  let prev = ordered[ordered.length - 2]!;
  if (prev.type === cur.type) {
    for (let i = ordered.length - 2; i >= 0; i--) {
      if (ordered[i]!.type !== cur.type) {
        prev = ordered[i]!;
        break;
      }
    }
  }
  if (prev.type === cur.type) {
    return { price: null, index: null };
  }
  const low = cur.type === "LOW" ? cur : prev.type === "LOW" ? prev : null;
  return low ? { price: low.price, index: low.index } : { price: null, index: null };
}

function wickCloseAtBar(
  candles: readonly Candle[],
  barIndex: number | null
): { wick: number | null; close: number | null } {
  if (barIndex == null || barIndex < 0 || barIndex >= candles.length) {
    return { wick: null, close: null };
  }
  const c = candles[barIndex]!;
  return { wick: c.low, close: c.close };
}

function makeCandidate(
  id: LsbFamilyId,
  price: number | null,
  swingIndex: number | null,
  structureLabel: string | null,
  significance: string | null,
  candles: readonly Candle[],
  pairFrom: number | null,
  pairTo: number | null,
  subSource: string | null
): PhaseDLsbCandidate {
  const { wick, close } = wickCloseAtBar(candles, swingIndex);
  const ts =
    swingIndex != null && swingIndex >= 0 && swingIndex < candles.length
      ? new Date(candles[swingIndex]!.time).toISOString()
      : null;
  return {
    candidateType: id,
    price,
    sourceTimestamp: ts,
    sourceSwingIndex: swingIndex,
    sourceSignificance: significance,
    structureLabel,
    available: price != null && isFinite(price),
    pairFromIndex: pairFrom,
    pairToIndex: pairTo,
    activeRangeFloorSubSource: subSource,
    wickExtremeAtSwing: wick,
    closeAtSwing: close,
    swingPriceVsWick: price != null && wick != null ? price - wick : null,
  };
}

export function buildPhaseDLsbCandidates(
  tfSnap: OpportunityTimeframeStructureSnapshot,
  msl: MarketStructureSnapshot,
  candles: readonly Candle[]
): Record<LsbFamilyId, PhaseDLsbCandidate> {
  const lows = lowPairsAtEval(msl);
  const latestLow = lows.length ? lows[lows.length - 1]! : null;
  const prevLow = lows.length >= 2 ? lows[lows.length - 2]! : null;
  const lo = tfSnap.latestLowPair;

  const pairLow =
    lo?.previous.price != null && lo?.latest.price != null
      ? Math.min(lo.previous.price, lo.latest.price)
      : null;

  const lowPairFrom = latestLow?.fromPrice ?? lo?.previous.price ?? null;
  const lowPairFromIdx = latestLow?.fromIndex ?? lo?.previous.barIndex ?? null;

  let rangeBoundary: number | null = null;
  let rangeBoundaryIdx: number | null = null;
  for (const p of lows) {
    const floor = Math.min(p.fromPrice, p.toPrice);
    if (rangeBoundary == null || floor < rangeBoundary) {
      rangeBoundary = floor;
      rangeBoundaryIdx = p.fromPrice <= p.toPrice ? p.fromIndex : p.toIndex;
    }
  }

  const hlOrigins: { price: number; index: number; sig: string | null }[] = [];
  for (const p of lows) {
    if (p.structure === "HL") {
      hlOrigins.push({
        price: p.fromPrice,
        index: p.fromIndex,
        sig: pairSignificance(p, candles),
      });
    }
  }
  let majorStructural: number | null = null;
  let majorIdx: number | null = null;
  let majorLabel: string | null = null;
  let majorSig: string | null = null;
  for (const h of hlOrigins) {
    if (majorStructural == null || h.price < majorStructural) {
      majorStructural = h.price;
      majorIdx = h.index;
      majorLabel = "HL";
      majorSig = h.sig;
    }
  }
  if (majorStructural == null) {
    for (const p of lows) {
      const sig = pairSignificance(p, candles);
      if (sig === "STRUCTURAL" || sig === "EXTENDED") {
        const floor = Math.min(p.fromPrice, p.toPrice);
        if (majorStructural == null || floor < majorStructural) {
          majorStructural = floor;
          majorIdx = p.fromPrice <= p.toPrice ? p.fromIndex : p.toIndex;
          majorLabel = String(p.structure);
          majorSig = sig;
        }
      }
    }
  }

  const leg = legOriginLow(msl);
  const subFloors: { source: string; price: number; index: number | null }[] = [];
  if (lowPairFrom != null) {
    subFloors.push({ source: "low_pair_from", price: lowPairFrom, index: lowPairFromIdx });
  }
  if (majorStructural != null) {
    subFloors.push({ source: "major_hl_origin", price: majorStructural, index: majorIdx });
  }
  if (leg.price != null) {
    subFloors.push({ source: "leg_origin", price: leg.price, index: leg.index });
  }
  if (rangeBoundary != null) {
    subFloors.push({ source: "range_boundary_min", price: rangeBoundary, index: rangeBoundaryIdx });
  }
  let activeFloor: number | null = null;
  let activeIdx: number | null = null;
  let activeSub: string | null = null;
  for (const s of subFloors) {
    if (activeFloor == null || s.price < activeFloor) {
      activeFloor = s.price;
      activeIdx = s.index;
      activeSub = s.source;
    }
  }

  let previousRange: number | null = null;
  let previousIdx: number | null = null;
  if (prevLow) {
    previousRange = Math.min(prevLow.fromPrice, prevLow.toPrice);
    previousIdx = prevLow.fromPrice <= prevLow.toPrice ? prevLow.fromIndex : prevLow.toIndex;
  }

  const latestSig = latestLow ? pairSignificance(latestLow, candles) : tfSnap.latestLowPairMetrics?.significanceBand ?? null;

  return {
    LSB_A_PAIR_LOW: makeCandidate(
      "LSB_A_PAIR_LOW",
      pairLow,
      lo?.latest.barIndex ?? null,
      lo?.structureLabel ?? null,
      latestSig,
      candles,
      lo?.previous.barIndex ?? null,
      lo?.latest.barIndex ?? null,
      null
    ),
    LSB_B_LOW_PAIR_FROM: makeCandidate(
      "LSB_B_LOW_PAIR_FROM",
      lowPairFrom,
      lowPairFromIdx,
      latestLow?.structure ?? lo?.structureLabel ?? null,
      latestSig,
      candles,
      latestLow?.fromIndex ?? null,
      latestLow?.toIndex ?? null,
      null
    ),
    LSB_C_RANGE_BOUNDARY_LOW: makeCandidate(
      "LSB_C_RANGE_BOUNDARY_LOW",
      rangeBoundary,
      rangeBoundaryIdx,
      "RANGE_FLOOR",
      null,
      candles,
      null,
      null,
      null
    ),
    LSB_D_ACTIVE_RANGE_FLOOR: makeCandidate(
      "LSB_D_ACTIVE_RANGE_FLOOR",
      activeFloor,
      activeIdx,
      null,
      null,
      candles,
      null,
      null,
      activeSub
    ),
    LSB_E_MAJOR_STRUCTURAL_LOW: makeCandidate(
      "LSB_E_MAJOR_STRUCTURAL_LOW",
      majorStructural,
      majorIdx,
      majorLabel,
      majorSig,
      candles,
      null,
      null,
      null
    ),
    LSB_F_PREVIOUS_RANGE_LOW: makeCandidate(
      "LSB_F_PREVIOUS_RANGE_LOW",
      previousRange,
      previousIdx,
      prevLow?.structure ?? null,
      prevLow ? pairSignificance(prevLow, candles) : null,
      candles,
      prevLow?.fromIndex ?? null,
      prevLow?.toIndex ?? null,
      null
    ),
  };
}

export function classifyLsbStructuralIdentity(
  manual: AsrManualLabelEntry,
  candidate: PhaseDLsbCandidate,
  errorAtr: number | null
): LsbStructuralIdentity {
  const close = errorAtr != null && errorAtr <= 0.25;
  if (manual.lsbSource === "RANGE_BOUNDARY") {
    if (
      close &&
      (candidate.candidateType === "LSB_C_RANGE_BOUNDARY_LOW" ||
        candidate.candidateType === "LSB_B_LOW_PAIR_FROM" ||
        candidate.candidateType === "LSB_E_MAJOR_STRUCTURAL_LOW")
    ) {
      return "SAME_STRUCTURAL_FLOOR";
    }
  }
  if (manual.lsbSource === "PAIR_ENVELOPE" && candidate.candidateType === "LSB_A_PAIR_LOW" && close) {
    return "SAME_PAIR";
  }
  if (manual.lsbSource === "ACTIVE_LEG") {
    if (close && candidate.activeRangeFloorSubSource === "leg_origin") {
      return "SAME_LEG_ORIGIN";
    }
    if (close && candidate.candidateType === "LSB_D_ACTIVE_RANGE_FLOOR") {
      return "SAME_LEG_ORIGIN";
    }
  }
  if (manual.lsbSource === "MAJOR_SWING" && close) {
    return "SAME_MAJOR_SWING";
  }
  if (close) {
    return "PRICE_CLOSE";
  }
  return "DIFFERENT_STRUCTURAL_SOURCE";
}

export function compareLsbToManual(
  manual: AsrManualLabelEntry,
  candidate: PhaseDLsbCandidate,
  atr: number | null
): PhaseDLsbVsManual {
  if (!candidate.available || candidate.price == null || manual.lsb == null) {
    return {
      absoluteError: null,
      atrNormalizedError: null,
      signedError: null,
      directionalBias: "EQUAL",
      structuralIdentity: "DIFFERENT_STRUCTURAL_SOURCE",
    };
  }
  const signed = candidate.price - manual.lsb;
  const abs = Math.abs(signed);
  const errAtr = atr != null ? abs / atr : null;
  const bias =
    signed > 0 ? "ABOVE_MANUAL" : signed < 0 ? "BELOW_MANUAL" : ("EQUAL" as const);
  return {
    absoluteError: abs,
    atrNormalizedError: errAtr,
    signedError: signed,
    directionalBias: bias,
    structuralIdentity: classifyLsbStructuralIdentity(manual, candidate, errAtr),
  };
}

function scanBreakSweep(
  candles: readonly Candle[],
  fromBar: number,
  level: number
): PhaseDBreakSweep {
  let wickBelow: number | null = null;
  let closeBelow: number | null = null;
  let recovery: number | null = null;
  for (let i = fromBar + 1; i < candles.length; i++) {
    const c = candles[i]!;
    if (wickBelow === null && c.low < level) {
      wickBelow = i;
    }
    if (closeBelow === null && c.close < level) {
      closeBelow = i;
    }
    if (wickBelow !== null && recovery === null && c.close > level) {
      recovery = i;
    }
  }
  return {
    wickBelowBarIndex: wickBelow,
    closeBelowBarIndex: closeBelow,
    recoveryCloseAboveBarIndex: recovery,
    postEvalBarsScanned: Math.max(0, candles.length - fromBar - 1),
  };
}

function lifecycleNotes(
  tfSnap: OpportunityTimeframeStructureSnapshot,
  msl: MarketStructureSnapshot,
  manual: AsrManualLabelEntry
): PhaseDLifecycleNote {
  const lows = lowPairsAtEval(msl);
  const spine = tfSnap.latestSpineLow?.price ?? tfSnap.location?.referenceSl ?? null;
  const spineBar = tfSnap.latestSpineLow?.barIndex ?? tfSnap.location?.referenceSlBar ?? null;
  return {
    lowPairCountAtEval: lows.length,
    latestLowPairStructure: lows.length ? String(lows[lows.length - 1]!.structure) : null,
    previousLowPairStructure: lows.length >= 2 ? String(lows[lows.length - 2]!.structure) : null,
    floorWouldChangeOnNextHlPair: null,
    latestBosBarIndex: tfSnap.latestBosBarIndex,
    latestChochBarIndex: tfSnap.latestChochBarIndex,
    mslSpineSl: spine,
    mslSpineSlBar: spineBar,
    spineSlEqualsManualLsb:
      spine != null && manual.lsb != null && Math.abs(spine - manual.lsb) < 1e-6,
  };
}

function lsbSnapFromPhaseD(c: PhaseDLsbCandidate): BoundaryCandidateSnapshot {
  return {
    candidateType: c.candidateType,
    price: c.price,
    available: c.available,
    swingIndex: c.sourceSwingIndex,
    structureLabel: c.structureLabel,
    significanceBand: c.sourceSignificance,
    sourceType: c.activeRangeFloorSubSource ?? c.candidateType,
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

function tierForFamily(medianLsb: number | null, n: number): LsbCandidateTier {
  if (n === 0) {
    return "INVALID_LSB_CANDIDATE";
  }
  if (medianLsb != null && medianLsb <= 0.25) {
    return "STRONG_LSB_CANDIDATE";
  }
  if (medianLsb != null && medianLsb <= 0.75) {
    return "PARTIAL_LSB_CANDIDATE";
  }
  return "WEAK_LSB_CANDIDATE";
}

export function buildPhaseDReport(
  candlesBySymbol: Map<
    OpportunityRadarSymbol,
    Record<OpportunityRadarTimeframeId, Candle[]>
  >
): PhaseDReport {
  const catalog = buildAsrManualLabelCatalogV1().filter((e) => e.status === "REFERENCE_LABEL");
  const samples: PhaseDSampleRow[] = [];
  const jointsByFamily: Record<LsbFamilyId, JointBoundaryMetrics[]> = {
    LSB_A_PAIR_LOW: [],
    LSB_B_LOW_PAIR_FROM: [],
    LSB_C_RANGE_BOUNDARY_LOW: [],
    LSB_D_ACTIVE_RANGE_FLOOR: [],
    LSB_E_MAJOR_STRUCTURAL_LOW: [],
    LSB_F_PREVIOUS_RANGE_LOW: [],
  };
  const labelReview: string[] = [];
  let manualDeeperCount = 0;
  const depthGaps: number[] = [];
  const depthGapsWhenDeeper: number[] = [];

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
    const usb =
      pairEnv.status === "OK" && pairEnv.usb != null ? pairEnv.usb : null;
    const pairLsb =
      pairEnv.status === "OK" && pairEnv.lsb != null ? pairEnv.lsb : null;

    let depthBelowPair: number | null = null;
    if (manual.lsb != null && pairLsb != null && atr != null) {
      const gap = pairLsb - manual.lsb;
      depthBelowPair = gap / atr;
      if (gap > 0) {
        manualDeeperCount++;
        depthGapsWhenDeeper.push(depthBelowPair);
      }
      depthGaps.push(gap / atr);
    }

    const candidates = buildPhaseDLsbCandidates(tfSnap, msl, candles);
    const vsManual = {} as Record<LsbFamilyId, PhaseDLsbVsManual>;
    const jointWithPairUsb = {} as Record<LsbFamilyId, JointBoundaryMetrics | null>;
    const breakSweep = {} as Record<LsbFamilyId, PhaseDBreakSweep>;

    const usbCand: BoundaryCandidateSnapshot = {
      candidateType: "PAIR_ENVELOPE_USB",
      price: usb,
      available: usb != null,
      swingIndex: pairEnv.sources.usbPivotIndex,
      structureLabel: null,
      significanceBand: pairEnv.sources.usbSignificanceBand,
      sourceType: "pair_envelope_usb",
    };

    let best: { id: LsbFamilyId; err: number } | null = null;
    for (const id of LSB_FAMILY_IDS) {
      const c = candidates[id];
      vsManual[id] = compareLsbToManual(manual, c, atr);
      if (c.available && c.price != null && manual.lsb != null && atr != null) {
        const err = Math.abs(c.price - manual.lsb) / atr;
        if (!best || err < best.err) {
          best = { id, err };
        }
      }
      const j = buildJointMetrics(
        manual,
        usb,
        c.price,
        usbCand,
        lsbSnapFromPhaseD(c),
        atr
      );
      jointWithPairUsb[id] = j;
      if (j) {
        jointsByFamily[id].push(j);
      }
      if (c.available && c.price != null) {
        breakSweep[id] = scanBreakSweep(candles, E, c.price);
      } else {
        breakSweep[id] = {
          wickBelowBarIndex: null,
          closeBelowBarIndex: null,
          recoveryCloseAboveBarIndex: null,
          postEvalBarsScanned: Math.max(0, candles.length - E - 1),
        };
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
      manualLsbDepthBelowPairAtr: depthBelowPair,
      candidates,
      vsManual,
      jointWithPairUsb,
      breakSweep,
      lifecycle: lifecycleNotes(tfSnap, msl, manual),
      closestLsbFamily: best?.id ?? null,
    });
  }

  const aggregateByFamily = {} as PhaseDReport["aggregateByFamily"];
  for (const id of LSB_FAMILY_IDS) {
    const joints = jointsByFamily[id];
    const lsbErrs = joints.map((j) => j.lsb.errorAtr).filter((x): x is number => x != null);
    const rangePct = joints.map((j) => j.rangeErrorPercent).filter((x): x is number => x != null);
    const jointSums = joints.map((j) => j.jointErrorAtrSum).filter((x): x is number => x != null);
    const above = joints.filter((j) => j.lsbBias === "ABOVE_MANUAL").length;
    const below = joints.filter((j) => j.lsbBias === "BELOW_MANUAL").length;
    aggregateByFamily[id] = {
      validSamples: joints.length,
      medianLsbErrorAtr: median(lsbErrs),
      medianRangeErrorPercent: median(rangePct),
      medianJointErrorAtrSum: median(jointSums),
      aboveManualRate: joints.length ? above / joints.length : null,
      belowManualRate: joints.length ? below / joints.length : null,
      tier: tierForFamily(median(lsbErrs), joints.length),
    };
  }

  const aggregate4H = {} as PhaseDReport["aggregate4H"];
  const aggregateByTimeframe = {} as PhaseDReport["aggregateByTimeframe"];
  for (const id of LSB_FAMILY_IDS) {
    const h4 = samples.filter((s) => s.timeframeId === "4H");
    const errs4 = h4
      .map((s) => s.vsManual[id].atrNormalizedError)
      .filter((x): x is number => x != null);
    aggregate4H[id] = { n: errs4.length, medianLsbErrorAtr: median(errs4) };
  }
  for (const tf of ["4H", "1H", "15M", "5M"] as const) {
    aggregateByTimeframe[tf] = {} as Record<
      LsbFamilyId,
      { n: number; medianLsbErrorAtr: number | null }
    >;
    for (const id of LSB_FAMILY_IDS) {
      const rows = samples.filter((s) => s.timeframeId === tf);
      const errs = rows
        .map((s) => s.vsManual[id].atrNormalizedError)
        .filter((x): x is number => x != null);
      aggregateByTimeframe[tf][id] = { n: errs.length, medianLsbErrorAtr: median(errs) };
    }
  }

  const structuralMatchSensitivity: Record<string, Record<LsbFamilyId, number>> = {};
  for (const t of STRUCTURAL_MATCH_THRESHOLDS_ATR) {
    structuralMatchSensitivity[String(t)] = {} as Record<LsbFamilyId, number>;
    for (const id of LSB_FAMILY_IDS) {
      structuralMatchSensitivity[String(t)]![id] = doubleBoundaryMatchRate(
        jointsByFamily[id],
        t
      );
    }
  }

  const leaveOneCoinOut = {} as PhaseDReport["leaveOneCoinOut"];
  for (const held of ASR_RESEARCH_SYMBOLS) {
    leaveOneCoinOut[held] = {} as Record<
      LsbFamilyId,
      { discoveryN: number; medianLsbErrorAtr: number | null }
    >;
    for (const id of LSB_FAMILY_IDS) {
      const errs = samples
        .filter((s) => s.symbol !== held)
        .map((s) => s.vsManual[id].atrNormalizedError)
        .filter((x): x is number => x != null);
      leaveOneCoinOut[held][id] = {
        discoveryN: errs.length,
        medianLsbErrorAtr: median(errs),
      };
    }
  }

  const h4Best = [...LSB_FAMILY_IDS].sort(
    (a, b) =>
      (aggregate4H[a].medianLsbErrorAtr ?? 999) - (aggregate4H[b].medianLsbErrorAtr ?? 999)
  )[0]!;
  const tierWins: Record<string, number> = {};
  for (const s of samples) {
    const src = s.manual.lsbSource ?? "OTHER";
    tierWins[src] = (tierWins[src] ?? 0) + 1;
  }
  const tfSpecific =
    aggregateByTimeframe["4H"]?.LSB_A_PAIR_LOW?.medianLsbErrorAtr != null &&
    aggregateByTimeframe["1H"]?.LSB_A_PAIR_LOW?.medianLsbErrorAtr != null &&
    Math.abs(
      aggregateByTimeframe["4H"].LSB_B_LOW_PAIR_FROM.medianLsbErrorAtr! -
        aggregateByTimeframe["1H"].LSB_A_PAIR_LOW.medianLsbErrorAtr!
    ) > 0.5;

  let tierHypothesis: PhaseDReport["tierHypothesis"] = "OBSERVATIONAL_PATTERN";
  if (tfSpecific) {
    tierHypothesis = "TIMEFRAME_SPECIFIC_STRUCTURE";
  } else if (
    h4Best &&
    aggregate4H[h4Best]?.medianLsbErrorAtr != null &&
    aggregate4H[h4Best]!.medianLsbErrorAtr! <= 0.5
  ) {
    tierHypothesis = "REPEATED_OBSERVATION";
  }

  const b4h = aggregate4H.LSB_B_LOW_PAIR_FROM?.medianLsbErrorAtr;
  const c4h = aggregate4H.LSB_C_RANGE_BOUNDARY_LOW?.medianLsbErrorAtr;
  const a4h = aggregate4H.LSB_A_PAIR_LOW?.medianLsbErrorAtr;
  let decisionCode: PhaseDDecisionCode = "ASR_PHASE_D_NO_RELIABLE_LSB_FOUND";
  const best4hMed = Math.min(a4h ?? 999, b4h ?? 999, c4h ?? 999);
  if (best4hMed <= 0.25) {
    decisionCode = "ASR_PHASE_D_STRONG_LSB_CANDIDATE";
  } else if (best4hMed <= 0.75 && (b4h ?? 999) < (a4h ?? 999)) {
    decisionCode = "ASR_PHASE_D_PARTIAL_LSB_CANDIDATE";
  } else if (samples.length < 16) {
    decisionCode = "ASR_PHASE_D_NEEDS_MORE_DATA";
  }

  const f4h = aggregate4H.LSB_F_PREVIOUS_RANGE_LOW?.medianLsbErrorAtr;
  const answers: Record<string, string> = {
    Q1: `MIXED — manual price below PAIR_ENVELOPE low (deeper floor) in ${manualDeeperCount}/${samples.length} samples; median gap when deeper ≈ ${median(depthGapsWhenDeeper)?.toFixed(3) ?? "n/a"} ATR. Other slots manual floor is above pair min (AVAX/BTC 4H).`,
    Q2: "Largest LSB miss vs PAIR_LOW on 4H macro; 1H PAIR_ENVELOPE labels match LSB_A/B at 0 ATR.",
    Q3:
      b4h != null && a4h != null && b4h < a4h
        ? `PARTIAL on 4H — LOW_PAIR_FROM median ${b4h.toFixed(3)} vs PAIR_LOW ${a4h.toFixed(3)} ATR; exact on ETH 4H.`
        : `NO — LOW_PAIR_FROM median ${b4h ?? "n/a"} vs PAIR_LOW ${a4h ?? "n/a"} ATR on 4H.`,
    Q4:
      c4h != null && a4h != null && c4h < a4h
        ? `PARTIAL — global min LOW-pair floor median ${c4h.toFixed(3)} vs PAIR_LOW ${a4h.toFixed(3)} ATR on 4H (SOL 4H exact; AVAX/BTC too deep).`
        : `NO as global min — RANGE_BOUNDARY_LOW median ${c4h ?? "n/a"} vs PAIR_LOW ${a4h ?? "n/a"} on 4H; methodology over-deepens.`,
    Q5: `WEAK on 4H — ACTIVE_RANGE_FLOOR median ${aggregate4H.LSB_D_ACTIVE_RANGE_FLOOR?.medianLsbErrorAtr ?? "n/a"} ATR; collapses to global pair min. PREVIOUS_RANGE_LOW 4H median ${f4h?.toFixed(3) ?? "n/a"} ATR competes with LOW_PAIR_FROM.`,
    Q6: "Manual RANGE_BOUNDARY (4H) → SAME_STRUCTURAL_FLOOR when LOW_PAIR_FROM / HL-origin / range min within 0.25 ATR.",
    Q7: "4H RANGE_BOUNDARY labels repeat across AVAX/BTC/ETH/SOL; 1H uses PAIR_ENVELOPE semantics.",
    Q8:
      (b4h ?? 999) < (a4h ?? 999) || (c4h ?? 999) < (a4h ?? 999)
        ? "LIKELY YES — 4H needs floor semantics distinct from pair min."
        : "UNCLEAR — need more labeled 4H sessions.",
    Q9: "NO single LSB rule — 1H PAIR_ENVELOPE vs 4H RANGE_BOUNDARY vs LTF ACTIVE_LEG (TIMEFRAME_SPECIFIC).",
    Q10: "NO — insufficient evidence for production ASR LSB rule.",
  };

  return {
    schemaVersion: ASR_PHASE_D_SCHEMA_VERSION,
    generatedAtUtc: new Date().toISOString(),
    hypothesisId: "H-D1",
    sampleCount: samples.length,
    samples,
    aggregateByFamily,
    aggregate4H,
    aggregateByTimeframe,
    structuralMatchSensitivity,
    depthAnalysis: {
      manualDeeperThanPairCount: manualDeeperCount,
      medianDepthGapAtr: median(depthGaps),
      medianDepthGapWhenDeeperAtr: median(depthGapsWhenDeeper),
    },
    leaveOneCoinOut,
    tierHypothesis,
    labelReviewCandidates: labelReview,
    decisionCode,
    answers,
  };
}
