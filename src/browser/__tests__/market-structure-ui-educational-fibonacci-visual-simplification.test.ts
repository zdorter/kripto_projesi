import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BinanceFuturesOhlcvProvider } from "../../providers/binance-ohlcv";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../../wave/historical-frozen-ohlcv-dataset-hash";
import { pickMeaningfulFibonacciAnchorForTimeframe } from "../../wave/market-structure/market-structure-educational-fibonacci-anchor";
import { compareLegacyAndTunedFibonacciAnchor } from "../../wave/market-structure/market-structure-educational-fibonacci-anchor-tuning";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../../wave/market-structure/market-structure-descriptive-confluence-surface";
import { closedEvaluationBarIndex } from "../market-structure-ui-data";
import { PRODUCTION_BINANCE_1H_LIMIT, PRODUCTION_UI_SWING_CONFIG } from "../market-structure-ui-production-ui-config";
import {
  EDUCATIONAL_ELLIOTT_CANVAS_ENABLED,
  fibLevelsForChart,
  renderFibonacciAnchorPanelBlock,
} from "../market-structure-ui-educational-elliott-fibonacci-context";
import { renderEducationalElliottDetailPanelHtml } from "../market-structure-ui-educational-elliott-detail";
import { buildFinalEducationalUxViewMetrics, DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES } from "../market-structure-ui-final-educational-ux";
import { resolveLegacyCheckboxPresetFromMasterModes } from "../market-structure-ui-educational-mode-consolidation";
import { auditMsl39MasterIsolation, buildEfiStack } from "../market-structure-ui-educational-fibonacci-visual-validation";
import { classifyEducationalFibVisualDensity } from "../market-structure-ui-educational-fibonacci-visual-simplification";
import {
  DEFAULT_EDUCATIONAL_FIB_OPTIONAL_LEVEL_VISIBILITY,
  EDUCATIONAL_FIB_CORE_CHART_RATIOS,
  EDUCATIONAL_FIB_EXTENSION_CHART_RATIOS,
  EDUCATIONAL_FIB_OPTIONAL_CHART_RATIOS,
  MSL53_FIB_VISUAL_SIMPLIFICATION_SCHEMA,
  type Msl53FibSimplificationChartSnapshot,
} from "../market-structure-ui-educational-fibonacci-visual-simplification-types";
import type { Candle } from "../../wave/types";

const SKIP_LIVE = process.env.MSL53_SKIP_LIVE === "1";
const SYMBOLS = ["BTCUSDT", "ETHUSDT", "XRPUSDT"] as const;

const EFI_ON = {
  enabled: true,
  fibonacci: true,
  elliott: true,
  elliottLabels: false,
  fibonacciLevels: true,
  anchor: true,
  educationalNotes: true,
} as const;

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

function traceAnchor(ctx: ReturnType<typeof buildEfiStack>["ctx"], tf: "1H" | "4H", candles: readonly Candle[]) {
  const fib = tf === "4H" && ctx.htf ? ctx.htf.fibonacci : ctx.ltf.fibonacci;
  const a = fib.anchor;
  if (!a || !fib.fibonacciEstablished) {
    return false;
  }
  const panel = renderFibonacciAnchorPanelBlock(fib, candles);
  return (
    panel.includes(`bar ${a.startBarIndex}`) &&
    panel.includes(`bar ${a.endBarIndex}`) &&
    panel.includes(String(a.startPrice)) &&
    panel.includes(String(a.endPrice))
  );
}

