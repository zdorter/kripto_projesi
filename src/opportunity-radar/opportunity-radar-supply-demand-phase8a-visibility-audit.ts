/**
 * Phase 8A — S/D historical visibility audit (RESEARCH ONLY).
 * Does not modify production detection, lifecycle, or chart behavior.
 */
import type { Candle } from "../wave/types";
import { closedEvaluationBarIndex } from "./opportunity-radar-config";
import { detectSupplyDemandCandidates } from "./opportunity-radar-supply-demand-detector";
import { selectVisibleSupplyDemandCandidates } from "./opportunity-radar-supply-demand";
import { OPPORTUNITY_RADAR_SD_V1 } from "./opportunity-radar-supply-demand-config";
import type { SupplyDemandCandidate, SupplyDemandLifecycleState } from "./opportunity-radar-supply-demand-types";
import {
  buildBtcUsdt4hPhase6aAuditReport,
  evaluationAtr,
  type Phase6aAuditReport,
} from "./opportunity-radar-supply-demand-phase6a-audit";

export const OR_SD_PHASE_8A_SCHEMA = "8A_VISIBILITY_AUDIT_V1" as const;
export const PHASE_8A_BTCUSDT_4H_CLOSED_BARS = 299 as const;

const LIFECYCLE_DISPLAY_PRIORITY: Record<SupplyDemandLifecycleState, number> = {
  ACTIVE: 0,
  TOUCHED: 1,
  MITIGATED: 2,
  CREATED: 3,
  EXPIRED: 4,
  BROKEN: 5,
};

const STRENGTH_PRIORITY: Record<SupplyDemandCandidate["strengthLevelTf"], number> = {
  D4_VERY_STRONG: 0,
  D3_STRONG: 1,
  D2_MODERATE: 2,
  D1_WEAK: 3,
};

export type Phase8aNotVisibleReason =
  | "visible"
  | "lifecycle_broken"
  | "lifecycle_expired"
  | "max_visible_rank_cap"
  | "unexpected_not_in_visible_set";

export interface Phase8aCandidateVisibilityRow {
  stableId: string;
  candidateId: string;
  identityKey: string;
  symbol: "BTCUSDT";
  timeframeId: "4H";
  type: SupplyDemandCandidate["type"];
  sourceFamily: SupplyDemandCandidate["sourceFamily"];
  originIndex: number;
  originTimestamp: string;
  createdAtBar: number;
  zoneLow: number;
  zoneHigh: number;
  strengthLevel: SupplyDemandCandidate["strengthLevel"];
  strengthLevelTf: SupplyDemandCandidate["strengthLevelTf"];
  displacementATR: number;
  bodyATR: number;
  bosStateAtCreation: SupplyDemandCandidate["bosStateAtCreation"];
  bosStateResolved: SupplyDemandCandidate["bosStateResolved"];
  lifecycleState: SupplyDemandLifecycleState;
  wickOnlyViolation: boolean;
  currentClose: number;
  distanceToCloseAbs: number;
  distanceToCloseAtr: number | null;
  ageBars: number;
  ageBucket: string;
  detected: true;
  visible: boolean;
  visibilityRankSameType: number | null;
  maxVisibleForType: number;
  notVisiblePrimaryReason: Phase8aNotVisibleReason;
  notVisibleDetail: string[];
}

/** Mirrors production `selectVisibleSupplyDemandCandidates` sort (research duplicate). */
export function sortCandidatesForVisibility(
  a: SupplyDemandCandidate,
  b: SupplyDemandCandidate,
  referenceClose?: number
): number {
  const lp =
    LIFECYCLE_DISPLAY_PRIORITY[a.lifecycleState] - LIFECYCLE_DISPLAY_PRIORITY[b.lifecycleState];
  if (lp !== 0) {
    return lp;
  }
  const sp = STRENGTH_PRIORITY[a.strengthLevelTf] - STRENGTH_PRIORITY[b.strengthLevelTf];
  if (sp !== 0) {
    return sp;
  }
  if (b.createdAtBar !== a.createdAtBar) {
    return b.createdAtBar - a.createdAtBar;
  }
  if (referenceClose != null) {
    const midA = (a.zoneUpper + a.zoneLower) / 2;
    const midB = (b.zoneUpper + b.zoneLower) / 2;
    return Math.abs(midA - referenceClose) - Math.abs(midB - referenceClose);
  }
  return 0;
}

