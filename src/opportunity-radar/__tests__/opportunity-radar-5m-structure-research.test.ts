import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { flatCandles } from "../../wave/__tests__/test-helpers";
import { OPPORTUNITY_RADAR_SYMBOLS } from "../opportunity-radar-config";
import { buildStructuralSnapshotFromCandles } from "../opportunity-radar-structure";
import {
  classifyStructureSignificanceBand,
} from "../opportunity-radar-structure-visual";
import {
  build5mStructureResearchReport,
  classify5mMtfContext,
  classifyDecisionRelevance,
  verifyChartIndices,
} from "../opportunity-radar-5m-structure-research";
import { evaluateOpportunityCandidatesFromCandles } from "../opportunity-radar-evaluator";
import { buildChartAnnotationPlan } from "../opportunity-radar-chart-annotations";
import type { OpportunityRadarSymbol } from "../opportunity-radar-types";

function wave(n: number) {
  const c = flatCandles(n, 100);
  for (let i = 0; i < c.length; i++) {
    const w = Math.sin(i / 7) * 6;
    c[i] = { ...c[i]!, open: 100 + w, high: 104 + w, low: 96 + w, close: 100 + w };
  }
  return c;
}

function byTf(symbol: OpportunityRadarSymbol) {
  return {
    "4H": wave(120),
    "1H": wave(120),
    "15M": wave(120),
    "5M": wave(120),
  };
}

describe("opportunity-radar 5m structure research (read-only)", () => {
  it("MICRO pair classification band threshold", () => {
    assert.equal(classifyStructureSignificanceBand(0.18), "MICRO");
    assert.equal(classifyStructureSignificanceBand(0.49), "MICRO");
  });

  it("LOCAL pair classification", () => {
    assert.equal(classifyStructureSignificanceBand(0.55), "LOCAL");
    assert.equal(classifyStructureSignificanceBand(0.99), "LOCAL");
  });

  it("STRUCTURAL pair classification", () => {
    assert.equal(classifyStructureSignificanceBand(1.2), "STRUCTURAL");
  });

  it("EXTENDED pair classification", () => {
    assert.equal(classifyStructureSignificanceBand(2.0), "EXTENDED");
  });

  it("pair vs leg profile and decision relevance", () => {
    const { relevance } = classifyDecisionRelevance({
      mtf: "FULL_ALIGNMENT",
      highBand: "MICRO",
      lowBand: "MICRO",
      legBand: "LOCAL",
    });
    assert.equal(relevance, "MICRO_LOW_SIGNIFICANCE");
  });

  it("bullish trend MTF FULL_ALIGNMENT", () => {
    const r = classify5mMtfContext("BULLISH", "BULLISH", "BULLISH", "BULLISH");
    assert.equal(r.context, "FULL_ALIGNMENT");
  });

  it("neutral mixed evidence MTF internal", () => {
    const r = classify5mMtfContext("NEUTRAL", "NEUTRAL", "NEUTRAL", "BULLISH");
    assert.equal(r.context, "INTERNAL_BULLISH");
  });

  it("bearish 5M trend MTF placeholder", () => {
    const r = classify5mMtfContext("BEARISH", "BEARISH", "BEARISH", "BEARISH");
    assert.equal(r.context, "NO_CLEAR_HIERARCHY");
  });

  it("MTF LTF recovery when 15M bearish", () => {
    const r = classify5mMtfContext("NEUTRAL", "BULLISH", "BEARISH", "BULLISH");
    assert.equal(r.context, "LTF_RECOVERY");
  });

  it("chart index preservation vs annotation plan", () => {
    const symbol: OpportunityRadarSymbol = "BTCUSDT";
    const candles = byTf(symbol)["5M"];
    const snap = buildStructuralSnapshotFromCandles(byTf(symbol)).timeframes["5M"];
    const v = verifyChartIndices(symbol, snap, candles);
    assert.equal(v.highPairIndicesMatchSnapshot, true);
    assert.equal(v.lowPairIndicesMatchSnapshot, true);
    const plan = buildChartAnnotationPlan(snap, candles);
    if (snap.latestHighPair?.previous.barIndex != null) {
      assert.ok(plan.markers.some((m) => m.barIndex === snap.latestHighPair!.previous.barIndex));
    }
  });

  it("research report processes nine symbols with 5M distributions", () => {
    const symbolCandles = Object.fromEntries(
      OPPORTUNITY_RADAR_SYMBOLS.map((s) => [s, byTf(s)])
    );
    const report = build5mStructureResearchReport({
      evaluationTime: "2026-01-01T00:00:00.000Z",
      symbols: OPPORTUNITY_RADAR_SYMBOLS,
      symbolCandles,
    });
    assert.equal(report.symbolsFetchedOk, 9);
    assert.equal(report.allCells5m.length, 9);
    assert.ok(report.distribution5m.highPair.count === 9);
    assert.ok(Object.keys(report.researchAnswers).length >= 8);
  });

  it("no modification of evaluator output", () => {
    const symbol: OpportunityRadarSymbol = "ETHUSDT";
    const tf = byTf(symbol);
    const opts = { nowUtc: "2026-01-01T12:00:00.000Z" as const };
    const before = evaluateOpportunityCandidatesFromCandles(symbol, tf, opts);
    build5mStructureResearchReport({
      evaluationTime: "2026-01-01T00:00:00.000Z",
      symbols: [symbol],
      symbolCandles: { [symbol]: tf },
    });
    const after = evaluateOpportunityCandidatesFromCandles(symbol, tf, opts);
    assert.deepEqual(before, after);
  });
});
