/**
 * Phase 7 bug-fix pass — recompute research and emit before/after JSON + markdown stub.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import {
  OPPORTUNITY_RADAR_SYMBOLS,
  buildMultiSymbolStructuralResearch,
  PHASE7_ORIGINAL_BTC4H_BASELINE,
} from "../src/opportunity-radar/opportunity-radar-structural-level-research";

function delta(a: number | null, b: number | null): number | null {
  if (a == null || b == null) {
    return null;
  }
  return b - a;
}

async function main(): Promise<void> {
  mkdirSync("out", { recursive: true });
  mkdirSync("docs", { recursive: true });
  const provider = new BinanceFuturesOhlcvProvider();
  const map = new Map();
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    map.set(symbol, await fetchOpportunityRadarCandles(provider, symbol));
  }
  const report = buildMultiSymbolStructuralResearch(map);
  writeFileSync("out/or-structural-support-resistance-research.json", JSON.stringify(report, null, 2));

  const before = PHASE7_ORIGINAL_BTC4H_BASELINE;
  const m = report.btc4hMetrics;
  const after = {
    rawCandidates: report.primary.rawCandidates,
    deduplicatedCandidates: report.primary.deduplicatedCandidates,
    supportCandidates: report.primary.supportCandidates,
    resistanceCandidates: report.primary.resistanceCandidates,
    touchVisitRate: m.touchVisitRate,
    reactionRate05: m.reactionRate05,
    medianReactionAtr: m.medianReactionAtr,
    p75ReactionAtr: m.p75ReactionAtr,
    p90ReactionAtr: m.p90ReactionAtr,
    breakRate: m.breakRate,
    flipRate: m.flipRate,
    medianWickVisits: m.medianWickVisits,
    sdConfluenceRate: m.sdConfluenceRate,
    activeSdConfluenceRate: m.activeSdConfluenceRate,
    futureRelevanceT3: m.futureRelevance["T+3"],
    futureRelevanceT6: m.futureRelevance["T+6"],
    futureRelevanceT12: m.futureRelevance["T+12"],
    futureRelevanceT24: m.futureRelevance["T+24"],
  };

  const comparison = {
    rawCandidates: { before: before.rawCandidates, after: after.rawCandidates, delta: delta(before.rawCandidates, after.rawCandidates) },
    deduplicatedCandidates: {
      before: before.deduplicatedCandidates,
      after: after.deduplicatedCandidates,
      delta: delta(before.deduplicatedCandidates, after.deduplicatedCandidates),
    },
    supportCandidates: { before: "NOT_REPORTED", after: after.supportCandidates },
    resistanceCandidates: { before: "NOT_REPORTED", after: after.resistanceCandidates },
    touchRate: {
      before: before.touchRate,
      after: after.touchVisitRate,
      note: "Renamed touchVisitRate; per-visit not per-candle",
    },
    reactionRate05: { before: before.reactionRate05, after: after.reactionRate05, delta: delta(before.reactionRate05, after.reactionRate05) },
    medianReactionAtr: { before: before.medianReactionAtr, after: after.medianReactionAtr, delta: delta(before.medianReactionAtr, after.medianReactionAtr) },
    p75ReactionAtr: { before: before.p75ReactionAtr, after: after.p75ReactionAtr, delta: delta(before.p75ReactionAtr, after.p75ReactionAtr) },
    p90ReactionAtr: { before: before.p90ReactionAtr, after: after.p90ReactionAtr, delta: delta(before.p90ReactionAtr, after.p90ReactionAtr) },
    breakRate: {
      before: before.breakRate,
      after: after.breakRate,
      note: "Before: mean break-bars/candidate (~47). After: fraction candidates broken (0–1). NOT_COMPARABLE scale.",
    },
    flipRate: {
      before: before.flipRate,
      after: after.flipRate,
      note: "Before: mean flip events/candidate. After: fraction candidates flipped (0–1). NOT_COMPARABLE scale.",
    },
    medianTouches: {
      before: before.medianTouches,
      after: after.medianWickVisits,
      note: "After uses wick visit count",
    },
    sdConfluenceRate: { before: before.sdConfluenceRate, after: after.sdConfluenceRate, delta: delta(before.sdConfluenceRate, after.sdConfluenceRate) },
    activeSdConfluenceRate: { before: "NOT_REPORTED", after: after.activeSdConfluenceRate },
    futureRelevanceT3: { before: before.futureRelevanceT3, after: after.futureRelevanceT3, delta: delta(before.futureRelevanceT3, after.futureRelevanceT3) },
    futureRelevanceT6: { before: before.futureRelevanceT6, after: after.futureRelevanceT6, delta: delta(before.futureRelevanceT6, after.futureRelevanceT6) },
    futureRelevanceT12: { before: before.futureRelevanceT12, after: after.futureRelevanceT12, delta: delta(before.futureRelevanceT12, after.futureRelevanceT12) },
    futureRelevanceT24: { before: before.futureRelevanceT24, after: after.futureRelevanceT24, delta: delta(before.futureRelevanceT24, after.futureRelevanceT24) },
  };

  const payload = {
    schemaVersion: "SSR_PHASE7_BUG_FIX_V1",
    generatedAtUtc: new Date().toISOString(),
    fixesApplied: [
      "P7-AUD-001",
      "P7-AUD-002",
      "P7-AUD-003",
      "P7-AUD-004",
      "P7-AUD-005",
      "P7-AUD-006",
      "P7-AUD-007",
      "P7-AUD-008",
      "P7-AUD-009",
      "P7-AUD-010",
      "P7-AUD-011",
      "P7-AUD-012",
      "P7-AUD-013",
      "P7-AUD-015",
      "P7-AUD-016",
      "P7-AUD-017",
      "P7-AUD-018",
    ],
    classification: {
      "P7-AUD-010": "FIXED_BUG",
      "P7-AUD-014": "FIXED_BUG",
      "P7-AUD-019": "RESEARCH_LIMITATION",
      "P7-RL-001": "RESEARCH_LIMITATION",
    },
    comparison,
    d1: report.d1Analysis,
    d2: report.d2Analysis,
    d1D2Relationship: report.d1D2Relationship,
    ssrDistinctConcept: report.ssrDistinctConcept,
    productionImplementationAllowed: report.productionImplementationAllowed,
    report,
  };
  writeFileSync("out/or-structural-support-resistance-phase7-bug-fix.json", JSON.stringify(payload, null, 2));
  console.log("Bug-fix report written to out/or-structural-support-resistance-phase7-bug-fix.json");
  console.log(`D1 bestExplanation: ${report.d1Analysis.bestExplanation}`);
  console.log(`D2 bestExplanation: ${report.d2Analysis.bestExplanation}`);
  console.log(`Raw ${before.rawCandidates} -> ${after.rawCandidates}`);
  console.log(`Dedup ${before.deduplicatedCandidates} -> ${after.deduplicatedCandidates}`);
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
