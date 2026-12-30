import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatOpportunityChartCandleDateLocal,
  formatOpportunityChartCandleTimeLocal,
  formatOpportunityChartLwcTime,
  formatOpportunityChartLwcTickMark,
} from "../opportunity-radar-chart-time-format";
import {
  formatOpportunityDateLocal,
  formatOpportunityDateTimeLocal,
} from "../../opportunity-radar/opportunity-radar-display-format";

const AXIS_RE = /^\d{2}\/\d{2}\/\d{2}$/;
const INSPECT_RE = /^\d{2}\/\d{2}\/\d{2} \d{2}:\d{2}$/;

/** Local calendar components — matches chart `new Date(ms)` behavior. */
function localMs(y: number, mo: number, d: number, h: number, mi: number): number {
  return new Date(y, mo - 1, d, h, mi, 0, 0).getTime();
}

describe("opportunity-radar chart candle time display", () => {
  it("axis returns DD/MM/YY with leading zeros", () => {
    const ms = localMs(2026, 11, 6, 11, 0);
    assert.equal(formatOpportunityChartCandleDateLocal(ms), "06/11/26");
    assert.match(formatOpportunityChartCandleDateLocal(ms), AXIS_RE);
    assert.equal(formatOpportunityChartCandleDateLocal(localMs(2026, 2, 5, 0, 0)), "05/02/26");
  });

  it("hover returns DD/MM/YY HH:mm in 24-hour format", () => {
    const ms = localMs(2026, 11, 6, 11, 0);
    assert.equal(formatOpportunityChartCandleTimeLocal(ms), "06/11/26 11:00");
    assert.match(formatOpportunityChartCandleTimeLocal(ms), INSPECT_RE);
    assert.equal(formatOpportunityChartCandleTimeLocal(localMs(2026, 11, 12, 13, 15)), "12/11/26 13:15");
    assert.equal(formatOpportunityChartCandleTimeLocal(localMs(2026, 1, 8, 23, 5)), "08/01/26 23:05");
  });

  it("year is two digits; no AM/PM; no seconds", () => {
    const text = formatOpportunityChartCandleTimeLocal(localMs(2026, 11, 6, 14, 30));
    assert.ok(!/AM|PM/i.test(text));
    assert.ok(!/\d{2}:\d{2}:\d{2}/.test(text));
    assert.match(text, /\/26 /);
    assert.ok(!text.includes("2026"));
  });

  it("LWC time formatter uses candle epoch seconds without altering value", () => {
    const ms = localMs(2026, 11, 6, 11, 0);
    const sec = Math.floor(ms / 1000);
    assert.equal(formatOpportunityChartLwcTime(sec), formatOpportunityChartCandleTimeLocal(ms));
  });

  it("axis tick formatter is date only (no clock)", () => {
    const ms = localMs(2026, 11, 6, 11, 0);
    const sec = Math.floor(ms / 1000);
    const axis = formatOpportunityChartLwcTickMark(sec);
    const inspect = formatOpportunityChartLwcTime(sec);
    assert.equal(axis, "06/11/26");
    assert.equal(inspect, "06/11/26 11:00");
    assert.notEqual(axis, inspect);
  });

  it("same local day on 4H vs 1H shares axis date; inspect times differ", () => {
    const base = localMs(2026, 11, 6, 8, 0);
    const plus1h = base + 3_600_000;
    const plus15m = base + 900_000;
    const plus5m = base + 300_000;
    assert.equal(formatOpportunityChartLwcTickMark(Math.floor(base / 1000)), "06/11/26");
    assert.equal(formatOpportunityChartLwcTickMark(Math.floor(plus1h / 1000)), "06/11/26");
    assert.equal(formatOpportunityChartCandleTimeLocal(base), "06/11/26 08:00");
    assert.equal(formatOpportunityChartCandleTimeLocal(plus1h), "06/11/26 09:00");
    assert.equal(formatOpportunityChartCandleTimeLocal(plus15m), "06/11/26 08:15");
    assert.equal(formatOpportunityChartCandleTimeLocal(plus5m), "06/11/26 08:05");
  });

  it("chart formatters delegate to central OR display format", () => {
    const ms = localMs(2026, 6, 15, 10, 45);
    assert.equal(formatOpportunityChartCandleDateLocal(ms), formatOpportunityDateLocal(ms));
    assert.equal(formatOpportunityChartCandleTimeLocal(ms), formatOpportunityDateTimeLocal(ms));
  });
});
