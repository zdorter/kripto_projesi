import type { Candle } from "../wave/types";
import { computeAtrSeries } from "../wave/swing-detector";
import { OPPORTUNITY_RADAR_SWING_CONFIG, closedEvaluationBarIndex } from "./opportunity-radar-config";
import { detectSupplyDemandCandidates } from "./opportunity-radar-supply-demand-detector";
import {
  buildSupplyDemandCandidatesForTimeframe,
  selectVisibleSupplyDemandCandidates,
} from "./opportunity-radar-supply-demand";
import type { SupplyDemandCandidate, SupplyDemandZoneType } from "./opportunity-radar-supply-demand-types";
import { OPPORTUNITY_RADAR_SD_V1 } from "./opportunity-radar-supply-demand-config";

export const OR_SD_PHASE_6A_SCHEMA = "6A_MANUAL_AUDIT_V1" as const;

export interface ManualReferenceZone {
  id: string;
  type: SupplyDemandZoneType;
  zoneUpper: number;
  zoneLower: number;
  notes?: string;
  /** Optional expected origin day (UTC date prefix) for D1 audit. */
  expectedOriginDatePrefix?: string;
}

export const BTCUSDT_4H_PHASE_6A_MANUAL_ZONES: readonly ManualReferenceZone[] = [
  { id: "S1", type: "SUPPLY", zoneLower: 85800, zoneUpper: 86300 },
  { id: "S2", type: "SUPPLY", zoneLower: 84000, zoneUpper: 84500 },
  { id: "S3", type: "SUPPLY", zoneLower: 80900, zoneUpper: 81200 },
  {
    id: "D1",
    type: "DEMAND",
    zoneLower: 75700,
    zoneUpper: 76500,
    notes: "Origin ~16 October; wick touch != BROKEN",
    expectedOriginDatePrefix: "2026-10-16",
  },
  { id: "D2", type: "DEMAND", zoneLower: 76500, zoneUpper: 77600 },
] as const;

export type Phase6aPairClassification = "MATCH" | "PARTIAL_MATCH" | "NO_MATCH";

export type Phase6aManualSummaryClassification =
  | "MATCH"
  | "PARTIAL_MATCH"
  | "MISSED"
  | "DETECTED_BUT_NOT_VISIBLE";

export type Phase6aExtraClassification = "EXTRA";

export interface PriceInterval {
  lower: number;
  upper: number;
}

export function normalizeInterval(interval: PriceInterval): PriceInterval {
  return {
    lower: Math.min(interval.lower, interval.upper),
    upper: Math.max(interval.lower, interval.upper),
  };
}

export function priceIntervalOverlap(a: PriceInterval, b: PriceInterval): number {
  const A = normalizeInterval(a);
  const B = normalizeInterval(b);
  const raw = Math.min(A.upper, B.upper) - Math.max(A.lower, B.lower);
  return raw > 0 ? raw : 0;
}

export function priceIntervalUnionWidth(a: PriceInterval, b: PriceInterval): number {
  const A = normalizeInterval(a);
  const B = normalizeInterval(b);
  return Math.max(A.upper, B.upper) - Math.min(A.lower, B.lower);
}

export function priceIntervalIou(a: PriceInterval, b: PriceInterval): number {
  const overlap = priceIntervalOverlap(a, b);
  if (overlap <= 0) {
    return 0;
  }
  const union = priceIntervalUnionWidth(a, b);
  return union > 0 ? overlap / union : 0;
}

export function intervalMid(interval: PriceInterval): number {
  const I = normalizeInterval(interval);
  return (I.upper + I.lower) / 2;
}

export function intervalWidth(interval: PriceInterval): number {
  const I = normalizeInterval(interval);
  return I.upper - I.lower;
}

export function centerDistanceAtr(
  manual: PriceInterval,
  candidate: PriceInterval,
  atr: number
): number | null {
  if (!(atr > 0)) {
    return null;
  }
  return Math.abs(intervalMid(manual) - intervalMid(candidate)) / atr;
}

export function widthComparison(manual: PriceInterval, candidate: PriceInterval): {
  manualWidth: number;
  candidateWidth: number;
  widthRatio: number | null;
  widthError: number | null;
} {
  const manualWidth = intervalWidth(manual);
  const candidateWidth = intervalWidth(candidate);
  if (manualWidth <= 0) {
    return { manualWidth, candidateWidth, widthRatio: null, widthError: null };
  }
  return {
    manualWidth,
    candidateWidth,
    widthRatio: candidateWidth / manualWidth,
    widthError: Math.abs(candidateWidth - manualWidth) / manualWidth,
  };
}

