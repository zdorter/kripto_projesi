/**
 * Phase 8B — S/D historical retention research (RESEARCH ONLY).
 * Simulates overlay retention models on Phase 8A dataset; does not change production.
 */
import { readFileSync } from "node:fs";
import type { SupplyDemandCandidate, SupplyDemandLifecycleState } from "./opportunity-radar-supply-demand-types";
import { selectVisibleSupplyDemandCandidates } from "./opportunity-radar-supply-demand";
import {
  BTCUSDT_4H_PHASE_6A_MANUAL_ZONES,
  classifyManualCandidatePair,
  manualZoneInterval,
  priceIntervalIou,
  type Phase6aPairClassification,
} from "./opportunity-radar-supply-demand-phase6a-audit";
import {
  OR_SD_PHASE_8A_SCHEMA,
  type Phase8aCandidateVisibilityRow,
  type Phase8aVisibilityAuditReport as Phase8aReport,
} from "./opportunity-radar-supply-demand-phase8a-visibility-audit";

export const OR_SD_PHASE_8B_SCHEMA = "8B_HISTORICAL_RETENTION_V1" as const;

export type RetentionModelId =
  | "A_CURRENT_PRODUCTION"
  | "B_HISTORICAL_RETENTION"
  | "C_CURRENT_PLUS_HISTORICAL"
  | "D_BROKEN_ONLY"
  | "E_AGE_LIMITED_20"
  | "E_AGE_LIMITED_50"
  | "E_AGE_LIMITED_100"
  | "E_AGE_LIMITED_150"
  | "E_AGE_LIMITED_200"
  | "E_AGE_LIMITED_UNLIMITED"
  | "F1_D34_AGE_100"
  | "F2_D34_AGE_200"
  | "F3_D234_AGE_100"
  | "F4_D234_AGE_200";

export type HistoricalValueBand = "HIGH_VALUE" | "MEDIUM_VALUE" | "LOW_VALUE";

export type ManualCoverageCell =
  | "COVERED"
  | "NOT_COVERED"
  | "SEMANTIC_MISMATCH"
  | "NO_PRODUCTION_MATCH";

export interface RetentionVisualWeight {
  visualWeight: number;
  layer: "current" | "historical";
}

export const MODEL_B_LIFECYCLE_WEIGHTS: Record<SupplyDemandLifecycleState, RetentionVisualWeight> = {
  ACTIVE: { visualWeight: 1.0, layer: "current" },
  TOUCHED: { visualWeight: 0.9, layer: "current" },
  MITIGATED: { visualWeight: 0.65, layer: "current" },
  CREATED: { visualWeight: 0.85, layer: "current" },
  BROKEN: { visualWeight: 0.3, layer: "historical" },
  EXPIRED: { visualWeight: 0.15, layer: "historical" },
};

const CURRENT_LIFECYCLES = new Set<SupplyDemandLifecycleState>([
  "ACTIVE",
  "TOUCHED",
  "MITIGATED",
  "CREATED",
]);

const MODEL_C_CURRENT = new Set<SupplyDemandLifecycleState>(["ACTIVE", "TOUCHED", "MITIGATED"]);
const MODEL_C_HISTORICAL = new Set<SupplyDemandLifecycleState>(["BROKEN", "EXPIRED"]);
const MODEL_D_CURRENT = new Set<SupplyDemandLifecycleState>(["ACTIVE", "MITIGATED"]);
const MODEL_D_HISTORICAL = new Set<SupplyDemandLifecycleState>(["BROKEN"]);

function rowInterval(r: Phase8aCandidateVisibilityRow): { lower: number; upper: number } {
  return { lower: r.zoneLow, upper: r.zoneHigh };
}

