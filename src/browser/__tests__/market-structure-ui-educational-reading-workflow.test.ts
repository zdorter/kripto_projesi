import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../../wave/market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureChartOverlayProjection } from "../../wave/market-structure/market-structure-chart-overlay";
import { buildMarketStructureScenarioInterpretationContext } from "../../wave/market-structure/market-structure-scenario-interpretation";
import { presentMarketStructureUiViewModel } from "../market-structure-ui-presenter";
import { presentMarketStructureEducationPanel } from "../market-structure-ui-education-presenter";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../../wave/historical-frozen-ohlcv-dataset-hash";
import { loadHistoricalResearchDatasetFromSymbol } from "../../wave/msl-historical-evidence/msl-historical-research-pipeline-dataset";
import { closedEvaluationBarIndex } from "../market-structure-ui-data";
import {
  assertNoForbiddenEducationalReadingTokens,
  buildEducationalReadingWorkflowModel,
  EDUCATIONAL_READING_DISCLAIMER,
  EDUCATIONAL_READING_SEMANTIC_GUARDS,
  projectEducationalReadingWorkflowSnapshot,
  renderEducationalReadingWorkflowPanelHtml,
} from "../market-structure-ui-educational-reading-workflow";

const SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };
const E_BTC = 498;

function stackWithEducation(
  symbol: string,
  candles: readonly { time: number; open: number; high: number; low: number; close: number; volume: number }[],
  evalBar: number
) {
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...candles], evaluationBarIndex: evalBar }],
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
    symbol,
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
  return { vm, education, evalBar };
}

function modelFor(symbol: string, candles: readonly { time: number; open: number; high: number; low: number; close: number; volume: number }[], E: number) {
  const { vm, education } = stackWithEducation(symbol, candles, E);
  return buildEducationalReadingWorkflowModel({ viewModel: vm, education })!;
}

