import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  buildJointMetrics,
  buildLsbCandidates,
  buildUsbCandidates,
  doubleBoundaryMatchRate,
  USB_CANDIDATE_IDS,
  LSB_CANDIDATE_IDS,
} from "../opportunity-radar-asr-phase-c-research";
import { buildMarketStructureSnapshotAtBar } from "../../wave/market-structure/market-structure-snapshot";
import { OPPORTUNITY_RADAR_SWING_CONFIG } from "../opportunity-radar-config";
import { buildStructuralSnapshotFromCandles } from "../opportunity-radar-structure";
import type { AsrManualLabelEntry } from "../opportunity-radar-asr-manual-dataset";

function candle(i: number, base: number): Candle {
  return {
    time: i * 3_600_000,
    open: base,
    high: base + 1,
    low: base - 1,
    close: base + 0.2,
    volume: 1,
  };
}

function series(n: number): Candle[] {
  return Array.from({ length: n }, (_, i) => candle(i, 100 + i * 0.3));
}

describe("ASR Phase C research", () => {
  it("generates all USB and LSB candidate slots", () => {
    const candles = series(60);
    const msl = buildMarketStructureSnapshotAtBar({
      candles,
      evaluationBarIndex: 59,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
      timeframeId: "1H",
    });
    const structural = buildStructuralSnapshotFromCandles(
      { "4H": candles, "1H": candles, "15M": candles, "5M": candles },
      "BTCUSDT"
    );
    const tf = structural.timeframes["1H"];
    const u = buildUsbCandidates(tf, msl);
    const l = buildLsbCandidates(tf, msl);
    assert.equal(USB_CANDIDATE_IDS.length, 7);
    assert.equal(LSB_CANDIDATE_IDS.length, 7);
    for (const id of USB_CANDIDATE_IDS) {
      assert.ok(id in u);
    }
    for (const id of LSB_CANDIDATE_IDS) {
      assert.ok(id in l);
    }
  });

  it("joint metrics require USB > LSB", () => {
    const manual = {
      usb: 110,
      lsb: 90,
      usbSource: "PAIR_ENVELOPE",
      lsbSource: "PAIR_ENVELOPE",
    } as AsrManualLabelEntry;
    const invalid = buildJointMetrics(
      manual,
      105,
      108,
      { candidateType: "U1", price: 105, available: true, swingIndex: 1, structureLabel: null, significanceBand: null, sourceType: "t" },
      { candidateType: "L1", price: 108, available: true, swingIndex: 2, structureLabel: null, significanceBand: null, sourceType: "t" },
      2
    );
    assert.equal(invalid, null);
    const ok = buildJointMetrics(
      manual,
      108,
      92,
      { candidateType: "U1", price: 108, available: true, swingIndex: 1, structureLabel: null, significanceBand: null, sourceType: "t" },
      { candidateType: "L1", price: 92, available: true, swingIndex: 2, structureLabel: null, significanceBand: null, sourceType: "t" },
      2
    );
    assert.ok(ok);
    assert.ok((ok!.jointErrorAtrSum ?? 0) > 0);
  });

  it("double boundary match rate respects threshold", () => {
    const rows = [
      {
        usb: { errorAtr: 0.1 },
        lsb: { errorAtr: 0.2 },
      },
      {
        usb: { errorAtr: 0.4 },
        lsb: { errorAtr: 0.1 },
      },
    ] as Parameters<typeof doubleBoundaryMatchRate>[0];
    assert.equal(doubleBoundaryMatchRate(rows, 0.25), 0.5);
    assert.equal(doubleBoundaryMatchRate(rows, 0.15), 0);
  });

  it("range width and LSB upward bias fields", () => {
    const manual = {
      usb: 100,
      lsb: 90,
      usbSource: "PAIR_ENVELOPE",
      lsbSource: "RANGE_BOUNDARY",
    } as AsrManualLabelEntry;
    const j = buildJointMetrics(
      manual,
      100,
      95,
      { candidateType: "U1", price: 100, available: true, swingIndex: 1, structureLabel: null, significanceBand: null, sourceType: "pair_high_max" },
      { candidateType: "L1", price: 95, available: true, swingIndex: 2, structureLabel: null, significanceBand: null, sourceType: "pair_low_min" },
      2
    );
    assert.ok(j);
    assert.equal(j!.manualRange, 10);
    assert.equal(j!.proxyRange, 5);
    assert.equal(j!.rangeErrorPercent, 50);
    assert.equal(j!.lsbBias, "ABOVE_MANUAL");
  });

  it("protected low candidate unavailable when empty", () => {
    const candles = series(40);
    const msl = buildMarketStructureSnapshotAtBar({
      candles,
      evaluationBarIndex: 39,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
      timeframeId: "4H",
    });
    const structural = buildStructuralSnapshotFromCandles(
      { "4H": candles, "1H": candles, "15M": candles, "5M": candles },
      "ETHUSDT"
    );
    const l = buildLsbCandidates(structural.timeframes["4H"], msl);
    if (msl.protected.protectedLows.length === 0) {
      assert.equal(l.L6_PROTECTED_LOW.available, false);
    }
  });
});