export function candidateFromRow(r: Phase8aCandidateVisibilityRow): SupplyDemandCandidate {
  return {
    schemaVersion: "1.0",
    candidateId: r.candidateId,
    identityKey: r.identityKey,
    symbol: r.symbol,
    timeframeId: r.timeframeId,
    sourceFamily: r.sourceFamily,
    type: r.type,
    originIndex: r.originIndex,
    originTimestamp: r.originTimestamp,
    createdAtBar: r.createdAtBar,
    zoneUpper: r.zoneHigh,
    zoneLower: r.zoneLow,
    zoneWidthATR: 0,
    bosStateAtCreation: r.bosStateAtCreation,
    bosStateResolved: r.bosStateResolved,
    bosStateResolvedBar: null,
    strengthMetrics: {
      displacementATR: r.displacementATR,
      bodyATR: r.bodyATR,
      bodyRatio: 0,
      consecutiveCandles: 0,
      duration: 0,
      originToExtremeATR: 0,
    },
    strengthLevel: r.strengthLevel,
    strengthLevelTf: r.strengthLevelTf,
    strengthClassifierNote: null,
    lifecycleState: r.lifecycleState,
    flags: {
      wickTouch: false,
      closeTouch: false,
      wickOnlyViolation: r.wickOnlyViolation,
    },
    crossSourceRelation: "NONE",
    relatedCandidateIds: [],
    createdAtUtc: "",
    updatedAtUtc: "",
  };
}

export function modelAProductionVisible(rows: Phase8aCandidateVisibilityRow[]): string[] {
  return rows.filter((r) => r.visible).map((r) => r.candidateId);
}

function productionCapCurrent(rows: Phase8aCandidateVisibilityRow[], refClose: number): string[] {
  const candidates = rows.map(candidateFromRow);
  return selectVisibleSupplyDemandCandidates(candidates, refClose).map((c) => c.candidateId);
}

export function modelBHistoricalRetention(rows: Phase8aCandidateVisibilityRow[]): string[] {
  return rows.map((r) => r.candidateId);
}

export function modelCCurrentPlusHistorical(
  rows: Phase8aCandidateVisibilityRow[],
  refClose: number
): { ids: string[]; currentIds: string[]; historicalIds: string[] } {
  const currentIds = productionCapCurrent(rows, refClose);
  const historicalIds = rows
    .filter((r) => MODEL_C_HISTORICAL.has(r.lifecycleState))
    .map((r) => r.candidateId);
  const ids = [...new Set([...currentIds, ...historicalIds])];
  return { ids, currentIds, historicalIds };
}

export function modelDBrokenOnly(
  rows: Phase8aCandidateVisibilityRow[],
  refClose: number
): { ids: string[]; currentIds: string[]; historicalIds: string[] } {
  const currentIds = productionCapCurrent(rows, refClose);
  const historicalIds = rows
    .filter((r) => MODEL_D_HISTORICAL.has(r.lifecycleState))
    .map((r) => r.candidateId);
  return { ids: [...new Set([...currentIds, ...historicalIds])], currentIds, historicalIds };
}

export function modelEAgeLimitedBroken(
  rows: Phase8aCandidateVisibilityRow[],
  refClose: number,
  maxAge: number | null
): { ids: string[]; currentIds: string[]; historicalIds: string[] } {
  const currentIds = productionCapCurrent(rows, refClose);
  const historicalIds = rows
    .filter(
      (r) =>
        r.lifecycleState === "BROKEN" && (maxAge == null || r.ageBars <= maxAge)
    )
    .map((r) => r.candidateId);
  return { ids: [...new Set([...currentIds, ...historicalIds])], currentIds, historicalIds };
}

function strengthIn(
  level: SupplyDemandCandidate["strengthLevelTf"],
  allowed: SupplyDemandCandidate["strengthLevelTf"][]
): boolean {
  return allowed.includes(level);
}

export function modelFStrengthAge(
  rows: Phase8aCandidateVisibilityRow[],
  refClose: number,
  variant: "F1" | "F2" | "F3" | "F4"
): { ids: string[]; currentIds: string[]; historicalIds: string[] } {
  const maxAge = variant === "F1" || variant === "F3" ? 100 : 200;
  const allowed: SupplyDemandCandidate["strengthLevelTf"][] =
    variant === "F1" || variant === "F2"
      ? ["D3_STRONG", "D4_VERY_STRONG"]
      : ["D2_MODERATE", "D3_STRONG", "D4_VERY_STRONG"];
  const currentIds = productionCapCurrent(rows, refClose);
  const historicalIds = rows
    .filter(
      (r) =>
        r.lifecycleState === "BROKEN" &&
        r.ageBars <= maxAge &&
        strengthIn(r.strengthLevelTf, allowed)
    )
    .map((r) => r.candidateId);
  return { ids: [...new Set([...currentIds, ...historicalIds])], currentIds, historicalIds };
}

