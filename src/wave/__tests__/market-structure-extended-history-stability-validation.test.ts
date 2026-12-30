import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildMarketStructureExtendedHistoryStabilityValidationReport,
  BINANCE_FUTURES_KLINES_MAX_LIMIT,
} from "../market-structure/market-structure-extended-history-stability-validation";
import {
  MARKET_STRUCTURE_EXTENDED_HISTORY_STABILITY_VALIDATION_RULE_ID,
  MARKET_STRUCTURE_EXTENDED_HISTORY_STABILITY_VALIDATION_SCHEMA_VERSION,
  MSL29_FROZEN_EVALUATION_BAR_INDEX,
} from "../market-structure/market-structure-extended-history-stability-validation-types";
import {
  assertNoForbiddenExtendedHistoryStabilityValidationKeys,
  assertNoForbiddenExtendedHistoryStabilityValidationTokens,
} from "../market-structure/market-structure-extended-history-stability-validation-forbidden";
import { LIVE_UI_BINANCE_1H_LIMIT } from "../market-structure/market-structure-4h-parity-validation";
import {
  loadBtcusdt1hResearchFrozenDatasetV1,
  loadBtcusdt4hNativeResearchFrozenDatasetV1,
} from "../historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../historical-frozen-ohlcv-dataset-hash";
import { loadHistoricalResearchDatasetFromSymbol } from "../msl-historical-evidence/msl-historical-research-pipeline-dataset";
import { deriveHtfCandlesFromLtf } from "../market-structure/market-structure-htf-derivation";
import { utc4hBucketOpen } from "../market-structure/native-htf-parity";

const E = MSL29_FROZEN_EVALUATION_BAR_INDEX;

function withoutTiming(
  r: ReturnType<typeof buildMarketStructureExtendedHistoryStabilityValidationReport>
) {
  const clone = structuredClone(r);
  delete (clone as { performanceMs?: unknown }).performanceMs;
  for (const snap of clone.msl29FixedEvaluation.snapshots) {
    delete (snap as { buildDurationMs?: unknown }).buildDurationMs;
  }
  for (const snap of clone.liveTailEvaluation.snapshots) {
    delete (snap as { buildDurationMs?: unknown }).buildDurationMs;
  }
  return clone;
}

function btcReport() {
  const ltf = loadBtcusdt1hResearchFrozenDatasetV1().candles;
  const native4h = loadBtcusdt4hNativeResearchFrozenDatasetV1().candles;
  return buildMarketStructureExtendedHistoryStabilityValidationReport({
    symbol: "BTCUSDT",
    ltfCandles: ltf,
    native4hCandles: native4h,
    msl29EvaluationBarIndex: E,
  });
}

function xrpReport() {
  const ds = loadHistoricalResearchDatasetFromSymbol("XRPUSDT");
  return buildMarketStructureExtendedHistoryStabilityValidationReport({
    symbol: "XRPUSDT",
    ltfCandles: ds.candles,
    msl29EvaluationBarIndex: E,
  });
}

