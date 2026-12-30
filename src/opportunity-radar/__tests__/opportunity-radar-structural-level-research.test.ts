import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  analyzeManualBandStructural,
  assessD1D2Relationship,
  buildStructuralLevelResearchReport,
  compareGeometryModelsOnSeries,
  computeCandidateMetrics,
  dedupeStructuralCandidates,
  generateSwingStructuralCandidates,
  geometryFromModel,
  maximumFavorableExcursionAtr,
  reactionCountAt,
  summarizeRepeatedReactionBuckets,
  touchMatches,
} from "../opportunity-radar-structural-level-research";
import type { SupplyDemandCandidate } from "../opportunity-radar-supply-demand-types";
import { closedEvaluationBarIndex } from "../opportunity-radar-config";

function c(open: number, close: number, t: number, lo?: number, hi?: number): Candle {
  return {
    time: t,
    open,
    close,
    low: lo ?? Math.min(open, close) - 50,
    high: hi ?? Math.max(open, close) + 50,
    volume: 1,
  };
}

function series(n: number, startPrice = 80000): Candle[] {
  const start = Date.parse("2026-09-01T00:00:00.000Z");
  const out: Candle[] = [];
  let p = startPrice;
  for (let i = 0; i < n; i++) {
    const o = p;
    p += Math.sin(i / 6) * 500;
    out.push(c(o, p, start + i * 4 * 60 * 60 * 1000));
  }
  return out;
}

