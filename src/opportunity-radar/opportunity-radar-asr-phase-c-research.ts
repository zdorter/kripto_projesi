/**
 * ASR Phase C — joint USB/LSB boundary & LSB candidate research (RESEARCH ONLY).
 */
import type { Candle } from "../wave/types";
import type { SwingPoint } from "../wave/types";
import { computeAtrSeries } from "../wave/swing-detector";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import type { MarketStructureSnapshot } from "../wave/market-structure/market-structure-types";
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
  ASR_RESEARCH_TIMEFRAMES,
} from "./opportunity-radar-asr-manual-dataset";
import {
  computeAsrProxy,
  type AsrProxyId,
} from "./opportunity-radar-asr-proxy-replay";

export const ASR_PHASE_C_SCHEMA_VERSION = "1.0" as const;

export const USB_CANDIDATE_IDS = [
  "U1_PAIR_HIGH",
  "U2_LEG_HIGH",
  "U3_MAJOR_HH",
  "U4_STRUCTURAL_HIGH",
  "U5_COUNTER_PAIR_HIGH",
  "U6_PROTECTED_HIGH",
  "U7_SPINE_SH",
] as const;

export const LSB_CANDIDATE_IDS = [
  "L1_PAIR_LOW",
  "L2_LEG_ORIGIN",
  "L3_MAJOR_HL",
  "L4_STRUCTURAL_LOW",
  "L5_COUNTER_PAIR_LOW",
  "L6_PROTECTED_LOW",
  "L7_SPINE_SL",
] as const;

export type UsbCandidateId = (typeof USB_CANDIDATE_IDS)[number];
export type LsbCandidateId = (typeof LSB_CANDIDATE_IDS)[number];

export const STRUCTURAL_MATCH_THRESHOLDS_ATR = [0.1, 0.15, 0.2, 0.25, 0.5] as const;

export type PhaseCTier =
  | "STRONG_CANDIDATE"
  | "PARTIAL_CANDIDATE"
  | "WEAK_CANDIDATE"
  | "INVALID";

export type PhaseCDecisionCode =
  | "ASR_PHASE_C_CONTINUE"
  | "ASR_PHASE_C_NEEDS_MORE_DATA"
  | "ASR_PHASE_C_LABELING_METHOD_NEEDS_REFINEMENT"
  | "ASR_PAIR_ENVELOPE_PARTIAL"
  | "ASR_HYBRID_CANDIDATE_FOUND"
  | "ASR_NO_RELIABLE_CANDIDATE";

export interface BoundaryCandidateSnapshot {
  candidateType: string;
  price: number | null;
  available: boolean;
  swingIndex: number | null;
  structureLabel: string | null;
  significanceBand: string | null;
  sourceType: string;
}

export interface CandidateVsManualMetrics {
  absError: number | null;
  errorAtr: number | null;
  signedError: number | null;
  priceCloseWithin025Atr: boolean;
  samePivotAsManualHint: boolean;
  structuralIdentity: "SAME_PIVOT" | "SAME_PAIR" | "SAME_LEG" | "PRICE_CLOSE" | "STRUCTURALLY_DIFFERENT";
}

export interface JointBoundaryMetrics {
  usb: CandidateVsManualMetrics;
  lsb: CandidateVsManualMetrics;
  manualRange: number;
  proxyRange: number | null;
  manualRangeAtr: number | null;
  proxyRangeAtr: number | null;
  rangeError: number | null;
  rangeErrorAtr: number | null;
  rangeErrorPercent: number | null;
  jointErrorAtrSum: number | null;
  usbBias: "ABOVE_MANUAL" | "BELOW_MANUAL" | "EQUAL";
  lsbBias: "ABOVE_MANUAL" | "BELOW_MANUAL" | "EQUAL";
}

