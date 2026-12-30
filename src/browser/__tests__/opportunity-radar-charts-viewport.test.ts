import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  OPPORTUNITY_CHART_DEFAULT_VISIBLE_CANDLES,
  recentCandleLogicalVisibleRange,
} from "../opportunity-radar-charts";

describe("opportunity-radar chart viewport", () => {
  it("defaults to the most recent 60 candles when history is longer", () => {
    const range = recentCandleLogicalVisibleRange(500);
    assert.deepEqual(range, { from: 440, to: 499 });
  });

  it("shows all candles when history is shorter than the default window", () => {
    const range = recentCandleLogicalVisibleRange(42);
    assert.deepEqual(range, { from: 0, to: 41 });
  });

  it("returns null for empty history", () => {
    assert.equal(recentCandleLogicalVisibleRange(0), null);
  });

  it("uses 60 as the default window size constant", () => {
    assert.equal(OPPORTUNITY_CHART_DEFAULT_VISIBLE_CANDLES, 60);
  });
});
