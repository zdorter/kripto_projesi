import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  assessD1D2Relationship,
  assessProductionCompatibility,
  buildBtcUsdt4hPhase6cManualZoneSemanticsReport,
  buildZoneInteractionRows,
  findFirstMeaningfulReaction,
  findFirstMilestone,
  MANUAL_D1,
  MANUAL_D2,
} from "../opportunity-radar-supply-demand-phase6c-manual-zone-semantics";
import { intervalWidth, manualZoneInterval } from "../opportunity-radar-supply-demand-phase6a-audit";

function c(open: number, close: number, t: number, low?: number, high?: number): Candle {
  return {
    time: t,
    open,
    close,
    low: low ?? Math.min(open, close) - 100,
    high: high ?? Math.max(open, close) + 100,
    volume: 1,
  };
}

describe("S/D Phase 6C manual zone semantics", () => {
  it("D1 and D2 geometry", () => {
    assert.equal(intervalWidth(manualZoneInterval(MANUAL_D1)), 800);
    assert.equal(intervalWidth(manualZoneInterval(MANUAL_D2)), 1100);
    assert.equal(MANUAL_D1.zoneUpper, MANUAL_D2.zoneLower);
  });

  it("first touch detection", () => {
    const candles: Candle[] = [
      c(80000, 80100, 1),
      c(80100, 80200, 2),
      c(80200, 76000, 3, 75500, 80300),
    ];
    const rows = buildZoneInteractionRows(candles, 75700, 76500);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.index, 2);
    const touch = findFirstMilestone(rows, "FIRST_WICK_TOUCH");
    assert.ok(touch);
  });

  it("origin vs first reaction distinction", () => {
    const start = Date.parse("2026-01-01T00:00:00.000Z");
    const candles: Candle[] = Array.from({ length: 55 }, (_, i) =>
      c(90000, 90000, start + i * 14_400_000, 89900, 90100)
    );
    candles.push(c(90000, 75800, start + 55 * 14_400_000, 75600, 90100));
    candles.push(c(75800, 78000, start + 56 * 14_400_000, 75700, 78100));
    const rows = buildZoneInteractionRows(candles, 75700, 76500);
    const reaction = findFirstMeaningfulReaction(candles, rows);
    assert.ok(reaction);
    assert.ok(reaction!.index > rows[0]!.index);
  });

  it("shared 76.5K boundary between D1 and D2", () => {
    assert.equal(MANUAL_D1.zoneUpper, 76500);
    assert.equal(MANUAL_D2.zoneLower, 76500);
  });

  it("D1/D2 separation heuristic", () => {
    const base = buildBtcUsdt4hPhase6cManualZoneSemanticsReport(
      Array.from({ length: 80 }, (_, i) => c(80000 - i * 10, 79900 - i * 10, i * 1e6))
    );
    assert.ok(["SEPARATE", "SAME_REGION", "UNCLEAR"].includes(base.d1D2Relationship));
  });

  it("production compatibility returns NEITHER without candidates", () => {
    assert.equal(
      assessProductionCompatibility({ lower: 75700, upper: 76500 }, []),
      "NEITHER"
    );
  });

  it("report marks screenshot origin unverified", () => {
    const report = buildBtcUsdt4hPhase6cManualZoneSemanticsReport(
      Array.from({ length: 80 }, (_, i) => c(82000, 82100, Date.parse("2026-09-01T00:00:00Z") + i * 14400000))
    );
    assert.equal(report.screenshotAvailable, false);
    assert.equal(report.d1.originTimeFromScreenshot, "ORIGIN_TIME_UNVERIFIED");
    assert.equal(report.productionCodeChanged, false);
    assert.equal(report.answers.q5_productionChange, "NO_CHANGE");
  });

  it("classification and confidence fields exist", () => {
    const report = buildBtcUsdt4hPhase6cManualZoneSemanticsReport(
      Array.from({ length: 80 }, (_, i) => c(82000, 82100, Date.parse("2026-09-01T00:00:00Z") + i * 14400000))
    );
    assert.ok(report.d1.classification);
    assert.ok(report.d2.confidence);
  });
});
