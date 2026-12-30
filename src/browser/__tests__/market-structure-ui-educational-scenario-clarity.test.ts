import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../../wave/historical-frozen-ohlcv-dataset-hash";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../../wave/market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureChartOverlayProjection } from "../../wave/market-structure/market-structure-chart-overlay";
import { buildMarketStructureScenarioInterpretationContext } from "../../wave/market-structure/market-structure-scenario-interpretation";
import { presentMarketStructureUiViewModel } from "../market-structure-ui-presenter";
import { presentMarketStructureEducationPanel } from "../market-structure-ui-education-presenter";
import { buildEducationalReadingWorkflowModel } from "../market-structure-ui-educational-reading-workflow";
import {
  assertNoForbiddenEducationalScenarioClarityTokens,
  buildEducationalScenarioClarityModel,
  buildEducationalScenarioReadingStepLines,
  EDUCATIONAL_SCENARIO_NOT_ESTABLISHED_ALTERNATIVE,
  finalizeMsl43ValidationSnapshot,
  projectMsl43EvaluationSnapshot,
  resolveScenarioInterpretationPanelFromViewModel,
} from "../market-structure-ui-educational-scenario-clarity";
import { buildEducationalChartReadingAuditReport } from "../market-structure-ui-educational-chart-reading-audit";
import {
  countMarkersByKind,
  filterProjectionMarkersForStructurePresentation,
} from "../market-structure-ui-chart-visual-hierarchy";
import { resolveStructureChartPresentationPolicy } from "../market-structure-ui-chart-visual-hierarchy-types";
import { resolveLegacyCheckboxPresetFromMasterModes } from "../market-structure-ui-educational-mode-consolidation";
import { renderScenarioInterpretation } from "../market-structure-ui-page";

const SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };
const EVALS = [999, 1499, 1999, 2499, 2999] as const;

function stackAtE(evalBar: number) {
  const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...btc], evaluationBarIndex: evalBar }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    horizonBars: 24,
    swingConfig: SWING,
    htfSourceTrack: "DERIVED_1H_4H",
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
  const scenarioContext = buildMarketStructureScenarioInterpretationContext({
    surface: bundle.surface,
  });
  const education = presentMarketStructureEducationPanel({
    chartSource: bundle.chartSource,
    chartTimeframeId: "1H",
    projection,
    scenarioContext,
    symbol: "BTCUSDT",
  });
  const vm = presentMarketStructureUiViewModel({
    surface: bundle.surface,
    symbol: "BTCUSDT",
    dataMode: "LIVE",
    loadStatus: "ready",
    chartOverlaySource: bundle.chartSource,
    ltfCandles: btc,
    evaluationBarIndex: evalBar,
    evaluationPrice: btc[evalBar]!.close,
  });
  const wf = buildEducationalReadingWorkflowModel({ viewModel: vm, education })!;
  return { btc, vm, wf, bundle };
}

