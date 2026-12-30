import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { flatCandles } from "../../wave/__tests__/test-helpers";
import { buildMarketStructureSnapshotAtBar } from "../../wave/market-structure/market-structure-snapshot";
import { OPPORTUNITY_RADAR_SWING_CONFIG, closedEvaluationBarIndex } from "../opportunity-radar-config";
import { buildTimeframeStructureSnapshot } from "../opportunity-radar-structure";
import {
  evaluateOpportunityCandidatesFromCandles,
  evaluateOpportunityFromCandles,
} from "../opportunity-radar-evaluator";
import {
  activeLegFromSwings,
  aggregatePairsByTimeframe,
  bandDistribution,
  buildStructuralValidationReport,
  buildValidationCell,
  numericAggregate,
  pairRowFromSnapshot,
  resolveActiveLegSwings,
  trendValidationFromSnapshot,
} from "../opportunity-radar-structural-validation";
import { classifyStructureSignificanceBand as bandFromVisual } from "../opportunity-radar-structure-visual";
import type { OpportunityRadarSymbol } from "../opportunity-radar-types";

function waveCandles(n: number): ReturnType<typeof flatCandles> {
  const base = flatCandles(n, 100);
  for (let i = 0; i < base.length; i++) {
    const w = Math.sin(i / 6) * 8;
    base[i] = {
      ...base[i]!,
      open: 100 + w,
      high: 105 + w,
      low: 95 + w,
      close: 100 + w,
    };
  }
  return base;
}

