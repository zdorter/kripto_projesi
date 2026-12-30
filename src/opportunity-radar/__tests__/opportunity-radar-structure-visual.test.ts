import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { flatCandles } from "../../wave/__tests__/test-helpers";
import {
  buildChartAnnotationPlan,
} from "../opportunity-radar-chart-annotations";
import {
  buildTrendDecisionExplanation,
  classifyStructureSignificanceBand,
  computeActiveLegMetrics,
  computeStructurePairMetrics,
  formatSignedPct,
} from "../opportunity-radar-structure-visual";
import { buildTimeframeStructureSnapshot } from "../opportunity-radar-structure";
import { detectOpportunitiesForSymbol } from "../opportunity-radar-detector";
import type {
  OpportunityStructuralSnapshot,
  OpportunityTimeframeStructureSnapshot,
} from "../opportunity-radar-types";

function snapWithPairs(
  partial: Partial<OpportunityTimeframeStructureSnapshot>
): OpportunityTimeframeStructureSnapshot {
  const base: OpportunityTimeframeStructureSnapshot = {
    timeframeId: "1H",
    trendContext: "BULLISH",
    evaluationBarIndex: 99,
    evaluationTimestampUtc: "2026-01-01T00:00:00.000Z",
    evaluationPrice: 100,
    highStructureLabels: ["HH"],
    lowStructureLabels: ["HL"],
    latestConfirmedSwingType: "HIGH",
    structurePairCount: 2,
    bosCount: 0,
    chochCount: 0,
    latestSpineHigh: { kind: "HH", barIndex: 90, price: 110 },
    latestSpineLow: { kind: "HL", barIndex: 80, price: 95 },
    latestHighPair: {
      structureLabel: "HH",
      previous: { kind: "SH", barIndex: 70, price: 105 },
      latest: { kind: "HH", barIndex: 90, price: 110 },
    },
    latestLowPair: {
      structureLabel: "HL",
      previous: { kind: "SL", barIndex: 60, price: 90 },
      latest: { kind: "HL", barIndex: 80, price: 95 },
    },
    latestHighPairMetrics: {
      pctChange: 4.761904761904762,
      atrNormalized: 0.74,
      barsBetween: 20,
      significanceBand: "LOCAL",
    },
    latestLowPairMetrics: {
      pctChange: 5.555555555555555,
      atrNormalized: 1.14,
      barsBetween: 20,
      significanceBand: "STRUCTURAL",
    },
    activeLegMetrics: {
      atrNormalized: 2.31,
      bars: 12,
      significanceBand: "EXTENDED",
    },
    latestBosDirection: null,
    latestBosBarIndex: null,
    latestChochDirection: null,
    latestChochBarIndex: null,
    summaryLine: "1H BULLISH",
    location: {
      timeframeId: "1H",
      classification: "LOWER_STRUCTURE_REGION",
      referenceSh: 110,
      referenceSl: 90,
      referenceShBar: 90,
      referenceSlBar: 60,
      source: "test",
      note: "test",
    },
    liquiditySummary: "—",
  };
  return { ...base, ...partial };
}

