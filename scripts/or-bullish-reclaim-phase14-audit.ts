/**
 * Phase 14 — Bullish Reclaim decision-support audit (live 4H current bar).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import {
  OPPORTUNITY_RADAR_CANDLE_LIMIT,
  OPPORTUNITY_RADAR_SYMBOLS,
  type OpportunityRadarSymbol,
} from "../src/opportunity-radar/opportunity-radar-config";
import {
  buildPhase14BullishReclaimAuditReport,
  type Phase14BullishReclaimAuditReport,
} from "../src/opportunity-radar/opportunity-radar-bullish-reclaim-phase14-audit";
import type { Candle } from "../src/wave/types";

function renderMarkdown(r: Phase14BullishReclaimAuditReport): string {
  const lines: string[] = [];
  lines.push("# OR Bullish Reclaim — Phase 14 Decision-Support Audit V1");
  lines.push("");
  lines.push("**AUDIT ONLY** — `productionImplementationAllowed: false`");
  lines.push("");
  lines.push(`## Recommendation: **${r.recommendation.decision}** (${r.recommendation.confidence})`);
  for (const t of r.recommendation.rationale) {
    lines.push(`- ${t}`);
  }
  lines.push("");
  lines.push("## Current bar (9 coins)");
  lines.push("| Symbol | Reclaim? | Tier | MSL trend |");
  lines.push("|--------|----------|------|-----------|");
  for (const row of r.currentBarObservation) {
    lines.push(
      `| ${row.symbol} | ${row.currentReclaim} | ${row.currentReclaim ? row.tierId ?? "—" : "—"} | ${row.currentReclaim ? row.mslTrend ?? "—" : "—"} |`
    );
  }
  lines.push("");
  lines.push("## Usability sample");
  lines.push(
    `- HIGH: ${r.usability.high} · MED: ${r.usability.medium} · LOW: ${r.usability.low} · NONE: ${r.usability.noAddedValue}`
  );
  lines.push("");
  lines.push("## Noise audit");
  lines.push(`- Close reclaims in sample: ${r.noiseAudit.totalCloseReclaimsSampled}`);
  lines.push(`- Meaningful (dip+low): ${(r.noiseAudit.visuallyMeaningfulPct * 100).toFixed(1)}%`);
  lines.push(`- Far from lows: ${(r.noiseAudit.farFromMeaningfulLowPct * 100).toFixed(1)}%`);
  lines.push("");
  lines.push("## UI isolation");
  for (const [k, v] of Object.entries(r.uiIsolation)) {
    lines.push(`- **${k}**: ${v.isolated ? "isolated" : "CHECK"} — ${v.evidence}`);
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
    candlesBySymbol[symbol] = await provider.getCandles(symbol, "4h", OPPORTUNITY_RADAR_CANDLE_LIMIT);
  }
  const report = buildPhase14BullishReclaimAuditReport(candlesBySymbol);
  writeFileSync("out/or-bullish-reclaim-phase14-audit.json", JSON.stringify(report, null, 2));
  writeFileSync("docs/OR_BULLISH_RECLAIM_PHASE14_AUDIT_V1.md", renderMarkdown(report));
  console.log(
    JSON.stringify({
      ok: true,
      decision: report.recommendation.decision,
      currentReclaims: report.currentBarObservation.filter((c) => c.currentReclaim).length,
    })
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
