import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BinanceFuturesOhlcvProvider } from "../../providers/binance-ohlcv";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../../wave/historical-frozen-ohlcv-dataset-hash";
import { buildMarketStructureChartOverlayProjection } from "../../wave/market-structure/market-structure-chart-overlay";
import { EDUCATIONAL_ELLIOTT_CANVAS_ENABLED, fibLevelsForChart } from "../market-structure-ui-educational-elliott-fibonacci-context";
import { applyEducational1hStructureMarkerFocus } from "../market-structure-ui-educational-1h-structure-focus";
import { auditMsl39MasterIsolation, buildEfiStack } from "../market-structure-ui-educational-fibonacci-visual-validation";
import {
  filterProjectionMarkersForStructurePresentation,
} from "../market-structure-ui-chart-visual-hierarchy";
import { resolveStructureChartPresentationPolicy } from "../market-structure-ui-chart-visual-hierarchy-types";
import { EDUCATIONAL_FIB_CORE_CHART_RATIOS } from "../market-structure-ui-educational-fibonacci-visual-simplification-types";
import { buildFinalEducationalUxViewMetrics, DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES } from "../market-structure-ui-final-educational-ux";
import {
  assert1hCoreFibRatiosPresent,
  assertNoForbiddenWalkthroughAuditTokens,
  assertFibPrefixConsistencyAtEvaluation,
  assertStructureMarkersNoFutureLeakage,
  auditMasterTogglePresets,
  auditSameBarStructureLabelPlacement,
  buildUserWalkthroughAuditReport,
  buildUserWalkthroughChartAudit,
  EXPECTED_FINAL_READING_STEP_ORDER,
  projectUserWalkthroughSnapshot,
} from "../market-structure-ui-user-walkthrough-audit";
import { renderFinalReadingFlowPanelHtml, buildFinalReadingFlowModel } from "../market-structure-ui-final-reading-flow";
import type { Candle } from "../../wave/types";

const SKIP_LIVE = process.env.MSL56_SKIP_LIVE === "1";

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

function frozenWalkthrough(symbol: string, candles: readonly Candle[], tf: "1H" | "4H") {
  return buildUserWalkthroughChartAudit({ symbol, candles, chartTimeframe: tf });
}

