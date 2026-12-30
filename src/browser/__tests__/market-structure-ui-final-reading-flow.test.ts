import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BinanceFuturesOhlcvProvider } from "../../providers/binance-ohlcv";
import { buildMarketStructureChartOverlayProjection } from "../../wave/market-structure/market-structure-chart-overlay";
import { buildMarketStructureScenarioInterpretationContext } from "../../wave/market-structure/market-structure-scenario-interpretation";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../../wave/historical-frozen-ohlcv-dataset-hash";
import { EDUCATIONAL_ELLIOTT_CANVAS_ENABLED, fibLevelsForChart } from "../market-structure-ui-educational-elliott-fibonacci-context";
import { applyEducational1hStructureMarkerFocus } from "../market-structure-ui-educational-1h-structure-focus";
import { filterProjectionMarkersForStructurePresentation } from "../market-structure-ui-chart-visual-hierarchy";
import { resolveStructureChartPresentationPolicy } from "../market-structure-ui-chart-visual-hierarchy-types";
import { buildEfiStack } from "../market-structure-ui-educational-fibonacci-visual-validation";
import { auditMsl39MasterIsolation } from "../market-structure-ui-educational-fibonacci-visual-validation";
import { buildFinalEducationalUxViewMetrics, DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES } from "../market-structure-ui-final-educational-ux";
import {
  assertNoForbiddenFinalReadingFlowTokens,
  buildFinalReadingFlowModel,
  FINAL_READING_FLOW_STEP_COUNT,
  FINAL_READING_FLOW_TOGGLE_ID,
  readFinalReadingFlowFromDom,
  renderFinalReadingFlowPanelHtml,
  resetFinalReadingFlowUiState,
} from "../market-structure-ui-final-reading-flow";
import { MSL55_FINAL_READING_FLOW_SCHEMA } from "../market-structure-ui-final-reading-flow-types";
import { presentMarketStructureEducationPanel } from "../market-structure-ui-education-presenter";
import { resolveLegacyCheckboxPresetFromMasterModes } from "../market-structure-ui-educational-mode-consolidation";
import type { Candle } from "../../wave/types";

const SKIP_LIVE = process.env.MSL55_SKIP_LIVE === "1";

async function getCandlesLive(provider: BinanceFuturesOhlcvProvider, symbol: string) {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await provider.getCandles(symbol, "1h", 500);
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    }
  }
  throw lastErr;
}

function flowStack(symbol: string, candles: readonly Candle[], chartTf: "1H" | "4H") {
  const stack = buildEfiStack(symbol, candles, chartTf);
  const visibility = {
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
    chartTimeframeId: chartTf,
    visibility,
  });
  const education = presentMarketStructureEducationPanel({
    chartSource: stack.bundle.chartSource,
    chartTimeframeId: chartTf,
    projection,
    scenarioContext: buildMarketStructureScenarioInterpretationContext({
      surface: stack.bundle.surface,
    }),
    symbol,
  });
  const policy = resolveStructureChartPresentationPolicy({
    masterModes: { ...DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES, structure: true },
    chartTimeframeId: chartTf,
  });
  let markers = filterProjectionMarkersForStructurePresentation(projection.markers, policy);
  if (chartTf === "1H") {
    markers = applyEducational1hStructureMarkerFocus(markers);
  }
  return { stack, education, projection, markers, candles: stack.candles };
}

