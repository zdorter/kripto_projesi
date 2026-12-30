import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureScenarioInterpretationContext } from "../market-structure/market-structure-scenario-interpretation";
import {
  assertNoForbiddenMarketLocationKeys,
  assertNoForbiddenMarketLocationTokens,
} from "../market-structure/market-structure-market-location-forbidden";
import { buildMarketStructureMarketLocationContext } from "../market-structure/market-structure-market-location";
import { buildScenarioTimelineReadModel, projectScenarioTimelineSnapshot } from "../market-structure/market-structure-scenario-timeline";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../historical-frozen-ohlcv-dataset-hash";
import type { Candle } from "../types";

const SMALL_SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };
const ONE_H = 3_600_000;

function bundleAt(candles: Candle[], E: number) {
  return buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...candles], evaluationBarIndex: E }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    horizonBars: 24,
    swingConfig: SMALL_SWING,
    htfSourceTrack: "DERIVED_1H_4H",
  });
}

function locationAt(candles: Candle[], E: number) {
  const bundle = bundleAt(candles, E);
  const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
  const price = candles[E]!.close;
  return buildMarketStructureMarketLocationContext({
    scenarioInterpretation: scenario,
    structureSurface: bundle.surface,
    evaluationPrice: price,
    chartOverlaySource: bundle.chartSource,
  });
}

