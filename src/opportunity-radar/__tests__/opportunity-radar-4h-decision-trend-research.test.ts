import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { flatCandles } from "../../wave/__tests__/test-helpers";
import {
  classifyProfessionalDecisionTrend4h,
  buildFourHDecisionTrendResearchReport,
} from "../opportunity-radar-4h-decision-trend-research";
import { evaluateOpportunityCandidatesFromCandles } from "../opportunity-radar-evaluator";
import type { OpportunityRadarSymbol } from "../opportunity-radar-types";

describe("opportunity-radar 4h decision trend research", () => {
  it("decision trend can diverge from MSL BULLISH (research rule)", () => {
    const r = classifyProfessionalDecisionTrend4h({
      mslTrend: "BULLISH",
      highPairBand: "MICRO",
      lowPairBand: "MICRO",
      legBand: "EXTENDED",
      legDirection: "DOWN",
      locationClassification: "BELOW_STRUCTURE_RANGE",
      visibleBearishStructure: true,
    });
    assert.equal(r.mslTrend, "BULLISH");
    assert.equal(r.decisionTrend, "BEARISH");
    assert.equal(r.alignedWithMsl, false);
  });

  it("report builder does not alter evaluator output", () => {
    const c = flatCandles(80, 100);
    for (let i = 0; i < c.length; i++) {
      const w = Math.sin(i / 5) * 8;
      c[i] = { ...c[i]!, high: 110 + w, low: 90 + w, open: 100 + w, close: 100 + w };
    }
    const byTf = { "4H": c, "1H": c, "15M": c, "5M": c };
    const before = evaluateOpportunityCandidatesFromCandles("BTCUSDT", byTf);
    buildFourHDecisionTrendResearchReport({
      evaluationTimeUtc: "2026-01-01T00:00:00.000Z",
      symbolCandles: { BTCUSDT: c } as Record<OpportunityRadarSymbol, typeof c>,
    });
    const after = evaluateOpportunityCandidatesFromCandles("BTCUSDT", byTf);
    assert.deepEqual(before, after);
  });
});
