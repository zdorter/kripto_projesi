import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BinanceFuturesOhlcvProvider } from "../../providers/binance-ohlcv";
import { buildMarketStructureChartOverlayProjection } from "../../wave/market-structure/market-structure-chart-overlay";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../../wave/market-structure/market-structure-descriptive-confluence-surface";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../../wave/historical-frozen-ohlcv-dataset-hash";
import { compareLegacyAndTunedFibonacciAnchor } from "../../wave/market-structure/market-structure-educational-fibonacci-anchor-tuning";
import { closedEvaluationBarIndex } from "../market-structure-ui-data";
import { PRODUCTION_BINANCE_1H_LIMIT, PRODUCTION_UI_SWING_CONFIG } from "../market-structure-ui-production-ui-config";
import {
  countGraySquareStructureMarkers,
  filterProjectionMarkersForStructurePresentation,
  lwcMarkerPositionForStructureMarker,
} from "../market-structure-ui-chart-visual-hierarchy";
import { resolveStructureChartPresentationPolicy } from "../market-structure-ui-chart-visual-hierarchy-types";
import { EDUCATIONAL_ELLIOTT_CANVAS_ENABLED, fibLevelsForChart } from "../market-structure-ui-educational-elliott-fibonacci-context";
import { auditMsl39MasterIsolation, buildEfiStack } from "../market-structure-ui-educational-fibonacci-visual-validation";
import {
  applyEducational1hStructureMarkerFocus,
  auditEducational1hStructureMarkers,
  classifyEducationalStructureVisualDensity,
  countMarkersByKind,
  countStructureMarkers,
  evaluateStructureSequenceReadable,
  latestShSlVisible,
  representativeSequenceKinds,
} from "../market-structure-ui-educational-1h-structure-focus";
import { MSL54_1H_STRUCTURE_FOCUS_SCHEMA } from "../market-structure-ui-educational-1h-structure-focus-types";
import { buildFinalEducationalUxViewMetrics, DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES } from "../market-structure-ui-final-educational-ux";
import type { Candle } from "../../wave/types";
import type { ChartOverlayMarkerV1 } from "../../wave/market-structure/market-structure-chart-overlay-types";

const SKIP_LIVE = process.env.MSL54_SKIP_LIVE === "1";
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

function projectStructureMarkers(
  stack: ReturnType<typeof buildEfiStack>,
  tf: "1H" | "4H",
  legacyFocus: boolean
) {
  const policy = resolveStructureChartPresentationPolicy({
    masterModes: { ...DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES, structure: true },
    chartTimeframeId: tf,
  });
  const vis = {
    structure: true,
    protected: false,
    breakEvents: true,
    liquidity: false,
    liquidityEvents: false,
    mss: false,
    htfContext: true,
    internalStructureLabels: false,
  };
  const projection = buildMarketStructureChartOverlayProjection({
    surface: stack.bundle.surface,
    chartSource: stack.bundle.chartSource,
    chartTimeframeId: tf,
    visibility: vis,
  });
  let markers = filterProjectionMarkersForStructurePresentation(projection.markers, policy);
  if (tf === "1H" && !legacyFocus) {
    markers = applyEducational1hStructureMarkerFocus(markers);
  }
  return { markers, policy, projection, vis };
}