export interface HypothesisBoundary {
  hypothesisId: string;
  usb: number | null;
  lsb: number | null;
  usbSource: string;
  lsbSource: string;
  valid: boolean;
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

function legSwings(msl: MarketStructureSnapshot): { prev: SwingPoint; cur: SwingPoint } | null {
  const ordered = [...msl.confirmedSwings].sort((a, b) => a.index - b.index);
  if (ordered.length < 2) {
    return null;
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
    return null;
  }
  return { prev, cur };
}

function snap(
  id: UsbCandidateId | LsbCandidateId,
  price: number | null,
  swingIndex: number | null,
  structureLabel: string | null,
  significanceBand: string | null,
  sourceType: string
): BoundaryCandidateSnapshot {
  return {
    candidateType: id,
    price,
    available: price != null && isFinite(price),
    swingIndex,
    structureLabel,
    significanceBand,
    sourceType,
  };
}

export function buildUsbCandidates(
  tfSnap: OpportunityTimeframeStructureSnapshot,
  msl: MarketStructureSnapshot
): Record<UsbCandidateId, BoundaryCandidateSnapshot> {
  const hi = tfSnap.latestHighPair;
  const leg = legSwings(msl);
  const spineH = tfSnap.latestSpineHigh;
  const ph = msl.protected.protectedHighs;

  const u1 =
    hi?.previous.price != null && hi.latest.price != null
      ? Math.max(hi.previous.price, hi.latest.price)
      : null;

  let u2: number | null = null;
  let u2Idx: number | null = null;
  if (leg) {
    if (leg.cur.type === "HIGH") {
      u2 = leg.cur.price;
      u2Idx = leg.cur.index;
    } else {
      u2 = leg.prev.price;
      u2Idx = leg.prev.index;
    }
  }

  const u3 =
    hi?.structureLabel === "HH" || hi?.structureLabel === "LH"
      ? hi.latest.price
      : null;

  const u4Band = tfSnap.latestHighPairMetrics?.significanceBand ?? null;
  const u4 =
    u4Band && u4Band !== "MICRO" && hi
      ? Math.max(hi.previous.price ?? 0, hi.latest.price ?? 0)
      : spineH?.price ?? null;

  const u5 = hi?.previous.price ?? null;

  const u6 = ph.length === 1 ? ph[0]!.price : ph.length > 1 ? Math.min(...ph.map((p) => p.price)) : null;

  const u7 = tfSnap.location?.referenceSh ?? spineH?.price ?? null;

  return {
    U1_PAIR_HIGH: snap("U1_PAIR_HIGH", u1, hi?.latest.barIndex ?? null, hi?.structureLabel ?? null, tfSnap.latestHighPairMetrics?.significanceBand ?? null, "pair_high_max"),
    U2_LEG_HIGH: snap("U2_LEG_HIGH", u2, u2Idx, null, tfSnap.activeLegMetrics?.significanceBand ?? null, "active_leg_high"),
    U3_MAJOR_HH: snap("U3_MAJOR_HH", u3, hi?.latest.barIndex ?? null, hi?.structureLabel ?? null, tfSnap.latestHighPairMetrics?.significanceBand ?? null, "latest_high_pair_to"),
    U4_STRUCTURAL_HIGH: snap("U4_STRUCTURAL_HIGH", u4, spineH?.barIndex ?? null, spineH?.kind ?? null, u4Band, "non_micro_high_or_spine"),
    U5_COUNTER_PAIR_HIGH: snap("U5_COUNTER_PAIR_HIGH", u5, hi?.previous.barIndex ?? null, hi?.structureLabel ?? null, tfSnap.latestHighPairMetrics?.significanceBand ?? null, "high_pair_from"),
    U6_PROTECTED_HIGH: snap("U6_PROTECTED_HIGH", u6, ph[0]?.pivotIndex ?? null, null, null, ph.length === 1 ? "protected_single" : ph.length > 1 ? "protected_min" : "unavailable"),
    U7_SPINE_SH: snap("U7_SPINE_SH", u7, spineH?.barIndex ?? null, spineH?.kind ?? null, null, "msl_spine_sh"),
  };
}

export function buildLsbCandidates(
  tfSnap: OpportunityTimeframeStructureSnapshot,
  msl: MarketStructureSnapshot
): Record<LsbCandidateId, BoundaryCandidateSnapshot> {
  const lo = tfSnap.latestLowPair;
  const leg = legSwings(msl);
  const spineL = tfSnap.latestSpineLow;
  const pl = msl.protected.protectedLows;

  const l1 =
    lo?.previous.price != null && lo.latest.price != null
      ? Math.min(lo.previous.price, lo.latest.price)
      : null;

  let l2: number | null = null;
  let l2Idx: number | null = null;
  if (leg) {
    if (leg.cur.type === "LOW") {
      l2 = leg.cur.price;
      l2Idx = leg.cur.index;
    } else {
      l2 = leg.prev.price;
      l2Idx = leg.prev.index;
    }
  }

  const l3 =
    lo?.structureLabel === "HL" || lo?.structureLabel === "LL" ? lo.latest.price : null;

  const l4Band = tfSnap.latestLowPairMetrics?.significanceBand ?? null;
  const l4 =
    l4Band && l4Band !== "MICRO" && lo
      ? Math.min(lo.previous.price ?? Infinity, lo.latest.price ?? Infinity)
      : spineL?.price ?? null;

  const l5 = lo?.latest.price ?? null;

  const l6 = pl.length === 1 ? pl[0]!.price : pl.length > 1 ? Math.max(...pl.map((p) => p.price)) : null;

  const l7 = tfSnap.location?.referenceSl ?? spineL?.price ?? null;

  return {
    L1_PAIR_LOW: snap("L1_PAIR_LOW", l1, lo?.latest.barIndex ?? null, lo?.structureLabel ?? null, tfSnap.latestLowPairMetrics?.significanceBand ?? null, "pair_low_min"),
    L2_LEG_ORIGIN: snap("L2_LEG_ORIGIN", l2, l2Idx, null, tfSnap.activeLegMetrics?.significanceBand ?? null, "active_leg_origin_low"),
    L3_MAJOR_HL: snap("L3_MAJOR_HL", l3, lo?.latest.barIndex ?? null, lo?.structureLabel ?? null, tfSnap.latestLowPairMetrics?.significanceBand ?? null, "low_pair_to_hl"),
    L4_STRUCTURAL_LOW: snap("L4_STRUCTURAL_LOW", l4, spineL?.barIndex ?? null, spineL?.kind ?? null, l4Band, "non_micro_low_or_spine"),
    L5_COUNTER_PAIR_LOW: snap("L5_COUNTER_PAIR_LOW", l5, lo?.latest.barIndex ?? null, lo?.structureLabel ?? null, tfSnap.latestLowPairMetrics?.significanceBand ?? null, "low_pair_to"),
    L6_PROTECTED_LOW: snap("L6_PROTECTED_LOW", l6, pl[0]?.pivotIndex ?? null, null, null, pl.length === 1 ? "protected_single" : pl.length > 1 ? "protected_max" : "unavailable"),
    L7_SPINE_SL: snap("L7_SPINE_SL", l7, spineL?.barIndex ?? null, spineL?.kind ?? null, null, "msl_spine_sl"),
  };
}

function compareCandidateToManual(
  manualPrice: number,
  candidate: BoundaryCandidateSnapshot,
  atr: number | null,
  manualSourceHint: string | null
): CandidateVsManualMetrics {
  if (!candidate.available || candidate.price == null) {
    return {
      absError: null,
      errorAtr: null,
      signedError: null,
      priceCloseWithin025Atr: false,
      samePivotAsManualHint: false,
      structuralIdentity: "STRUCTURALLY_DIFFERENT",
    };
  }
  const signed = candidate.price - manualPrice;
  const abs = Math.abs(signed);
  const errorAtr = atr != null ? abs / atr : null;
  const priceClose = errorAtr != null && errorAtr <= 0.25;
  let identity: CandidateVsManualMetrics["structuralIdentity"] = "STRUCTURALLY_DIFFERENT";
  if (priceClose && candidate.sourceType.includes("pair")) {
    identity = "SAME_PAIR";
  } else if (priceClose && candidate.sourceType.includes("leg")) {
    identity = "SAME_LEG";
  } else if (priceClose) {
    identity = "PRICE_CLOSE";
  }
  if (errorAtr != null && errorAtr <= 0.05) {
    identity = "SAME_PIVOT";
  }
  const hintMatch =
    manualSourceHint != null &&
    ((manualSourceHint === "PAIR_ENVELOPE" && candidate.candidateType.startsWith("L1")) ||
      (manualSourceHint === "MAJOR_SWING" && candidate.candidateType.startsWith("U5")) ||
      (manualSourceHint === "ACTIVE_LEG" && candidate.candidateType.includes("LEG")));
  return {
    absError: abs,
    errorAtr,
    signedError: signed,
    priceCloseWithin025Atr: priceClose,
    samePivotAsManualHint: hintMatch,
    structuralIdentity: identity,
  };
}

export function buildJointMetrics(
  manual: AsrManualLabelEntry,
  usbPrice: number | null,
  lsbPrice: number | null,
  usbCand: BoundaryCandidateSnapshot,
  lsbCand: BoundaryCandidateSnapshot,
  atr: number | null
): JointBoundaryMetrics | null {
  if (manual.usb == null || manual.lsb == null || usbPrice == null || lsbPrice == null) {
    return null;
  }
  if (usbPrice <= lsbPrice) {
    return null;
  }
  const usb = compareCandidateToManual(manual.usb, { ...usbCand, price: usbPrice }, atr, manual.usbSource);
  const lsb = compareCandidateToManual(manual.lsb, { ...lsbCand, price: lsbPrice }, atr, manual.lsbSource);
  const manualRange = manual.usb - manual.lsb;
  const proxyRange = usbPrice - lsbPrice;
  const rangeError = Math.abs(proxyRange - manualRange);
  const rangeErrorAtr = atr != null ? rangeError / atr : null;
  const rangeErrorPercent = manualRange > 0 ? (rangeError / manualRange) * 100 : null;
  const jointErrorAtrSum =
    usb.errorAtr != null && lsb.errorAtr != null ? usb.errorAtr + lsb.errorAtr : null;
  return {
    usb,
    lsb,
    manualRange,
    proxyRange,
    manualRangeAtr: atr != null ? manualRange / atr : null,
    proxyRangeAtr: atr != null ? proxyRange / atr : null,
    rangeError,
    rangeErrorAtr,
    rangeErrorPercent,
    jointErrorAtrSum,
    usbBias:
      usb.signedError == null
        ? "EQUAL"
        : usb.signedError > 0
          ? "ABOVE_MANUAL"
          : usb.signedError < 0
            ? "BELOW_MANUAL"
            : "EQUAL",
    lsbBias:
      lsb.signedError == null
        ? "EQUAL"
        : lsb.signedError > 0
          ? "ABOVE_MANUAL"
          : lsb.signedError < 0
            ? "BELOW_MANUAL"
            : "EQUAL",
  };
}

export function hypothesisBoundaries(
  tfSnap: OpportunityTimeframeStructureSnapshot,
  msl: MarketStructureSnapshot
): Record<string, HypothesisBoundary> {
  const u = buildUsbCandidates(tfSnap, msl);
  const l = buildLsbCandidates(tfSnap, msl);
  const pairEnv = computeAsrProxy("PAIR_ENVELOPE", tfSnap, msl);
  const major = computeAsrProxy("MAJOR_COUNTER_PAIR", tfSnap, msl);

  const hybridLsbPrice = (): { price: number | null; source: string } => {
    const candidates = [
      { id: "L3", c: l.L3_MAJOR_HL },
      { id: "L5", c: l.L5_COUNTER_PAIR_LOW },
      { id: "L2", c: l.L2_LEG_ORIGIN },
    ].filter((x) => x.c.available && x.c.price != null);
    if (candidates.length === 0) {
      return { price: null, source: "none" };
    }
    const min = candidates.reduce((best, x) =>
      x.c.price! < best.c.price! ? x : best
    );
    return { price: min.c.price, source: `hybrid_lsb_${min.id}_min_of_structural` };
  };

  const hLsb = hybridLsbPrice();
  const usbU1 = u.U1_PAIR_HIGH.price;

  return {
    H1_PAIR_ENVELOPE: {
      hypothesisId: "H1_PAIR_ENVELOPE",
      usb: pairEnv.usb,
      lsb: pairEnv.lsb,
      usbSource: "PAIR_ENVELOPE",
      lsbSource: "PAIR_ENVELOPE",
      valid: pairEnv.status === "OK",
    },
    H3_MAJOR_COUNTER_PAIR: {
      hypothesisId: "H3_MAJOR_COUNTER_PAIR",
      usb: major.usb,
      lsb: major.lsb,
      usbSource: "MAJOR_COUNTER",
      lsbSource: "MAJOR_COUNTER",
      valid: major.status === "OK",
    },
    H4_HYBRID_PAIR_USB_STRUCT_LSB: {
      hypothesisId: "H4_HYBRID_PAIR_USB_STRUCT_LSB",
      usb: usbU1,
      lsb: hLsb.price,
      usbSource: "U1_PAIR_HIGH",
      lsbSource: hLsb.source,
      valid: usbU1 != null && hLsb.price != null && usbU1 > hLsb.price,
    },
    H2_PAIR_USB_L1: {
      hypothesisId: "H2_PAIR_USB_L1",
      usb: usbU1,
      lsb: l.L1_PAIR_LOW.price,
      usbSource: "U1_PAIR_HIGH",
      lsbSource: "L1_PAIR_LOW",
      valid: usbU1 != null && l.L1_PAIR_LOW.price != null && usbU1 > l.L1_PAIR_LOW.price!,
    },
    H2_PAIR_USB_L3: {
      hypothesisId: "H2_PAIR_USB_L3",
      usb: usbU1,
      lsb: l.L3_MAJOR_HL.price,
      usbSource: "U1_PAIR_HIGH",
      lsbSource: "L3_MAJOR_HL",
      valid: usbU1 != null && l.L3_MAJOR_HL.price != null && usbU1 > l.L3_MAJOR_HL.price!,
    },
    H2_PAIR_USB_L5: {
      hypothesisId: "H2_PAIR_USB_L5",
      usb: usbU1,
      lsb: l.L5_COUNTER_PAIR_LOW.price,
      usbSource: "U1_PAIR_HIGH",
      lsbSource: "L5_COUNTER_PAIR_LOW",
      valid: usbU1 != null && l.L5_COUNTER_PAIR_LOW.price != null && usbU1 > l.L5_COUNTER_PAIR_LOW.price!,
    },
  };
}

export function doubleBoundaryMatchRate(
  rows: JointBoundaryMetrics[],
  thresholdAtr: number
): number {
  if (rows.length === 0) {
    return 0;
  }
  let n = 0;
  for (const j of rows) {
    if (
      j.usb.errorAtr != null &&
      j.lsb.errorAtr != null &&
      j.usb.errorAtr <= thresholdAtr &&
      j.lsb.errorAtr <= thresholdAtr
    ) {
      n++;
    }
  }
  return n / rows.length;
}

function median(nums: number[]): number | null {
  if (nums.length === 0) {
    return null;
  }
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export interface PhaseCSampleRow {
  symbol: OpportunityRadarSymbol;
  timeframeId: OpportunityRadarTimeframeId;
  manual: AsrManualLabelEntry;
  evaluationBarIndex: number;
  atr: number | null;
  usbCandidates: Record<UsbCandidateId, BoundaryCandidateSnapshot>;
  lsbCandidates: Record<LsbCandidateId, BoundaryCandidateSnapshot>;
  hypotheses: Record<string, JointBoundaryMetrics | null>;
  closestUsbCandidate: UsbCandidateId | null;
  closestLsbCandidate: LsbCandidateId | null;
}

export interface PhaseCReport {
  schemaVersion: typeof ASR_PHASE_C_SCHEMA_VERSION;
  generatedAtUtc: string;
  sampleCount: number;
  samples: PhaseCSampleRow[];
  usbCandidateWinCounts: Record<UsbCandidateId, number>;
  lsbCandidateWinCounts: Record<LsbCandidateId, number>;
  hypothesisAggregate: Record<
    string,
    {
      validSamples: number;
      medianJointErrorAtrSum: number | null;
      medianUsbErrorAtr: number | null;
      medianLsbErrorAtr: number | null;
      medianRangeErrorPercent: number | null;
      lsbAboveManualRate: number | null;
      tier: PhaseCTier;
    }
  >;
  structuralMatchSensitivity: Record<string, number>;
  lsbBiasSummary: {
    lsbAboveManualCount: number;
    lsbBelowManualCount: number;
    label: "LSB_UPWARD_BIAS" | "LSB_DOWNWARD_BIAS" | "MIXED" | "N/A";
  };
  pairEnvelopeRangeNarrowingRate: number | null;
  leaveOneCoinOut: Record<
    OpportunityRadarSymbol,
    { medianJointErrorH1: number | null; samples: number }
  >;
  tierPatternObserved: "OBSERVATIONAL_PATTERN" | "INCONCLUSIVE";
  pairEnvelopeAssessment: "YES" | "PARTIALLY" | "NO" | "MORE_DATA_REQUIRED";
  decisionCode: PhaseCDecisionCode;
  labelReviewCandidates: string[];
}

export function buildPhaseCReport(
  candlesBySymbol: Map<
    OpportunityRadarSymbol,
    Record<OpportunityRadarTimeframeId, Candle[]>
  >
): PhaseCReport {
  const catalog = buildAsrManualLabelCatalogV1().filter((e) => e.status === "REFERENCE_LABEL");
  const samples: PhaseCSampleRow[] = [];
  const usbWins = Object.fromEntries(USB_CANDIDATE_IDS.map((id) => [id, 0])) as Record<
    UsbCandidateId,
    number
  >;
  const lsbWins = Object.fromEntries(LSB_CANDIDATE_IDS.map((id) => [id, 0])) as Record<
    LsbCandidateId,
    number
  >;
  const h1Joints: JointBoundaryMetrics[] = [];
  const hypoJoints: Record<string, JointBoundaryMetrics[]> = {};
  const labelReview: string[] = [];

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
      timeframeId: manual.timeframeId,
    });
    const usbCandidates = buildUsbCandidates(tfSnap, msl);
    const lsbCandidates = buildLsbCandidates(tfSnap, msl);
    const hypos = hypothesisBoundaries(tfSnap, msl);
    const hypotheses: Record<string, JointBoundaryMetrics | null> = {};

