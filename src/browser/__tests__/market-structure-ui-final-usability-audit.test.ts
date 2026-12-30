import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BinanceFuturesOhlcvProvider } from "../../providers/binance-ohlcv";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../../wave/historical-frozen-ohlcv-dataset-hash";
import { EDUCATIONAL_ELLIOTT_CANVAS_ENABLED } from "../market-structure-ui-educational-elliott-fibonacci-context";
import { auditMsl39MasterIsolation } from "../market-structure-ui-educational-fibonacci-visual-validation";
import { EDUCATIONAL_FIB_CORE_CHART_RATIOS } from "../market-structure-ui-educational-fibonacci-visual-simplification-types";
import { EXPECTED_FINAL_READING_STEP_ORDER } from "../market-structure-ui-user-walkthrough-audit";
import {
  auditDuplicateInformation,
  auditMasterToggleRoles,
  auditWhatIfDeterminism,
  buildFinalUsabilityAuditReport,
  projectFinalUsabilitySnapshot,
} from "../market-structure-ui-final-usability-audit";
import { assertNoForbiddenFinalReadingFlowTokens } from "../market-structure-ui-final-reading-flow";
import type { Candle } from "../../wave/types";

const SKIP_LIVE = process.env.MSL57_SKIP_LIVE === "1";