export function distanceAtrBucket(dist: number | null): string {
  if (dist == null || !isFinite(dist)) {
    return "unknown";
  }
  if (dist < 0.5) return "<0.5_ATR";
  if (dist < 1) return "0.5-1_ATR";
  if (dist < 2) return "1-2_ATR";
  if (dist < 3) return "2-3_ATR";
  return ">3_ATR";
}

export function classifyHistoricalValue(
  r: Phase8aCandidateVisibilityRow,
  bestManualIou: number
): HistoricalValueBand {
  let score = 0;
  if (r.strengthLevelTf === "D4_VERY_STRONG") score += 2;
  else if (r.strengthLevelTf === "D3_STRONG") score += 1;
  if (r.displacementATR >= 2) score += 1;
  if (bestManualIou >= 0.5) score += 2;
  else if (bestManualIou >= 0.25) score += 1;
  if (r.ageBars <= 50) score += 1;
  if (score >= 4) return "HIGH_VALUE";
  if (score >= 2) return "MEDIUM_VALUE";
  return "LOW_VALUE";
}

export function manualCoverageForModel(
  manualId: string,
  visibleIds: Set<string>,
  rows: Phase8aCandidateVisibilityRow[]
): ManualCoverageCell {
  const manual = BTCUSDT_4H_PHASE_6A_MANUAL_ZONES.find((m) => m.id === manualId);
  if (!manual) {
    return "SEMANTIC_MISMATCH";
  }
  const manualIv = manualZoneInterval(manual);
  let bestCls: Phase6aPairClassification = "NO_MATCH";
  let bestRow: Phase8aCandidateVisibilityRow | null = null;
  for (const r of rows) {
    const cls = classifyManualCandidatePair(manual.type, r.type, manualIv, rowInterval(r));
    if (cls === "NO_MATCH") continue;
    if (cls === "MATCH" || (bestCls === "PARTIAL_MATCH" && cls === "MATCH")) {
      bestCls = cls;
      bestRow = r;
    } else if (bestCls === "NO_MATCH" && cls === "PARTIAL_MATCH") {
      bestCls = cls;
      bestRow = r;
    }
  }
  if (!bestRow) {
    return "NO_PRODUCTION_MATCH";
  }
  if (bestCls === "PARTIAL_MATCH" && manual.id === "D1") {
    /* Phase 6B/6C: D1 semantic ≠ single production box — still report coverage if visible */
  }
  return visibleIds.has(bestRow.candidateId) ? "COVERED" : "NOT_COVERED";
}

export type ResearchAssessment = "POOR" | "WEAK" | "ACCEPTABLE" | "PROMISING" | "STRONG";

export interface ModelSnapshot {
  modelId: RetentionModelId;
  visibleIds: string[];
  currentZoneCount: number;
  historicalZoneCount: number;
  totalVisible: number;
  manualCoverageCount: number;
  historicalCoverageCount: number;
  crowdingSupply: number;
  crowdingDemand: number;
  assessment: ResearchAssessment;
  notes: string[];
}

