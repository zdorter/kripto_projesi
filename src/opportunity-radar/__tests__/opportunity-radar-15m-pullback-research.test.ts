import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { flatCandles } from "../../wave/__tests__/test-helpers";
import {
  inferPullbackResearchState,
  resolveTopDown4hCohort,
  enrich15mEvaluation,
  buildFifteenMPullbackResearchReport,
} from "../opportunity-radar-15m-pullback-research";
import { scan15mEvaluationIndices, visibleRangeRegion } from "../opportunity-radar-15m-pullback-replay";
import { evaluateOpportunityCandidatesFromCandles } from "../opportunity-radar-evaluator";
import type { OpportunityRadarSymbol, OpportunityRadarTimeframeId } from "../opportunity-radar-types";
import type { Candle } from "../../wave/types";

function wave(n: number): Candle[] {
  const c = flatCandles(n, 100);
  for (let i = 0; i < c.length; i++) {
    const w = Math.sin(i / 6) * 14;
    c[i] = { ...c[i]!, high: 118 + w, low: 82 + w, open: 100 + w, close: 100 + w };
  }
  return c;
}

describe("opportunity-radar 15m pullback research", () => {
  it("top-down 4H cohort resolution", () => {
    assert.equal(resolveTopDown4hCohort("BEARISH", null), "H4_NOT_BULLISH");
    assert.equal(resolveTopDown4hCohort("BULLISH", "SUPPORTIVE"), "H4_SUPPORTIVE");
    assert.equal(resolveTopDown4hCohort("BULLISH", "NOT_SUPPORTIVE"), "H4_BULLISH_NOT_SUPPORTIVE");
    assert.equal(resolveTopDown4hCohort("BULLISH", "NEUTRAL"), "H4_BULLISH_NEUTRAL");
  });

  it("LH+HL under HTF maps to in-progress or no-clear", () => {
    const r = inferPullbackResearchState({
      topDown4hCohort: "H4_SUPPORTIVE",
      m15Trend: "NEUTRAL",
      latestHighLabel: "LH",
      latestLowLabel: "HL",
      activeLegDirection: "DOWN",
      activeLegBand: "LOCAL",
      locationClassification: "INSIDE_STRUCTURE_RANGE",
      latestBreakKind: "NONE",
    });
    assert.equal(r.state, "PULLBACK_IN_PROGRESS");
  });

  it("below spine → structural failure", () => {
    const r = inferPullbackResearchState({
      topDown4hCohort: "H4_SUPPORTIVE",
      m15Trend: "BEARISH",
      latestHighLabel: "LH",
      latestLowLabel: "LL",
      activeLegDirection: "DOWN",
      activeLegBand: "EXTENDED",
      locationClassification: "BELOW_STRUCTURE_RANGE",
      latestBreakKind: "BOS_DOWN",
    });
    assert.equal(r.state, "STRUCTURAL_FAILURE");
  });

  it("enrich row on synthetic MTF pack", () => {
    const byTf = {
      "4H": wave(120),
      "1H": wave(120),
      "15M": wave(280),
      "5M": wave(280),
    } as Record<OpportunityRadarTimeframeId, readonly Candle[]>;
    const idx = scan15mEvaluationIndices("BTCUSDT", byTf["15M"], { maxEvalIndex: 260 })[0];
    assert.ok(idx);
    const row = enrich15mEvaluation(
      "BTCUSDT",
      idx!.evalBarIndex15m,
      idx!.refTimeMs,
      byTf
    );
    assert.ok(row);
    assert.ok(row!.researchState);
  });

  it("empty report → INSUFFICIENT_DATA", () => {
    const r = buildFifteenMPullbackResearchReport({
      evaluationTimeUtc: "2026-01-01T00:00:00.000Z",
      candleLimitStandard: 300,
      bySymbol: {},
    });
    assert.equal(r.decisionGate, "INSUFFICIENT_DATA");
  });

  it("evaluator unchanged", () => {
    const byTf = {
      "4H": wave(100),
      "1H": wave(100),
      "15M": wave(100),
      "5M": wave(100),
    };
    const symbol = "BTCUSDT" as OpportunityRadarSymbol;
    const a = evaluateOpportunityCandidatesFromCandles(symbol, byTf, {
      nowUtc: "2026-01-01T12:00:00.000Z",
    });
    visibleRangeRegion(50);
    const b = evaluateOpportunityCandidatesFromCandles(symbol, byTf, {
      nowUtc: "2026-01-01T12:00:00.000Z",
    });
    assert.deepEqual(
      a.map((x) => x?.alertLevel ?? null),
      b.map((x) => x?.alertLevel ?? null)
    );
  });
});
