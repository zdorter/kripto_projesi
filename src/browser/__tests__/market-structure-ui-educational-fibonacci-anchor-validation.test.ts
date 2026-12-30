import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BinanceFuturesOhlcvProvider } from "../../providers/binance-ohlcv";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../../wave/market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureEducationalElliottFibonacciContext } from "../../wave/market-structure/market-structure-educational-elliott-fibonacci-context";
import { pickMeaningfulFibonacciAnchorForTimeframe } from "../../wave/market-structure/market-structure-educational-fibonacci-anchor";
import { buildMarketStructureEducationalStructuralChartAnnotation } from "../../wave/market-structure/market-structure-educational-structural-chart-annotation";
import { buildMarketStructureEducationalStructuralLevelOverlay } from "../../wave/market-structure/market-structure-educational-structural-level-overlay";
import { buildMarketStructureEducationalOhlcvWindow } from "../../wave/market-structure/market-structure-educational-ohlcv-window";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../../wave/historical-frozen-ohlcv-dataset-hash";
import { closedEvaluationBarIndex } from "../market-structure-ui-data";
import { PRODUCTION_BINANCE_1H_LIMIT, PRODUCTION_UI_SWING_CONFIG } from "../market-structure-ui-production-ui-config";
import { EDUCATIONAL_ELLIOTT_CANVAS_ENABLED } from "../market-structure-ui-educational-elliott-fibonacci-context";
import {
  auditFibonacciAnchorForChart,
  buildFibAnchorValidationReport,
  projectFibAnchorValidationSnapshot,
} from "../market-structure-ui-educational-fibonacci-anchor-validation";
import {
  buildFinalEducationalUxViewMetrics,
  DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
} from "../market-structure-ui-final-educational-ux";
import { presentMarketStructureUiViewModel } from "../market-structure-ui-presenter";
import type { Candle } from "../../wave/types";
import type { MarketStructureEducationalElliottFibonacciContext } from "../../wave/market-structure/market-structure-educational-elliott-fibonacci-context-types";

const SKIP_LIVE = process.env.MSL50_SKIP_LIVE === "1";
const SYMBOLS = ["BTCUSDT", "ETHUSDT", "XRPUSDT"] as const;

async function getCandlesLive(provider: BinanceFuturesOhlcvProvider, symbol: string) {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await provider.getCandles(symbol, "1h", PRODUCTION_BINANCE_1H_LIMIT);
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    }
  }
  throw lastErr;
}

