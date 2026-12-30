/**
 * Phase 18 — T0 vs T1 on 1000-bar 4H dataset.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import {
  OPPORTUNITY_RADAR_SYMBOLS,
  type OpportunityRadarSymbol,
} from "../src/opportunity-radar/opportunity-radar-config";
import { PHASE12_EXTENDED_4H_LIMIT } from "../src/opportunity-radar/opportunity-radar-bullish-reclaim-phase12-validation";
import { buildPhase18WindowValidationReport } from "../src/opportunity-radar/opportunity-radar-bullish-reclaim-phase18-window-validation";
import type { Candle } from "../src/wave/types";

function pct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) {
    return "—";
  }
  return `${(n * 100).toFixed(1)}%`;
}

function renderMarkdown(r: ReturnType<typeof buildPhase18WindowValidationReport>): string {
  const lines: string[] = [];
  lines.push("# OR Bullish Reclaim — Phase 18 Window + T0/T1 Validation V1");
  lines.push("");
  lines.push("**RESEARCH ONLY**");
  lines.push("");
  lines.push(`## Classification: **${r.decision.classification}** (${r.decision.confidence})`);
  lines.push(
    `- App 4H limit: **${r.applicationWindow.opportunityRadar4hCandleLimit}**; LTF: ${r.applicationWindow.ltfCandleLimit}`
  );
  for (const t of r.decision.rationale) {
    lines.push(`- ${t}`);
  }
  lines.push("");
  lines.push("| Tier | Events | Full +1 | OOS +1 | Adverse-first | OOS N |");
  lines.push("|------|-------:|--------:|-------:|--------------:|------:|");
  for (const t of r.tiers) {
    lines.push(
      `| ${t.tierId} | ${t.fullSample.candidates} | ${pct(t.fullSample.successRate["1"])} | ${pct(t.outOfSample.successRate["1"])} | ${pct(t.fullSample.failureRate["1"])} | ${t.outOfSample.candidates} |`
    );
  }
  lines.push("");
  lines.push(`T1 OOS lift vs T0: **${r.t1OosLiftVsT0Pp?.toFixed(1) ?? "—"} pp**`);
  return lines.join("\n");
}

async function main(): Promise<void> {
  mkdirSync("out", { recursive: true });
  const provider = new BinanceFuturesOhlcvProvider();
  const candlesBySymbol = {} as Record<OpportunityRadarSymbol, Candle[]>;
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    candlesBySymbol[symbol] = await provider.getCandles(symbol, "4h", PHASE12_EXTENDED_4H_LIMIT);
  }
  const report = buildPhase18WindowValidationReport(candlesBySymbol);
  writeFileSync("out/or-bullish-reclaim-phase18-window-validation.json", JSON.stringify(report, null, 2));
  writeFileSync("docs/OR_BULLISH_RECLAIM_PHASE18_V1.md", renderMarkdown(report));
  console.log(
    JSON.stringify({
      ok: true,
      classification: report.decision.classification,
      t1OosN: report.tiers[1]!.outOfSample.candidates,
      bars: candlesBySymbol.BTCUSDT?.length,
    })
  );
}

void main();
