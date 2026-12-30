/**
 * S/D Phase 6B — READ-ONLY root cause research for manual D1 (BTCUSDT 4H).
 * Mirrors production detectRawAtBar rules without modifying production modules.
 */
import type { Candle } from "../wave/types";
import type { SwingPoint } from "../wave/types";
import { computeAtrSeries } from "../wave/swing-detector";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import type { ClassifiedStructureEvent } from "../wave/market-structure/market-structure-break-types";
import {
  OPPORTUNITY_RADAR_SWING_CONFIG,
  closedEvaluationBarIndex,
} from "./opportunity-radar-config";
import { OPPORTUNITY_RADAR_SD_V1 } from "./opportunity-radar-supply-demand-config";
import { detectSupplyDemandCandidates } from "./opportunity-radar-supply-demand-detector";
import {
  closeToOpenZone,
  computeSupplyDemandStrengthMetrics,
} from "./opportunity-radar-supply-demand-detector";
import type { SupplyDemandCandidate } from "./opportunity-radar-supply-demand-types";
import {
  BTCUSDT_4H_PHASE_6A_MANUAL_ZONES,
  evaluationAtr,
  manualZoneInterval,
  priceIntervalIou,
  priceIntervalOverlap,
  candidateInterval,
  centerDistanceAtr,
  intervalMid,
  intervalWidth,
} from "./opportunity-radar-supply-demand-phase6a-audit";

export const OR_SD_PHASE_6B_SCHEMA = "6B_D1_ROOT_CAUSE_V1" as const;

export const MANUAL_D1 = BTCUSDT_4H_PHASE_6A_MANUAL_ZONES.find((z) => z.id === "D1")!;

export type D1RootCauseCategory =
  | "DETECTED_SEPARATE_CANDIDATE"
  | "COLLAPSED_INTO_OTHER_CANDIDATE"
  | "REJECTED_DISPLACEMENT_THRESHOLD"
  | "REJECTED_BOS_CONFLICT"
  | "REJECTED_NO_PIVOT_OR_SWING"
  | "REJECTED_NO_OPPOSITE_IMPULSE_CANDLE"
  | "GEOMETRY_DEFINITION_MISMATCH"
  | "ORIGIN_INDEX_MISMATCH"
  | "UNSUPPORTED_BY_CURRENT_DESIGN";

export interface Phase6bCandleRow {
  index: number;
  timestampUtc: string;
  open: number;
  high: number;
  low: number;
  close: number;
  body: number;
  bodyAtr: number | null;
  bodyRatio: number;
  direction: "BULL" | "BEAR" | "DOJI";
  atrAtBar: number | null;
  closeToOpenDemandZone: { upper: number; lower: number } | null;
  overlapsManualD1: boolean;
  manualD1IouIfUsedAsOrigin: number;
}

export interface Phase6bPivotProbe {
  swingIndex: number;
  swingType: "HIGH" | "LOW";
  swingPrice: number;
  timestampUtc: string;
  confirmedAtBar: number | null;
  nearManualD1Mid: boolean;
  distanceToManualMidAtr: number | null;
}

export interface Phase6bRawEmitTrace {
  evaluationBar: number;
  timestampUtc: string;
  sourceFamily: "PIVOT_STRUCTURE" | "IMPULSE_ORIGIN";
  type: "DEMAND";
  originIndex: number;
  originTimestampUtc: string;
  displacementATR: number;
  bosStateAtCreation: "PRE_BOS" | "BOS_CONFIRMED";
  rulePath: string;
}

export interface Phase6bRejectionTrace {
  evaluationBar: number;
  timestampUtc: string;
  sourceFamily: "PIVOT_STRUCTURE" | "IMPULSE_ORIGIN";
  rulePath: string;
  originIndex: number | null;
  displacementATR: number | null;
  reason: string;
}

const MIN_EVAL_BAR = 48;

function atrAt(candles: readonly Candle[], bar: number): number | null {
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const v = atr[bar];
  return v != null && v > 0 && isFinite(v) ? v : null;
}