function buildEfi(
  symbol: string,
  candles: readonly Candle[],
  chartTf: "1H" | "4H" = "1H",
  evaluationBarIndex?: number
) {
  const evalBar = evaluationBarIndex ?? closedEvaluationBarIndex(candles.length);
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

function efiJson(ctx: MarketStructureEducationalElliottFibonacciContext): string {
  return JSON.stringify(ctx.ltf.fibonacci);
}

describe("market-structure-ui-educational-fibonacci-anchor-validation (MSL-50)", () => {
  const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("U — frozen checksum unchanged", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(btc),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("T — Elliott canvas remains OFF", () => {
    assert.equal(EDUCATIONAL_ELLIOTT_CANVAS_ENABLED, false);
  });

  it("Q — MSL-49 legacy anchor reproducible on frozen BTC", () => {
    const evalBar = closedEvaluationBarIndex(btc.length);
    const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
      timeframeInputs: [{ timeframeId: "1H", candles: [...btc], evaluationBarIndex: evalBar }],
      ltfTimeframeId: "1H",
      htfTimeframeId: "4H",
      horizonBars: 24,
      swingConfig: PRODUCTION_UI_SWING_CONFIG,
      htfSourceTrack: "DERIVED_1H_4H",
    });
    const slice = bundle.chartSource.timeframes["1H"];
    const ws = Math.max(0, evalBar - 50);
    assert.deepEqual(
      pickMeaningfulFibonacciAnchorForTimeframe(slice, evalBar, ws),
      pickMeaningfulFibonacciAnchorForTimeframe(slice, evalBar, ws)
    );
  });

  it("R/S — MSL-27 rebuild + MSL-41 density on frozen BTC", () => {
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
    "A–P live audit BTC/ETH/XRP 1H+4H + snapshot",
    { skip: SKIP_LIVE },
    async (t) => {
      const provider = new BinanceFuturesOhlcvProvider();
      const charts = [];
      for (const symbol of SYMBOLS) {
        let candles: Candle[];
        try {
          candles = await getCandlesLive(provider, symbol);
        } catch (err) {
          t.skip(`live market fetch unavailable: ${String(err)}`);
          return;
        }
        const full = buildEfi(symbol, candles, "1H");
        const eEarly = Math.max(0, full.evalBar - 5);
        const prefix = buildEfi(symbol, candles.slice(0, eEarly + 1), "1H", eEarly);

        for (const tf of ["1H", "4H"] as const) {
          const { ctx, bundle } = tf === "1H" ? full : buildEfi(symbol, candles, tf);
          const audit = auditFibonacciAnchorForChart({
            symbol,
            timeframe: tf,
            ctx,
            chartOverlaySource: bundle.chartSource,
            candles1h: candles,
            prefixCtx: prefix.ctx,
          });
          charts.push(audit);

          if (audit.selectedAnchor) {
            assert.ok(audit.directionValid, `${symbol} ${tf} direction`);
            assert.equal(audit.futureLeakage, false, `${symbol} ${tf} future leak`);
            assert.ok(audit.selectedAnchor.endBar <= audit.evaluationBarIndex);
            assert.ok(audit.anchorRangePercent != null);
            assert.ok(audit.alternatives.length <= 3);
            assert.ok(audit.visualAnchorAligned);
          }

          if (symbol === "XRPUSDT" && tf === "1H" && audit.fibSpreadPercent != null) {
            assert.ok(audit.fibSpreadPercent > 0);
            assert.ok(audit.selectedAnchor?.source !== "Major support/resistance overlay");
          }

          if (tf === "4H" && full.ctx.ltf.fibonacci.anchor && ctx.htf?.fibonacci.anchor) {
            const l = full.ctx.ltf.fibonacci.anchor;
            const h = ctx.htf.fibonacci.anchor;
            assert.notDeepEqual(
              { s: l.startBarIndex, e: l.endBarIndex },
              { s: h.startBarIndex, e: h.endBarIndex }
            );
          }
        }
      }

      const report = buildFibAnchorValidationReport({
        timestamp: new Date().toISOString(),
        charts,
      });
      assert.ok(report.btc1hSpecialFinding);
      assert.ok(
        ["CLEARLY_MEANINGFUL", "MEANINGFUL_BUT_SMALL", "BORDERLINE", "NOT_MEANINGFUL"].includes(
          report.btc1hSpecialFinding!.classification
        )
      );

      mkdirSync(join(process.cwd(), "validation-output"), { recursive: true });
      writeFileSync(
        join(process.cwd(), "validation-output/msl-50-snapshot.json"),
        `${JSON.stringify(projectFibAnchorValidationSnapshot(report), null, 2)}\n`,
        "utf8"
      );

      for (const sym of SYMBOLS) {
        for (const tf of ["1H", "4H"] as const) {
          const row = charts.find((c) => c.symbol === sym && c.timeframe === tf);
          assert.ok(row, `${sym} ${tf} audit row`);
        }
      }
    }
  );

  it("K — prefix consistency on frozen BTC 1H audit", () => {
    const eEarly = closedEvaluationBarIndex(btc.length) - 10;
    const subset = btc.slice(0, eEarly + 1);
    const fromFull = buildEfi("BTCUSDT", btc, "1H", eEarly);
    const fromPrefix = buildEfi("BTCUSDT", subset, "1H", eEarly);
    const audit = auditFibonacciAnchorForChart({
      symbol: "BTCUSDT",
      timeframe: "1H",
      ctx: fromFull.ctx,
      chartOverlaySource: fromFull.bundle.chartSource,
      candles1h: btc,
      prefixCtx: fromPrefix.ctx,
    });
    assert.equal(audit.prefixConsistency, true);
    assert.equal(audit.futureLeakage, false);
  });
});
