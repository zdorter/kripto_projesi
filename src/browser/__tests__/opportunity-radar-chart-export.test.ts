import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildOpportunityChartPngFileName } from "../opportunity-radar-chart-export";

describe("opportunity-radar chart export", () => {
  it("builds a stable png file name from symbol and timeframe", () => {
    const name = buildOpportunityChartPngFileName(
      "BTC",
      "4H",
      new Date("2026-11-05T10:00:00.000Z")
    );
    assert.equal(name, "opportunity-radar_BTC_4H_2026-11-05.png");
  });

  it("sanitizes unusual symbol characters", () => {
    const name = buildOpportunityChartPngFileName("FOO/BAR", "1H");
    assert.match(name, /opportunity-radar_FOO_BAR_1H_/);
  });
});
