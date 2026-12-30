/**
 * S/D source family research runner (RESEARCH ONLY).
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import { OPPORTUNITY_RADAR_SYMBOLS } from "../src/opportunity-radar/opportunity-radar-config";
import { buildSdSourceFamilyResearchReport } from "../src/opportunity-radar/opportunity-radar-supply-demand-research";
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
  const report = buildSdSourceFamilyResearchReport(candlesBySymbol);
  writeFileSync("out/or-sd-source-family-research.json", JSON.stringify(report, null, 2));
  const summary = {
    schemaVersion: report.schemaVersion,
    generatedAtUtc: report.generatedAtUtc,
    zoneCount: report.zoneCount,
    aggregateBySource: report.aggregateBySource,
    aggregateByTimeframe: report.aggregateByTimeframe,
    comparisonTable: report.comparisonTable,
    productionImplementationAllowed: report.productionImplementationAllowed,
    recommendation: report.recommendation,
  };
  console.log(JSON.stringify(summary, null, 2));
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
