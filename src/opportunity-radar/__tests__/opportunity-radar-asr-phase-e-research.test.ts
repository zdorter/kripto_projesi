import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  allPhaseECandidateIds,
  buildBoundedFloorCandidates,
  resolveBoundedFloorRefs,
  probeManualWickPivot,
  buildPhaseEReport,
  BOUNDED_FLOOR_IDS,
  PRICE_BASIS_IDS,
} from "../opportunity-radar-asr-phase-e-research";
import { buildMarketStructureSnapshotAtBar } from "../../wave/market-structure/market-structure-snapshot";
import { OPPORTUNITY_RADAR_SWING_CONFIG } from "../opportunity-radar-config";
import { buildStructuralSnapshotFromCandles } from "../opportunity-radar-structure";
import type { AsrManualLabelEntry } from "../opportunity-radar-asr-manual-dataset";

function candle(i: number, base: number): Candle {
  return {
    time: i * 3_600_000,
    open: base,
    high: base + 1,
    low: base - 1.5,
    close: base - 0.3,
    volume: 1,
  };
}

function series(n: number): Candle[] {
  return Array.from({ length: n }, (_, i) => candle(i, 100 + i * 0.3));
}

describe("ASR Phase E bounded floor research", () => {
  it("generates 10 floors x 3 basis candidates", () => {
    assert.equal(allPhaseECandidateIds().length, BOUNDED_FLOOR_IDS.length * PRICE_BASIS_IDS.length);
  });

  it("LAST1_PAIR_FROM and wick basis differ from pivot", () => {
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
    const refs = resolveBoundedFloorRefs(msl, structural.timeframes["4H"]);
    const c = buildBoundedFloorCandidates(refs, candles, 1);
    const fromPivot = c["BF01_LAST1_PAIR_FROM__PIVOT"];
    const fromWick = c["BF01_LAST1_PAIR_FROM__WICK"];
    if (fromPivot.available && fromWick.available) {
      assert.ok(fromWick.price! <= fromPivot.price!);
    }
  });

  it("wick pivot probe picks basis", () => {
    const candles = series(80);
    const msl = buildMarketStructureSnapshotAtBar({
      candles,
      evaluationBarIndex: 79,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    });
    const low = msl.confirmedSwings.find((s) => s.type === "LOW");
    if (!low) {
      assert.equal(probeManualWickPivot({ lsb: 1 } as AsrManualLabelEntry, msl, candles, 2), null);
      return;
    }
    const p = probeManualWickPivot({ lsb: low.price } as AsrManualLabelEntry, msl, candles, 2);
    assert.ok(p?.closestBasis);
  });

  it("buildPhaseEReport aggregates cross-coin", () => {
    const candles = series(90);
    const map = new Map([
      ["AVAXUSDT" as const, { "4H": candles, "1H": candles, "15M": candles, "5M": candles }],
      ["BTCUSDT" as const, { "4H": candles, "1H": candles, "15M": candles, "5M": candles }],
      ["ETHUSDT" as const, { "4H": candles, "1H": candles, "15M": candles, "5M": candles }],
      ["SOLUSDT" as const, { "4H": candles, "1H": candles, "15M": candles, "5M": candles }],
    ]);
    const report = buildPhaseEReport(map);
    assert.equal(report.sampleCount, 12);
    assert.ok(report.aggregateByFloor.BF01_LAST1_PAIR_FROM);
  });
});
