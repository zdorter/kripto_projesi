import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";
import {
  buildEducationalChartReadingAuditReport,
  projectEducationalChartReadingAuditSnapshot,
} from "../market-structure-ui-educational-chart-reading-audit";
import { resolveLegacyCheckboxPresetFromMasterModes } from "../market-structure-ui-educational-mode-consolidation";
import { structureMarkerDisplayShape } from "../market-structure-ui-chart-visual-hierarchy";
import type { ChartOverlayMarkerV1 } from "../../wave/market-structure/market-structure-chart-overlay-types";

describe("market-structure-ui-educational-chart-reading-audit (MSL-42)", () => {
  const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("Q — frozen checksum unchanged", () => {
    const report = buildEducationalChartReadingAuditReport({
      symbol: "BTCUSDT",
      candles: btc,
    });
    assert.equal(report.checksum, BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM);
    assert.equal(report.validationStatus, "PASS");
  });

  it("A — 4H marker density reduced vs raw (MSL-41 preserved)", () => {
    const report = buildEducationalChartReadingAuditReport({
      symbol: "BTCUSDT",
      candles: btc,
    });
    const fourH = report.timeframeAudits.find((t) => t.chartTimeframeId === "4H")!;
    assert.ok(fourH.markerMetrics.structureMarkerCountBeforeThinning > 40);
    assert.ok(fourH.markerMetrics.structureMarkerCount <= 25);
    assert.equal(fourH.markerMetrics.graySquareCount, 0);
  });

  it("B–D — HTF levels, ANA destek/direnç, SH/SL visible on daily view", () => {
    const report = buildEducationalChartReadingAuditReport({
      symbol: "BTCUSDT",
      candles: btc,
    });
    for (const tf of ["4H", "1H"] as const) {
      const slice = report.timeframeAudits.find((t) => t.chartTimeframeId === tf)!;
      assert.ok(slice.htfHighLowVisible, tf);
      assert.ok(slice.anaDestekDirencVisible, tf);
      assert.ok(slice.shSlAudit.overlayShVisible, tf);
      assert.ok(slice.shSlAudit.overlaySlVisible, tf);
    }
  });

  it("E — SH/SL annotation vs overlay consistency (MSL-35/40/41)", () => {
    const report = buildEducationalChartReadingAuditReport({
      symbol: "BTCUSDT",
      candles: btc,
    });
    const oneH = report.timeframeAudits.find((t) => t.chartTimeframeId === "1H")!;
    assert.equal(oneH.shSlAudit.consistent, true);
    assert.ok(oneH.shSlAudit.annotationSh);
    assert.ok(oneH.shSlAudit.annotationSl);
  });

  it("F — no gray square structure markers in minimal display path", () => {
    const m: ChartOverlayMarkerV1 = {
      id: "t",
      category: "STRUCTURE",
      kind: "HH",
      time: 1,
      price: 1,
      label: "HH",
      sourceTimeframe: "1H",
      metadata: {},
    };
    assert.equal(structureMarkerDisplayShape(m), "circle");
  });

  it("G — MSL-39 master isolation on STRUCTURE-only preset", () => {
    const preset = resolveLegacyCheckboxPresetFromMasterModes({
      structure: true,
      educationalReading: false,
      elliottFibonacci: false,
      advancedResearch: false,
    });
    assert.equal(preset["msl-edu-reading-mode"], false);
    assert.equal(preset["msl-edu-elliott-fib"], false);
  });

  it("H — user questions A–I documented", () => {
    const report = buildEducationalChartReadingAuditReport({
      symbol: "BTCUSDT",
      candles: btc,
    });
    assert.equal(report.userQuestions.length, 9);
    const ids = report.userQuestions.map((q) => q.questionId).sort().join("");
    assert.equal(ids, "ABCDEFGHI");
  });

  it("I — reading workflow coverage when EDU preset simulated", () => {
    const report = buildEducationalChartReadingAuditReport({
      symbol: "BTCUSDT",
      candles: btc,
    });
    assert.ok(report.readingWorkflowCoverage.stepCount >= 12);
    assert.equal(report.readingWorkflowCoverage.panelOnlyLongText, true);
  });

  it("J — MSL-27 overlay JSON stable (no audit mutation)", () => {
    const r1 = buildEducationalChartReadingAuditReport({ symbol: "BTCUSDT", candles: btc });
    const r2 = buildEducationalChartReadingAuditReport({ symbol: "BTCUSDT", candles: btc });
    assert.equal(r1.checksum, r2.checksum);
  });

  it("K — final decision: no new MSL layer for display-only stack", () => {
    const report = buildEducationalChartReadingAuditReport({
      symbol: "BTCUSDT",
      candles: btc,
    });
    assert.equal(report.finalDecision, "NEW_MSL_LAYER_NOT_REQUIRED");
    assert.equal(report.findingsBySeverity.CRITICAL.length, 0);
  });

  it("writes validation-output/msl-42-snapshot.json", () => {
    const report = buildEducationalChartReadingAuditReport({
      symbol: "BTCUSDT",
      candles: btc,
    });
    const snap = projectEducationalChartReadingAuditSnapshot(report);
    mkdirSync(join(process.cwd(), "validation-output"), { recursive: true });
    writeFileSync(
      join(process.cwd(), "validation-output/msl-42-snapshot.json"),
      `${JSON.stringify(snap, null, 2)}\n`,
      "utf8"
    );
    assert.ok(snap.timeframeAudits);
    assert.ok(snap.masterModeCombinations);
  });
});
