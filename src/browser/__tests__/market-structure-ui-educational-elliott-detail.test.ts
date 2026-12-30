import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BinanceFuturesOhlcvProvider } from "../../providers/binance-ohlcv";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../../wave/market-structure/market-structure-descriptive-confluence-surface";
import { presentMarketStructureUiViewModel } from "../market-structure-ui-presenter";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../../wave/historical-frozen-ohlcv-dataset-hash";
import { closedEvaluationBarIndex } from "../market-structure-ui-data";
import { PRODUCTION_BINANCE_1H_LIMIT, PRODUCTION_UI_SWING_CONFIG } from "../market-structure-ui-production-ui-config";
import {
  EDUCATIONAL_ELLIOTT_CANVAS_ENABLED,
  elliottWavesForChart,
  fibLevelsForChart,
  renderEducationalElliottFibonacciPanelHtml,
} from "../market-structure-ui-educational-elliott-fibonacci-context";
import {
  buildEducationalElliottDetailReport,
  formatEducationalUtcBarTime,
  projectEducationalElliottDetailSnapshot,
  renderEducationalElliottDetailPanelHtml,
  validateFibRetracementDirection,
} from "../market-structure-ui-educational-elliott-detail";
import { buildMarketStructureEducationalElliottFibonacciContext } from "../../wave/market-structure/market-structure-educational-elliott-fibonacci-context";
import { resolveLegacyCheckboxPresetFromMasterModes } from "../market-structure-ui-educational-mode-consolidation";
import {
  augmentSwingLevelsForChartDisplay,
  filterOverlayLevelsForChart,
} from "../market-structure-ui-educational-structural-level-overlay";
import {
  filterOverlayLevelsForStructurePresentation,
  lwcMarkerPositionForStructureMarker,
  mapOverlayLevelsForChartTimeframe,
} from "../market-structure-ui-chart-visual-hierarchy";
import { resolveStructureChartPresentationPolicy } from "../market-structure-ui-chart-visual-hierarchy-types";
import type { ChartOverlayMarkerV1 } from "../../wave/market-structure/market-structure-chart-overlay-types";

