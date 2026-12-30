import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  OR_4H_STRUCTURAL_LAYER_PHASE9_SCHEMA,
  PHASE9_LAYER_CANDIDATES,
  buildPhase9StructuralLayerValidationReport,
} from "../opportunity-radar-4h-structural-layer-phase9-validation";
import {
  extractMslBaselineRows,
  filterStructuralLayerRows,
  OR_4H_STRUCTURAL_SWING_SCHEMA,
} from "../opportunity-radar-4h-structural-swing-research";

function synthCandles(n: number): Candle[] {
  const out: Candle[] = [];
  let price = 50_000;
  for (let i = 0; i < n; i++) {
    const wave = Math.sin(i / 4) * 800;
    price = 50_000 + i * 3 + wave;
    out.push({
      time: 1_700_000_000_000 + i * 14_400_000,
      open: price - 50,
      high: price + 600,
      low: price - 600,
      close: price,
      volume: 100,
    });
  }
  return out;
}

describe("phase-9 4h structural layer cross-coin validation", () => {
  it("defines layer candidates including D1.0_12", () => {
    const ids = PHASE9_LAYER_CANDIDATES.map((c) => c.modelId);
    assert.ok(ids.includes("D1.0_12"));
    assert.ok(ids.includes("D0.75_12"));
    assert.ok(ids.includes("CURRENT_MSL"));
  });

  it("less aggressive D yields more swings than D1.0_12 on synthetic data", () => {
    const c = synthCandles(320);
    const { rows } = extractMslBaselineRows(c);
    if (rows.length < 5) {
      return;
    }
    const strict = filterStructuralLayerRows(rows, 1.0, 12);
    const mild = filterStructuralLayerRows(rows, 0.75, 10);
    assert.ok(mild.length >= strict.length);
  });

  it("nine-coin report schema and production gate", () => {
    const c = synthCandles(320);
    const bySym = Object.fromEntries(
      ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "LINKUSDT", "SUIUSDT", "AAVEUSDT", "ZECUSDT", "AVAXUSDT"].map(
        (s) => [s, c]
      )
    ) as Record<string, Candle[]>;
    const report = buildPhase9StructuralLayerValidationReport(bySym as never);
    assert.equal(report.schemaVersion, OR_4H_STRUCTURAL_LAYER_PHASE9_SCHEMA);
    assert.equal(report.productionImplementationAllowed, false);
    assert.equal(report.coinRows.length, 9);
    assert.equal(report.crossCoinTable.length, PHASE9_LAYER_CANDIDATES.length);
    assert.equal(report.productionSafety.mslChanged, "NO");
  });

  it("cross-coin table sorted by generalization score", () => {
    const c = synthCandles(320);
    const report = buildPhase9StructuralLayerValidationReport({ BTCUSDT: c } as never);
    const scores = report.crossCoinTable.map((x) => x.generalizationScore);
    assert.ok(scores[0]! >= scores[scores.length - 1]!);
  });

  it(
    "integration JSON when present",
    { skip: !existsSync("out/or-4h-structural-layer-phase9-validation.json") },
    () => {
      const raw = JSON.parse(
        readFileSync("out/or-4h-structural-layer-phase9-validation.json", "utf8")
      ) as { coinRows: unknown[]; recommendation: { generalizedModelId: string } };
      assert.equal(raw.coinRows.length, 9);
      assert.ok(raw.recommendation.generalizedModelId);
    }
  );

  it("look-ahead: selection does not use future", () => {
    const report = buildPhase9StructuralLayerValidationReport({ BTCUSDT: synthCandles(320) } as never);
    assert.equal(report.lookAhead.selectionUsesFuture, false);
  });

  it("ties to phase-8 research schema", () => {
    assert.equal(OR_4H_STRUCTURAL_SWING_SCHEMA, "4H_STRUCTURAL_SWING_RESEARCH_V1");
  });
});
