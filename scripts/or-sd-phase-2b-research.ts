/**
 * S/D Phase 2B — close-based narrow zone + dedup research runner.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import { OPPORTUNITY_RADAR_SYMBOLS } from "../src/opportunity-radar/opportunity-radar-config";
import { buildSdPhase2BResearchReport } from "../src/opportunity-radar/opportunity-radar-supply-demand-phase2b-research";
import type { OpportunityRadarTimeframeId } from "../src/opportunity-radar/opportunity-radar-types";

async function main(): Promise<void> {
  mkdirSync("out", { recursive: true });
  const provider = new BinanceFuturesOhlcvProvider();
  const candlesBySymbol = new Map<
    (typeof OPPORTUNITY_RADAR_SYMBOLS)[number],
    Record<OpportunityRadarTimeframeId, import("../src/wave/types").Candle[]>
  >();
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    candlesBySymbol.set(symbol, await fetchOpportunityRadarCandles(provider, symbol));
  }
  const report = buildSdPhase2BResearchReport(candlesBySymbol);
  const { lookahead, ...compact } = report;
  const summary = {
    ...compact,
    lookaheadPass: lookahead.every((x) => x.pass),
    lookaheadFailCount: lookahead.filter((x) => !x.pass).length,
  };
  writeFileSync("out/or-sd-phase-2b-research.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify(summary, null, 2));
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
