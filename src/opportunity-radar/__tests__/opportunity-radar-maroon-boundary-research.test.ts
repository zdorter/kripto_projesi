import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  TV_MAROON_DASHED_ESTIMATES_AVAX,
  buildMaroonBoundaryResearchVerdict,
  classifyTvMaroonVsRepo,
  type MaroonBoundaryProbeRow,
} from "../opportunity-radar-maroon-boundary-research";

describe("opportunity-radar maroon boundary research (read-only)", () => {
  it("TV screenshot constants cover all OR timeframes", () => {
    for (const tf of ["4H", "1H", "15M", "5M"] as const) {
      assert.ok(TV_MAROON_DASHED_ESTIMATES_AVAX[tf].upper > TV_MAROON_DASHED_ESTIMATES_AVAX[tf].lower);
    }
  });

  it("classifies exact SH/SL match as MATCHES_OR_SH_SL", () => {
    const row: MaroonBoundaryProbeRow = {
      timeframeId: "1H",
      evaluationClose: 8.61,
      opportunityRadar: { referenceSh: 8.63, referenceSl: 8.26 },
      mslSnapshotAtE: {
        spineHighPrice: 8.63,
        spineLowPrice: 8.26,
        protectedHighPrices: [],
        protectedLowPrices: [],
        latestHighPair: null,
        latestLowPair: null,
      },
      tvMaroonEstimate: { upper: 8.63, lower: 8.26 },
    };
    const c = classifyTvMaroonVsRepo(row);
    assert.equal(c.upperMatch, "MATCHES_OR_SH_SL");
    assert.equal(c.lowerMatch, "MATCHES_OR_SH_SL");
  });

  it("verdict flags insufficient evidence when 4H-like row uses pair extreme not SH", () => {
    const rows: MaroonBoundaryProbeRow[] = [
      {
        timeframeId: "4H",
        evaluationClose: 8.61,
        opportunityRadar: { referenceSh: 8.641, referenceSl: 8.396 },
        mslSnapshotAtE: {
          spineHighPrice: 8.641,
          spineLowPrice: 8.396,
          protectedHighPrices: [],
          protectedLowPrices: [],
          latestHighPair: { structure: "LH", fromPrice: 9.082, toPrice: 8.641 },
          latestLowPair: { structure: "HL", fromPrice: 8.137, toPrice: 8.396 },
        },
        tvMaroonEstimate: TV_MAROON_DASHED_ESTIMATES_AVAX["4H"],
      },
      {
        timeframeId: "1H",
        evaluationClose: 8.61,
        opportunityRadar: { referenceSh: 8.641, referenceSl: 8.396 },
        mslSnapshotAtE: {
          spineHighPrice: 8.641,
          spineLowPrice: 8.396,
          protectedHighPrices: [],
          protectedLowPrices: [],
          latestHighPair: null,
          latestLowPair: null,
        },
        tvMaroonEstimate: TV_MAROON_DASHED_ESTIMATES_AVAX["1H"],
      },
    ];
    const v = buildMaroonBoundaryResearchVerdict(rows);
    assert.equal(v.recommendation, "INSUFFICIENT_EVIDENCE_RESEARCH_MORE");
    assert.equal(v.originInRepo, "NOT_FOUND");
  });
});