export function classifyManualCandidatePair(
  manualType: SupplyDemandZoneType,
  candidateType: SupplyDemandZoneType,
  manual: PriceInterval,
  candidate: PriceInterval
): Phase6aPairClassification {
  if (manualType !== candidateType) {
    return "NO_MATCH";
  }
  const overlap = priceIntervalOverlap(manual, candidate);
  if (overlap <= 0) {
    return "NO_MATCH";
  }
  const iou = priceIntervalIou(manual, candidate);
  return iou >= 0.5 ? "MATCH" : "PARTIAL_MATCH";
}

export function manualZoneInterval(m: ManualReferenceZone): PriceInterval {
  return { lower: m.zoneLower, upper: m.zoneUpper };
}

export function candidateInterval(c: SupplyDemandCandidate): PriceInterval {
  return { lower: c.zoneLower, upper: c.zoneUpper };
}

export function evaluationAtr(candles: readonly Candle[]): number | null {
  if (!candles.length) {
    return null;
  }
  const bar = closedEvaluationBarIndex(candles.length);
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const v = atr[bar];
  return v != null && v > 0 && isFinite(v) ? v : null;
}

export interface Phase6aCandidateMatchRow {
  candidateId: string;
  sourceFamily: SupplyDemandCandidate["sourceFamily"];
  pairClassification: Phase6aPairClassification;
  iou: number;
  overlap: number;
  centerDistanceAtr: number | null;
  widthRatio: number | null;
  widthError: number | null;
  bosStateAtCreation: SupplyDemandCandidate["bosStateAtCreation"];
  bosStateResolved: SupplyDemandCandidate["bosStateResolved"];
  strengthLevel: SupplyDemandCandidate["strengthLevel"];
  strengthLevelTf: SupplyDemandCandidate["strengthLevelTf"];
  displacementATR: number;
  bodyATR: number;
  bodyRatio: number;
  lifecycleState: SupplyDemandCandidate["lifecycleState"];
  wickOnlyViolation: boolean;
  originIndex: number;
  originTimestamp: string;
  zoneUpper: number;
  zoneLower: number;
  zoneWidthATR: number;
  visibleOnChart: boolean;
}

export interface Phase6aManualZoneReport {
  id: string;
  type: SupplyDemandZoneType;
  manualRange: { lower: number; upper: number };
  summaryClassification: Phase6aManualSummaryClassification;
  bestMatchCandidateId: string | null;
  bestMatchSource: SupplyDemandCandidate["sourceFamily"] | null;
  bestIou: number;
  bestCenterDistanceAtr: number | null;
  bestWidthRatio: number | null;
  matchingCandidates: Phase6aCandidateMatchRow[];
  matchCardinality: "none" | "one" | "one-to-many";
  missReasons: string[];
  d1Special?: Phase6aD1SpecialReport;
}

export interface Phase6aD1SpecialReport {
  productionCandidateExists: boolean;
  matchedSources: SupplyDemandCandidate["sourceFamily"][];
  originNear16October: boolean | null;
  originTimestamps: string[];
  overlapWithManual: number;
  wickOnlyViolationOnMatches: boolean;
  closeBreakOnMatches: boolean;
  lifecycleStates: SupplyDemandLifecycleState[];
}

type SupplyDemandLifecycleState = SupplyDemandCandidate["lifecycleState"];

export interface Phase6aExtraCandidateReport {
  candidateId: string;
  type: SupplyDemandZoneType;
  sourceFamily: SupplyDemandCandidate["sourceFamily"];
  zoneLower: number;
  zoneUpper: number;
  lifecycleState: SupplyDemandLifecycleState;
  classification: Phase6aExtraClassification;
  linkedManualIds: string[];
  manyToOne: boolean;
}

export interface Phase6aReferenceAlignmentMetrics {
  manualReferenceCoverage: number;
  strongMatchRate: number;
  partialInclusiveMatchRate: number;
  missRate: number;
  extraCandidateRate: number;
}

export interface Phase6aAuditReport {
  schemaVersion: typeof OR_SD_PHASE_6A_SCHEMA;
  symbol: "BTCUSDT";
  timeframeId: "4H";
  generatedAtUtc: string;
  candleCount: number;
  firstCandleUtc: string | null;
  lastCandleUtc: string | null;
  evaluationAtr: number | null;
  manualZones: Phase6aManualZoneReport[];
  extraCandidates: Phase6aExtraCandidateReport[];
  referenceAlignment: Phase6aReferenceAlignmentMetrics;
  sourceAnalysis: {
    PIVOT_STRUCTURE: { matchCount: number; partialCount: number; manualIds: string[] };
    IMPULSE_ORIGIN: { matchCount: number; partialCount: number; manualIds: string[] };
  };
  detectedButNotVisible: Array<{
    manualId: string;
    candidateId: string;
    sourceFamily: SupplyDemandCandidate["sourceFamily"];
    iou: number;
  }>;
  ambiguity: {
    oneToMany: Array<{ manualId: string; candidateIds: string[] }>;
    manyToOne: Array<{ candidateId: string; manualIds: string[] }>;
  };
  productionCandidateCount: number;
  visibleCandidateCount: number;
}

