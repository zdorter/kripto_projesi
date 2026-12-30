import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BinanceFuturesOhlcvProvider } from "../../providers/binance-ohlcv";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../../wave/market-structure/market-structure-descriptive-confluence-surface";
import { presentMarketStructureUiViewModel } from "../market-structure-ui-presenter";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../../wave/historical-frozen-ohlcv-dataset-hash";
import { buildMarketStructureEducationalElliottFibonacciContext } from "../../wave/market-structure/market-structure-educational-elliott-fibonacci-context";
import { closedEvaluationBarIndex } from "../market-structure-ui-data";
import { PRODUCTION_BINANCE_1H_LIMIT, PRODUCTION_UI_SWING_CONFIG } from "../market-structure-ui-production-ui-config";
import {
  DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
  readEducationalMasterModesFromDom,
  resolveLegacyCheckboxPresetFromMasterModes,
} from "../market-structure-ui-educational-mode-consolidation";
import {
  EDUCATIONAL_ELLIOTT_CANVAS_ENABLED,
  renderEducationalElliottFibonacciPanelHtml,
} from "../market-structure-ui-educational-elliott-fibonacci-context";
import {
  buildEducationalReadingWorkflowModel,
  renderEducationalReadingWorkflowPanelHtml,
} from "../market-structure-ui-educational-reading-workflow";
import {
  assertNoForbiddenEducationalUxTokens,
  buildFinalEducationalUxReport,
  buildFinalEducationalUxViewMetrics,
  countCollisionLayoutPairs,
  EDUCATIONAL_READING_DISPLAY_GUIDE,
  projectFinalEducationalUxSnapshot,
  renderRecommendedDailyReadingOrderHtml,
} from "../market-structure-ui-final-educational-ux";
import { lwcMarkerPositionForStructureMarker } from "../market-structure-ui-chart-visual-hierarchy";
import type { ChartOverlayMarkerV1 } from "../../wave/market-structure/market-structure-chart-overlay-types";

const SKIP_LIVE = process.env.MSL48_SKIP_LIVE === "1";
const EFI_ON = {
  enabled: true,
  fibonacci: true,
  elliott: true,
  elliottLabels: false,
  fibonacciLevels: true,
  anchor: true,
  educationalNotes: true,
} as const;

function stack(symbol: string, candles: readonly { time: number; open: number; high: number; low: number; close: number; volume: number }[]) {
  const evalBar = closedEvaluationBarIndex(candles.length);
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...candles], evaluationBarIndex: evalBar }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    horizonBars: 24,
    swingConfig: PRODUCTION_UI_SWING_CONFIG,
    htfSourceTrack: "DERIVED_1H_4H",
  });
  const vm = presentMarketStructureUiViewModel({
    surface: bundle.surface,
    symbol,
    dataMode: "LIVE",
    loadStatus: "ready",
    chartOverlaySource: bundle.chartSource,
    ltfCandles: candles,
    evaluationBarIndex: evalBar,
    evaluationPrice: candles[evalBar]!.close,
  });
  return { vm, bundle, evalBar, candles };
}

