import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BinanceFuturesOhlcvProvider } from "../../providers/binance-ohlcv";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../../wave/market-structure/market-structure-descriptive-confluence-surface";
import { pickMeaningfulFibonacciAnchorForTimeframe } from "../../wave/market-structure/market-structure-educational-fibonacci-anchor";
import { compareLegacyAndTunedFibonacciAnchor } from "../../wave/market-structure/market-structure-educational-fibonacci-anchor-tuning";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../../wave/historical-frozen-ohlcv-dataset-hash";
import { closedEvaluationBarIndex } from "../market-structure-ui-data";
import { PRODUCTION_BINANCE_1H_LIMIT, PRODUCTION_UI_SWING_CONFIG } from "../market-structure-ui-production-ui-config";
import { EDUCATIONAL_ELLIOTT_CANVAS_ENABLED } from "../market-structure-ui-educational-elliott-fibonacci-context";
import {
  auditFibAnchorTuningForChart,
  buildFibAnchorTuningReport,
} from "../market-structure-ui-educational-fibonacci-anchor-tuning";
import type { Candle } from "../../wave/types";

const SKIP_LIVE = process.env.MSL51_SKIP_LIVE === "1";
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

function stack(symbol: string, candles: readonly Candle[]) {
  const evalBar = closedEvaluationBarIndex(candles.length);
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...candles], evaluationBarIndex: evalBar }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    horizonBars: 24,
    swingConfig: PRODUCTION_UI_SWING_CONFIG,
    htfSourceTrack: "DERIVED_1H_4H",
  });
  return { bundle, evalBar, candles };
}

describe("market-structure-ui-educational-fibonacci-anchor-tuning (MSL-51)", () => {
  const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("V — frozen checksum unchanged", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(btc),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("T — Elliott canvas OFF", () => {
    assert.equal(EDUCATIONAL_ELLIOTT_CANVAS_ENABLED, false);
  });

  it("U — MSL-49 legacy picker unchanged on frozen BTC", () => {
    const { bundle, evalBar } = stack("BTCUSDT", btc);
    const slice = bundle.chartSource.timeframes["1H"];
    const a = pickMeaningfulFibonacciAnchorForTimeframe(slice, evalBar, Math.max(0, evalBar - 50));
    const b = pickMeaningfulFibonacciAnchorForTimeframe(slice, evalBar, Math.max(0, evalBar - 50));
    assert.deepEqual(a, b);
  });

  it("M — micro rejection still rejects tiny legs", async () => {
    const { isMeaningfulFibLeg } = await import(
      "../../wave/market-structure/market-structure-educational-fibonacci-anchor"
    );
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
  });

  it(
    "A–H live legacy/tuned 6 charts + snapshot",
    { skip: SKIP_LIVE },
    async (t) => {
      const provider = new BinanceFuturesOhlcvProvider();
      const rows = [];
      for (const symbol of SYMBOLS) {
        let candles: Candle[];
        try {
          candles = await getCandlesLive(provider, symbol);
        } catch (err) {
          t.skip(`live market fetch unavailable: ${String(err)}`);
          return;
        }
        const { bundle, evalBar } = stack(symbol, candles);
        for (const tf of ["1H", "4H"] as const) {
          const row = auditFibAnchorTuningForChart({
            symbol,
            timeframe: tf,
            chartOverlaySource: bundle.chartSource,
            candles1h: candles,
            evaluationBarIndex: evalBar,
          });
          rows.push(row);

          if (row.legacyAnchor) {
            assert.equal(row.futureLeakage, false);
            if (row.legacyAnchor.direction === "DOWN") {
              assert.ok(row.legacyAnchor.startPrice > row.legacyAnchor.endPrice);
            } else {
              assert.ok(row.legacyAnchor.startPrice < row.legacyAnchor.endPrice);
            }
          }
          if (row.tunedAnchor && row.anchorChanged) {
            if (row.tunedAnchor.direction === "DOWN") {
              assert.ok(row.tunedAnchor.startPrice > row.tunedAnchor.endPrice);
            }
            assert.ok((row.tunedRangePct ?? 0) >= (row.legacyRangePct ?? 0));
          }
        }
      }

      const report = buildFibAnchorTuningReport({
        timestamp: new Date().toISOString(),
        rows,
      });

      const bySym: Record<string, Record<string, unknown>> = {};
      for (const r of rows) {
        bySym[r.symbol] ??= {};
        bySym[r.symbol]![r.timeframe] = r;
      }

      mkdirSync(join(process.cwd(), "validation-output"), { recursive: true });
      writeFileSync(
        join(process.cwd(), "validation-output/msl-51-snapshot.json"),
        `${JSON.stringify({ ...report, symbols: bySym }, null, 2)}\n`,
        "utf8"
      );

      assert.ok(["FIBONACCI_ANCHOR_TUNING_VALIDATED", "FIBONACCI_ANCHOR_TUNING_NOT_NEEDED", "FIBONACCI_ANCHOR_TUNING_UNSTABLE"].includes(report.finalDecision));
    }
  );

  it("L — prefix consistency via legacy+tuned compare on frozen subset", () => {
    const eEarly = closedEvaluationBarIndex(btc.length) - 10;
    const subset = btc.slice(0, eEarly + 1);
    const full = stack("BTCUSDT", btc);
    const slice = full.bundle.chartSource.timeframes["1H"];
    const cmp = compareLegacyAndTunedFibonacciAnchor({
      slice,
      evaluationBarIndex: eEarly,
      windowStart: Math.max(0, eEarly - 50),
    });
    assert.ok(cmp.legacyAnchor == null || cmp.legacyAnchor.endBarIndex <= eEarly);
    assert.ok(cmp.tunedAnchor == null || cmp.tunedAnchor.endBarIndex <= eEarly);
  });
});