function candleIso(c: Candle): string {
  return new Date(c.time).toISOString();
}

function summarizeManualClassification(
  matches: Phase6aCandidateMatchRow[],
  visibleIds: Set<string>
): Phase6aManualSummaryClassification {
  const strong = matches.filter((m) => m.pairClassification === "MATCH");
  const partial = matches.filter((m) => m.pairClassification === "PARTIAL_MATCH");
  const quality = [...strong, ...partial];
  if (quality.length === 0) {
    return "MISSED";
  }
  const anyVisible = quality.some((m) => visibleIds.has(m.candidateId));
  if (!anyVisible) {
    return "DETECTED_BUT_NOT_VISIBLE";
  }
  const visibleStrong = strong.filter((m) => visibleIds.has(m.candidateId));
  if (visibleStrong.length > 0) {
    return "MATCH";
  }
  return "PARTIAL_MATCH";
}

function explainMiss(
  manual: ManualReferenceZone,
  allCandidates: readonly SupplyDemandCandidate[],
  visibleIds: Set<string>
): string[] {
  const reasons: string[] = [];
  const manualIv = manualZoneInterval(manual);
  const sameType = allCandidates.filter((c) => c.type === manual.type);
  const overlapping = sameType.filter((c) => priceIntervalOverlap(manualIv, candidateInterval(c)) > 0);
  if (overlapping.length === 0) {
    reasons.push("no_same_type_geometric_overlap");
    const sorted = [...sameType].sort((a, b) => {
      const da = Math.abs(intervalMid(manualIv) - intervalMid(candidateInterval(a)));
      const db = Math.abs(intervalMid(manualIv) - intervalMid(candidateInterval(b)));
      return da - db;
    });
    const nearest = sorted[0];
    if (nearest) {
      reasons.push(
        `nearest_same_type_candidate:${nearest.candidateId}:source=${nearest.sourceFamily}:lifecycle=${nearest.lifecycleState}`
      );
    } else {
      reasons.push("no_same_type_production_candidate");
    }
    return reasons;
  }
  const activeish = overlapping.filter(
    (c) => c.lifecycleState !== "BROKEN" && c.lifecycleState !== "EXPIRED"
  );
  if (activeish.length === 0) {
    reasons.push("overlapping_candidates_all_broken_or_expired");
  }
  const matchQuality = overlapping.filter((c) => {
    const cls = classifyManualCandidatePair(manual.type, c.type, manualIv, candidateInterval(c));
    return cls === "MATCH" || cls === "PARTIAL_MATCH";
  });
  if (matchQuality.length > 0) {
    const allHidden = matchQuality.every((c) => !visibleIds.has(c.candidateId));
    if (allHidden) {
      reasons.push("candidate_hidden_by_visibility_limit");
    }
  }
  return reasons;
}

function buildD1Special(
  manual: ManualReferenceZone,
  matches: Phase6aCandidateMatchRow[]
): Phase6aD1SpecialReport {
  const quality = matches.filter(
    (m) => m.pairClassification === "MATCH" || m.pairClassification === "PARTIAL_MATCH"
  );
  const origins = quality.map((m) => m.originTimestamp);
  const nearOct16 =
    manual.expectedOriginDatePrefix != null
      ? quality.some((m) => m.originTimestamp.startsWith(manual.expectedOriginDatePrefix!))
      : null;
  return {
    productionCandidateExists: quality.length > 0,
    matchedSources: [...new Set(quality.map((m) => m.sourceFamily))],
    originNear16October: nearOct16,
    originTimestamps: origins,
    overlapWithManual: quality.length ? Math.max(...quality.map((m) => m.overlap)) : 0,
    wickOnlyViolationOnMatches: quality.some((m) => m.wickOnlyViolation),
    closeBreakOnMatches: quality.some((m) => m.lifecycleState === "BROKEN"),
    lifecycleStates: [...new Set(quality.map((m) => m.lifecycleState))],
  };
}

