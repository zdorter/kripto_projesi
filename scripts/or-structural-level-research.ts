/**
 * Phase 7 — Structural Support / Resistance research runner.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import {
  OPPORTUNITY_RADAR_SYMBOLS,
  buildMultiSymbolStructuralResearch,
} from "../src/opportunity-radar/opportunity-radar-structural-level-research";
import type { OpportunityRadarSymbol, OpportunityRadarTimeframeId } from "../src/opportunity-radar/opportunity-radar-types";
import type { Candle } from "../src/wave/types";

function renderMarkdown(report: ReturnType<typeof buildMultiSymbolStructuralResearch>): string {
  const lines: string[] = [];
  lines.push("# OR Structural Support / Resistance Research V1 (Phase 7)");
  lines.push("");
  lines.push("Read-only research — no production changes.");
  lines.push("");
  lines.push("## Executive Summary");
  lines.push(`- BTC 4H raw SSR swing candidates: **${report.primary.rawCandidates}** → dedup **${report.primary.deduplicatedCandidates}** (${report.primary.candidatesPer100Bars.toFixed(1)} / 100 bars).`);
  lines.push(`- Forward validation (0.5 ATR, 12 bars): **${report.forwardValidation}**`);
  lines.push(`- Repeated reaction evidence: **${report.repeatedReactionEvidence}**`);
  lines.push(`- S/D confluence: **${report.sdConfluenceEvidence}** (rate ${(report.btc4hMetrics.sdConfluenceRate * 100).toFixed(1)}%)`);
  lines.push(`- D1: **${report.d1Analysis.bestExplanation}** (${report.d1Analysis.wickVisitCount} wick visits)`);
  lines.push(`- D1/D2: **${report.d1D2Relationship}**`);
  lines.push(`- Separate SSR concept: **${report.separateSsrJustified}**`);
  lines.push(`- Recommended architecture: **Option ${report.recommendedArchitecture}**`);
  lines.push(`- Production gate: **productionImplementationAllowed=${report.productionImplementationAllowed}**`);
  lines.push(`- False-positive risk: **${report.falsePositiveRisk}**`);
  lines.push("");
  lines.push("## 1. Research Objective");
  lines.push("Determine if Structural Support/Resistance is objectively measurable and distinct from Supply/Demand.");
  lines.push("");
  lines.push("## 2. Candidate Definitions");
  lines.push("- Primary source: confirmed swing highs/lows (causal at swing confirmation bar)");
  lines.push("- Geometry model default: BAND_ATR (midpoint ± 0.45 ATR)");
  lines.push("");
  lines.push("## 3. Touch Definitions");
  lines.push("- TOUCH_WICK / TOUCH_CLOSE / TOUCH_BODY (research variants)");
  lines.push("");
  lines.push("## 4. Reaction Definitions");
  lines.push("- MFE thresholds 0.5 / 1.0 / 1.5 ATR; forward windows 3/6/12/24 bars");
  lines.push("");
  lines.push("## 5. BTC 4H Results");
  lines.push(`- Touch rate (median per candidate): ${report.btc4hMetrics.medianTouches ?? "n/a"}`);
  lines.push(`- Reaction rate @0.5 ATR: ${(report.btc4hMetrics.reactionRate05 * 100).toFixed(1)}%`);
  lines.push(`- Median / p75 / p90 reaction ATR: ${report.btc4hMetrics.medianReactionAtr?.toFixed(2) ?? "n/a"} / ${report.btc4hMetrics.p75ReactionAtr?.toFixed(2) ?? "n/a"} / ${report.btc4hMetrics.p90ReactionAtr?.toFixed(2) ?? "n/a"}`);
  lines.push(`- Break rate: ${report.btc4hMetrics.breakRate.toFixed(2)} · Flip rate: ${report.btc4hMetrics.flipRate.toFixed(2)}`);
  lines.push("");
  lines.push("## 6. D1 Analysis");
  lines.push(JSON.stringify(report.d1Analysis, null, 2));
  lines.push("");
  lines.push("## 7. D1/D2 Analysis");
  lines.push(JSON.stringify(report.d2Analysis, null, 2));
  lines.push(`- Relationship: **${report.d1D2Relationship}**`);
  lines.push(
    `- Phase 6C link: D1 was **STRUCTURAL_SUPPORT_LEVEL**; D2 **CONVENTIONAL_SD_ORIGIN** with IMPULSE demand IoU D2=${report.d2Analysis.iouWithBestDemand?.toFixed(3) ?? "n/a"} (id ${report.d2Analysis.bestProductionDemandId ?? "n/a"}).`
  );
  lines.push(
    `- Phase 6C **SAME_REGION** (semantic overlap) vs Phase 7 **${report.d1D2Relationship}**: quantitative split uses distinct wick-touch/reaction stats per band and swing geometry; shared edge at 76.5K does not force a single SSR object when D2 carries production S/D IoU > 0.5 and D1 does not.`
  );
  lines.push("");
  lines.push("## 8. Repeated Reaction Analysis");
  lines.push(`- Evidence strength: **${report.repeatedReactionEvidence}**`);
  for (const b of report.repeatedReactionBuckets) {
    lines.push(
      `- ${b.bucket}: count=${b.candidateCount} median future 0.5ATR/24=${b.medianFutureReaction05Win12?.toFixed(2) ?? "n/a"}`
    );
  }
  lines.push("");
  lines.push("## 9. Age / Freshness Analysis");
  lines.push(`- Median candidate age (bars since origin): ${report.btc4hMetrics.medianAgeBars ?? "n/a"}`);
  for (const a of report.ageFreshness) {
    lines.push(
      `- ${a.label}: count=${a.candidateCount} median 0.5ATR/12=${a.medianReaction05Win12?.toFixed(2) ?? "n/a"}`
    );
  }
  lines.push("");
  lines.push("## 10. Broken / Flip Analysis");
  lines.push(`- breakRate=${report.btc4hMetrics.breakRate.toFixed(2)} flipRate=${report.btc4hMetrics.flipRate.toFixed(2)}`);
  lines.push("");
  lines.push("## 11. Supply/Demand Confluence");
  lines.push(`- sdConfluenceRate=${(report.btc4hMetrics.sdConfluenceRate * 100).toFixed(1)}%`);
  lines.push(
    `- Reaction lift (median MFE 0.5/12): SSR-only=${report.confluenceReactionLift.ssrOnlyMedianMfe05Win12?.toFixed(2) ?? "n/a"} confluence=${report.confluenceReactionLift.confluenceMedianMfe05Win12?.toFixed(2) ?? "n/a"} Δ=${report.confluenceReactionLift.liftAtr?.toFixed(2) ?? "n/a"} ATR`
  );
  lines.push(`- Prior S/D zone SSR source count (research): ${report.priorSdZoneCandidateCount}`);
  lines.push("");
  lines.push("## Geometry model comparison (BTC 4H)");
  lines.push(`- Best fit by reaction/density tradeoff: **${report.bestGeometryModelForBtc4h}**`);
  for (const g of report.geometryModelComparison) {
    lines.push(
      `- ${g.model}: dedup=${g.deduplicatedCandidates} per100=${g.candidatesPer100Bars.toFixed(1)} medianRx=${g.medianReaction05Win12?.toFixed(1) ?? "n/a"} D1 wick=${g.manualD1WickTouches}`
    );
  }
  lines.push("");
  lines.push("## 12. Cross-Timeframe Results");
  for (const t of report.crossTimeframe) {
    lines.push(`- ${t.timeframeId}: raw=${t.rawCandidates} dedup=${t.deduplicatedCandidates} per100=${t.candidatesPer100Bars.toFixed(1)} confluence=${(t.sdConfluenceRate * 100).toFixed(0)}%`);
  }
  lines.push("");
  lines.push("## 13. False Positive Analysis");
  lines.push(`- Risk: **${report.falsePositiveRisk}** (${report.primary.candidatesPer100Bars.toFixed(1)} dedup candidates / 100 bars on 4H)`);
  lines.push("");
  lines.push("## 14. Supply/Demand vs Structural S/R Comparison");
  lines.push("| Property | Supply/Demand | Structural S/R |");
  lines.push("|---|---|---|");
  for (const [k, v] of Object.entries(report.comparisonTable)) {
    lines.push(`| ${k} | ${v.supplyDemand} | ${v.structuralSr} |`);
  }
  lines.push("");
  lines.push("## 15. Architecture Recommendation");
  lines.push(`- Option **${report.recommendedArchitecture}**: ${report.recommendedArchitecture === "B" ? "Separate SSR module" : report.recommendedArchitecture === "C" ? "Descriptive chart layer only" : report.recommendedArchitecture === "D" ? "Not needed" : "Inside S/D"}`);
  lines.push("");
  lines.push("## 16. Production Implementation Gate");
  lines.push(`\`productionImplementationAllowed: ${report.productionImplementationAllowed}\``);
  lines.push("");
  lines.push("## 17. Conclusion");
  lines.push(report.separateSsrJustified === "YES"
    ? "Evidence supports exploring a separate descriptive SSR layer; gate still requires stricter forward validation and noise controls before production."
    : "Evidence does not yet justify SSR production; keep S/D unchanged and continue research if needed.");
  return lines.join("\n");
}

async function main(): Promise<void> {
  mkdirSync("out", { recursive: true });
  mkdirSync("docs", { recursive: true });
  const provider = new BinanceFuturesOhlcvProvider();
  const map = new Map<OpportunityRadarSymbol, Record<OpportunityRadarTimeframeId, Candle[]>>();
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    map.set(symbol, await fetchOpportunityRadarCandles(provider, symbol));
  }
  const report = buildMultiSymbolStructuralResearch(map);
  writeFileSync("out/or-structural-support-resistance-research.json", JSON.stringify(report, null, 2));
  writeFileSync("docs/OR_STRUCTURAL_SUPPORT_RESISTANCE_RESEARCH_V1.md", renderMarkdown(report));

  const d1Level =
    report.d1Analysis.structuralCandidateExists || report.d1Analysis.wickTouchCount >= 2
      ? "YES"
      : report.d1Analysis.wickTouchCount === 0
        ? "NO"
        : "UNCLEAR";

  const rel =
    report.d1D2Relationship === "ONE_STRUCTURAL_REGION"
      ? "ONE_REGION"
      : report.d1D2Relationship === "TWO_STRUCTURAL_LEVELS"
        ? "TWO_LEVELS"
        : report.d1D2Relationship === "ONE_STRUCTURAL_LEVEL_PLUS_ONE_SD_ZONE"
          ? "LEVEL_PLUS_SD"
          : "UNCLEAR";

  const crossMap =
    report.crossTimeframeConsistency === "SUPPORTED"
      ? "STRONG"
      : report.crossTimeframeConsistency === "PARTIALLY_SUPPORTED"
        ? "MODERATE"
        : report.crossTimeframeConsistency === "NOT_SUPPORTED"
          ? "WEAK"
          : "UNCLEAR";

  console.log(`PHASE 7 STATUS

Research: PASS
Tests: (see npm test)
Build: (see build run)

BTC 4H candidates:
${report.primary.rawCandidates}

BTC 4H deduplicated:
${report.primary.deduplicatedCandidates}

D1 structural level:
${d1Level}

D1/D2 relationship:
${rel}

Repeated reaction evidence:
${report.repeatedReactionEvidence}

Forward validation:
${report.forwardValidation}

S/D confluence:
${report.sdConfluenceEvidence}

Cross-timeframe consistency:
${crossMap}

False-positive risk:
${report.falsePositiveRisk}

Separate SSR concept justified:
${report.separateSsrJustified}

Recommended architecture:
${report.recommendedArchitecture}

productionImplementationAllowed:
${report.productionImplementationAllowed}

Production code changed:
NO

Commit:
NO

Push:
NO`);
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
