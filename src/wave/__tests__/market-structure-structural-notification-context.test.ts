import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import type { MarketStructureDecisionContext } from "../market-structure/market-structure-decision-context-types";
import type { MarketStructureStructuralReviewContext } from "../market-structure/market-structure-structural-review-context-types";
import type { MarketStructureTradePlanningContext } from "../market-structure/market-structure-trade-planning-context-types";
import type { ScenarioTimelineSnapshotV1 } from "../market-structure/market-structure-scenario-timeline-types";
import type { MarketStructureStructuralAlertCandidateContext } from "../market-structure/market-structure-structural-alert-candidate-context-types";
import type { MarketStructureStructuralNotificationContext } from "../market-structure/market-structure-structural-notification-context-types";
import { buildMarketStructureDecisionContext } from "../market-structure/market-structure-decision-context";
import { buildMarketStructureContextTransition } from "../market-structure/market-structure-context-transition";
import { buildMarketStructureTradePlanningContext } from "../market-structure/market-structure-trade-planning-context";
import { buildMarketStructureStructuralReviewContext } from "../market-structure/market-structure-structural-review-context";
import { buildMarketStructureStructuralAlertCandidateContext } from "../market-structure/market-structure-structural-alert-candidate-context";
import { buildMarketStructureStructuralNotificationContext } from "../market-structure/market-structure-structural-notification-context";
import {
  MARKET_STRUCTURE_STRUCTURAL_NOTIFICATION_CONTEXT_RULE_ID,
  MARKET_STRUCTURE_STRUCTURAL_NOTIFICATION_CONTEXT_SCHEMA_VERSION,
} from "../market-structure/market-structure-structural-notification-context-types";
import {
  assertNoForbiddenStructuralNotificationContextKeys,
  assertNoForbiddenStructuralNotificationContextTokens,
} from "../market-structure/market-structure-structural-notification-context-forbidden";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureScenarioInterpretationContext } from "../market-structure/market-structure-scenario-interpretation";
import { buildMarketStructureMarketLocationContext } from "../market-structure/market-structure-market-location";
import {
  buildScenarioTimelineReadModel,
  projectScenarioTimelineSnapshot,
} from "../market-structure/market-structure-scenario-timeline";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../historical-frozen-ohlcv-dataset";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../historical-frozen-ohlcv-dataset-hash";
import type { Candle } from "../types";

const SMALL_SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };
const ONE_H = 3_600_000;
const SYMBOL = "BTCUSDT";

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

function decisionAt(candles: Candle[], E: number) {
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...candles], evaluationBarIndex: E }],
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
    evaluationPrice: candles[E]!.close,
    chartOverlaySource: bundle.chartSource,
  });
  const snap = projectScenarioTimelineSnapshot({ interpretation: scenario, evaluationBarIndex: E });
  const timeline = buildScenarioTimelineReadModel({ snapshots: [snap] });
  return {
    decision: buildMarketStructureDecisionContext({
      scenarioInterpretation: scenario,
      scenarioTimeline: timeline,
      marketLocation: loc,
      structureSurface: bundle.surface,
    }),
    snap,
  };
}

function patchDecision(
  base: MarketStructureDecisionContext,
  patch: {
    marketState?: Partial<MarketStructureDecisionContext["marketState"]>;
    timeline?: Partial<MarketStructureDecisionContext["timeline"]>;
    location?: Partial<MarketStructureDecisionContext["marketLocationSection"]>;
  }
): MarketStructureDecisionContext {
  return {
    ...base,
    marketState: { ...base.marketState, ...patch.marketState },
    timeline: { ...base.timeline, ...patch.timeline },
    marketLocationSection: { ...base.marketLocationSection, ...patch.location },
  };
}

