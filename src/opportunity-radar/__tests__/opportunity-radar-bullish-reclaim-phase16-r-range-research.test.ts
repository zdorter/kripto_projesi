import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import { OPPORTUNITY_RADAR_SYMBOLS } from "../opportunity-radar-config";
import type { OpportunityRadarSymbol } from "../opportunity-radar-types";
import {
  PHASE16_R_RANGE_TIERS,
  buildPhase16RRangeResearchReport,
} from "../opportunity-radar-bullish-reclaim-phase16-r-range-research";
import {
  detectBullishReclaimCandidates,
  filterCloseReclaimOnly,
  reclaimRedCandleRangeAtr,
  reclaimRedRangeAtLeastAtr,
} from "../opportunity-radar-bullish-reclaim-research";
import {
  RECLAIM_HISTORICAL_DOT_COLOR,
  buildHistoricalReclaimChartMarkers,
  buildBullishReclaimDescriptivePanelModel,
} from "../opportunity-radar-bullish-reclaim-descriptive-panel";
import { appendReclaimResearchLwcMarkers } from "../../browser/opportunity-radar-charts";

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
    px += 0.15;
    const open = px;
    const close = open + 0.25;
    out.push(c(i, open, Math.max(open, close) + 0.15, Math.min(open, close) - 0.15, close));
  }
  return out;
}

function withCloseReclaimAt(candles: Candle[], gIndex: number): Candle[] {
  const out = candles.slice();
  const rIndex = gIndex - 1;
  const rHigh = out[rIndex]!.high;
  out[rIndex] = c(rIndex, rHigh, rHigh, rHigh - 1, rHigh - 0.8);
  out[gIndex] = c(gIndex, rHigh - 0.5, rHigh + 2, rHigh - 1, rHigh + 0.5);
  return out;
}

function withWideBearishR(candles: Candle[], gIndex: number, rLow: number, rHigh: number): Candle[] {
  const out = candles.slice();
  const r = gIndex - 1;
  out[r] = c(r, rHigh - 0.2, rHigh, rLow, rHigh - (rHigh - rLow) * 0.7);
  out[gIndex] = c(gIndex, rHigh - 0.5, rHigh + 2, rLow, rHigh + 0.5);
  return out;
}

