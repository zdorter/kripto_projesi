import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BinanceFuturesOhlcvProvider } from "../../providers/binance-ohlcv";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../../wave/historical-frozen-ohlcv-dataset-hash";
import { buildEducationalChartReadingAuditReport } from "../market-structure-ui-educational-chart-reading-audit";
import { buildEducationalScenarioClarityModel, resolveScenarioInterpretationPanelFromViewModel } from "../market-structure-ui-educational-scenario-clarity";
import { resolveLegacyCheckboxPresetFromMasterModes } from "../market-structure-ui-educational-mode-consolidation";
import { PRODUCTION_BINANCE_1H_LIMIT } from "../market-structure-ui-real-market-educational-trial";
import {
  assertNoForbiddenEducationalReadinessTokens,
  buildEducationalReadinessAuditReport,
  buildEducationalReadinessSymbolAudit,
  projectEducationalReadinessAuditSnapshot,
  renderEducationalStructureReviewPanelHtml,
} from "../market-structure-ui-educational-readiness-audit";
import { buildEducationalReadingWorkflowModel } from "../market-structure-ui-educational-reading-workflow";
import { presentMarketStructureUiViewModel } from "../market-structure-ui-presenter";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../../wave/market-structure/market-structure-descriptive-confluence-surface";
import { PRODUCTION_UI_SWING_CONFIG } from "../market-structure-ui-real-market-educational-trial";
import { presentMarketStructureEducationPanel } from "../market-structure-ui-education-presenter";
import { buildMarketStructureChartOverlayProjection } from "../../wave/market-structure/market-structure-chart-overlay";
import { buildMarketStructureScenarioInterpretationContext } from "../../wave/market-structure/market-structure-scenario-interpretation";

const SKIP_LIVE = process.env.MSL45_SKIP_LIVE === "1";

async function fetchCandles(symbol: string) {
  const provider = new BinanceFuturesOhlcvProvider();
  return provider.getCandles(symbol, "1h", PRODUCTION_BINANCE_1H_LIMIT);
}

