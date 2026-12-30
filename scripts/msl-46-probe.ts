import { writeFileSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../src/wave/market-structure/market-structure-descriptive-confluence-surface";
import { presentMarketStructureUiViewModel } from "../src/browser/market-structure-ui-presenter";
import { PRODUCTION_UI_SWING_CONFIG } from "../src/browser/market-structure-ui-production-ui-config";
import {
  augmentSwingLevelsForChartDisplay,
  filterOverlayLevelsForChart,
} from "../src/browser/market-structure-ui-educational-structural-level-overlay";
import {
  filterOverlayLevelsForStructurePresentation,
  mapOverlayLevelsForChartTimeframe,
} from "../src/browser/market-structure-ui-chart-visual-hierarchy";
import { resolveStructureChartPresentationPolicy } from "../src/browser/market-structure-ui-chart-visual-hierarchy-types";

const DAILY = {
  structure: true,
  educationalReading: false,
  elliottFibonacci: false,
  advancedResearch: false,
} as const;

async function probeSymbol(symbol: string) {
  const provider = new BinanceFuturesOhlcvProvider();
  const candles = await provider.getCandles(symbol, "1h", 500);
  const E = candles.length - 1;
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...candles], evaluationBarIndex: E }],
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
    evaluationBarIndex: E,
    evaluationPrice: candles[E]!.close,
  });
  const ov = vm.educationalStructuralLevelOverlay!;
  const ann = vm.educationalStructuralChartAnnotation!;
  const out: Record<string, unknown> = {
    symbol,
    readModelLevels: ov.levels.map((l) => ({ kind: l.kind, price: l.price, id: l.id })),
    zones: ov.zones,
  };
  for (const chartTf of ["4H", "1H"] as const) {
    const policy = resolveStructureChartPresentationPolicy({
      masterModes: DAILY,
      chartTimeframeId: chartTf,
    });
    const overlayVis = { overlayEnabled: true, majorStructureLevels: true };
    const base = filterOverlayLevelsForChart(ov, overlayVis);
    const augmented = augmentSwingLevelsForChartDisplay(base, ann, overlayVis, chartTf, {
      overlay: ov,
    });
    const mapped = mapOverlayLevelsForChartTimeframe(augmented, chartTf);
    const { visible, decisions } = filterOverlayLevelsForStructurePresentation(mapped, policy);
    out[chartTf] = {
      mapped: mapped.map((l) => l.kind),
      visible: visible.map((l) => l.kind),
      hidden: decisions.filter((d) => !d.visible).map((d) => ({ kind: d.kind, reason: d.reason })),
    };
  }
  return out;
}

async function main() {
  const rows = [];
  for (const sym of ["BTCUSDT", "XRPUSDT"]) {
    rows.push(await probeSymbol(sym));
  }
  writeFileSync("out/msl-46-probe.json", JSON.stringify(rows, null, 2));
  console.log("wrote out/msl-46-probe.json");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