describe("market-structure-extended-history-stability-validation (MSL-30)", () => {
  const ltf = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("schema + ruleId + determinism (BTC)", () => {
    const a = btcReport();
    assert.equal(
      a.schemaVersion,
      MARKET_STRUCTURE_EXTENDED_HISTORY_STABILITY_VALIDATION_SCHEMA_VERSION
    );
    assert.equal(a.ruleId, MARKET_STRUCTURE_EXTENDED_HISTORY_STABILITY_VALIDATION_RULE_ID);
    assert.deepEqual(withoutTiming(a), withoutTiming(btcReport()));
  });

  it("frozen BTC 1H checksum unchanged", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(ltf),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("production default remains 500; Binance max 1000 documented", () => {
    const r = btcReport();
    assert.equal(r.productionDefaultLimit, LIVE_UI_BINANCE_1H_LIMIT);
    assert.equal(r.productionDefaultLimit, 500);
    assert.equal(r.binanceApiMaxKlineLimit, BINANCE_FUTURES_KLINES_MAX_LIMIT);
    assert.equal(BINANCE_FUTURES_KLINES_MAX_LIMIT, 1000);
    assert.ok(r.limitations.some((n) => n.includes("Pagination")));
  });

  it("1H → 4H aggregation self-check + UTC boundaries", () => {
    const r = btcReport();
    assert.equal(r.aggregationSelfCheckPassed, true);
    const derived = deriveHtfCandlesFromLtf({
      ltfCandles: ltf.slice(0, 1000),
      ltfTimeframeId: "1H",
      htfTimeframeId: "4H",
    });
    for (const c of derived.candles) {
      assert.equal(utc4hBucketOpen(c.time), c.time);
    }
  });

  it("250/500/750/1000 snapshots for live tail and MSL-29 fixed E", () => {
    const r = btcReport();
    assert.equal(r.msl29FixedEvaluation.evaluationBarIndex, E);
    assert.equal(r.msl29FixedEvaluation.snapshots.length, 4);
    assert.equal(r.liveTailEvaluation.snapshots.length, 4);
    for (const snap of r.liveTailEvaluation.snapshots) {
      assert.ok([250, 500, 750, 1000].includes(snap.simulatedFetchLimit));
      assert.ok(snap.derived4hBarCount > 0);
      assert.ok(snap.htfHighSourceKind === "PROTECTED_LEVEL" || snap.htfHighSourceKind === "CONFIRMED_SPINE" || snap.htfHighSourceKind === "NOT_ESTABLISHED");
    }
  });

  it("MSL-29 fixed E: 750/1000 cap at same effective bars as 500", () => {
    const r = btcReport();
    const s500 = r.msl29FixedEvaluation.snapshots.find((s) => s.simulatedFetchLimit === 500)!;
    const s750 = r.msl29FixedEvaluation.snapshots.find((s) => s.simulatedFetchLimit === 750)!;
    const s1000 = r.msl29FixedEvaluation.snapshots.find((s) => s.simulatedFetchLimit === 1000)!;
    assert.equal(s500.effective1hBars, E + 1);
    assert.equal(s750.effective1hBars, E + 1);
    assert.equal(s1000.effective1hBars, E + 1);
    assert.deepEqual(s500.latestSh, s1000.latestSh);
  });

  it("live tail: 1000 window has more 1H bars than 500 when dataset allows", () => {
    const r = btcReport();
    const tail500 = r.liveTailEvaluation.snapshots.find((s) => s.simulatedFetchLimit === 500)!;
    const tail1000 = r.liveTailEvaluation.snapshots.find((s) => s.simulatedFetchLimit === 1000)!;
    assert.equal(tail500.effective1hBars, 500);
    assert.equal(tail1000.effective1hBars, 1000);
    assert.ok(tail1000.derived4hBarCount >= tail500.derived4hBarCount);
  });

  it("historyStability steps between consecutive limits", () => {
    const r = btcReport();
    const steps = r.liveTailEvaluation.historyStability;
    assert.equal(steps.length, 3);
    for (const step of steps) {
      assert.ok(["SAME", "CHANGED"].includes(step.latestSh));
      assert.ok(["SAME", "CHANGED"].includes(step.htfHigh));
    }
  });

  it("prefix invariance at MSL-29 fixed E", () => {
    const r = btcReport();
    assert.equal(r.prefixInvarianceAtMsl29FixedE, true);
  });

  it("future bars after evaluation do not change live-tail structure at frozen global end", () => {
    const r = btcReport();
    assert.equal(r.futureBarsDoNotAffectMsl29FixedE, true);
  });

  it("MSL-27 and MSL-28 fields present on snapshots", () => {
    const snap = btcReport().liveTailEvaluation.snapshots.find((s) => s.simulatedFetchLimit === 500)!;
    assert.ok(snap.msl27Levels.some((l) => l.kind === "MAJOR_SUPPORT" || l.kind === "HTF_HIGH"));
    assert.ok(snap.msl28FibRetracementCount >= 0);
    assert.ok(snap.msl28ElliottPrimaryWaveCount >= 0);
  });

  it("native vs derived HTF flag when native 4H supplied", () => {
    const r = btcReport();
    assert.equal(typeof r.nativeVsDerivedHtfDiffers, "boolean");
    assert.ok(r.htfDifferenceAttribution.notes.length > 0);
  });

  it("production recommendation is A–E enum", () => {
    const r = btcReport();
    assert.ok(
      ["A_KEEP_500", "B_PREFER_750", "C_PREFER_1000", "D_NEED_MORE_THAN_1000", "E_NATIVE_4H_INSTEAD"].includes(
        r.productionRecommendation
      )
    );
    assert.ok(r.productionRecommendationRationale.length > 0);
  });

  it("forbidden trading vocabulary", () => {
    const r = btcReport();
    assert.doesNotThrow(() => assertNoForbiddenExtendedHistoryStabilityValidationKeys(r));
    assert.doesNotThrow(() =>
      assertNoForbiddenExtendedHistoryStabilityValidationTokens(JSON.stringify(r))
    );
  });

  it("research module — no fetch / scanner / trade engine", () => {
    const src = readFileSync(
      join(
        process.cwd(),
        "src/wave/market-structure/market-structure-extended-history-stability-validation.ts"
      ),
      "utf8"
    );
    assert.ok(!src.includes("fetch("));
    assert.ok(!src.includes("production-wave-scanner"));
    assert.ok(!src.includes("trade-evaluation"));
  });

  it("XRPUSDT independent report", () => {
    const r = xrpReport();
    assert.equal(r.symbol, "XRPUSDT");
    assert.equal(r.liveTailEvaluation.snapshots.length, 4);
    assert.deepEqual(withoutTiming(r), withoutTiming(xrpReport()));
  });

  it("performance metrics recorded", () => {
    const r = btcReport();
    assert.ok(r.performanceMs.totalReportBuildMs >= 0);
    assert.ok(r.performanceMs.perLimitBuildMs.length >= 8);
  });
});
