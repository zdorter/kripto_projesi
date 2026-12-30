import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  classifyReproducibilityCategory,
  computeAlgoReplayBoundary,
  deterministicReplayCheck,
  buildPhaseFReport,
  resolveEvaluationBarIndex,
  assessBoundaryAmbiguity,
} from "../opportunity-radar-asr-phase-f-research";
import { buildAsrManualLabelCatalogV1 } from "../opportunity-radar-asr-manual-dataset";
import { buildMarketStructureSnapshotAtBar } from "../../wave/market-structure/market-structure-snapshot";
import { OPPORTUNITY_RADAR_SWING_CONFIG } from "../opportunity-radar-config";
import { buildStructuralSnapshotFromCandles } from "../opportunity-radar-structure";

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

describe("ASR Phase F reproducibility research", () => {
  it("loads frozen reference labels only", () => {
    const refs = buildAsrManualLabelCatalogV1().filter((e) => e.status === "REFERENCE_LABEL");
    assert.equal(refs.length, 12);
  });

  it("classifies reproducibility categories", () => {
    assert.equal(classifyReproducibilityCategory(100, 100.1, 2, 1), "EXACT_REPRODUCIBLE");
    assert.equal(classifyReproducibilityCategory(100, 100.4, 2, 1), "STRUCTURALLY_REPRODUCIBLE");
    assert.equal(classifyReproducibilityCategory(100, 110, 2, 4), "MULTIPLE_VALID_INTERPRETATIONS");
  });

  it("deterministic replay on algo stack", () => {
    const candles = series(90);
    const msl = buildMarketStructureSnapshotAtBar({
      candles,
      evaluationBarIndex: 89,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    });
    const structural = buildStructuralSnapshotFromCandles(
      { "4H": candles, "1H": candles, "15M": candles, "5M": candles },
      "BTCUSDT"
    );
    assert.equal(
      deterministicReplayCheck(structural.timeframes["4H"], msl, candles),
      true
    );
    const a = computeAlgoReplayBoundary(structural.timeframes["4H"], msl, candles);
    const b = computeAlgoReplayBoundary(structural.timeframes["4H"], msl, candles);
    assert.equal(a.usb, b.usb);
    assert.equal(a.lsb, b.lsb);
  });

  it("ambiguity assessment returns levels", () => {
    const candles = series(90);
    const manual = buildAsrManualLabelCatalogV1().find(
      (e) => e.symbol === "BTCUSDT" && e.timeframeId === "1H"
    )!;
    const E = resolveEvaluationBarIndex(candles, manual);
    const msl = buildMarketStructureSnapshotAtBar({
      candles,
      evaluationBarIndex: E,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    });
    const structural = buildStructuralSnapshotFromCandles(
      { "4H": candles, "1H": candles, "15M": candles, "5M": candles },
      "BTCUSDT"
    );
    const amb = assessBoundaryAmbiguity(
      manual,
      structural.timeframes["1H"],
      msl,
      candles,
      2
    );
    assert.ok(["NONE", "LOW", "MEDIUM", "HIGH"].includes(amb.boundary));
  });

  it("buildPhaseFReport handles missing symbol map entries", () => {
    const candles = series(120);
    const map = new Map([
      ["AVAXUSDT" as const, { "4H": candles, "1H": candles, "15M": candles, "5M": candles }],
      ["BTCUSDT" as const, { "4H": candles, "1H": candles, "15M": candles, "5M": candles }],
      ["ETHUSDT" as const, { "4H": candles, "1H": candles, "15M": candles, "5M": candles }],
      ["SOLUSDT" as const, { "4H": candles, "1H": candles, "15M": candles, "5M": candles }],
    ]);
    const report = buildPhaseFReport(map);
    assert.equal(report.sampleCount, 12);
    assert.ok(report.hypotheses.H_F1_deterministic_replay.pass);
  });
});
