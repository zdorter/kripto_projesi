import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { flatCandles } from "../../wave/__tests__/test-helpers";
import {
  resolveThreeWayCohort,
  buildThreeWayBaselineTable,
  buildForwardPctTable,
  buildSubcohortForwardReport,
  extractNotSupportiveCases,
  caseKey,
} from "../opportunity-radar-4h-subcohort-forward-validation";
import type { EnrichedBullishEvaluation } from "../opportunity-radar-4h-supportive-research";
import {
  buildForwardStructuralCase,
  classifyForwardStructureTrajectory,
  computeForwardPathExcursion,
} from "../opportunity-radar-4h-forward-validation";
import { evaluateOpportunityCandidatesFromCandles } from "../opportunity-radar-evaluator";

function wave(n: number) {
  const c = flatCandles(n, 100);
  for (let i = 0; i < c.length; i++) {
    const w = Math.sin(i / 6) * 10;
    c[i] = { ...c[i]!, high: 115 + w, low: 85 + w, open: 100 + w, close: 100 + w };
  }
  return c;
}

function enriched(
  cohort: EnrichedBullishEvaluation["cohort"],
  sub: EnrichedBullishEvaluation["nonSupportiveSub"],
  iso: string
): EnrichedBullishEvaluation {
  return {
    symbol: "BTCUSDT",
    evalBarIndex4h: 50,
    evaluationTimestampUtc: iso,
    cohort,
    nonSupportiveSub: sub,
    decisionTrend: "BULLISH",
    professionalLongContext: cohort === "SUPPORTIVE" ? "SUPPORTIVE" : sub ?? "NEUTRAL",
    previous4hTrend: null,
    transition: "—",
    msl: { trend: "BULLISH", lastSwingType: "HIGH", latestHighLabel: "HH", latestLowLabel: "HL" },
    highPair: { label: "HH", atr: 1, percent: 1, bars: 5, band: "MICRO" },
    lowPair: { label: "HL", atr: 1, percent: 1, bars: 5, band: "MICRO" },
    highPairToLegAtrRatio: 0.5,
    lowPairToLegAtrRatio: 0.5,
    activeLeg: {
      direction: "DOWN",
      atr: 2,
      percent: 2,
      bars: 4,
      band: "LOCAL",
      startPrice: 110,
      endPrice: 90,
    },
    sequenceLast4: "—",
    sequenceLast6: "—",
    sequenceLast10: "—",
    rangeByWindow: {} as EnrichedBullishEvaluation["rangeByWindow"],
    pairLegCombo: "test",
    microBothPairs: true,
  };
}

describe("opportunity-radar 4h subcohort forward validation", () => {
  it("cohort separation SUPPORTIVE / NEUTRAL / NOT_SUPPORTIVE", () => {
    assert.equal(resolveThreeWayCohort("SUPPORTIVE", null), "SUPPORTIVE");
    assert.equal(resolveThreeWayCohort("NON_SUPPORTIVE", "NEUTRAL"), "NEUTRAL");
    assert.equal(resolveThreeWayCohort("NON_SUPPORTIVE", "NOT_SUPPORTIVE"), "NOT_SUPPORTIVE");
    assert.equal(resolveThreeWayCohort("NON_SUPPORTIVE", "OTHER"), "NEUTRAL");
  });

  it("checkpoint aggregation and priceBelowT0Sl", () => {
    const c = wave(160);
    const E = 80;
    const iso = new Date(c[E]!.time).toISOString();
    const e = enriched("NON_SUPPORTIVE", "NOT_SUPPORTIVE", iso);
    const fc = buildForwardStructuralCase(e, c);
    assert.ok(fc);
    const map = new Map([[caseKey(e.symbol, iso), e]]);
    const table = buildForwardPctTable([fc!], map, (row, off) =>
      row.outcomes.priceBelowT0Sl[off]
    );
    assert.equal(table.length, 5);
    assert.ok(table[0]!.nNotSupportive >= 0);
  });

  it("NOT_SUPPORTIVE case extraction", () => {
    const c = wave(160);
    const iso = new Date(c[80]!.time).toISOString();
    const e = enriched("NON_SUPPORTIVE", "NOT_SUPPORTIVE", iso);
    const fc = buildForwardStructuralCase(e, c)!;
    const rows = extractNotSupportiveCases([fc], new Map([[caseKey(e.symbol, iso), e]]));
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.symbol, "BTCUSDT");
    assert.ok(rows[0]!.checkpoints["T+1"]);
  });

  it("no-lookahead: T0 cohort from enriched only", () => {
    const c = wave(160);
    const iso = new Date(c[80]!.time).toISOString();
    const e = enriched("SUPPORTIVE", null, iso);
    const fc = buildForwardStructuralCase(e, c)!;
    const enrichedMap = new Map([[caseKey(e.symbol, iso), e]]);
    const report = buildSubcohortForwardReport({
      enriched: [e],
      forwardReport: {
        totalCases: 1,
        cases: [fc],
        evaluationTimeUtc: "t",
        sourceCohortPath: "p",
        extendedCandleLimit: 1000,
        forwardOffsets: [1, 3, 6, 12, 24],
        unavailableByOffset: {},
        cohortComparison: {},
        checkpointTables: {} as never,
        researchAnswers: {},
        limitations: [],
        nextResearch: [],
      },
      candlesBySymbol: { BTCUSDT: c },
      evaluationTimeUtc: "t",
      sources: { replay: "r", supportive: "s", forward: "f" },
    });
    assert.equal(report.sampleSizes.SUPPORTIVE, 1);
    assert.equal(report.notSupportiveCases.length, 0);
  });

  it("structure trajectory and path excursion helpers", () => {
    const c = wave(120);
    const exc = computeForwardPathExcursion(c, 50, 3, c[50]!.close);
    assert.ok(exc && exc.mfePct != null && exc.maePct != null);
    const traj = classifyForwardStructureTrajectory({
      t0: {
        offsetBars: 0,
        status: "OK",
        evalBarIndex: 50,
        evaluationTimestampUtc: "",
        mslTrend: "BULLISH",
        latestHighLabel: "LH",
        latestLowLabel: "LL",
        lastSwingType: "LOW",
        bosCount: 0,
        chochCount: 0,
        latestBos: null,
        latestChoch: null,
        activeLegDirection: "UP",
        activeLegBand: null,
        referenceSh: null,
        referenceSl: null,
        rangePosition299Pct: null,
        close: 100,
      },
      checkpointAvailable: true,
      trendStillBullish: true,
      trendBearish: false,
      stillHHHL: true,
    });
    assert.equal(traj, "STRUCTURE_IMPROVING");
  });

  it("evaluator regression", () => {
    const c = wave(100);
    const byTf = { "4H": c, "1H": c, "15M": c, "5M": c };
    const before = evaluateOpportunityCandidatesFromCandles("BTCUSDT", byTf);
    buildThreeWayBaselineTable([]);
    const after = evaluateOpportunityCandidatesFromCandles("BTCUSDT", byTf);
    assert.deepEqual(before, after);
  });
});