function buildCandidateMatchRows(
  manual: ManualReferenceZone,
  candidates: readonly SupplyDemandCandidate[],
  atr: number | null,
  visibleIds: Set<string>
): Phase6aCandidateMatchRow[] {
  const manualIv = manualZoneInterval(manual);
  const rows: Phase6aCandidateMatchRow[] = [];
  for (const c of candidates) {
    const candIv = candidateInterval(c);
    const pairClassification = classifyManualCandidatePair(manual.type, c.type, manualIv, candIv);
    if (pairClassification === "NO_MATCH") {
      continue;
    }
    const iou = priceIntervalIou(manualIv, candIv);
    const overlap = priceIntervalOverlap(manualIv, candIv);
    const width = widthComparison(manualIv, candIv);
    rows.push({
      candidateId: c.candidateId,
      sourceFamily: c.sourceFamily,
      pairClassification,
      iou,
      overlap,
      centerDistanceAtr: atr != null ? centerDistanceAtr(manualIv, candIv, atr) : null,
      widthRatio: width.widthRatio,
      widthError: width.widthError,
      bosStateAtCreation: c.bosStateAtCreation,
      bosStateResolved: c.bosStateResolved,
      strengthLevel: c.strengthLevel,
      strengthLevelTf: c.strengthLevelTf,
      displacementATR: c.strengthMetrics.displacementATR,
      bodyATR: c.strengthMetrics.bodyATR,
      bodyRatio: c.strengthMetrics.bodyRatio,
      lifecycleState: c.lifecycleState,
      wickOnlyViolation: c.flags.wickOnlyViolation,
      originIndex: c.originIndex,
      originTimestamp: c.originTimestamp,
      zoneUpper: c.zoneUpper,
      zoneLower: c.zoneLower,
      zoneWidthATR: c.zoneWidthATR,
      visibleOnChart: visibleIds.has(c.candidateId),
    });
  }
  rows.sort((a, b) => b.iou - a.iou || a.candidateId.localeCompare(b.candidateId));
  return rows;
}

