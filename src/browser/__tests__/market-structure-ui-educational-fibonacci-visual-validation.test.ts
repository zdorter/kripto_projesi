import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BinanceFuturesOhlcvProvider } from "../../providers/binance-ohlcv";
import { pickMeaningfulFibonacciAnchorForTimeframe } from "../../wave/market-structure/market-structure-educational-fibonacci-anchor";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../../wave/historical-frozen-ohlcv-dataset-hash";
import { closedEvaluationBarIndex } from "../market-structure-ui-data";
import { PRODUCTION_BINANCE_1H_LIMIT, PRODUCTION_UI_SWING_CONFIG } from "../market-structure-ui-production-ui-config";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../../wave/market-structure/market-structure-descriptive-confluence-surface";
import { EDUCATIONAL_ELLIOTT_CANVAS_ENABLED } from "../market-structure-ui-educational-elliott-fibonacci-context";
import {
  auditEducationalFibVisualChart,
  auditMsl39MasterIsolation,
  buildEfiStack,
  buildFibVisualValidationReport,
} from "../market-structure-ui-educational-fibonacci-visual-validation";
import type { Candle } from "../../wave/types";

const SKIP_LIVE = process.env.MSL52_SKIP_LIVE === "1";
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

describe("market-structure-ui-educational-fibonacci-visual-validation (MSL-52)", () => {
  const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("frozen checksum unchanged", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(btc),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("Elliott canvas OFF", () => {
    assert.equal(EDUCATIONAL_ELLIOTT_CANVAS_ENABLED, false);
  });

  it("MSL-39 master isolation", () => {
    const iso = auditMsl39MasterIsolation();
    assert.equal(iso.pass, true, iso.notes.join("; "));
  });

  it("MSL-49 legacy picker stable on frozen BTC", () => {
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

  it(
    "live 6-chart visual audit + snapshot",
    { skip: SKIP_LIVE },
    async (t) => {
      const provider = new BinanceFuturesOhlcvProvider();
      const audits = [];
      for (const symbol of SYMBOLS) {
        let candles: Candle[];
        try {
          candles = await getCandlesLive(provider, symbol);
        } catch (err) {
          t.skip(`live fetch unavailable: ${String(err)}`);
          return;
        }
        for (const tf of ["1H", "4H"] as const) {
          const stack = buildEfiStack(symbol, candles, tf);
          const audit = auditEducationalFibVisualChart({
            symbol,
            timeframe: tf,
            ctx: stack.ctx,
            vm: stack.vm,
            bundle: stack.bundle,
            candles: stack.candles,
            chartOverlaySource: stack.bundle.chartSource,
          });
          audits.push(audit);
          assert.equal(audit.canvasElliottVisible, false);
          assert.equal(audit.msl51ApplyTunedToProduction, false);
          assert.equal(audit.legacyMatchesDisplayedAnchor, true);
          assert.equal(audit.fibDirectionError, false);
          assert.equal(audit.traceability.futureLeakage, "PASS");
          if (audit.anchor.fibonacciEstablished && audit.anchor.direction === "DOWN") {
            assert.ok((audit.anchor.startPrice ?? 0) > (audit.anchor.endPrice ?? 0));
          }
          assert.ok(audit.structureMarkerCount <= 60);
        }
      }
      const report = buildFibVisualValidationReport({
        timestamp: new Date().toISOString(),
        charts: audits,
      });
      for (const sym of SYMBOLS) {
        assert.equal(report.independence[sym], "INDEPENDENT");
      }
      const bySym: Record<string, Record<string, unknown>> = {};
      for (const a of audits) {
        bySym[a.symbol] ??= {};
        bySym[a.symbol]![a.timeframe] = {
          anchor: a.anchor,
          fibDensity: a.fibDensity,
          structureOverlap: a.structureOverlapSummary,
          structureOverlaps: a.structureOverlaps,
          traceability: a.traceability,
          canvasElliottVisible: a.canvasElliottVisible,
          markerCount: a.structureMarkerCount,
          fibCanvasLineCount: a.fibCanvasLineCount,
          validationResult: a.validationResult,
        };
      }
      mkdirSync(join(process.cwd(), "validation-output"), { recursive: true });
      writeFileSync(
        join(process.cwd(), "validation-output/msl-52-snapshot.json"),
        `${JSON.stringify({ ...report, symbols: bySym }, null, 2)}\n`,
        "utf8"
      );
      assert.ok(
        report.finalDecision === "FIBONACCI_VISUAL_VALIDATED" ||
          report.finalDecision === "FIBONACCI_PRESENTATION_NEEDS_TUNING"
      );
    }
  );

  it("1H/4H traceability on frozen BTC", () => {
    const stack = buildEfiStack("BTCUSDT", btc, "1H");
    const a1 = auditEducationalFibVisualChart({
      symbol: "BTCUSDT",
      timeframe: "1H",
      ctx: stack.ctx,
      vm: stack.vm,
      bundle: stack.bundle,
      candles: stack.candles,
      chartOverlaySource: stack.bundle.chartSource,
    });
    const stack4 = buildEfiStack("BTCUSDT", btc, "4H");
    const a4 = auditEducationalFibVisualChart({
      symbol: "BTCUSDT",
      timeframe: "4H",
      ctx: stack4.ctx,
      vm: stack4.vm,
      bundle: stack4.bundle,
      candles: stack4.candles,
      chartOverlaySource: stack4.bundle.chartSource,
    });
    if (a1.anchor.fibonacciEstablished) {
      assert.equal(a1.traceability.futureLeakage, "PASS");
    }
    if (a4.anchor.fibonacciEstablished) {
      assert.equal(a4.traceability.futureLeakage, "PASS");
    }
  });
});
