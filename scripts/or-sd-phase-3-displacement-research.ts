/**
 * S/D Phase 3 displacement + PRE_BOS research runner.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import { OPPORTUNITY_RADAR_SYMBOLS } from "../src/opportunity-radar/opportunity-radar-config";
import { buildSdPhase3ResearchReport } from "../src/opportunity-radar/opportunity-radar-supply-demand-phase3-displacement-research";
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
  const report = buildSdPhase3ResearchReport(candlesBySymbol);
  const summary = {
    ...report,
    lookahead: undefined,
    lookaheadPass: report.lookahead.every((x) => x.pass),
    lookaheadFailCount: report.lookahead.filter((x) => !x.pass).length,
  };
  writeFileSync("out/or-sd-phase-3-displacement-research.json", JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
