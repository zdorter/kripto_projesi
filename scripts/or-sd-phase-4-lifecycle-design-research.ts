/**
 * S/D Phase 4 — identity, lifecycle, production design research runner.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import { OPPORTUNITY_RADAR_SYMBOLS } from "../src/opportunity-radar/opportunity-radar-config";
import { buildSdPhase4ResearchReport } from "../src/opportunity-radar/opportunity-radar-supply-demand-phase4-lifecycle-design-research";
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
  const report = buildSdPhase4ResearchReport(candlesBySymbol);
  writeFileSync("out/or-sd-phase-4-design-research.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
