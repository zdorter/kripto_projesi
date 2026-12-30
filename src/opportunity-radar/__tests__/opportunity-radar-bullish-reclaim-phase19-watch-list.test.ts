import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  buildHistoricalReclaimChartMarkers,
} from "../opportunity-radar-bullish-reclaim-descriptive-panel";
import {
  detectBullishReclaimCandidates,
  filterCloseReclaimOnly,
} from "../opportunity-radar-bullish-reclaim-research";
import {
  buildBullishReclaim4hWatchList,
  selectLatestCloseReclaimCandidate,
} from "../opportunity-radar-bullish-reclaim-watch-list";
import { renderBullishReclaim4hWatchListHtml } from "../../browser/opportunity-radar-bullish-reclaim-panel";
import { assertNoForbiddenReclaimPanelCopy } from "../opportunity-radar-bullish-reclaim-descriptive-panel";
import { OPPORTUNITY_RADAR_SYMBOLS } from "../opportunity-radar-config";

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

function withCloseReclaimAt(candles: Candle[], gIndex: number): Candle[] {
  const out = candles.slice();
  const rIndex = gIndex - 1;
  const rHigh = out[rIndex]!.high;
  out[rIndex] = c(rIndex, rHigh, rHigh, rHigh - 1, rHigh - 0.8);
  out[gIndex] = c(gIndex, rHigh - 0.5, rHigh + 2, rHigh - 1, rHigh + 0.5);
  return out;
}

describe("phase-19 bullish reclaim 4H watch list", () => {
  it("one reclaim appears once for symbol", () => {
    const candles = withCloseReclaimAt(baseSeries(90), 52);
    const model = buildBullishReclaim4hWatchList({ BTCUSDT: candles }, true);
    const btc = model.rows.filter((r) => r.symbol === "BTCUSDT");
    assert.equal(btc.length, 1);
    assert.equal(btc[0]!.gIndex, 52);
    assert.equal(btc[0]!.reclaimPrice, candles[52]!.close);
  });

  it("multiple reclaims keep latest gIndex only", () => {
    let candles = withCloseReclaimAt(baseSeries(90), 52);
    candles = withCloseReclaimAt(candles, 60);
    const close = filterCloseReclaimOnly(
      detectBullishReclaimCandidates({
        symbol: "BTCUSDT",
        candles,
        includeDemandContext: false,
      })
    );
    assert.ok(close.length >= 2);
    assert.equal(selectLatestCloseReclaimCandidate(close)!.gIndex, 60);
    const model = buildBullishReclaim4hWatchList({ BTCUSDT: candles }, true);
    assert.equal(model.rows.length, 1);
    assert.equal(model.rows[0]!.gIndex, 60);
  });

  it("sorts rows by reclaim timestamp descending", () => {
    const older = withCloseReclaimAt(baseSeries(90), 52);
    const newer = withCloseReclaimAt(baseSeries(90), 55);
    const model = buildBullishReclaim4hWatchList(
      { BTCUSDT: older, ETHUSDT: newer },
      true
    );
    assert.equal(model.rows.length, 2);
    assert.equal(model.rows[0]!.symbol, "ETHUSDT");
    assert.equal(model.rows[1]!.symbol, "BTCUSDT");
    assert.ok(model.rows[0]!.reclaimTimeMs > model.rows[1]!.reclaimTimeMs);
  });

  it("excludes symbols with no reclaim", () => {
    const candles = withCloseReclaimAt(baseSeries(90), 52);
    const flat = baseSeries(90);
    const model = buildBullishReclaim4hWatchList(
      { BTCUSDT: candles, ETHUSDT: flat },
      true
    );
    assert.equal(model.rows.length, 1);
    assert.equal(model.rows[0]!.symbol, "BTCUSDT");
  });

  it("final-bar reclaim outside detector scan window is excluded", () => {
    const n = 90;
    let candles = baseSeries(n);
    const gIndex = n - 1;
    candles = withCloseReclaimAt(candles, gIndex);
    const model = buildBullishReclaim4hWatchList({ BTCUSDT: candles }, true);
    assert.equal(
      model.rows.length,
      0,
      "open/final bar must not yield watch-list row when detector excludes it"
    );
  });

  it("panel disabled yields empty rows", () => {
    const candles = withCloseReclaimAt(baseSeries(90), 52);
    const model = buildBullishReclaim4hWatchList({ BTCUSDT: candles }, false);
    assert.equal(model.panelEnabled, false);
    assert.equal(model.rows.length, 0);
  });

  it("empty state when no symbol has reclaim", () => {
    const bySym: Record<string, Candle[]> = {};
    for (const sym of OPPORTUNITY_RADAR_SYMBOLS) {
      bySym[sym] = baseSeries(90);
    }
    const model = buildBullishReclaim4hWatchList(bySym, true);
    assert.equal(model.rows.length, 0);
    const html = renderBullishReclaim4hWatchListHtml(model);
    assert.match(html, /No 4H Bullish Reclaim detected/);
  });

  it("historical marker output unchanged when watch list is built", () => {
    const candles = withCloseReclaimAt(baseSeries(90), 52);
    const before = buildHistoricalReclaimChartMarkers("BTCUSDT", candles, true);
    buildBullishReclaim4hWatchList({ BTCUSDT: candles }, true);
    const after = buildHistoricalReclaimChartMarkers("BTCUSDT", candles, true);
    assert.deepEqual(after, before);
    assert.ok(before.length >= 1);
  });

  it("detector candidate set unchanged by watch list build", () => {
    const candles = withCloseReclaimAt(baseSeries(90), 52);
    const before = filterCloseReclaimOnly(
      detectBullishReclaimCandidates({
        symbol: "BTCUSDT",
        candles,
        includeDemandContext: false,
      })
    );
    buildBullishReclaim4hWatchList({ BTCUSDT: candles }, true);
    const after = filterCloseReclaimOnly(
      detectBullishReclaimCandidates({
        symbol: "BTCUSDT",
        candles,
        includeDemandContext: false,
      })
    );
    assert.deepEqual(after, before);
  });

  it("renders HTML without trade semantics in body copy", () => {
    const candles = withCloseReclaimAt(baseSeries(90), 52);
    const model = buildBullishReclaim4hWatchList({ BTCUSDT: candles }, true);
    const html = renderBullishReclaim4hWatchListHtml(model);
    assert.match(html, /data-or-reclaim-watch-list/);
    assert.ok(!/\bBUY\b/i.test(html));
    assert.ok(!/\bSIGNAL\b/i.test(html));
    assertNoForbiddenReclaimPanelCopy([model.disclaimer, model.emptyMessage]);
  });
});