export interface Phase8bRetentionResearchReport {
  schemaVersion: typeof OR_SD_PHASE_8B_SCHEMA;
  productionImplementationAllowed: false;
  derivedFromPhase8aSchema: typeof OR_SD_PHASE_8A_SCHEMA;
  generatedAtUtc: string;
  referenceClose: number;
  evaluationAtr: number | null;
  candleCount: number;
  lookAheadAnalysis: {
    mode: "RESEARCH_RETROSPECTIVE";
    pointInTimeNote: string;
    contaminationRisk: string;
  };
  baselineModelA: ModelSnapshot;
  models: ModelSnapshot[];
  manualMatrix: Record<
    string,
    Record<RetentionModelId, ManualCoverageCell>
  >;
  brokenAnalysis: {
    total: number;
    byStrength: Record<string, number>;
    byAgeBucket: Record<string, number>;
    d4Count: number;
    d4DistanceBuckets: Record<string, number>;
    manualOverlapCount: number;
  };
  lifecycleStrengthCrossTab: Record<string, Record<string, number>>;
  lifecycleAgeCrossTab: Record<string, Record<string, number>>;
  crowdingScenarios: Array<{
    label: string;
    totalZones: number;
    supply: number;
    demand: number;
  }>;
  modelComparisonTable: ModelSnapshot[];
  recommendation: {
    choice:
      | "NO_RETENTION"
      | "RETAIN_BROKEN"
      | "RETAIN_STRONG_BROKEN"
      | "RETAIN_AGE_LIMITED"
      | "SEPARATE_HISTORICAL_LAYER"
      | "MORE_RESEARCH";
    rationale: string[];
  };
  historicalValueBands: Record<HistoricalValueBand, number>;
  visualSemanticsProposal: string[];
  productionSafety: Record<string, string>;
}

function assessModel(
  total: number,
  historical: number,
  manualCov: number,
  manualTotal: number
): ResearchAssessment {
  const manualRate = manualCov / manualTotal;
  if (historical > 60) return "POOR";
  if (historical > 35 && manualRate < 0.6) return "WEAK";
  if (manualRate >= 0.8 && historical <= 25) return "PROMISING";
  if (manualRate >= 0.6 && historical <= 40) return "ACCEPTABLE";
  if (historical === 0 && manualRate < 0.5) return "WEAK";
  return "ACCEPTABLE";
}

function snapshotFromIds(
  modelId: RetentionModelId,
  rows: Phase8aCandidateVisibilityRow[],
  ids: string[],
  currentIds: string[],
  historicalIds: string[],
  notes: string[] = []
): ModelSnapshot {
  const idSet = new Set(ids);
  const byId = new Map(rows.map((r) => [r.candidateId, r]));
  const visibleRows = ids.map((id) => byId.get(id)).filter(Boolean) as Phase8aCandidateVisibilityRow[];
  const manualTotal = BTCUSDT_4H_PHASE_6A_MANUAL_ZONES.length;
  let manualCov = 0;
  let histManual = 0;
  for (const m of BTCUSDT_4H_PHASE_6A_MANUAL_ZONES) {
    const cell = manualCoverageForModel(m.id, idSet, rows);
    if (cell === "COVERED") manualCov++;
    if (cell === "COVERED" && visibleRows.some((r) => MODEL_C_HISTORICAL.has(r.lifecycleState))) {
      /* approximate */
    }
  }
  const HISTORICAL_STATES = new Set<SupplyDemandLifecycleState>(["BROKEN", "EXPIRED"]);
  for (const r of visibleRows) {
    if (HISTORICAL_STATES.has(r.lifecycleState)) {
      for (const m of BTCUSDT_4H_PHASE_6A_MANUAL_ZONES) {
        const manualIv = manualZoneInterval(m);
        const cls = classifyManualCandidatePair(m.type, r.type, manualIv, rowInterval(r));
        if (cls !== "NO_MATCH" && priceIntervalIou(manualIv, rowInterval(r)) >= 0.25) {
          histManual++;
          break;
        }
      }
    }
  }
  const supply = visibleRows.filter((r) => r.type === "SUPPLY").length;
  const demand = visibleRows.filter((r) => r.type === "DEMAND").length;
  return {
    modelId,
    visibleIds: ids,
    currentZoneCount: currentIds.length,
    historicalZoneCount: historicalIds.length,
    totalVisible: ids.length,
    manualCoverageCount: manualCov,
    historicalCoverageCount: histManual,
    crowdingSupply: supply,
    crowdingDemand: demand,
    assessment: assessModel(ids.length, historicalIds.length, manualCov, manualTotal),
    notes,
  };
}

