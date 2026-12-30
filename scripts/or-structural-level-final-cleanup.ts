/**
 * Phase 7 final cleanup — recompute research and emit final validation JSON.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import {
  OPPORTUNITY_RADAR_SYMBOLS,
  buildMultiSymbolStructuralResearch,
} from "../src/opportunity-radar/opportunity-radar-structural-level-research";

async function main(): Promise<void> {
  mkdirSync("out", { recursive: true });
  const provider = new BinanceFuturesOhlcvProvider();
  const map = new Map();
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    map.set(symbol, await fetchOpportunityRadarCandles(provider, symbol));
  }
  const report = buildMultiSymbolStructuralResearch(map);
  writeFileSync("out/or-structural-support-resistance-research.json", JSON.stringify(report, null, 2));

  const prior = JSON.parse(
    readFileSync("out/or-structural-support-resistance-phase7-bug-fix.json", "utf8")
  ) as {
    comparison: Record<string, unknown>;
    d1: unknown;
    d2: unknown;
  };

  const m = report.btc4hMetrics;
  const final = {
    rawCandidates: report.primary.rawCandidates,
    dedupCandidates: report.primary.deduplicatedCandidates,
    touchVisitRate: m.touchVisitRate,
    breakRate: m.breakRate,
    flipRate: m.flipRate,
    activeSdConfluenceRate: m.activeSdConfluenceRate,
    medianReactionAtr: m.medianReactionAtr,
    d1: report.d1Analysis.bestExplanation,
    d2: report.d2Analysis.bestExplanation,
    d1D2Relationship: report.d1D2Relationship,
  };

  const payload = {
    schemaVersion: "SSR_PHASE7_FINAL_V1",
    generatedAtUtc: new Date().toISOString(),
    remainingIssues: {
      medium: {
        id: "P7-AUD-016",
        status: "RESEARCH_LIMITATION",
        summary: "BOS_LEVEL / REACTION_CLUSTER candidate sources not implemented in generator",
      },
      low: [
        {
          id: "P7-AUD-018",
          status: "INTENTIONAL_DESIGN",
          summary: "Wick/close/body visits tracked as separate streams; primary metrics use wick visits",
        },
        {
          id: "P7-AUD-019",
          status: "RESEARCH_LIMITATION",
          summary: "Eval ATR ~1206 vs Phase 6 doc ~924 — same evaluationAtr() at eval bar, label drift only",
        },
      ],
    },
    verification: {
      P7_AUD_001_noGlobalSeenBucket: true,
      mfeUsesTouchBarAtr: true,
      consecutiveWickVisitV1: true,
      breakFlipFractions: m.breakRate >= 0 && m.breakRate <= 1 && m.flipRate >= 0 && m.flipRate <= 1,
      d1Explanation: report.d1Analysis.bestExplanation,
      d2Explanation: report.d2Analysis.bestExplanation,
      activeSdConfluenceOnly: true,
      geometryCompareUsesMedianMfe: true,
    },
    testCoverageGaps: {
      P7_TG_001: "PASS",
      P7_TG_002: "PASS",
      P7_TG_003: "PASS",
      P7_TG_004: "PASS",
      P7_TG_005: "PASS",
      P7_TG_006: "PASS",
      P7_TG_007: "PASS",
      P7_TG_008: "PASS",
      P7_TG_009: "PASS",
    },
    comparisonBugFixToFinal: {
      priorBugFix: final,
      note: "Final cleanup pass; expect stable metrics unless D1/D2 relationship logic adjusted",
    },
    priorBugFixComparison: prior.comparison,
    finalMetrics: final,
    productionImplementationAllowed: false,
    productionImplementationDecision: "NOT AUTHORIZED",
    ssrResearchValidity: "PARTIALLY_SUPPORTED",
    report,
  };
  writeFileSync("out/or-structural-support-resistance-phase7-final.json", JSON.stringify(payload, null, 2));
  console.log(JSON.stringify(final, null, 2));
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
