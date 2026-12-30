import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  OR_BULLISH_RECLAIM_DESCRIPTIVE_PANEL_SCHEMA,
  assertNoForbiddenReclaimPanelCopy,
  buildBullishReclaimDescriptivePanelModel,
  buildReclaimLongReviewSupplementLine,
} from "../opportunity-radar-bullish-reclaim-descriptive-panel";
import { renderBullishReclaimDescriptivePanelHtml } from "../../browser/opportunity-radar-bullish-reclaim-panel";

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

function synthSeries(n: number): Candle[] {
  const out: Candle[] = [];
  let px = 100;
  for (let i = 0; i < n; i++) {
    px += i < 60 ? -0.4 : 0.2;
    const open = px;
    const close = open + (i % 7 === 5 ? -0.6 : 0.35);
    out.push(c(i, open, Math.max(open, close) + 0.4, Math.min(open, close) - 0.4, close));
  }
  const r = n - 2;
  out[r] = c(r, 95, 96, 94, 94.2);
  out[r + 1] = c(r + 1, 94.5, 97, 94, 96.5);
  return out;
}

describe("phase-13 bullish reclaim descriptive panel", () => {
  it("panel disabled returns inactive copy", () => {
    const model = buildBullishReclaimDescriptivePanelModel({
      symbol: "BTCUSDT",
      candles4h: synthSeries(120),
      panelEnabled: false,
    });
    assert.equal(model.status, "INACTIVE");
    assert.equal(model.panelEnabled, false);
  });

  it("detects active close reclaim on evaluation bar", () => {
    const model = buildBullishReclaimDescriptivePanelModel({
      symbol: "BTCUSDT",
      candles4h: synthSeries(120),
      panelEnabled: true,
    });
    assert.equal(model.status, "ACTIVE");
    assert.ok(model.tierId);
    assert.ok(model.chartMarkers);
  });

  it("forbidden token guard", () => {
    assert.throws(() => assertNoForbiddenReclaimPanelCopy(["Valid", "BUY now"]));
    const model = buildBullishReclaimDescriptivePanelModel({
      symbol: "BTCUSDT",
      candles4h: synthSeries(120),
      panelEnabled: true,
    });
    assertNoForbiddenReclaimPanelCopy([
      model.headline ?? "",
      ...model.bullets,
      model.disclaimer,
    ]);
  });

  it("renders HTML without trade semantics", () => {
    const model = buildBullishReclaimDescriptivePanelModel({
      symbol: "BTCUSDT",
      candles4h: synthSeries(120),
      panelEnabled: true,
    });
    const html = renderBullishReclaimDescriptivePanelHtml(model);
    assert.match(html, /data-or-reclaim-panel/);
    assert.ok(!/\bBUY\b/i.test(html));
    assert.ok(!/\bSIGNAL\b/i.test(html));
  });

  it("L2 supplement only when active", () => {
    const off = buildBullishReclaimDescriptivePanelModel({
      symbol: "BTCUSDT",
      candles4h: synthSeries(60).slice(0, 50),
      panelEnabled: true,
    });
    assert.equal(buildReclaimLongReviewSupplementLine(off), null);
  });

  it("schema and production gate", () => {
    const model = buildBullishReclaimDescriptivePanelModel({
      symbol: "ETHUSDT",
      candles4h: [],
      panelEnabled: true,
    });
    assert.equal(model.schemaVersion, OR_BULLISH_RECLAIM_DESCRIPTIVE_PANEL_SCHEMA);
    assert.equal(model.productionImplementationAllowed, false);
  });

  it("reclaim modules are not exported from opportunity-radar evaluator", () => {
    const evaluator = require("../opportunity-radar-evaluator");
    assert.equal(typeof evaluator.fetchOpportunityRadarCandles, "function");
    assert.equal(evaluator.buildBullishReclaimDescriptivePanelModel, undefined);
  });
});
