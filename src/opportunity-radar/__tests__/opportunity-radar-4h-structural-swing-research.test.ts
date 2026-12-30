import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  OR_4H_STRUCTURAL_SWING_SCHEMA,
  buildFourHourStructuralSwingReport,
  extractMslBaselineRows,
  forwardMfeAtr,
  relabelStructuralSequence,
  runModelsForCandles,
  sliceBtcUsdt4hResearchWindow,
} from "../opportunity-radar-4h-structural-swing-research";
import { classifyStructureSignificanceBand } from "../opportunity-radar-structure-visual";
import { OPPORTUNITY_RADAR_SWING_CONFIG } from "../opportunity-radar-config";

function synthCandles(n: number, start = 10_000): Candle[] {
  const out: Candle[] = [];
  let price = start;
  for (let i = 0; i < n; i++) {
    const wave = Math.sin(i / 3) * 1200;
    const o = price;
    price = start + i * 5 + wave;
    const h = Math.max(o, price) + 400;
    const l = Math.min(o, price) - 400;
    out.push({
      time: 1_700_000_000_000 + i * 14_400_000,
      open: o,
      high: h,
      low: l,
      close: price,
      volume: 100,
    });
  }
  return out;
}

describe("4h structural swing research", () => {
  it("uses production swing config constants", () => {
    assert.equal(OPPORTUNITY_RADAR_SWING_CONFIG.leftBars, 2);
    assert.equal(OPPORTUNITY_RADAR_SWING_CONFIG.rightBars, 2);
    assert.equal(OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod, 14);
  });

  it("slices BTC window to 299 bars", () => {
    const c = synthCandles(400);
    assert.equal(sliceBtcUsdt4hResearchWindow(c).length, 299);
  });

  it(
    "extracts MSL baseline swings from live research JSON when present",
    { skip: !existsSync("out/or-4h-structural-swing-research.json") },
    () => {
      const raw = JSON.parse(readFileSync("out/or-4h-structural-swing-research.json", "utf8")) as {
        btcBaseline: { swings: { pivotIndex: number; confirmationBarIndex: number }[] };
      };
      assert.ok(raw.btcBaseline.swings.length >= 10);
      assert.ok(
        raw.btcBaseline.swings.every((r) => r.confirmationBarIndex >= r.pivotIndex)
      );
    }
  );

  it("relabels HH/HL/LH/LL on structural subsequence", () => {
    const c = synthCandles(120);
    const { rows } = extractMslBaselineRows(c);
    const filtered = rows.filter((r) => r.significanceBand !== "MICRO");
    const relabeled = relabelStructuralSequence(filtered);
    assert.equal(relabeled.length, filtered.length);
  });

  it("model pipeline reduces swing count vs CURRENT_MSL", () => {
    const c = synthCandles(200);
    const { models } = runModelsForCandles(c);
    const cur = models.find((m) => m.modelId === "CURRENT_MSL")!;
    const d = models.find((m) => m.modelId === "D_ATR1_BARS12")!;
    assert.ok(d.swingCount <= cur.swingCount);
  });

  it("significance bands match structure-visual thresholds", () => {
    assert.equal(classifyStructureSignificanceBand(0.2), "MICRO");
    assert.equal(classifyStructureSignificanceBand(1.2), "STRUCTURAL");
  });

  it("forward Mfe is validation-only (needs future bars)", () => {
    const c = synthCandles(50);
    const v = forwardMfeAtr(c, 10, 12, "LOW");
    assert.ok(v == null || v >= 0);
  });

  it("report schema and production gate", () => {
    const candles = synthCandles(320);
    const report = buildFourHourStructuralSwingReport({ BTCUSDT: candles });
    assert.equal(report.schemaVersion, OR_4H_STRUCTURAL_SWING_SCHEMA);
    assert.equal(report.productionImplementationAllowed, false);
    assert.equal(report.lookAhead.selectionUsesFuture, false);
    assert.equal(report.productionSafety.mslDetectorChanged, "NO");
    assert.equal(report.coinReports.length, 1);
  });

  it("nine-coin report when all symbols supplied", () => {
    const c = synthCandles(320);
    const bySym = Object.fromEntries(
      ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "LINKUSDT", "SUIUSDT", "AAVEUSDT", "ZECUSDT", "AVAXUSDT"].map(
        (s) => [s, c]
      )
    ) as Record<string, Candle[]>;
    const report = buildFourHourStructuralSwingReport(bySym as never);
    assert.equal(report.coinReports.length, 9);
  });
});
