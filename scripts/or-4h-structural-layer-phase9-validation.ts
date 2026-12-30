/**
 * Phase 9 — 4H Structural Layer cross-coin validation.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import {
  OPPORTUNITY_RADAR_SYMBOLS,
  type OpportunityRadarSymbol,
} from "../src/opportunity-radar/opportunity-radar-config";
import {
  buildPhase9StructuralLayerValidationReport,
  type Phase9StructuralLayerValidationReport,
} from "../src/opportunity-radar/opportunity-radar-4h-structural-layer-phase9-validation";
import type { Candle } from "../src/wave/types";

function renderMarkdown(r: Phase9StructuralLayerValidationReport): string {
  const lines: string[] = [];
  lines.push("# OR 4H Structural Layer — Phase 9 Cross-Coin Validation V1");
  lines.push("");
  lines.push("**RESEARCH ONLY** — `productionImplementationAllowed: false`");
  lines.push("");
  lines.push("## Executive Conclusion");
  lines.push(`- **Model D (1.0 ATR + 12 bars) generalizes:** ${r.recommendation.modelDGeneralizes}`);
  lines.push(`- **Recommended cross-coin research rule:** ${r.recommendation.generalizedModelId}`);
  for (const t of r.recommendation.rationale) {
    lines.push(`- ${t}`);
  }
  lines.push("");
  lines.push("## Cross-coin model table");
  lines.push(
    "| Model | Avg swings | Median | LH+LL reduc% | Sparse | Promising+ | Gen score | Assessment |"
  );
  lines.push("|-------|----------:|-------:|-------------:|-------:|-----------:|----------:|------------|");
  for (const row of r.crossCoinTable) {
    lines.push(
      `| ${row.modelId} | ${row.avgSwingCount} | ${row.medianSwingCount} | ${row.avgLhLlReductionPct} | ${row.coinsTooSparse} | ${row.coinsPromisingOrBetter} | ${row.generalizationScore} | ${row.assessment} |`
    );
  }
  lines.push("");
  lines.push("## Per coin — D1.0_12");
  lines.push("| Symbol | MSL swings | D1.0_12 swings | LH+LL reduc% | Sparse? |");
  lines.push("|--------|----------:|---------------:|-------------:|---------|");
  for (const c of r.coinRows) {
    lines.push(
      `| ${c.symbol} | ${c.mslSwingCount} | ${c.modelD1_12.swingCount} | ${c.modelD1_12.lhLlReductionPct} | ${c.tooSparseOnD1_12} |`
    );
  }
  lines.push("");
  lines.push("## BTC vs median (D1.0_12)");
  lines.push(`- BTC swings: ${r.btcVsMedian.modelD1_12_btcSwings}`);
  lines.push(`- Median across 9: ${r.btcVsMedian.modelD1_12_medianSwings}`);
  lines.push(`- BTC outlier-sparse: ${r.btcVsMedian.btcIsOutlierSparse}`);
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
  const report = buildPhase9StructuralLayerValidationReport(candlesBySymbol);
  writeFileSync(
    "out/or-4h-structural-layer-phase9-validation.json",
    JSON.stringify(report, null, 2)
  );
  writeFileSync(
    "docs/OR_4H_STRUCTURAL_LAYER_PHASE9_VALIDATION_V1.md",
    renderMarkdown(report)
  );
  console.log(
    JSON.stringify(
      {
        ok: true,
        modelDGeneralizes: report.recommendation.modelDGeneralizes,
        generalizedModelId: report.recommendation.generalizedModelId,
        d1_sparse: report.crossCoinTable.find((x) => x.modelId === "D1.0_12")?.coinsTooSparse,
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
