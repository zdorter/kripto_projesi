import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SupplyDemandCandidate } from "../opportunity-radar-supply-demand-types";
import {
  explainChartVisibility,
  sortCandidatesForVisibility,
} from "../opportunity-radar-supply-demand-phase8a-visibility-audit";

function stubCandidate(
  id: string,
  type: "SUPPLY" | "DEMAND",
  lifecycle: SupplyDemandCandidate["lifecycleState"],
  strengthTf: SupplyDemandCandidate["strengthLevelTf"],
  createdAtBar: number
): SupplyDemandCandidate {
  return {
    schemaVersion: "1.0",
    candidateId: id,
    identityKey: id,
    symbol: "BTCUSDT",
    timeframeId: "4H",
    sourceFamily: "PIVOT_STRUCTURE",
    type,
    originIndex: createdAtBar,
    originTimestamp: "2026-01-01T00:00:00.000Z",
    createdAtBar,
    zoneUpper: 100,
    zoneLower: 90,
    zoneWidthATR: 1,
    bosStateAtCreation: "PRE_BOS",
    bosStateResolved: "PRE_BOS",
    bosStateResolvedBar: null,
    strengthMetrics: {
      displacementATR: 1,
      bodyATR: 0.5,
      bodyRatio: 0.5,
      consecutiveCandles: 1,
      duration: 1,
      originToExtremeATR: 1,
    },
    strengthLevel: strengthTf,
    strengthLevelTf: strengthTf,
    strengthClassifierNote: null,
    lifecycleState: lifecycle,
    flags: { wickTouch: false, closeTouch: false, wickOnlyViolation: false },
    crossSourceRelation: "NONE",
    relatedCandidateIds: [],
    createdAtUtc: "",
    updatedAtUtc: "",
  };
}

describe("phase-8a visibility audit", () => {
  it("sorts lifecycle before strength (production mirror)", () => {
    const active = stubCandidate("a", "DEMAND", "ACTIVE", "D1_WEAK", 10);
    const touched = stubCandidate("b", "DEMAND", "TOUCHED", "D4_VERY_STRONG", 10);
    assert.ok(sortCandidatesForVisibility(active, touched, 95) < 0);
  });

  it("explains BROKEN as lifecycle excluded", () => {
    const c = stubCandidate("x", "SUPPLY", "BROKEN", "D2_MODERATE", 5);
    const vis = explainChartVisibility(c, [c], 100, new Set());
    assert.equal(vis.primary, "lifecycle_broken");
    assert.equal(vis.visible, false);
  });

  it("explains rank cap for 4th eligible demand", () => {
    const all = [1, 2, 3, 4].map((i) =>
      stubCandidate(`d${i}`, "DEMAND", "ACTIVE", "D2_MODERATE", 200 - i)
    );
    const visibleIds = new Set(["d1", "d2", "d3"]);
    const vis = explainChartVisibility(all[3]!, all, 50, visibleIds);
    assert.equal(vis.primary, "max_visible_rank_cap");
    assert.equal(vis.rankSameType, 4);
  });
});
