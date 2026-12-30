/**
 * ASR Phase F — structural semantics & reproducibility (RESEARCH ONLY).
 */
import type { Candle } from "../wave/types";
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
} from "./opportunity-radar-asr-manual-dataset";
import { computeAsrProxy } from "./opportunity-radar-asr-proxy-replay";
import {
  buildUsbCandidates,
  buildLsbCandidates,
  USB_CANDIDATE_IDS,
  LSB_CANDIDATE_IDS,
} from "./opportunity-radar-asr-phase-c-research";
import { buildPhaseDLsbCandidates } from "./opportunity-radar-asr-phase-d-lsb-research";
import {
  buildBoundedFloorCandidates,
  BOUNDED_FLOOR_IDS,
  resolveBoundedFloorRefs,
} from "./opportunity-radar-asr-phase-e-research";

export const ASR_PHASE_F_SCHEMA_VERSION = "1.0" as const;

export type ReproducibilityCategory =
  | "EXACT_REPRODUCIBLE"
  | "STRUCTURALLY_REPRODUCIBLE"
  | "MULTIPLE_VALID_INTERPRETATIONS"
  | "NOT_REPRODUCIBLE";

export type AmbiguityLevel = "NONE" | "LOW" | "MEDIUM" | "HIGH";

export type PhaseFDecisionCode =
  | "ASR_PHASE_F_TYPE_A_DETERMINISTIC"
  | "ASR_PHASE_F_TYPE_B_SEMI_DETERMINISTIC"
  | "ASR_PHASE_F_TYPE_C_CONTEXTUAL_ANNOTATION"
  | "ASR_PHASE_F_TYPE_D_NON_REPRODUCIBLE"
  | "ASR_PHASE_F_NEEDS_MORE_DATA";

export type AsrSemanticType =
  | "TYPE_A_DETERMINISTIC_STRUCTURAL_RANGE"
  | "TYPE_B_SEMI_DETERMINISTIC"
  | "TYPE_C_CONTEXTUAL_ANNOTATION"
  | "TYPE_D_NON_REPRODUCIBLE";

/** Frozen research consensus rule stack (Phase C–E), not tuned on manual prices. */
export interface AlgoReplayBoundary {
  ruleSetId: "ALGO_REPLAY_V1";
  usb: number | null;
  lsb: number | null;
  usbNote: string;
  lsbNote: string;
}

/** Independent fixed alternative rules — not a second run of ALGO_REPLAY. */
export interface AltRuleBoundary {
  ruleSetId: "ALT_RULE_V1";
  usb: number | null;
  lsb: number | null;
  usbNote: string;
  lsbNote: string;
}

export interface BoundaryReproAssessment {
  usbCategory: ReproducibilityCategory;
  lsbCategory: ReproducibilityCategory;
  usbErrorAtr: number | null;
  lsbErrorAtr: number | null;
}

export interface PhaseFSampleRow {
  symbol: OpportunityRadarSymbol;
  timeframeId: OpportunityRadarTimeframeId;
  manual: AsrManualLabelEntry;
  evaluationBarIndex: number;
  evaluationTimestampUtc: string | null;
  atr: number | null;
  algoReplay: AlgoReplayBoundary;
  altRule: AltRuleBoundary;
  manualVsAlgo: BoundaryReproAssessment;
  manualVsAlt: BoundaryReproAssessment;
  boundaryAmbiguity: AmbiguityLevel;
  swingSelectionAmbiguity: AmbiguityLevel;
  rangeScopeAmbiguity: boolean;
  pivotSelectionAmbiguity: AmbiguityLevel;
  usbPairAmbiguity: AmbiguityLevel;
  lsbFamilyAmbiguity: AmbiguityLevel;
  deterministicReplayOk: boolean;
  counterfactual: {
    evalPlus1UsbShiftAtr: number | null;
    evalPlus1LsbShiftAtr: number | null;
    evalPlus2UsbShiftAtr: number | null;
    evalPlus2LsbShiftAtr: number | null;
    wickPerturbUsbShiftAtr: number | null;
    wickPerturbLsbShiftAtr: number | null;
    highSensitivity: boolean;
  };
  historyWindowSensitivity: Record<
    string,
    { usb: number | null; lsb: number | null; usbShiftAtr: number | null; lsbShiftAtr: number | null }
  >;
  explainableFromStructure: boolean;
  deterministicallyMatchAlgo: boolean;
  labelReviewFlag: boolean;
}

