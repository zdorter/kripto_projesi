import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildEducationalUserValidationReport,
  projectEducationalUserValidationSnapshot,
} from "../market-structure/market-structure-educational-user-validation";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../historical-frozen-ohlcv-dataset-types";
import { loadHistoricalResearchDatasetFromSymbol } from "../msl-historical-evidence/msl-historical-research-pipeline-dataset";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureChartOverlayProjection } from "../market-structure/market-structure-chart-overlay";
import { buildMarketStructureScenarioInterpretationContext } from "../market-structure/market-structure-scenario-interpretation";
import { presentMarketStructureUiViewModel } from "../../browser/market-structure-ui-presenter";
import { presentMarketStructureEducationPanel } from "../../browser/market-structure-ui-education-presenter";
import { buildStructurePointRowsFromSlice } from "../../browser/market-structure-ui-education-presenter";
import {
  augmentSwingLevelsForChartDisplay,
  filterOverlayLevelsForChart,
} from "../../browser/market-structure-ui-educational-structural-level-overlay";
import {
  buildEducationalReadingWorkflowModel,
  renderEducationalReadingWorkflowPanelHtml,
} from "../../browser/market-structure-ui-educational-reading-workflow";
import { readEducationalReadingModeFromDom } from "../../browser/market-structure-ui-educational-reading-workflow";
import { closedEvaluationBarIndex } from "../../browser/market-structure-ui-data";

const SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };

function stableOverlayFingerprint(e: {
  readingSteps: readonly { stepId: string; evidence: string }[];
}): string {
  return e.readingSteps.map((s) => `${s.stepId}:${s.evidence}`).join("|");
}

let cached: ReturnType<typeof buildEducationalUserValidationReport> | null = null;

function report() {
  if (!cached) {
    const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;
    const xrp = loadHistoricalResearchDatasetFromSymbol("XRPUSDT").candles;
    const Ebtc = closedEvaluationBarIndex(btc.length);
    const Exrp = closedEvaluationBarIndex(xrp.length);
    cached = buildEducationalUserValidationReport({
      frozenBtcChecksum: BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM,
      symbols: [
        {
          symbol: "BTCUSDT",
          candles: btc,
          evaluationBarIndices: [Ebtc, Math.max(0, Ebtc - 20), Math.max(0, Ebtc - 48)],
        },
        {
          symbol: "XRPUSDT",
          candles: xrp,
          evaluationBarIndices: [Exrp, Math.max(0, Exrp - 20), Math.max(0, Exrp - 48)],
        },
      ],
      swingConfig: SWING,
    });
  }
  return cached;
}

