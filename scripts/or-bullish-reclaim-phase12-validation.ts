/**
 * Phase 12 — extended 4H validation + UI design report.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import {
  OPPORTUNITY_RADAR_SYMBOLS,
  type OpportunityRadarSymbol,
} from "../src/opportunity-radar/opportunity-radar-config";
import {
  PHASE12_EXTENDED_4H_LIMIT,
  buildPhase12BullishReclaimReport,
  type Phase12BullishReclaimReport,
} from "../src/opportunity-radar/opportunity-radar-bullish-reclaim-phase12-validation";
import type { Candle } from "../src/wave/types";

function pct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) {
    return "—";
  }
  return `${(n * 100).toFixed(1)}%`;
}

function renderMarkdown(r: Phase12BullishReclaimReport): string {
  const lines: string[] = [];
  lines.push("# OR Bullish Reclaim — Phase 12 Validation & Separate UI Design V1");
  lines.push("");
  lines.push("**RESEARCH ONLY** — `productionImplementationAllowed: false`");
  lines.push("");
  lines.push("## Decision");
  lines.push(`- **Recommendation:** ${r.decision.recommendation}`);
  lines.push(`- **Recommended tier:** ${r.decision.recommendedTier ?? "—"}`);
  lines.push(`- **Confidence:** ${r.decision.confidence}`);
  lines.push(`- **Isolated UI prototype:** ${r.decision.isolatedUiPrototype}`);
  for (const t of r.decision.rationale) {
    lines.push(`- ${t}`);
  }
  lines.push("");
  lines.push("## Filter policy");
  lines.push(`- Demand positive filter: **${r.filterPolicy.demandPositiveFilterAllowed ? "YES" : "NO"}**`);
  lines.push(`- ${r.filterPolicy.demandNote}`);
  lines.push("");
  lines.push("## Tier validation (T+12 +1 ATR)");
  lines.push("| Tier | Full n | Full +1 | In-sample | OOS +1 | OOS n |");
  lines.push("|------|-------:|--------:|----------:|-------:|------:|");
  for (const t of r.tierValidation) {
    lines.push(
      `| ${t.tierId} | ${t.fullSample.candidates} | ${pct(t.fullSample.successRate["1"])} | ${pct(t.inSample.successRate["1"])} | ${pct(t.outOfSample.successRate["1"])} | ${t.outOfSample.candidates} |`
    );
  }
  lines.push("");
  lines.push("## Negative control (demand)");
  lines.push(
    `- ${r.negativeControl.label}: n=${r.negativeControl.aggregate.candidates}, +1 ATR ${pct(r.negativeControl.aggregate.successRate["1"])}`
  );
  lines.push(`- ${r.negativeControl.note}`);
  lines.push("");
  lines.push("## Separate UI design");
  lines.push(`- **Surface:** ${r.separateUiDesign.surfaceName}`);
  lines.push(`- **Target:** ${r.separateUiDesign.integrationTarget}`);
  lines.push(`- **Eval rule:** ${r.separateUiDesign.evaluationBarRule}`);
  lines.push(`- **LONG REVIEW copy example:** ${r.separateUiDesign.longReviewExampleCopy}`);
  lines.push(`- **Chart:** ${r.separateUiDesign.chartOverlayDesign}`);
  lines.push(`- **Flag (design):** ${r.separateUiDesign.featureFlagDesign}`);
  lines.push("");
  lines.push("## Latest bar (per coin)");
  lines.push("| Symbol | Tier on E | Headline |");
  lines.push("|--------|-----------|----------|");
  for (const ex of r.latestBarExamples) {
    lines.push(`| ${ex.symbol} | ${ex.matchedTier ?? "—"} | ${ex.descriptiveHeadline ?? "—"} |`);
  }
  lines.push("");
  lines.push("## Production safety");
  for (const [k, v] of Object.entries(r.productionSafety)) {
    lines.push(`- ${k}: ${v}`);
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
  const report = buildPhase12BullishReclaimReport(candlesBySymbol);
  writeFileSync("out/or-bullish-reclaim-phase12-validation.json", JSON.stringify(report, null, 2));
  writeFileSync("docs/OR_BULLISH_RECLAIM_PHASE12_V1.md", renderMarkdown(report));
  console.log(
    JSON.stringify({
      ok: true,
      recommendation: report.decision.recommendation,
      tier: report.decision.recommendedTier,
      t2n: report.tierValidation.find((t) => t.tierId === "T2_CLOSE_DIP_LOW")?.fullSample.candidates,
    })
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
