/**
 * Phase 10 — Structural Layer production readiness audit.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import {
  OPPORTUNITY_RADAR_SYMBOLS,
  type OpportunityRadarSymbol,
} from "../src/opportunity-radar/opportunity-radar-config";
import {
  buildPhase10ProductionReadinessReport,
  type Phase10ProductionReadinessReport,
} from "../src/opportunity-radar/opportunity-radar-4h-structural-layer-production-readiness";
import type { Candle } from "../src/wave/types";

function renderMarkdown(r: Phase10ProductionReadinessReport): string {
  const lines: string[] = [];
  lines.push("# OR 4H Structural Layer — Production Readiness V1 (Phase 10)");
  lines.push("");
  lines.push("**AUDIT ONLY** — `productionImplementationAllowed: false`");
  lines.push("");
  lines.push(`## Final Decision: **${r.decision}**`);
  lines.push("");
  lines.push("## Executive Conclusion");
  for (const t of r.executiveRationale) {
    lines.push(`- ${t}`);
  }
  lines.push("");
  lines.push("## Architecture");
  for (const [k, v] of Object.entries(r.architecture)) {
    lines.push(`- **${k}:** ${v}`);
  }
  lines.push("");
  lines.push("## Chart options");
  for (const o of r.chartOptions) {
    lines.push(
      `- **${o.optionId}** (v1=${o.recommendedForV1}): ${o.summary} — ${o.readability}`
    );
  }
  lines.push("");
  lines.push("## LONG CONTEXT options");
  for (const o of r.longContextOptions) {
    lines.push(`- **${o.id}** recommend=${o.productionRecommend}: ${o.benefit} / risk: ${o.risk}`);
  }
  lines.push("");
  lines.push("## Readiness criteria");
  lines.push("| ID | Status | Evidence |");
  lines.push("|----|--------|----------|");
  for (const c of r.readinessCriteria) {
    lines.push(`| ${c.id} | ${c.status} | ${c.evidence} |`);
  }
  lines.push("");
  lines.push("## 9-coin examples");
  lines.push("| Symbol | Raw | Struct | LH+LL raw | LH+LL str | MSL≠Struct trend |");
  lines.push("|--------|-----|--------|-----------|-----------|------------------|");
  for (const e of r.coinExamples) {
    lines.push(
      `| ${e.symbol} | ${e.rawSwingCount} | ${e.structuralSwingCount} | ${e.rawLhLl} | ${e.structuralLhLl} | ${e.trendMayDiverge} |`
    );
  }
  lines.push("");
  lines.push("## Implementation plan (design only)");
  for (const s of r.implementationPlanDesignOnly) {
    lines.push(`- ${s}`);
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
    const byTf = await fetchOpportunityRadarCandles(provider, symbol);
    candlesBySymbol[symbol] = [...byTf["4H"]];
  }
  const report = buildPhase10ProductionReadinessReport(candlesBySymbol);
  writeFileSync(
    "out/or-4h-structural-layer-production-readiness.json",
    JSON.stringify(report, null, 2)
  );
  writeFileSync(
    "docs/OR_4H_STRUCTURAL_LAYER_PRODUCTION_READINESS_V1.md",
    renderMarkdown(report)
  );
  console.log(
    JSON.stringify({ ok: true, decision: report.decision, mslInvariant: report.mslInvariantHolds })
  );
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