function bosAtBar(events: readonly ClassifiedStructureEvent[], E: number, dir: "UP" | "DOWN"): boolean {
  return events.some((e) => e.eventType === "BOS" && e.direction === dir && e.knownAtBarIndex === E);
}

function lastOppositeIndex(candles: readonly Candle[], start: number, type: "DEMAND" | "SUPPLY"): number | null {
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

/** Production-equivalent raw emit + rejection trace (research mirror). */
export function researchTraceRawDemandAtBar(
  candles: readonly Candle[],
  E: number
): { emits: Phase6bRawEmitTrace[]; rejections: Phase6bRejectionTrace[] } {
  const emits: Phase6bRawEmitTrace[] = [];
  const rejections: Phase6bRejectionTrace[] = [];
  const ts = new Date(candles[E]!.time).toISOString();
  const msl = buildMarketStructureSnapshotAtBar({
    candles,
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  const atr = atrAt(candles, E);
  if (atr == null) {
    rejections.push({
      evaluationBar: E,
      timestampUtc: ts,
      sourceFamily: "PIVOT_STRUCTURE",
      rulePath: "global",
      originIndex: null,
      displacementATR: null,
      reason: "ATR_UNAVAILABLE",
    });
    return { emits, rejections };
  }
  const swings = msl.confirmedSwings;
  const events = msl.break.classifiedEvents;

  if (swings.length >= 2) {
    const cur = swings[swings.length - 1]!;
    const confirmBar = cur.index + OPPORTUNITY_RADAR_SWING_CONFIG.rightBars;
    if (cur.type === "LOW" && confirmBar === E) {
      const o1 = lastOppositeIndex(candles, cur.index, "DEMAND");
      if (o1 == null) {
        rejections.push({
          evaluationBar: E,
          timestampUtc: ts,
          sourceFamily: "IMPULSE_ORIGIN",
          rulePath: "IMPULSE.swing_low_confirm",
          originIndex: null,
          displacementATR: null,
          reason: "NO_BEARISH_OPPOSITE_CANDLE_BEFORE_SWING_LOW",
        });
      } else {
        const metrics = computeSupplyDemandStrengthMetrics(
          candles,
          o1,
          cur.index,
          cur.price,
          "BULLISH",
          atr
        );
        if (metrics.displacementATR >= OPPORTUNITY_RADAR_SD_V1.minDisplacementAtr) {
          emits.push({
            evaluationBar: E,
            timestampUtc: ts,
            sourceFamily: "IMPULSE_ORIGIN",
            type: "DEMAND",
            originIndex: o1,
            originTimestampUtc: new Date(candles[o1]!.time).toISOString(),
            displacementATR: metrics.displacementATR,
            bosStateAtCreation: bosAtBar(events, E, "UP") ? "BOS_CONFIRMED" : "PRE_BOS",
            rulePath: "IMPULSE.swing_low_confirm",
          });
        } else {
          rejections.push({
            evaluationBar: E,
            timestampUtc: ts,
            sourceFamily: "IMPULSE_ORIGIN",
            rulePath: "IMPULSE.swing_low_confirm",
            originIndex: o1,
            displacementATR: metrics.displacementATR,
            reason: `DISPLACEMENT_BELOW_MIN_${OPPORTUNITY_RADAR_SD_V1.minDisplacementAtr}`,
          });
        }
      }
    }
  }

  const bosUp = events.find((e) => e.eventType === "BOS" && e.direction === "UP" && e.knownAtBarIndex === E);
  if (bosUp) {
    const low = swingBeforeIndex(swings, bosUp.triggerBarIndex, "LOW");
    if (!low) {
      rejections.push({
        evaluationBar: E,
        timestampUtc: ts,
        sourceFamily: "PIVOT_STRUCTURE",
        rulePath: "PIVOT.bos_up_confirmed",
        originIndex: null,
        displacementATR: null,
        reason: "NO_SWING_LOW_BEFORE_BOS_UP_TRIGGER",
      });
    } else {
      const metrics = computeSupplyDemandStrengthMetrics(
        candles,
        low.index,
        bosUp.triggerBarIndex,
        candles[bosUp.triggerBarIndex]!.high,
        "BULLISH",
        atr
      );
      if (metrics.displacementATR >= OPPORTUNITY_RADAR_SD_V1.minDisplacementAtr) {
        emits.push({
          evaluationBar: E,
          timestampUtc: ts,
          sourceFamily: "PIVOT_STRUCTURE",
          type: "DEMAND",
          originIndex: low.index,
          originTimestampUtc: new Date(candles[low.index]!.time).toISOString(),
          displacementATR: metrics.displacementATR,
          bosStateAtCreation: "BOS_CONFIRMED",
          rulePath: "PIVOT.bos_up_confirmed",
        });
      } else {
        rejections.push({
          evaluationBar: E,
          timestampUtc: ts,
          sourceFamily: "PIVOT_STRUCTURE",
          rulePath: "PIVOT.bos_up_confirmed",
          originIndex: low.index,
          displacementATR: metrics.displacementATR,
          reason: `DISPLACEMENT_BELOW_MIN_${OPPORTUNITY_RADAR_SD_V1.minDisplacementAtr}`,
        });
      }
    }
  }

  for (const p of msl.structurePairs) {
    if (p.knownAtBarIndex !== E || p.kind !== "LOW" || p.structure !== "HL") {
      continue;
    }
    const pivot = swings.find((s) => s.index === p.fromIndex && s.type === "LOW");
    if (!pivot || p.toIndex == null) {
      rejections.push({
        evaluationBar: E,
        timestampUtc: ts,
        sourceFamily: "PIVOT_STRUCTURE",
        rulePath: "PIVOT.hl_pre_bos",
        originIndex: p.fromIndex,
        displacementATR: null,
        reason: "HL_PAIR_PIVOT_OR_TO_INDEX_MISSING",
      });
      continue;
    }
    const metrics = computeSupplyDemandStrengthMetrics(
      candles,
      pivot.index,
      p.toIndex,
      candles[p.toIndex]!.high,
      "BULLISH",
      atr
    );
    if (bosAtBar(events, E, "UP")) {
      rejections.push({
        evaluationBar: E,
        timestampUtc: ts,
        sourceFamily: "PIVOT_STRUCTURE",
        rulePath: "PIVOT.hl_pre_bos",
        originIndex: pivot.index,
        displacementATR: metrics.displacementATR,
        reason: "BOS_UP_SAME_BAR_SUPPRESSES_PRE_BOS_HL",
      });
      continue;
    }
    if (metrics.displacementATR >= OPPORTUNITY_RADAR_SD_V1.minDisplacementAtr) {
      emits.push({
        evaluationBar: E,
        timestampUtc: ts,
        sourceFamily: "PIVOT_STRUCTURE",
        type: "DEMAND",
        originIndex: pivot.index,
        originTimestampUtc: new Date(candles[pivot.index]!.time).toISOString(),
        displacementATR: metrics.displacementATR,
        bosStateAtCreation: "PRE_BOS",
        rulePath: "PIVOT.hl_pre_bos",
      });
    } else {
      rejections.push({
        evaluationBar: E,
        timestampUtc: ts,
        sourceFamily: "PIVOT_STRUCTURE",
        rulePath: "PIVOT.hl_pre_bos",
        originIndex: pivot.index,
        displacementATR: metrics.displacementATR,
        reason: `DISPLACEMENT_BELOW_MIN_${OPPORTUNITY_RADAR_SD_V1.minDisplacementAtr}`,
      });
    }
  }

  return { emits, rejections };
}

export function indexForUtcDatePrefix(candles: readonly Candle[], datePrefix: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    if (new Date(candles[i]!.time).toISOString().startsWith(datePrefix)) {
      out.push(i);
    }
  }
  return out;
}

export function buildPhase6bWindowCandleRows(
  candles: readonly Candle[],
  fromUtcPrefix: string,
  toUtcPrefix: string
): Phase6bCandleRow[] {
  const manualIv = manualZoneInterval(MANUAL_D1);
  const rows: Phase6bCandleRow[] = [];
  for (let i = 0; i < candles.length; i++) {
    const iso = new Date(candles[i]!.time).toISOString();
    if (iso < fromUtcPrefix || iso > `${toUtcPrefix}T23:59:59.999Z`) {
      continue;
    }
    const c = candles[i]!;
    const atr = atrAt(candles, i);
    const body = Math.abs(c.close - c.open);
    const range = c.high - c.low;
    const box = closeToOpenZone("DEMAND", c);
    const zoneIv = box ? { lower: box.lower, upper: box.upper } : null;
    rows.push({
      index: i,
      timestampUtc: iso,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      body,
      bodyAtr: atr != null ? body / atr : null,
      bodyRatio: range > 0 ? body / range : 0,
      direction: c.close > c.open ? "BULL" : c.close < c.open ? "BEAR" : "DOJI",
      atrAtBar: atr,
      closeToOpenDemandZone: box,
      overlapsManualD1: zoneIv ? priceIntervalOverlap(manualIv, zoneIv) > 0 : false,
      manualD1IouIfUsedAsOrigin: zoneIv ? priceIntervalIou(manualIv, zoneIv) : 0,
    });
  }
  return rows;
}

export function buildPhase6bPivotProbes(candles: readonly Candle[], evalBar: number): Phase6bPivotProbe[] {
  const msl = buildMarketStructureSnapshotAtBar({
    candles: candles.slice(0, evalBar + 1),
    evaluationBarIndex: evalBar,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  const manualMid = intervalMid(manualZoneInterval(MANUAL_D1));
  const atr = evaluationAtr(candles);
  return msl.confirmedSwings.map((s) => ({
    swingIndex: s.index,
    swingType: s.type,
    swingPrice: s.price,
    timestampUtc: new Date(candles[s.index]!.time).toISOString(),
    confirmedAtBar:
      s.index + OPPORTUNITY_RADAR_SWING_CONFIG.rightBars <= evalBar
        ? s.index + OPPORTUNITY_RADAR_SWING_CONFIG.rightBars
        : null,
    nearManualD1Mid: Math.abs(s.price - manualMid) < 1500,
    distanceToManualMidAtr:
      atr != null ? Math.abs(s.price - manualMid) / atr : null,
  }));
}

export function classifyD1RootCause(input: {
  productionCandidates: readonly SupplyDemandCandidate[];
  oct16Emits: readonly Phase6bRawEmitTrace[];
  oct16Rejections: readonly Phase6bRejectionTrace[];
  bestOct16OriginCandidate: SupplyDemandCandidate | null;
}): { category: D1RootCauseCategory; summary: string; supportedEvidence: string[] } {
  const manualIv = manualZoneInterval(MANUAL_D1);
  const strong = input.productionCandidates.filter(
    (c) =>
      c.type === "DEMAND" &&
      priceIntervalIou(manualIv, candidateInterval(c)) >= 0.5 &&
      c.originTimestamp.startsWith("2026-10-16")
  );
  if (strong.length > 0) {
    return {
      category: "DETECTED_SEPARATE_CANDIDATE",
      summary: "Production already has a strong IoU demand candidate with Oct-16 origin.",
      supportedEvidence: strong.map((c) => c.candidateId),
    };
  }

  const oct16Overlap = input.productionCandidates.filter(
    (c) =>
      c.type === "DEMAND" &&
      priceIntervalOverlap(manualIv, candidateInterval(c)) > 0 &&
      (c.originTimestamp.startsWith("2026-10-14") ||
        c.originTimestamp.startsWith("2026-10-15") ||
        c.originTimestamp.startsWith("2026-10-16") ||
        c.originTimestamp.startsWith("2026-10-17"))
  );

  if (oct16Overlap.length === 0 && input.oct16Emits.length === 0) {
    const dispRejects = input.oct16Rejections.filter((r) =>
      r.reason.startsWith("DISPLACEMENT_BELOW_MIN")
    );
    if (dispRejects.length > 0) {
      return {
        category: "REJECTED_DISPLACEMENT_THRESHOLD",
        summary:
          "Oct-window demand raw emits were rejected because displacementATR < minDisplacementAtr (0.5).",
        supportedEvidence: dispRejects.slice(0, 5).map((r) => `${r.rulePath}@${r.timestampUtc}:${r.displacementATR?.toFixed(3)}`),
      };
    }
    const bosReject = input.oct16Rejections.find((r) => r.reason.includes("BOS_UP_SAME_BAR"));
    if (bosReject) {
      return {
        category: "REJECTED_BOS_CONFLICT",
        summary: "HL pre-BOS demand suppressed on bar with simultaneous BOS UP.",
        supportedEvidence: [bosReject.timestampUtc],
      };
    }
    return {
      category: "UNSUPPORTED_BY_CURRENT_DESIGN",
      summary:
        "No Oct-window raw demand emit matched manual D1; detector only anchors on opposite candle body (IMPULSE) or MSL pivot/BOS/HL paths.",
      supportedEvidence: input.oct16Rejections.slice(0, 8).map((r) => `${r.rulePath}:${r.reason}`),
    };
  }

  if (input.bestOct16OriginCandidate) {
    const c = input.bestOct16OriginCandidate;
    const iou = priceIntervalIou(manualIv, candidateInterval(c));
    if (iou < 0.5) {
      return {
        category: "GEOMETRY_DEFINITION_MISMATCH",
        summary:
          "Candidate exists near Oct window but close-to-open zone geometry differs from manual 75.7–76.5 band.",
        supportedEvidence: [`${c.candidateId} IoU=${iou.toFixed(3)} zone=${c.zoneLower}-${c.zoneUpper}`],
      };
    }
  }

  const collapse = input.productionCandidates.find(
    (c) => c.candidateId.includes("origin_290") && c.type === "DEMAND"
  );
  if (collapse) {
    return {
      category: "COLLAPSED_INTO_OTHER_CANDIDATE",
      summary:
        "Later Nov-4 impulse demand (origin_290) dominates visible geometry; D1 manual band only weakly overlaps.",
      supportedEvidence: [collapse.candidateId],
    };
  }

  return {
    category: "ORIGIN_INDEX_MISMATCH",
    summary: "Demand emits exist in Oct window but origin index/body box does not align with manual D1 band.",
    supportedEvidence: input.oct16Emits.map((e) => `${e.sourceFamily} origin=${e.originIndex}`),
  };
}

export interface Phase6bOct16DemandCandidate {
  candidateId: string;
  originTimestamp: string;
  originIndex: number;
  zoneLower: number;
  zoneUpper: number;
  lifecycleState: string;
  overlapManualD1: number;
  iouManualD1: number;
}

export interface Phase6bD1RootCauseReport {
  schemaVersion: typeof OR_SD_PHASE_6B_SCHEMA;
  symbol: "BTCUSDT";
  timeframeId: "4H";
  generatedAtUtc: string;
  manualD1: {
    lower: number;
    upper: number;
    mid: number;
    width: number;
    widthOverEvaluationAtr: number | null;
  };
  dataset: {
    candleCount: number;
    firstUtc: string | null;
    lastUtc: string | null;
    evaluationAtr: number | null;
  };
  windowCandles: Phase6bCandleRow[];
  pivotProbesAtEval: Phase6bPivotProbe[];
  octWindowRawEmits: Phase6bRawEmitTrace[];
  octWindowRejections: Phase6bRejectionTrace[];
  productionDemandNearD1: Array<{
    candidateId: string;
    sourceFamily: string;
    originTimestamp: string;
    originIndex: number;
    zoneLower: number;
    zoneUpper: number;
    iouWithManualD1: number;
    overlapWithManualD1: number;
    centerDistanceAtr: number | null;
    lifecycleState: string;
  }>;
  origin290Analysis: {
    candidateId: string;
    overlapsD1: number;
    overlapsD2: number;
    iouD1: number;
    iouD2: number;
  } | null;
  oct16WindowOverlapsManualD1: boolean;
  oct16ProductionDemandCandidates: Phase6bOct16DemandCandidate[];
  keyFindings: string[];
  rootCause: {
    category: D1RootCauseCategory;
    summary: string;
    supportedEvidence: string[];
  };
}

export function buildBtcUsdt4hPhase6bD1RootCauseReport(candles: readonly Candle[]): Phase6bD1RootCauseReport {
  const evalBar = closedEvaluationBarIndex(candles.length);
  const atr = evaluationAtr(candles);
  const manualIv = manualZoneInterval(MANUAL_D1);
  const width = intervalWidth(manualIv);

  const windowCandles = buildPhase6bWindowCandleRows(
    candles,
    "2026-10-14T",
    "2026-10-20"
  );
  const pivotProbesAtEval = buildPhase6bPivotProbes(candles, evalBar);

  const octWindowRawEmits: Phase6bRawEmitTrace[] = [];
  const octWindowRejections: Phase6bRejectionTrace[] = [];
  for (let E = MIN_EVAL_BAR; E <= evalBar; E++) {
    const iso = new Date(candles[E]!.time).toISOString();
    if (iso < "2026-10-14T" || iso > "2026-10-21T") {
      continue;
    }
    const trace = researchTraceRawDemandAtBar(candles.slice(0, E + 1), E);
    octWindowRawEmits.push(...trace.emits);
    octWindowRejections.push(...trace.rejections);
  }

  const productionCandidates = detectSupplyDemandCandidates("BTCUSDT", "4H", candles);
  const productionDemandNearD1 = productionCandidates
    .filter((c) => c.type === "DEMAND")
    .map((c) => {
      const iv = candidateInterval(c);
      return {
        candidateId: c.candidateId,
        sourceFamily: c.sourceFamily,
        originTimestamp: c.originTimestamp,
        originIndex: c.originIndex,
        zoneLower: c.zoneLower,
        zoneUpper: c.zoneUpper,
        iouWithManualD1: priceIntervalIou(manualIv, iv),
        overlapWithManualD1: priceIntervalOverlap(manualIv, iv),
        centerDistanceAtr: atr != null ? centerDistanceAtr(manualIv, iv, atr) : null,
        lifecycleState: c.lifecycleState,
      };
    })
    .filter((c) => c.overlapWithManualD1 > 0 || c.iouWithManualD1 > 0)
    .sort((a, b) => b.iouWithManualD1 - a.iouWithManualD1);

  const d2 = BTCUSDT_4H_PHASE_6A_MANUAL_ZONES.find((z) => z.id === "D2")!;
  const d2Iv = manualZoneInterval(d2);
  const origin290 = productionCandidates.find((c) => c.candidateId.includes("origin_290"));
  const origin290Analysis = origin290
    ? {
        candidateId: origin290.candidateId,
        overlapsD1: priceIntervalOverlap(manualIv, candidateInterval(origin290)),
        overlapsD2: priceIntervalOverlap(d2Iv, candidateInterval(origin290)),
        iouD1: priceIntervalIou(manualIv, candidateInterval(origin290)),
        iouD2: priceIntervalIou(d2Iv, candidateInterval(origin290)),
      }
    : null;

  const bestOct = productionDemandNearD1[0]
    ? productionCandidates.find((c) => c.candidateId === productionDemandNearD1[0]!.candidateId) ?? null
    : null;

  const oct16WindowOverlapsManualD1 = windowCandles.some((c) => c.overlapsManualD1);

  const oct16ProductionDemandCandidates = productionCandidates
    .filter((c) => c.type === "DEMAND" && c.originTimestamp.startsWith("2026-10-16"))
    .map((c) => ({
      candidateId: c.candidateId,
      originTimestamp: c.originTimestamp,
      originIndex: c.originIndex,
      zoneLower: c.zoneLower,
      zoneUpper: c.zoneUpper,
      lifecycleState: c.lifecycleState,
      overlapManualD1: priceIntervalOverlap(manualIv, candidateInterval(c)),
      iouManualD1: priceIntervalIou(manualIv, candidateInterval(c)),
    }));

  const keyFindings: string[] = [];
  if (!oct16WindowOverlapsManualD1) {
    keyFindings.push(
      "Oct 14–20 BTCUSDT 4H candles traded ~81–83K; manual D1 band 75.7–76.5K does not intersect any close-to-open body in that window."
    );
  }
  const oct16Emit179 = octWindowRawEmits.find((e) => e.originIndex === 179);
  if (oct16Emit179) {
    keyFindings.push(
      `Production rules DID emit IMPULSE demand for originIndex 179 (${oct16Emit179.originTimestampUtc}) with displacement ${oct16Emit179.displacementATR.toFixed(3)} ATR — zone geometry anchored on that candle body (~81.3–82.6K), not 75.7–76.5K.`
    );
  }
  if (oct16ProductionDemandCandidates.length === 0) {
    keyFindings.push(
      "No production demand candidate remains with originTimestamp on 2026-10-16 (likely BROKEN/EXPIRED or superseded by later origins in registry)."
    );
  } else {
    for (const c of oct16ProductionDemandCandidates) {
      keyFindings.push(
        `Oct-16-origin candidate ${c.candidateId} zone ${c.zoneLower.toFixed(1)}–${c.zoneUpper.toFixed(1)} IoU vs manual D1 = ${c.iouManualD1.toFixed(3)} lifecycle=${c.lifecycleState}`
      );
    }
  }
  if (origin290Analysis) {
    keyFindings.push(
      `Later origin_290 (2026-11-04) dominates D2 alignment (IoU ${origin290Analysis.iouD2.toFixed(3)}) and only minimally touches D1 (IoU ${origin290Analysis.iouD1.toFixed(3)}).`
    );
  }

  let rootCause = classifyD1RootCause({
    productionCandidates,
    oct16Emits: octWindowRawEmits.filter((e) => e.originTimestampUtc.startsWith("2026-10-16")),
    oct16Rejections: octWindowRejections.filter((r) => r.timestampUtc.startsWith("2026-10-16")),
    bestOct16OriginCandidate: bestOct,
  });
  if (!oct16WindowOverlapsManualD1) {
    rootCause = {
      category: "GEOMETRY_DEFINITION_MISMATCH",
      summary:
        "Manual D1 price band (75.7–76.5K) is far below Oct-16 market (~81K+). Production close-to-open demand zones from the Oct-16 move sit near ~81–83K, so no separate D1-equivalent candidate is expected under current geometry rules.",
      supportedEvidence: [
        ...rootCause.supportedEvidence,
        "oct14-20_window:zero_close_to_open_overlap_with_manual_D1",
        ...(oct16Emit179
          ? [`raw_emit_origin_179:${oct16Emit179.originTimestampUtc}`]
          : []),
      ],
    };
  }

  return {
    schemaVersion: OR_SD_PHASE_6B_SCHEMA,
    symbol: "BTCUSDT",
    timeframeId: "4H",
    generatedAtUtc: new Date().toISOString(),
    manualD1: {
      lower: MANUAL_D1.zoneLower,
      upper: MANUAL_D1.zoneUpper,
      mid: intervalMid(manualIv),
      width,
      widthOverEvaluationAtr: atr != null ? width / atr : null,
    },
    dataset: {
      candleCount: candles.length,
      firstUtc: candles[0] ? new Date(candles[0].time).toISOString() : null,
      lastUtc: candles.length ? new Date(candles[candles.length - 1]!.time).toISOString() : null,
      evaluationAtr: atr,
    },
    windowCandles,
    pivotProbesAtEval,
    octWindowRawEmits,
    octWindowRejections,
    productionDemandNearD1,
    origin290Analysis,
    oct16WindowOverlapsManualD1,
    oct16ProductionDemandCandidates,
    keyFindings,
    rootCause,
  };
}