export function explainChartVisibility(
  candidate: SupplyDemandCandidate,
  all: readonly SupplyDemandCandidate[],
  referenceClose: number | undefined,
  visibleIds: Set<string>
): {
  visible: boolean;
  rankSameType: number | null;
  maxForType: number;
  primary: Phase8aNotVisibleReason;
  detail: string[];
} {
  const maxForType =
    candidate.type === "DEMAND"
      ? OPPORTUNITY_RADAR_SD_V1.maxVisibleDemandZones
      : OPPORTUNITY_RADAR_SD_V1.maxVisibleSupplyZones;

  if (candidate.lifecycleState === "BROKEN") {
    return {
      visible: false,
      rankSameType: null,
      maxForType,
      primary: "lifecycle_broken",
      detail: ["filtered_before_ranking:in_selectVisible_BROKEN_excluded"],
    };
  }
  if (candidate.lifecycleState === "EXPIRED") {
    return {
      visible: false,
      rankSameType: null,
      maxForType,
      primary: "lifecycle_expired",
      detail: ["filtered_before_ranking:in_selectVisible_EXPIRED_excluded"],
    };
  }
  if (visibleIds.has(candidate.candidateId)) {
    const eligible = all.filter(
      (c) =>
        c.type === candidate.type &&
        c.lifecycleState !== "BROKEN" &&
        c.lifecycleState !== "EXPIRED"
    );
    const sorted = [...eligible].sort((a, b) => sortCandidatesForVisibility(a, b, referenceClose));
    const rank = sorted.findIndex((c) => c.candidateId === candidate.candidateId);
    return {
      visible: true,
      rankSameType: rank >= 0 ? rank + 1 : null,
      maxForType,
      primary: "visible",
      detail: [],
    };
  }

  const eligible = all.filter(
    (c) => c.type === candidate.type && c.lifecycleState !== "BROKEN" && c.lifecycleState !== "EXPIRED"
  );
  const sorted = [...eligible].sort((a, b) => sortCandidatesForVisibility(a, b, referenceClose));
  const rank = sorted.findIndex((c) => c.candidateId === candidate.candidateId);
  const rank1 = rank >= 0 ? rank + 1 : null;
  if (rank1 != null && rank1 > maxForType) {
    return {
      visible: false,
      rankSameType: rank1,
      maxForType,
      primary: "max_visible_rank_cap",
      detail: [
        `eligible_same_type_rank=${rank1}`,
        `maxVisible${candidate.type === "DEMAND" ? "Demand" : "Supply"}=${maxForType}`,
        "design:chart_overlay_cap_not_detector",
      ],
    };
  }
  return {
    visible: false,
    rankSameType: rank1,
    maxForType,
    primary: "unexpected_not_in_visible_set",
    detail: ["eligible_but_not_in_visible_set_investigate"],
  };
}

function ageBucket(ageBars: number): string {
  if (ageBars <= 20) return "0-20";
  if (ageBars <= 50) return "21-50";
  if (ageBars <= 100) return "51-100";
  if (ageBars <= 150) return "101-150";
  if (ageBars <= 200) return "151-200";
  return "201+";
}

export function sliceBtcUsdt4hPhase8aWindow(candles: readonly Candle[]): readonly Candle[] {
  if (candles.length <= PHASE_8A_BTCUSDT_4H_CLOSED_BARS) {
    return candles;
  }
  return candles.slice(-PHASE_8A_BTCUSDT_4H_CLOSED_BARS);
}