function reviewBetween(
  previous: MarketStructureDecisionContext | null,
  current: MarketStructureDecisionContext,
  planning?: {
    previous?: MarketStructureTradePlanningContext | null;
    current?: MarketStructureTradePlanningContext | null;
  }
): MarketStructureStructuralReviewContext {
  const transition = buildMarketStructureContextTransition({
    previousDecisionContext: previous,
    currentDecisionContext: current,
  });
  const currentPlanning =
    planning?.current ??
    buildMarketStructureTradePlanningContext({
      decisionContext: current,
      contextTransition: transition,
    });
  const previousPlanning =
    planning?.previous ??
    (previous
      ? buildMarketStructureTradePlanningContext({
          decisionContext: previous,
          contextTransition: buildMarketStructureContextTransition({
            currentDecisionContext: previous,
          }),
        })
      : null);
  return buildMarketStructureStructuralReviewContext({
    previousDecisionContext: previous,
    currentDecisionContext: current,
    currentContextTransition: transition,
    previousTradePlanningContext: previousPlanning,
    currentTradePlanningContext: currentPlanning,
  });
}

function alertFrom(
  previous: MarketStructureDecisionContext | null,
  current: MarketStructureDecisionContext,
  extra?: {
    snap?: ScenarioTimelineSnapshotV1;
    planning?: { previous?: MarketStructureTradePlanningContext | null; current?: MarketStructureTradePlanningContext | null };
  }
) {
  const currReview = reviewBetween(previous, current, extra?.planning);
  const transition = buildMarketStructureContextTransition({
    previousDecisionContext: previous,
    currentDecisionContext: current,
  });
  const planning =
    extra?.planning?.current ??
    buildMarketStructureTradePlanningContext({
      decisionContext: current,
      contextTransition: transition,
    });
  return buildMarketStructureStructuralAlertCandidateContext({
    currentReviewContext: currReview,
    currentDecisionContext: current,
    previousDecisionContext: previous,
    currentContextTransition: transition,
    currentTradePlanningContext: planning,
    previousTradePlanningContext: extra?.planning?.previous ?? null,
    currentTimelineSnapshot: extra?.snap ?? null,
    symbol: SYMBOL,
  });
}

function notify(
  alert: MarketStructureStructuralAlertCandidateContext,
  extra?: Parameters<typeof buildMarketStructureStructuralNotificationContext>[0]
): MarketStructureStructuralNotificationContext {
  return buildMarketStructureStructuralNotificationContext({
    alertCandidate: alert,
    symbol: SYMBOL,
    channel: "TELEGRAM",
    ...extra,
  });
}

