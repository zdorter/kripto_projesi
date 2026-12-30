import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { flatCandles } from "../../wave/__tests__/test-helpers";
import {
  build4hSnapshotAtWindow,
  scanHistorical4hBullishCases,
  mslTrendAt4hWindow,
} from "../opportunity-radar-4h-bullish-replay";
import { evaluateOpportunityCandidatesFromCandles } from "../opportunity-radar-evaluator";

function wave(n: number) {
  const c = flatCandles(n, 100);
  for (let i = 0; i < c.length; i++) {
    const w = Math.sin(i / 4) * 12;
    c[i] = { ...c[i]!, high: 115 + w, low: 85 + w, open: 100 + w, close: 100 + w };
  }
  return c;
}

describe("opportunity-radar 4h bullish replay", () => {
  it("context windows do not look ahead", () => {
    const c = wave(200);
    const E = 120;
    const a = build4hSnapshotAtWindow("BTCUSDT", c, E, 150);
    const c2 = [...c];
    c2.push({
      time: c2[c2.length - 1]!.time + 14_400_000,
      open: 50,
      high: 200,
      low: 40,
      close: 50,
      volume: 1,
    });
    const b = build4hSnapshotAtWindow("BTCUSDT", c2, E, 150);
    assert.equal(a?.mslTrend, b?.mslTrend);
  });

  it("scan returns array and evaluator unchanged", () => {
    const c = wave(180);
    const byTf = { "4H": c, "1H": c, "15M": c, "5M": c };
    const before = evaluateOpportunityCandidatesFromCandles("BTCUSDT", byTf);
    const cases = scanHistorical4hBullishCases("BTCUSDT", c, byTf);
    assert.ok(Array.isArray(cases));
    const after = evaluateOpportunityCandidatesFromCandles("BTCUSDT", byTf);
    assert.deepEqual(before, after);
  });

  it("mslTrendAt4hWindow helper", () => {
    const c = wave(160);
    const t = mslTrendAt4hWindow(c, 100, 150);
    assert.ok(t === "BULLISH" || t === "BEARISH" || t === "NEUTRAL" || t === null);
  });
});
