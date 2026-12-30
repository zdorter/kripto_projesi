/**
 * 4H structural swing research — nine coins, BTC 299-bar window.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import {
  OPPORTUNITY_RADAR_SYMBOLS,
  type OpportunityRadarSymbol,
} from "../src/opportunity-radar/opportunity-radar-config";
import {
  buildFourHourStructuralSwingReport,
  type FourHourStructuralSwingResearchReport,
} from "../src/opportunity-radar/opportunity-radar-4h-structural-swing-research";
import type { Candle } from "../src/wave/types";

function renderMarkdown(r: FourHourStructuralSwingResearchReport): string {
  const lines: string[] = [];
  lines.push("# OR 4H Structural Swing Research V1");
  lines.push("");
  lines.push("**RESEARCH ONLY** — `productionImplementationAllowed: false`");
  lines.push("");
  lines.push("## Executive Conclusion");
  for (const t of r.recommendation.rationale.slice(0, 5)) {
    lines.push(`- ${t}`);
  }
  lines.push(`- **Decision:** ${r.recommendation.decision}`);
  lines.push(`- **Best model:** ${r.recommendation.bestModelId}`);
  lines.push(`- **Rule:** ${r.recommendation.structuralRule}`);
  lines.push("");
  lines.push("## Production flow (unchanged)");
  for (const [k, v] of Object.entries(r.productionFlow)) {
    lines.push(`- **${k}:** ${v}`);
  }
  lines.push("");
  lines.push("## BTC latest pair focus");
  for (const f of r.btcBaseline.latestFocus) {
    lines.push(
      `- ${f.role}: ${f.label} @ ${f.price} · ${f.bars ?? "—"} bars · ${f.atrMultiple?.toFixed(2) ?? "—"} ATR · ${f.band ?? "—"}`
    );
  }
  lines.push("");
  lines.push("## Significance × label (BTC)");
  lines.push("| Label | MICRO | LOCAL | STRUCTURAL | EXTENDED |");
  lines.push("|-------|------:|------:|-----------:|---------:|");
  for (const label of ["HH", "HL", "LH", "LL"]) {
    const row = r.btcBaseline.pairSignificanceTable[label] ?? {};
    lines.push(
      `| ${label} | ${row.MICRO ?? 0} | ${row.LOCAL ?? 0} | ${row.STRUCTURAL ?? 0} | ${row.EXTENDED ?? 0} |`
    );
  }
  lines.push("");
  lines.push("## Model comparison (BTC)");
  lines.push("| Model | Swings | LH | LL | LH+LL reduc% | Assessment |");
  lines.push("|-------|-------:|---:|---:|-------------:|------------|");
  for (const m of r.modelComparisonTable) {
    lines.push(
      `| ${m.modelId} | ${m.swingCount} | ${m.lhCount} | ${m.llCount} | ${m.lhLlReductionPct} | ${m.assessment} |`
    );
  }
  lines.push("");
  lines.push("## 9-coin LH/LL bands (latest low pair)");
  lines.push("| Symbol | Low label | Low band | Swings |");
  lines.push("|--------|-----------|----------|-------:|");
  for (const c of r.coinReports) {
    lines.push(
      `| ${c.symbol} | ${c.latestLowPairLabel ?? "—"} | ${c.latestLowPairBand ?? "—"} | ${c.baselineSwingCount} |`
    );
  }
  lines.push("");
  lines.push("## Look-ahead");
  lines.push(`- ${r.lookAhead.note}`);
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
    const byTf = await fetchOpportunityRadarCandles(provider, symbol);
    candlesBySymbol[symbol] = [...byTf["4H"]];
  }
  const report = buildFourHourStructuralSwingReport(candlesBySymbol);
  writeFileSync("out/or-4h-structural-swing-research.json", JSON.stringify(report, null, 2));
  writeFileSync("docs/OR_4H_STRUCTURAL_SWING_RESEARCH_V1.md", renderMarkdown(report));
  console.log(
    JSON.stringify(
      {
        ok: true,
        decision: report.recommendation.decision,
        bestModel: report.recommendation.bestModelId,
        btcSwings: report.btcBaseline.swings.length,
        latestLowBand: report.btcBaseline.latestFocus[1]?.band,
      },
      null,
      2
    )
  );
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