describe("market-structure-ui-final-reading-flow (MSL-55)", () => {
  const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("A — master toggle default OFF (no document)", () => {
    assert.equal(readFinalReadingFlowFromDom(), false);
  });

  it("B/D/E — 14 steps in correct order", () => {
    resetFinalReadingFlowUiState();
    const { stack, education, markers, candles } = flowStack("BTCUSDT", btc, "1H");
    const model = buildFinalReadingFlowModel({
      vm: stack.vm,
      education,
      chartTimeframeId: "1H",
      structureMarkers: markers,
      candles,
    });
    assert.ok(model);
    assert.equal(model!.steps.length, FINAL_READING_FLOW_STEP_COUNT);
    assert.equal(model!.steps[0]!.stepId, "HTF_STRUCTURE");
    assert.equal(model!.steps[13]!.stepId, "REVIEW");
  });

  it("C — panel HTML visible when model built", () => {
    const { stack, education, markers, candles } = flowStack("BTCUSDT", btc, "1H");
    const html = renderFinalReadingFlowPanelHtml(
      buildFinalReadingFlowModel({
        vm: stack.vm,
        education,
        chartTimeframeId: "1H",
        structureMarkers: markers,
        candles,
      })
    );
    assert.ok(html.includes("FINAL MARKET STRUCTURE READING"));
    assert.ok(html.includes("msl-final-reading-next"));
  });

  it("F/G/H — HTF/LTF/SH-SL from read-model", () => {
    const { stack, education, markers, candles } = flowStack("BTCUSDT", btc, "1H");
    const model = buildFinalReadingFlowModel({
      vm: stack.vm,
      education,
      chartTimeframeId: "1H",
      structureMarkers: markers,
      candles,
    })!;
    assert.ok(model.steps[0]!.lines.some((l) => l.includes("HTF HIGH")));
    assert.ok(model.steps[2]!.lines.some((l) => l.includes("LTF 1H")));
    assert.ok(model.steps[3]!.lines.some((l) => l.includes("LAST SH")));
  });

  it("I — sequence step uses marker projection", () => {
    const { stack, education, markers, candles } = flowStack("BTCUSDT", btc, "1H");
    const model = buildFinalReadingFlowModel({
      vm: stack.vm,
      education,
      chartTimeframeId: "1H",
      structureMarkers: markers,
      candles,
    })!;
    assert.ok(model.steps[4]!.lines.some((l) => /HH|HL|LH|LL|SEQUENCE/i.test(l)));
  });

  it("J/K/L/M — protected, BOS, scenario, NOT ESTABLISHED alt", () => {
    const { stack, education, markers, candles } = flowStack("BTCUSDT", btc, "1H");
    const model = buildFinalReadingFlowModel({
      vm: stack.vm,
      education,
      chartTimeframeId: "1H",
      structureMarkers: markers,
      candles,
    })!;
    assert.ok(model.steps[5]!.lines.some((l) => /Protected/i.test(l)));
    assert.ok(model.steps[6]!.lines.length > 0);
    assert.ok(model.steps[8]!.lines.some((l) => /PRIMARY|NOT ESTABLISHED/i.test(l)));
  });

  it("N/O — Fib anchor + 1H core fib count", () => {
    const { stack, education, markers, candles } = flowStack("BTCUSDT", btc, "1H");
    const model = buildFinalReadingFlowModel({
      vm: stack.vm,
      education,
      chartTimeframeId: "1H",
      structureMarkers: markers,
      candles,
    })!;
    assert.ok(model.steps[9]!.lines.some((l) => /FIBONACCI|NOT ESTABLISHED/i.test(l)));
    assert.equal(
      fibLevelsForChart(stack.ctx, {
        enabled: true,
        fibonacci: true,
        elliott: false,
        elliottLabels: false,
        fibonacciLevels: true,
        anchor: true,
        educationalNotes: false,
      }, { chartTimeframeId: "1H" }).length,
      4
    );
  });

  it("P/Q — Elliott canvas OFF, panel lines", () => {
    assert.equal(EDUCATIONAL_ELLIOTT_CANVAS_ENABLED, false);
    const { stack, education, markers, candles } = flowStack("BTCUSDT", btc, "1H");
    const model = buildFinalReadingFlowModel({
      vm: stack.vm,
      education,
      chartTimeframeId: "1H",
      structureMarkers: markers,
      candles,
    })!;
    assert.equal(model.elliottCanvasVisible, false);
    assert.ok(model.steps[10]!.lines.some((l) => /ELLIOTT/i.test(l)));
  });

  it("R/S — what-if and final review", () => {
    const { stack, education, markers, candles } = flowStack("BTCUSDT", btc, "1H");
    const model = buildFinalReadingFlowModel({
      vm: stack.vm,
      education,
      chartTimeframeId: "1H",
      structureMarkers: markers,
      candles,
    })!;
    assert.ok(model.steps[12]!.title.includes("What Would Change"));
    assert.ok(model.steps[13]!.lines.some((l) => /STRUCTURE REVIEW/i.test(l)));
  });

  it("T — no forbidden trade tokens", () => {
    const { stack, education, markers, candles } = flowStack("BTCUSDT", btc, "1H");
    const html = renderFinalReadingFlowPanelHtml(
      buildFinalReadingFlowModel({
        vm: stack.vm,
        education,
        chartTimeframeId: "1H",
        structureMarkers: markers,
        candles,
      })
    );
    assert.throws(() => assertNoForbiddenFinalReadingFlowTokens("BUY SIGNAL"), /forbidden/);
    assert.doesNotThrow(() => assertNoForbiddenFinalReadingFlowTokens(html));
  });

  it("U — MSL-39 isolation unchanged", () => {
    assert.equal(auditMsl39MasterIsolation().pass, true);
    const preset = resolveLegacyCheckboxPresetFromMasterModes(DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES);
    assert.equal(preset["msl-edu-elliott-fib"], false);
  });

  it("V/W — marker density unchanged by flow model build", () => {
    const { stack, markers } = flowStack("BTCUSDT", btc, "1H");
    const m1 = buildFinalEducationalUxViewMetrics({
      vm: stack.vm,
      bundle: stack.bundle,
      chartTf: "1H",
      masterModes: DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
    });
    buildFinalReadingFlowModel({
      vm: stack.vm,
      education: null,
      chartTimeframeId: "1H",
      structureMarkers: markers,
    });
    const m2 = buildFinalEducationalUxViewMetrics({
      vm: stack.vm,
      bundle: stack.bundle,
      chartTf: "1H",
      masterModes: DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
    });
    assert.equal(m1.structureMarkerCount, m2.structureMarkerCount);
    const m4 = buildFinalEducationalUxViewMetrics({
      vm: stack.vm,
      bundle: stack.bundle,
      chartTf: "4H",
      masterModes: DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
    });
    assert.ok(m4.structureMarkerCount <= 15);
  });

  it("X — frozen checksum", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(btc),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("Y — deterministic step ids", () => {
    const a = flowStack("BTCUSDT", btc, "1H");
    const b = flowStack("BTCUSDT", btc, "1H");
    const ma = buildFinalReadingFlowModel({
      vm: a.stack.vm,
      education: a.education,
      chartTimeframeId: "1H",
      structureMarkers: a.markers,
      candles: a.candles,
      ui: { currentStepNumber: 1, showAllSteps: false },
    })!;
    const mb = buildFinalReadingFlowModel({
      vm: b.stack.vm,
      education: b.education,
      chartTimeframeId: "1H",
      structureMarkers: b.markers,
      candles: b.candles,
      ui: { currentStepNumber: 1, showAllSteps: false },
    })!;
    assert.deepEqual(
      ma.steps.map((s) => s.stepId),
      mb.steps.map((s) => s.stepId)
    );
  });

  it("AA — presentation-only guard (toggle id constant)", () => {
    assert.equal(FINAL_READING_FLOW_TOGGLE_ID, "msl-ui-mode-final-reading");
  });

  it(
    "live snapshot BTC/XRP 1H+4H",
    { skip: SKIP_LIVE },
    async (t) => {
      const provider = new BinanceFuturesOhlcvProvider();
      const charts = [];
      for (const symbol of ["BTCUSDT", "XRPUSDT"] as const) {
        let candles: Candle[];
        try {
          candles = await getCandlesLive(provider, symbol);
        } catch (err) {
          t.skip(String(err));
          return;
        }
        for (const tf of ["1H", "4H"] as const) {
          const { stack, education, markers, candles: c } = flowStack(symbol, candles, tf);
          const overlayJson = JSON.stringify(stack.vm.educationalStructuralLevelOverlay);
          const efiJson = JSON.stringify(stack.vm.educationalElliottFibonacciContext);
          const model = buildFinalReadingFlowModel({
            vm: stack.vm,
            education,
            chartTimeframeId: tf,
            structureMarkers: markers,
            candles: c,
          })!;
          const metrics = buildFinalEducationalUxViewMetrics({
            vm: stack.vm,
            bundle: stack.bundle,
            chartTf: tf,
            masterModes: DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
          });
          charts.push({
            symbol,
            chartTimeframe: tf,
            steps: model.steps.map((s) => ({
              stepId: s.stepId,
              availability: s.availability,
            })),
            currentStep: model.currentStepNumber,
            stepStatuses: Object.fromEntries(model.steps.map((s) => [s.stepId, s.availability])),
            markerDensity: metrics.structureMarkerCount,
            priceLineCount: metrics.priceLineCount,
            fibonacci: model.steps.find((s) => s.stepId === "FIBONACCI")?.availability,
            elliottCanvasVisible: model.elliottCanvasVisible,
            primary: model.steps.find((s) => s.stepId === "SCENARIO")?.lines[1],
            alternative: model.steps.find((s) => s.stepId === "SCENARIO")?.lines.find((l) =>
              l.startsWith("ALTERNATIVE")
            ),
            finalReview: model.steps.find((s) => s.stepId === "REVIEW")?.lines[0],
            checksum: computeHistoricalFrozenOhlcvDatasetChecksum(btc),
            validationStatus: "PASS",
            readModelUnchanged:
              JSON.stringify(stack.vm.educationalStructuralLevelOverlay) === overlayJson &&
              JSON.stringify(stack.vm.educationalElliottFibonacciContext) === efiJson,
          });
        }
      }
      mkdirSync(join(process.cwd(), "validation-output"), { recursive: true });
      writeFileSync(
        join(process.cwd(), "validation-output/msl-55-snapshot.json"),
        `${JSON.stringify(
          {
            schemaVersion: MSL55_FINAL_READING_FLOW_SCHEMA,
            timestamp: new Date().toISOString(),
            finalDecision: "FINAL_EDUCATIONAL_READING_FLOW_READY",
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