describe("opportunity-radar structural validation diagnostic", () => {
  it("1–2: pair extraction and high pair ATR from snapshot", () => {
    const candles = waveCandles(120);
    const snap = buildTimeframeStructureSnapshot("1H", candles);
    const row = pairRowFromSnapshot("BTCUSDT", snap, "HIGH");
    if (snap.latestHighPair && row) {
      assert.equal(row.previousBarIndex, snap.latestHighPair.previous.barIndex);
      assert.equal(row.latestBarIndex, snap.latestHighPair.latest.barIndex);
      assert.equal(row.label, snap.latestHighPair.structureLabel);
      assert.equal(row.atrNormalizedDifference, snap.latestHighPairMetrics?.atrNormalized ?? null);
    }
  });

  it("3: low pair ATR calculation", () => {
    const candles = waveCandles(120);
    const snap = buildTimeframeStructureSnapshot("15M", candles);
    const row = pairRowFromSnapshot("ETHUSDT", snap, "LOW");
    if (row) {
      assert.equal(row.pairKind, "LOW");
      assert.equal(row.atrNormalizedDifference, snap.latestLowPairMetrics?.atrNormalized ?? null);
    }
  });

  it("4: bar distance matches snapshot metrics", () => {
    const candles = waveCandles(100);
    const snap = buildTimeframeStructureSnapshot("5M", candles);
    const high = pairRowFromSnapshot("BTCUSDT", snap, "HIGH");
    if (high && snap.latestHighPair) {
      assert.equal(
        high.barsBetween,
        snap.latestHighPair.latest.barIndex! - snap.latestHighPair.previous.barIndex!
      );
    }
  });

  it("5: active leg calculation from confirmed swings", () => {
    const candles = waveCandles(100);
    const E = closedEvaluationBarIndex(candles.length);
    const msl = buildMarketStructureSnapshotAtBar({
      candles: [...candles],
      evaluationBarIndex: E,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    });
    const leg = activeLegFromSwings("BTCUSDT", "5M", msl.confirmedSwings, candles);
    const resolved = resolveActiveLegSwings(msl.confirmedSwings);
    if (leg && resolved) {
      assert.equal(leg.startBarIndex, resolved.prev.index);
      assert.equal(leg.endBarIndex, resolved.cur.index);
      assert.ok(leg.atrNormalizedMove != null && leg.atrNormalizedMove >= 0);
    }
  });

  it("6: significance band calculation", () => {
    assert.equal(bandFromVisual(0.2), "MICRO");
    assert.equal(bandFromVisual(0.74), "LOCAL");
    assert.equal(bandFromVisual(1.2), "STRUCTURAL");
    assert.equal(bandFromVisual(2.0), "EXTENDED");
  });

  it("7–8: timeframe aggregation and band counts", () => {
    const candles = waveCandles(100);
    const snap = buildTimeframeStructureSnapshot("1H", candles);
    const E = closedEvaluationBarIndex(candles.length);
    const msl = buildMarketStructureSnapshotAtBar({
      candles: [...candles],
      evaluationBarIndex: E,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    });
    const cell = buildValidationCell("BTCUSDT", "1H", snap, candles, msl.confirmedSwings);
    const report = buildStructuralValidationReport({
      BTCUSDT: { "4H": candles, "1H": candles, "15M": candles, "5M": candles },
    });
    assert.ok(report.cells.length >= 4);
    const agg = aggregatePairsByTimeframe(report.pairMeasurements, ["1H"]);
    const all1h = agg.find((a) => a.timeframeId === "1H" && a.pairKind === "ALL");
    assert.ok(all1h);
    const bands = bandDistribution(cell.pairs.map((p) => p.band));
    assert.equal(bands.count, cell.pairs.length);
  });

  it("9: HTF context mapping for 5M and 15M", () => {
    const candles = waveCandles(80);
    const report = buildStructuralValidationReport({
      BTCUSDT: { "4H": candles, "1H": candles, "15M": candles, "5M": candles },
    });
    const m5 = report.mtfContext.find((r) => r.ltf === "5M");
    assert.ok(m5);
    assert.equal(m5!.htf, "15M");
    const m15 = report.mtfContext.find((r) => r.ltf === "15M");
    assert.equal(m15!.htf, "1H");
  });

  it("10: trend explanation from snapshot", () => {
    const candles = waveCandles(100);
    const snap = buildTimeframeStructureSnapshot("1H", candles);
    const tv = trendValidationFromSnapshot("BTCUSDT", snap);
    assert.ok(tv.explanation.includes(snap.trendContext));
    assert.equal(tv.trendContext, snap.trendContext);
  });

  it("11: exact swing bar index preservation vs chart pairs", () => {
    const candles = waveCandles(120);
    const snap = buildTimeframeStructureSnapshot("1H", candles);
    const high = pairRowFromSnapshot("BTCUSDT", snap, "HIGH");
    if (snap.latestHighPair && high) {
      assert.equal(high.previousBarIndex, snap.latestHighPair.previous.barIndex);
      assert.equal(high.latestBarIndex, snap.latestHighPair.latest.barIndex);
      assert.equal(high.previousPrice, snap.latestHighPair.previous.price);
      assert.equal(high.latestPrice, snap.latestHighPair.latest.price);
    }
  });

  it("12: opportunity output unchanged (evaluator path)", () => {
    const byTf = {
      "4H": waveCandles(100),
      "1H": waveCandles(100),
      "15M": waveCandles(100),
      "5M": waveCandles(100),
    };
    const symbol = "BTCUSDT" as OpportunityRadarSymbol;
    const a = evaluateOpportunityCandidatesFromCandles(symbol, byTf, {
      nowUtc: "2026-01-01T12:00:00.000Z",
    });
    buildStructuralValidationReport({ [symbol]: byTf });
    const b = evaluateOpportunityCandidatesFromCandles(symbol, byTf, {
      nowUtc: "2026-01-01T12:00:00.000Z",
    });
    assert.deepEqual(
      a.map((x) => x?.patternId ?? null),
      b.map((x) => x?.patternId ?? null)
    );
    assert.equal(
      evaluateOpportunityFromCandles(symbol, byTf, { nowUtc: "2026-01-01T12:00:00.000Z" })?.alertLevel ?? null,
      evaluateOpportunityFromCandles(symbol, byTf, { nowUtc: "2026-01-01T12:00:00.000Z" })?.alertLevel ?? null
    );
  });

  it("numericAggregate helper", () => {
    const s = numericAggregate([1, 2, 3, 4, 5]);
    assert.equal(s.median, 3);
    assert.equal(s.min, 1);
    assert.equal(s.max, 5);
  });
});
