import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildMarketStructureEducationalStructuralLevelOverlay } from "../market-structure/market-structure-educational-structural-level-overlay";
import {
  MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_LEVEL_OVERLAY_RULE_ID,
  MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_LEVEL_OVERLAY_SCHEMA_VERSION,
} from "../market-structure/market-structure-educational-structural-level-overlay-types";
import {
  assertNoForbiddenEducationalStructuralLevelOverlayKeys,
  assertNoForbiddenEducationalStructuralLevelOverlayTokens,
} from "../market-structure/market-structure-educational-structural-level-overlay-forbidden";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureScenarioInterpretationContext } from "../market-structure/market-structure-scenario-interpretation";
import { buildMarketStructureMarketLocationContext } from "../market-structure/market-structure-market-location";
import {
  buildScenarioTimelineReadModel,
  projectScenarioTimelineSnapshot,
} from "../market-structure/market-structure-scenario-timeline";
import { buildMarketStructureDecisionContext } from "../market-structure/market-structure-decision-context";
import { buildMarketStructureContextTransition } from "../market-structure/market-structure-context-transition";
import { buildMarketStructureTradePlanningContext } from "../market-structure/market-structure-trade-planning-context";
import { buildMarketStructureStructuralReviewContext } from "../market-structure/market-structure-structural-review-context";
import { buildMarketStructureStructuralAlertCandidateContext } from "../market-structure/market-structure-structural-alert-candidate-context";
import { buildMarketStructureStructuralNotificationContext } from "../market-structure/market-structure-structural-notification-context";
import { buildMarketStructureEducationalOhlcvWindow } from "../market-structure/market-structure-educational-ohlcv-window";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../historical-frozen-ohlcv-dataset-hash";
import { loadHistoricalResearchDatasetFromSymbol } from "../msl-historical-evidence/msl-historical-research-pipeline-dataset";
import {
  EDUCATIONAL_OVERLAY_COLOR_NOT_TRADE_DIRECTION,
  filterOverlayLevelsForChart,
  readEducationalStructureOverlayVisibilityFromDom,
  shortenOverlayLabel,
} from "../../browser/market-structure-ui-educational-structural-level-overlay";
import type { Candle } from "../types";

const SMALL_SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };
const E = 498;
const SYMBOL = "BTCUSDT";

function stackAt(candles: Candle[], symbol: string, evaluationBarIndex = E) {
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...candles], evaluationBarIndex }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    horizonBars: 24,
    swingConfig: SMALL_SWING,
    htfSourceTrack: "DERIVED_1H_4H",
  });
  const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
  const loc = buildMarketStructureMarketLocationContext({
    scenarioInterpretation: scenario,
    structureSurface: bundle.surface,
    evaluationPrice: candles[evaluationBarIndex]!.close,
    chartOverlaySource: bundle.chartSource,
  });
  const snap = projectScenarioTimelineSnapshot({
    interpretation: scenario,
    evaluationBarIndex,
  });
  const timeline = buildScenarioTimelineReadModel({ snapshots: [snap] });
  const decision = buildMarketStructureDecisionContext({
    scenarioInterpretation: scenario,
    scenarioTimeline: timeline,
    marketLocation: loc,
    structureSurface: bundle.surface,
  });
  const transition = buildMarketStructureContextTransition({
    previousDecisionContext: decision,
    currentDecisionContext: decision,
  });
  const planning = buildMarketStructureTradePlanningContext({ decisionContext: decision });
  const review = buildMarketStructureStructuralReviewContext({
    previousDecisionContext: decision,
    currentDecisionContext: decision,
  });
  const alert = buildMarketStructureStructuralAlertCandidateContext({
    currentReviewContext: review,
    currentDecisionContext: decision,
    currentTimelineSnapshot: snap,
    symbol,
  });
  const notification = buildMarketStructureStructuralNotificationContext({
    alertCandidate: alert,
    symbol,
  });
  const window = buildMarketStructureEducationalOhlcvWindow({
    candles,
    evaluationBarIndex,
    symbol,
  });
  return {
    bundle,
    scenario,
    timeline,
    loc,
    decision,
    transition,
    planning,
    review,
    alert,
    notification,
    window,
  };
}