describe("opportunity-radar structure significance visual layer", () => {
  it("1–4: marker bar indices match previous/latest high and low swings", () => {
    const plan = buildChartAnnotationPlan(snapWithPairs({}), flatCandles(100, 100));
    assert.equal(plan.markers.find((m) => m.label === "prev H")!.barIndex, 70);
    assert.equal(plan.markers.find((m) => m.label === "HH")!.barIndex, 90);
    assert.equal(plan.markers.find((m) => m.label === "prev L")!.barIndex, 60);
    assert.equal(plan.markers.find((m) => m.label === "HL")!.barIndex, 80);
  });

  it("5–8: HH HL LH LL label mapping on markers", () => {
    const bull = buildChartAnnotationPlan(snapWithPairs({ trendContext: "BULLISH" }), flatCandles(100, 1));
    assert.ok(bull.markers.some((m) => m.label === "HH"));
    assert.ok(bull.markers.some((m) => m.label === "HL"));
    const bear = buildChartAnnotationPlan(
      snapWithPairs({
        trendContext: "BEARISH",
        highStructureLabels: ["LH"],
        lowStructureLabels: ["LL"],
        latestConfirmedSwingType: "LOW",
        latestHighPair: {
          structureLabel: "LH",
          previous: { kind: "SH", barIndex: 50, price: 120 },
          latest: { kind: "LH", barIndex: 75, price: 115 },
        },
        latestLowPair: {
          structureLabel: "LL",
          previous: { kind: "SL", barIndex: 40, price: 100 },
          latest: { kind: "LL", barIndex: 65, price: 95 },
        },
      }),
      flatCandles(100, 1)
    );
    assert.ok(bear.markers.some((m) => m.label === "LH"));
    assert.ok(bear.markers.some((m) => m.label === "LL"));
  });

  it("9–12: percentage, ATR-normalized, bar distance, active-leg ATR in foot", () => {
    const plan = buildChartAnnotationPlan(snapWithPairs({}), flatCandles(100, 1));
    assert.match(plan.structureFoot.highPairText, /\+4\.76%/);
    assert.match(plan.structureFoot.highPairText, /0\.74 ATR/);
    assert.match(plan.structureFoot.highPairText, /20 bars/);
    assert.match(plan.structureFoot.activeLegText, /2\.31 ATR/);
    assert.match(plan.structureFoot.activeLegText, /12 bars/);
  });

  it("13–16: MICRO LOCAL STRUCTURAL EXTENDED classification", () => {
    assert.equal(classifyStructureSignificanceBand(0.2), "MICRO");
    assert.equal(classifyStructureSignificanceBand(0.74), "LOCAL");
    assert.equal(classifyStructureSignificanceBand(1.14), "STRUCTURAL");
    assert.equal(classifyStructureSignificanceBand(2.24), "EXTENDED");
  });

  it("17: missing metric handling", () => {
    const plan = buildChartAnnotationPlan(
      snapWithPairs({
        latestHighPairMetrics: null,
        latestLowPairMetrics: null,
        activeLegMetrics: null,
      }),
      flatCandles(100, 1)
    );
    assert.match(plan.structureFoot.highPairText, /N\/A/);
    assert.match(plan.structureFoot.activeLegText, /N\/A/);
    assert.equal(formatSignedPct(null), "N/A");
    assert.equal(classifyStructureSignificanceBand(null), null);
  });

  it("18–20: dynamic BULLISH BEARISH NEUTRAL trend explanations", () => {
    assert.equal(
      buildTrendDecisionExplanation(snapWithPairs({ trendContext: "BULLISH" })),
      "HH + HL + last swing HIGH → BULLISH"
    );
    assert.equal(
      buildTrendDecisionExplanation(
        snapWithPairs({
          trendContext: "BEARISH",
          highStructureLabels: ["LH"],
          lowStructureLabels: ["LL"],
          latestConfirmedSwingType: "LOW",
        })
      ),
      "LH + LL + last swing LOW → BEARISH"
    );
    assert.equal(
      buildTrendDecisionExplanation(
        snapWithPairs({
          trendContext: "NEUTRAL",
          highStructureLabels: ["HH"],
          lowStructureLabels: ["LL"],
          latestConfirmedSwingType: "LOW",
        })
      ),
      "HH + LL → mixed structure → NEUTRAL"
    );
    assert.equal(
      buildTrendDecisionExplanation(
        snapWithPairs({
          trendContext: "NEUTRAL",
          latestConfirmedSwingType: "LOW",
        })
      ),
      "HH + HL + last swing LOW → NEUTRAL"
    );
  });

  it("21: last-swing display", () => {
    const plan = buildChartAnnotationPlan(
      snapWithPairs({ latestConfirmedSwingType: "HIGH" }),
      flatCandles(100, 1)
    );
    assert.equal(plan.structureFoot.lastSwingText, "Last confirmed swing: HIGH");
  });

  it("connectors: exactly two pair connectors for latest high and low", () => {
    const plan = buildChartAnnotationPlan(snapWithPairs({}), flatCandles(100, 100));
    assert.equal(plan.connectors.length, 2);
    assert.deepEqual(
      plan.connectors.map((c) => c.kind).sort(),
      ["HIGH_PAIR", "LOW_PAIR"]
    );
  });

  it("22: opportunity detector output unchanged when visual metrics present on snapshot", () => {
    const mockTf = (
      timeframeId: "4H" | "1H" | "15M" | "5M",
      trend: "BULLISH" | "BEARISH" | "NEUTRAL"
    ): OpportunityTimeframeStructureSnapshot => ({
      timeframeId,
      trendContext: trend,
      evaluationBarIndex: 99,
      evaluationTimestampUtc: "2026-01-01T00:00:00.000Z",
      evaluationPrice: 100,
      highStructureLabels: ["HH"],
      lowStructureLabels: ["HL"],
      latestConfirmedSwingType: "LOW",
      structurePairCount: 1,
      bosCount: 0,
      chochCount: 0,
      latestSpineHigh: { kind: "HH", barIndex: 90, price: 110 },
      latestSpineLow: { kind: "HL", barIndex: 80, price: 90 },
      latestHighPair: null,
      latestLowPair: null,
      latestHighPairMetrics: {
        pctChange: 0.5,
        atrNormalized: 2,
        barsBetween: 7,
        significanceBand: "EXTENDED",
      },
      latestLowPairMetrics: {
        pctChange: -0.2,
        atrNormalized: 0.3,
        barsBetween: 5,
        significanceBand: "MICRO",
      },
      activeLegMetrics: {
        atrNormalized: 2.5,
        bars: 11,
        significanceBand: "EXTENDED",
      },
      latestBosDirection: null,
      latestBosBarIndex: null,
      latestChochDirection: null,
      latestChochBarIndex: null,
      summaryLine: `${timeframeId} ${trend}`,
      location: null,
      liquiditySummary: "—",
    });
    const snap: OpportunityStructuralSnapshot = {
      eventSignature: "sig",
      timeframes: {
        "4H": mockTf("4H", "NEUTRAL"),
        "1H": mockTf("1H", "BULLISH"),
        "15M": mockTf("15M", "BULLISH"),
        "5M": mockTf("5M", "BEARISH"),
      },
    };
    const opp = detectOpportunitiesForSymbol({
      symbol: "BTCUSDT",
      structuralSnapshot: snap,
      previousMarketContext4h: null,
      nowUtc: "2026-01-01T12:00:00.000Z",
    });
    assert.ok(opp);
    assert.equal(opp!.alertLevel, "WATCH");
    assert.equal(opp!.patternId, "PULLBACK_WATCH_BULLISH");
  });

  it("integration: buildTimeframeStructureSnapshot computes pair metrics from MSL pairs", () => {
    const candles = flatCandles(120, 100);
    for (let i = 0; i < candles.length; i++) {
      const wave = Math.sin(i / 8) * 5;
      candles[i] = {
        ...candles[i]!,
        open: 100 + wave,
        high: 102 + wave,
        low: 98 + wave,
        close: 100 + wave,
      };
    }
    const snap = buildTimeframeStructureSnapshot("1H", candles);
    if (snap.latestHighPair && snap.latestHighPairMetrics) {
      assert.equal(
        snap.latestHighPairMetrics.barsBetween,
        snap.latestHighPair.latest.barIndex! - snap.latestHighPair.previous.barIndex!
      );
      assert.ok(snap.latestHighPairMetrics.atrNormalized == null || snap.latestHighPairMetrics.atrNormalized >= 0);
    }
  });
});
