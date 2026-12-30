import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Candle } from "../../wave/types";
import type { ChartOverlayTimeframeSliceV1 } from "../../wave/market-structure/market-structure-chart-overlay-types";
import {
  buildCandleInspectorModel,
  buildStructurePointRowsFromSlice,
  formatCandleInspectorHtml,
  presentMarketStructureEducationPanel,
} from "../market-structure-ui-education-presenter";
import { buildMarketStructureScenarioInterpretationContext } from "../../wave/market-structure/market-structure-scenario-interpretation";
import { assertNoForbiddenScenarioInterpretationTokens } from "../../wave/market-structure/market-structure-scenario-interpretation";
import {
  buildMarketStructureDescriptiveConfluenceSurfaceContext,
  buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource,
} from "../../wave/market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureChartOverlayProjection } from "../../wave/market-structure/market-structure-chart-overlay";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../../wave/historical-frozen-ohlcv-dataset-hash";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";

function candle(i: number, o: number, h: number, l: number, c: number, v = 100): Candle {
  return { time: i * 3_600_000, open: o, high: h, low: l, close: c, volume: v };
}

function mockSlice(candles: Candle[]): ChartOverlayTimeframeSliceV1 {
  return {
    timeframeId: "1H",
    evaluationBarIndex: candles.length - 1,
    evaluationTimestamp: candles[candles.length - 1]!.time,
    candles,
    externalSpine: [
      {
        time: candles[2]!.time,
        price: candles[2]!.high,
        structureLabel: "HH",
        scope: "EXTERNAL",
        swingType: "HIGH",
        pivotIndex: 2,
        confirmationBarIndex: 4,
        knownAtBarIndex: 4,
      },
      {
        time: candles[5]!.time,
        price: candles[5]!.low,
        structureLabel: "HL",
        scope: "EXTERNAL",
        swingType: "LOW",
        pivotIndex: 5,
        confirmationBarIndex: 7,
        knownAtBarIndex: 7,
      },
    ],
    internalSpine: [],
  };
}