describe("market-structure-educational-user-validation (MSL-37)", () => {
  it("A — BTC end-to-end user validation", () => {
    const r = report();
    const btc = r.symbols.find((s) => s.symbol === "BTCUSDT")!;
    assert.ok(btc.evaluations.length >= 3);
    for (const e of btc.evaluations) {
      assert.equal(e.readingSteps.length, 16);
      assert.equal(e.userQuestions.length, 11);
    }
  });

  it("B — XRP end-to-end", () => {
    const r = report();
    const xrp = r.symbols.find((s) => s.symbol === "XRPUSDT")!;
    assert.ok(xrp.evaluations.length >= 3);
  });

  it("C — HTF evidence at E3", () => {
    const e = report().symbols[0]!.evaluations.find((x) => x.evaluationLabel === "E3_CURRENT")!;
    assert.ok(e.readingSteps[0]!.stepId === "HTF");
    assert.ok(e.readingSteps[0]!.supported);
  });

  it("D — LTF evidence", () => {
    const e = report().symbols[0]!.evaluations[0]!;
    assert.equal(e.readingSteps[1]!.stepId, "LTF");
  });

  it("E — alignment user question C", () => {
    const q = report().symbols[0]!.evaluations[0]!.userQuestions.find((x) => x.questionId === "C")!;
    assert.ok(q!.answerable);
  });

  it("F — structure points wick/close last 50 bars", () => {
    const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;
    const E = closedEvaluationBarIndex(btc.length);
    const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
      timeframeInputs: [{ timeframeId: "1H", candles: [...btc], evaluationBarIndex: E }],
      ltfTimeframeId: "1H",
      htfTimeframeId: "4H",
      horizonBars: 24,
      swingConfig: SWING,
      htfSourceTrack: "DERIVED_1H_4H",
    });
    const rows = buildStructurePointRowsFromSlice(bundle.chartSource.timeframes["1H"]!);
    const tail = rows.filter((r) => r.pivotIndex >= E - 50);
    for (const row of tail) {
      const c = btc[row.pivotIndex]!;
      assert.equal(row.close, c.close);
      if (row.type === "SH") assert.equal(row.wickPrice, c.high);
      else assert.equal(row.wickPrice, c.low);
    }
  });

  it("G — HH/HL sequence step", () => {
    const step = report().symbols[0]!.evaluations[0]!.readingSteps.find((s) => s.stepId === "SEQUENCE")!;
    assert.ok(step);
  });

  it("H — protected semantics", () => {
    const step = report().symbols[0]!.evaluations[0]!.readingSteps.find((s) => s.stepId === "PROTECTED")!;
    assert.match(step!.evidence, /PH|PL/);
  });

  it("I — BOS/CHoCH descriptive only in JSON", () => {
    const json = JSON.stringify(report());
    assert.ok(!/\bENTRY\b/.test(json));
  });

  it("J — location separate from trend", () => {
    const e = report().symbols[0]!.evaluations[0]!;
    assert.ok(e.htfTrend != null || e.ltfTrend != null);
    if (e.locationClassification) {
      assert.ok(!/bullish location/i.test(e.locationClassification));
    }
  });

  it("K — primary scenario question I", () => {
    const q = report().symbols[0]!.evaluations[0]!.userQuestions.find((x) => x.questionId === "I")!;
    assert.ok(q!.answerable);
  });

  it("L — alternative question J", () => {
    const q = report().symbols[0]!.evaluations[0]!.userQuestions.find((x) => x.questionId === "J")!;
    assert.ok(q!.answerable || q!.evidence !== "NONE");
  });

  it("M — liquidity step before transition in order", () => {
    const steps = report().symbols[0]!.evaluations[0]!.readingSteps;
    const liq = steps.findIndex((s) => s.stepId === "LIQUIDITY");
    const tr = steps.findIndex((s) => s.stepId === "TRANSITION");
    assert.ok(liq >= 0 && tr > liq);
  });

  it("N — transition at E2 with previous", () => {
    const e = report().symbols[0]!.evaluations.find((x) => x.evaluationLabel === "E2_TRANSITION")!;
    assert.ok(e!.previousEvaluationBarIndex != null);
    assert.ok(e!.transitionState != null);
  });

  it("O — review step present", () => {
    assert.ok(report().symbols[0]!.evaluations[0]!.readingSteps.some((s) => s.stepId === "REVIEW"));
  });

  it("P — planning step present", () => {
    assert.ok(report().symbols[0]!.evaluations[0]!.readingSteps.some((s) => s.stepId === "PLANNING"));
  });

  it("Q — Fib step", () => {
    assert.ok(report().symbols[0]!.evaluations[0]!.readingSteps.some((s) => s.stepId === "FIB"));
  });

  it("R — Elliott supplementary", () => {
    const step = report().symbols[0]!.evaluations[0]!.readingSteps.find((s) => s.stepId === "ELLIOTT")!;
    assert.ok(step!.evidence.length > 0);
  });

  it("S — what would change question K", () => {
    const q = report().symbols[0]!.evaluations[0]!.userQuestions.find((x) => x.questionId === "K")!;
    assert.ok(q!.answerable);
  });

  it("T — chart/panel SH/SL consistency flag", () => {
    const e = report().symbols[0]!.evaluations.find((x) => x.evaluationLabel === "E3_CURRENT")!;
    assert.equal(typeof e!.chartPanelConsistent, "boolean");
  });

  it("U — overlay visibility scenarios", () => {
    assert.ok(report().readabilityScenarios.length >= 5);
  });

  it("V — readability not UNUSABLE for minimum view", () => {
    const min = report().readabilityScenarios.find((s) => s.scenarioId === "B_OVERLAY_MAJOR")!;
    assert.notEqual(min.readability, "UNUSABLE");
  });

  it("W — BTC/XRP isolation", () => {
    const r = report();
    const b = r.symbols.find((s) => s.symbol === "BTCUSDT")!.evaluations[0]!;
    const x = r.symbols.find((s) => s.symbol === "XRPUSDT")!.evaluations[0]!;
    assert.notEqual(
      b.readingSteps.find((s) => s.stepId === "SH_SL")!.evidence,
      x.readingSteps.find((s) => s.stepId === "SH_SL")!.evidence
    );
    assert.notEqual(
      stableOverlayFingerprint(b),
      stableOverlayFingerprint(x)
    );
  });

  it("X — multiple evaluations E1/E2/E3", () => {
    const labels = new Set(report().symbols[0]!.evaluations.map((e) => e.evaluationLabel));
    assert.ok(labels.has("E3_CURRENT"));
    assert.ok(labels.has("E2_TRANSITION"));
  });

  it("Y — previous/current on E2", () => {
    const e = report().symbols[0]!.evaluations.find((x) => x.evaluationLabel === "E2_TRANSITION")!;
    assert.ok((e!.whatChanged.length > 0) || e!.transitionState != null);
  });

  it("Z — determinism", () => {
    const a = projectEducationalUserValidationSnapshot(report());
    const b = projectEducationalUserValidationSnapshot(report());
    assert.deepEqual(a, b);
  });

  it("AA — prefix invariance", () => {
    for (const e of report().symbols[0]!.evaluations) {
      assert.equal(e.prefixInvariantAtE, true, `E=${e.evaluationBarIndex}`);
    }
  });

  it("AB — future leakage", () => {
    for (const e of report().symbols[0]!.evaluations) {
      assert.equal(e.futureLeakageSafeAtE, true, `E=${e.evaluationBarIndex}`);
    }
  });

  it("AC — forbidden trade semantics", () => {
    const json = JSON.stringify(report());
    assert.ok(!/"LONG"/.test(json));
    assert.ok(!/"SHORT"/.test(json));
  });

  it("AD — architecture module compose-only", () => {
    const mod = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-educational-user-validation.ts"),
      "utf8"
    );
    assert.ok(!mod.includes("detectSwings"));
    assert.ok(!mod.includes("fetch("));
  });

  it("AE — frozen checksum", () => {
    assert.equal(report().regressionGuard.checksumMatch, true);
  });

  it("AF — MSL-36 reading workflow composes on same bundle", () => {
    const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;
    const E = closedEvaluationBarIndex(btc.length);
    const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
      timeframeInputs: [{ timeframeId: "1H", candles: [...btc], evaluationBarIndex: E }],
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
        internalStructure: false,
        protectedLevels: true,
        breakEvents: true,
        liquidity: true,
        structureEvents: true,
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
      evaluationBarIndex: E,
      evaluationPrice: btc[E]!.close,
    });
    const wf = buildEducationalReadingWorkflowModel({ viewModel: vm, education })!;
    assert.equal(wf.steps.length, 16);
    const html = renderEducationalReadingWorkflowPanelHtml(wf);
    assert.match(html, /EDUCATIONAL MARKET STRUCTURE READING/);
    const vis = { overlayEnabled: true, majorStructureLevels: true };
    const chart = augmentSwingLevelsForChartDisplay(
      filterOverlayLevelsForChart(vm.educationalStructuralLevelOverlay!, vis),
      vm.educationalStructuralChartAnnotation,
      vis,
      "1H"
    );
    assert.ok(chart.length >= 1);
    assert.equal(readEducationalReadingModeFromDom(), false);
  });

  it("write validation-output/msl-37-snapshot.json", () => {
    const snap = projectEducationalUserValidationSnapshot(report());
    const dir = join(process.cwd(), "validation-output");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "msl-37-snapshot.json"), `${JSON.stringify(snap, null, 2)}\n`, "utf8");
    assert.equal(snap.schemaVersion, "msl-37-snapshot-v1");
    assert.equal((snap.finalAssessment as { newMslLayerRequired: boolean }).newMslLayerRequired, false);
  });
});