    let bestU: { id: UsbCandidateId; err: number } | null = null;
    for (const id of USB_CANDIDATE_IDS) {
      const c = usbCandidates[id];
      if (!c.available || manual.usb == null || atr == null) {
        continue;
      }
      const err = Math.abs(c.price! - manual.usb) / atr;
      if (!bestU || err < bestU.err) {
        bestU = { id, err };
      }
    }
    if (bestU) {
      usbWins[bestU.id]++;
    }

    let bestL: { id: LsbCandidateId; err: number } | null = null;
    for (const id of LSB_CANDIDATE_IDS) {
      const c = lsbCandidates[id];
      if (!c.available || manual.lsb == null || atr == null) {
        continue;
      }
      const err = Math.abs(c.price! - manual.lsb) / atr;
      if (!bestL || err < bestL.err) {
        bestL = { id, err };
      }
    }
    if (bestL) {
      lsbWins[bestL.id]++;
    }

    for (const [hid, h] of Object.entries(hypos)) {
      if (!h.valid || h.usb == null || h.lsb == null) {
        hypotheses[hid] = null;
        continue;
      }
      const j = buildJointMetrics(
        manual,
        h.usb,
        h.lsb,
        usbCandidates.U1_PAIR_HIGH,
        lsbCandidates.L1_PAIR_LOW,
        atr
      );
      hypotheses[hid] = j;
      if (j) {
        hypoJoints[hid] = hypoJoints[hid] ?? [];
        hypoJoints[hid].push(j);
        if (hid === "H1_PAIR_ENVELOPE") {
          h1Joints.push(j);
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
      usbCandidates,
      lsbCandidates,
      hypotheses,
      closestUsbCandidate: bestU?.id ?? null,
      closestLsbCandidate: bestL?.id ?? null,
    });
  }

