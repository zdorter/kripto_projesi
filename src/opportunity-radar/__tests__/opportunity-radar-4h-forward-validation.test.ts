import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { flatCandles } from "../../wave/__tests__/test-helpers";
import {
  buildForwardStructuralCase,
  buildStructuralCheckpoint,
  findEvalBarIndex,
  buildForwardValidationReport,
} from "../opportunity-radar-4h-forward-validation";
import { evaluateOpportunityCandidatesFromCandles } from "../opportunity-radar-evaluator";
import type { EnrichedBullishEvaluation } from "../opportunity-radar-4h-supportive-research";

function wave(n: number) {
  const c = flatCandles(n, 100);
  for (let i = 0; i < c.length; i++) {
    const w = Math.sin(i / 6) * 10;
    c[i] = { ...c[i]!, high: 115 + w, low: 85 + w, open: 100 + w, close: 100 + w };
  }
  return c;
}

function minimalEnriched(E: number, iso: string): EnrichedBullishEvaluation {
  return {
    symbol: "BTCUSDT",
    evalBarIndex4h: E,
    evaluationTimestampUtc: iso,
    cohort: "SUPPORTIVE",
    nonSupportiveSub: null,
    decisionTrend: "BULLISH",
    professionalLongContext: "SUPPORTIVE",
    previous4hTrend: "NEUTRAL",
    transition: "NEUTRAL_TO_BULLISH",
    msl: { trend: "BULLISH", lastSwingType: "HIGH", latestHighLabel: "HH", latestLowLabel: "HL" },
    highPair: { label: "HH", atr: 1, percent: 1, bars: 5, band: "STRUCTURAL" },
    lowPair: { label: "HL", atr: 1, percent: 1, bars: 5, band: "STRUCTURAL" },
    highPairToLegAtrRatio: 0.5,
    lowPairToLegAtrRatio: 0.5,
    activeLeg: { direction: "UP", atr: 2, percent: 2, bars: 4, band: "EXTENDED", startPrice: 90, endPrice: 110 },
    sequenceLast4: "—",
    sequenceLast6: "—",
    sequenceLast10: "—",
    rangeByWindow: {} as EnrichedBullishEvaluation["rangeByWindow"],
    pairLegCombo: "",
    microBothPairs: false,
  };
}

describe("opportunity-radar 4h forward validation", () => {
  it("T0 snapshot unchanged when future bars appended", () => {
    const c = wave(200);
    const E = 100;
    const iso = new Date(c[E]!.time).toISOString();
    const a = buildStructuralCheckpoint("BTCUSDT", c, E, 0);
    const c2 = [...c, ...wave(5)];
    const b = buildStructuralCheckpoint("BTCUSDT", c2, E, 0);
    assert.equal(a.mslTrend, b.mslTrend);
    assert.equal(a.close, b.close);
  });

  it("forward case marks UNAVAILABLE when future bars missing", () => {
    const c = wave(120);
    const E = 110;
    const iso = new Date(c[E]!.time).toISOString();
    const fc = buildForwardStructuralCase(minimalEnriched(E, iso), c);
    assert.ok(fc);
    assert.equal(fc!.forward[24].status, "UNAVAILABLE");
    assert.equal(fc!.forward[1].status, "OK");
  });

  it("findEvalBarIndex by timestamp", () => {
    const c = wave(50);
    const idx = findEvalBarIndex(c, new Date(c[25]!.time).toISOString());
    assert.equal(idx, 25);
  });

  it("evaluator regression", () => {
    const c = wave(100);
    const byTf = { "4H": c, "1H": c, "15M": c, "5M": c };
    const before = evaluateOpportunityCandidatesFromCandles("BTCUSDT", byTf);
    buildForwardValidationReport({
      enriched: [minimalEnriched(80, new Date(c[80]!.time).toISOString())],
      candlesBySymbol: { BTCUSDT: c },
      evaluationTimeUtc: "2026-01-01T00:00:00.000Z",
      sourceCohortPath: "test",
    });
    const after = evaluateOpportunityCandidatesFromCandles("BTCUSDT", byTf);
    assert.deepEqual(before, after);
  });
});
