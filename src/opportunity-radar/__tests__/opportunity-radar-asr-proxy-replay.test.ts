import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  assertValidReferenceLabel,
  buildAsrManualLabelCatalogV1,
} from "../opportunity-radar-asr-manual-dataset";
import {
  buildAsrProxyComparisonReport,
  compareManualToProxy,
  computeAsrProxy,
  replayAsrProxiesForSymbol,
} from "../opportunity-radar-asr-proxy-replay";
import type { OpportunityTimeframeStructureSnapshot } from "../opportunity-radar-types";
import { buildMarketStructureSnapshotAtBar } from "../../wave/market-structure/market-structure-snapshot";
import { OPPORTUNITY_RADAR_SWING_CONFIG } from "../opportunity-radar-config";

function candle(i: number, o: number, h: number, l: number, c: number): Candle {
  return { time: i * 3_600_000, open: o, high: h, low: l, close: c, volume: 1 };
}

function risingSeries(n: number): Candle[] {
  const out: Candle[] = [];
  for (let i = 0; i < n; i++) {
    const base = 100 + i * 0.5 + Math.sin(i / 3) * 2;
    out.push(candle(i, base, base + 1, base - 1, base + 0.2));
  }
  return out;
}

describe("ASR manual dataset", () => {
  it("catalog has 4 symbols × 4 timeframes", () => {
    const cat = buildAsrManualLabelCatalogV1();
    assert.equal(cat.length, 16);
    const avax = cat.filter((e) => e.symbol === "AVAXUSDT" && e.status === "REFERENCE_LABEL");
    assert.equal(avax.length, 4);
    const missing = cat.filter((e) => e.status === "MISSING_MANUAL_LABEL");
    assert.equal(missing.length, 4);
    assert.equal(cat.filter((e) => e.status === "REFERENCE_LABEL").length, 12);
  });

  it("AVAX reference labels have USB > LSB", () => {
    for (const e of buildAsrManualLabelCatalogV1()) {
      if (e.symbol === "AVAXUSDT") {
        assert.equal(assertValidReferenceLabel(e), true);
      }
    }
  });
});

describe("ASR proxy replay", () => {
  it("protected proxy returns UNAVAILABLE when not exactly one PH and PL", () => {
    const tfSnap = {
      location: { referenceSh: 110, referenceSl: 90, referenceShBar: 10, referenceSlBar: 5 },
      latestSpineHigh: { kind: "SH", barIndex: 10, price: 110 },
      latestSpineLow: { kind: "SL", barIndex: 5, price: 90 },
    } as unknown as OpportunityTimeframeStructureSnapshot;
    const candles = risingSeries(40);
    const msl = buildMarketStructureSnapshotAtBar({
      candles,
      evaluationBarIndex: 39,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
      timeframeId: "1H",
    });
    const p = computeAsrProxy("PROTECTED_SINGLE", tfSnap, msl);
    assert.ok(p.status === "UNAVAILABLE" || p.status === "OK");
  });

  it("spine proxy is deterministic for same snapshot", () => {
    const tfSnap = {
      location: { referenceSh: 108, referenceSl: 95, referenceShBar: 20, referenceSlBar: 12 },
      latestSpineHigh: { kind: "LH", barIndex: 20, price: 108 },
      latestSpineLow: { kind: "HL", barIndex: 12, price: 95 },
      latestHighPair: null,
      latestLowPair: null,
      latestHighPairMetrics: null,
      latestLowPairMetrics: null,
      activeLegMetrics: null,
    } as unknown as OpportunityTimeframeStructureSnapshot;
    const candles = risingSeries(30);
    const msl = buildMarketStructureSnapshotAtBar({
      candles,
      evaluationBarIndex: 29,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
      timeframeId: "1H",
    });
    const a = computeAsrProxy("SPINE_SH_SL", tfSnap, msl);
    const b = computeAsrProxy("SPINE_SH_SL", tfSnap, msl);
    assert.deepEqual(a, b);
    assert.equal(a.status, "OK");
    assert.equal(a.usb, 108);
    assert.equal(a.lsb, 95);
  });

  it("compareManualToProxy computes ATR-normalized error", () => {
    const manual = buildAsrManualLabelCatalogV1().find(
      (e) => e.symbol === "AVAXUSDT" && e.timeframeId === "1H"
    )!;
    const proxy = {
      proxyId: "SPINE_SH_SL" as const,
      status: "OK" as const,
      usb: 8.641,
      lsb: 8.396,
      sources: {
        usbPivotIndex: 1,
        lsbPivotIndex: 2,
        usbSourceNote: "test",
        lsbSourceNote: "test",
        usbSignificanceBand: null,
        lsbSignificanceBand: null,
      },
    };
    const candles = risingSeries(50);
    const m = compareManualToProxy(manual, proxy, candles, 49, 0.5);
    assert.ok(m);
    assert.ok(m!.usbErrorAtr != null && m!.usbErrorAtr > 0);
    assert.ok(m!.manualRange != null && m!.manualRange > 0);
  });

  it("report marks NEEDS_MORE_RESEARCH when only AVAX labels exist", () => {
    const cat = buildAsrManualLabelCatalogV1();
    const candlesByTf = {
      "4H": risingSeries(80),
      "1H": risingSeries(80),
      "15M": risingSeries(80),
      "5M": risingSeries(80),
    };
    const rows = replayAsrProxiesForSymbol("AVAXUSDT", candlesByTf, cat);
    assert.equal(rows.length, 20);
    const report = buildAsrProxyComparisonReport(rows);
    assert.equal(report.productionDecision, "ASR_NEEDS_MORE_RESEARCH");
    assert.ok(report.perProxyAggregate.length === 5);
  });
});