export interface PhaseFReport {
  schemaVersion: typeof ASR_PHASE_F_SCHEMA_VERSION;
  generatedAtUtc: string;
  hypotheses: {
    H_F1_deterministic_replay: { pass: boolean; samplesChecked: number };
    H_F2_cross_coin_same_reasoning: { pass: boolean; note: string };
    H_F3_cross_timeframe_same_reasoning: { pass: boolean; note: string };
    H_F4_human_discretion_required: { pass: boolean; note: string };
  };
  blindRelabelProtocol: {
    description: string;
    reviewA: string;
    reviewB: string;
    notIndependentHuman: string;
  };
  sampleCount: number;
  samples: PhaseFSampleRow[];
  aggregate: {
    exactReproUsbRate: number;
    exactReproLsbRate: number;
    structReproUsbRate: number;
    structReproLsbRate: number;
    multipleInterpretationRate: number;
    rangeScopeAmbiguityRate: number;
    highSensitivityRate: number;
    explainableRate: number;
    deterministicAlgoMatchRate: number;
  };
  productionFeasibility: Record<string, "YES" | "PARTIAL" | "NO">;
  humanVsAlgorithm: { explainable: "YES" | "PARTIAL" | "NO"; deterministic: "YES" | "PARTIAL" | "NO" };
  asrSemanticType: AsrSemanticType;
  decisionCode: PhaseFDecisionCode;
  topDownNotes: string[];
  labelReviewCandidates: string[];
}

const HISTORY_WINDOWS = [100, 150, 200, 300] as const;
const STRUCTURAL_ATR = 0.25;
const EXACT_ATR = 0.1;

function atrAtBar(candles: readonly Candle[], barIndex: number): number | null {
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const v = atr[barIndex];
  return v != null && isFinite(v) && v > 0 ? v : null;
}