export interface Phase8aVisibilityAuditReport {
  schemaVersion: typeof OR_SD_PHASE_8A_SCHEMA;
  productionImplementationAllowed: false;
  symbol: "BTCUSDT";
  timeframeId: "4H";
  generatedAtUtc: string;
  candleCount: number;
  evaluationBarIndex: number;
  firstCandleUtc: string | null;
  lastCandleUtc: string | null;
  referenceClose: number;
  evaluationAtr: number | null;
  summary: {
    totalDetected: number;
    supplyDetected: number;
    demandDetected: number;
    visibleCount: number;
    detectedButNotVisible: number;
    byLifecycle: Record<SupplyDemandLifecycleState, number>;
    byLifecycleVisible: Partial<Record<SupplyDemandLifecycleState, number>>;
    byBosCreation: Record<string, number>;
    byBosResolved: Record<string, number>;
    byStrengthLevel: Record<string, number>;
    bySource: Record<string, number>;
  };
  maxVisibleAnalysis: {
    maxVisibleSupply: number;
    maxVisibleDemand: number;
    supply: {
      inTopN: Phase8aCandidateVisibilityRow[];
      beyondTopN: Phase8aCandidateVisibilityRow[];
      highStrengthHidden: Phase8aCandidateVisibilityRow[];
      activeButHidden: Phase8aCandidateVisibilityRow[];
    };
    demand: {
      inTopN: Phase8aCandidateVisibilityRow[];
      beyondTopN: Phase8aCandidateVisibilityRow[];
      highStrengthHidden: Phase8aCandidateVisibilityRow[];
      activeButHidden: Phase8aCandidateVisibilityRow[];
    };
    hiddenByCapOnly: number;
  };
  ageBuckets: Array<{
    bucket: string;
    total: number;
    visible: number;
    notVisible: number;
    visibilityRate: number;
  }>;
  lifecycleVisibility: Array<{
    lifecycle: SupplyDemandLifecycleState;
    count: number;
    visible: number;
    visibilityRate: number;
  }>;
  strengthVisibility: Array<{
    strengthLevelTf: SupplyDemandCandidate["strengthLevelTf"];
    count: number;
    visible: number;
    visibilityRate: number;
  }>;
  sourceVisibility: Array<{
    sourceFamily: SupplyDemandCandidate["sourceFamily"];
    count: number;
    visible: number;
    visibilityRate: number;
    lifecycle: Record<string, number>;
    strength: Record<string, number>;
    ageBuckets: Record<string, number>;
  }>;
  visibilityModels: {
    modelA_currentProduction: { visibleCount: number; ids: string[] };
    modelB_allEligibleNoCap: { visibleCount: number; ids: string[] };
  };
  candidates: Phase8aCandidateVisibilityRow[];
  detectedButNotVisible: Phase8aCandidateVisibilityRow[];
  phase6aManualAudit: Phase6aAuditReport;
  manualZoneVisibility: Array<{
    manualId: string;
    type: string;
    bestMatchCandidateId: string | null;
    visible: boolean;
    classification: string;
    lifecycle: string | null;
    strengthLevelTf: string | null;
    sourceFamily: string | null;
    ageBars: number | null;
    notVisiblePrimaryReason: Phase8aNotVisibleReason | null;
    notes: string[];
  }>;
}

function buildRows(
  candles: readonly Candle[],
  all: SupplyDemandCandidate[],
  referenceClose: number,
  visibleIds: Set<string>
): Phase8aCandidateVisibilityRow[] {
  const evalBar = closedEvaluationBarIndex(candles.length);
  const atr = evaluationAtr(candles);
  return all.map((c) => {
    const mid = (c.zoneUpper + c.zoneLower) / 2;
    const dist = Math.abs(mid - referenceClose);
    const vis = explainChartVisibility(c, all, referenceClose, visibleIds);
    return {
      stableId: c.identityKey,
      candidateId: c.candidateId,
      identityKey: c.identityKey,
      symbol: "BTCUSDT",
      timeframeId: "4H",
      type: c.type,
      sourceFamily: c.sourceFamily,
      originIndex: c.originIndex,
      originTimestamp: c.originTimestamp,
      createdAtBar: c.createdAtBar,
      zoneLow: c.zoneLower,
      zoneHigh: c.zoneUpper,
      strengthLevel: c.strengthLevel,
      strengthLevelTf: c.strengthLevelTf,
      displacementATR: c.strengthMetrics.displacementATR,
      bodyATR: c.strengthMetrics.bodyATR,
      bosStateAtCreation: c.bosStateAtCreation,
      bosStateResolved: c.bosStateResolved,
      lifecycleState: c.lifecycleState,
      wickOnlyViolation: c.flags.wickOnlyViolation,
      currentClose: referenceClose,
      distanceToCloseAbs: dist,
      distanceToCloseAtr: atr != null && atr > 0 ? dist / atr : null,
      ageBars: evalBar - c.originIndex,
      ageBucket: ageBucket(evalBar - c.originIndex),
      detected: true,
      visible: vis.visible,
      visibilityRankSameType: vis.rankSameType,
      maxVisibleForType: vis.maxForType,
      notVisiblePrimaryReason: vis.primary,
      notVisibleDetail: vis.detail,
    };
  });
}

