import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  buildHistoricalReclaimChartMarkers,
  RECLAIM_HISTORICAL_DOT_COLOR,
} from "../opportunity-radar-bullish-reclaim-descriptive-panel";
import { appendReclaimResearchLwcMarkers } from "../../browser/opportunity-radar-charts";
import { buildChartAnnotationPlan } from "../opportunity-radar-chart-annotations";
import type { OpportunityTimeframeStructureSnapshot } from "../opportunity-radar-types";

function snapWithPairs(
  partial: Partial<OpportunityTimeframeStructureSnapshot>
): OpportunityTimeframeStructureSnapshot {
  return {
    timeframeId: "4H",
    trendContext: "BULLISH",
    evaluationBarIndex: 39,
    evaluationTimestampUtc: "2026-01-01T00:00:00.000Z",
    evaluationPrice: 100,
    highStructureLabels: ["HH"],
    lowStructureLabels: ["HL"],
    latestConfirmedSwingType: "HIGH",
    structurePairCount: 2,
    bosCount: 0,
    chochCount: 0,
    latestSpineHigh: { kind: "HH", barIndex: 30, price: 110 },
    latestSpineLow: { kind: "HL", barIndex: 20, price: 95 },
    latestHighPair: null,
    latestLowPair: null,
    latestHighPairMetrics: null,
    latestLowPairMetrics: null,
    activeLegMetrics: null,
    latestBosDirection: null,
    latestBosBarIndex: null,
    latestChochDirection: null,
    latestChochBarIndex: null,
    summaryLine: "4H BULLISH",
    location: null,
    liquiditySummary: "—",
    ...partial,
  };
}

function c(i: number, open: number, high: number, low: number, close: number): Candle {
  return {
    time: 1_700_000_000_000 + i * 14_400_000,
    open,
    high,
    low,
    close,
    volume: 1,
  };
}

function baseSeries(n: number): Candle[] {
  const out: Candle[] = [];
  let px = 100;
  for (let i = 0; i < n; i++) {
    px += 0.1;
    const open = px;
    const close = open + 0.2;
    out.push(c(i, open, Math.max(open, close) + 0.1, Math.min(open, close) - 0.1, close));
  }
  return out;
}

function withCloseReclaimAt(
  candles: Candle[],
  gIndex: number
): Candle[] {
  const out = candles.slice();
  const rIndex = gIndex - 1;
  const rHigh = out[rIndex]!.high;
  out[rIndex] = c(rIndex, rHigh, rHigh, rHigh - 1, rHigh - 0.8);
  out[gIndex] = c(gIndex, rHigh - 0.5, rHigh + 2, rHigh - 1, rHigh + 0.5);
  return out;
}

describe("phase-15 historical bullish reclaim markers", () => {
  it("historical CLOSE_RECLAIM G bar receives one marker", () => {
    const candles = withCloseReclaimAt(baseSeries(90), 52);
    const markers = buildHistoricalReclaimChartMarkers("BTCUSDT", candles, true);
    const gTime = Math.floor(candles[52]!.time / 1000);
    const onG = markers.filter((m) => m.gTimeSec === gTime);
    assert.equal(onG.length, 1);
    assert.equal(onG[0]!.type, "RECLAIM_HISTORICAL");
    assert.equal(onG[0]!.gIndex, 52);
  });

  it("no marker when G.close <= R.high", () => {
    const candles = baseSeries(90);
    const r = 52;
    const rHigh = candles[r]!.high;
    candles[r] = c(r, rHigh, rHigh, rHigh - 1, rHigh - 0.5);
    candles[r + 1] = c(r + 1, rHigh - 0.2, rHigh, rHigh - 1, rHigh - 0.1);
    const markers = buildHistoricalReclaimChartMarkers("BTCUSDT", candles, true);
    assert.equal(markers.length, 0);
  });

  it("panel flag OFF yields no historical markers", () => {
    const candles = withCloseReclaimAt(baseSeries(90), 52);
    assert.equal(buildHistoricalReclaimChartMarkers("BTCUSDT", candles, false).length, 0);
  });

  it("appendReclaimResearchLwcMarkers ignores non-4H timeframes", () => {
    const candles = withCloseReclaimAt(baseSeries(90), 52);
    const hist = buildHistoricalReclaimChartMarkers("BTCUSDT", candles, true);
    const merged = appendReclaimResearchLwcMarkers([], "1H", null, hist);
    assert.equal(merged.length, 0);
  });

  it("flag ON appends historical dots on 4H chart path", () => {
    const candles = withCloseReclaimAt(baseSeries(90), 52);
    const hist = buildHistoricalReclaimChartMarkers("BTCUSDT", candles, true);
    const merged = appendReclaimResearchLwcMarkers([], "4H", null, hist);
    assert.ok(merged.length >= 1);
    const dots = merged.filter((m) => m.color === RECLAIM_HISTORICAL_DOT_COLOR);
    assert.equal(dots.length, hist.length);
  });

  it("existing R/G markers remain when historical dots added", () => {
    const candles = withCloseReclaimAt(baseSeries(90), 52);
    const gTime = Math.floor(candles[52]!.time / 1000);
    const rTime = Math.floor(candles[51]!.time / 1000);
    const reclaim = {
      rIndex: 51,
      gIndex: 52,
      rTimeSec: rTime,
      gTimeSec: gTime,
      rHigh: candles[51]!.high,
      gClose: candles[52]!.close,
    };
    const hist = buildHistoricalReclaimChartMarkers("BTCUSDT", candles, true);
    const merged = appendReclaimResearchLwcMarkers([], "4H", reclaim, hist);
    assert.ok(merged.some((m) => m.text === "R" && m.time === rTime));
    assert.ok(merged.some((m) => m.text === "G" && m.time === gTime));
    const amberAtG = merged.filter(
      (m) => m.time === gTime && m.color === RECLAIM_HISTORICAL_DOT_COLOR
    );
    assert.equal(amberAtG.length, 1);
    assert.equal(amberAtG[0]!.text, "");
  });

  it("MSL chart annotation plan unchanged by historical marker builder", () => {
    const candles = withCloseReclaimAt(baseSeries(90), 52);
    const snap = snapWithPairs({ evaluationBarIndex: 89 });
    const before = buildChartAnnotationPlan(snap, candles);
    buildHistoricalReclaimChartMarkers("BTCUSDT", candles, true);
    const after = buildChartAnnotationPlan(snap, candles);
    assert.deepEqual(after, before);
  });
});
