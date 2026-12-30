import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BinanceFuturesOhlcvProvider } from "../../providers/binance-ohlcv";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../../wave/historical-frozen-ohlcv-dataset-hash";
import { buildEducationalChartReadingAuditReport } from "../market-structure-ui-educational-chart-reading-audit";
import { buildEducationalScenarioClarityModel, resolveScenarioInterpretationPanelFromViewModel } from "../market-structure-ui-educational-scenario-clarity";
import { resolveLegacyCheckboxPresetFromMasterModes } from "../market-structure-ui-educational-mode-consolidation";
import {
  PRODUCTION_BINANCE_1H_LIMIT,
  PRODUCTION_UI_SWING_CONFIG,
  auditCheckboxPresetMapping,
  buildRealMarketEducationalTrialReport,
  buildSymbolTrialReport,
  projectRealMarketEducationalTrialSnapshot,
} from "../market-structure-ui-real-market-educational-trial";
import { EDUCATIONAL_SCENARIO_NOT_ESTABLISHED_ALTERNATIVE } from "../market-structure-ui-educational-scenario-clarity";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../../wave/market-structure/market-structure-descriptive-confluence-surface";
import { presentMarketStructureUiViewModel } from "../market-structure-ui-presenter";
import { buildEducationalReadingWorkflowModel } from "../market-structure-ui-educational-reading-workflow";
import { presentMarketStructureEducationPanel } from "../market-structure-ui-education-presenter";
import { buildMarketStructureChartOverlayProjection } from "../../wave/market-structure/market-structure-chart-overlay";
import { buildMarketStructureScenarioInterpretationContext } from "../../wave/market-structure/market-structure-scenario-interpretation";

const TRIAL_SYMBOLS = ["BTCUSDT", "XRPUSDT"] as const;
const SKIP_LIVE = process.env.MSL44_SKIP_LIVE === "1";

async function fetchProductionCandles(symbol: string) {
  const provider = new BinanceFuturesOhlcvProvider();
  const candles = await provider.getCandles(symbol, "1h", PRODUCTION_BINANCE_1H_LIMIT);
  assert.ok(
    candles.length >= PRODUCTION_BINANCE_1H_LIMIT - 1 && candles.length <= PRODUCTION_BINANCE_1H_LIMIT,
    `${symbol} candle count ${candles.length}`
  );
  return candles;
}