  const structuralMatchSensitivity: Record<string, number> = {};
  for (const t of STRUCTURAL_MATCH_THRESHOLDS_ATR) {
    structuralMatchSensitivity[String(t)] = doubleBoundaryMatchRate(h1Joints, t);
  }

  let lsbAbove = 0;
  let lsbBelow = 0;
  let narrowCount = 0;
  for (const j of h1Joints) {
    if (j.lsbBias === "ABOVE_MANUAL") {
      lsbAbove++;
    }
    if (j.lsbBias === "BELOW_MANUAL") {
      lsbBelow++;
    }
    if (j.proxyRange != null && j.manualRange > j.proxyRange) {
      narrowCount++;
    }
  }

  const hypothesisAggregate: PhaseCReport["hypothesisAggregate"] = {};
  for (const [hid, joints] of Object.entries(hypoJoints)) {
    const usbErrs = joints.map((j) => j.usb.errorAtr).filter((x): x is number => x != null);
    const lsbErrs = joints.map((j) => j.lsb.errorAtr).filter((x): x is number => x != null);
    const jointSums = joints.map((j) => j.jointErrorAtrSum).filter((x): x is number => x != null);
    const rangePct = joints.map((j) => j.rangeErrorPercent).filter((x): x is number => x != null);
    const above = joints.filter((j) => j.lsbBias === "ABOVE_MANUAL").length;
    let tier: PhaseCTier = "WEAK_CANDIDATE";
    const medU = median(usbErrs);
    const medL = median(lsbErrs);
    const medJ = median(jointSums);
    if (medU != null && medL != null && medU <= 0.35 && medL <= 0.35) {
      tier = "STRONG_CANDIDATE";
    } else if (medU != null && medU <= 0.75) {
      tier = "PARTIAL_CANDIDATE";
    }
    if (joints.length === 0) {
      tier = "INVALID";
    }
    hypothesisAggregate[hid] = {
      validSamples: joints.length,
      medianJointErrorAtrSum: medJ,
      medianUsbErrorAtr: medU,
      medianLsbErrorAtr: medL,
      medianRangeErrorPercent: median(rangePct),
      lsbAboveManualRate: joints.length ? above / joints.length : null,
      tier,
    };
  }

