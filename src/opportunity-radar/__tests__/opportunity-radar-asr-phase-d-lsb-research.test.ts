import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  buildPhaseDLsbCandidates,
  compareLsbToManual,
  classifyLsbStructuralIdentity,
  LSB_FAMILY_IDS,
  buildPhaseDReport,
} from "../opportunity-radar-asr-phase-d-lsb-research";
import { buildMarketStructureSnapshotAtBar } from "../../wave/market-structure/market-structure-snapshot";
import { OPPORTUNITY_RADAR_SWING_CONFIG } from "../opportunity-radar-config";
import { buildStructuralSnapshotFromCandles } from "../opportunity-radar-structure";
import type { AsrManualLabelEntry } from "../opportunity-radar-asr-manual-dataset";
import { doubleBoundaryMatchRate } from "../opportunity-radar-asr-phase-c-research";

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

describe("ASR Phase D LSB research", () => {
  it("generates all LSB family slots", () => {
    const candles = series(80);
    const msl = buildMarketStructureSnapshotAtBar({
      candles,
      evaluationBarIndex: 79,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    });
    const structural = buildStructuralSnapshotFromCandles(
      { "4H": candles, "1H": candles, "15M": candles, "5M": candles },
      "BTCUSDT"
    );
    const c = buildPhaseDLsbCandidates(structural.timeframes["4H"], msl, candles);
    for (const id of LSB_FAMILY_IDS) {
      assert.ok(id in c);
    }
  });

  it("LOW_PAIR_FROM uses latest low pair from side when available", () => {
    const candles = series(80);
    const msl = buildMarketStructureSnapshotAtBar({
      candles,
      evaluationBarIndex: 79,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    });
    const structural = buildStructuralSnapshotFromCandles(
      { "4H": candles, "1H": candles, "15M": candles, "5M": candles },
      "ETHUSDT"
    );
    const lo = structural.timeframes["4H"].latestLowPair;
    const c = buildPhaseDLsbCandidates(structural.timeframes["4H"], msl, candles);
    if (lo?.previous.price != null) {
      assert.equal(c.LSB_B_LOW_PAIR_FROM.price, lo.previous.price);
    }
  });

  it("directional bias and ATR normalization", () => {
    const manual = {
      lsb: 90,
      lsbSource: "RANGE_BOUNDARY",
    } as AsrManualLabelEntry;
    const candidate = {
      candidateType: "LSB_C_RANGE_BOUNDARY_LOW" as const,
      price: 95,
      available: true,
      sourceTimestamp: null,
      sourceSwingIndex: 1,
      sourceSignificance: null,
      structureLabel: null,
      pairFromIndex: null,
      pairToIndex: null,
      activeRangeFloorSubSource: null,
      wickExtremeAtSwing: null,
      closeAtSwing: null,
      swingPriceVsWick: null,
    };
    const m = compareLsbToManual(manual, candidate, 2);
    assert.equal(m.directionalBias, "ABOVE_MANUAL");
    assert.equal(m.atrNormalizedError, 2.5);
  });

  it("structural identity for RANGE_BOUNDARY close match", () => {
    const manual = { lsbSource: "RANGE_BOUNDARY" } as AsrManualLabelEntry;
    const id = classifyLsbStructuralIdentity(
      manual,
      {
        candidateType: "LSB_B_LOW_PAIR_FROM",
        price: 1,
        available: true,
        sourceTimestamp: null,
        sourceSwingIndex: null,
        sourceSignificance: null,
        structureLabel: null,
        pairFromIndex: null,
        pairToIndex: null,
        activeRangeFloorSubSource: null,
        wickExtremeAtSwing: null,
        closeAtSwing: null,
        swingPriceVsWick: null,
      },
      0.1
    );
    assert.equal(id, "SAME_STRUCTURAL_FLOOR");
  });

  it("joint USB+LSB requires valid range", () => {
    const candles = series(50);
    const bySymbol = new Map([
      [
        "BTCUSDT" as const,
        {
          "4H": candles,
          "1H": candles,
          "15M": candles,
          "5M": candles,
        },
      ],
      [
        "AVAXUSDT" as const,
        {
          "4H": candles,
          "1H": candles,
          "15M": candles,
          "5M": candles,
        },
      ],
      [
        "ETHUSDT" as const,
        {
          "4H": candles,
          "1H": candles,
          "15M": candles,
          "5M": candles,
        },
      ],
      [
        "SOLUSDT" as const,
        {
          "4H": candles,
          "1H": candles,
          "15M": candles,
          "5M": candles,
        },
      ],
    ]);
    const report = buildPhaseDReport(bySymbol);
    assert.ok(report.sampleCount >= 1);
    assert.ok(report.aggregateByFamily.LSB_A_PAIR_LOW);
  });

  it("threshold sensitivity helper", () => {
    const rows = [
      { usb: { errorAtr: 0.05 }, lsb: { errorAtr: 0.2 } },
    ] as Parameters<typeof doubleBoundaryMatchRate>[0];
    assert.equal(doubleBoundaryMatchRate(rows, 0.25), 1);
    assert.equal(doubleBoundaryMatchRate(rows, 0.1), 0);
  });

  it("missing manual lsb yields null errors", () => {
    const manual = { lsb: null, lsbSource: null } as AsrManualLabelEntry;
    const m = compareLsbToManual(manual, {
      candidateType: "LSB_A_PAIR_LOW",
      price: 1,
      available: true,
      sourceTimestamp: null,
      sourceSwingIndex: null,
      sourceSignificance: null,
      structureLabel: null,
      pairFromIndex: null,
      pairToIndex: null,
      activeRangeFloorSubSource: null,
      wickExtremeAtSwing: null,
      closeAtSwing: null,
      swingPriceVsWick: null,
    }, 1);
    assert.equal(m.atrNormalizedError, null);
  });
});