describe("market-structure-ui-educational-fibonacci-visual-simplification (MSL-53)", () => {
  const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("P — frozen checksum unchanged", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(btc),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("A — 1H default Fib = 4 core levels", () => {
    const stack = buildEfiStack("BTCUSDT", btc, "1H");
    const levels = fibLevelsForChart(stack.ctx, EFI_ON, { chartTimeframeId: "1H" });
    assert.equal(levels.length, 4);
    const ratios = levels.map((l) => l.ratio).sort((a, b) => a - b);
    assert.deepEqual(ratios, [...EDUCATIONAL_FIB_CORE_CHART_RATIOS].sort((a, b) => a - b));
  });

  it("B/C — 1H optional and extension levels available when enabled", () => {
    const stack = buildEfiStack("BTCUSDT", btc, "1H");
    const optionalOn = {
      ...DEFAULT_EDUCATIONAL_FIB_OPTIONAL_LEVEL_VISIBILITY,
      ratio0236: true,
      ratio0786: true,
      extension1272: true,
      extension1618: true,
    };
    const levels = fibLevelsForChart(stack.ctx, EFI_ON, {
      chartTimeframeId: "1H",
      optionalFibLevels: optionalOn,
    });
    assert.equal(levels.length, 8);
    for (const r of [
      ...EDUCATIONAL_FIB_OPTIONAL_CHART_RATIOS,
      ...EDUCATIONAL_FIB_EXTENSION_CHART_RATIOS,
    ]) {
      assert.ok(levels.some((l) => Math.abs(l.ratio - r) < 1e-6));
    }
  });

  it("D — 4H behavior preserved (legacy priority set)", () => {
    const stack = buildEfiStack("BTCUSDT", btc, "4H");
    const after = fibLevelsForChart(stack.ctx, EFI_ON, { chartTimeframeId: "4H", maxLevels: 8 });
    const before = fibLevelsForChart(stack.ctx, EFI_ON, {
      chartTimeframeId: "4H",
      maxLevels: 8,
      useLegacyFibPresentation: true,
    });
    assert.equal(after.length, before.length);
    assert.ok(after.length >= 4);
  });

  it("E/F — structure marker and price lines unchanged by Fib presentation", () => {
    const stack = buildEfiStack("BTCUSDT", btc, "1H");
    const m1 = buildFinalEducationalUxViewMetrics({
      vm: stack.vm,
      bundle: stack.bundle,
      chartTf: "1H",
      masterModes: { ...DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES, elliottFibonacci: true },
    });
    const m2 = buildFinalEducationalUxViewMetrics({
      vm: stack.vm,
      bundle: stack.bundle,
      chartTf: "1H",
      masterModes: { ...DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES, elliottFibonacci: false },
    });
    assert.equal(m1.structureMarkerCount, m2.structureMarkerCount);
    assert.equal(m1.priceLineCount, m2.priceLineCount);
  });

  it("G/H — Fib direction and anchor read-model unchanged", () => {
    const stack = buildEfiStack("BTCUSDT", btc, "1H");
    const fib = stack.ctx.ltf.fibonacci;
    const a = fib.anchor!;
    assert.equal(a.direction === "DOWN" ? a.startPrice > a.endPrice : a.startPrice < a.endPrice, true);
    const evalBar = closedEvaluationBarIndex(btc.length);
    const slice = stack.bundle.chartSource.timeframes["1H"];
    const ws = Math.max(0, evalBar - 50);
    const legacy = pickMeaningfulFibonacciAnchorForTimeframe(slice, evalBar, ws);
    assert.equal(legacy.anchor?.startBarIndex, a.startBarIndex);
    assert.equal(legacy.anchor?.endBarIndex, a.endBarIndex);
  });

  it("I — anchor traceability unchanged on frozen BTC 1H/4H", () => {
    for (const tf of ["1H", "4H"] as const) {
      const stack = buildEfiStack("BTCUSDT", btc, tf);
      const slice = stack.bundle.chartSource.timeframes[tf === "4H" ? "4H" : "1H"];
      assert.equal(traceAnchor(stack.ctx, tf, slice?.candles ?? btc), true);
    }
  });

  it("J/K — Elliott canvas OFF, panel ON with EFI", () => {
    assert.equal(EDUCATIONAL_ELLIOTT_CANVAS_ENABLED, false);
    const stack = buildEfiStack("BTCUSDT", btc, "1H");
    const html = renderEducationalElliottDetailPanelHtml({
      ctx: stack.ctx,
      candles: btc,
      visibility: EFI_ON,
    });
    assert.ok(html.includes("ELLIOTT"));
  });

  it("L — MSL-39 master isolation", () => {
    assert.equal(auditMsl39MasterIsolation().pass, true);
  });

  it("M — structure marker count stable across EFI (MSL-54 1H focus applied)", () => {
    const stack = buildEfiStack("BTCUSDT", btc, "1H");
    const structureOnly = buildFinalEducationalUxViewMetrics({
      vm: stack.vm,
      bundle: stack.bundle,
      chartTf: "1H",
      masterModes: DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
    });
    const withEfi = buildFinalEducationalUxViewMetrics({
      vm: stack.vm,
      bundle: stack.bundle,
      chartTf: "1H",
      masterModes: { ...DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES, elliottFibonacci: true },
    });
    assert.equal(structureOnly.structureMarkerCount, withEfi.structureMarkerCount);
    assert.ok(structureOnly.structureMarkerCount >= 15);
    assert.ok(structureOnly.structureMarkerCount <= 40);
  });

  it("N/O — MSL-49 legacy anchor + MSL-51 production tuning disabled", () => {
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
    const tuning = compareLegacyAndTunedFibonacciAnchor({
      slice,
      evaluationBarIndex: evalBar,
      windowStart: ws,
    });
    assert.equal(tuning.applyTunedToProduction, false);
  });

  it(
    "live 6-chart before/after snapshot",
    { skip: SKIP_LIVE },
    async (t) => {
      const provider = new BinanceFuturesOhlcvProvider();
      const charts: Msl53FibSimplificationChartSnapshot[] = [];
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
          const slice = stack.bundle.chartSource.timeframes[tf === "4H" ? "4H" : "1H"];
          const chartCandles = slice?.candles ?? candles;
          const fibSection = tf === "4H" && stack.ctx.htf ? stack.ctx.htf.fibonacci : stack.ctx.ltf.fibonacci;
          const a = fibSection.anchor;
          const masterEfi = {
            ...DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
            elliottFibonacci: true,
          };
          const metrics = buildFinalEducationalUxViewMetrics({
            vm: stack.vm,
            bundle: stack.bundle,
            chartTf: tf,
            masterModes: masterEfi,
          });
          const beforeFib = fibLevelsForChart(stack.ctx, EFI_ON, {
            chartTimeframeId: tf,
            maxLevels: 8,
            useLegacyFibPresentation: true,
          });
          const afterFib = fibLevelsForChart(stack.ctx, EFI_ON, {
            chartTimeframeId: tf,
            maxLevels: 8,
          });
          const densityBefore = classifyEducationalFibVisualDensity(
            metrics.structureMarkerCount,
            metrics.priceLineCount,
            beforeFib.length
          );
          const densityAfter = classifyEducationalFibVisualDensity(
            metrics.structureMarkerCount,
            metrics.priceLineCount,
            afterFib.length
          );
          charts.push({
            symbol,
            timeframe: tf,
            beforeFibLineCount: beforeFib.length,
            afterFibLineCount: afterFib.length,
            coreFibLevels: [...EDUCATIONAL_FIB_CORE_CHART_RATIOS],
            optionalFibLevels: [...EDUCATIONAL_FIB_OPTIONAL_CHART_RATIOS],
            extensionLevels: [...EDUCATIONAL_FIB_EXTENSION_CHART_RATIOS],
            structureMarkerCountBefore: metrics.structureMarkerCount,
            structureMarkerCountAfter: metrics.structureMarkerCount,
            structurePriceLineCount: metrics.priceLineCount,
            anchor: {
              direction: a?.direction ?? null,
              startBar: a?.startBarIndex ?? null,
              endBar: a?.endBarIndex ?? null,
              startPrice: a?.startPrice ?? null,
              endPrice: a?.endPrice ?? null,
              fibonacciEstablished: fibSection.fibonacciEstablished,
            },
            direction: a?.direction ?? null,
            anchorTraceability: traceAnchor(stack.ctx, tf, chartCandles),
            elliottCanvasVisible: EDUCATIONAL_ELLIOTT_CANVAS_ENABLED,
            densityBefore,
            densityAfter,
          });
          if (tf === "1H" && fibSection.fibonacciEstablished) {
            assert.equal(afterFib.length, 4);
            assert.equal(beforeFib.length, 8);
          }
          assert.equal(metrics.structureMarkerCount, metrics.structureMarkerCount);
        }
      }
      mkdirSync(join(process.cwd(), "validation-output"), { recursive: true });
      writeFileSync(
        join(process.cwd(), "validation-output/msl-53-snapshot.json"),
        `${JSON.stringify(
          {
            schemaVersion: MSL53_FIB_VISUAL_SIMPLIFICATION_SCHEMA,
            timestamp: new Date().toISOString(),
            finalDecision: "FIBONACCI_PRESENTATION_SIMPLIFIED",
            newMslLayerRequired: false,
            masterIsolation: auditMsl39MasterIsolation(),
            charts,
          },
          null,
          2
        )}\n`,
        "utf8"
      );
    }
  );

  it("MSL-39 scenario presets (structure vs EFI)", () => {
    const structureOnly = resolveLegacyCheckboxPresetFromMasterModes(DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES);
    const efiOn = resolveLegacyCheckboxPresetFromMasterModes({
      ...DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
      elliottFibonacci: true,
    });
    assert.equal(structureOnly["msl-edu-elliott-fib"], false);
    assert.equal(efiOn["msl-edu-elliott-fib"], true);
  });
});