describe("market-structure-ui-education-presenter (MSL-16 education UI)", () => {
  const candles = [
    candle(0, 100, 101, 99, 100),
    candle(1, 100, 102, 99, 101),
    candle(2, 101, 83240, 82000, 82690),
    candle(3, 101, 103, 100, 102),
    candle(4, 102, 104, 101, 103),
    candle(5, 103, 80500, 80352, 80680),
    candle(6, 103, 105, 102, 104),
    candle(7, 104, 106, 103, 105),
  ];

  it("1. Candle hover model contains OHLCV", () => {
    const rows = buildStructurePointRowsFromSlice(mockSlice(candles));
    const model = buildCandleInspectorModel({
      candles,
      pivotIndex: 2,
      timeframeId: "1H",
      structurePoints: rows,
      projection: null,
    });
    assert.ok(model);
    const html = formatCandleInspectorHtml(model!);
    assert.match(html, /Open:/);
    assert.match(html, /High:.*83240|83[.,\s]240/i);
    assert.match(html, /Close:/);
    assert.match(html, /Close:.*82690|82[.,\s]690/i);
    assert.match(html, /Volume:/);
  });

  it("2–3. SH wick/high and close separate; SL wick/low and close separate", () => {
    const rows = buildStructurePointRowsFromSlice(mockSlice(candles));
    const sh = rows.find((r) => r.type === "SH")!;
    const sl = rows.find((r) => r.type === "SL")!;
    assert.equal(sh.wickPrice, candles[2]!.high);
    assert.equal(sh.close, candles[2]!.close);
    assert.notEqual(sh.wickPrice, sh.close);
    assert.equal(sl.wickPrice, candles[5]!.low);
    assert.equal(sl.close, candles[5]!.close);
  });

  it("4. Structure table rows include SH and SL", () => {
    const rows = buildStructurePointRowsFromSlice(mockSlice(candles));
    assert.ok(rows.some((r) => r.type === "SH"));
    assert.ok(rows.some((r) => r.type === "SL"));
  });

  it("5–7. SH wick = high; SL wick = low; close = candle.close", () => {
    for (const row of buildStructurePointRowsFromSlice(mockSlice(candles))) {
      const c = candles[row.pivotIndex]!;
      assert.equal(row.close, c.close);
      assert.equal(row.open, c.open);
      assert.equal(row.high, c.high);
      assert.equal(row.low, c.low);
      if (row.type === "SH") {
        assert.equal(row.wickPrice, c.high);
      } else {
        assert.equal(row.wickPrice, c.low);
      }
    }
  });

  it("8. Row pivot index maps to candle index deterministically", () => {
    const rows = buildStructurePointRowsFromSlice(mockSlice(candles));
    for (const row of rows) {
      assert.equal(row.pivotIndex, row.pivotIndex);
      assert.equal(candles[row.pivotIndex]!.time, row.timeMs);
    }
  });

  it("9–11. MSL-16 scenario output unchanged by education mapping", () => {
    const ONE_H = 3_600_000;
    const series = Array.from({ length: 70 }, (_, i) => candle(i, 100 + i, 101 + i, 99 + i, 100 + i));
    series.forEach((c, i) => {
      c.time = i * ONE_H;
    });
    const surface = buildMarketStructureDescriptiveConfluenceSurfaceContext({
      timeframeInputs: [{ timeframeId: "1H", candles: series, evaluationBarIndex: 35 }],
      ltfTimeframeId: "1H",
      htfTimeframeId: "4H",
      swingConfig: { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 },
    });
    const before = JSON.stringify(buildMarketStructureScenarioInterpretationContext({ surface }));
    presentMarketStructureEducationPanel({
      chartSource: {
        schemaVersion: "1.0",
        ruleId: "MARKET_STRUCTURE_CHART_OVERLAY_SOURCE_V1",
        ltfTimeframeId: "1H",
        htfTimeframeId: "4H",
        timeframes: {},
      },
      chartTimeframeId: "15M",
      projection: {
        schemaVersion: "1.0",
        ruleId: "CHART_OVERLAY_PROJECTION_V1",
        chartTimeframeId: "15M",
        availability: "NOT_ESTABLISHED",
        evaluationBarIndex: 0,
        evaluationTimestamp: 0,
        markers: [],
        priceLines: [],
        verticalLines: [],
        tooltipItems: [],
        visibilityDefaults: {
          structure: true,
          internalStructureLabels: false,
          protected: true,
          breakEvents: true,
          liquidity: true,
          liquidityEvents: false,
          mss: false,
          htfContext: false,
        },
        researchFlags: [],
      },
      scenarioContext: buildMarketStructureScenarioInterpretationContext({ surface }),
    });
    const after = JSON.stringify(buildMarketStructureScenarioInterpretationContext({ surface }));
    assert.equal(before, after);
    assert.doesNotThrow(() => assertNoForbiddenScenarioInterpretationTokens(after));
  });

  it("10. 15M NOT_ESTABLISHED in education panel", () => {
    const panel = presentMarketStructureEducationPanel({
      chartSource: {
        schemaVersion: "1.0",
        ruleId: "MARKET_STRUCTURE_CHART_OVERLAY_SOURCE_V1",
        ltfTimeframeId: "1H",
        htfTimeframeId: "4H",
        timeframes: {},
      },
      chartTimeframeId: "15M",
      projection: {
        schemaVersion: "1.0",
        ruleId: "CHART_OVERLAY_PROJECTION_V1",
        chartTimeframeId: "15M",
        availability: "NOT_ESTABLISHED",
        evaluationBarIndex: 0,
        evaluationTimestamp: 0,
        markers: [],
        priceLines: [],
        verticalLines: [],
        tooltipItems: [],
        visibilityDefaults: {
          structure: true,
          internalStructureLabels: false,
          protected: true,
          breakEvents: true,
          liquidity: true,
          liquidityEvents: false,
          mss: false,
          htfContext: false,
        },
        researchFlags: [],
      },
      scenarioContext: null,
    });
    assert.equal(panel.availability, "NOT_ESTABLISHED");
    assert.equal(panel.fifteenMStatus, "NOT_ESTABLISHED");
    assert.equal(panel.structurePoints.length, 0);
    assert.equal(panel.educationalOhlcvWindow, null);
  });

  it("MSL-25 — 1H educational OHLCV window panel", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const E = 498;
    const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
      timeframeInputs: [{ timeframeId: "1H", candles: [...loaded.candles], evaluationBarIndex: E }],
      ltfTimeframeId: "1H",
      htfTimeframeId: "4H",
      horizonBars: 24,
      swingConfig: { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 },
      htfSourceTrack: "DERIVED_1H_4H",
    });
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const projection = buildMarketStructureChartOverlayProjection({
      surface: bundle.surface,
      chartSource: bundle.chartSource,
      chartTimeframeId: "1H",
      visibility: {
        structure: true,
        internalStructureLabels: false,
        protected: true,
        breakEvents: true,
        liquidity: true,
        liquidityEvents: false,
        mss: false,
        htfContext: false,
      },
    });
    const panel = presentMarketStructureEducationPanel({
      chartSource: bundle.chartSource,
      chartTimeframeId: "1H",
      projection,
      scenarioContext: scenario,
      symbol: "BTCUSDT",
    });
    assert.ok(panel.educationalOhlcvWindow);
    assert.equal(panel.educationalOhlcvWindow!.windowSizeReturned, 50);
    assert.equal(panel.educationalOhlcvWindow!.timeframeId, "1H");
  });

  it("13. Deterministic structure rows JSON", () => {
    const a = JSON.stringify(buildStructurePointRowsFromSlice(mockSlice(candles)));
    const b = JSON.stringify(buildStructurePointRowsFromSlice(mockSlice(candles)));
    assert.equal(a, b);
  });

  it("14. Frozen BTC checksum unchanged", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(loaded.candles),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("architecture — education presenter is read-model mapping only", () => {
    const src = readFileSync(
      join(process.cwd(), "src/browser/market-structure-ui-education-presenter.ts"),
      "utf8"
    );
    assert.ok(!src.includes("detectSwings"));
    assert.ok(!src.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
    assert.ok(!src.includes("fetch("));
    assert.ok(!src.includes("trade-evaluation"));
  });

  it("optional relation uses existing structure labels only", () => {
    const rows = buildStructurePointRowsFromSlice(mockSlice(candles));
    const sh = rows.find((r) => r.type === "SH")!;
    assert.equal(sh.relationLabel, "HH");
    const sl = rows.find((r) => r.type === "SL")!;
    assert.equal(sl.relationLabel, "HL");
  });
});