describe("market-structure-ui-educational-scenario-clarity (MSL-43)", () => {
  const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("A — frozen checksum unchanged", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(btc),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("B — E=2999: primary available, alternative not (read-model, not UI gap)", () => {
    const { vm, wf } = stackAtE(2999);
    const panel = resolveScenarioInterpretationPanelFromViewModel(vm)!;
    assert.ok(panel.primary);
    assert.equal(panel.alternative, null);
    const clarity = buildEducationalScenarioClarityModel({
      panel,
      whatWouldChangeLines: wf.whatWouldChangeLines,
    });
    assert.equal(clarity.primaryStatus, "AVAILABLE");
    assert.equal(clarity.alternativeStatus, "NOT_AVAILABLE");
    assert.equal(clarity.questionH, "ANSWERABLE");
  });

  it("C — reading SCENARIO step exposes PRIMARY / ALTERNATIVE / WHAT WOULD CHANGE sections", () => {
    const { vm, wf } = stackAtE(2999);
    const step = wf.steps.find((s) => s.stepId === "SCENARIO")!;
    assert.ok(step.lines.some((l) => l === "PRIMARY"));
    assert.ok(step.lines.some((l) => l === "ALTERNATIVE"));
    assert.ok(step.lines.some((l) => l === "WHAT WOULD CHANGE?"));
    assert.ok(step.lines.some((l) => l.includes(EDUCATIONAL_SCENARIO_NOT_ESTABLISHED_ALTERNATIVE)));
    const panel = resolveScenarioInterpretationPanelFromViewModel(vm)!;
    const html = renderScenarioInterpretation(panel);
    assert.ok(html.includes("NOT ESTABLISHED"));
    assertNoForbiddenEducationalScenarioClarityTokens(html);
    assertNoForbiddenEducationalScenarioClarityTokens(step.lines.join("\n"));
  });

  it("D — evaluation bar matrix (availability, no fabrication)", () => {
    const rows = EVALS.map((E) => {
      const { vm, wf } = stackAtE(E);
      const panel = resolveScenarioInterpretationPanelFromViewModel(vm);
      const clarity = buildEducationalScenarioClarityModel({
        panel,
        whatWouldChangeLines: wf.whatWouldChangeLines,
      });
      return projectMsl43EvaluationSnapshot(E, clarity);
    });
    assert.equal(rows.find((r) => r.evaluationBarIndex === 1499)?.alternativeStatus, "AVAILABLE");
    assert.equal(rows.find((r) => r.evaluationBarIndex === 2999)?.alternativeStatus, "NOT_AVAILABLE");
    for (const r of rows) {
      assert.notEqual(r.answerabilityH, "NOT_CLEAR" as string);
      assert.ok(r.answerabilityH === "ANSWERABLE" || r.answerabilityH === "NOT_ESTABLISHED_DATA_NOT_AVAILABLE");
    }
  });

  it("E — NOT_ESTABLISHED fallback when panel null (no invented scenarios)", () => {
    const lines = buildEducationalScenarioReadingStepLines({
      panel: null,
      whatWouldChangeLines: [],
    });
    assert.ok(lines.some((l) => l.includes("unavailable")));
    assert.equal(lines.filter((l) => l.includes("bullish")).length, 0);
  });

  it("F — MSL-42 question H ANSWERABLE at E=2999 after clarity", () => {
    const report = buildEducationalChartReadingAuditReport({
      symbol: "BTCUSDT",
      candles: btc,
      evaluationBarIndex: 2999,
    });
    const h = report.userQuestions.find((q) => q.questionId === "H")!;
    assert.equal(h.answerability, "ANSWERABLE");
    assert.notEqual(h.answerability, "NOT_CLEAR");
  });

  it("G — MSL-39 STRUCTURE-only does not force reading mode", () => {
    const preset = resolveLegacyCheckboxPresetFromMasterModes({
      structure: true,
      educationalReading: false,
      elliottFibonacci: false,
      advancedResearch: false,
    });
    assert.equal(preset["msl-edu-reading-mode"], false);
  });

  it("H — MSL-41 marker thinning unchanged at E=2999 daily view", () => {
    const { bundle } = stackAtE(2999);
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
      chartTimeframeId: "4H",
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
    const policy = resolveStructureChartPresentationPolicy({
      masterModes: {
        structure: true,
        educationalReading: false,
        elliottFibonacci: false,
        advancedResearch: false,
      },
      chartTimeframeId: "4H",
    });
    const thinned = filterProjectionMarkersForStructurePresentation(projection.markers, policy);
    const struct = thinned.filter((m) => m.category === "STRUCTURE");
    assert.ok(struct.length <= 25);
    assert.ok(vm.scenarioInterpretation);
    void countMarkersByKind(struct);
  });

  it("writes validation-output/msl-43-snapshot.json", () => {
    const checksum = computeHistoricalFrozenOhlcvDatasetChecksum(btc);
    const evaluations = EVALS.map((E) => {
      const { vm, wf } = stackAtE(E);
      const panel = resolveScenarioInterpretationPanelFromViewModel(vm);
      const clarity = buildEducationalScenarioClarityModel({
        panel,
        whatWouldChangeLines: wf.whatWouldChangeLines,
      });
      return projectMsl43EvaluationSnapshot(E, clarity);
    });
    const snap = finalizeMsl43ValidationSnapshot({
      symbol: "BTCUSDT",
      checksum,
      evaluations,
    });
    mkdirSync(join(process.cwd(), "validation-output"), { recursive: true });
    writeFileSync(
      join(process.cwd(), "validation-output/msl-43-snapshot.json"),
      `${JSON.stringify(snap, null, 2)}\n`,
      "utf8"
    );
    assert.equal(snap.checksum, BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM);
    assert.equal(snap.finalDecision, "PRIMARY_ALTERNATIVE_CLARITY_FIXED");
    assert.equal(snap.validationStatus, "PASS");
    const e2999 = snap.evaluations.find((e) => e.evaluationBarIndex === 2999)!;
    assert.equal(e2999.answerabilityH, "ANSWERABLE");
  });
});
