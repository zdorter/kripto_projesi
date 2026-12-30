import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { flatCandles } from "../../wave/__tests__/test-helpers";
import { buildStructuralSnapshotFromCandles } from "../opportunity-radar-structure";
import {
  buildLongManualReviewModel,
  buildLongReviewOverallSummary,
  parseLongReviewOverallSummary,
  classifyMtfLongPattern,
  describe15mPullbackContext,
  describe15mPullbackStructureNarrative,
  describe1hSetupContext,
  describe1hStructuralEvidenceNarrative,
  describe4hLongContext,
  describe5mTimingContext,
  describe5mTimingNarrative,
  interpretPairVsLeg,
  longInvalidationFromTf,
  selectLongInvalidationReference,
  validateLongReviewModel,
} from "../opportunity-radar-long-review";
import {
  evaluateOpportunityCandidatesFromCandles,
} from "../opportunity-radar-evaluator";
import { renderLongManualReviewHtml } from "../../browser/opportunity-radar-long-review-panel";
import { renderSymbolOverviewDetailHtml } from "../../browser/opportunity-radar-page";
import type {
  OpportunityRadarSymbol,
  OpportunityStructuralSnapshot,
  OpportunityTimeframeStructureSnapshot,
} from "../opportunity-radar-types";

function wave(n: number) {
  const c = flatCandles(n, 100);
  for (let i = 0; i < c.length; i++) {
    const w = Math.sin(i / 7) * 6;
    c[i] = { ...c[i]!, open: 100 + w, high: 104 + w, low: 96 + w, close: 100 + w };
  }
  return c;
}

function mockSnap(
  partial: Partial<Record<"4H" | "1H" | "15M" | "5M", Partial<OpportunityTimeframeStructureSnapshot>>>
): OpportunityStructuralSnapshot {
  const base = (tf: "4H" | "1H" | "15M" | "5M", trend: "BULLISH" | "BEARISH" | "NEUTRAL") =>
    ({
      timeframeId: tf,
      trendContext: trend,
      evaluationBarIndex: 99,
      evaluationTimestampUtc: "2026-01-01T00:00:00.000Z",
      evaluationPrice: 100,
      highStructureLabels: trend === "BEARISH" ? ["LH"] : ["HH"],
      lowStructureLabels: trend === "BEARISH" ? ["LL"] : ["HL"],
      latestConfirmedSwingType: "HIGH" as const,
      structurePairCount: 1,
      bosCount: 0,
      chochCount: 0,
      latestSpineHigh: null,
      latestSpineLow: null,
      latestHighPair: null,
      latestLowPair: null,
      latestHighPairMetrics: null,
      latestLowPairMetrics: null,
      activeLegMetrics: null,
      latestBosDirection: null,
      latestBosBarIndex: null,
      latestChochDirection: null,
      latestChochBarIndex: null,
      summaryLine: `${tf} ${trend}`,
      location: {
        timeframeId: tf,
        classification: "MID_STRUCTURE_REGION",
        referenceSh: 110,
        referenceSl: 90,
        referenceShBar: 90,
        referenceSlBar: 80,
        source: "test",
        note: "test",
      },
      liquiditySummary: "—",
    }) satisfies OpportunityTimeframeStructureSnapshot;

  const defaults = {
    "4H": base("4H", "NEUTRAL"),
    "1H": base("1H", "NEUTRAL"),
    "15M": base("15M", "NEUTRAL"),
    "5M": base("5M", "NEUTRAL"),
  };
  for (const tf of ["4H", "1H", "15M", "5M"] as const) {
    if (partial[tf]) {
      defaults[tf] = { ...defaults[tf], ...partial[tf] };
    }
  }
  return { eventSignature: "test", timeframes: defaults };
}

