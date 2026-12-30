/**
 * Phase 11 — Bullish reclaim / dip reversal research (9 coins, 4H).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import {
  OPPORTUNITY_RADAR_SYMBOLS,
  type OpportunityRadarSymbol,
} from "../src/opportunity-radar/opportunity-radar-config";
import {
  buildBullishReclaimResearchReport,
  type BullishReclaimResearchReport,
} from "../src/opportunity-radar/opportunity-radar-bullish-reclaim-research";
import type { Candle } from "../src/wave/types";

function pct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) {
    return "—";
  }
  return `${(n * 100).toFixed(1)}%`;
}

function renderMarkdown(r: BullishReclaimResearchReport): string {
  const lines: string[] = [];
  lines.push("# OR Bullish Reclaim / Dip Reversal Research V1 (Phase 11)");
  lines.push("");
  lines.push("**RESEARCH ONLY** — `productionImplementationAllowed: false`");
  lines.push("");
  lines.push("## Executive Summary");
  lines.push(`- **Recommendation:** ${r.conclusion.recommendation}`);
  lines.push(`- **Best definition:** ${r.conclusion.bestDefinition ?? "—"}`);
  lines.push(`- **Best context:** ${r.conclusion.bestContext ?? "—"}`);
  lines.push(`- **Close reclaim sample:** ${r.conclusion.sampleSizeCloseReclaim}`);
  lines.push(`- **Cross-coin stable:** ${r.conclusion.crossCoinStable}`);
  lines.push(`- **Confidence:** ${r.conclusion.confidence}`);
  lines.push(`- **Descriptive alarm worthy:** ${r.conclusion.descriptiveAlarmWorthy}`);
  lines.push(`- **Next step:** ${r.conclusion.nextStep ?? "—"}`);
  lines.push("");
  lines.push("## Variant comparison (T+12)");
  lines.push("| Variant | n | +0.5 ATR | +1 ATR | +1.5 ATR | +2 ATR | fail @1 | med MFE |");
  lines.push("|---------|--:|---------:|-------:|---------:|-------:|--------:|--------:|");
  for (const row of r.aggregateResults.byVariant) {
    lines.push(
      `| ${row.label} | ${row.candidates} | ${pct(row.successRate["0.5"])} | ${pct(row.successRate["1"])} | ${pct(row.successRate["1.5"])} | ${pct(row.successRate["2"])} | ${pct(row.failureRate["1"])} | ${row.medianMfeAtrT12?.toFixed(2) ?? "—"} |`
    );
  }
  lines.push("");
  lines.push("## Context comparison");
  lines.push("| Context | n | +1 ATR | med MFE | med MAE |");
  lines.push("|---------|--:|-------:|--------:|--------:|");
  for (const row of r.aggregateResults.byContext) {
    lines.push(
      `| ${row.label} | ${row.candidates}${row.insufficientSample ? "†" : ""} | ${pct(row.successRate["1"])} | ${row.medianMfeAtrT12?.toFixed(2) ?? "—"} | ${row.medianMaeAtrT12?.toFixed(2) ?? "—"} |`
    );
  }
  lines.push("");
  lines.push("† n < 20 → INSUFFICIENT_SAMPLE");
  lines.push("");
  lines.push("## Research Q&A");
  for (const q of r.researchQuestions) {
    lines.push(`- **${q.id}:** ${q.answer}`);
  }
  lines.push("");
  lines.push("## No lookahead");
  lines.push(`- passed: ${r.noLookahead.passed}`);
  lines.push(`- checks: ${r.noLookahead.checksRun}, failures: ${r.noLookahead.failures}`);
  lines.push("");
  lines.push("## Production safety");
  for (const [k, v] of Object.entries(r.productionSafety)) {
    lines.push(`- ${k}: ${v}`);
  }
  return lines.join("\n");
}

async function main(): Promise<void> {
  mkdirSync("out", { recursive: true });
  mkdirSync("docs", { recursive: true });
  const provider = new BinanceFuturesOhlcvProvider();
  const candlesBySymbol = {} as Record<OpportunityRadarSymbol, Candle[]>;
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const byTf = await fetchOpportunityRadarCandles(provider, symbol);
    candlesBySymbol[symbol] = [...byTf["4H"]];
  }
  const report = buildBullishReclaimResearchReport(candlesBySymbol);
  writeFileSync("out/or-bullish-reclaim-research.json", JSON.stringify(report, null, 2));
  writeFileSync("docs/OR_BULLISH_RECLAIM_RESEARCH_V1.md", renderMarkdown(report));
  console.log(
    JSON.stringify({
      ok: true,
      recommendation: report.conclusion.recommendation,
      closeReclaimN: report.conclusion.sampleSizeCloseReclaim,
      noLookahead: report.noLookahead.passed,
    })
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