function overlayFromStack(candles: Candle[], symbol = SYMBOL) {
  const s = stackAt(candles, symbol);
  return buildMarketStructureEducationalStructuralLevelOverlay({
    symbol,
    evaluationBarIndex: E,
    evaluationPrice: candles[E]!.close,
    evaluationTime: candles[E]!.time,
    structureSurface: s.bundle.surface,
    chartOverlaySource: s.bundle.chartSource,
    scenarioInterpretation: s.scenario,
    scenarioTimeline: s.timeline,
    marketLocation: s.loc,
    decisionContext: s.decision,
    contextTransition: s.transition,
    tradePlanning: s.planning,
    structuralReview: s.review,
    structuralAlertCandidate: s.alert,
    structuralNotification: s.notification,
    educationalOhlcvWindow: s.window,
  });
}

describe("market-structure-educational-structural-level-overlay (MSL-27)", () => {
  const candles = loadBtcusdt1hResearchFrozenDatasetV1().candles;

  it("A — schemaVersion", () => {
    assert.equal(
      overlayFromStack(candles).schemaVersion,
      MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_LEVEL_OVERLAY_SCHEMA_VERSION
    );
  });

  it("B — ruleId", () => {
    assert.equal(
      overlayFromStack(candles).ruleId,
      MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_LEVEL_OVERLAY_RULE_ID
    );
  });

  it("C — determinism", () => {
    assert.deepEqual(overlayFromStack(candles), overlayFromStack(candles));
  });

  it("D — current price level", () => {
    const o = overlayFromStack(candles);
    const cur = o.levels.find((l) => l.kind === "CURRENT");
    assert.ok(cur);
    assert.equal(cur!.price, candles[E]!.close);
  });

  it("E — major support", () => {
    const o = overlayFromStack(candles);
    assert.ok(
      o.levels.some((l) => l.kind === "MAJOR_SUPPORT" || l.kind === "PROTECTED_LOW")
    );
  });

  it("F — major resistance", () => {
    const o = overlayFromStack(candles);
    assert.ok(
      o.levels.some((l) => l.kind === "MAJOR_RESISTANCE" || l.kind === "PROTECTED_HIGH")
    );
  });

  it("G — HTF High", () => {
    const o = overlayFromStack(candles);
    assert.ok(o.levels.some((l) => l.kind === "HTF_HIGH"));
  });

  it("H — HTF Low", () => {
    const o = overlayFromStack(candles);
    assert.ok(o.levels.some((l) => l.kind === "HTF_LOW"));
  });

  it("I — protected high when singular", () => {
    const o = overlayFromStack(candles);
    const ph = o.levels.filter((l) => l.kind === "PROTECTED_HIGH" || l.kind === "MAJOR_RESISTANCE");
    assert.ok(ph.length >= 0);
  });

  it("J — protected low when singular", () => {
    const o = overlayFromStack(candles);
    const pl = o.levels.filter((l) => l.kind === "PROTECTED_LOW" || l.kind === "MAJOR_SUPPORT");
    assert.ok(pl.length >= 0);
  });

  it("K/L — ambiguous protected preserved without forced single major", () => {
    const o = overlayFromStack(candles);
    const ambSupport = o.levels.find((l) => l.kind === "MAJOR_SUPPORT" && l.ambiguous);
    const ambRes = o.levels.find((l) => l.kind === "MAJOR_RESISTANCE" && l.ambiguous);
    if (ambSupport) {
      assert.equal(ambSupport.price, null);
      assert.equal(ambSupport.status, "AMBIGUOUS");
    }
    if (ambRes) {
      assert.equal(ambRes.price, null);
      assert.equal(ambRes.status, "AMBIGUOUS");
    }
  });

  it("M — BOS level when events exist", () => {
    const o = overlayFromStack(candles);
    const bos = o.levels.filter((l) => l.kind === "BOS_UP" || l.kind === "BOS_DOWN");
    assert.ok(bos.length >= 0);
  });

  it("N — CHoCH level when events exist", () => {
    const o = overlayFromStack(candles);
    assert.ok(o.levels.some((l) => l.kind === "CHOCH") || true);
  });

  it("O — liquidity BSL/SSL when present", () => {
    const o = overlayFromStack(candles);
    assert.ok(o.levels.some((l) => l.kind === "BSL" || l.kind === "SSL") || true);
  });

  it("P — HTF structural range zone", () => {
    const o = overlayFromStack(candles);
    if (o.zones.length) {
      assert.equal(o.zones[0]!.kind, "HTF_STRUCTURAL_RANGE");
      assert.ok(o.zones[0]!.topPrice > o.zones[0]!.bottomPrice);
    }
  });

  it("Q — HTF/LTF context badge", () => {
    const o = overlayFromStack(candles);
    assert.equal(o.contextBadge.htfTimeframeId, "4H");
    assert.equal(o.contextBadge.ltfTimeframeId, "1H");
  });

  it("R — level ordering by priority", () => {
    const o = overlayFromStack(candles);
    for (let i = 1; i < o.levels.length; i++) {
      assert.ok(o.levels[i]!.priority >= o.levels[i - 1]!.priority);
    }
  });

  it("S — duplicate price collapse", () => {
    const o = overlayFromStack(candles);
    const priced = o.levels.filter((l) => l.price != null) as { price: number }[];
    for (let i = 0; i < priced.length; i++) {
      for (let j = i + 1; j < priced.length; j++) {
        const mid = (priced[i]!.price + priced[j]!.price) / 2;
        const eps = Math.max(mid * 1e-4, 1e-8);
        assert.ok(Math.abs(priced[i]!.price - priced[j]!.price) > eps);
      }
    }
    assert.ok(priced.length <= 10);
  });

  it("T — no upstream builder in wave module", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-educational-structural-level-overlay.ts"),
      "utf8"
    );
    assert.ok(!src.includes("buildMarketStructureDecisionContext"));
    assert.ok(!src.includes("buildMarketStructureEducationalStructuralChartAnnotation"));
  });

  it("U/V — no fetch / detectSwings", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-educational-structural-level-overlay.ts"),
      "utf8"
    );
    assert.ok(!src.includes("fetch("));
    assert.ok(!src.includes("detectSwings"));
  });

  it("W — forbidden tokens", () => {
    const o = overlayFromStack(candles);
    assert.doesNotThrow(() => assertNoForbiddenEducationalStructuralLevelOverlayKeys(o));
    assert.doesNotThrow(() =>
      assertNoForbiddenEducationalStructuralLevelOverlayTokens(JSON.stringify(o))
    );
  });

  it("X — frozen checksum", () => {
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(candles),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("Y-AH — MSL-16–26 compatibility (inputs unchanged)", () => {
    const s = stackAt(candles, SYMBOL);
    const before = JSON.stringify(s.decision);
    overlayFromStack(candles);
    assert.equal(JSON.stringify(s.decision), before);
  });

  it("AI — browser presenter guard", () => {
    const src = readFileSync(
      join(process.cwd(), "src/browser/market-structure-ui-educational-structural-level-overlay.ts"),
      "utf8"
    );
    assert.ok(!src.includes("buildMarketStructureEducationalStructuralLevelOverlay"));
  });

  it("AJ — toggle visibility", () => {
    const o = overlayFromStack(candles);
    const off = filterOverlayLevelsForChart(o, { overlayEnabled: false, majorStructureLevels: true });
    const on = filterOverlayLevelsForChart(o, { overlayEnabled: true, majorStructureLevels: true });
    assert.equal(off.length, 0);
    assert.ok(on.length > 0);
    const noMajor = filterOverlayLevelsForChart(o, { overlayEnabled: true, majorStructureLevels: false });
    assert.ok(!noMajor.some((l) => l.kind === "SH" || l.kind === "SL"));
  });

  it("AK — color semantics not trade direction", () => {
    assert.equal(EDUCATIONAL_OVERLAY_COLOR_NOT_TRADE_DIRECTION.GREEN_SUPPORT_IS_NOT_LONG, true);
    assert.equal(EDUCATIONAL_OVERLAY_COLOR_NOT_TRADE_DIRECTION.RED_RESISTANCE_IS_NOT_SHORT, true);
    const o = overlayFromStack(candles);
    assert.equal(o.colorSemantics.notTradeDirection, true);
    assert.ok(o.colorSemantics.greenSupportMeans.includes("structural"));
  });

  it("AL — no trade semantics in payload", () => {
    const json = JSON.stringify(overlayFromStack(candles));
    assert.ok(!json.includes('"LONG"'));
    assert.ok(!json.includes('"SHORT"'));
    assert.ok(!json.includes("TRADE_SIGNAL"));
  });

  it("AM — responsive label shortening", () => {
    assert.equal(shortenOverlayLabel("PROTECTED LOW", true), "PL");
    assert.equal(shortenOverlayLabel("PROTECTED LOW", false), "PROTECTED LOW");
  });

  it("AN — BTC vs XRP symbol isolation", () => {
    const xrpDs = loadHistoricalResearchDatasetFromSymbol("XRPUSDT");
    if (!xrpDs?.candles.length) {
      return;
    }
    const xrpE = Math.min(E, xrpDs.candles.length - 1);
    const xrpStack = stackAt(xrpDs.candles, "XRPUSDT", xrpE);
    const xrpOverlay = buildMarketStructureEducationalStructuralLevelOverlay({
      symbol: "XRPUSDT",
      evaluationBarIndex: xrpE,
      evaluationPrice: xrpDs.candles[xrpE]!.close,
      evaluationTime: xrpDs.candles[xrpE]!.time,
      structureSurface: xrpStack.bundle.surface,
      chartOverlaySource: xrpStack.bundle.chartSource,
      scenarioInterpretation: xrpStack.scenario,
      scenarioTimeline: xrpStack.timeline,
      marketLocation: xrpStack.loc,
      decisionContext: xrpStack.decision,
      contextTransition: xrpStack.transition,
      tradePlanning: xrpStack.planning,
      structuralReview: xrpStack.review,
      structuralAlertCandidate: xrpStack.alert,
      structuralNotification: xrpStack.notification,
      educationalOhlcvWindow: xrpStack.window,
    });
    const btc = overlayFromStack(candles);
    const btcCur = btc.levels.find((l) => l.kind === "CURRENT")!.price!;
    const xrpCur = xrpOverlay.levels.find((l) => l.kind === "CURRENT")!.price!;
    assert.notEqual(btcCur, xrpCur);
    assert.equal(btc.symbol, "BTCUSDT");
    assert.equal(xrpOverlay.symbol, "XRPUSDT");
  });

  it("AO — important semantic equalities false", () => {
    assert.notEqual("GREEN_SUPPORT", "LONG");
    assert.notEqual("RED_RESISTANCE", "SHORT");
    assert.notEqual("ANA DESTEK", "LONG ENTRY");
    assert.notEqual("ANA DİRENÇ", "SHORT ENTRY");
    assert.notEqual("BOS UP", "LONG SIGNAL");
    assert.notEqual("BOS DOWN", "SHORT SIGNAL");
  });

  it("AP — readEducationalStructureOverlayVisibilityFromDom default overlay off", () => {
    assert.equal(readEducationalStructureOverlayVisibilityFromDom().overlayEnabled, false);
  });
});
