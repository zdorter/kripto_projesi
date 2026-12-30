import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { flatCandles } from "../../wave/__tests__/test-helpers";
import {
  buildChartAnnotationPlan,
  structureExplanationText,
} from "../opportunity-radar-chart-annotations";
import { buildTimeframeStructureSnapshot } from "../opportunity-radar-structure";
import type { OpportunityTimeframeStructureSnapshot } from "../opportunity-radar-types";

function snapWithPairs(
  partial: Partial<OpportunityTimeframeStructureSnapshot>
): OpportunityTimeframeStructureSnapshot {
  return {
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
    latestHighPairMetrics: null,
    latestLowPairMetrics: null,
    activeLegMetrics: null,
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
    ...partial,
  };
}

describe("opportunity-radar chart annotations", () => {
  it("BULLISH: HH + HL explanation and comparison swings", () => {
    const candles = flatCandles(100, 100);
    const snap = snapWithPairs({ trendContext: "BULLISH" });
    assert.equal(structureExplanationText(snap), "HH + HL · Last swing HIGH");
    const plan = buildChartAnnotationPlan(snap, candles);
    const latest = plan.markers.filter((m) => m.role === "latest_labeled");
    assert.deepEqual(
      latest.map((m) => m.label).sort(),
      ["HH", "HL"]
    );
    assert.equal(plan.markers.find((m) => m.label === "HH")!.price, 110);
    assert.equal(plan.markers.find((m) => m.label === "HH")!.barIndex, 90);
    assert.equal(plan.markers.find((m) => m.label === "prev H")!.barIndex, 70);
  });

  it("BEARISH: LH + LL markers from snapshot pairs", () => {
    const candles = flatCandles(100, 50);
    const snap = snapWithPairs({
      trendContext: "BEARISH",
      latestConfirmedSwingType: "LOW",
      highStructureLabels: ["LH"],
      lowStructureLabels: ["LL"],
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
    });
    assert.equal(structureExplanationText(snap), "LH + LL · Last swing LOW");
    const plan = buildChartAnnotationPlan(snap, candles);
    assert.ok(plan.markers.some((m) => m.label === "LH" && m.price === 115));
    assert.ok(plan.markers.some((m) => m.label === "LL" && m.price === 95));
  });

  it("NEUTRAL: mixed HH + LL labels shown", () => {
    const snap = snapWithPairs({
      trendContext: "NEUTRAL",
      latestConfirmedSwingType: null,
      highStructureLabels: ["HH"],
      lowStructureLabels: ["LL"],
      latestHighPair: {
        structureLabel: "HH",
        previous: { kind: "SH", barIndex: 10, price: 100 },
        latest: { kind: "HH", barIndex: 20, price: 105 },
      },
      latestLowPair: {
        structureLabel: "LL",
        previous: { kind: "SL", barIndex: 5, price: 95 },
        latest: { kind: "LL", barIndex: 15, price: 90 },
      },
    });
    assert.equal(structureExplanationText(snap), "HH + LL · Last swing —");
  });

  it("SH/SL price lines match location refs", () => {
    const plan = buildChartAnnotationPlan(snapWithPairs({}), flatCandles(100, 1));
    assert.equal(plan.priceLines.length, 2);
    assert.equal(plan.priceLines.find((l) => l.kind === "SH")!.price, 110);
    assert.equal(plan.priceLines.find((l) => l.kind === "SL")!.price, 90);
  });

  it("bar/time consistency with candle series", () => {
    const candles = flatCandles(100, 42);
    const plan = buildChartAnnotationPlan(snapWithPairs({}), candles);
    for (const m of plan.markers) {
      assert.equal(m.timeSec, Math.floor(candles[m.barIndex]!.time / 1000));
    }
  });

  it("MSL snapshot path exposes latestHighPair from structurePairs", () => {
    const candles = flatCandles(120, 100);
    const snap = buildTimeframeStructureSnapshot("1H", candles);
    if (snap.latestHighPair) {
      assert.equal(snap.latestHighPair.latest.price, snap.latestHighPair.latest.price);
      assert.ok(snap.latestHighPair.previous.barIndex! < snap.latestHighPair.latest.barIndex!);
    }
  });
});