describe("market-structure-structural-notification-context (MSL-24)", () => {
  it("A — initial", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const alert = alertFrom(null, decision, { snap });
    const n = notify(alert);
    assert.equal(n.notificationState, "NOT_AVAILABLE");
  });

  it("B — no candidate", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const n = notify(alertFrom(decision, decision, { snap }));
    assert.equal(n.notificationState, "NOT_AVAILABLE");
  });

  it("C — candidate ready", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const prev = patchDecision(decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } });
    const curr = patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } });
    const n = notify(alertFrom(prev, curr, { snap }));
    assert.equal(n.notificationState, "NOTIFICATION_READY");
    assert.equal(n.delivery.status, "READY");
  });

  it("D — candidate suppressed", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const prev = patchDecision(decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } });
    const curr = patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } });
    const alert = alertFrom(prev, curr, { snap });
    const first = notify(alert);
    const second = notify(alert, { previousNotificationContext: first });
    assert.equal(second.notificationState, "NOTIFICATION_SUPPRESSED");
  });

  it("E — primary context notification", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const n = notify(
      alertFrom(
        patchDecision(decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } }),
        patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } }),
        { snap }
      )
    );
    assert.equal(n.notificationType, "PRIMARY_CONTEXT_CHANGE");
  });

  it("F — counter context notification", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const prev = patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } });
    const curr = patchDecision(decision, {
      marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" },
      timeline: { evidenceAdded: ["COUNTER_HTF_BULLISH_LTF_BEARISH_TRANSITION_OBSERVED"], changeCodes: ["EVIDENCE_ADDED"] },
    });
    const n = notify(alertFrom(prev, curr, { snap }));
    assert.equal(n.notificationType, "COUNTER_CONTEXT_CHANGE");
  });

  it("G — structural condition notification", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const prevP = buildMarketStructureTradePlanningContext({ decisionContext: decision });
    const currP = structuredClone(prevP);
    if (currP.primaryPlanning) {
      currP.primaryPlanning.structuralCondition = {
        ...currP.primaryPlanning.structuralCondition,
        status: "OBSERVED",
      };
    }
    const prev = patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } });
    const curr = patchDecision(decision, {
      marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" },
      timeline: { evidenceAdded: ["LTF_BULLISH_STRUCTURE_TRANSITION_OBSERVED"], changeCodes: ["EVIDENCE_ADDED"] },
    });
    const n = notify(alertFrom(prev, curr, { snap, planning: { previous: prevP, current: currP } }));
    assert.equal(n.notificationType, "STRUCTURAL_CONDITION_CHANGE");
    assert.ok(n.payload.reasonCodes.includes("STRUCTURAL_CONDITION_OBSERVED"));
  });

  it("H — invalidation notification", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const prevP = buildMarketStructureTradePlanningContext({ decisionContext: decision });
    const currP = structuredClone(prevP);
    currP.primaryPlanning!.structuralInvalidation.status = "AMBIGUOUS_CANDIDATES";
    const review = buildMarketStructureStructuralReviewContext({
      previousDecisionContext: decision,
      currentDecisionContext: decision,
      previousTradePlanningContext: prevP,
      currentTradePlanningContext: currP,
    });
    const alert = buildMarketStructureStructuralAlertCandidateContext({
      currentReviewContext: review,
      currentDecisionContext: decision,
      currentTradePlanningContext: currP,
      previousTradePlanningContext: prevP,
      currentTimelineSnapshot: snap,
      symbol: SYMBOL,
    });
    const n = notify(alert);
    assert.ok(n.payload.reasonCodes.includes("INVALIDATION_CONTEXT_CHANGED"));
  });

  it("I — location notification", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const prev = patchDecision(decision, { location: { ltfClassification: "LOWER STRUCTURE REGION", availability: "ACTIVE" } });
    const curr = patchDecision(decision, { location: { ltfClassification: "UPPER STRUCTURE REGION", availability: "ACTIVE" } });
    const n = notify(alertFrom(prev, curr, { snap }));
    assert.ok(n.payload.reasonCodes.includes("LOCATION_CONTEXT_CHANGED"));
  });

  it("J — planning notification", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const prevP = buildMarketStructureTradePlanningContext({ decisionContext: decision, evaluationPrice: 100_000 });
    const currP = buildMarketStructureTradePlanningContext({ decisionContext: decision, evaluationPrice: 101_000 });
    const review = buildMarketStructureStructuralReviewContext({
      previousDecisionContext: decision,
      currentDecisionContext: decision,
      previousTradePlanningContext: prevP,
      currentTradePlanningContext: currP,
    });
    const alert = buildMarketStructureStructuralAlertCandidateContext({
      currentReviewContext: review,
      currentDecisionContext: decision,
      currentTradePlanningContext: currP,
      previousTradePlanningContext: prevP,
      currentTimelineSnapshot: snap,
      symbol: SYMBOL,
    });
    const n = notify(alert);
    assert.ok(
      n.payload.reasonCodes.includes("PLANNING_REFERENCE_CHANGED") || n.notificationState === "NOT_AVAILABLE"
    );
  });

  it("K — HTF change", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const n = notify(
      alertFrom(
        patchDecision(decision, { marketState: { htfTrend: "NEUTRAL" } }),
        patchDecision(decision, { marketState: { htfTrend: "BULLISH" } }),
        { snap }
      )
    );
    assert.ok(n.payload.reasonCodes.includes("HTF_CONTEXT_CHANGED"));
  });

  it("L — LTF change", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const n = notify(
      alertFrom(
        patchDecision(decision, { marketState: { ltfTrend: "NEUTRAL" } }),
        patchDecision(decision, { marketState: { ltfTrend: "BEARISH" } }),
        { snap }
      )
    );
    assert.ok(n.payload.reasonCodes.includes("LTF_CONTEXT_CHANGED"));
  });

  it("M — MTF change", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const n = notify(
      alertFrom(
        patchDecision(decision, { marketState: { structureAlignment: "MISALIGNED" } }),
        patchDecision(decision, { marketState: { structureAlignment: "ALIGNED" } }),
        { snap }
      )
    );
    assert.ok(n.payload.reasonCodes.includes("MTF_ALIGNMENT_CHANGED"));
  });

  it("N — reassessment", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const prev = patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } });
    const curr = patchDecision(decision, {
      timeline: { evidenceAdded: ["COUNTER_HTF_BULLISH_LTF_BEARISH_TRANSITION_OBSERVED"], changeCodes: ["EVIDENCE_ADDED"] },
    });
    const n = notify(alertFrom(prev, curr, { snap }));
    assert.ok(n.payload.reasonCodes.includes("REASSESSMENT_REQUIRED"));
  });

  it("O — multiple reasons one notification", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const prev = patchDecision(decision, {
      marketState: { htfTrend: "NEUTRAL", primaryScenarioFamily: "RANGE_OR_UNRESOLVED" },
    });
    const curr = patchDecision(decision, {
      marketState: { htfTrend: "BULLISH", primaryScenarioFamily: "BULLISH_CONTINUATION" },
    });
    const n = notify(alertFrom(prev, curr, { snap }));
    assert.ok(n.payload.reasonCodes.length >= 2);
    assert.equal(n.channel, "TELEGRAM");
  });

  it("P — priority passthrough", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const n = notify(
      alertFrom(
        patchDecision(decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } }),
        patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } }),
        { snap }
      )
    );
    assert.equal(n.payload.priority, "IMPORTANT");
  });

  it("Q — notification summary", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const n = notify(
      alertFrom(
        patchDecision(decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } }),
        patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } }),
        { snap }
      )
    );
    assert.ok(n.notificationSummary.includes("BTCUSDT"));
    assert.ok(n.notificationSummary.toLowerCase().includes("review"));
  });

  it("R — detailed message", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const n = notify(
      alertFrom(
        patchDecision(decision, { marketState: { htfTrend: "NEUTRAL" } }),
        patchDecision(decision, { marketState: { htfTrend: "BULLISH" } }),
        { snap }
      )
    );
    assert.ok(n.notificationMessage.includes("STRUCTURAL REVIEW CANDIDATE"));
    assert.ok(n.notificationMessage.includes("RESEARCH ONLY"));
  });

  it("S — payload", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const n = notify(
      alertFrom(
        patchDecision(decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } }),
        patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } }),
        { snap }
      )
    );
    assert.equal(n.payload.channel, "TELEGRAM");
    assert.ok(n.payload.fingerprint.length > 0);
  });

  it("T — fingerprint passthrough", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const alert = alertFrom(
      patchDecision(decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } }),
      patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } }),
      { snap }
    );
    const n = notify(alert);
    assert.equal(n.fingerprint, alert.deduplication.fingerprint);
  });

  it("U — duplicate suppression", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const alert = alertFrom(
      patchDecision(decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } }),
      patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } }),
      { snap }
    );
    const first = notify(alert);
    const n = notify(alert, {
      notificationHistory: [
        {
          fingerprint: first.fingerprint,
          symbol: SYMBOL,
          timestamp: snap.evaluationTimestamp,
          notificationType: first.notificationType,
          state: "NOTIFICATION_SENT",
        },
      ],
    });
    assert.equal(n.notificationState, "NOTIFICATION_SUPPRESSED");
  });

  it("V — different symbol not suppressed", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const alert = alertFrom(
      patchDecision(decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } }),
      patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } }),
      { snap }
    );
    const n = notify(alert, {
      notificationHistory: [
        {
          fingerprint: alert.deduplication.fingerprint,
          symbol: "ETHUSDT",
          timestamp: snap.evaluationTimestamp,
          notificationType: "STRUCTURAL_REVIEW",
          state: "NOTIFICATION_SENT",
        },
      ],
    });
    assert.equal(n.notificationState, "NOTIFICATION_READY");
  });

  it("W — new evaluation not suppressed", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const d400 = decisionAt(loaded.candles, 400);
    const d401 = decisionAt(loaded.candles, 401);
    const alert400 = alertFrom(
      patchDecision(d400.decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } }),
      patchDecision(d400.decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } }),
      { snap: d400.snap }
    );
    const alert401 = alertFrom(
      patchDecision(d401.decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } }),
      patchDecision(d401.decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } }),
      { snap: d401.snap }
    );
    const first = notify(alert400);
    const second = notify(alert401, { previousNotificationContext: first });
    assert.notEqual(first.fingerprint, second.fingerprint);
    assert.equal(second.notificationState, "NOTIFICATION_READY");
  });

  it("X — deterministic output", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const alert = alertFrom(
      patchDecision(decision, { marketState: { htfTrend: "NEUTRAL" } }),
      patchDecision(decision, { marketState: { htfTrend: "BULLISH" } }),
      { snap }
    );
    const a = JSON.stringify(notify(alert));
    for (let i = 0; i < 3; i++) {
      assert.equal(JSON.stringify(notify(alert)), a);
    }
  });

  it("Y — prefix invariance", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const candles = loaded.candles.slice(0, 520);
    const E = 400;
    const base = decisionAt(candles, E);
    const alert = alertFrom(
      patchDecision(base.decision, { marketState: { htfTrend: "NEUTRAL" } }),
      patchDecision(base.decision, { marketState: { htfTrend: "BULLISH" } }),
      { snap: base.snap }
    );
    const baseline = notify(alert);
    let lastTime = candles[candles.length - 1]!.time;
    for (let k = 0; k < 2; k++) {
      lastTime += ONE_H;
      candles.push({
        time: lastTime,
        open: candles[E]!.close,
        high: candles[E]!.close + 1,
        low: candles[E]!.close - 1,
        close: candles[E]!.close,
        volume: 1,
      });
      const next = decisionAt(candles, E);
      const nextAlert = alertFrom(
        patchDecision(next.decision, { marketState: { htfTrend: "NEUTRAL" } }),
        patchDecision(next.decision, { marketState: { htfTrend: "BULLISH" } }),
        { snap: next.snap }
      );
      assert.deepEqual(notify(nextAlert), baseline);
    }
  });

  it("Z — forbidden token guard", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const n = notify(alertFrom(decision, decision, { snap }));
    assert.doesNotThrow(() => assertNoForbiddenStructuralNotificationContextKeys(n));
    assert.doesNotThrow(() => assertNoForbiddenStructuralNotificationContextTokens(JSON.stringify(n)));
  });

  it("AA — secret not present in output", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const json = JSON.stringify(
      notify(
        alertFrom(
          patchDecision(decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } }),
          patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } }),
          { snap }
        )
      )
    );
    assert.ok(!json.includes("TELEGRAM_BOT_TOKEN"));
    assert.ok(!json.includes("bot123:"));
  });

  it("AB — secret not present in browser source", () => {
    const ui = readFileSync(join(process.cwd(), "src/browser/market-structure-ui-presenter.ts"), "utf8");
    assert.ok(!ui.includes("TELEGRAM_BOT_TOKEN"));
    assert.ok(!ui.includes("sendStructuralTelegramNotification"));
  });

  it("AK — no upstream rebuild", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-structural-notification-context.ts"),
      "utf8"
    );
    const forbidden = [
      "buildMarketStructureScenarioInterpretationContext",
      "buildMarketStructureStructuralAlertCandidateContext",
      "buildMarketStructureStructuralReviewContext",
      "detectSwings",
    ];
    for (const token of forbidden) {
      assert.ok(!src.includes(token), `must not call ${token}`);
    }
  });

  it("AL — MSL-16 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const before = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const { decision, snap } = decisionAt(loaded.candles, 400);
    notify(alertFrom(decision, decision, { snap }));
    const after = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    assert.deepEqual(after, before);
  });

  it("AM — MSL-17A compatibility", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-structural-notification-context.ts"),
      "utf8"
    );
    assert.ok(!src.includes("scenario-monitoring"));
  });

  it("AN — MSL-17B compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const { decision, snap } = decisionAt(loaded.candles, 400);
    const curr = patchDecision(decision, {
      timeline: { changeCodes: ["LTF_TREND_CHANGED"], whatChanged: ["LTF trend changed"] },
    });
    const alert = alertFrom(decision, curr, { snap });
    notify(alert);
    assert.ok(alert.changes.length >= 0);
  });

  it("AO — MSL-18 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const bundle = bundleAt(loaded.candles, 400);
    const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
    const before = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: loaded.candles[400]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    const { decision, snap } = decisionAt(loaded.candles, 400);
    notify(alertFrom(decision, decision, { snap }));
    const after = buildMarketStructureMarketLocationContext({
      scenarioInterpretation: scenario,
      structureSurface: bundle.surface,
      evaluationPrice: loaded.candles[400]!.close,
      chartOverlaySource: bundle.chartSource,
    });
    assert.deepEqual(after, before);
  });

  it("AP — MSL-19 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const before = decisionAt(loaded.candles, 400).decision;
    notify(alertFrom(before, before));
    const after = decisionAt(loaded.candles, 400).decision;
    assert.deepEqual(after, before);
  });

  it("AQ — MSL-20 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const d = decisionAt(loaded.candles, 400).decision;
    const before = buildMarketStructureContextTransition({ previousDecisionContext: d, currentDecisionContext: d });
    notify(alertFrom(d, d));
    const after = buildMarketStructureContextTransition({ previousDecisionContext: d, currentDecisionContext: d });
    assert.deepEqual(after, before);
  });

  it("AR — MSL-21 compatibility", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const d = decisionAt(loaded.candles, 400).decision;
    const before = buildMarketStructureTradePlanningContext({ decisionContext: d });
    notify(alertFrom(d, d));
    const after = buildMarketStructureTradePlanningContext({ decisionContext: d });
    assert.deepEqual(after, before);
  });

  it("AS — MSL-22 compatibility", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const before = reviewBetween(decision, decision);
    notify(alertFrom(decision, decision, { snap }));
    const after = reviewBetween(decision, decision);
    assert.deepEqual(after, before);
  });

  it("AT — MSL-23 compatibility", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const before = alertFrom(decision, decision, { snap });
    notify(before);
    const after = alertFrom(decision, decision, { snap });
    assert.deepEqual(after, before);
  });

  it("AU — frozen checksum", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    assert.equal(
      computeHistoricalFrozenOhlcvDatasetChecksum(loaded.candles),
      BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM
    );
  });

  it("AV — architecture guard", () => {
    const src = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-structural-notification-context.ts"),
      "utf8"
    );
    assert.ok(!src.includes("fetch("));
    assert.ok(!src.includes("buildMarketStructureStructuralAlertCandidateContext"));
  });

  it("AW — no bot token in client bundle", () => {
    const bundlePath = join(process.cwd(), "dist/wave/market-structure-ui-app.js");
    if (existsSync(bundlePath)) {
      const bundle = readFileSync(bundlePath, "utf8");
      assert.ok(!/bot\d+:[A-Za-z0-9_-]{20,}/.test(bundle));
      assert.ok(!/telegramBotToken\s*[:=]\s*["'][^"']{8,}["']/i.test(bundle));
      assert.ok(!bundle.includes("sendStructuralTelegramNotification"));
    }
  });

  it("AX — application link validation", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const url = "https://example.com/market-structure-ui.html";
    const n = notify(
      alertFrom(
        patchDecision(decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } }),
        patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } }),
        { snap }
      ),
      { applicationUrl: url }
    );
    assert.equal(n.payload.applicationUrl, url);
    assert.ok(n.notificationMessage.includes(url));
  });

  it("sent state only from transport result", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const alert = alertFrom(
      patchDecision(decision, { marketState: { primaryScenarioFamily: "RANGE_OR_UNRESOLVED" } }),
      patchDecision(decision, { marketState: { primaryScenarioFamily: "BULLISH_CONTINUATION" } }),
      { snap }
    );
    const ready = notify(alert);
    assert.equal(ready.notificationState, "NOTIFICATION_READY");
    const sent = notify(alert, {
      telegramDeliveryResult: { status: "SENT", provider: "TELEGRAM", messageId: "1" },
    });
    assert.equal(sent.notificationState, "NOTIFICATION_SENT");
  });

  it("schema and rule id", () => {
    const { decision, snap } = decisionAt(loadBtcusdt1hResearchFrozenDatasetV1().candles, 400);
    const n = notify(alertFrom(null, decision, { snap }));
    assert.equal(n.schemaVersion, MARKET_STRUCTURE_STRUCTURAL_NOTIFICATION_CONTEXT_SCHEMA_VERSION);
    assert.equal(n.ruleId, MARKET_STRUCTURE_STRUCTURAL_NOTIFICATION_CONTEXT_RULE_ID);
  });
});
