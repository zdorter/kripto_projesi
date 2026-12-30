/**
 * ASR Phase F research runner (RESEARCH ONLY).
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import { ASR_RESEARCH_SYMBOLS } from "../src/opportunity-radar/opportunity-radar-asr-manual-dataset";
import { buildPhaseFReport } from "../src/opportunity-radar/opportunity-radar-asr-phase-f-research";
import type { OpportunityRadarTimeframeId } from "../src/opportunity-radar/opportunity-radar-types";

async function main(): Promise<void> {
  mkdirSync("out", { recursive: true });
  const provider = new BinanceFuturesOhlcvProvider();
  const candlesBySymbol = new Map<
    (typeof ASR_RESEARCH_SYMBOLS)[number],
    Record<OpportunityRadarTimeframeId, import("../src/wave/types").Candle[]>
  >();
  for (const symbol of ASR_RESEARCH_SYMBOLS) {
    candlesBySymbol.set(symbol, await fetchOpportunityRadarCandles(provider, symbol));
  }
  const report = buildPhaseFReport(candlesBySymbol);
  writeFileSync("out/or-asr-phase-f-research.json", JSON.stringify(report, null, 2));

  const comparison = {
    schemaVersion: report.schemaVersion,
    generatedAtUtc: report.generatedAtUtc,
    decisionCode: report.decisionCode,
    asrSemanticType: report.asrSemanticType,
    hypotheses: report.hypotheses,
    aggregate: report.aggregate,
    productionFeasibility: report.productionFeasibility,
    humanVsAlgorithm: report.humanVsAlgorithm,
    blindRelabelProtocol: report.blindRelabelProtocol,
    topDownNotes: report.topDownNotes,
    sampleSummary: report.samples.map((s) => ({
      symbol: s.symbol,
      timeframeId: s.timeframeId,
      manualSources: `${s.manual.usbSource}/${s.manual.lsbSource}`,
      algoVsManual: s.manualVsAlgo,
      altVsManual: s.manualVsAlt,
      boundaryAmbiguity: s.boundaryAmbiguity,
      rangeScopeAmbiguity: s.rangeScopeAmbiguity,
      deterministicReplayOk: s.deterministicReplayOk,
      highSensitivity: s.counterfactual.highSensitivity,
      explainable: s.explainableFromStructure,
      deterministicallyMatchAlgo: s.deterministicallyMatchAlgo,
    })),
  };
  writeFileSync("out/or-asr-phase-f-comparison.json", JSON.stringify(comparison, null, 2));
  console.log(JSON.stringify(comparison, null, 2));
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