describe("opportunity-radar LONG manual review layer", () => {
  it("1: 4H LONG context wording", () => {
    assert.match(describe4hLongContext("BULLISH"), /supports LONG review/);
    assert.match(describe4hLongContext("NEUTRAL"), /requires additional confirmation/);
    assert.match(describe4hLongContext("BEARISH"), /conflicts with LONG review/);
  });

  it("2: 1H structural evidence wording (no classifier)", () => {
    assert.match(describe1hStructuralEvidenceNarrative("BULLISH"), /setup quality is determined from the full structure/);
    assert.match(describe1hStructuralEvidenceNarrative("NEUTRAL"), /no clear setup evidence/);
    assert.match(describe1hStructuralEvidenceNarrative("BEARISH"), /setup evidence is currently weak/);
    assert.equal(describe1hSetupContext("BULLISH"), describe1hStructuralEvidenceNarrative("BULLISH"));
    assert.doesNotMatch(describe1hStructuralEvidenceNarrative("BULLISH"), /SUPPORTIVE|NOT_SUPPORTIVE/);
  });

  it("3: 15M pullback structure narrative", () => {
    assert.match(
      describe15mPullbackStructureNarrative("LH", "HL", "NEUTRAL"),
      /potential pullback structure; resolution is not confirmed/
    );
    assert.match(
      describe15mPullbackStructureNarrative("LH", "LL", "BEARISH"),
      /weakening; pullback may be developing into structural failure/
    );
    assert.match(
      describe15mPullbackStructureNarrative("HH", "HL", "BULLISH"),
      /pullback resolution is not established/
    );
    assert.doesNotMatch(
      describe15mPullbackStructureNarrative("HH", "HL", "BULLISH"),
      /pullback resolved|resolution is confirmed/i
    );
  });

  it("4: 5M timing narrative", () => {
    assert.match(describe5mTimingNarrative("BEARISH", null, null), /no clear lower-timeframe reversal/);
    assert.match(describe5mTimingNarrative("NEUTRAL", null, null), /no timing confirmation/);
    assert.match(
      describe5mTimingNarrative("BULLISH", "HH", "HL"),
      /improving, but confirmation is not established/
    );
    assert.equal(describe5mTimingContext("NEUTRAL"), describe5mTimingNarrative("NEUTRAL", null, null));
  });

  it("4b: overall LONG REVIEW summary and 4H NOT_SUPPORTIVE case", () => {
    const snap = mockSnap({
      "4H": {
        trendContext: "BULLISH",
        longContext: {
          ruleId: "OR_4H_LONG_CONTEXT_V1",
          mslTrend: "BULLISH",
          label: "NOT_SUPPORTIVE",
          decisionTrend: "NEUTRAL",
          reason: "test",
          appliedRule: "R4H-2",
          alignedWithMsl: false,
        },
        highStructureLabels: ["HH"],
        lowStructureLabels: ["HL"],
      },
      "1H": { trendContext: "NEUTRAL", highStructureLabels: ["LH"], lowStructureLabels: ["LL"] },
      "15M": { trendContext: "NEUTRAL", highStructureLabels: ["LH"], lowStructureLabels: ["HL"] },
      "5M": { trendContext: "NEUTRAL", highStructureLabels: ["LH"], lowStructureLabels: ["LL"] },
    });
    const summary = buildLongReviewOverallSummary(snap);
    assert.match(summary, /LONG context is NOT_SUPPORTIVE/);
    assert.match(summary, /NO CLEAR LONG STRUCTURE/);
    const html = renderLongManualReviewHtml(snap);
    assert.match(html, /Overall reading/);
    assert.match(html, /or-long-overall-conclusion/);
    assert.match(html, /NO CLEAR LONG STRUCTURE/);
    assert.match(html, /or-long-tf-card-4h/);
    assert.match(html, /or-long-tf-compact-line/);
    assert.match(html, /STRUCTURAL SETUP EVIDENCE/);
    assert.match(html, /PULLBACK STRUCTURE/);
    assert.doesNotMatch(html, /PULLBACK_IN_PROGRESS|PULLBACK_RESOLUTION|STRUCTURAL_FAILURE/);
    assert.doesNotMatch(html, /1H SETUP: SUPPORTIVE/);
  });

  it("4d: representative cases A B C overall copy", () => {
    const caseA = mockSnap({
      "4H": {
        trendContext: "BULLISH",
        longContext: {
          ruleId: "OR_4H_LONG_CONTEXT_V1",
          mslTrend: "BULLISH",
          label: "NOT_SUPPORTIVE",
          decisionTrend: "NEUTRAL",
          reason: "t",
          appliedRule: "R",
          alignedWithMsl: false,
        },
      },
      "1H": { trendContext: "NEUTRAL", highStructureLabels: ["LH"], lowStructureLabels: ["LL"] },
      "15M": { trendContext: "NEUTRAL", highStructureLabels: ["LH"], lowStructureLabels: ["HL"] },
      "5M": { trendContext: "NEUTRAL" },
    });
    const a = buildLongReviewOverallSummary(caseA);
    assert.match(a, /NOT_SUPPORTIVE/);
    assert.match(a, /NO CLEAR LONG STRUCTURE/);
    const parsedA = parseLongReviewOverallSummary(a);
    assert.equal(parsedA.conclusion, "NO CLEAR LONG STRUCTURE.");

    const caseB = mockSnap({
      "4H": {
        trendContext: "BULLISH",
        longContext: {
          ruleId: "OR_4H_LONG_CONTEXT_V1",
          mslTrend: "BULLISH",
          label: "SUPPORTIVE",
          decisionTrend: "BULLISH",
          reason: "t",
          appliedRule: "R",
          alignedWithMsl: true,
        },
      },
      "1H": { trendContext: "BULLISH" },
      "15M": { trendContext: "NEUTRAL", highStructureLabels: ["LH"], lowStructureLabels: ["HL"] },
      "5M": { trendContext: "BULLISH", highStructureLabels: ["HH"], lowStructureLabels: ["HL"] },
    });
    const b = buildLongReviewOverallSummary(caseB);
    assert.match(b, /supports LONG review/);
    assert.match(b, /bullish structural evidence/);
    assert.match(b, /potential pullback structure/);
    assert.doesNotMatch(b, /LONG signal|SIGNAL/i);

    const caseC = mockSnap({
      "4H": {
        trendContext: "BULLISH",
        longContext: {
          ruleId: "OR_4H_LONG_CONTEXT_V1",
          mslTrend: "BULLISH",
          label: "SUPPORTIVE",
          decisionTrend: "BULLISH",
          reason: "t",
          appliedRule: "R",
          alignedWithMsl: true,
        },
      },
      "1H": { trendContext: "BEARISH", highStructureLabels: ["LH"], lowStructureLabels: ["LL"] },
      "15M": { trendContext: "BEARISH", highStructureLabels: ["LH"], lowStructureLabels: ["LL"] },
      "5M": { trendContext: "BEARISH" },
    });
    const c = buildLongReviewOverallSummary(caseC);
    assert.match(c, /supports LONG review|4H context supports/);
    assert.match(c, /weakening structure/);
  });

  it("4c: 4H SUPPORTIVE supportive summary path", () => {
    const snap = mockSnap({
      "4H": {
        trendContext: "BULLISH",
        longContext: {
          ruleId: "OR_4H_LONG_CONTEXT_V1",
          mslTrend: "BULLISH",
          label: "SUPPORTIVE",
          decisionTrend: "BULLISH",
          reason: "test",
          appliedRule: "R4H-5",
          alignedWithMsl: true,
        },
      },
      "1H": { trendContext: "BULLISH" },
      "15M": { trendContext: "NEUTRAL", highStructureLabels: ["LH"], lowStructureLabels: ["HL"] },
      "5M": { trendContext: "BULLISH", highStructureLabels: ["HH"], lowStructureLabels: ["HL"] },
    });
    const summary = buildLongReviewOverallSummary(snap);
    assert.match(summary, /4H context supports LONG review/);
    assert.match(summary, /Lower-timeframe confirmation is still developing/);
    assert.doesNotMatch(summary, /LONG signal|SIGNAL|BUY NOW/i);
  });

  it("5–8: MTF states", () => {
    assert.equal(
      classifyMtfLongPattern("BULLISH", "BULLISH", "BEARISH", "BEARISH").pattern,
      "HTF_ALIGNED_LTF_PULLBACK"
    );
    assert.equal(
      classifyMtfLongPattern("BEARISH", "BULLISH", "BULLISH", "BULLISH").pattern,
      "HTF_CONFLICT"
    );
    assert.equal(
      classifyMtfLongPattern("NEUTRAL", "BULLISH", "BULLISH", "BULLISH").pattern,
      "HTF_NOT_CONFIRMED"
    );
  });

  it("9: pair-vs-leg interpretation", () => {
    const text = interpretPairVsLeg(
      {
        pctChange: 0.03,
        atrNormalized: 0.07,
        barsBetween: 10,
        significanceBand: "MICRO",
      },
      null,
      {
        atrNormalized: 2.36,
        bars: 1,
        significanceBand: "EXTENDED",
      }
    );
    assert.match(text, /Small latest high step/);
    assert.match(text, /much larger leg/);
  });

  it("10–11: invalidation reference", () => {
    const t = mockSnap({
      "1H": {
        latestLowPair: {
          structureLabel: "HL",
          previous: { kind: "SL", barIndex: 70, price: 90 },
          latest: { kind: "HL", barIndex: 80, price: 95 },
        },
      },
    }).timeframes["1H"];
    assert.ok(longInvalidationFromTf(t)?.includes("HL"));
    const none = mockSnap({}).timeframes["1H"];
    none.location = null;
    none.latestLowPair = null;
    none.latestSpineLow = null;
    assert.equal(longInvalidationFromTf(none), null);
    const noRef = mockSnap({});
    for (const tf of ["4H", "1H", "15M", "5M"] as const) {
      noRef.timeframes[tf].location = null;
      noRef.timeframes[tf].latestLowPair = null;
      noRef.timeframes[tf].latestSpineLow = null;
    }
    assert.match(
      selectLongInvalidationReference(noRef),
      /No clear LONG structural invalidation/
    );
  });

  it("12: no-opportunity detail includes LONG review", () => {
    const byTf = {
      "4H": wave(100),
      "1H": wave(100),
      "15M": wave(100),
      "5M": wave(100),
    };
    const snap = buildStructuralSnapshotFromCandles(byTf, "BTCUSDT");
    const html = renderSymbolOverviewDetailHtml(
      {
        symbol: "BTCUSDT",
        coinLabel: "BTC",
        trend4h: "NEUTRAL",
        trend1h: "NEUTRAL",
        trend15m: "NEUTRAL",
        trend5m: "NEUTRAL",
        currentOpportunityLevel: null,
        mtfContext: "NO CLEAR SETUP",
        locationLabel: "—",
        liquidityLabel: "—",
        eventLabel: "—",
        scanStatus: "OK",
        structuralSnapshot: snap,
        latestStoredRecord: null,
        scanError: null,
      },
      { evaluatedAtUtc: "t", structuralSnapshot: snap },
      null
    );
    assert.match(html, /LONG REVIEW/);
    assert.match(html, /4H LONG CONTEXT/);
    assert.match(html, /LONG context:/);
    assert.match(html, /or-long-mtf-cards/);
    assert.match(html, /aria-label="4H and 1H LONG review"/);
    assert.match(html, /aria-label="15M and 5M LONG review"/);
    assert.match(html, /or-long-tf-card-role">LONG CONTEXT/);
    assert.match(html, /or-long-tf-card-role">STRUCTURAL SETUP EVIDENCE/);
    assert.match(html, /or-long-tf-card-role">PULLBACK STRUCTURE/);
  });

  it("13: opportunity result unchanged", () => {
    const byTf = {
      "4H": wave(100),
      "1H": wave(100),
      "15M": wave(100),
      "5M": wave(100),
    };
    const symbol = "BTCUSDT" as OpportunityRadarSymbol;
    const opts = { nowUtc: "2026-01-01T12:00:00.000Z" };
    const a = evaluateOpportunityCandidatesFromCandles(symbol, byTf, opts);
    buildLongManualReviewModel(buildStructuralSnapshotFromCandles(byTf, "BTCUSDT"));
    renderLongManualReviewHtml(buildStructuralSnapshotFromCandles(byTf, "BTCUSDT"));
    const b = evaluateOpportunityCandidatesFromCandles(symbol, byTf, opts);
    assert.deepEqual(
      a.map((x) => x?.alertLevel ?? null),
      b.map((x) => x?.alertLevel ?? null)
    );
  });

  it("14: no forbidden trading terms in review copy", () => {
    const model = buildLongManualReviewModel(
      mockSnap({
        "4H": { trendContext: "BULLISH" },
        "1H": { trendContext: "BULLISH" },
        "15M": { trendContext: "BEARISH" },
        "5M": { trendContext: "BEARISH" },
      })
    );
    validateLongReviewModel(model);
    const html = renderLongManualReviewHtml(
      mockSnap({
        "4H": { trendContext: "BULLISH" },
        "1H": { trendContext: "BULLISH" },
        "15M": { trendContext: "BEARISH" },
        "5M": { trendContext: "BEARISH" },
      })
    );
    assert.doesNotMatch(html, /\b(BUY NOW|LONG NOW|SIGNAL)\b/i);
    assert.doesNotMatch(html, /\bENTER NOW\b/i);
  });
});