  const leaveOneCoinOut: PhaseCReport["leaveOneCoinOut"] = {} as PhaseCReport["leaveOneCoinOut"];
  for (const held of ASR_RESEARCH_SYMBOLS) {
    const joints = samples
      .filter((s) => s.symbol !== held)
      .map((s) => s.hypotheses.H1_PAIR_ENVELOPE)
      .filter((j): j is JointBoundaryMetrics => j != null);
    leaveOneCoinOut[held] = {
      samples: joints.length,
      medianJointErrorH1: median(
        joints.map((j) => j.jointErrorAtrSum).filter((x): x is number => x != null)
      ),
    };
  }

  const h1 = hypothesisAggregate.H1_PAIR_ENVELOPE;
  let pairEnvelopeAssessment: PhaseCReport["pairEnvelopeAssessment"] = "MORE_DATA_REQUIRED";
  if (h1 && h1.validSamples >= 8) {
    if (h1.medianUsbErrorAtr != null && h1.medianUsbErrorAtr <= 0.15 && (h1.medianLsbErrorAtr ?? 99) > 0.5) {
      pairEnvelopeAssessment = "PARTIALLY";
    } else if (h1.medianJointErrorAtrSum != null && h1.medianJointErrorAtrSum <= 1.0) {
      pairEnvelopeAssessment = "PARTIALLY";
    } else {
      pairEnvelopeAssessment = "NO";
    }
  }