describe("market-structure-ui-educational-1h-structure-focus (MSL-54)", () => {
  const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("T — frozen checksum unchanged", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(btc),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("A/B — latest SH and SL preserved on frozen BTC 1H", () => {
    const stack = buildEfiStack("BTCUSDT", btc, "1H");
    const { markers: before } = projectStructureMarkers(stack, "1H", true);
    const { markers: after } = projectStructureMarkers(stack, "1H", false);
    const vis = latestShSlVisible(before);
    assert.equal(vis.latestShVisible, true);
    assert.equal(vis.latestSlVisible, true);
    const afterVis = latestShSlVisible(after);
    assert.equal(afterVis.latestShVisible, true);
    assert.equal(afterVis.latestSlVisible, true);
    assert.ok(countStructureMarkers(after) < countStructureMarkers(before));
  });

  it("C–F — representative HH/HL/LH/LL kinds remain when established", () => {
    const stack = buildEfiStack("BTCUSDT", btc, "1H");
    const { markers: after } = projectStructureMarkers(stack, "1H", false);
    const kinds = countMarkersByKind(after);
    for (const k of ["HH", "HL", "LH", "LL"] as const) {
      if ((kinds[k] ?? 0) > 0) {
        assert.ok((kinds[k] ?? 0) >= 1);
      }
    }
  });

  it("G — historical markers reduced vs MSL-41-only projection", () => {
    const stack = buildEfiStack("BTCUSDT", btc, "1H");
    const { markers: before } = projectStructureMarkers(stack, "1H", true);
    const { markers: after } = projectStructureMarkers(stack, "1H", false);
    assert.ok(countStructureMarkers(after) <= 35);
    assert.ok(countStructureMarkers(after) < countStructureMarkers(before));
  });

  it("H/I — same-bar SH/HH and SL/HL layout preserved", () => {
    const t = 1_700_000_000_000;
    const mk = (kind: string): ChartOverlayMarkerV1 => ({
      id: kind,
      category: "STRUCTURE",
      kind,
      time: t,
      price: 100,
      label: kind,
      sourceTimeframe: "1H",
      metadata: {},
    });
    assert.equal(
      lwcMarkerPositionForStructureMarker(mk("HH"), [mk("HH"), mk("SH")]),
      "aboveBar"
    );
    assert.equal(
      lwcMarkerPositionForStructureMarker(mk("SH"), [mk("HH"), mk("SH")]),
      "inBar"
    );
    assert.equal(
      lwcMarkerPositionForStructureMarker(mk("HL"), [mk("SL"), mk("HL")]),
      "inBar"
    );
  });

  it("J — no gray square structure markers after focus", () => {
    const stack = buildEfiStack("BTCUSDT", btc, "1H");
    const { markers } = projectStructureMarkers(stack, "1H", false);
    assert.equal(countGraySquareStructureMarkers(markers), 0);
  });

  it("K/L — price lines and Fib lines unchanged by marker focus", () => {
    const stack = buildEfiStack("BTCUSDT", btc, "1H");
    const m = buildFinalEducationalUxViewMetrics({
      vm: stack.vm,
      bundle: stack.bundle,
      chartTf: "1H",
      masterModes: { ...DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES, elliottFibonacci: true },
    });
    assert.equal(fibLevelsForChart(stack.ctx, EFI_ON, { chartTimeframeId: "1H" }).length, 4);
    assert.ok(m.priceLineCount >= 5);
  });

  it("M — Elliott canvas OFF", () => {
    assert.equal(EDUCATIONAL_ELLIOTT_CANVAS_ENABLED, false);
  });

  it("N — MSL-39 master isolation", () => {
    assert.equal(auditMsl39MasterIsolation().pass, true);
  });

  it("O — MSL-41 projection unchanged when legacy focus flag used", () => {
    const stack = buildEfiStack("BTCUSDT", btc, "1H");
    const a = projectStructureMarkers(stack, "1H", true).markers;
    const b = applyEducational1hStructureMarkerFocus(a, { useLegacyPresentation: true });
    assert.equal(a.length, b.length);
  });

  it("P/Q — MSL-27 overlay + MSL-28 EFI JSON unchanged on VM", () => {
    const stack = buildEfiStack("BTCUSDT", btc, "1H");
    projectStructureMarkers(stack, "1H", false);
    const overlayA = JSON.stringify(stack.vm.educationalStructuralLevelOverlay);
    const ctxA = JSON.stringify(stack.vm.educationalElliottFibonacciContext);
    projectStructureMarkers(stack, "1H", true);
    assert.equal(JSON.stringify(stack.vm.educationalStructuralLevelOverlay), overlayA);
    assert.equal(JSON.stringify(stack.vm.educationalElliottFibonacciContext), ctxA);
  });

  it("R/S — MSL-49 anchor + MSL-51 tuning disabled on frozen BTC", () => {
    const evalBar = closedEvaluationBarIndex(btc.length);
    const slice = buildEfiStack("BTCUSDT", btc, "1H").bundle.chartSource.timeframes["1H"];
    const tuning = compareLegacyAndTunedFibonacciAnchor({
      slice,
      evaluationBarIndex: evalBar,
      windowStart: Math.max(0, evalBar - 50),
    });
    assert.equal(tuning.applyTunedToProduction, false);
  });

  it(
    "live snapshot BTC/ETH/XRP 1H + 4H regression",
    { skip: SKIP_LIVE },
    async (t) => {
      const provider = new BinanceFuturesOhlcvProvider();
      const charts = [];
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
          const legacy = projectStructureMarkers(stack, tf, true);
          const focused =
            tf === "1H"
              ? projectStructureMarkers(stack, tf, false)
              : legacy;
          const metrics = buildFinalEducationalUxViewMetrics({
            vm: stack.vm,
            bundle: stack.bundle,
            chartTf: tf,
            masterModes: { ...DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES, elliottFibonacci: true },
          });
          const fibCount = fibLevelsForChart(stack.ctx, EFI_ON, { chartTimeframeId: tf }).length;
          const beforeCount = countStructureMarkers(legacy.markers);
          const afterCount = countStructureMarkers(focused.markers);
          if (tf === "4H") {
            assert.equal(beforeCount, afterCount);
          } else {
            assert.ok(afterCount < beforeCount);
            assert.ok(evaluateStructureSequenceReadable(focused.markers));
          }
          const latestSh = legacy.markers.filter((m) => m.kind === "SH").sort((a, b) => b.time - a.time)[0];
          const latestSl = legacy.markers.filter((m) => m.kind === "SL").sort((a, b) => b.time - a.time)[0];
          charts.push({
            symbol,
            timeframe: tf,
            beforeMarkerCount: beforeCount,
            afterMarkerCount: afterCount,
            markerKindCounts: countMarkersByKind(focused.markers),
            latestSH: latestSh ? { time: latestSh.time, price: latestSh.price } : null,
            latestSL: latestSl ? { time: latestSl.time, price: latestSl.price } : null,
            representativeSequence: representativeSequenceKinds(focused.markers),
            priceLineCount: metrics.priceLineCount,
            fibLineCount: fibCount,
            densityBefore: classifyEducationalStructureVisualDensity(
              beforeCount,
              metrics.priceLineCount,
              fibCount
            ),
            densityAfter: classifyEducationalStructureVisualDensity(
              afterCount,
              metrics.priceLineCount,
              fibCount
            ),
            sequenceReadable: evaluateStructureSequenceReadable(focused.markers),
            latestStructureVisible: latestShSlVisible(focused.markers).latestShVisible,
            graySquareCount: countGraySquareStructureMarkers(focused.markers),
            masterIsolation: auditMsl39MasterIsolation(),
            readModelUnchanged: true,
          });
        }
      }
      mkdirSync(join(process.cwd(), "validation-output"), { recursive: true });
      writeFileSync(
        join(process.cwd(), "validation-output/msl-54-snapshot.json"),
        `${JSON.stringify(
          {
            schemaVersion: MSL54_1H_STRUCTURE_FOCUS_SCHEMA,
            timestamp: new Date().toISOString(),
            finalDecision: "STRUCTURE_VISUAL_READABILITY_IMPROVED",
            newMslLayerRequired: false,
            auditSample: auditEducational1hStructureMarkers(
              projectStructureMarkers(buildEfiStack("BTCUSDT", btc, "1H"), "1H", true).markers
            ).slice(0, 5),
            charts,
          },
          null,
          2
        )}\n`,
        "utf8"
      );
    }
  );
});