export function buildBtcUsdt4hPhase8aVisibilityReport(
  rawCandles: readonly Candle[]
): Phase8aVisibilityAuditReport {
  const candles = sliceBtcUsdt4hPhase8aWindow(rawCandles);
  const symbol = "BTCUSDT" as const;
  const timeframeId = "4H" as const;
  const all = detectSupplyDemandCandidates(symbol, timeframeId, candles);
  const refClose = candles[candles.length - 1]!.close;
  const visible = selectVisibleSupplyDemandCandidates(all, refClose);
  const visibleIds = new Set(visible.map((c) => c.candidateId));

  const rows = buildRows(candles, all, refClose, visibleIds);
  const detectedButNotVisible = rows.filter((r) => !r.visible);

  const byLifecycle = {} as Record<SupplyDemandLifecycleState, number>;
  const byLifecycleVisible: Partial<Record<SupplyDemandLifecycleState, number>> = {};
  for (const lc of [
    "CREATED",
    "ACTIVE",
    "TOUCHED",
    "MITIGATED",
    "BROKEN",
    "EXPIRED",
  ] as const) {
    byLifecycle[lc] = rows.filter((r) => r.lifecycleState === lc).length;
    byLifecycleVisible[lc] = rows.filter((r) => r.lifecycleState === lc && r.visible).length;
  }

  const lifecycleVisibility = (
    ["CREATED", "ACTIVE", "TOUCHED", "MITIGATED", "BROKEN", "EXPIRED"] as const
  ).map((lifecycle) => {
    const count = byLifecycle[lifecycle];
    const vis = byLifecycleVisible[lifecycle] ?? 0;
    return {
      lifecycle,
      count,
      visible: vis,
      visibilityRate: count > 0 ? vis / count : 0,
    };
  });

  const bucketOrder = ["0-20", "21-50", "51-100", "101-150", "151-200", "201+"] as const;
  const ageBuckets = bucketOrder.map((bucket) => {
    const inB = rows.filter((r) => r.ageBucket === bucket);
    const vis = inB.filter((r) => r.visible).length;
    return {
      bucket,
      total: inB.length,
      visible: vis,
      notVisible: inB.length - vis,
      visibilityRate: inB.length ? vis / inB.length : 0,
    };
  });

  const strengthLevels = ["D1_WEAK", "D2_MODERATE", "D3_STRONG", "D4_VERY_STRONG"] as const;
  const strengthVisibility = strengthLevels.map((strengthLevelTf) => {
    const inS = rows.filter((r) => r.strengthLevelTf === strengthLevelTf);
    const vis = inS.filter((r) => r.visible).length;
    return {
      strengthLevelTf,
      count: inS.length,
      visible: vis,
      visibilityRate: inS.length ? vis / inS.length : 0,
    };
  });

  const sources = ["PIVOT_STRUCTURE", "IMPULSE_ORIGIN"] as const;
  const sourceVisibility = sources.map((sourceFamily) => {
    const inSrc = rows.filter((r) => r.sourceFamily === sourceFamily);
    const vis = inSrc.filter((r) => r.visible).length;
    const lifecycle: Record<string, number> = {};
    const strength: Record<string, number> = {};
    const age: Record<string, number> = {};
    for (const r of inSrc) {
      lifecycle[r.lifecycleState] = (lifecycle[r.lifecycleState] ?? 0) + 1;
      strength[r.strengthLevelTf] = (strength[r.strengthLevelTf] ?? 0) + 1;
      age[r.ageBucket] = (age[r.ageBucket] ?? 0) + 1;
    }
    return {
      sourceFamily,
      count: inSrc.length,
      visible: vis,
      visibilityRate: inSrc.length ? vis / inSrc.length : 0,
      lifecycle,
      strength,
      ageBuckets: age,
    };
  });

  const supplyEligible = rows.filter(
    (r) => r.type === "SUPPLY" && r.notVisiblePrimaryReason !== "lifecycle_broken" && r.notVisiblePrimaryReason !== "lifecycle_expired"
  );
  const demandEligible = rows.filter(
    (r) => r.type === "DEMAND" && r.notVisiblePrimaryReason !== "lifecycle_broken" && r.notVisiblePrimaryReason !== "lifecycle_expired"
  );

  const maxSupply = OPPORTUNITY_RADAR_SD_V1.maxVisibleSupplyZones;
  const maxDemand = OPPORTUNITY_RADAR_SD_V1.maxVisibleDemandZones;

  const phase6a = buildBtcUsdt4hPhase6aAuditReport(candles);
  const manualZoneVisibility = phase6a.manualZones.map((mz) => {
    const best = mz.matchingCandidates[0] ?? null;
    const row = best ? rows.find((r) => r.candidateId === best.candidateId) ?? null : null;
    const notes: string[] = [...mz.missReasons];
    if (mz.id === "S3" && best) {
      notes.push(`width_ratio=${best.widthRatio?.toFixed(2) ?? "n/a"} (Phase 6A width semantics)`);
    }
    if (mz.id === "D1" && mz.d1Special) {
      notes.push(`wickOnlyOnMatches=${mz.d1Special.wickOnlyViolationOnMatches}`);
    }
    return {
      manualId: mz.id,
      type: mz.type,
      bestMatchCandidateId: best?.candidateId ?? null,
      visible: best?.visibleOnChart ?? false,
      classification: mz.summaryClassification,
      lifecycle: best?.lifecycleState ?? null,
      strengthLevelTf: best?.strengthLevelTf ?? null,
      sourceFamily: best?.sourceFamily ?? null,
      ageBars: best != null ? closedEvaluationBarIndex(candles.length) - best.originIndex : null,
      notVisiblePrimaryReason: row?.notVisiblePrimaryReason ?? null,
      notes,
    };
  });

  const modelBEligible = all.filter(
    (c) => c.lifecycleState !== "BROKEN" && c.lifecycleState !== "EXPIRED"
  );

  return {
    schemaVersion: OR_SD_PHASE_8A_SCHEMA,
    productionImplementationAllowed: false,
    symbol,
    timeframeId,
    generatedAtUtc: new Date().toISOString(),
    candleCount: candles.length,
    evaluationBarIndex: closedEvaluationBarIndex(candles.length),
    firstCandleUtc: candles[0] ? new Date(candles[0].time).toISOString() : null,
    lastCandleUtc: candles[candles.length - 1]
      ? new Date(candles[candles.length - 1]!.time).toISOString()
      : null,
    referenceClose: refClose,
    evaluationAtr: evaluationAtr(candles),
    summary: {
      totalDetected: all.length,
      supplyDetected: all.filter((c) => c.type === "SUPPLY").length,
      demandDetected: all.filter((c) => c.type === "DEMAND").length,
      visibleCount: visible.length,
      detectedButNotVisible: detectedButNotVisible.length,
      byLifecycle,
      byLifecycleVisible,
      byBosCreation: Object.fromEntries(
        [...new Set(all.map((c) => c.bosStateAtCreation))].map((k) => [
          k,
          all.filter((c) => c.bosStateAtCreation === k).length,
        ])
      ),
      byBosResolved: Object.fromEntries(
        [...new Set(all.map((c) => c.bosStateResolved))].map((k) => [
          k,
          all.filter((c) => c.bosStateResolved === k).length,
        ])
      ),
      byStrengthLevel: Object.fromEntries(
        strengthLevels.map((k) => [k, all.filter((c) => c.strengthLevelTf === k).length])
      ),
      bySource: Object.fromEntries(
        sources.map((k) => [k, all.filter((c) => c.sourceFamily === k).length])
      ),
    },
    maxVisibleAnalysis: {
      maxVisibleSupply: maxSupply,
      maxVisibleDemand: maxDemand,
      supply: {
        inTopN: supplyEligible.filter((r) => r.visible),
        beyondTopN: supplyEligible.filter((r) => r.notVisiblePrimaryReason === "max_visible_rank_cap"),
        highStrengthHidden: supplyEligible.filter(
          (r) =>
            !r.visible &&
            (r.strengthLevelTf === "D3_STRONG" || r.strengthLevelTf === "D4_VERY_STRONG")
        ),
        activeButHidden: supplyEligible.filter(
          (r) => !r.visible && r.lifecycleState === "ACTIVE"
        ),
      },
      demand: {
        inTopN: demandEligible.filter((r) => r.visible),
        beyondTopN: demandEligible.filter((r) => r.notVisiblePrimaryReason === "max_visible_rank_cap"),
        highStrengthHidden: demandEligible.filter(
          (r) =>
            !r.visible &&
            (r.strengthLevelTf === "D3_STRONG" || r.strengthLevelTf === "D4_VERY_STRONG")
        ),
        activeButHidden: demandEligible.filter(
          (r) => !r.visible && r.lifecycleState === "ACTIVE"
        ),
      },
      hiddenByCapOnly: rows.filter((r) => r.notVisiblePrimaryReason === "max_visible_rank_cap").length,
    },
    ageBuckets,
    lifecycleVisibility,
    strengthVisibility,
    sourceVisibility,
    visibilityModels: {
      modelA_currentProduction: {
        visibleCount: visible.length,
        ids: visible.map((c) => c.candidateId),
      },
      modelB_allEligibleNoCap: {
        visibleCount: modelBEligible.length,
        ids: modelBEligible.map((c) => c.candidateId),
      },
    },
    candidates: rows,
    detectedButNotVisible,
    phase6aManualAudit: phase6a,
    manualZoneVisibility,
  };
}
