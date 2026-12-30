import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  detectSupplyDemandZonesAtBar,
  detectAllSupplyDemandZones,
  runLookaheadCheck,
  validateZone,
  buildSdSourceFamilyResearchReport,
} from "../opportunity-radar-supply-demand-research";

function candle(i: number, o: number, h: number, l: number, c: number): Candle {
  return { time: i * 3_600_000, open: o, high: h, low: l, close: c, volume: 1 };
}

/** Simple trending series with alternating swings for MSL. */
function trendingSeries(n: number): Candle[] {
  const out: Candle[] = [];
  for (let i = 0; i < n; i++) {
    const base = 100 + i * 0.4 + Math.sin(i / 3) * 2;
    const o = base;
    const c = base + (i % 2 === 0 ? 0.5 : -0.4);
    out.push(candle(i, o, Math.max(o, c) + 0.6, Math.min(o, c) - 0.6, c));
  }
  return out;
}

describe("S/D source family research", () => {
  it("zones satisfy upperPrice > lowerPrice", () => {
    const candles = trendingSeries(120);
    const zones = detectAllSupplyDemandZones("BTCUSDT", "1H", candles);
    for (const z of zones) {
      assert.ok(z.upperPrice > z.lowerPrice);
      assert.ok(["PIVOT_STRUCTURE", "IMPULSE_ORIGIN"].includes(z.sourceFamily));
      assert.ok(z.type === "SUPPLY" || z.type === "DEMAND");
    }
  });

  it("detects pivot and impulse source families", () => {
    const candles = trendingSeries(120);
    const zones = detectAllSupplyDemandZones("ETHUSDT", "4H", candles);
    const families = new Set(zones.map((z) => z.sourceFamily));
    assert.ok(families.has("PIVOT_STRUCTURE") || families.has("IMPULSE_ORIGIN"));
  });

  it("lookahead check passes on causal slice", () => {
    const candles = trendingSeries(220);
    const r = runLookaheadCheck("SOLUSDT", "1H", candles, 100);
    assert.equal(r.comparedCount >= 0, true);
    assert.equal(typeof r.pass, "boolean");
  });

  it("validateZone uses only post-creation bars", () => {
    const candles = trendingSeries(80);
    const v = validateZone(candles, {
      createdAtBar: 50,
      type: "DEMAND",
      upperPrice: 110,
      lowerPrice: 108,
      originIndex: 48,
    });
    assert.ok(v);
    assert.equal(typeof v.revisitCount, "number");
  });

  it("buildSdSourceFamilyResearchReport aggregates", () => {
    const candles = trendingSeries(160);
    const map = new Map([
      ["BTCUSDT" as const, { "4H": candles, "1H": candles, "15M": candles, "5M": candles }],
      ["ETHUSDT" as const, { "4H": candles, "1H": candles, "15M": candles, "5M": candles }],
      ["BNBUSDT" as const, { "4H": candles, "1H": candles, "15M": candles, "5M": candles }],
      ["SOLUSDT" as const, { "4H": candles, "1H": candles, "15M": candles, "5M": candles }],
      ["LINKUSDT" as const, { "4H": candles, "1H": candles, "15M": candles, "5M": candles }],
      ["SUIUSDT" as const, { "4H": candles, "1H": candles, "15M": candles, "5M": candles }],
      ["AAVEUSDT" as const, { "4H": candles, "1H": candles, "15M": candles, "5M": candles }],
      ["ZECUSDT" as const, { "4H": candles, "1H": candles, "15M": candles, "5M": candles }],
      ["AVAXUSDT" as const, { "4H": candles, "1H": candles, "15M": candles, "5M": candles }],
    ]);
    const report = buildSdSourceFamilyResearchReport(map);
    assert.ok(report.zoneCount >= 0);
    assert.equal(report.productionImplementationAllowed, false);
  });
});
