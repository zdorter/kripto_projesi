import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { OR_SD_PHASE_8A_SCHEMA } from "../opportunity-radar-supply-demand-phase8a-visibility-audit";
import type { Phase8aCandidateVisibilityRow, Phase8aVisibilityAuditReport } from "../opportunity-radar-supply-demand-phase8a-visibility-audit";
import {
  OR_SD_PHASE_8B_SCHEMA,
  MODEL_B_LIFECYCLE_WEIGHTS,
  buildPhase8bRetentionReportFromPhase8a,
  distanceAtrBucket,
  loadPhase8aReportFromJson,
  modelAProductionVisible,
  modelBHistoricalRetention,
  modelCCurrentPlusHistorical,
  modelDBrokenOnly,
  modelEAgeLimitedBroken,
  modelFStrengthAge,
} from "../opportunity-radar-supply-demand-phase8b-retention-research";

function stubRow(
  id: string,
  overrides: Partial<Phase8aCandidateVisibilityRow> = {}
): Phase8aCandidateVisibilityRow {
  return {
    stableId: id,
    candidateId: id,
    identityKey: id,
    symbol: "BTCUSDT",
    timeframeId: "4H",
    type: "DEMAND",
    sourceFamily: "PIVOT_STRUCTURE",
    originIndex: 250,
    originTimestamp: "2026-01-01T00:00:00.000Z",
    createdAtBar: 250,
    zoneLow: 75_700,
    zoneHigh: 76_500,
    strengthLevel: "D2_MODERATE",
    strengthLevelTf: "D2_MODERATE",
    displacementATR: 1.2,
    bodyATR: 0.4,
    bosStateAtCreation: "PRE_BOS",
    bosStateResolved: "PRE_BOS",
    lifecycleState: "ACTIVE",
    wickOnlyViolation: false,
    currentClose: 80_000,
    distanceToCloseAbs: 3500,
    distanceToCloseAtr: 2.5,
    ageBars: 40,
    ageBucket: "21-50",
    detected: true,
    visible: true,
    visibilityRankSameType: 1,
    maxVisibleForType: 3,
    notVisiblePrimaryReason: "visible",
    notVisibleDetail: [],
    ...overrides,
  };
}

function minimalPhase8a(rows: Phase8aCandidateVisibilityRow[]): Phase8aVisibilityAuditReport {
  return {
    schemaVersion: OR_SD_PHASE_8A_SCHEMA,
    productionImplementationAllowed: false,
    generatedAtUtc: "2026-01-01T00:00:00.000Z",
    symbol: "BTCUSDT",
    timeframeId: "4H",
    candleCount: 299,
    evaluationBarIndex: 298,
    referenceClose: 80_000,
    evaluationAtr: 1400,
    firstCandleUtc: null,
    lastCandleUtc: null,
    summary: {
      totalDetected: rows.length,
      supplyDetected: rows.filter((r) => r.type === "SUPPLY").length,
      demandDetected: rows.filter((r) => r.type === "DEMAND").length,
      visibleCount: rows.filter((r) => r.visible).length,
      detectedButNotVisible: rows.filter((r) => !r.visible).length,
      byLifecycle: {} as Phase8aVisibilityAuditReport["summary"]["byLifecycle"],
      byLifecycleVisible: {},
      byBosCreation: {},
      byBosResolved: {},
      byStrengthLevel: {},
      bySource: {},
    },
    maxVisibleAnalysis: {
      maxVisibleSupply: 3,
      maxVisibleDemand: 3,
      hiddenByCapOnly: 0,
      supply: { inTopN: [], beyondTopN: [], highStrengthHidden: [], activeButHidden: [] },
      demand: { inTopN: [], beyondTopN: [], highStrengthHidden: [], activeButHidden: [] },
    },
    ageBuckets: [],
    lifecycleVisibility: [],
    strengthVisibility: [],
    sourceVisibility: [],
    visibilityModels: { modelA_currentProduction: { visibleCount: 0, ids: [] }, modelB_allEligibleNoCap: { visibleCount: 0, ids: [] } },
    candidates: rows,
    detectedButNotVisible: rows.filter((r) => !r.visible),
    phase6aManualAudit: {} as Phase8aVisibilityAuditReport["phase6aManualAudit"],
    manualZoneVisibility: [],
  };
}

