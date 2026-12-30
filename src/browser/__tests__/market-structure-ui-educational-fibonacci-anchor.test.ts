import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BinanceFuturesOhlcvProvider } from "../../providers/binance-ohlcv";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../../wave/market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureEducationalElliottFibonacciContext } from "../../wave/market-structure/market-structure-educational-elliott-fibonacci-context";
import { buildMarketStructureEducationalStructuralChartAnnotation } from "../../wave/market-structure/market-structure-educational-structural-chart-annotation";
import { buildMarketStructureEducationalStructuralLevelOverlay } from "../../wave/market-structure/market-structure-educational-structural-level-overlay";
import { buildMarketStructureEducationalOhlcvWindow } from "../../wave/market-structure/market-structure-educational-ohlcv-window";
import {
  isMeaningfulFibLeg,
  selectMeaningfulFibonacciAnchor,
} from "../../wave/market-structure/market-structure-educational-fibonacci-anchor";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../../wave/historical-frozen-ohlcv-dataset-hash";
import { closedEvaluationBarIndex } from "../market-structure-ui-data";
import { PRODUCTION_BINANCE_1H_LIMIT, PRODUCTION_UI_SWING_CONFIG } from "../market-structure-ui-production-ui-config";
import {
  EDUCATIONAL_ELLIOTT_CANVAS_ENABLED,
  fibLevelsForChart,
  renderFibonacciAnchorPanelBlock,
} from "../market-structure-ui-educational-elliott-fibonacci-context";
import {
  buildFinalEducationalUxViewMetrics,
  DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
} from "../market-structure-ui-final-educational-ux";
import { presentMarketStructureUiViewModel } from "../market-structure-ui-presenter";
import { formatEducationalUtcBarTime } from "../market-structure-ui-educational-elliott-detail";
import type { Candle } from "../../wave/types";

const SKIP_LIVE = process.env.MSL49_SKIP_LIVE === "1";
const EFI_ON = {
  enabled: true,
  fibonacci: true,
  elliott: true,
  elliottLabels: false,
  fibonacciLevels: true,
  anchor: true,
  educationalNotes: true,
} as const;

function buildEfi(symbol: string, candles: readonly Candle[], chartTf: "1H" | "4H" = "1H") {
  const evalBar = closedEvaluationBarIndex(candles.length);
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...candles], evaluationBarIndex: evalBar }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    horizonBars: 24,
    swingConfig: PRODUCTION_UI_SWING_CONFIG,
    htfSourceTrack: "DERIVED_1H_4H",
  });
  const base = {
    symbol,
    evaluationBarIndex: evalBar,
    evaluationPrice: candles[evalBar]!.close,
    evaluationTime: candles[evalBar]!.time,
    structureSurface: bundle.surface,
    chartOverlaySource: bundle.chartSource,
    educationalOhlcvWindow: buildMarketStructureEducationalOhlcvWindow({
      candles,
      evaluationBarIndex: evalBar,
      symbol,
    }),
  };
  const annotation = buildMarketStructureEducationalStructuralChartAnnotation(base);
  const overlay = buildMarketStructureEducationalStructuralLevelOverlay({
    ...base,
    educationalStructuralChartAnnotation: annotation,
  });
  const ctx = buildMarketStructureEducationalElliottFibonacciContext({
    ...base,
    chartTimeframeId: chartTf,
    educationalStructuralChartAnnotation: annotation,
    educationalStructuralLevelOverlay: overlay,
  });
  return { ctx, evalBar, bundle, candles };
}

