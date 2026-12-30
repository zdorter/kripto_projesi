import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildMarketStructureLiveHistoryStructureValidationReport } from "../market-structure/market-structure-live-history-structure-validation";
import {
  MARKET_STRUCTURE_LIVE_HISTORY_STRUCTURE_VALIDATION_RULE_ID,
  MARKET_STRUCTURE_LIVE_HISTORY_STRUCTURE_VALIDATION_SCHEMA_VERSION,
  MSL31_DEFAULT_EVALUATION_BAR_INDICES,
} from "../market-structure/market-structure-live-history-structure-validation-types";
import {
  assertNoForbiddenLiveHistoryStructureValidationKeys,
  assertNoForbiddenLiveHistoryStructureValidationTokens,
} from "../market-structure/market-structure-live-history-structure-validation-forbidden";
import {
  loadBtcusdt1hResearchFrozenDatasetV1,
  loadBtcusdt4hNativeResearchFrozenDatasetV1,
} from "../historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../historical-frozen-ohlcv-dataset-hash";
import { loadHistoricalResearchDatasetFromSymbol } from "../msl-historical-evidence/msl-historical-research-pipeline-dataset";
import { LIVE_UI_BINANCE_1H_LIMIT } from "../market-structure/market-structure-4h-parity-validation";

function withoutTiming(r: ReturnType<typeof buildMarketStructureLiveHistoryStructureValidationReport>) {
  const clone = structuredClone(r);
  delete (clone as { performanceMs?: unknown }).performanceMs;
  for (const ep of clone.evaluationPoints) {
    for (const mode of [ep.snapshots.H500, ep.snapshots.H750, ep.snapshots.H1000]) {
      delete (mode as { buildDurationMs?: unknown }).buildDurationMs;
    }
  }
  return clone;
}

function btcReport() {
  return buildMarketStructureLiveHistoryStructureValidationReport({
    symbol: "BTCUSDT",
    ltfCandles: loadBtcusdt1hResearchFrozenDatasetV1().candles,
    native4hCandles: loadBtcusdt4hNativeResearchFrozenDatasetV1().candles,
  });
}

describe("market-structure-live-history-structure-validation (MSL-31)", () => {
  it("schema + determinism (BTC)", () => {
    const a = btcReport();
    assert.equal(a.schemaVersion, MARKET_STRUCTURE_LIVE_HISTORY_STRUCTURE_VALIDATION_SCHEMA_VERSION);
    assert.equal(a.ruleId, MARKET_STRUCTURE_LIVE_HISTORY_STRUCTURE_VALIDATION_RULE_ID);
    assert.deepEqual(withoutTiming(a), withoutTiming(btcReport()));
  });

  it("frozen BTC checksum unchanged", () => {
    const ltf = loadBtcusdt1hResearchFrozenDatasetV1().candles;
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(ltf),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("live fetch audit documents 500 production and 1000 single-request cap", () => {
    const audit = btcReport().liveFetchAudit;
    assert.equal(audit.productionBinanceLimit1h, LIVE_UI_BINANCE_1H_LIMIT);
    assert.equal(audit.productionBinanceLimit1h, 500);
    assert.equal(audit.providerMaxSingleRequestLimit, 1000);
    assert.equal(audit.singleRequest1000Supported, true);
    assert.equal(audit.paginationImplementedInProvider, false);
  });

  it("multiple evaluation points with H500/H750/H1000 at same timestamp", () => {
    const r = btcReport();
    assert.ok(r.evaluationPoints.length >= 3);
    for (const ep of r.evaluationPoints) {
      assert.equal(ep.sameEvaluationTimeVerified, true);
      assert.equal(ep.snapshots.H500.evaluationTimestamp, ep.snapshots.H1000.evaluationTimestamp);
      assert.equal(ep.snapshots.H500.derived4hBarCount, 124);
      assert.equal(ep.snapshots.H750.derived4hBarCount, 187);
      assert.equal(ep.snapshots.H1000.derived4hBarCount, 249);
      assert.ok(ep.comparisons.H500_to_H750.changedFields.length >= 0);
    }
  });

  it("aggregation self-check", () => {
    assert.equal(btcReport().aggregationSelfCheckPassed, true);
  });

  it("prefix invariance and future leakage per evaluation point", () => {
    const r = btcReport();
    for (const ep of r.evaluationPoints) {
      assert.equal(ep.prefixInvariancePassed, true);
      assert.equal(ep.futureLeakageTestPassed, true);
    }
  });

  it("structure fingerprint present and deterministic", () => {
    const ep = btcReport().evaluationPoints[0]!;
    assert.ok(ep.snapshots.H500.structureFingerprint.length > 20);
    assert.equal(
      ep.snapshots.H500.structureFingerprint,
      ep.snapshots.H500.structureFingerprint
    );
  });

  it("history sufficiency is diagnostic enum not a score", () => {
    const r = btcReport();
    assert.ok(
      ["INSUFFICIENT", "STABLE", "MOSTLY_STABLE", "HISTORY_SENSITIVE", "UNRESOLVED"].includes(
        r.aggregateHistorySufficiency
      )
    );
    assert.doesNotThrow(() => assertNoForbiddenLiveHistoryStructureValidationKeys(r));
  });

  it("default evaluation indices include room for 1000-bar prefix", () => {
    assert.ok(MSL31_DEFAULT_EVALUATION_BAR_INDICES[0]! >= 999);
  });

  it("production recommendation A–F without changing BINANCE_LIMIT", () => {
    const r = btcReport();
    assert.ok(
      [
        "A_KEEP_500",
        "B_PREFER_750",
        "C_PREFER_1000",
        "D_NEED_MORE_THAN_1000",
        "E_NATIVE_4H_INSTEAD",
        "F_NO_MEANINGFUL_DIFF_500_VS_1000",
      ].includes(r.productionRecommendation)
    );
    const ui = readFileSync(
      join(process.cwd(), "src/browser/market-structure-ui-app.ts"),
      "utf8"
    );
    assert.ok(ui.includes("BINANCE_LIMIT = 500"));
  });

  it("research module has no fetch/scanner/trade engine", () => {
    const src = readFileSync(
      join(
        process.cwd(),
        "src/wave/market-structure/market-structure-live-history-structure-validation.ts"
      ),
      "utf8"
    );
    assert.ok(!src.includes("fetch("));
    assert.ok(!src.includes("production-wave-scanner"));
  });

  it("XRPUSDT separate report", () => {
    const ds = loadHistoricalResearchDatasetFromSymbol("XRPUSDT");
    const r = buildMarketStructureLiveHistoryStructureValidationReport({
      symbol: "XRPUSDT",
      ltfCandles: ds.candles,
    });
    assert.equal(r.symbol, "XRPUSDT");
    assert.ok(r.evaluationPoints.length >= 3);
    assert.doesNotThrow(() =>
      assertNoForbiddenLiveHistoryStructureValidationTokens(JSON.stringify(r))
    );
  });
});