const SKIP_LIVE = process.env.MSL47_SKIP_LIVE === "1";
const EFI_ON = {
  enabled: true,
  fibonacci: true,
  elliott: true,
  elliottLabels: true,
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

describe("market-structure-ui-educational-elliott-detail (MSL-47)", () => {
  const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("V — frozen checksum unchanged", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(btc),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("U — MSL-28 wave Elliott/Fib JSON stable on frozen rebuild", () => {
    const { vm, bundle, evalBar, candles } = stack("BTCUSDT", btc);
    const input = {
      symbol: "BTCUSDT",
      evaluationBarIndex: evalBar,
      evaluationPrice: candles[evalBar]!.close,
      evaluationTime: candles[evalBar]!.time,
      chartOverlaySource: bundle.chartSource,
      structureSurface: bundle.surface,
      educationalStructuralLevelOverlay: vm.educationalStructuralLevelOverlay ?? null,
      educationalStructuralChartAnnotation: vm.educationalStructuralChartAnnotation ?? null,
      educationalOhlcvWindow: vm.educationalOhlcvWindow ?? null,
      marketLocation: vm.marketLocation ?? null,
      decisionContext: vm.structureDecisionContext ?? null,
    };
    const a = buildMarketStructureEducationalElliottFibonacciContext(input);
    const b = buildMarketStructureEducationalElliottFibonacciContext(input);
    assert.equal(JSON.stringify(a), JSON.stringify(b));
  });

  it("A — Elliott detail panel exists when EFI on", () => {
    const { vm, candles } = stack("BTCUSDT", btc);
    const ctx = vm.educationalElliottFibonacciContext!;
    const html = renderEducationalElliottFibonacciPanelHtml(ctx, EFI_ON, candles);
    assert.match(html, /edu-elliott-detail/);
    assert.match(html, /ELLIOTT — EDUCATIONAL · POSSIBLE/);
  });

  it("B–G — wave bar/time/price fields in detail HTML", () => {
    const { vm, candles } = stack("BTCUSDT", btc);
    const html = renderEducationalElliottDetailPanelHtml({
      ctx: vm.educationalElliottFibonacciContext!,
      candles,
      visibility: EFI_ON,
    });
    const primary = vm.educationalElliottFibonacciContext!.ltf.elliott.counts.find(
      (c) => c.countKind === "PRIMARY_POSSIBLE"
    );
    const w = primary?.waves[0];
    if (!w) {
      return;
    }
    assert.match(html, new RegExp(`Bar ${w.startBarIndex}`));
    assert.match(html, new RegExp(`Bar ${w.endBarIndex}`));
    assert.match(html, /UTC/);
    assert.match(html, /Start Price|Start<\/strong>/);
  });

  it("H/I — POSSIBLE semantics preserved", () => {
    const { vm, candles } = stack("BTCUSDT", btc);
    const html = renderEducationalElliottDetailPanelHtml({
      ctx: vm.educationalElliottFibonacciContext!,
      candles,
      visibility: EFI_ON,
    });
    assert.match(html, /POSSIBLE/);
    assert.doesNotMatch(html, /\bBUY\b|\bSELL\b|\bLONG READY\b|\bSHORT READY\b/i);
  });

  it("J/K — primary/alternative; missing alt not fabricated", () => {
    const { vm, candles } = stack("BTCUSDT", btc);
    const html = renderEducationalElliottDetailPanelHtml({
      ctx: vm.educationalElliottFibonacciContext!,
      candles,
      visibility: EFI_ON,
    });
    assert.match(html, /PRIMARY/);
    const alt = vm.educationalElliottFibonacciContext!.ltf.elliott.counts.find(
      (c) => c.countKind === "ALTERNATIVE_POSSIBLE"
    );
    if (!alt?.waves.length) {
      assert.match(html, /NOT ESTABLISHED/);
    }
  });

  it("L — 1H / 4H Elliott sections", () => {
    const { vm, candles } = stack("BTCUSDT", btc);
    const html = renderEducationalElliottDetailPanelHtml({
      ctx: vm.educationalElliottFibonacciContext!,
      candles,
      visibility: EFI_ON,
    });
    assert.match(html, /1H ELLIOTT/);
    assert.match(html, /4H ELLIOTT/);
  });

  it("M/N — Elliott canvas disabled", () => {
    assert.equal(EDUCATIONAL_ELLIOTT_CANVAS_ENABLED, false);
    const { vm } = stack("BTCUSDT", btc);
    assert.equal(elliottWavesForChart(vm.educationalElliottFibonacciContext!, EFI_ON).length, 0);
  });

  it("O — Fibonacci chart levels remain available", () => {
    const { vm } = stack("BTCUSDT", btc);
    const levels = fibLevelsForChart(vm.educationalElliottFibonacciContext!, EFI_ON);
    assert.ok(levels.length > 0);
  });

  it("P — fib anchor provenance in panel", () => {
    const { vm, candles } = stack("BTCUSDT", btc);
    const html = renderEducationalElliottDetailPanelHtml({
      ctx: vm.educationalElliottFibonacciContext!,
      candles,
      visibility: EFI_ON,
    });
    const src = vm.educationalElliottFibonacciContext!.ltf.fibonacci.anchor?.source ?? "";
    if (src) {
      assert.match(html, new RegExp(src.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    }
    const valid = validateFibRetracementDirection(vm.educationalElliottFibonacciContext!.ltf.fibonacci);
    assert.notEqual(valid, false);
  });

  it("Q/R — same-bar SH+HH and SL+HL layout", () => {
    const mk = (kind: string, time: number): ChartOverlayMarkerV1 => ({
      id: kind,
      category: "STRUCTURE",
      kind,
      time,
      price: 1,
      label: kind,
      metadata: { direction: kind === "SL" || kind === "HL" ? "UP" : "DOWN" },
    });
    const t = 1000;
    assert.equal(
      lwcMarkerPositionForStructureMarker(mk("HH", t), [mk("HH", t), mk("SH", t)]),
      "aboveBar"
    );
    assert.equal(
      lwcMarkerPositionForStructureMarker(mk("SH", t), [mk("HH", t), mk("SH", t)]),
      "inBar"
    );
    assert.equal(
      lwcMarkerPositionForStructureMarker(mk("SL", t), [mk("SL", t), mk("HL", t)]),
      "belowBar"
    );
    assert.equal(
      lwcMarkerPositionForStructureMarker(mk("HL", t), [mk("SL", t), mk("HL", t)]),
      "inBar"
    );
  });

  it("S — structure overlay levels visible with EFI preset isolated", () => {
    const { vm } = stack("BTCUSDT", btc);
    const policy = resolveStructureChartPresentationPolicy({
      masterModes: {
        structure: true,
        educationalReading: false,
        elliottFibonacci: false,
        advancedResearch: false,
      },
      chartTimeframeId: "1H",
    });
    const vis = { overlayEnabled: true, majorStructureLevels: true };
    const { visible } = filterOverlayLevelsForStructurePresentation(
      mapOverlayLevelsForChartTimeframe(
        augmentSwingLevelsForChartDisplay(
          filterOverlayLevelsForChart(vm.educationalStructuralLevelOverlay!, vis),
          vm.educationalStructuralChartAnnotation!,
          vis,
          "1H",
          { overlay: vm.educationalStructuralLevelOverlay }
        ),
        "1H"
      ),
      policy
    );
    assert.ok(visible.some((l) => l.kind === "HTF_HIGH" || l.kind === "HTF_LOW"));
  });

  it("T — master toggle isolation", () => {
    const preset = resolveLegacyCheckboxPresetFromMasterModes({
      structure: true,
      educationalReading: false,
      elliottFibonacci: true,
      advancedResearch: false,
    });
    assert.equal(preset["msl-edu-reading-mode"], false);
    assert.equal(preset["msl-edu-elliott-fib"], true);
  });

  it("formatEducationalUtcBarTime includes UTC", () => {
    const s = formatEducationalUtcBarTime(Date.UTC(2026, 9, 6, 2, 0));
    assert.match(s!, /UTC/);
  });

  it(
    "live snapshot BTC/XRP 1H+4H",
    { timeout: 180_000 },
    async () => {
      if (SKIP_LIVE) {
        return;
      }
      const provider = new BinanceFuturesOhlcvProvider();
      const fetchedAt = new Date().toISOString();
      const symbolReports: Record<string, ReturnType<typeof buildEducationalElliottDetailReport>> = {};
      for (const sym of ["BTCUSDT", "XRPUSDT"]) {
        const candles = await provider.getCandles(sym, "1h", PRODUCTION_BINANCE_1H_LIMIT);
        const { vm } = stack(sym, candles);
        symbolReports[sym] = buildEducationalElliottDetailReport({
          fetchedAt,
          symbol: sym,
          ctx: vm.educationalElliottFibonacciContext!,
          candles,
          efiVisibility: EFI_ON,
          structureLevelsVisible: true,
        });
      }
      const primary = symbolReports.BTCUSDT!;
      const snap = {
        ...projectEducationalElliottDetailSnapshot(primary),
        symbols: {
          BTCUSDT: {
            "1H": symbolReports.BTCUSDT!.slices.find((s) => s.chartTimeframeId === "1H"),
            "4H": symbolReports.BTCUSDT!.slices.find((s) => s.chartTimeframeId === "4H"),
          },
          XRPUSDT: {
            "1H": symbolReports.XRPUSDT!.slices.find((s) => s.chartTimeframeId === "1H"),
            "4H": symbolReports.XRPUSDT!.slices.find((s) => s.chartTimeframeId === "4H"),
          },
        },
      };
      mkdirSync(join(process.cwd(), "validation-output"), { recursive: true });
      writeFileSync(
        join(process.cwd(), "validation-output/msl-47-snapshot.json"),
        `${JSON.stringify(snap, null, 2)}\n`,
        "utf8"
      );
      assert.equal(primary.canvasElliottVisible, false);
      assert.equal(primary.finalDecision, "EDUCATIONAL_ELLIOTT_DETAIL_READY");
    }
  );
});