function fibSpreadPct(levels: readonly { price: number }[]): number {
  if (levels.length < 2) {
    return 0;
  }
  const prices = levels.map((l) => l.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const mid = (min + max) / 2;
  return mid > 0 ? ((max - min) / mid) * 100 : 0;
}

function snapshotRow(symbol: string, tf: "1H" | "4H", ctx: ReturnType<typeof buildEfi>["ctx"], candles: readonly Candle[]) {
  const fib = tf === "4H" && ctx.htf ? ctx.htf.fibonacci : ctx.ltf.fibonacci;
  const a = fib.anchor;
  return {
    symbol,
    timeframe: tf,
    anchorSource: a?.source ?? null,
    anchorDirection: a?.direction ?? null,
    startBar: a?.startBarIndex ?? null,
    startTimeUtc: a ? formatEducationalUtcBarTime(a.startTimeMs ?? candles[a.startBarIndex]?.time ?? null) : null,
    startPrice: a?.startPrice ?? null,
    startStructureLabel: a?.startStructureLabel ?? null,
    endBar: a?.endBarIndex ?? null,
    endTimeUtc: a ? formatEducationalUtcBarTime(a.endTimeMs ?? candles[a.endBarIndex]?.time ?? null) : null,
    endPrice: a?.endPrice ?? null,
    endStructureLabel: a?.endStructureLabel ?? null,
    priceRange: a?.priceRange ?? null,
    percentageRange: a?.priceRangePercent ?? null,
    anchorStatus: a?.status ?? fib.fibonacciStatusNote,
    fibLevels: fib.retracementLevels.map((l) => ({ ratio: l.ratio, price: l.price })),
    microSwingRejected: fib.microSwingRejected,
    fibonacciEstablished: fib.fibonacciEstablished,
    fibSpreadPct: fibSpreadPct(fib.retracementLevels),
  };
}

describe("market-structure-ui-educational-fibonacci-anchor (MSL-49)", () => {
  const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("S — frozen checksum unchanged", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(btc),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("A — tiny local move rejected (REJECT_MICRO_SWING)", () => {
    assert.equal(
      isMeaningfulFibLeg({
        startBarIndex: 10,
        endBarIndex: 14,
        startPrice: 1.31,
        endPrice: 1.305,
        atrAtEnd: 0.02,
      }),
      false
    );
    const candles: Candle[] = [];
    for (let i = 0; i < 30; i++) {
      candles.push({
        time: i * 3_600_000,
        open: 1.3,
        high: 1.301,
        low: 1.299,
        close: 1.3,
        volume: 1,
      });
    }
    const sel = selectMeaningfulFibonacciAnchor({
      spine: [
        {
          pivotIndex: 10,
          price: 1.305,
          swingType: "HIGH",
          structureLabel: "SH",
          confirmationBarIndex: 12,
        },
        {
          pivotIndex: 14,
          price: 1.3,
          swingType: "LOW",
          structureLabel: "SL",
          confirmationBarIndex: 16,
        },
      ],
      candles,
      evaluationBarIndex: 20,
    });
    assert.equal(sel.anchor, null);
    assert.equal(sel.rejectedReason, "REJECT_MICRO_SWING");
  });

  it("B/C/D/E — meaningful SH→SL and SL→SH with direction", () => {
    const candles: Candle[] = [];
    for (let i = 0; i < 80; i++) {
      const wave = Math.sin(i / 8) * 0.5;
      const base = 1.2 + wave + i * 0.002;
      candles.push({
        time: i * 3_600_000,
        open: base,
        high: base + 0.08,
        low: base - 0.08,
        close: base,
        volume: 10,
      });
    }
    const down = selectMeaningfulFibonacciAnchor({
      spine: [
        {
          pivotIndex: 20,
          price: 1.55,
          swingType: "HIGH",
          structureLabel: "SH",
          confirmationBarIndex: 22,
        },
        {
          pivotIndex: 50,
          price: 1.25,
          swingType: "LOW",
          structureLabel: "SL",
          confirmationBarIndex: 52,
        },
      ],
      candles,
      evaluationBarIndex: 60,
    });
    assert.ok(down.anchor);
    assert.equal(down.anchor!.direction, "DOWN");
    assert.equal(down.anchor!.status, "MEANINGFUL_COMPLETED_SWING");

    const up = selectMeaningfulFibonacciAnchor({
      spine: [
        {
          pivotIndex: 10,
          price: 1.2,
          swingType: "LOW",
          structureLabel: "SL",
          confirmationBarIndex: 12,
        },
        {
          pivotIndex: 40,
          price: 1.6,
          swingType: "HIGH",
          structureLabel: "SH",
          confirmationBarIndex: 42,
        },
      ],
      candles,
      evaluationBarIndex: 55,
    });
    assert.ok(up.anchor);
    assert.equal(up.anchor!.direction, "UP");
  });

  it("F — completed meaningful swing preferred over micro tail", () => {
    const { ctx } = buildEfi("BTCUSDT", btc);
    const a = ctx.ltf.fibonacci.anchor;
    if (a) {
      assert.ok(a.endBarIndex <= ctx.evaluation.evaluationBarIndex);
      assert.ok((a.priceRange ?? 0) > 0);
    }
  });

  it("G — major overlay is not blindly used as Fib anchor", () => {
    const { ctx } = buildEfi("BTCUSDT", btc);
    const src = ctx.ltf.fibonacci.anchor?.source ?? "";
    assert.ok(!src.toLowerCase().includes("major support/resistance overlay"));
    assert.ok(!src.toLowerCase().includes("major resistance/support overlay"));
  });

  it("H/I/J/K/L/M — anchor fields on frozen BTC", () => {
    const { ctx } = buildEfi("BTCUSDT", btc);
    const fib = ctx.ltf.fibonacci;
    if (fib.fibonacciEstablished && fib.anchor) {
      const a = fib.anchor;
      assert.ok(a.startBarIndex >= 0);
      assert.ok(a.endBarIndex >= a.startBarIndex);
      assert.ok(Number.isFinite(a.startPrice));
      assert.ok(Number.isFinite(a.endPrice));
      assert.ok(a.startStructureLabel);
      assert.ok(a.endStructureLabel);
      assert.ok((a.priceRange ?? 0) > 0);
      assert.ok((a.priceRangePercent ?? 0) > 0);
      assert.ok(a.source === "CONFIRMED_SWING" || a.source === "STRUCTURE_SPINE");
    }
  });

  it("N — no meaningful swing yields NOT ESTABLISHED panel copy", () => {
    const fib = {
      anchor: null,
      retracementLevels: [],
      extensionLevels: [],
      structureOverlaps: [],
      currentPriceRegionNote: null,
      fibonacciEstablished: false,
      fibonacciStatusNote: "NOT ESTABLISHED — Meaningful completed swing not available.",
      microSwingRejected: true,
    };
    const html = renderFibonacciAnchorPanelBlock(fib);
    assert.match(html, /NOT ESTABLISHED/);
  });

  it("O — 1H and 4H anchors independent", () => {
    const { ctx } = buildEfi("BTCUSDT", btc, "1H");
    assert.ok(ctx.htf);
    const a1 = ctx.ltf.fibonacci.anchor;
    const a4 = ctx.htf!.fibonacci.anchor;
    if (a1 && a4) {
      assert.notDeepEqual(
        { s: a1.startBarIndex, e: a1.endBarIndex, p0: a1.startPrice, p1: a1.endPrice },
        { s: a4.startBarIndex, e: a4.endBarIndex, p0: a4.startPrice, p1: a4.endPrice }
      );
    }
  });

  it("P — Elliott canvas unchanged (MSL-47)", () => {
    assert.equal(EDUCATIONAL_ELLIOTT_CANVAS_ENABLED, false);
    const { ctx } = buildEfi("BTCUSDT", btc);
    assert.ok(ctx.ltf.elliott.counts.length >= 1);
  });

  it("Q/R — MSL-27 frozen rebuild + MSL-41 density", () => {
    const evalBar = closedEvaluationBarIndex(btc.length);
    const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
      timeframeInputs: [{ timeframeId: "1H", candles: [...btc], evaluationBarIndex: evalBar }],
      ltfTimeframeId: "1H",
      htfTimeframeId: "4H",
      horizonBars: 24,
      swingConfig: PRODUCTION_UI_SWING_CONFIG,
      htfSourceTrack: "DERIVED_1H_4H",
    });
    const vm = presentMarketStructureUiViewModel({
      surface: bundle.surface,
      symbol: "BTCUSDT",
      dataMode: "RESEARCH_FROZEN",
      loadStatus: "ready",
      chartOverlaySource: bundle.chartSource,
      ltfCandles: btc,
      evaluationBarIndex: evalBar,
      evaluationPrice: btc[evalBar]!.close,
    });
    const m = buildFinalEducationalUxViewMetrics({
      vm,
      bundle,
      chartTf: "1H",
      masterModes: { ...DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES, elliottFibonacci: true },
    });
    assert.ok(m.structureMarkerCount <= 60);
  });

  it(
    "live validation BTC/XRP 1H+4H + snapshot",
    { skip: SKIP_LIVE },
    async () => {
      const provider = new BinanceFuturesOhlcvProvider();
      const rows: Record<string, unknown>[] = [];
      for (const symbol of ["BTCUSDT", "XRPUSDT"]) {
        const candles = await provider.getCandles(symbol, "1h", PRODUCTION_BINANCE_1H_LIMIT);
        for (const tf of ["1H", "4H"] as const) {
          const { ctx } = buildEfi(symbol, candles, tf);
          const row = snapshotRow(symbol, tf, ctx, candles);
          rows.push(row);
          if (symbol === "XRPUSDT" && tf === "1H" && row.fibonacciEstablished) {
            assert.ok(fibLevelsForChart(ctx, EFI_ON).length >= 4);
            assert.ok((row.fibSpreadPct as number) > 0);
          }
          if (row.fibonacciEstablished) {
            assert.ok(!String(row.anchorSource).toLowerCase().includes("major"));
          }
        }
      }
      mkdirSync(join(process.cwd(), "validation-output"), { recursive: true });
      writeFileSync(
        join(process.cwd(), "validation-output/msl-49-snapshot.json"),
        `${JSON.stringify({ schemaVersion: "MSL-49_FIB_ANCHOR_V1", rows }, null, 2)}\n`,
        "utf8"
      );
    }
  );
});
