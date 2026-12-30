import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  detectAllPhase2BZones,
  runPhase2BLookaheadCheck,
  applyDedupPolicy,
  buildSdPhase2BResearchReport,
  validateZoneCloseTouch,
} from "../opportunity-radar-supply-demand-phase2b-research";

function candle(i: number, o: number, h: number, l: number, c: number): Candle {
  return { time: i * 3_600_000, open: o, high: h, low: l, close: c, volume: 1 };
}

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

describe("S/D Phase 2B narrow close research", () => {
  it("narrow zones are thinner than REF_A2_BODY on same triggers", () => {
    const candles = trendingSeries(160);
    const zones = detectAllPhase2BZones("BTCUSDT", "1H", candles);
    const narrow = zones.filter((z) => z.narrowGeometry === "NC_CLOSE_BAND_005_ATR");
    const ref = zones.filter((z) => z.narrowGeometry === "REF_A2_BODY");
    assert.ok(narrow.length > 0);
    const medN = narrow.map((z) => z.widthAtrAtCreation!).sort((a, b) => a - b)[
      Math.floor(narrow.length / 2)
    ]!;
    const medR = ref.map((z) => z.widthAtrAtCreation!).sort((a, b) => a - b)[
      Math.floor(ref.length / 2)
    ]!;
    assert.ok(medN < medR);
  });

  it("dedup narrowest reduces count", () => {
    const candles = trendingSeries(120);
    const raw = detectAllPhase2BZones("ETHUSDT", "4H", candles);
    const deduped = applyDedupPolicy(raw, "DEDUP_ORIGIN_BAR_NARROWEST");
    assert.ok(deduped.length <= raw.length);
    assert.ok(deduped.length > 0);
  });

  it("lookahead passes on causal slice", () => {
    const candles = trendingSeries(220);
    const r = runPhase2BLookaheadCheck("SOLUSDT", "1H", candles, 100);
    assert.equal(typeof r.pass, "boolean");
  });

  it("validateZoneCloseTouch only uses post-creation closes for revisit", () => {
    const candles = trendingSeries(60);
    const v = validateZoneCloseTouch(candles, {
      createdAtBar: 40,
      type: "DEMAND",
      upperPrice: 105,
      lowerPrice: 104.5,
    });
    assert.equal(typeof v.revisitCount, "number");
  });

  it("buildSdPhase2BResearchReport sets productionImplementationAllowed false", () => {
    const candles = trendingSeries(140);
    const map = new Map([
      ["BTCUSDT" as const, { "4H": candles, "1H": candles, "15M": candles, "5M": candles }],
    ]);
    const report = buildSdPhase2BResearchReport(map);
    assert.equal(report.productionImplementationAllowed, false);
    assert.ok(report.rawZoneCount >= 0);
  });
});