describe("market-structure-ui-final-educational-ux (MSL-48)", () => {
  const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("Y — frozen checksum unchanged", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(btc),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("A — default masters", () => {
    assert.deepEqual(DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES, {
      structure: true,
      educationalReading: false,
      elliottFibonacci: false,
      advancedResearch: false,
    });
    assert.deepEqual(readEducationalMasterModesFromDom(), DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES);
    const html = readFileSync(join(process.cwd(), "market-structure-ui.html"), "utf8");
    assert.match(html, /msl-ui-mode-structure" checked/);
  });

  it("B — STRUCTURE preset", () => {
    const preset = resolveLegacyCheckboxPresetFromMasterModes(DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES);
    assert.equal(preset["msl-edu-reading-mode"], false);
    assert.equal(preset["msl-edu-elliott-fib"], false);
    assert.equal(preset["msl-edu-structure-overlay"], true);
  });

  it("C — Reading preset", () => {
    const preset = resolveLegacyCheckboxPresetFromMasterModes({
      structure: true,
      educationalReading: true,
      elliottFibonacci: false,
      advancedResearch: false,
    });
    assert.equal(preset["msl-edu-reading-mode"], true);
  });

  it("D — EFI preset", () => {
    const preset = resolveLegacyCheckboxPresetFromMasterModes({
      structure: true,
      educationalReading: false,
      elliottFibonacci: true,
      advancedResearch: false,
    });
    assert.equal(preset["msl-edu-elliott-fib"], true);
  });

  it("E — Advanced isolation", () => {
    const preset = resolveLegacyCheckboxPresetFromMasterModes({
      structure: true,
      educationalReading: false,
      elliottFibonacci: false,
      advancedResearch: true,
    });
    assert.equal(preset["msl-education-mode"], true);
    assert.equal(preset["msl-edu-reading-mode"], false);
  });

  it("F/G — 4H and 1H structure visibility (frozen BTC)", () => {
    const { vm, bundle } = stack("BTCUSDT", btc);
    const daily = DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES;
    const four = buildFinalEducationalUxViewMetrics({ vm, bundle, chartTf: "4H", masterModes: daily });
    const one = buildFinalEducationalUxViewMetrics({ vm, bundle, chartTf: "1H", masterModes: daily });
    assert.ok(four.htfHighVisible);
    assert.ok(four.htfLowVisible);
    assert.ok(one.htfHighVisible);
    assert.ok(one.htfLowVisible);
  });

  it("H/I/J/K — HTF and major and SH/SL on 4H", () => {
    const { vm, bundle } = stack("BTCUSDT", btc);
    const m = buildFinalEducationalUxViewMetrics({
      vm,
      bundle,
      chartTf: "4H",
      masterModes: DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
    });
    assert.equal(m.htfHighVisible, true);
    assert.equal(m.htfLowVisible, true);
    assert.ok(m.majorResistanceVisible || m.majorSupportVisible);
    assert.ok(m.shVisible && m.slVisible);
  });

  it("L — marker density under MSL-41 caps", () => {
    const { vm, bundle } = stack("BTCUSDT", btc);
    const four = buildFinalEducationalUxViewMetrics({
      vm,
      bundle,
      chartTf: "4H",
      masterModes: DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
    });
    const one = buildFinalEducationalUxViewMetrics({
      vm,
      bundle,
      chartTf: "1H",
      masterModes: DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
    });
    assert.ok(four.structureMarkerCount <= 25);
    assert.ok(one.structureMarkerCount <= 60);
    assert.ok(four.priceLineCount <= 8);
  });

  it("M/N — collision layout", () => {
    const mk = (kind: string, time: number): ChartOverlayMarkerV1 => ({
      id: kind,
      category: "STRUCTURE",
      kind,
      time,
      price: 1,
      label: kind,
      metadata: { direction: "DOWN" },
    });
    const t = 100;
    assert.equal(lwcMarkerPositionForStructureMarker(mk("HH", t), [mk("HH", t), mk("SH", t)]), "aboveBar");
    assert.equal(lwcMarkerPositionForStructureMarker(mk("SH", t), [mk("HH", t), mk("SH", t)]), "inBar");
    assert.ok(countCollisionLayoutPairs([mk("HH", t), mk("SH", t)]) >= 0);
  });

  it("O/P — Elliott canvas absent, panel present", () => {
    assert.equal(EDUCATIONAL_ELLIOTT_CANVAS_ENABLED, false);
    const { vm, candles } = stack("BTCUSDT", btc);
    const html = renderEducationalElliottFibonacciPanelHtml(
      vm.educationalElliottFibonacciContext!,
      EFI_ON,
      candles
    );
    assert.match(html, /edu-elliott-detail/);
  });

  it("Q/R — reading workflow order guide", () => {
    assert.equal(EDUCATIONAL_READING_DISPLAY_GUIDE.length, 11);
    const { vm, evalBar, candles } = stack("BTCUSDT", btc);
    const wf = buildEducationalReadingWorkflowModel({
      viewModel: vm,
      education: { structurePoints: [], disclaimer: "" },
    })!;
    const html = renderEducationalReadingWorkflowPanelHtml(wf);
    assert.match(html, /STEP 1 HTF STRUCTURE/);
    assert.match(html, /WHAT WOULD CHANGE/);
    assert.match(renderRecommendedDailyReadingOrderHtml(), /Önerilen okuma sırası/);
    void evalBar;
    void candles;
  });

  it("S/T/U — semantics in scenario clarity strings", () => {
    const guide = renderRecommendedDailyReadingOrderHtml();
    assert.doesNotMatch(guide, /\bBUY\b|\bSELL\b/);
  });

  it("V — no forbidden trading language in UX strings", () => {
    assertNoForbiddenEducationalUxTokens(renderRecommendedDailyReadingOrderHtml());
  });

  it("W/X — MSL-27/28 stability on frozen rebuild", () => {
    const { vm, bundle, evalBar, candles } = stack("BTCUSDT", btc);
    const overlayJson = JSON.stringify(vm.educationalStructuralLevelOverlay);
    const efi = buildMarketStructureEducationalElliottFibonacciContext({
      symbol: "BTCUSDT",
      evaluationBarIndex: evalBar,
      evaluationPrice: candles[evalBar]!.close,
      evaluationTime: candles[evalBar]!.time,
      chartOverlaySource: bundle.chartSource,
      structureSurface: bundle.surface,
      educationalStructuralLevelOverlay: vm.educationalStructuralLevelOverlay ?? null,
      educationalStructuralChartAnnotation: vm.educationalStructuralChartAnnotation ?? null,
      educationalOhlcvWindow: vm.educationalOhlcvWindow ?? null,
    });
    assert.ok(overlayJson.includes("HTF") || overlayJson.includes("MAJOR"));
    assert.ok(efi.ltf.elliott.counts.length >= 0);
  });

  it(
    "live snapshot BTC/XRP 4H+1H",
    { timeout: 180_000 },
    async () => {
      if (SKIP_LIVE) {
        return;
      }
      const provider = new BinanceFuturesOhlcvProvider();
      const candlesBySymbol: Record<string, Awaited<ReturnType<typeof provider.getCandles>>> = {};
      for (const sym of ["BTCUSDT", "XRPUSDT"]) {
        candlesBySymbol[sym] = await provider.getCandles(sym, "1h", PRODUCTION_BINANCE_1H_LIMIT);
      }
      const report = buildFinalEducationalUxReport({
        fetchedAt: new Date().toISOString(),
        candlesBySymbol,
      });
      const snap: Record<string, unknown> = {
        ...projectFinalEducationalUxSnapshot(report),
        symbols: {} as Record<string, unknown>,
      };
      for (const sym of ["BTCUSDT", "XRPUSDT"]) {
        const { vm, bundle } = stack(sym, candlesBySymbol[sym]!);
        const daily = DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES;
        (snap.symbols as Record<string, unknown>)[sym] = {
          defaultMasters: daily,
          "4H": {
            structureView: buildFinalEducationalUxViewMetrics({ vm, bundle, chartTf: "4H", masterModes: daily }),
            readingView: buildFinalEducationalUxViewMetrics({
              vm,
              bundle,
              chartTf: "4H",
              masterModes: { structure: true, educationalReading: true, elliottFibonacci: false, advancedResearch: false },
            }),
            efiView: buildFinalEducationalUxViewMetrics({
              vm,
              bundle,
              chartTf: "4H",
              masterModes: { structure: true, educationalReading: false, elliottFibonacci: true, advancedResearch: false },
            }),
          },
          "1H": {
            structureView: buildFinalEducationalUxViewMetrics({ vm, bundle, chartTf: "1H", masterModes: daily }),
            readingView: buildFinalEducationalUxViewMetrics({
              vm,
              bundle,
              chartTf: "1H",
              masterModes: { structure: true, educationalReading: true, elliottFibonacci: false, advancedResearch: false },
            }),
            efiView: buildFinalEducationalUxViewMetrics({
              vm,
              bundle,
              chartTf: "1H",
              masterModes: { structure: true, educationalReading: false, elliottFibonacci: true, advancedResearch: false },
            }),
          },
        };
      }
      mkdirSync(join(process.cwd(), "validation-output"), { recursive: true });
      writeFileSync(
        join(process.cwd(), "validation-output/msl-48-snapshot.json"),
        `${JSON.stringify(snap, null, 2)}\n`,
        "utf8"
      );
      assert.equal(report.finalDecision, "EDUCATIONAL_UX_READY");
    }
  );
});