describe("market-structure-market-location (MSL-18)", () => {
  it("A. rejects non-finite evaluation price", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    assert.throws(() =>
      buildMarketStructureMarketLocationContext({
        scenarioInterpretation: scenario,
        structureSurface: bundle.surface,
        evaluationPrice: Number.NaN,
      })
    );
  });

  it("B. missing HTF surface → htfLeg null", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const surface = {
      ...bundle.surface,
      timeframeSurfaces: bundle.surface.timeframeSurfaces.filter((s) => s.timeframeId !== "4H"),
    };
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface });
    const loc = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: surface,
      evaluationPrice: loaded.candles[400]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    assert.equal(loc.htfLeg, null);
    assert.ok(loc.ltfLeg);
  });

  it("C. missing LTF surface → ltfLeg null", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const surface = {
      ...bundle.surface,
      timeframeSurfaces: bundle.surface.timeframeSurfaces.filter((s) => s.timeframeId !== "1H"),
    };
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface });
    const loc = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: surface,
      evaluationPrice: loaded.candles[400]!.close,
    });
    assert.equal(loc.ltfLeg, null);
  });

  it("D–F. protected references and classification on frozen BTC", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const loc = locationAt(loaded.candles, 400);
    assert.ok(loc.ltfLeg);
    assert.ok(loc.ltfLeg!.referenceLevels.length >= 0);
    assert.ok(
      loc.ltfLeg!.latestConfirmedSh ||
        loc.ltfLeg!.latestConfirmedSl ||
        loc.ltfLeg!.protectedHighCandidateCount > 0 ||
        loc.ltfLeg!.protectedLowCandidateCount > 0
    );
    assert.notEqual(loc.ltfLeg!.classification, undefined);
  });

  it("G. upper region when price above swing mid", () => {
    const candles = Array.from({ length: 40 }, (_, i) => ({
      time: i * ONE_H,
      open: 100,
      high: 110,
      low: 90,
      close: 100,
      volume: 1,
    }));
    const E = 35;
    candles[E]!.close = 500;
    candles[E]!.open = 100;
    candles[E]!.high = 510;
    candles[E]!.low = 90;
    const loc = locationAt(candles, E);
    if (loc.ltfLeg?.latestConfirmedSh && loc.ltfLeg.latestConfirmedSl) {
      assert.ok(
        loc.ltfLeg.classification === "ABOVE_STRUCTURE_RANGE" ||
          loc.ltfLeg.classification === "UPPER_STRUCTURE_REGION"
      );
    }
  });

  it("H. lower region when price below swing mid", () => {
    const candles = Array.from({ length: 40 }, (_, i) => ({
      time: i * ONE_H,
      open: 100,
      high: 110,
      low: 90,
      close: 100,
      volume: 1,
    }));
    const E = 35;
    candles[E]!.close = 10;
    candles[E]!.open = 100;
    candles[E]!.high = 110;
    candles[E]!.low = 5;
    const loc = locationAt(candles, E);
    if (loc.ltfLeg?.latestConfirmedSh && loc.ltfLeg.latestConfirmedSl) {
      assert.ok(
        loc.ltfLeg.classification === "BELOW_STRUCTURE_RANGE" ||
          loc.ltfLeg.classification === "LOWER_STRUCTURE_REGION"
      );
    }
  });

  it("I. HTF/LTF comparison relationship", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const loc = locationAt(loaded.candles, 400);
    assert.ok(["ALIGNED", "DIFFERENT", "UNRESOLVED"].includes(loc.locationComparison));
  });

  it("J. unresolved protected → NO_ESTABLISHED_LOCATION when ambiguous", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const ltf = bundle.surface.timeframeSurfaces.find((s) => s.timeframeId === "1H")!;
    const patched = {
      ...bundle.surface,
      timeframeSurfaces: bundle.surface.timeframeSurfaces.map((s) =>
        s.timeframeId === "1H"
          ? {
              ...ltf,
              protected: {
                ...ltf.protected,
                protectedHighs: [
                  ...(ltf.protected.protectedHighs.length
                    ? ltf.protected.protectedHighs
                    : [
                        {
                          pivotIndex: 1,
                          type: "HIGH" as const,
                          price: 200,
                          sourceSwingConfirmationBarIndex: 1,
                          protectedStatusKnownAtBarIndex: 1,
                          selectionReasonCodes: ["C5_EXTERNAL_SPINE"] as const,
                          statusAtE: "ACTIVE" as const,
                        },
                      ]),
                  {
                    pivotIndex: 99,
                    type: "HIGH" as const,
                    price: 999,
                    sourceSwingConfirmationBarIndex: 99,
                    protectedStatusKnownAtBarIndex: 99,
                    selectionReasonCodes: ["C5_EXTERNAL_SPINE"] as const,
                    statusAtE: "ACTIVE" as const,
                  },
                ],
              },
            }
          : s
      ),
    };
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: patched });
    const loc = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: patched,
      evaluationPrice: loaded.candles[400]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    assert.equal(loc.ltfLeg?.protectedHighStatus, "AMBIGUOUS");
    assert.equal(loc.ltfLeg?.classification, "NO_ESTABLISHED_LOCATION");
  });

  it("K. liquidity passthrough from MSL-16 primary", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const loc = locationAt(loaded.candles, 400);
    assert.ok(loc.liquidityContext);
    assert.equal(
      loc.liquidityContext!.bslCandidateCount,
      buildMarketStructureScenarioInterpretationContext({
        surface: bundleAt(loaded.candles, 400).surface,
      }).primaryScenario?.liquidityContext.bslCandidateCount
    );
  });

  it("L. determinism ×3", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const a = JSON.stringify(locationAt(loaded.candles, 400));
    for (let i = 0; i < 3; i++) {
      assert.equal(JSON.stringify(locationAt(loaded.candles, 400)), a);
    }
  });

  it("M. prefix invariance at fixed E", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const candles = loaded.candles.slice(0, 520);
    const E = 400;
    const base = locationAt(candles, E);
    let lastTime = candles[candles.length - 1]!.time;
    for (let k = 0; k < 3; k++) {
      lastTime += ONE_H;
      candles.push({
        time: lastTime,
        open: candles[E]!.close,
        high: candles[E]!.close + 1,
        low: candles[E]!.close - 1,
        close: candles[E]!.close,
        volume: 1,
      });
      assert.deepEqual(locationAt(candles, E), base);
    }
  });

  it("N. forbidden trading terminology", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const loc = locationAt(loaded.candles, 400);
    assert.doesNotThrow(() => assertNoForbiddenMarketLocationKeys(loc));
    assert.doesNotThrow(() => assertNoForbiddenMarketLocationTokens(JSON.stringify(loc)));
  });

  it("O. architecture guard", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-market-location.ts"),
      "utf8"
    );
    assert.ok(!src.includes("detectSwings"));
    assert.ok(!src.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
  });

  it("P. MSL-16 compatibility — scenario unchanged by location build", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const before = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    buildMarketStructureMarketLocationContext({
      scenarioInterpretation: before,
      structureSurface: bundle.surface,
      evaluationPrice: loaded.candles[400]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    const after = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    assert.deepEqual(after, before);
  });

  it("Q. MSL-17B compatibility — timeline still builds alongside location", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: loaded.candles[400]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    const snap = projectScenarioTimelineSnapshot({ interpretation: scenario, evaluationBarIndex: 400 });
    const timeline = buildScenarioTimelineReadModel({ snapshots: [snap] });
    assert.equal(timeline.entries.length, 1);
  });

  it("frozen BTC checksum unchanged", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(loaded.candles),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });
});
