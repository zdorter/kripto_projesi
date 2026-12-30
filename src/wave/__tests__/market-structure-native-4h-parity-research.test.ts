import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildMarketStructureNative4hParityResearchReport } from "../market-structure/market-structure-native-4h-parity-research";
import {
  MARKET_STRUCTURE_NATIVE_4H_PARITY_RESEARCH_RULE_ID,
  MARKET_STRUCTURE_NATIVE_4H_PARITY_RESEARCH_SCHEMA_VERSION,
} from "../market-structure/market-structure-native-4h-parity-research-types";
import {
  assertNoForbiddenNative4hParityResearchKeys,
  assertNoForbiddenNative4hParityResearchTokens,
} from "../market-structure/market-structure-native-4h-parity-research-forbidden";
import {
  loadBtcusdt1hResearchFrozenDatasetV1,
  loadBtcusdt4hNativeResearchFrozenDatasetV1,
} from "../historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../historical-frozen-ohlcv-dataset-hash";
import { loadHistoricalResearchDatasetFromSymbol } from "../msl-historical-evidence/msl-historical-research-pipeline-dataset";
import { BINANCE_FUTURES_INTERVALS } from "../../providers/binance-ohlcv";

function btcReport() {
  return buildMarketStructureNative4hParityResearchReport({
    symbol: "BTCUSDT",
    ltfCandles: loadBtcusdt1hResearchFrozenDatasetV1().candles,
    native4hCandles: loadBtcusdt4hNativeResearchFrozenDatasetV1().candles,
    dataSource: "FROZEN_FIXTURE",
  });
}

describe("market-structure-native-4h-parity-research (MSL-32)", () => {
  it("schema + determinism (BTC)", () => {
    const a = btcReport();
    assert.equal(a.schemaVersion, MARKET_STRUCTURE_NATIVE_4H_PARITY_RESEARCH_SCHEMA_VERSION);
    assert.equal(a.ruleId, MARKET_STRUCTURE_NATIVE_4H_PARITY_RESEARCH_RULE_ID);
    assert.deepEqual(a.evaluationPoints.length, btcReport().evaluationPoints.length);
  });

  it("frozen BTC 1H checksum unchanged", () => {
    const ltf = loadBtcusdt1hResearchFrozenDatasetV1().candles;
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(ltf),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("native 4h fetch audit — provider supports 4h, no pagination", () => {
    const audit = btcReport().native4hFetchAudit;
    assert.equal(BINANCE_FUTURES_INTERVALS.has("4h"), true);
    assert.equal(audit.providerSupportsInterval4h, true);
    assert.equal(audit.paginationInProvider, false);
    assert.equal(audit.productionHtfTrack, "DERIVED_1H_4H");
  });

  it("five evaluation points with same timestamp across derived/native", () => {
    const r = btcReport();
    assert.equal(r.evaluationPoints.length, 5);
    for (const ep of r.evaluationPoints) {
      assert.equal(ep.alignment.htfEvalResolutionOk, true);
      assert.ok(ep.ohlcParity);
      assert.ok(ep.historySlices.length >= 3);
      for (const h of ep.historySlices) {
        assert.equal(h.alignment.evaluationTimestamp, ep.evaluationTimestamp);
      }
    }
  });

  it("latest SH/SL and HTF comparison rows present", () => {
    const ep = btcReport().evaluationPoints[0]!;
    assert.ok(ep.latestStructureComparison.some((r) => r.field === "latestSh"));
    assert.ok(["SAME", "DIFFERENT", "NOT_ESTABLISHED"].includes(ep.htfLevelParity.htfHighPrice));
  });

  it("prefix invariance and future leakage", () => {
    for (const ep of btcReport().evaluationPoints) {
      assert.equal(ep.prefixInvariancePassed, true);
      assert.equal(ep.futureLeakageTestPassed, true);
    }
  });

  it("root causes and MSL-27/28 impact sections", () => {
    const ep = btcReport().evaluationPoints[0]!;
    assert.ok(ep.rootCauses.length > 0);
    assert.ok(ep.msl27Impact.length > 0);
    assert.ok(ep.msl28Impact.note.includes("LTF"));
  });

  it("tradingView NOT_COMPARED", () => {
    assert.equal(btcReport().tradingViewComparison, "NOT_COMPARED");
  });

  it("production recommendation enum + production limit unchanged", () => {
    const r = btcReport();
    assert.ok(
      [
        "KEEP_DERIVED_4H",
        "NATIVE_4H_RECOMMENDED_FOR_HTF",
        "HYBRID_RESEARCH_ONLY",
        "INSUFFICIENT_EVIDENCE",
      ].includes(r.productionRecommendation)
    );
    const ui = readFileSync(join(process.cwd(), "src/browser/market-structure-ui-app.ts"), "utf8");
    assert.ok(ui.includes("BINANCE_LIMIT = 500"));
    assert.ok(ui.includes("DERIVED_1H_4H"));
  });

  it("forbidden trade tokens", () => {
    const r = btcReport();
    assert.doesNotThrow(() => assertNoForbiddenNative4hParityResearchKeys(r));
    assert.doesNotThrow(() => assertNoForbiddenNative4hParityResearchTokens(JSON.stringify(r)));
  });

  it("research module — no fetch in wave file", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-native-4h-parity-research.ts"),
      "utf8"
    );
    assert.ok(!src.includes("fetch("));
  });

  it("XRP without native fixture — insufficient evidence", () => {
    const r = buildMarketStructureNative4hParityResearchReport({
      symbol: "XRPUSDT",
      ltfCandles: loadHistoricalResearchDatasetFromSymbol("XRPUSDT").candles,
      dataSource: "FROZEN_FIXTURE",
    });
    assert.equal(r.symbol, "XRPUSDT");
    assert.equal(r.productionRecommendation, "INSUFFICIENT_EVIDENCE");
    assert.ok(r.unresolved.includes("NATIVE_4H_INPUT_NOT_PROVIDED"));
  });
});