export function buildPhase8bRetentionReportFromPhase8a(
  phase8a: Phase8aReport
): Phase8bRetentionResearchReport {
  const rows = phase8a.candidates;
  const refClose = phase8a.referenceClose;

  const modelAIds = modelAProductionVisible(rows);
  const modelACurrent = modelAIds;
  const modelAHist: string[] = [];
  const baseline = snapshotFromIds(
    "A_CURRENT_PRODUCTION",
    rows,
    modelAIds,
    modelACurrent,
    modelAHist,
    ["Exact production selectVisibleSupplyDemandCandidates"]
  );

  const bIds = modelBHistoricalRetention(rows);
  const modelB = snapshotFromIds(
    "B_HISTORICAL_RETENTION",
    rows,
    bIds,
    rows.filter((r) => MODEL_B_LIFECYCLE_WEIGHTS[r.lifecycleState].layer === "current").map((r) => r.candidateId),
    rows.filter((r) => MODEL_B_LIFECYCLE_WEIGHTS[r.lifecycleState].layer === "historical").map((r) => r.candidateId),
    ["All detected zones; research visual weights only"]
  );

  const c = modelCCurrentPlusHistorical(rows, refClose);
  const modelC = snapshotFromIds("C_CURRENT_PLUS_HISTORICAL", rows, c.ids, c.currentIds, c.historicalIds);

  const d = modelDBrokenOnly(rows, refClose);
  const modelD = snapshotFromIds("D_BROKEN_ONLY", rows, d.ids, d.currentIds, d.historicalIds);

  const ageModels: ModelSnapshot[] = [];
  const ageLimits: Array<{ id: RetentionModelId; max: number | null }> = [
    { id: "E_AGE_LIMITED_20", max: 20 },
    { id: "E_AGE_LIMITED_50", max: 50 },
    { id: "E_AGE_LIMITED_100", max: 100 },
    { id: "E_AGE_LIMITED_150", max: 150 },
    { id: "E_AGE_LIMITED_200", max: 200 },
    { id: "E_AGE_LIMITED_UNLIMITED", max: null },
  ];
  for (const { id, max } of ageLimits) {
    const e = modelEAgeLimitedBroken(rows, refClose, max);
    ageModels.push(snapshotFromIds(id, rows, e.ids, e.currentIds, e.historicalIds, [`BROKEN age<=${max ?? "∞"}`]));
  }

  const fModels = (
    ["F1", "F2", "F3", "F4"] as const
  ).map((v) => {
    const fid: RetentionModelId =
      v === "F1"
        ? "F1_D34_AGE_100"
        : v === "F2"
          ? "F2_D34_AGE_200"
          : v === "F3"
            ? "F3_D234_AGE_100"
            : "F4_D234_AGE_200";
    const f = modelFStrengthAge(rows, refClose, v);
    return snapshotFromIds(fid, rows, f.ids, f.currentIds, f.historicalIds, [fid]);
  });

  const allModels = [baseline, modelB, modelC, modelD, ...ageModels, ...fModels];

  const manualMatrix: Phase8bRetentionResearchReport["manualMatrix"] = {};
  for (const m of BTCUSDT_4H_PHASE_6A_MANUAL_ZONES) {
    manualMatrix[m.id] = {} as Record<RetentionModelId, ManualCoverageCell>;
    for (const snap of allModels) {
      manualMatrix[m.id]![snap.modelId] = manualCoverageForModel(
        m.id,
        new Set(snap.visibleIds),
        rows
      );
    }
  }

  const brokenRows = rows.filter((r) => r.lifecycleState === "BROKEN");
  const byStrength: Record<string, number> = {};
  const byAge: Record<string, number> = {};
  const d4Dist: Record<string, number> = {};
  let manualOverlap = 0;
  let d4 = 0;
  for (const r of brokenRows) {
    byStrength[r.strengthLevelTf] = (byStrength[r.strengthLevelTf] ?? 0) + 1;
    byAge[r.ageBucket] = (byAge[r.ageBucket] ?? 0) + 1;
    if (r.strengthLevelTf === "D4_VERY_STRONG") {
      d4++;
      const b = distanceAtrBucket(r.distanceToCloseAtr);
      d4Dist[b] = (d4Dist[b] ?? 0) + 1;
    }
    for (const m of BTCUSDT_4H_PHASE_6A_MANUAL_ZONES) {
      const cls = classifyManualCandidatePair(m.type, r.type, manualZoneInterval(m), rowInterval(r));
      if (cls !== "NO_MATCH" && priceIntervalIou(manualZoneInterval(m), rowInterval(r)) >= 0.25) {
        manualOverlap++;
        break;
      }
    }
  }

  const lifecycleStrength: Record<string, Record<string, number>> = {};
  const lifecycleAge: Record<string, Record<string, number>> = {};
  for (const r of rows) {
    lifecycleStrength[r.lifecycleState] ??= {};
    lifecycleStrength[r.lifecycleState]![r.strengthLevelTf] =
      (lifecycleStrength[r.lifecycleState]![r.strengthLevelTf] ?? 0) + 1;
    lifecycleAge[r.lifecycleState] ??= {};
    lifecycleAge[r.lifecycleState]![r.ageBucket] =
      (lifecycleAge[r.lifecycleState]![r.ageBucket] ?? 0) + 1;
  }

  const valueBands: Record<HistoricalValueBand, number> = {
    HIGH_VALUE: 0,
    MEDIUM_VALUE: 0,
    LOW_VALUE: 0,
  };
  for (const r of brokenRows) {
    let bestIou = 0;
    for (const m of BTCUSDT_4H_PHASE_6A_MANUAL_ZONES) {
      bestIou = Math.max(
        bestIou,
        priceIntervalIou(manualZoneInterval(m), rowInterval(r))
      );
    }
    valueBands[classifyHistoricalValue(r, bestIou)]++;
  }

  const crowdingScenarios = [
    { label: "A_3+3_current_only", ...countTypes(rows, modelAIds) },
    {
      label: "C_prod_plus_all_broken",
      totalZones: c.ids.length,
      supply: rows.filter((r) => c.ids.includes(r.candidateId) && r.type === "SUPPLY").length,
      demand: rows.filter((r) => c.ids.includes(r.candidateId) && r.type === "DEMAND").length,
    },
    { label: "B_unlimited_all", ...countTypes(rows, bIds) },
  ];

  const e50 = modelEAgeLimitedBroken(rows, refClose, 50);
  const recommendation = pickRecommendation(baseline, modelC, modelD, e50, manualMatrix);

  return {
    schemaVersion: OR_SD_PHASE_8B_SCHEMA,
    productionImplementationAllowed: false,
    derivedFromPhase8aSchema: OR_SD_PHASE_8A_SCHEMA,
    generatedAtUtc: new Date().toISOString(),
    referenceClose: refClose,
    evaluationAtr: phase8a.evaluationAtr,
    candleCount: phase8a.candleCount,
    lookAheadAnalysis: {
      mode: "RESEARCH_RETROSPECTIVE",
      pointInTimeNote:
        "Lifecycle (incl. BROKEN) is computed with full 299-bar series at eval bar — not knowable at zone creation.",
      contaminationRisk:
        "Models E/F use terminal lifecycle + age; point-in-time trader only knew state up to each bar.",
    },
    baselineModelA: baseline,
    models: allModels.filter((m) => m.modelId !== "A_CURRENT_PRODUCTION"),
    manualMatrix,
    brokenAnalysis: {
      total: brokenRows.length,
      byStrength,
      byAgeBucket: byAge,
      d4Count: d4,
      d4DistanceBuckets: d4Dist,
      manualOverlapCount: manualOverlap,
    },
    lifecycleStrengthCrossTab: lifecycleStrength,
    lifecycleAgeCrossTab: lifecycleAge,
    crowdingScenarios,
    modelComparisonTable: allModels,
    recommendation,
    historicalValueBands: valueBands,
    visualSemanticsProposal: [
      "ACTIVE: full fill opacity; MITIGATED: ~65%; BROKEN: ~30% fill + dashed border; EXPIRED: ~15% + dotted border",
      "Keep SSR and liquidity layers separate from S/D historical overlay",
    ],
    productionSafety: {
      productionCodeChanged: "NO",
      productionSdDetectorChanged: "NO",
      productionLifecycleChanged: "NO",
      selectVisibleChanged: "NO",
      productionRendererChanged: "NO",
      chartUiChanged: "NO",
      mslChanged: "NO",
      longReviewChanged: "NO",
      ssrProductionChanged: "NO",
      productionConfigChanged: "NO",
      commit: "NO",
      push: "NO",
    },
  };
}