describe("phase-8b historical retention research", () => {
  it("Model A uses production visible flag", () => {
    const rows = [
      stubRow("v1", { visible: true }),
      stubRow("h1", { visible: false, lifecycleState: "BROKEN" }),
    ];
    assert.deepEqual(modelAProductionVisible(rows), ["v1"]);
  });

  it("Model B includes all detected with lifecycle weights", () => {
    assert.equal(MODEL_B_LIFECYCLE_WEIGHTS.BROKEN.visualWeight, 0.3);
    assert.equal(MODEL_B_LIFECYCLE_WEIGHTS.BROKEN.layer, "historical");
    const rows = [stubRow("a"), stubRow("b", { lifecycleState: "BROKEN" })];
    assert.equal(modelBHistoricalRetention(rows).length, 2);
  });

  it("Model C stacks production cap plus BROKEN/EXPIRED", () => {
    const rows = [
      stubRow("c1", { visible: true, type: "SUPPLY", zoneLow: 85_800, zoneHigh: 86_300 }),
      stubRow("b1", { visible: false, lifecycleState: "BROKEN", type: "SUPPLY" }),
      stubRow("e1", { visible: false, lifecycleState: "EXPIRED", type: "DEMAND" }),
    ];
    const c = modelCCurrentPlusHistorical(rows, 80_000);
    assert.ok(c.ids.includes("c1"));
    assert.ok(c.ids.includes("b1"));
    assert.ok(c.ids.includes("e1"));
    assert.equal(c.historicalIds.length, 2);
  });

  it("Model D historical is BROKEN only", () => {
    const rows = [
      stubRow("a1", { visible: true }),
      stubRow("br", { lifecycleState: "BROKEN", visible: false }),
      stubRow("ex", { lifecycleState: "EXPIRED", visible: false }),
    ];
    const d = modelDBrokenOnly(rows, 80_000);
    assert.ok(d.ids.includes("br"));
    assert.ok(!d.ids.includes("ex") || d.historicalIds.includes("br"));
    assert.ok(!d.historicalIds.includes("ex"));
  });

  it("Model E age limits BROKEN historical layer", () => {
    const rows = [
      stubRow("young", { lifecycleState: "BROKEN", ageBars: 30, visible: false }),
      stubRow("old", { lifecycleState: "BROKEN", ageBars: 120, visible: false }),
      stubRow("vis", { visible: true }),
    ];
    const e50 = modelEAgeLimitedBroken(rows, 80_000, 50);
    assert.ok(e50.historicalIds.includes("young"));
    assert.ok(!e50.historicalIds.includes("old"));
  });

  it("Model F filters BROKEN by strength and age", () => {
    const rows = [
      stubRow("d4", { lifecycleState: "BROKEN", strengthLevelTf: "D4_VERY_STRONG", ageBars: 80, visible: false }),
      stubRow("d1", { lifecycleState: "BROKEN", strengthLevelTf: "D1_WEAK", ageBars: 80, visible: false }),
      stubRow("vis", { visible: true }),
    ];
    const f1 = modelFStrengthAge(rows, 80_000, "F1");
    assert.ok(f1.historicalIds.includes("d4"));
    assert.ok(!f1.historicalIds.includes("d1"));
  });

  it("distance ATR buckets", () => {
    assert.equal(distanceAtrBucket(0.3), "<0.5_ATR");
    assert.equal(distanceAtrBucket(4), ">3_ATR");
  });

  it("look-ahead safety fields on built report", () => {
    const report = buildPhase8bRetentionReportFromPhase8a(
      minimalPhase8a([stubRow("x", { visible: true })])
    );
    assert.equal(report.schemaVersion, OR_SD_PHASE_8B_SCHEMA);
    assert.equal(report.productionImplementationAllowed, false);
    assert.equal(report.lookAheadAnalysis.mode, "RESEARCH_RETROSPECTIVE");
    assert.match(report.lookAheadAnalysis.contaminationRisk, /point-in-time/i);
  });

  it("SSR/S&D remain separate in visual proposal", () => {
    const report = buildPhase8bRetentionReportFromPhase8a(minimalPhase8a([]));
    assert.ok(
      report.visualSemanticsProposal.some((s) => /SSR/i.test(s)),
      "proposal should not merge SSR with S/D"
    );
  });

  it("integration with Phase 8A JSON when present", { skip: !existsSync("out/or-sd-phase-8a-visibility-audit.json") }, () => {
    const phase8a = loadPhase8aReportFromJson("out/or-sd-phase-8a-visibility-audit.json");
    assert.equal(phase8a.candleCount, 299);
    const report = buildPhase8bRetentionReportFromPhase8a(phase8a);
    assert.equal(report.baselineModelA.totalVisible, 4);
    assert.equal(report.brokenAnalysis.total, 80);
    const c = report.modelComparisonTable.find((m) => m.modelId === "C_CURRENT_PLUS_HISTORICAL");
    assert.ok(c && c.historicalZoneCount > 0);
    assert.equal(report.productionSafety.productionSdDetectorChanged, "NO");
  });
});
