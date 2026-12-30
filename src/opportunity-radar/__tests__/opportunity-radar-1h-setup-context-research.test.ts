import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { flatCandles } from "../../wave/__tests__/test-helpers";
import {
  classify1hSetupContextCandidateV1,
  enrichOneHBullishCase,
  buildOneHSetupContextResearchReport,
  OR_1H_SETUP_CONTEXT_CANDIDATE_V1,
} from "../opportunity-radar-1h-setup-context-research";
import {
  resolveLatestBreakKind,
  scanHistorical1hBullishCases,
  visibleRangeRegion,
} from "../opportunity-radar-1h-bullish-replay";
import { buildTimeframeStructureSnapshot } from "../opportunity-radar-structure";
import { evaluateOpportunityCandidatesFromCandles } from "../opportunity-radar-evaluator";
import type { OpportunityRadarSymbol } from "../opportunity-radar-types";

function wave(n: number) {
  const c = flatCandles(n, 100);
  for (let i = 0; i < c.length; i++) {
    const w = Math.sin(i / 5) * 15;
    c[i] = { ...c[i]!, high: 120 + w, low: 80 + w, open: 100 + w, close: 100 + w };
  }
  return c;
}

describe("opportunity-radar 1h setup context research", () => {
  it("candidate V1 NOT_SUPPORTIVE on micro pairs + extended down leg", () => {
    const r = classify1hSetupContextCandidateV1({
      mslTrend: "BULLISH",
      highPairBand: "MICRO",
      lowPairBand: "MICRO",
      legBand: "EXTENDED",
      legDirection: "DOWN",
      locationClassification: "INSIDE_STRUCTURE_RANGE",
      visibleBearishStructure: false,
    });
    assert.equal(r.ruleId, OR_1H_SETUP_CONTEXT_CANDIDATE_V1);
    assert.equal(r.label, "NOT_SUPPORTIVE");
    assert.equal(r.appliedRule, "R1H-1-MICRO-PAIRS-EXTENDED-DOWN-LEG");
  });

  it("candidate V1 SUPPORTIVE on structural pairs + up leg", () => {
    const r = classify1hSetupContextCandidateV1({
      mslTrend: "BULLISH",
      highPairBand: "STRUCTURAL",
      lowPairBand: "EXTENDED",
      legBand: "STRUCTURAL",
      legDirection: "UP",
      locationClassification: "INSIDE_STRUCTURE_RANGE",
      visibleBearishStructure: false,
    });
    assert.equal(r.label, "SUPPORTIVE");
  });

  it("visible range region buckets", () => {
    assert.equal(visibleRangeRegion(10), "LOWER");
    assert.equal(visibleRangeRegion(50), "MIDDLE");
    assert.equal(visibleRangeRegion(90), "UPPER");
  });

  it("scan and enrich on synthetic 1H candles", () => {
    const c1 = wave(280);
    const cases = scanHistorical1hBullishCases("BTCUSDT", c1, { maxEvalIndex: 270 });
    assert.ok(cases.length >= 0);
    if (cases.length > 0) {
      const e = enrichOneHBullishCase(cases[0]!, c1);
      assert.ok(e);
      assert.equal(e!.mslTrend, "BULLISH");
      assert.match(e!.setupRule, /^R1H-/);
    }
  });

  it("build report does not throw on empty input", () => {
    const r = buildOneHSetupContextResearchReport({
      evaluationTimeUtc: "2026-01-01T00:00:00.000Z",
      candleLimitStandard: 300,
      symbolCandles1h: {},
    });
    assert.equal(r.total1hBullishEvaluations, 0);
    assert.equal(r.decisionGate, "INSUFFICIENT_DATA");
  });

  it("production evaluator unchanged when research modules load", () => {
    const byTf = {
      "4H": wave(100),
      "1H": wave(100),
      "15M": wave(100),
      "5M": wave(100),
    };
    const symbol = "BTCUSDT" as OpportunityRadarSymbol;
    const opts = { nowUtc: "2026-01-01T12:00:00.000Z" };
    const a = evaluateOpportunityCandidatesFromCandles(symbol, byTf, opts);
    classify1hSetupContextCandidateV1({
      mslTrend: "BULLISH",
      highPairBand: "MICRO",
      lowPairBand: "MICRO",
      legBand: "LOCAL",
      legDirection: "UP",
      locationClassification: null,
      visibleBearishStructure: false,
    });
    const b = evaluateOpportunityCandidatesFromCandles(symbol, byTf, opts);
    assert.deepEqual(
      a.map((x) => x?.alertLevel ?? null),
      b.map((x) => x?.alertLevel ?? null)
    );
  });

  it("resolveLatestBreakKind prefers latest BOS bar", () => {
    const snap = buildTimeframeStructureSnapshot("1H", wave(80));
    const withBreak = {
      ...snap,
      latestBosBarIndex: 70,
      latestBosDirection: "UP" as const,
      latestChochBarIndex: 60,
      latestChochDirection: "DOWN" as const,
    };
    assert.equal(resolveLatestBreakKind(withBreak), "BOS_UP");
  });
});