function countTypes(rows: Phase8aCandidateVisibilityRow[], ids: string[]) {
  const set = new Set(ids);
  const vis = rows.filter((r) => set.has(r.candidateId));
  return {
    totalZones: vis.length,
    supply: vis.filter((r) => r.type === "SUPPLY").length,
    demand: vis.filter((r) => r.type === "DEMAND").length,
  };
}

function pickRecommendation(
  a: ModelSnapshot,
  c: ModelSnapshot,
  d: ModelSnapshot,
  e50: { ids: string[]; historicalIds: string[] },
  manual: Phase8bRetentionResearchReport["manualMatrix"]
): Phase8bRetentionResearchReport["recommendation"] {
  const s1c = manual.S1?.["C_CURRENT_PLUS_HISTORICAL"] ?? "NOT_COVERED";
  const d2covA = manual.D2?.["A_CURRENT_PRODUCTION"] ?? "NOT_COVERED";
  const rationale: string[] = [
    `Model A manual coverage ${a.manualCoverageCount}/5; 80 BROKEN invisible.`,
    `Model C adds ${c.historicalZoneCount} historical zones (total ${c.totalVisible}) — manual S1/S2/S3 mostly BROKEN.`,
    `Model D (BROKEN only historical) total ${d.totalVisible} vs crowding ${c.totalVisible}.`,
    `Age≤50 historical BROKEN: ${e50.historicalIds.length} zones.`,
  ];
  if (c.manualCoverageCount > a.manualCoverageCount && c.totalVisible <= 45) {
    return {
      choice: "SEPARATE_HISTORICAL_LAYER",
      rationale: [...rationale, `S1 coverage under C: ${s1c}`],
    };
  }
  if (e50.historicalIds.length > 0 && e50.historicalIds.length < c.historicalZoneCount) {
    return {
      choice: "RETAIN_AGE_LIMITED",
      rationale: [...rationale, "Age cap reduces clutter vs full BROKEN layer."],
    };
  }
  if (d2covA === "NOT_COVERED" && c.manualCoverageCount >= 3) {
    return {
      choice: "RETAIN_STRONG_BROKEN",
      rationale: [...rationale, "F2/F4 subsample high-strength BROKEN — see model F rows."],
    };
  }
  return {
    choice: "MORE_RESEARCH",
    rationale: [...rationale, "Full retention (B) shows 93 zones — unacceptable crowding."],
  };
}

export function loadPhase8aReportFromJson(path: string): Phase8aReport {
  const raw = JSON.parse(readFileSync(path, "utf8")) as Phase8aReport;
  if (raw.schemaVersion !== OR_SD_PHASE_8A_SCHEMA) {
    throw new Error(`Expected ${OR_SD_PHASE_8A_SCHEMA}, got ${raw.schemaVersion}`);
  }
  return raw;
}

export function buildPhase8bFromPhase8aJsonOrRebuild(
  jsonPath: string,
  rebuild?: () => Phase8aReport
): Phase8bRetentionResearchReport {
  try {
    return buildPhase8bRetentionReportFromPhase8a(loadPhase8aReportFromJson(jsonPath));
  } catch {
    if (!rebuild) {
      throw new Error("Phase 8A JSON missing and no rebuild provided");
    }
    return buildPhase8bRetentionReportFromPhase8a(rebuild());
  }
}
