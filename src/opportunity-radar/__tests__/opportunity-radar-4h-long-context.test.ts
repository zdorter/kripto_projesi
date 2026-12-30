import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { flatCandles } from "../../wave/__tests__/test-helpers";
import {
  classify4hLongContextV1,
  build4hLongContext,
  assert4hLongContextNoLookahead,
} from "../opportunity-radar-4h-long-context";
import {
  buildStructuralSnapshotFromCandles,
  buildTimeframeStructureSnapshot,
} from "../opportunity-radar-structure";
import { evaluateOpportunityCandidatesFromCandles } from "../opportunity-radar-evaluator";
import { classifyProfessionalDecisionTrend4h } from "../opportunity-radar-4h-decision-trend-research";

describe("opportunity-radar 4h long context production", () => {
  it("MSL BULLISH can map to NEUTRAL or NOT_SUPPORTIVE LONG context", () => {
    const r = classify4hLongContextV1({
      mslTrend: "BULLISH",
      highPairBand: "MICRO",
      lowPairBand: "MICRO",
      legBand: "EXTENDED",
      legDirection: "DOWN",
      locationClassification: "BELOW_STRUCTURE_RANGE",
      visibleBearishStructure: true,
    });
    assert.equal(r.label, "NOT_SUPPORTIVE");
    assert.equal(r.decisionTrend, "BEARISH");
  });

  it("research wrapper stays aligned with production classifier", () => {
    const input = {
      mslTrend: "BULLISH" as const,
      highPairBand: "STRUCTURAL" as const,
      lowPairBand: "EXTENDED" as const,
      legBand: "EXTENDED" as const,
      legDirection: "UP" as const,
      locationClassification: "MID_STRUCTURE_REGION",
      visibleBearishStructure: false,
    };
    const prod = classify4hLongContextV1(input);
    const research = classifyProfessionalDecisionTrend4h(input);
    assert.equal(prod.appliedRule, research.appliedRule);
    assert.equal(prod.label, "SUPPORTIVE");
    assert.equal(research.professionalLongContext, "SUPPORTIVE");
  });

  it("4H snapshot includes longContext when symbol provided", () => {
    const c = flatCandles(80, 100);
    for (let i = 0; i < c.length; i++) {
      const w = Math.sin(i / 5) * 8;
      c[i] = { ...c[i]!, high: 110 + w, low: 90 + w, open: 100 + w, close: 100 + w };
    }
    const byTf = { "4H": c, "1H": c, "15M": c, "5M": c };
    const withSym = buildStructuralSnapshotFromCandles(byTf, "BTCUSDT");
    const without = buildStructuralSnapshotFromCandles(byTf);
    assert.ok(withSym.timeframes["4H"].longContext);
    assert.equal(withSym.timeframes["4H"].longContext!.ruleId, "OR_4H_LONG_CONTEXT_V1");
    assert.equal(withSym.timeframes["4H"].trendContext, without.timeframes["4H"].trendContext);
    assert.equal(withSym.timeframes["4H"].longContext!.mslTrend, withSym.timeframes["4H"].trendContext);
  });

  it("evaluator opportunities unchanged when long context attached", () => {
    const c = flatCandles(80, 100);
    for (let i = 0; i < c.length; i++) {
      const w = Math.sin(i / 5) * 8;
      c[i] = { ...c[i]!, high: 110 + w, low: 90 + w, open: 100 + w, close: 100 + w };
    }
    const byTf = { "4H": c, "1H": c, "15M": c, "5M": c };
    const before = evaluateOpportunityCandidatesFromCandles("BTCUSDT", byTf);
    build4hLongContext(
      "BTCUSDT",
      c,
      buildTimeframeStructureSnapshot("4H", c, { symbol: "BTCUSDT" })
    );
    const after = evaluateOpportunityCandidatesFromCandles("BTCUSDT", byTf);
    assert.deepEqual(
      before.map((x) => x?.patternId ?? null),
      after.map((x) => x?.patternId ?? null)
    );
  });

  it("no-lookahead guard matches evaluation bar", () => {
    const c = flatCandles(60, 100);
    const snap = buildTimeframeStructureSnapshot("4H", c, { symbol: "BTCUSDT" });
    assert.doesNotThrow(() => assert4hLongContextNoLookahead(c, snap));
  });
});
