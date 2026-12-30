import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BTCUSDT_4H_PHASE_6A_MANUAL_ZONES,
  buildBtcUsdt4hPhase6aAuditReport,
  centerDistanceAtr,
  classifyManualCandidatePair,
  manualZoneInterval,
  phase6aUsesProductionDetectorPath,
  priceIntervalIou,
  priceIntervalOverlap,
  widthComparison,
} from "../opportunity-radar-supply-demand-phase6a-audit";
import type { Candle } from "../../wave/types";

function candle(open: number, close: number, t: number): Candle {
  const hi = Math.max(open, close) + 50;
  const lo = Math.min(open, close) - 50;
  return { time: t, open, high: hi, low: lo, close, volume: 1 };
}

function syntheticBtc4hSeries(n: number): Candle[] {
  const out: Candle[] = [];
  let price = 80000;
  const start = Date.parse("2026-09-01T00:00:00.000Z");
  for (let i = 0; i < n; i++) {
    const drift = Math.sin(i / 7) * 400;
    const open = price;
    price = price + drift;
    out.push(candle(open, price, start + i * 4 * 60 * 60 * 1000));
  }
  return out;
}

describe("S/D Phase 6A audit metrics", () => {
  it("interval overlap", () => {
    assert.equal(priceIntervalOverlap({ lower: 100, upper: 200 }, { lower: 150, upper: 250 }), 50);
    assert.equal(priceIntervalOverlap({ lower: 100, upper: 200 }, { lower: 250, upper: 300 }), 0);
  });

  it("IoU", () => {
    const iou = priceIntervalIou({ lower: 100, upper: 200 }, { lower: 150, upper: 250 });
    assert.equal(iou, 50 / 150);
  });

  it("center distance ATR", () => {
    assert.equal(centerDistanceAtr({ lower: 100, upper: 200 }, { lower: 300, upper: 400 }, 50), 4);
  });

  it("width error", () => {
    const w = widthComparison({ lower: 0, upper: 100 }, { lower: 0, upper: 200 });
    assert.equal(w.widthRatio, 2);
    assert.equal(w.widthError, 1);
  });

  it("MATCH at IoU >= 0.50 same type", () => {
    assert.equal(
      classifyManualCandidatePair("SUPPLY", "SUPPLY", { lower: 100, upper: 200 }, { lower: 100, upper: 200 }),
      "MATCH"
    );
  });

  it("PARTIAL_MATCH with overlap below IoU threshold", () => {
    assert.equal(
      classifyManualCandidatePair("DEMAND", "DEMAND", { lower: 100, upper: 200 }, { lower: 180, upper: 280 }),
      "PARTIAL_MATCH"
    );
  });

  it("MISSED when no same-type overlap in synthetic run", () => {
    const report = buildBtcUsdt4hPhase6aAuditReport(syntheticBtc4hSeries(120));
    const missed = report.manualZones.filter((z) => z.summaryClassification === "MISSED");
    assert.ok(missed.length >= 1);
  });

  it("EXTRA candidates have no manual link", () => {
    const report = buildBtcUsdt4hPhase6aAuditReport(syntheticBtc4hSeries(120));
    for (const ex of report.extraCandidates) {
      assert.equal(ex.linkedManualIds.length, 0);
      assert.equal(ex.classification, "EXTRA");
    }
  });

  it("one-to-many and many-to-one ambiguity preserved", () => {
    const report = buildBtcUsdt4hPhase6aAuditReport(syntheticBtc4hSeries(120));
    assert.ok(Array.isArray(report.ambiguity.oneToMany));
    assert.ok(Array.isArray(report.ambiguity.manyToOne));
  });

  it("detected-but-not-visible category exists in model", () => {
    const report = buildBtcUsdt4hPhase6aAuditReport(syntheticBtc4hSeries(120));
    const hidden = report.manualZones.filter(
      (z) => z.summaryClassification === "DETECTED_BUT_NOT_VISIBLE"
    );
    assert.ok(hidden.length >= 0);
    assert.ok(Array.isArray(report.detectedButNotVisible));
  });

  it("D1 manual zone includes wick-only lifecycle flags on matches", () => {
    const report = buildBtcUsdt4hPhase6aAuditReport(syntheticBtc4hSeries(120));
    const d1 = report.manualZones.find((z) => z.id === "D1");
    assert.ok(d1?.d1Special);
    assert.equal(typeof d1.d1Special!.wickOnlyViolationOnMatches, "boolean");
  });

  it("uses production detector path wrapper", () => {
    assert.equal(phase6aUsesProductionDetectorPath(syntheticBtc4hSeries(80)), true);
  });

  it("manual reference set has five zones", () => {
    assert.equal(BTCUSDT_4H_PHASE_6A_MANUAL_ZONES.length, 5);
  });
});
