/**
 * Phase 16 — R-range tier validation (extended 4H, 9 symbols).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import {
  OPPORTUNITY_RADAR_SYMBOLS,
  type OpportunityRadarSymbol,
} from "../src/opportunity-radar/opportunity-radar-config";
import { PHASE12_EXTENDED_4H_LIMIT } from "../src/opportunity-radar/opportunity-radar-bullish-reclaim-phase12-validation";
import { buildPhase16RRangeResearchReport } from "../src/opportunity-radar/opportunity-radar-bullish-reclaim-phase16-r-range-research";
import type { Candle } from "../src/wave/types";

function pct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) {
    return "—";
  }
  return `${(n * 100).toFixed(1)}%`;
}

function renderMarkdown(r: ReturnType<typeof buildPhase16RRangeResearchReport>): string {
  const lines: string[] = [];
  lines.push("# OR Bullish Reclaim — Phase 16 R-Range Research V1");
  lines.push("");
  lines.push("**RESEARCH ONLY** — `productionImplementationAllowed: false`");
  lines.push("");
  lines.push(`## Decision: **${r.decision.recommendation}** (${r.decision.confidence})`);
  lines.push(`- **≥1.00 ATR R-range hypothesis supported:** ${r.decision.rRange1AtrHypothesisSupported}`);
  for (const t of r.decision.rationale) {
    lines.push(`- ${t}`);
  }
  lines.push("");
  lines.push(`## ATR convention`);
  lines.push(`- ${r.dataset.atrConvention}`);
  lines.push("");
  lines.push("## Tier validation (T+12 +1 ATR)");
  lines.push("| Tier | R range | Events | Full +1 | OOS +1 | Adverse-first | OOS N |");
  lines.push("|------|---------|-------:|--------:|-------:|--------------:|------:|");
  for (const t of r.tierValidation) {
    const thr =
      t.rRangeThresholdAtr == null ? "none" : `≥${t.rRangeThresholdAtr.toFixed(2)} ATR`;
    lines.push(
      `| ${t.tierId} | ${thr} | ${t.fullSample.candidates} | ${pct(t.fullSample.successRate["1"])} | ${pct(t.outOfSample.successRate["1"])} | ${pct(t.fullSample.failureRate["1"])} | ${t.outOfSample.candidates} |`
    );
  }
  lines.push("");
  lines.push("## vs T0");
  for (const row of r.vsBaseline.rows) {
    if (row.tierId === "T0") {
      continue;
    }
    lines.push(
      `- ${row.tierId}: Δevents ${row.eventCountDelta}, full lift ${row.fullSuccess1AtrLiftPp?.toFixed(1) ?? "—"}pp, OOS lift ${row.oosSuccess1AtrLiftPp?.toFixed(1) ?? "—"}pp`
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
  const report = buildPhase16RRangeResearchReport(candlesBySymbol);
  writeFileSync("out/or-bullish-reclaim-phase16-r-range-research.json", JSON.stringify(report, null, 2));
  writeFileSync("docs/OR_BULLISH_RECLAIM_PHASE16_V1.md", renderMarkdown(report));
  console.log(JSON.stringify({ ok: true, recommendation: report.decision.recommendation }));
}

void main();
