import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  OR_4H_STRUCTURAL_LAYER_PHASE10_SCHEMA,
  STRUCTURAL_LAYER_RULE_D1_0_12,
  buildPhase10ProductionReadinessReport,
  verifyMslOutputInvariant,
  verifyProductionConsumersUntouched,
} from "../opportunity-radar-4h-structural-layer-production-readiness";
import { OPPORTUNITY_RADAR_SYMBOLS } from "../opportunity-radar-config";
import {
  filterStructuralLayerRows,
  extractMslBaselineRows,
} from "../opportunity-radar-4h-structural-swing-research";

function synthCandles(n: number): Candle[] {
  const out: Candle[] = [];
  let price = 60_000;
  for (let i = 0; i < n; i++) {
    const wave = Math.sin(i / 4) * 900;
    price = 60_000 + i * 4 + wave;
    out.push({
      time: 1_700_000_000_000 + i * 14_400_000,
      open: price - 80,
      high: price + 500,
      low: price - 500,
      close: price,
      volume: 100,
    });
  }
  return out;
}

describe("phase-10 structural layer production readiness", () => {
  it("D1.0_12 rule frozen", () => {
    assert.deepEqual(STRUCTURAL_LAYER_RULE_D1_0_12, { minAtr: 1.0, minBars: 12 });
  });

  it("MSL invariant under structural derivation", () => {
    const c = synthCandles(320);
    assert.equal(verifyMslOutputInvariant(c), true);
  });

  it("structural filtering + relabel deterministic", () => {
    const c = synthCandles(320);
    const { rows } = extractMslBaselineRows(c);
    const a = filterStructuralLayerRows(rows, 1.0, 12);
    const b = filterStructuralLayerRows(rows, 1.0, 12);
    assert.deepEqual(a.map((r) => r.pivotIndex), b.map((r) => r.pivotIndex));
  });

  it("BOS/CHoCH isolation — report marks raw MSL", () => {
    const report = buildPhase10ProductionReadinessReport({ BTCUSDT: synthCandles(320) } as never);
    assert.equal(report.bosChochUsesRawMsl, true);
  });

  it("trend / LONG CONTEXT isolation", () => {
    const c = synthCandles(320);
    const before = verifyProductionConsumersUntouched("BTCUSDT", c);
    filterStructuralLayerRows(extractMslBaselineRows(c).rows, 1, 12);
    const after = verifyProductionConsumersUntouched("BTCUSDT", c);
    assert.equal(before.longContextLabel, after.longContextLabel);
    assert.equal(before.mslTrend, after.mslTrend);
    assert.equal(before.chartMarkerCount, after.chartMarkerCount);
  });

  it("historical evaluator isolation flag", () => {
    const report = buildPhase10ProductionReadinessReport({ BTCUSDT: synthCandles(320) } as never);
    assert.equal(report.historicalEvaluatorIsolated, true);
  });

  it("look-ahead safe", () => {
    const report = buildPhase10ProductionReadinessReport({ BTCUSDT: synthCandles(320) } as never);
    assert.equal(report.lookAheadSafe, true);
  });

  it("nine-coin examples in full report", () => {
    const c = synthCandles(320);
    const bySym = Object.fromEntries(
      OPPORTUNITY_RADAR_SYMBOLS.map((s) => [s, c])
    ) as Record<string, Candle[]>;
    const report = buildPhase10ProductionReadinessReport(bySym as never);
    assert.equal(report.schemaVersion, OR_4H_STRUCTURAL_LAYER_PHASE10_SCHEMA);
    assert.equal(report.productionImplementationAllowed, false);
    assert.equal(report.coinExamples.length, 9);
    assert.equal(report.productionSafety.mslChanged, "NO");
  });

  it(
    "integration JSON when present",
    { skip: !existsSync("out/or-4h-structural-layer-production-readiness.json") },
    () => {
      const raw = JSON.parse(
        readFileSync("out/or-4h-structural-layer-production-readiness.json", "utf8")
      ) as { decision: string; mslInvariantHolds: boolean };
      assert.ok(raw.decision);
      assert.equal(raw.mslInvariantHolds, true);
    }
  );
});