describe("market-structure-ui-educational-readiness-audit (MSL-45)", () => {
  const btcFull = loadBtcusdt1hResearchFrozenDatasetV1().candles;
  const btc500 = btcFull.slice(0, 500);

  it("Q — frozen checksum unchanged", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(btcFull),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("A — HTF checklist items derived from read-model", () => {
    const audit = buildEducationalReadinessSymbolAudit("BTCUSDT", btc500);
    const htf = audit.checklist.filter((c) => c.section === "HTF");
    assert.ok(htf.length >= 4);
    assert.ok(htf.every((c) => c.availability !== "NOT_CLEAR" as string));
  });

  it("B — LTF SH/SL checklist", () => {
    const audit = buildEducationalReadinessSymbolAudit("BTCUSDT", btc500);
    const sh = audit.checklist.find((c) => c.id === "latest_sh")!;
    const sl = audit.checklist.find((c) => c.id === "latest_sl")!;
    assert.equal(sh.availability, "ANSWERABLE");
    assert.equal(sl.availability, "ANSWERABLE");
  });

  it("C — sequence, protected, bos, location present", () => {
    const audit = buildEducationalReadinessSymbolAudit("BTCUSDT", btc500);
    for (const id of ["sequence", "protected", "bos_choch", "location"]) {
      const row = audit.checklist.find((c) => c.id === id)!;
      assert.ok(["ANSWERABLE", "UNRESOLVED", "NOT_AVAILABLE"].includes(row.availability));
    }
  });

  it("H/I — primary and alternative scenario clarity", () => {
    const audit = buildEducationalReadinessSymbolAudit("BTCUSDT", btc500);
    const primary = audit.checklist.find((c) => c.id === "primary")!;
    const alt = audit.checklist.find((c) => c.id === "alternative")!;
    assert.equal(primary.availability, "ANSWERABLE");
    assert.ok(alt.reviewReady);
    assert.match(alt.evidence, /NOT ESTABLISHED|BEARISH|BULLISH|RANGE|REVERSAL/i);
  });

  it("J — what would change", () => {
    const audit = buildEducationalReadinessSymbolAudit("BTCUSDT", btc500);
    const w = audit.checklist.find((c) => c.id === "what_would_change")!;
    assert.equal(w.availability, "ANSWERABLE");
  });

  it("K/L — NOT AVAILABLE vs UNRESOLVED terminology", () => {
    const audit = buildEducationalReadinessSymbolAudit("BTCUSDT", btc500);
    for (const u of audit.unavailableFields) {
      assert.ok(!u.includes("bullish") || u.includes("NOT AVAILABLE"));
    }
    for (const row of audit.checklist) {
      assert.notEqual(row.availability, "NOT_CLEAR" as string);
    }
  });

  it("M — master isolation unchanged", () => {
    const preset = resolveLegacyCheckboxPresetFromMasterModes({
      structure: true,
      educationalReading: false,
      elliottFibonacci: false,
      advancedResearch: false,
    });
    assert.equal(preset["msl-edu-reading-mode"], false);
  });

  it("N — XRP major levels never fabricated", { timeout: 120_000 }, async () => {
    if (SKIP_LIVE) {
      return;
    }
    const candles = await fetchCandles("XRPUSDT");
    const audit = buildEducationalReadinessSymbolAudit("XRPUSDT", candles);
    const fourH = audit.slices.find((s) => s.chartTimeframeId === "4H")!;
    const majorRow = audit.guidedQuestions.find((q) => q.questionId === "D_major")!;
    assert.ok(
      !audit.checklist.some((c) => c.evidence.includes("fabricated") || c.evidence.includes("raw low"))
    );
    if (fourH.majorSupport === "NOT_AVAILABLE") {
      assert.match(majorRow.answerSummary, /NOT AVAILABLE|MAJOR_RESISTANCE|MAJOR_SUPPORT/);
    }
    if (fourH.majorResistance === "NOT_AVAILABLE" && fourH.majorSupport === "NOT_AVAILABLE") {
      assert.equal(majorRow.availability, "NOT_AVAILABLE");
    } else {
      assert.equal(majorRow.availability, "ANSWERABLE");
    }
  });

  it("O — MSL-41 marker density on frozen BTC 500", () => {
    const audit = buildEducationalReadinessSymbolAudit("BTCUSDT", btc500);
    const fourH = audit.slices.find((s) => s.chartTimeframeId === "4H")!;
    const oneH = audit.slices.find((s) => s.chartTimeframeId === "1H")!;
    assert.ok(fourH.markerMetrics.structureMarkerCount <= 25);
    assert.ok(oneH.markerMetrics.structureMarkerCount <= 60);
    assert.equal(fourH.markerMetrics.graySquareCount, 0);
  });

  it("P — MSL-43 scenario unchanged at E=2999", () => {
    const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
      timeframeInputs: [{ timeframeId: "1H", candles: [...btcFull], evaluationBarIndex: 2999 }],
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
      ltfCandles: btcFull,
      evaluationBarIndex: 2999,
      evaluationPrice: btcFull[2999]!.close,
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
    const clarity = buildEducationalScenarioClarityModel({
      panel: resolveScenarioInterpretationPanelFromViewModel(vm),
      whatWouldChangeLines: wf.whatWouldChangeLines,
    });
    assert.equal(clarity.questionH, "ANSWERABLE");
  });

  it("forbidden tokens absent from review panel HTML", () => {
    const audit = buildEducationalReadinessSymbolAudit("BTCUSDT", btc500);
    const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
      timeframeInputs: [{ timeframeId: "1H", candles: [...btc500], evaluationBarIndex: 499 }],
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
      ltfCandles: btc500,
      evaluationBarIndex: 499,
      evaluationPrice: btc500[499]!.close,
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
    const html = renderEducationalStructureReviewPanelHtml({
      outcome: audit.structureReviewOutcome,
      checklist: audit.checklist,
      guidedQuestions: audit.guidedQuestions,
      contradictions: audit.contradictions,
      htfLtfRelationship: audit.htfLtfRelationship,
      workflow: wf,
    });
    assertNoForbiddenEducationalReadinessTokens(html);
    assert.match(html, /STRUCTURE REVIEW/);
  });

  it("MSL-42 regression spot check", () => {
    const r = buildEducationalChartReadingAuditReport({
      symbol: "BTCUSDT",
      candles: btcFull,
      evaluationBarIndex: 2999,
    });
    assert.equal(r.finalDecision, "NEW_MSL_LAYER_NOT_REQUIRED");
  });

  it("writes validation-output/msl-45-snapshot.json", { timeout: 180_000 }, async () => {
    const candlesBySymbol: Record<string, Awaited<ReturnType<typeof fetchCandles>>> = {
      BTCUSDT: btc500,
    };
    if (!SKIP_LIVE) {
      candlesBySymbol.BTCUSDT = await fetchCandles("BTCUSDT");
      candlesBySymbol.XRPUSDT = await fetchCandles("XRPUSDT");
    } else {
      candlesBySymbol.XRPUSDT = btc500;
    }
    const report = buildEducationalReadinessAuditReport({
      fetchedAt: new Date().toISOString(),
      candlesBySymbol,
    });
    const snap = projectEducationalReadinessAuditSnapshot(report);
    mkdirSync(join(process.cwd(), "validation-output"), { recursive: true });
    writeFileSync(
      join(process.cwd(), "validation-output/msl-45-snapshot.json"),
      `${JSON.stringify(snap, null, 2)}\n`,
      "utf8"
    );
    assert.equal(report.newMslLayerRequired, false);
    assert.equal(report.frozenBtcResearchChecksumUnchanged, true);
    assert.ok(report.symbols.length >= 2);
  });
});