describe("market-structure-ui-educational-reading-workflow (MSL-36)", () => {
  const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("Z — frozen BTC checksum unchanged", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(btc),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("A — HTF reading step", () => {
    const m = modelFor("BTCUSDT", btc, E_BTC);
    const htf = m.steps.find((s) => s.stepId === "HTF")!;
    assert.ok(htf.lines.some((l) => /HTF|4H/i.test(l)));
    assert.ok(htf.lines.some((l) => /HTF HIGH|HTF LOW/i.test(l)));
  });

  it("B — LTF reading step", () => {
    const m = modelFor("BTCUSDT", btc, E_BTC);
    const ltf = m.steps.find((s) => s.stepId === "LTF")!;
    assert.ok(ltf.lines.some((l) => /SH:|SL:/i.test(l)));
  });

  it("C — alignment reading", () => {
    const m = modelFor("BTCUSDT", btc, E_BTC);
    const al = m.steps.find((s) => s.stepId === "ALIGNMENT")!;
    assert.ok(al.lines.some((l) => /alignment/i.test(l)));
  });

  it("D/E — structure + SH/SL wick vs close", () => {
    const m = modelFor("BTCUSDT", btc, E_BTC);
    const st = m.steps.find((s) => s.stepId === "STRUCTURE")!;
    if (st.lines.length) {
      assert.ok(st.lines.some((l) => /WICK ≠ CLOSE/i.test(l)));
    }
  });

  it("F — HH/HL/LH/LL sequence from education rows", () => {
    const m = modelFor("BTCUSDT", btc, E_BTC);
    const seq = m.steps.find((s) => s.stepId === "SEQUENCE")!;
    assert.ok(Array.isArray(seq.lines));
  });

  it("G — protected reading", () => {
    const m = modelFor("BTCUSDT", btc, E_BTC);
    const pr = m.steps.find((s) => s.stepId === "PROTECTED")!;
    assert.ok(pr.lines.some((l) => /Protected High status/i.test(l)));
  });

  it("H — BOS/CHoCH reading", () => {
    const m = modelFor("BTCUSDT", btc, E_BTC);
    const ev = m.steps.find((s) => s.stepId === "BOS_CHOCH")!;
    assert.ok(ev.lines.length >= 1);
  });

  it("I — location trend vs location badge", () => {
    const m = modelFor("BTCUSDT", btc, E_BTC);
    const loc = m.steps.find((s) => s.stepId === "LOCATION")!;
    const joined = loc.lines.join(" ");
    if (joined.includes("LOCATION")) {
      assert.ok(!/^LTF ·/m.test(joined));
    }
  });

  it("J — scenario primary/alternative", () => {
    const m = modelFor("BTCUSDT", btc, E_BTC);
    const sc = m.steps.find((s) => s.stepId === "SCENARIO")!;
    assert.ok(sc.lines.some((l) => /PRIMARY|ALTERNATIVE|disclaimer/i.test(l)));
  });

  it("K — transition reading", () => {
    const m = modelFor("BTCUSDT", btc, E_BTC);
    const tr = m.steps.find((s) => s.stepId === "TRANSITION")!;
    assert.ok(Array.isArray(tr.lines));
  });

  it("L — review reading", () => {
    const m = modelFor("BTCUSDT", btc, E_BTC);
    const rv = m.steps.find((s) => s.stepId === "REVIEW")!;
    assert.ok(rv.lines.length >= 1);
  });

  it("M — planning reading (reference only)", () => {
    const m = modelFor("BTCUSDT", btc, E_BTC);
    const pl = m.steps.find((s) => s.stepId === "PLANNING")!;
    if (pl.lines.length > 1) {
      assert.ok(pl.lines.some((l) => /not trading signals|Planning side/i.test(l)));
    }
  });

  it("N — liquidity reading", () => {
    const m = modelFor("BTCUSDT", btc, E_BTC);
    const liq = m.steps.find((s) => s.stepId === "LIQUIDITY")!;
    assert.ok(liq.lines.some((l) => /BSL|SSL/i.test(l)));
  });

  it("O — Fibonacci reading", () => {
    const m = modelFor("BTCUSDT", btc, E_BTC);
    const fib = m.steps.find((s) => s.stepId === "FIB")!;
    assert.ok(fib.lines.length >= 1);
  });

  it("P — Elliott supplementary", () => {
    const m = modelFor("BTCUSDT", btc, E_BTC);
    const el = m.steps.find((s) => s.stepId === "ELLIOTT")!;
    assert.ok(el.lines.some((l) => /Supplementary|not established/i.test(l)));
  });

  it("Q — what would change", () => {
    const m = modelFor("BTCUSDT", btc, E_BTC);
    assert.ok(Array.isArray(m.whatWouldChangeLines));
  });

  it("R — checklist auto marks", () => {
    const m = modelFor("BTCUSDT", btc, E_BTC);
    assert.ok(m.checklist.length >= 8);
    assert.ok(m.checklist.some((c) => c.understood));
  });

  it("S — BTC isolation", () => {
    const m = modelFor("BTCUSDT", btc, E_BTC);
    assert.equal(m.steps.length, 16);
  });

  it("T — XRP isolation", () => {
    const xrp = loadHistoricalResearchDatasetFromSymbol("XRPUSDT").candles;
    const E = closedEvaluationBarIndex(xrp.length);
    const m = modelFor("XRPUSDT", xrp, E);
    assert.ok(m.currentStepNumber >= 1 && m.currentStepNumber <= 16);
  });

  it("U — determinism", () => {
    const a = modelFor("BTCUSDT", btc, E_BTC);
    const b = modelFor("BTCUSDT", btc, E_BTC);
    assert.deepEqual(a, b);
  });

  it("V — symbol prefix in snapshot", () => {
    const m = modelFor("BTCUSDT", btc, E_BTC);
    const snap = projectEducationalReadingWorkflowSnapshot(m, {
      symbol: "BTCUSDT",
      evaluationBarIndex: E_BTC,
      evaluationPrice: btc[E_BTC]!.close,
    });
    assert.equal(snap.symbol, "BTCUSDT");
  });

  it("W — future leakage: structure points at or before E", () => {
    const { education } = stackWithEducation("BTCUSDT", btc, E_BTC);
    for (const p of education.structurePoints) {
      assert.ok(p.pivotIndex <= E_BTC);
    }
  });

  it("X — no-trade semantics in panel HTML", () => {
    const m = modelFor("BTCUSDT", btc, E_BTC);
    const html = renderEducationalReadingWorkflowPanelHtml(m);
    assertNoForbiddenEducationalReadingTokens(html);
    for (const s of m.steps) {
      for (const line of s.lines) {
        assertNoForbiddenEducationalReadingTokens(line);
      }
    }
    assert.match(html, /EDUCATIONAL MARKET STRUCTURE READING/);
    assert.equal(m.disclaimer, EDUCATIONAL_READING_DISCLAIMER);
    assert.deepEqual(EDUCATIONAL_READING_SEMANTIC_GUARDS.noLongShort, true);
  });

  it("Y — architecture guard: workflow module compose-only", () => {
    const mod = readFileSync(
      join(process.cwd(), "src/browser/market-structure-ui-educational-reading-workflow.ts"),
      "utf8"
    );
    assert.ok(!mod.includes("detectSwings"));
    assert.ok(!mod.includes("fetch("));
    assert.ok(!mod.includes("buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource"));
  });

  it("AA — MSL-16–35 read-models unchanged by workflow builder", () => {
    const { vm } = stackWithEducation("BTCUSDT", btc, E_BTC);
    const before = {
      ann: vm.educationalStructuralChartAnnotation,
      overlay: vm.educationalStructuralLevelOverlay,
      efi: vm.educationalElliottFibonacciContext,
      scenario: vm.scenarioInterpretation,
    };
    buildEducationalReadingWorkflowModel({ viewModel: vm, education: null });
    assert.deepEqual(vm.educationalStructuralChartAnnotation, before.ann);
    assert.deepEqual(vm.educationalStructuralLevelOverlay, before.overlay);
    assert.deepEqual(vm.educationalElliottFibonacciContext, before.efi);
    assert.deepEqual(vm.scenarioInterpretation, before.scenario);
  });

  it("write validation-output/msl-36-snapshot.json", () => {
    const { vm, education, evalBar } = stackWithEducation("BTCUSDT", btc, E_BTC);
    const m = buildEducationalReadingWorkflowModel({ viewModel: vm, education })!;
    const snap = projectEducationalReadingWorkflowSnapshot(m, {
      symbol: "BTCUSDT",
      evaluationBarIndex: evalBar,
      evaluationPrice: btc[evalBar]!.close,
    });
    const dir = join(process.cwd(), "validation-output");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "msl-36-snapshot.json"), JSON.stringify(snap, null, 2));
    assert.equal((snap.readingWorkflow as { steps: unknown[] }).steps.length, 16);
  });
});
