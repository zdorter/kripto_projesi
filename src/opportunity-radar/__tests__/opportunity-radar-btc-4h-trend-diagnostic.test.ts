import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { flatCandles } from "../../wave/__tests__/test-helpers";
import {
  buildBtc4hTrendDiagnosticFromCandles,
  buildSwingSequence,
} from "../opportunity-radar-btc-4h-trend-diagnostic";
import { evaluateOpportunityCandidatesFromCandles } from "../opportunity-radar-evaluator";
import { OPPORTUNITY_RADAR_SWING_CONFIG } from "../opportunity-radar-config";

describe("opportunity-radar btc 4h trend diagnostic", () => {
  it("does not import into evaluator output shape", () => {
    const c = flatCandles(80, 100);
    for (let i = 0; i < c.length; i++) {
      const w = Math.sin(i / 5) * 8;
      c[i] = { ...c[i]!, high: 110 + w, low: 90 + w, open: 100 + w, close: 100 + w };
    }
    const byTf = { "4H": c, "1H": c, "15M": c, "5M": c };
    const before = evaluateOpportunityCandidatesFromCandles("BTCUSDT", byTf);
    buildBtc4hTrendDiagnosticFromCandles(c, "2026-01-01T00:00:00.000Z");
    const after = evaluateOpportunityCandidatesFromCandles("BTCUSDT", byTf);
    assert.deepEqual(before, after);
  });

  it("reports detectTrend path in codePath", () => {
    const c = flatCandles(60, 100);
    const r = buildBtc4hTrendDiagnosticFromCandles(c, "2026-01-01T00:00:00.000Z");
    assert.ok(r.codePath.some((p) => p.function === "detectTrend"));
    assert.equal(r.trendDecision.detectTrendResult, r.trendDecision.protectedTrendContext);
    assert.equal(r.shSlOrigin.slIsTrendInvalidation, false);
  });

  it("buildSwingSequence labels highs and lows", () => {
    const swings = [
      { index: 1, type: "HIGH" as const, price: 10, confirmed: true, time: 0, strength: 1 },
      { index: 3, type: "LOW" as const, price: 8, confirmed: true, time: 0, strength: 1 },
      { index: 5, type: "HIGH" as const, price: 12, confirmed: true, time: 0, strength: 1 },
    ];
    const rows = buildSwingSequence(swings, 2, 10);
    assert.equal(rows.length, 3);
    assert.equal(rows[2]!.structureLabel, "HH");
  });
});