export function buildBtcUsdt4hPhase6aAuditReport(candles: readonly Candle[]): Phase6aAuditReport {
  const symbol = "BTCUSDT" as const;
  const timeframeId = "4H" as const;
  const allCandidates = detectSupplyDemandCandidates(symbol, timeframeId, candles);
  const refClose = candles[candles.length - 1]?.close;
  const visible = selectVisibleSupplyDemandCandidates(allCandidates, refClose);
  const visibleIds = new Set(visible.map((c) => c.candidateId));
  const atr = evaluationAtr(candles);

  const manualReports: Phase6aManualZoneReport[] = [];
  const manualToCandidates = new Map<string, string[]>();

  for (const manual of BTCUSDT_4H_PHASE_6A_MANUAL_ZONES) {
    const matchingCandidates = buildCandidateMatchRows(manual, allCandidates, atr, visibleIds);
    const quality = matchingCandidates.filter(
      (m) => m.pairClassification === "MATCH" || m.pairClassification === "PARTIAL_MATCH"
    );
    manualToCandidates.set(
      manual.id,
      quality.map((m) => m.candidateId)
    );
    const summaryClassification = summarizeManualClassification(matchingCandidates, visibleIds);
    const best = matchingCandidates[0] ?? null;
    const missReasons =
      summaryClassification === "MISSED" || summaryClassification === "DETECTED_BUT_NOT_VISIBLE"
        ? explainMiss(manual, allCandidates, visibleIds)
        : [];

    manualReports.push({
      id: manual.id,
      type: manual.type,
      manualRange: { lower: manual.zoneLower, upper: manual.zoneUpper },
      summaryClassification,
      bestMatchCandidateId: best?.candidateId ?? null,
      bestMatchSource: best?.sourceFamily ?? null,
      bestIou: best?.iou ?? 0,
      bestCenterDistanceAtr: best?.centerDistanceAtr ?? null,
      bestWidthRatio: best?.widthRatio ?? null,
      matchingCandidates,
      matchCardinality:
        quality.length === 0 ? "none" : quality.length === 1 ? "one" : "one-to-many",
      missReasons,
      ...(manual.id === "D1"
        ? { d1Special: buildD1Special(manual, matchingCandidates) }
        : {}),
    });
  }

  const candidateToManuals = new Map<string, string[]>();
  for (const [manualId, cids] of manualToCandidates) {
    for (const cid of cids) {
      const list = candidateToManuals.get(cid) ?? [];
      list.push(manualId);
      candidateToManuals.set(cid, list);
    }
  }

  const extraCandidates: Phase6aExtraCandidateReport[] = [];
  for (const c of allCandidates) {
    const linkedManualIds: string[] = [];
    for (const manual of BTCUSDT_4H_PHASE_6A_MANUAL_ZONES) {
      const cls = classifyManualCandidatePair(
        manual.type,
        c.type,
        manualZoneInterval(manual),
        candidateInterval(c)
      );
      if (cls !== "NO_MATCH") {
        linkedManualIds.push(manual.id);
      }
    }
    if (linkedManualIds.length === 0) {
      extraCandidates.push({
        candidateId: c.candidateId,
        type: c.type,
        sourceFamily: c.sourceFamily,
        zoneLower: c.zoneLower,
        zoneUpper: c.zoneUpper,
        lifecycleState: c.lifecycleState,
        classification: "EXTRA",
        linkedManualIds: [],
        manyToOne: false,
      });
    }
  }

  const detectedButNotVisible: Phase6aAuditReport["detectedButNotVisible"] = [];
  for (const m of manualReports) {
    for (const row of m.matchingCandidates) {
      if (
        (row.pairClassification === "MATCH" || row.pairClassification === "PARTIAL_MATCH") &&
        !row.visibleOnChart
      ) {
        detectedButNotVisible.push({
          manualId: m.id,
          candidateId: row.candidateId,
          sourceFamily: row.sourceFamily,
          iou: row.iou,
        });
      }
    }
  }

  const oneToMany = manualReports
    .filter((m) => m.matchCardinality === "one-to-many")
    .map((m) => ({
      manualId: m.id,
      candidateIds: m.matchingCandidates
        .filter((x) => x.pairClassification !== "NO_MATCH")
        .map((x) => x.candidateId),
    }));

  const manyToOne = [...candidateToManuals.entries()]
    .filter(([, mids]) => mids.length > 1)
    .map(([candidateId, manualIds]) => ({
      candidateId,
      manualIds: [...new Set(manualIds)].sort(),
    }));

  const totalManual = BTCUSDT_4H_PHASE_6A_MANUAL_ZONES.length;
  const matchedManual = manualReports.filter((m) => m.summaryClassification !== "MISSED").length;
  const strongManual = manualReports.filter((m) => m.summaryClassification === "MATCH").length;
  const missedManual = manualReports.filter((m) => m.summaryClassification === "MISSED").length;

  const referenceAlignment: Phase6aReferenceAlignmentMetrics = {
    manualReferenceCoverage: matchedManual / totalManual,
    strongMatchRate: strongManual / totalManual,
    partialInclusiveMatchRate: matchedManual / totalManual,
    missRate: missedManual / totalManual,
    extraCandidateRate:
      allCandidates.length > 0 ? extraCandidates.length / allCandidates.length : 0,
  };

  const sourceAnalysis = {
    PIVOT_STRUCTURE: { matchCount: 0, partialCount: 0, manualIds: [] as string[] },
    IMPULSE_ORIGIN: { matchCount: 0, partialCount: 0, manualIds: [] as string[] },
  };
  for (const m of manualReports) {
    for (const row of m.matchingCandidates) {
      const bucket = sourceAnalysis[row.sourceFamily];
      if (row.pairClassification === "MATCH") {
        bucket.matchCount++;
        if (!bucket.manualIds.includes(m.id)) {
          bucket.manualIds.push(m.id);
        }
      } else if (row.pairClassification === "PARTIAL_MATCH") {
        bucket.partialCount++;
        if (!bucket.manualIds.includes(m.id)) {
          bucket.manualIds.push(m.id);
        }
      }
    }
  }

  return {
    schemaVersion: OR_SD_PHASE_6A_SCHEMA,
    symbol,
    timeframeId,
    generatedAtUtc: new Date().toISOString(),
    candleCount: candles.length,
    firstCandleUtc: candles[0] ? candleIso(candles[0]) : null,
    lastCandleUtc: candles.length ? candleIso(candles[candles.length - 1]!) : null,
    evaluationAtr: atr,
    manualZones: manualReports,
    extraCandidates,
    referenceAlignment,
    sourceAnalysis,
    detectedButNotVisible,
    ambiguity: { oneToMany, manyToOne },
    productionCandidateCount: allCandidates.length,
    visibleCandidateCount: visible.length,
  };
}

/** Sanity: audit uses same detector entry as production chart path. */
export function phase6aUsesProductionDetectorPath(candles: readonly Candle[]): boolean {
  const direct = detectSupplyDemandCandidates("BTCUSDT", "4H", candles);
  const wrapped = buildSupplyDemandCandidatesForTimeframe("BTCUSDT", "4H", candles);
  return direct.length === wrapped.length;
}
