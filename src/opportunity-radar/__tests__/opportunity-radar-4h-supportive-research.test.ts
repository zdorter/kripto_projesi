import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { flatCandles } from "../../wave/__tests__/test-helpers";
import {
  classifyCohortFromReplayCase,
  computeRangeWindowMetrics,
  enrichBullishEvaluation,
  buildSupportiveVsNonSupportiveReport,
} from "../opportunity-radar-4h-supportive-research";
import { scanHistorical4hBullishCases } from "../opportunity-radar-4h-bullish-replay";
import { evaluateOpportunityCandidatesFromCandles } from "../opportunity-radar-evaluator";
import type { FourHBullishReplayCase } from "../opportunity-radar-4h-bullish-replay";

function wave(n: number) {
  const c = flatCandles(n, 100);
  for (let i = 0; i < c.length; i++) {
    const w = Math.sin(i / 4) * 12;
    c[i] = { ...c[i]!, high: 115 + w, low: 85 + w, open: 100 + w, close: 100 + w };
  }
  return c;
}

function mockCase(sub: "SUPPORTIVE" | "NEUTRAL" | "NOT_SUPPORTIVE"): FourHBullishReplayCase {
  const decision =
    sub === "SUPPORTIVE"
      ? {
          ruleId: "OR_4H_PROFESSIONAL_DECISION_TREND_RESEARCH_V1" as const,
          mslTrend: "BULLISH" as const,
          decisionTrend: "BULLISH" as const,
          alignedWithMsl: true,
          professionalLongContext: "SUPPORTIVE" as const,
          reason: "",
          appliedRule: "R4H-5",
        }
      : {
          ruleId: "OR_4H_PROFESSIONAL_DECISION_TREND_RESEARCH_V1" as const,
          mslTrend: "BULLISH" as const,
          decisionTrend: "NEUTRAL" as const,
          alignedWithMsl: false,
          professionalLongContext: sub,
          reason: "",
          appliedRule: "R4H-2",
        };
  const ctx = {
    windowBars: 299,
    effectiveBars: 299,
    mslTrend: "BULLISH" as const,
    decision,
    trendRule: "",
    highPairBand: null,
    lowPairBand: null,
    legBand: null,
    legDirection: null,
    locationClassification: null,
    visibleBearishStructure: false,
    evaluationClose: 100,
  };
  return {
    symbol: "BTCUSDT",
    evalBarIndex4h: 80,
    evaluationTimestampUtc: "2026-01-01T00:00:00.000Z",
    previous4hTrend: "NEUTRAL",
    transition: "NEUTRAL_TO_BULLISH",
    referenceWindow: 299,
    contexts: { 150: ctx, 250: ctx, 299: ctx },
    mslAgreementAllWindows: true,
    msl150Vs299Mismatch: false,
    decisionNeutralOrBearishAt299: sub !== "SUPPORTIVE",
    h1TrendAtRef: null,
    m15TrendAtRef: null,
    m5TrendAtRef: null,
    comboKey299: "",
  };
}

describe("opportunity-radar 4h supportive research", () => {
  it("SUPPORTIVE cohort classification", () => {
    const c = classifyCohortFromReplayCase(mockCase("SUPPORTIVE"));
    assert.equal(c.cohort, "SUPPORTIVE");
    assert.equal(c.sub, null);
  });

  it("NON-SUPPORTIVE subgroups", () => {
    assert.equal(
      classifyCohortFromReplayCase(mockCase("NOT_SUPPORTIVE")).sub,
      "NOT_SUPPORTIVE"
    );
    assert.equal(
      classifyCohortFromReplayCase(mockCase("NEUTRAL")).sub,
      "NEUTRAL"
    );
  });

  it("range position metrics", () => {
    const c = wave(200);
    const m = computeRangeWindowMetrics(c, 100, 150);
    assert.ok(m?.rangePositionPct != null);
    assert.ok(m!.rangeHigh >= m!.rangeLow);
  });

  it("cohort aggregation from replay scan", () => {
    const c = wave(180);
    const cases = scanHistorical4hBullishCases("BTCUSDT", c);
    const report = buildSupportiveVsNonSupportiveReport({
      replayCases: cases,
      symbolCandles4h: { BTCUSDT: c },
      sourceReplayPath: "test",
      evaluationTimeUtc: "2026-01-01T00:00:00.000Z",
    });
    assert.equal(report.totalEvaluations, cases.length);
    assert.ok(report.comparisonTable.length > 0);
  });

  it("evaluator regression", () => {
    const c = wave(120);
    const byTf = { "4H": c, "1H": c, "15M": c, "5M": c };
    const before = evaluateOpportunityCandidatesFromCandles("BTCUSDT", byTf);
    enrichBullishEvaluation(mockCase("NEUTRAL"), c);
    const after = evaluateOpportunityCandidatesFromCandles("BTCUSDT", byTf);
    assert.deepEqual(before, after);
  });
});