describe("phase-16 bullish reclaim R-range research", () => {
  it("T0 matches CLOSE_RECLAIM population", () => {
    const sym = "BTCUSDT";
    const candles = withWideBearishR(baseSeries(120), 60, 92, 100);
    const close = filterCloseReclaimOnly(
      detectBullishReclaimCandidates({ symbol: sym, candles, includeDemandContext: false })
    );
    const candlesBy = {} as Record<OpportunityRadarSymbol, readonly Candle[]>;
    for (const s of OPPORTUNITY_RADAR_SYMBOLS) {
      candlesBy[s] = s === sym ? candles : baseSeries(120);
    }
    const report = buildPhase16RRangeResearchReport(candlesBy);
    const t0 = report.tierValidation.find((t) => t.tierId === "T0")!;
    const btcN = close.filter((x) => x.symbol === sym).length;
    assert.ok(t0.fullSample.candidates >= btcN);
  });

  it("R.range uses high-low not body", () => {
    const sym = "BTCUSDT";
    const candles = withWideBearishR(baseSeries(120), 60, 90, 110);
    const rows = filterCloseReclaimOnly(
      detectBullishReclaimCandidates({ symbol: sym, candles, includeDemandContext: false })
    );
    const hit = rows.find((r) => r.gIndex === 60);
    assert.ok(hit);
    const rangeAtr = reclaimRedCandleRangeAtr(hit!, candles);
    assert.ok(rangeAtr != null);
    const bodyOnly = Math.abs(hit!.rClose - hit!.rOpen) / rangeAtr;
    assert.ok(rangeAtr > bodyOnly + 0.1);
  });

  it("tier thresholds T1–T4 filter monotonically", () => {
    const sym = "BTCUSDT";
    const candles = withWideBearishR(baseSeries(120), 60, 92, 100);
    const close = filterCloseReclaimOnly(
      detectBullishReclaimCandidates({ symbol: sym, candles, includeDemandContext: false })
    );
    const byTier = (min: number | null) =>
      close.filter((c) =>
        min == null ? true : reclaimRedRangeAtLeastAtr(c, candles, min)
      ).length;
    const n0 = byTier(null);
    const n1 = byTier(0.5);
    const n2 = byTier(0.75);
    const n3 = byTier(1.0);
    const n4 = byTier(1.5);
    assert.ok(n0 >= n1 && n1 >= n2 && n2 >= n3 && n3 >= n4);
    for (const tier of PHASE16_R_RANGE_TIERS) {
      assert.ok(tier.rRangeThresholdAtr == null || tier.rRangeThresholdAtr > 0);
    }
  });

  it("research does not alter detector output", () => {
    const sym = "BTCUSDT";
    const candles = baseSeries(120);
    const before = detectBullishReclaimCandidates({ symbol: sym, candles, includeDemandContext: false });
    buildPhase16RRangeResearchReport({ BTCUSDT: candles } as Record<OpportunityRadarSymbol, readonly Candle[]>);
    const after = detectBullishReclaimCandidates({ symbol: sym, candles, includeDemandContext: false });
    assert.equal(after.length, before.length);
  });

  it("phase 15 historical marker population unchanged", () => {
    const sym = "BTCUSDT";
    const candles = withWideBearishR(baseSeries(90), 52, 92, 100);
    const m1 = buildHistoricalReclaimChartMarkers(sym, candles, true);
    buildPhase16RRangeResearchReport({ BTCUSDT: candles } as Record<OpportunityRadarSymbol, readonly Candle[]>);
    const m2 = buildHistoricalReclaimChartMarkers(sym, candles, true);
    assert.deepEqual(m2, m1);
  });

  it("integration JSON when present", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { existsSync, readFileSync } = require("node:fs") as typeof import("node:fs");
    const path = "out/or-bullish-reclaim-phase16-r-range-research.json";
    if (!existsSync(path)) {
      return;
    }
    const j = JSON.parse(readFileSync(path, "utf8")) as { schemaVersion: string };
    assert.match(j.schemaVersion, /PHASE16/);
  });
});

describe("phase-16 historical marker cleanup", () => {
  it("one amber historical dot per G time (no text duplicate)", () => {
    const candles = withWideBearishR(baseSeries(90), 52, 92, 100);
    const hist = buildHistoricalReclaimChartMarkers("BTCUSDT", candles, true);
    const merged = appendReclaimResearchLwcMarkers([], "4H", null, hist);
    const amber = merged.filter((m) => m.color === RECLAIM_HISTORICAL_DOT_COLOR);
    const byTime = new Map<number, number>();
    for (const m of amber) {
      byTime.set(m.time, (byTime.get(m.time) ?? 0) + 1);
    }
    for (const [, count] of byTime) {
      assert.equal(count, 1);
    }
    assert.ok(amber.every((m) => m.text === ""));
    assert.ok(!amber.some((m) => m.text === "·"));
  });

  it("R/G markers preserved with single amber dot", () => {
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
    assert.ok(merged.some((m) => m.text === "R"));
    assert.ok(merged.some((m) => m.text === "G"));
    const amberAtG = merged.filter(
      (m) => m.time === gTime && m.color === RECLAIM_HISTORICAL_DOT_COLOR
    );
    assert.equal(amberAtG.length, 1);
    assert.equal(amberAtG[0]!.text, "");
  });

  it("4H-only and flag-off paths unchanged at model layer", () => {
    const candles = withWideBearishR(baseSeries(90), 52, 92, 100);
    assert.equal(buildHistoricalReclaimChartMarkers("BTCUSDT", candles, false).length, 0);
    assert.equal(
      buildBullishReclaimDescriptivePanelModel({
        symbol: "BTCUSDT",
        candles4h: candles,
        panelEnabled: false,
      }).status,
      "INACTIVE"
    );
    assert.equal(appendReclaimResearchLwcMarkers([], "1H", null, []).length, 0);
  });
});
