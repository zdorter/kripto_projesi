/**
 * Phase 17 — combined R-range + low-context validation.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import {
  OPPORTUNITY_RADAR_SYMBOLS,
  type OpportunityRadarSymbol,
} from "../src/opportunity-radar/opportunity-radar-config";
import { PHASE12_EXTENDED_4H_LIMIT } from "../src/opportunity-radar/opportunity-radar-bullish-reclaim-phase12-validation";
import { buildPhase17CombinedContextReport } from "../src/opportunity-radar/opportunity-radar-bullish-reclaim-phase17-combined-context";
import type { Candle } from "../src/wave/types";

function pct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) {
    return "—";
  }
  return `${(n * 100).toFixed(1)}%`;
}

function renderMarkdown(r: ReturnType<typeof buildPhase17CombinedContextReport>): string {
  const lines: string[] = [];
  lines.push("# OR Bullish Reclaim — Phase 17 Combined Context V1");
  lines.push("");
  lines.push("**RESEARCH ONLY** — `productionImplementationAllowed: false`");
  lines.push("");
  lines.push(`## Decision: **${r.decision.recommendation}** (${r.decision.confidence})`);
  lines.push(`- Interpretation: Case ${r.researchInterpretation.case} — ${r.researchInterpretation.summary}`);
  for (const t of r.decision.rationale) {
    lines.push(`- ${t}`);
  }
  lines.push("");
  lines.push("## Tier validation (T+12 +1 ATR)");
  lines.push("| Tier | Definition | Events | Full +1 | OOS +1 | Adverse-first | OOS N |");
  lines.push("|------|------------|-------:|--------:|-------:|--------------:|------:|");
  for (const t of r.tierValidation) {
    const def = t.tierId === "T0" ? "Baseline" : t.tierId === "T1" ? "R ≥1 ATR" : t.tierId === "T2" ? "Low ctx" : "R≥1 + Low";
    lines.push(
      `| ${t.tierId} | ${def} | ${t.fullSample.candidates} | ${pct(t.fullSample.successRate["1"])} | ${pct(t.outOfSample.successRate["1"])} | ${pct(t.fullSample.failureRate["1"])} | ${t.outOfSample.candidates} |`
    );
  }
  lines.push("");
  lines.push("## Pairwise");
  for (const p of r.pairwiseComparisons) {
    lines.push(
      `- ${p.label}: OOS lift ${p.oosSuccess1AtrLiftPp?.toFixed(1) ?? "—"}pp, Δevents ${p.eventCountDelta}`
    );
  }
  return lines.join("\n");
}

async function main(): Promise<void> {
  mkdirSync("out", { recursive: true });
  const provider = new BinanceFuturesOhlcvProvider();
  const candlesBySymbol = {} as Record<OpportunityRadarSymbol, Candle[]>;
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    candlesBySymbol[symbol] = await provider.getCandles(symbol, "4h", PHASE12_EXTENDED_4H_LIMIT);
  }
  const report = buildPhase17CombinedContextReport(candlesBySymbol);
  writeFileSync("out/or-bullish-reclaim-phase17-combined-context.json", JSON.stringify(report, null, 2));
  writeFileSync("docs/OR_BULLISH_RECLAIM_PHASE17_V1.md", renderMarkdown(report));
  console.log(JSON.stringify({ ok: true, recommendation: report.decision.recommendation, case: report.researchInterpretation.case }));
}

void main();