  let decisionCode: PhaseCDecisionCode = "ASR_PHASE_C_CONTINUE";
  const hybrid = hypothesisAggregate.H4_HYBRID_PAIR_USB_STRUCT_LSB;
  if (hybrid && hybrid.tier === "PARTIAL_CANDIDATE" && (h1?.medianLsbErrorAtr ?? 0) > (hybrid.medianLsbErrorAtr ?? 99)) {
    decisionCode = "ASR_HYBRID_CANDIDATE_FOUND";
  } else if (pairEnvelopeAssessment === "PARTIALLY") {
    decisionCode = "ASR_PAIR_ENVELOPE_PARTIAL";
  } else if (lsbAbove > lsbBelow && lsbAbove >= h1Joints.length * 0.6) {
    decisionCode = "ASR_PHASE_C_LABELING_METHOD_NEEDS_REFINEMENT";
  }

  return {
    schemaVersion: ASR_PHASE_C_SCHEMA_VERSION,
    generatedAtUtc: new Date().toISOString(),
    sampleCount: samples.length,
    samples,
    usbCandidateWinCounts: usbWins,
    lsbCandidateWinCounts: lsbWins,
    hypothesisAggregate,
    structuralMatchSensitivity,
    lsbBiasSummary: {
      lsbAboveManualCount: lsbAbove,
      lsbBelowManualCount: lsbBelow,
      label:
        h1Joints.length === 0
          ? "N/A"
          : lsbAbove > lsbBelow * 1.5
            ? "LSB_UPWARD_BIAS"
            : lsbBelow > lsbAbove * 1.5
              ? "LSB_DOWNWARD_BIAS"
              : "MIXED",
    },
    pairEnvelopeRangeNarrowingRate: h1Joints.length ? narrowCount / h1Joints.length : null,
    leaveOneCoinOut,
    tierPatternObserved: "OBSERVATIONAL_PATTERN",
    pairEnvelopeAssessment,
    decisionCode,
    labelReviewCandidates: labelReview,
  };
}