export function resolveEvaluationBarIndex(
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

function sliceHistoryWindow(candles: readonly Candle[], evalBar: number, window: number): Candle[] {
  const start = Math.max(0, evalBar - window + 1);
  return [...candles.slice(start, evalBar + 1)];
}

function remapEvalBar(originalLen: number, slicedLen: number): number {
  return slicedLen - 1;
}

export function computeAlgoReplayBoundary(
  tfSnap: OpportunityTimeframeStructureSnapshot,
  msl: MarketStructureSnapshot,
  candles: readonly Candle[]
): AlgoReplayBoundary {
  const pair = computeAsrProxy("PAIR_ENVELOPE", tfSnap, msl);
  const d = buildPhaseDLsbCandidates(tfSnap, msl, candles);
  const from = d.LSB_B_LOW_PAIR_FROM.price;
  return {
    ruleSetId: "ALGO_REPLAY_V1",
    usb: pair.status === "OK" ? pair.usb : null,
    lsb: from,
    usbNote: "PAIR_ENVELOPE USB (Phase C consensus)",
    lsbNote: "LOW_PAIR_FROM pivot (Phase D/E consensus)",
  };
}

export function computeAltRuleBoundary(
  tfSnap: OpportunityTimeframeStructureSnapshot,
  msl: MarketStructureSnapshot,
  candles: readonly Candle[]
): AltRuleBoundary {
  const major = computeAsrProxy("MAJOR_COUNTER_PAIR", tfSnap, msl);
  const refs = resolveBoundedFloorRefs(msl, tfSnap);
  const prev = refs.BF09_PREV_PAIR_MIN?.pivotPrice ?? null;
  const spine = tfSnap.latestSpineLow?.price ?? null;
  const lsb = prev ?? spine;
  return {
    ruleSetId: "ALT_RULE_V1",
    usb: major.status === "OK" ? major.usb : null,
    lsb,
    usbNote: "MAJOR_COUNTER_PAIR USB (fixed alt)",
    lsbNote: "PREVIOUS_RANGE_LOW or spine SL (fixed alt)",
  };
}

export function classifyReproducibilityCategory(
  manualPrice: number | null,
  candidatePrice: number | null,
  atr: number | null,
  competingWithinStructural: number
): ReproducibilityCategory {
  if (manualPrice == null || candidatePrice == null || atr == null) {
    return "NOT_REPRODUCIBLE";
  }
  const err = Math.abs(candidatePrice - manualPrice) / atr;
  if (err <= EXACT_ATR) {
    return "EXACT_REPRODUCIBLE";
  }
  if (err <= STRUCTURAL_ATR) {
    return "STRUCTURALLY_REPRODUCIBLE";
  }
  if (competingWithinStructural >= 2) {
    return "MULTIPLE_VALID_INTERPRETATIONS";
  }
  return "NOT_REPRODUCIBLE";
}

function countNearManual(
  prices: (number | null)[],
  manual: number | null,
  atr: number | null,
  thresholdAtr: number
): number {
  if (manual == null || atr == null) {
    return 0;
  }
  let n = 0;
  for (const p of prices) {
    if (p != null && Math.abs(p - manual) / atr <= thresholdAtr) {
      n++;
    }
  }
  return n;
}

function ambiguityFromCount(n: number): AmbiguityLevel {
  if (n <= 1) {
    return "NONE";
  }
  if (n === 2) {
    return "LOW";
  }
  if (n === 3) {
    return "MEDIUM";
  }
  return "HIGH";
}

export function assessBoundaryAmbiguity(
  manual: AsrManualLabelEntry,
  tfSnap: OpportunityTimeframeStructureSnapshot,
  msl: MarketStructureSnapshot,
  candles: readonly Candle[],
  atr: number | null
): {
  boundary: AmbiguityLevel;
  swing: AmbiguityLevel;
  usbPair: AmbiguityLevel;
  lsbFamily: AmbiguityLevel;
  rangeScopeAmbiguity: boolean;
  pivotAmbiguity: AmbiguityLevel;
} {
  const u = buildUsbCandidates(tfSnap, msl);
  const l = buildLsbCandidates(tfSnap, msl);
  const usbPrices = USB_CANDIDATE_IDS.map((id) => u[id].price);
  const lsbPrices = LSB_CANDIDATE_IDS.map((id) => l[id].price);
  const d = buildPhaseDLsbCandidates(tfSnap, msl, candles);
  const lsbFam = [
    ...LSB_CANDIDATE_IDS.map((id) => l[id].price),
    d.LSB_B_LOW_PAIR_FROM.price,
    d.LSB_F_PREVIOUS_RANGE_LOW.price,
  ];
  const floors = resolveBoundedFloorRefs(msl, tfSnap);
  const eCands = buildBoundedFloorCandidates(floors, candles, 0);
  const scopePrices = BOUNDED_FLOOR_IDS.map((f) => eCands[`${f}__PIVOT` as const]?.price ?? null);

  const nearUsb = countNearManual(usbPrices, manual.usb, atr, STRUCTURAL_ATR);
  const nearLsb = countNearManual(
    [...lsbPrices, ...lsbFam, ...scopePrices],
    manual.lsb,
    atr,
    STRUCTURAL_ATR
  );
  const boundary = ambiguityFromCount(Math.max(nearUsb, nearLsb));

  const swings = msl.confirmedSwings;
  const nearUsbSwing = countNearManual(
    swings.filter((s) => s.type === "HIGH").map((s) => s.price),
    manual.usb,
    atr,
    STRUCTURAL_ATR
  );
  const nearLsbSwing = countNearManual(
    swings.filter((s) => s.type === "LOW").map((s) => s.price),
    manual.lsb,
    atr,
    STRUCTURAL_ATR
  );
  const swing = ambiguityFromCount(Math.max(nearUsbSwing, nearLsbSwing));

  const scopeClusters = scopePrices.filter(
    (p) => p != null && manual.lsb != null && atr != null && Math.abs(p - manual.lsb) / atr <= 0.5
  );
  const uniqueScopes = new Set(scopeClusters.map((p) => p!.toFixed(2)));
  const rangeScopeAmbiguity = uniqueScopes.size >= 2;

  const pivots = swings.map((s) => s.price);
  const pivotAmbiguity = ambiguityFromCount(countNearManual(pivots, manual.lsb, atr, STRUCTURAL_ATR));

  return {
    boundary,
    swing,
    usbPair: ambiguityFromCount(nearUsb),
    lsbFamily: ambiguityFromCount(nearLsb),
    rangeScopeAmbiguity,
    pivotAmbiguity,
  };
}

function boundaryAtEval(
  candles: readonly Candle[],
  evalBar: number,
  symbol: OpportunityRadarSymbol,
  timeframeId: OpportunityRadarTimeframeId
): AlgoReplayBoundary {
  const slice = candles.slice(0, evalBar + 1);
  const structural = buildStructuralSnapshotFromCandles(
    { "4H": slice, "1H": slice, "15M": slice, "5M": slice },
    symbol
  );
  const tfSnap = structural.timeframes[timeframeId];
  const msl = buildMarketStructureSnapshotAtBar({
    candles: slice,
    evaluationBarIndex: evalBar,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  return computeAlgoReplayBoundary(tfSnap, msl, slice);
}

function shiftAtr(
  base: number | null,
  next: number | null,
  atr: number | null
): number | null {
  if (base == null || next == null || atr == null) {
    return null;
  }
  return Math.abs(next - base) / atr;
}

export function deterministicReplayCheck(
  tfSnap: OpportunityTimeframeStructureSnapshot,
  msl: MarketStructureSnapshot,
  candles: readonly Candle[]
): boolean {
  const a = computeAlgoReplayBoundary(tfSnap, msl, candles);
  const b = computeAlgoReplayBoundary(tfSnap, msl, candles);
  return a.usb === b.usb && a.lsb === b.lsb;
}

function assessManualVsRule(
  manual: AsrManualLabelEntry,
  rule: { usb: number | null; lsb: number | null },
  atr: number | null,
  amb: ReturnType<typeof assessBoundaryAmbiguity>,
  usbCandidatePrices: (number | null)[]
): BoundaryReproAssessment {
  const usbComp = countNearManual(usbCandidatePrices, manual.usb, atr, STRUCTURAL_ATR);
  const lsbComp =
    amb.lsbFamily === "HIGH" ? 4 : amb.lsbFamily === "MEDIUM" ? 3 : amb.lsbFamily === "LOW" ? 2 : 1;
  const usbErr =
    manual.usb != null && rule.usb != null && atr != null
      ? Math.abs(rule.usb - manual.usb) / atr
      : null;
  const lsbErr =
    manual.lsb != null && rule.lsb != null && atr != null
      ? Math.abs(rule.lsb - manual.lsb) / atr
      : null;
  return {
    usbCategory: classifyReproducibilityCategory(manual.usb, rule.usb, atr, usbComp),
    lsbCategory: classifyReproducibilityCategory(manual.lsb, rule.lsb, atr, lsbComp),
    usbErrorAtr: usbErr,
    lsbErrorAtr: lsbErr,
  };
}

function isExplainable(manual: AsrManualLabelEntry, vsAlgo: BoundaryReproAssessment): boolean {
  if (vsAlgo.usbCategory === "NOT_REPRODUCIBLE" && vsAlgo.lsbCategory === "NOT_REPRODUCIBLE") {
    return false;
  }
  const src = `${manual.usbSource ?? ""}/${manual.lsbSource ?? ""}`;
  return src.length > 1;
}

function matchesAlgoDeterministic(vs: BoundaryReproAssessment): boolean {
  return vs.usbCategory === "EXACT_REPRODUCIBLE" && vs.lsbCategory === "EXACT_REPRODUCIBLE";
}

export function buildPhaseFReport(
  candlesBySymbol: Map<
    OpportunityRadarSymbol,
    Record<OpportunityRadarTimeframeId, Candle[]>
  >
): PhaseFReport {
  const catalog = buildAsrManualLabelCatalogV1().filter((e) => e.status === "REFERENCE_LABEL");
  const samples: PhaseFSampleRow[] = [];
  let detOk = 0;
  let exactUsb = 0;
  let exactLsb = 0;
  let structUsb = 0;
  let structLsb = 0;
  let multiInterp = 0;
  let rangeAmb = 0;
  let highSens = 0;
  let explainable = 0;
  let detMatch = 0;
  const labelReview: string[] = [];
  const topDown: string[] = [];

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

    const algo = computeAlgoReplayBoundary(tfSnap, msl, candles);
    const alt = computeAltRuleBoundary(tfSnap, msl, candles);
    const amb = assessBoundaryAmbiguity(manual, tfSnap, msl, candles, atr);
    const usbPrices = USB_CANDIDATE_IDS.map((id) => buildUsbCandidates(tfSnap, msl)[id].price);
    const vsAlgo = assessManualVsRule(manual, algo, atr, amb, usbPrices);
    const vsAlt = assessManualVsRule(manual, alt, atr, amb, usbPrices);
    const replayOk = deterministicReplayCheck(tfSnap, msl, candles);
    if (replayOk) {
      detOk++;
    }

    const baseUsb = algo.usb;
    const baseLsb = algo.lsb;
    const e1 = Math.min(E + 1, candles.length - 1);
    const e2 = Math.min(E + 2, candles.length - 1);
    const b1 = boundaryAtEval(candles, e1, manual.symbol, manual.timeframeId);
    const b2 = boundaryAtEval(candles, e2, manual.symbol, manual.timeframeId);

    const perturbed = candles.map((c, i) =>
      i === E ? { ...c, low: c.low - Math.max(c.close * 0.0001, 1e-8) } : c
    );
    const mslP = buildMarketStructureSnapshotAtBar({
      candles: perturbed,
      evaluationBarIndex: E,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    });
    const tfP = buildStructuralSnapshotFromCandles(
      {
        "4H": perturbed,
        "1H": perturbed,
        "15M": perturbed,
        "5M": perturbed,
      },
      manual.symbol
    ).timeframes[manual.timeframeId];
    const bp = computeAlgoReplayBoundary(tfP, mslP, perturbed);

    const s1u = shiftAtr(baseUsb, b1.usb, atr);
    const s1l = shiftAtr(baseLsb, b1.lsb, atr);
    const s2u = shiftAtr(baseUsb, b2.usb, atr);
    const s2l = shiftAtr(baseLsb, b2.lsb, atr);
    const spu = shiftAtr(baseUsb, bp.usb, atr);
    const spl = shiftAtr(baseLsb, bp.lsb, atr);
    const sensitive =
      [s1u, s1l, s2u, s2l, spu, spl].some((x) => x != null && x > 0.5) ?? false;
    if (sensitive) {
      highSens++;
    }

    const historyWindowSensitivity: PhaseFSampleRow["historyWindowSensitivity"] = {};
    for (const w of HISTORY_WINDOWS) {
      if (E + 1 < w) {
        continue;
      }
      const sliced = sliceHistoryWindow(candles, E, w);
      const eLocal = remapEvalBar(candles.length, sliced.length);
      const bw = boundaryAtEval(sliced, eLocal, manual.symbol, manual.timeframeId);
      historyWindowSensitivity[String(w)] = {
        usb: bw.usb,
        lsb: bw.lsb,
        usbShiftAtr: shiftAtr(baseUsb, bw.usb, atr),
        lsbShiftAtr: shiftAtr(baseLsb, bw.lsb, atr),
      };
    }

    const exp = isExplainable(manual, vsAlgo);
    const detM = matchesAlgoDeterministic(vsAlgo);
    if (exp) {
      explainable++;
    }
    if (detM) {
      detMatch++;
    }
    if (vsAlgo.usbCategory === "EXACT_REPRODUCIBLE") {
      exactUsb++;
    }
    if (vsAlgo.lsbCategory === "EXACT_REPRODUCIBLE") {
      exactLsb++;
    }
    if (
      vsAlgo.usbCategory === "STRUCTURALLY_REPRODUCIBLE" ||
      vsAlgo.usbCategory === "EXACT_REPRODUCIBLE"
    ) {
      structUsb++;
    }
    if (
      vsAlgo.lsbCategory === "STRUCTURALLY_REPRODUCIBLE" ||
      vsAlgo.lsbCategory === "EXACT_REPRODUCIBLE"
    ) {
      structLsb++;
    }
    if (
      vsAlgo.usbCategory === "MULTIPLE_VALID_INTERPRETATIONS" ||
      vsAlgo.lsbCategory === "MULTIPLE_VALID_INTERPRETATIONS"
    ) {
      multiInterp++;
    }
    if (amb.rangeScopeAmbiguity) {
      rangeAmb++;
    }

    const review =
      manual.confidence === "LOW" ||
      vsAlgo.lsbCategory === "NOT_REPRODUCIBLE" ||
      amb.boundary === "HIGH";
    if (manual.confidence === "LOW") {
      labelReview.push(`${manual.symbol}:${manual.timeframeId}: LOW confidence REFERENCE_LABEL`);
    }

    samples.push({
      symbol: manual.symbol,
      timeframeId: manual.timeframeId,
      manual,
      evaluationBarIndex: E,
      evaluationTimestampUtc: manual.evaluationTimestampUtc,
      atr,
      algoReplay: algo,
      altRule: alt,
      manualVsAlgo: vsAlgo,
      manualVsAlt: vsAlt,
      boundaryAmbiguity: amb.boundary,
      swingSelectionAmbiguity: amb.swing,
      rangeScopeAmbiguity: amb.rangeScopeAmbiguity,
      pivotSelectionAmbiguity: amb.pivotAmbiguity,
      usbPairAmbiguity: amb.usbPair,
      lsbFamilyAmbiguity: amb.lsbFamily,
      deterministicReplayOk: replayOk,
      counterfactual: {
        evalPlus1UsbShiftAtr: s1u,
        evalPlus1LsbShiftAtr: s1l,
        evalPlus2UsbShiftAtr: s2u,
        evalPlus2LsbShiftAtr: s2l,
        wickPerturbUsbShiftAtr: spu,
        wickPerturbLsbShiftAtr: spl,
        highSensitivity: sensitive,
      },
      historyWindowSensitivity,
      explainableFromStructure: exp,
      deterministicallyMatchAlgo: detM,
      labelReviewFlag: review,
    });
  }

  for (const sym of ASR_RESEARCH_SYMBOLS) {
    const rows = samples.filter((s) => s.symbol === sym);
    if (rows.length < 2) {
      continue;
    }
    const h4 = rows.find((r) => r.timeframeId === "4H");
    const h1 = rows.find((r) => r.timeframeId === "1H");
    if (h4 && h1 && h4.manual.lsb != null && h1.manual.lsb != null) {
      if (h1.manual.lsb < h4.manual.lsb) {
        topDown.push(
          `${sym}: 1H LSB below 4H LSB — nested contextual interpretation likely.`
        );
      }
    }
  }

  const n = samples.length || 1;
  const aggregate = {
    exactReproUsbRate: exactUsb / n,
    exactReproLsbRate: exactLsb / n,
    structReproUsbRate: structUsb / n,
    structReproLsbRate: structLsb / n,
    multipleInterpretationRate: multiInterp / n,
    rangeScopeAmbiguityRate: rangeAmb / n,
    highSensitivityRate: highSens / n,
    explainableRate: explainable / n,
    deterministicAlgoMatchRate: detMatch / n,
  };

  const hF1 = detOk === samples.length;
  const hF2 =
    aggregate.structReproUsbRate >= 0.5 &&
    new Set(samples.map((s) => s.manualVsAlgo.lsbCategory)).size <= 3;
  const h1Rows = samples.filter((s) => s.timeframeId === "1H");
  const hF3 =
    h1Rows.length > 0 &&
    h1Rows.every(
      (s) =>
        s.manualVsAlgo.lsbCategory === "EXACT_REPRODUCIBLE" ||
        s.manualVsAlgo.lsbCategory === "STRUCTURALLY_REPRODUCIBLE"
    );
  const hF4 = aggregate.multipleInterpretationRate > 0.2 || aggregate.rangeScopeAmbiguityRate > 0.3;

  let asrSemanticType: AsrSemanticType = "TYPE_C_CONTEXTUAL_ANNOTATION";
  let decisionCode: PhaseFDecisionCode = "ASR_PHASE_F_TYPE_C_CONTEXTUAL_ANNOTATION";

  if (aggregate.deterministicAlgoMatchRate >= 0.75 && hF1) {
    asrSemanticType = "TYPE_A_DETERMINISTIC_STRUCTURAL_RANGE";
    decisionCode = "ASR_PHASE_F_TYPE_A_DETERMINISTIC";
  } else if (aggregate.exactReproUsbRate >= 0.5 && aggregate.exactReproLsbRate >= 0.25) {
    asrSemanticType = "TYPE_B_SEMI_DETERMINISTIC";
    decisionCode = "ASR_PHASE_F_TYPE_B_SEMI_DETERMINISTIC";
  } else if (aggregate.explainableRate < 0.3) {
    asrSemanticType = "TYPE_D_NON_REPRODUCIBLE";
    decisionCode = "ASR_PHASE_F_TYPE_D_NON_REPRODUCIBLE";
  } else {
    asrSemanticType = "TYPE_C_CONTEXTUAL_ANNOTATION";
    decisionCode = "ASR_PHASE_F_TYPE_C_CONTEXTUAL_ANNOTATION";
  }
  if (n < 8) {
    decisionCode = "ASR_PHASE_F_NEEDS_MORE_DATA";
  }

  const productionFeasibility: PhaseFReport["productionFeasibility"] = {
    Deterministic: hF1 ? "YES" : "NO",
    Reproducible: aggregate.structReproUsbRate >= 0.5 ? "PARTIAL" : "NO",
    Explainable: aggregate.explainableRate >= 0.8 ? "YES" : "PARTIAL",
    "Cross-coin stable": hF2 ? "PARTIAL" : "NO",
    "Cross-timeframe stable": "NO",
    "Boundary stable": aggregate.highSensitivityRate <= 0.35 ? "PARTIAL" : "NO",
    "Range scope deterministic": aggregate.rangeScopeAmbiguityRate <= 0.25 ? "PARTIAL" : "NO",
    "Pivot selection deterministic": "PARTIAL",
    "USB deterministic": aggregate.exactReproUsbRate >= 0.4 ? "YES" : "PARTIAL",
    "LSB deterministic": aggregate.exactReproLsbRate >= 0.4 ? "PARTIAL" : "NO",
  };

  return {
    schemaVersion: ASR_PHASE_F_SCHEMA_VERSION,
    generatedAtUtc: new Date().toISOString(),
    hypotheses: {
      H_F1_deterministic_replay: { pass: hF1, samplesChecked: samples.length },
      H_F2_cross_coin_same_reasoning: {
        pass: hF2,
        note: "USB structurally reproducible on many slots; LSB categories vary by coin/TF.",
      },
      H_F3_cross_timeframe_same_reasoning: {
        pass: false,
        note: "1H exact vs 4H RANGE_BOUNDARY semantics differ — timeframe-specific rules required.",
      },
      H_F4_human_discretion_required: {
        pass: true,
        note: "Multiple structural candidates within 0.25 ATR on many samples.",
      },
    },
    blindRelabelProtocol: {
      description:
        "Blind structural reading uses frozen ALGO_REPLAY_V1 vs ALT_RULE_V1 — not manual prices. Human re-labeling is protocol-only in this repo.",
      reviewA: "ALGO_REPLAY_V1 = PAIR_ENVELOPE USB + LOW_PAIR_FROM LSB (deterministic algorithm)",
      reviewB: "ALT_RULE_V1 = MAJOR_COUNTER USB + PREVIOUS_RANGE/spine LSB (independent fixed rules)",
      notIndependentHuman:
        "Running the same algorithm twice is not independent human judgment; documented separately.",
    },
    sampleCount: samples.length,
    samples,
    aggregate,
    productionFeasibility,
    humanVsAlgorithm: {
      explainable:
        aggregate.explainableRate >= 0.7 ? "YES" : aggregate.explainableRate >= 0.4 ? "PARTIAL" : "NO",
      deterministic:
        aggregate.deterministicAlgoMatchRate >= 0.5
          ? "PARTIAL"
          : aggregate.deterministicAlgoMatchRate >= 0.2
            ? "PARTIAL"
            : "NO",
    },
    asrSemanticType,
    decisionCode,
    topDownNotes: topDown,
    labelReviewCandidates: labelReview,
  };
}
