import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { flatCandles } from "../../wave/__tests__/test-helpers";
import { OPPORTUNITY_RADAR_SYMBOLS } from "../opportunity-radar-config";
import {
  build5mBullishReplayReport,
  buildStructuralSnapshotAt5mEvaluation,
  scanHistorical5mBullishCases,
  trendAt5mEvalBar,
} from "../opportunity-radar-5m-bullish-replay";
import { evaluateOpportunityCandidatesFromCandles } from "../opportunity-radar-evaluator";
import type { OpportunityRadarSymbol } from "../opportunity-radar-types";

function wave(n: number) {
  const c = flatCandles(n, 100);
  for (let i = 0; i < c.length; i++) {
    const w = Math.sin(i / 5) * 10;
    c[i] = { ...c[i]!, open: 100 + w, high: 110 + w, low: 90 + w, close: 100 + w };
  }
  return c;
}

function byTf() {
  return {
    "4H": wave(120),
    "1H": wave(120),
    "15M": wave(120),
    "5M": wave(120),
  };
}

describe("opportunity-radar 5m bullish replay (read-only)", () => {
  it("historical BULLISH detection returns array", () => {
    const symbol: OpportunityRadarSymbol = "BTCUSDT";
    const tf = byTf();
    const cases = scanHistorical5mBullishCases(symbol, tf);
    assert.ok(Array.isArray(cases));
    for (const c of cases) {
      assert.equal(c.trendDecisionRule.includes("BULLISH"), true);
      assert.ok(c.highPair.band == null || typeof c.highPair.band === "string");
    }
  });

  it("no look-ahead: snapshot at E unchanged when future bars appended", () => {
    const tf = byTf();
    const E = 80;
    const a = buildStructuralSnapshotAt5mEvaluation(tf, E);
    const c5 = [...tf["5M"]];
    c5.push({
      time: c5[c5.length - 1]!.time + 300_000,
      open: 999,
      high: 1000,
      low: 998,
      close: 999,
      volume: 1,
    });
    const b = buildStructuralSnapshotAt5mEvaluation({ ...tf, "5M": c5 }, E);
    assert.deepEqual(a?.timeframes["5M"].trendContext, b?.timeframes["5M"].trendContext);
    assert.deepEqual(
      a?.timeframes["5M"].latestHighPair?.latest.barIndex,
      b?.timeframes["5M"].latestHighPair?.latest.barIndex
    );
  });

  it("pair and leg metrics on detected cases", () => {
    const symbol: OpportunityRadarSymbol = "ETHUSDT";
    const cases = scanHistorical5mBullishCases(symbol, byTf());
    if (cases[0]) {
      assert.ok(cases[0].activeLeg.band == null || cases[0].activeLeg.atrNormalized != null);
      assert.ok(cases[0].mtfContext);
    }
  });

  it("MTF classification and transition fields", () => {
    const cases = scanHistorical5mBullishCases("SOLUSDT", byTf());
    for (const c of cases.slice(0, 3)) {
      assert.ok(c.transition);
      assert.ok(c.decisionRelevance);
    }
  });

  it("chart index preservation on case", () => {
    const cases = scanHistorical5mBullishCases("BNBUSDT", byTf());
    const c = cases[0];
    if (c) {
      assert.equal(c.chartVerification.highPairIndicesMatchSnapshot, true);
      assert.equal(c.chartVerification.lowPairIndicesMatchSnapshot, true);
    }
  });

  it("report build over nine symbols", () => {
    const symbolCandles = Object.fromEntries(
      OPPORTUNITY_RADAR_SYMBOLS.map((s) => [s, byTf()])
    );
    const report = build5mBullishReplayReport({
      evaluationTime: "2026-01-01T00:00:00.000Z",
      symbols: OPPORTUNITY_RADAR_SYMBOLS,
      symbolCandles,
    });
    assert.equal(report.symbolsFetchedOk, 9);
    assert.ok(report.distributions.hhPair.count >= 0);
  });

  it("evaluator regression unchanged", () => {
    const symbol: OpportunityRadarSymbol = "BTCUSDT";
    const tf = byTf();
    const opts = { nowUtc: "2026-01-01T12:00:00.000Z" as const };
    const before = evaluateOpportunityCandidatesFromCandles(symbol, tf, opts);
    trendAt5mEvalBar(tf, 90);
    build5mBullishReplayReport({
      evaluationTime: "2026-01-01T00:00:00.000Z",
      symbols: [symbol],
      symbolCandles: { [symbol]: tf },
    });
    const after = evaluateOpportunityCandidatesFromCandles(symbol, tf, opts);
    assert.deepEqual(before, after);
  });
});