describe("market-structure-ui-real-market-educational-trial (MSL-44)", () => {
  it("A — frozen BTC research checksum unchanged", () => {
    const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(btc),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("B — production swing config matches UI app contract", () => {
    assert.equal(PRODUCTION_UI_SWING_CONFIG.atrPeriod, 14);
    assert.equal(PRODUCTION_BINANCE_1H_LIMIT, 500);
  });

  it("C — MSL-39 master isolation on daily preset", () => {
    const preset = resolveLegacyCheckboxPresetFromMasterModes({
      structure: true,
      educationalReading: false,
      elliottFibonacci: false,
      advancedResearch: false,
    });
    assert.equal(preset["msl-edu-reading-mode"], false);
    assert.equal(preset["msl-edu-elliott-fib"], false);
    assert.equal(preset["msl-edu-mtf-scenario"], false);
  });

  it("D — checkbox catalog tiers (no new checkboxes)", () => {
    const rows = auditCheckboxPresetMapping();
    assert.ok(rows.length >= 12);
    assert.ok(rows.every((r) => r.status !== "NOT_WORKING"));
  });

  it("E — MSL-42/43 regression on frozen BTC (compose path)", () => {
    const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;
    const audit = buildEducationalChartReadingAuditReport({
      symbol: "BTCUSDT",
      candles: btc,
      evaluationBarIndex: 2999,
    });
    assert.equal(audit.finalDecision, "NEW_MSL_LAYER_NOT_REQUIRED");
    const h = audit.userQuestions.find((q) => q.questionId === "H")!;
    assert.equal(h.answerability, "ANSWERABLE");
  });

  it("F — frozen BTC daily slice respects MSL-41 4H cap (production swing on frozen len)", () => {
    const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles.slice(0, 500);
    const rep = buildSymbolTrialReport("BTCUSDT", btc);
    const fourH = rep.slices.find((s) => s.chartTimeframeId === "4H")!;
    assert.ok(fourH.markerMetrics.structureMarkerCount <= 25);
    assert.equal(fourH.markerMetrics.graySquareCount, 0);
  });

  it("G — scenario NOT ESTABLISHED alternative text in reading workflow (frozen E=2999)", () => {
    const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;
    const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
      timeframeInputs: [{ timeframeId: "1H", candles: [...btc], evaluationBarIndex: 2999 }],
      ltfTimeframeId: "1H",
      htfTimeframeId: "4H",
      horizonBars: 24,
      swingConfig: PRODUCTION_UI_SWING_CONFIG,
      htfSourceTrack: "DERIVED_1H_4H",
    });
    const vm = presentMarketStructureUiViewModel({
      surface: bundle.surface,
      symbol: "BTCUSDT",
      dataMode: "LIVE",
      loadStatus: "ready",
      chartOverlaySource: bundle.chartSource,
      ltfCandles: btc,
      evaluationBarIndex: 2999,
      evaluationPrice: btc[2999]!.close,
    });
    const projection = buildMarketStructureChartOverlayProjection({
      surface: bundle.surface,
      chartSource: bundle.chartSource,
      chartTimeframeId: "1H",
      visibility: {
        structure: true,
        internalStructureLabels: false,
        protected: false,
        breakEvents: true,
        liquidity: false,
        liquidityEvents: false,
        mss: false,
        htfContext: true,
      },
    });
    const education = presentMarketStructureEducationPanel({
      chartSource: bundle.chartSource,
      chartTimeframeId: "1H",
      projection,
      scenarioContext: buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface }),
      symbol: "BTCUSDT",
    });
    const wf = buildEducationalReadingWorkflowModel({ viewModel: vm, education })!;
    const scenario = wf.steps.find((s) => s.stepId === "SCENARIO")!;
    assert.ok(
      scenario.lines.some((l) => l.includes(EDUCATIONAL_SCENARIO_NOT_ESTABLISHED_ALTERNATIVE.slice(0, 30)))
    );
    const clarity = buildEducationalScenarioClarityModel({
      panel: resolveScenarioInterpretationPanelFromViewModel(vm),
      whatWouldChangeLines: wf.whatWouldChangeLines,
    });
    assert.equal(clarity.questionH, "ANSWERABLE");
  });

  it(
    "H — live Binance BTC + XRP production trial + snapshot",
    { timeout: 180_000 },
    async () => {
      if (SKIP_LIVE) {
        return;
      }
      const candlesBySymbol: Record<string, Awaited<ReturnType<typeof fetchProductionCandles>>> = {};
      for (const sym of TRIAL_SYMBOLS) {
        candlesBySymbol[sym] = await fetchProductionCandles(sym);
      }
      const report = buildRealMarketEducationalTrialReport({
        fetchedAt: new Date().toISOString(),
        candlesBySymbol,
      });
      assert.equal(report.productionLimit1H, 500);
      assert.equal(report.frozenBtcResearchChecksumUnchanged, true);
      assert.ok(report.symbols.length === 2);

      for (const sym of TRIAL_SYMBOLS) {
        const rep = report.symbols.find((s) => s.symbol === sym)!;
        const fourH = rep.slices.find((s) => s.chartTimeframeId === "4H")!;
        const oneH = rep.slices.find((s) => s.chartTimeframeId === "1H")!;
        assert.equal(fourH.chartReadVerdict, "PASS", `${sym} 4H`);
        assert.equal(oneH.chartReadVerdict, "PASS", `${sym} 1H`);
        if (sym === "XRPUSDT" && !fourH.anaDestekDirencVisible) {
          assert.ok(
            fourH.visibleOverlayKinds.includes("MAJOR_RESISTANCE") ||
              fourH.visibleOverlayKinds.includes("MAJOR_SUPPORT")
          );
        }
        assert.ok(fourH.markerMetrics.structureMarkerCount <= 25);
        assert.ok(oneH.markerMetrics.structureMarkerCount <= 60);
        const altQ = rep.userQuestions.find((q) => q.questionId === "L")!;
        assert.equal(altQ.answerability, "ANSWERABLE");
        const hScenario = rep.readingSteps.find((s) => s.stepId === "SCENARIO")!;
        assert.equal(hScenario.clarity, "CLEAR");
      }

      const snap = projectRealMarketEducationalTrialSnapshot(report);
      mkdirSync(join(process.cwd(), "validation-output"), { recursive: true });
      writeFileSync(
        join(process.cwd(), "validation-output/msl-44-snapshot.json"),
        `${JSON.stringify(snap, null, 2)}\n`,
        "utf8"
      );

      assert.equal(report.viewModes.dailyStructure, "PASS");
      assert.equal(report.viewModes.educationalReading, "PASS");
      assert.ok(
        report.finalDecision === "REAL_MARKET_UI_VALIDATED" ||
          report.finalDecision === "NEEDS_UI_TUNING"
      );
    }
  );
});