describe("market-structure-ui-final-usability-audit (MSL-57)", () => {
  const btc = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  function frozenReport() {
    return buildFinalUsabilityAuditReport({
      timestamp: new Date().toISOString(),
      liveEvidence: "FROZEN_FIXTURE",
      candlesBySymbol: {
        BTCUSDT: btc,
        ETHUSDT: btc,
        XRPUSDT: btc,
      },
      frozenChecksum: BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM,
    });
  }

  it("A — first glance / journey scores in GOOD or READY band", () => {
    const r = frozenReport();
    assert.ok(r.userJourneyScores.overall >= 75);
    assert.ok(["GOOD", "READY"].includes(r.userJourneyScores.overallBand));
  });

  it("B — 4H readability density LEAN/NORMAL", () => {
    const r = frozenReport();
    const h4 = r.charts.filter((c) => c.timeframe === "4H");
    assert.ok(h4.length >= 3);
    for (const c of h4) {
      assert.ok(c.markerCount <= 15, `${c.symbol} 4H markers ${c.markerCount}`);
      assert.notEqual(c.density, "TOO_DENSE");
    }
  });

  it("C — 1H readability ~26 markers", () => {
    const r = frozenReport();
    const btc1h = r.charts.find((c) => c.symbol === "BTCUSDT" && c.timeframe === "1H")!;
    assert.ok(btc1h.markerCount >= 15 && btc1h.markerCount <= 40);
    assert.notEqual(btc1h.density, "TOO_DENSE");
    assert.equal(btc1h.graySquareCount, 0);
  });

  it("D — density ETH/XRP parity rows present", () => {
    const r = frozenReport();
    assert.equal(r.charts.length, 6);
  });

  it("E — Fib 1H core count when EFI metrics applied", () => {
    const r = frozenReport();
    const btc1h = r.charts.find((c) => c.symbol === "BTCUSDT" && c.timeframe === "1H")!;
    assert.equal(btc1h.fibLineCount, EDUCATIONAL_FIB_CORE_CHART_RATIOS.length);
    assert.equal(r.fibVerdict, "FIBONACCI_PRESENTATION_OK");
  });

  it("F — Elliott canvas OFF", () => {
    assert.equal(EDUCATIONAL_ELLIOTT_CANVAS_ENABLED, false);
    const r = frozenReport();
    assert.equal(r.elliottVerdict, "ELLIOTT_PANEL_READY");
  });

  it("G — Final Reading Flow 14 steps", () => {
    const r = frozenReport();
    const btc1h = r.charts.find((c) => c.symbol === "BTCUSDT" && c.timeframe === "1H")!;
    assert.deepEqual(Object.keys(btc1h.stepAvailability), [...EXPECTED_FINAL_READING_STEP_ORDER]);
  });

  it("H — checkbox / master roles (5 masters, no new checkbox)", () => {
    const roles = auditMasterToggleRoles();
    assert.equal(roles.length, 5);
    assert.ok(roles.every((r) => r.verdict !== "REDUNDANT"));
    assert.ok(roles.every((r) => r.necessary));
  });

  it("I — HTF/LTF separation score", () => {
    const r = frozenReport();
    assert.ok(r.userJourneyScores.htfLtfSeparation >= 8);
  });

  it("J — same-bar readability PASS on BTC 1H", () => {
    const r = frozenReport();
    const btc1h = r.charts.find((c) => c.symbol === "BTCUSDT" && c.timeframe === "1H")!;
    assert.equal(btc1h.sameBarShHh, "PASS");
    assert.equal(btc1h.sameBarSlHl, "PASS");
  });

  it("K — WHAT_IF determinism 20 compose runs", () => {
    const w = auditWhatIfDeterminism({ symbol: "BTCUSDT", candles: btc, chartTimeframe: "1H", runs: 20 });
    assert.equal(w.availabilityStable, true);
    assert.notEqual(w.classification, "AVAILABILITY_UNSTABLE");
    assert.notEqual(w.classification, "READ_MODEL_UNSTABLE");
  });

  it("L — duplicate information audit", () => {
    const d = auditDuplicateInformation();
    assert.ok(d.length >= 6);
    assert.ok(d.some((x) => x.topic === "Elliott" && x.classification === "UNIQUE"));
  });

  it("M — future leakage", () => {
    const r = frozenReport();
    assert.equal(r.futureLeakage, false);
  });

  it("N — readModelUnchanged", () => {
    const r = frozenReport();
    assert.equal(r.readModelUnchanged, true);
  });

  it("O — frozen checksum", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(btc),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
    const r = frozenReport();
    assert.equal(r.frozenChecksumUnchanged, true);
  });

  it("P — master isolation", () => {
    assert.equal(auditMsl39MasterIsolation().pass, true);
  });

  it("Q — regression decision NEW_MSL_LAYER_NOT_REQUIRED", () => {
    const r = frozenReport();
    assert.equal(r.newMslLayerRequired, false);
    assert.equal(r.also, "NEW_MSL_LAYER_NOT_REQUIRED");
    assert.equal(r.finalDecision, "FINAL_UI_READY");
  });

  it("forbidden tokens absent in master toggle copy", () => {
    const roles = auditMasterToggleRoles();
    for (const row of roles) {
      assertNoForbiddenFinalReadingFlowTokens(`${row.label} ${row.shows} ${row.whenToUse}`);
    }
  });

  it("writes frozen msl-57 snapshot", () => {
    const r = frozenReport();
    mkdirSync(join(process.cwd(), "validation-output"), { recursive: true });
    writeFileSync(
      join(process.cwd(), "validation-output/msl-57-snapshot.json"),
      `${JSON.stringify(projectFinalUsabilitySnapshot(r), null, 2)}\n`,
      "utf8"
    );
  });

  it(
    "live BTC candles optional snapshot",
    { skip: SKIP_LIVE },
    async (t) => {
      const provider = new BinanceFuturesOhlcvProvider();
      let candles: Candle[];
      try {
        candles = await provider.getCandles("BTCUSDT", "1h", 500);
      } catch (err) {
        t.skip(String(err));
        return;
      }
      const r = buildFinalUsabilityAuditReport({
        timestamp: new Date().toISOString(),
        liveEvidence: "LIVE",
        candlesBySymbol: { BTCUSDT: candles, ETHUSDT: candles, XRPUSDT: candles },
      });
      assert.equal(r.liveEvidence, "LIVE");
    }
  );
});