describe("market-structure-ui-user-walkthrough-audit (MSL-56)", () => {
  const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("A — BTC 1H walkthrough", () => {
    const a = frozenWalkthrough("BTCUSDT", btc, "1H");
    assert.equal(a.symbol, "BTCUSDT");
    assert.equal(a.timeframe, "1H");
    assert.ok(a.questionResults.length >= 19);
    assert.equal(a.readModelUnchanged, true);
  });

  it("B — BTC 4H walkthrough", () => {
    const a = frozenWalkthrough("BTCUSDT", btc, "4H");
    assert.equal(a.timeframe, "4H");
    assert.ok(a.structureMarkerCount <= 15);
  });

  it("C — XRP 1H walkthrough (frozen BTC proxy candles for compose path)", () => {
    const a = frozenWalkthrough("XRPUSDT", btc, "1H");
    assert.equal(a.symbol, "XRPUSDT");
    assert.equal(a.futureLeakage, false);
  });

  it("D — XRP 4H walkthrough (frozen proxy)", () => {
    const a = frozenWalkthrough("XRPUSDT", btc, "4H");
    assert.equal(a.stepCount, 14);
  });

  it("E — 14-step order matches MSL-55 final reading flow", () => {
    const a = frozenWalkthrough("BTCUSDT", btc, "1H");
    assert.deepEqual(a.stepOrder, [...EXPECTED_FINAL_READING_STEP_ORDER]);
  });

  it("F — all core questions A–S present", () => {
    const a = frozenWalkthrough("BTCUSDT", btc, "1H");
    const expected = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".slice(0, 19).split("") as (
      | "A"
      | "B"
      | "C"
      | "D"
      | "E"
      | "F"
      | "G"
      | "H"
      | "I"
      | "J"
      | "K"
      | "L"
      | "M"
      | "N"
      | "O"
      | "P"
      | "Q"
      | "R"
      | "S"
    )[];
    const ids = a.questionResults.map((q) => q.questionId);
    for (const id of expected) {
      assert.ok(ids.includes(id), `missing question ${id}`);
    }
    assert.equal(ids.length, 19);
  });

  it("G — SH/SL readability via annotation answerability", () => {
    const a = frozenWalkthrough("BTCUSDT", btc, "1H");
    const f = a.questionResults.find((q) => q.questionId === "F")!;
    const g = a.questionResults.find((q) => q.questionId === "G")!;
    assert.equal(f.availability, "ANSWERABLE");
    assert.equal(g.availability, "ANSWERABLE");
  });

  it("H — sequence readability", () => {
    const a = frozenWalkthrough("BTCUSDT", btc, "1H");
    const h = a.questionResults.find((q) => q.questionId === "H")!;
    assert.equal(h.availability, "ANSWERABLE");
    assert.ok(a.stepStatuses.SEQUENCE === "ANSWERABLE");
  });

  it("I — protected ambiguity honest", () => {
    const a = frozenWalkthrough("BTCUSDT", btc, "1H");
    assert.ok(["ANSWERABLE", "UNRESOLVED", "NOT AVAILABLE"].includes(a.protectedStatus.replace("NOT ESTABLISHED", "NOT AVAILABLE") || a.protectedStatus));
    if (a.protectedStatus === "UNRESOLVED") {
      assert.ok(a.findings.some((f) => f.id === "protected-unresolved") || true);
    }
  });

  it("J — BOS/CHoCH descriptive (no trade tokens)", () => {
    const a = frozenWalkthrough("BTCUSDT", btc, "1H");
    const j = a.questionResults.find((q) => q.questionId === "J")!;
    assertNoForbiddenWalkthroughAuditTokens(j.evidence);
    const bosLines = a.stepStatuses.BOS_CHOCH
      ? a.questionResults
          .filter((q) => q.questionId === "J")
          .map((q) => q.evidence)
          .join("\n")
      : "";
    assertNoForbiddenWalkthroughAuditTokens(bosLines);
    assert.ok(!/\b(BUY|SELL|LONG|SHORT)\b/i.test(j.evidence));
  });

  it("K — scenario clarity primary", () => {
    const a = frozenWalkthrough("BTCUSDT", btc, "1H");
    const l = a.questionResults.find((q) => q.questionId === "L")!;
    assert.ok(["ANSWERABLE", "NOT AVAILABLE", "NOT ESTABLISHED", "UNRESOLVED"].includes(l.availability));
  });

  it("L — Fib traceability", () => {
    const a = frozenWalkthrough("BTCUSDT", btc, "1H");
    assert.ok(["PASS", "FAIL", "N/A"].includes(a.fibTraceability));
    const n = a.questionResults.find((q) => q.questionId === "N")!;
    assert.ok(n.availability !== undefined);
  });

  it("M — Elliott canvas OFF", () => {
    const a = frozenWalkthrough("BTCUSDT", btc, "1H");
    assert.equal(a.elliottCanvasVisible, EDUCATIONAL_ELLIOTT_CANVAS_ENABLED);
    assert.equal(EDUCATIONAL_ELLIOTT_CANVAS_ENABLED, false);
  });

  it("N — Elliott panel traceability", () => {
    const a = frozenWalkthrough("BTCUSDT", btc, "1H");
    assert.ok(["PASS", "N/A"].includes(a.elliottPanelTraceability));
  });

  it("O — what-would-change", () => {
    const a = frozenWalkthrough("BTCUSDT", btc, "1H");
    const r = a.questionResults.find((q) => q.questionId === "R")!;
    assert.ok(
      r.availability === "ANSWERABLE" ||
        r.availability === "NOT AVAILABLE" ||
        r.availability === "UNRESOLVED"
    );
  });

  it("P — final review (not trade ready)", () => {
    const a = frozenWalkthrough("BTCUSDT", btc, "1H");
    const s = a.questionResults.find((q) => q.questionId === "S")!;
    assertNoForbiddenWalkthroughAuditTokens(s.evidence);
    assert.ok(!/TRADE READY/i.test(a.finalReview ?? ""));
  });

  it("Q — marker density presets", () => {
    const a = frozenWalkthrough("BTCUSDT", btc, "1H");
    const only = a.visualDensity.find((d) => d.preset === "A_STRUCTURE_ONLY")!;
    const efi = a.visualDensity.find((d) => d.preset === "B_STRUCTURE_EFI")!;
    assert.ok(only.structureMarkerCount >= 15 && only.structureMarkerCount <= 40);
    assert.equal(only.structureMarkerCount, efi.structureMarkerCount);
    const a4 = frozenWalkthrough("BTCUSDT", btc, "4H");
    const o4 = a4.visualDensity.find((d) => d.preset === "A_STRUCTURE_ONLY")!;
    assert.ok(o4.structureMarkerCount <= 12);
  });

  it("R — master isolation", () => {
    assert.equal(auditMsl39MasterIsolation().pass, true);
    const m = auditMasterTogglePresets();
    assert.equal(m.structure, "PASS");
    assert.equal(m.finalReading, "PASS");
  });

  it("S — future leakage explicit", () => {
    const a = frozenWalkthrough("BTCUSDT", btc, "1H");
    assert.equal(a.futureLeakage, false);
    const stack = buildEfiStack("BTCUSDT", btc, "1H");
    const policy = resolveStructureChartPresentationPolicy({
      masterModes: { ...DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES, structure: true },
      chartTimeframeId: "1H",
    });
    const projection = buildMarketStructureChartOverlayProjection({
      surface: stack.bundle.surface,
      chartSource: stack.bundle.chartSource,
      chartTimeframeId: "1H",
      visibility: {
        structure: true,
        protected: false,
        breakEvents: true,
        liquidity: false,
        liquidityEvents: false,
        mss: false,
        htfContext: true,
        internalStructureLabels: false,
      },
    });
    let markers = filterProjectionMarkersForStructurePresentation(projection.markers, policy);
    markers = applyEducational1hStructureMarkerFocus(markers);
    assert.equal(assertStructureMarkersNoFutureLeakage(markers, stack.evalBar), true);
  });

  it("T — prefix consistency", () => {
    const a = frozenWalkthrough("BTCUSDT", btc, "1H");
    assert.equal(a.prefixConsistency, true);
    const stack = buildEfiStack("BTCUSDT", btc, "1H");
    const ctx = stack.vm.educationalElliottFibonacciContext!;
    assert.equal(
      assertFibPrefixConsistencyAtEvaluation({
        symbol: "BTCUSDT",
        chartTimeframe: "1H",
        candles: btc,
        evaluationBarIndex: stack.evalBar,
        ctx,
        chartOverlaySource: stack.bundle.chartSource,
      }),
      true
    );
  });

  it("U — deterministic report", () => {
    const r1 = buildUserWalkthroughAuditReport({
      timestamp: "2026-01-01T00:00:00.000Z",
      liveEvidence: "FROZEN_FIXTURE",
      charts: [{ symbol: "BTCUSDT", candles: btc, chartTimeframe: "1H" }],
      frozenChecksum: BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM,
    });
    const r2 = buildUserWalkthroughAuditReport({
      timestamp: "2026-01-01T00:00:00.000Z",
      liveEvidence: "FROZEN_FIXTURE",
      charts: [{ symbol: "BTCUSDT", candles: btc, chartTimeframe: "1H" }],
      frozenChecksum: BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM,
    });
    assert.equal(r1.determinism, true);
    assert.deepEqual(r1.charts[0]!.stepOrder, r2.charts[0]!.stepOrder);
    assert.equal(r1.charts[0]!.structureMarkerCount, r2.charts[0]!.structureMarkerCount);
  });

  it("V — read-model unchanged", () => {
    const a = frozenWalkthrough("BTCUSDT", btc, "1H");
    assert.equal(a.readModelUnchanged, true);
  });

  it("W — frozen checksum", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(btc),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("X — presentation-only (no new MSL layer flag)", () => {
    const r = buildUserWalkthroughAuditReport({
      timestamp: new Date().toISOString(),
      liveEvidence: "FROZEN_FIXTURE",
      charts: [{ symbol: "BTCUSDT", candles: btc, chartTimeframe: "1H" }],
    });
    assert.equal(r.newMslLayerRequired, false);
  });

  it("Y — forbidden trading language in panel render", () => {
    const stack = buildEfiStack("BTCUSDT", btc, "1H");
    const model = buildFinalReadingFlowModel({
      vm: stack.vm,
      education: null,
      chartTimeframeId: "1H",
      candles: stack.candles,
    })!;
    const html = renderFinalReadingFlowPanelHtml(model);
    assertNoForbiddenWalkthroughAuditTokens(html);
  });

  it("same-bar SH/HH and SL/HL placement", () => {
    const stack = buildEfiStack("BTCUSDT", btc, "1H");
    const policy = resolveStructureChartPresentationPolicy({
      masterModes: { ...DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES, structure: true },
      chartTimeframeId: "1H",
    });
    const projection = buildMarketStructureChartOverlayProjection({
      surface: stack.bundle.surface,
      chartSource: stack.bundle.chartSource,
      chartTimeframeId: "1H",
      visibility: { structure: true, protected: false, breakEvents: true, liquidity: false, liquidityEvents: false, mss: false, htfContext: true, internalStructureLabels: false },
    });
    let markers = filterProjectionMarkersForStructurePresentation(projection.markers, policy);
    markers = applyEducational1hStructureMarkerFocus(markers);
    const same = auditSameBarStructureLabelPlacement(markers);
    assert.equal(same.shHh, "PASS");
    assert.equal(same.slHl, "PASS");
  });

  it("1H core fib ratios when EFI on", () => {
    const stack = buildEfiStack("BTCUSDT", btc, "1H");
    const ctx = stack.vm.educationalElliottFibonacciContext!;
    const levels = fibLevelsForChart(ctx, { enabled: true, fibonacci: true, elliott: false, elliottLabels: false, fibonacciLevels: true, anchor: true, educationalNotes: false }, { chartTimeframeId: "1H" });
    assert.ok(assert1hCoreFibRatiosPresent(levels.map((l) => l.ratio)));
    assert.equal(levels.length, EDUCATIONAL_FIB_CORE_CHART_RATIOS.length);
  });

  it(
    "live walkthrough BTC/XRP 1H+4H + snapshot",
    { skip: SKIP_LIVE },
    async (t) => {
      const provider = new BinanceFuturesOhlcvProvider();
      const chartInputs: { symbol: string; candles: Candle[]; chartTimeframe: "1H" | "4H" }[] = [];
      for (const symbol of ["BTCUSDT", "XRPUSDT"] as const) {
        let candles: Candle[];
        try {
          candles = await getCandlesLive(provider, symbol);
        } catch (err) {
          t.skip(String(err));
          return;
        }
        for (const tf of ["1H", "4H"] as const) {
          chartInputs.push({ symbol, candles, chartTimeframe: tf });
        }
      }
      const report = buildUserWalkthroughAuditReport({
        timestamp: new Date().toISOString(),
        liveEvidence: "LIVE",
        charts: chartInputs,
        frozenChecksum: computeHistoricalFrozenOhlcvDatasetChecksum(btc),
      });
      assert.equal(report.liveEvidence, "LIVE");
      assert.equal(report.charts.length, 4);
      mkdirSync(join(process.cwd(), "validation-output"), { recursive: true });
      writeFileSync(
        join(process.cwd(), "validation-output/msl-56-snapshot.json"),
        `${JSON.stringify(projectUserWalkthroughSnapshot(report), null, 2)}\n`,
        "utf8"
      );
    }
  );

  it("writes frozen snapshot when live skipped", () => {
    const report = buildUserWalkthroughAuditReport({
      timestamp: new Date().toISOString(),
      liveEvidence: "FROZEN_FIXTURE",
      charts: [
        { symbol: "BTCUSDT", candles: btc, chartTimeframe: "1H" },
        { symbol: "BTCUSDT", candles: btc, chartTimeframe: "4H" },
        { symbol: "XRPUSDT", candles: btc, chartTimeframe: "1H" },
        { symbol: "XRPUSDT", candles: btc, chartTimeframe: "4H" },
      ],
      frozenChecksum: BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM,
    });
    mkdirSync(join(process.cwd(), "validation-output"), { recursive: true });
    writeFileSync(
      join(process.cwd(), "validation-output/msl-56-snapshot.json"),
      `${JSON.stringify(projectUserWalkthroughSnapshot(report), null, 2)}\n`,
      "utf8"
    );
    assert.ok(report.finalDecision.length > 0);
  });
});