describe("Structural Support/Resistance research", () => {
  it("geometry models produce ranges", () => {
    const band = geometryFromModel("BAND_ATR", 76000, 1000);
    assert.ok(band.upper > band.lower);
    assert.equal(geometryFromModel("POINT", 76000, 1000).lower, 76000);
  });

  it("touch variants differ", () => {
    const range = { lower: 75900, upper: 76100, midpoint: 76000 };
    const wick = c(76200, 76300, 1, 76050, 76400);
    const far = c(77000, 77100, 2, 76900, 77200);
    assert.equal(touchMatches(wick, range, "TOUCH_WICK"), true);
    assert.equal(touchMatches(far, range, "TOUCH_WICK"), false);
  });

  it("generates swing candidates without lookahead on formation bar", () => {
    const candles = series(200);
    const evalBar = closedEvaluationBarIndex(candles.length);
    const raw = generateSwingStructuralCandidates("BTCUSDT", "4H", candles, evalBar);
    for (const r of raw) {
      assert.ok(r.formedAtBar >= r.originIndex);
      assert.ok(r.formedAtBar <= evalBar);
    }
    const report = buildStructuralLevelResearchReport({
      symbol: "BTCUSDT",
      candlesByTf: { "4H": candles, "1H": candles, "15M": candles, "5M": candles },
    });
    assert.ok(report.primary.rawCandidates >= 0);
  });

  it("deduplicates nearby levels", () => {
    const fake = [
      {
        candidateId: "a",
        side: "SUPPORT" as const,
        symbol: "BTCUSDT" as const,
        timeframeId: "4H" as const,
        formedAtBar: 10,
        formationAtr: 1000,
        range: { lower: 76000, upper: 76100, midpoint: 76050 },
      },
      {
        candidateId: "b",
        side: "SUPPORT" as const,
        symbol: "BTCUSDT" as const,
        timeframeId: "4H" as const,
        formedAtBar: 20,
        formationAtr: 1000,
        range: { lower: 76020, upper: 76120, midpoint: 76070 },
      },
    ];
    const d = dedupeStructuralCandidates(fake as never, 0.35, 1000);
    assert.equal(d.length, 1);
  });

  it("reaction MFE forward window", () => {
    const candles = [
      c(80000, 80000, 1, 79900, 80100),
      c(80000, 76000, 2, 75800, 80100),
      c(76000, 77000, 3, 75900, 77100),
    ];
    const mfe = maximumFavorableExcursionAtr(candles, 1, "SUPPORT", 2, 500);
    assert.ok(mfe != null && mfe > 0);
  });

  it("compute metrics causal touches only after formedAtBar", () => {
    const candles = series(100);
    const evalBar = closedEvaluationBarIndex(candles.length);
    const raw = generateSwingStructuralCandidates("BTCUSDT", "4H", candles, evalBar);
    const cand = raw[0];
    if (!cand) {
      return;
    }
    const m = computeCandidateMetrics(cand, candles, evalBar, []);
    if (m.firstTouchBar != null) {
      assert.ok(m.firstTouchBar > cand.formedAtBar);
    }
  });

  it("D1 manual band analysis connects to phase 6C hypothesis", () => {
    const candles = series(120, 76000);
    const evalBar = closedEvaluationBarIndex(candles.length);
    const raw = generateSwingStructuralCandidates("BTCUSDT", "4H", candles, evalBar);
    const d1 = analyzeManualBandStructural("D1", candles, evalBar, [], raw);
    assert.equal(d1.bandId, "D1");
    assert.equal(d1.range.lower, 75700);
  });

  it("full BTC report builder on synthetic data", () => {
    const candles = series(120);
    const report = buildStructuralLevelResearchReport({
      symbol: "BTCUSDT",
      candlesByTf: { "4H": candles, "1H": candles, "15M": candles, "5M": candles },
    });
    assert.equal(report.productionCodeChanged, false);
    assert.ok(report.primary.rawCandidates >= report.primary.deduplicatedCandidates);
    assert.equal(report.geometryModelComparison.length, 4);
    assert.equal(report.repeatedReactionBuckets.length, 3);
  });

  it("compareGeometryModelsOnSeries covers all models", () => {
    const candles = series(160);
    const evalBar = closedEvaluationBarIndex(candles.length);
    const rows = compareGeometryModelsOnSeries("BTCUSDT", "4H", candles, evalBar);
    assert.equal(rows.length, 4);
    assert.ok(rows.every((r) => r.rawCandidates >= r.deduplicatedCandidates));
  });

  it("summarizeRepeatedReactionBuckets partitions candidates", () => {
    const metrics = [
      { reactionStats: [{ thresholdAtr: 0.5, forwardWindowBars: 12, reactionCount: 1 }] },
      { reactionStats: [{ thresholdAtr: 0.5, forwardWindowBars: 12, reactionCount: 3 }] },
    ] as never;
    const buckets = summarizeRepeatedReactionBuckets(metrics);
    assert.equal(buckets.reduce((a, b) => a + b.candidateCount, 0), 2);
    assert.equal(reactionCountAt(metrics[0], 0.5, 12), 1);
  });

  it("break and flip heuristics increment on close-through support", () => {
    const candles = [
      c(80000, 80000, 1, 79900, 80100),
      c(80000, 80000, 2, 79900, 80100),
      c(80000, 79000, 3, 78800, 80100),
      c(79000, 80500, 4, 78900, 80600),
    ];
    const cand = {
      candidateId: "x",
      side: "SUPPORT" as const,
      formedAtBar: 1,
      formationAtr: 500,
      range: { lower: 79500, upper: 79600, midpoint: 79550 },
    };
    const m = computeCandidateMetrics(cand as never, candles, 3, []);
    assert.equal(m.broken, true);
  });

  it("S/D confluence marks overlapping demand", () => {
    const candles = series(80);
    const evalBar = closedEvaluationBarIndex(candles.length);
    const raw = generateSwingStructuralCandidates("BTCUSDT", "4H", candles, evalBar);
    const cand = raw[0];
    if (!cand) {
      return;
    }
    const sd = [
      {
        type: "DEMAND",
        zoneLower: cand.range.lower - 10,
        zoneUpper: cand.range.upper + 10,
      },
    ] as SupplyDemandCandidate[];
    const m = computeCandidateMetrics(cand, candles, evalBar, sd);
    assert.equal(m.sdConfluence, "SSR_SD_CONFLUENCE");
  });

  it("assessD1D2Relationship detects level plus SD split", () => {
    const d1 = {
      range: { lower: 75700, upper: 76500 },
      wickVisitCount: 10,
      wickTouchCount: 10,
      structuralCandidateExists: true,
      iouWithBestDemand: 0.02,
      bestExplanation: "SSR",
      ssrEvidence: "YES",
      sdEvidence: "NO",
    } as never;
    const d2 = {
      range: { lower: 76500, upper: 77600 },
      wickVisitCount: 30,
      wickTouchCount: 30,
      structuralCandidateExists: true,
      iouWithBestDemand: 0.83,
      bestExplanation: "S_AND_D",
      ssrEvidence: "YES",
      sdEvidence: "YES",
    } as never;
    assert.equal(assessD1D2Relationship(d1, d2), "ONE_SSR_PLUS_ONE_SD");
  });

  it("assessD1D2Relationship SSR + CONFLUENCE is not collapsed to ONE_REGION", () => {
    const d1 = {
      range: { lower: 75700, upper: 76500 },
      wickVisitCount: 6,
      bestExplanation: "SSR",
      ssrEvidence: "YES",
      sdEvidence: "NO",
      structuralCandidateExists: true,
    } as never;
    const d2 = {
      range: { lower: 76500, upper: 77600 },
      wickVisitCount: 6,
      bestExplanation: "CONFLUENCE",
      ssrEvidence: "YES",
      sdEvidence: "YES",
      structuralCandidateExists: true,
    } as never;
    assert.equal(assessD1D2Relationship(d1, d2), "ONE_SSR_PLUS_ONE_SD");
  });

  it("breakRate and flipRate from report metrics stay within 0–1", () => {
    const candles = series(120);
    const report = buildStructuralLevelResearchReport({
      symbol: "BTCUSDT",
      candlesByTf: { "4H": candles, "1H": candles, "15M": candles, "5M": candles },
    });
    assert.ok(report.btc4hMetrics.breakRate >= 0 && report.btc4hMetrics.breakRate <= 1);
    assert.ok(report.btc4hMetrics.flipRate >= 0 && report.btc4hMetrics.flipRate <= 1);
  });
});
