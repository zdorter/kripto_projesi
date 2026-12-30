/**
 * ASR Phase D LSB research runner (RESEARCH ONLY).
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import { ASR_RESEARCH_SYMBOLS } from "../src/opportunity-radar/opportunity-radar-asr-manual-dataset";
import { buildPhaseDReport } from "../src/opportunity-radar/opportunity-radar-asr-phase-d-lsb-research";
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
  const report = buildPhaseDReport(candlesBySymbol);
  writeFileSync("out/or-asr-phase-d-lsb-research.json", JSON.stringify(report, null, 2));

  const comparison = {
    schemaVersion: report.schemaVersion,
    generatedAtUtc: report.generatedAtUtc,
    hypothesisId: report.hypothesisId,
    sampleCount: report.sampleCount,
    decisionCode: report.decisionCode,
    tierHypothesis: report.tierHypothesis,
    depthAnalysis: report.depthAnalysis,
    aggregateByFamily: report.aggregateByFamily,
    aggregate4H: report.aggregate4H,
    aggregateByTimeframe: report.aggregateByTimeframe,
    structuralMatchSensitivity: report.structuralMatchSensitivity,
    leaveOneCoinOut: report.leaveOneCoinOut,
    answers: report.answers,
    sampleSummary: report.samples.map((s) => ({
      symbol: s.symbol,
      timeframeId: s.timeframeId,
      manualLsbSource: s.manual.lsbSource,
      pairEnvelopeLsb: s.pairEnvelopeLsb,
      manualLsbDepthBelowPairAtr: s.manualLsbDepthBelowPairAtr,
      closestLsbFamily: s.closestLsbFamily,
      mslSpineSl: s.lifecycle.mslSpineSl,
      spineSlEqualsManualLsb: s.lifecycle.spineSlEqualsManualLsb,
      lsbErrorsAtr: Object.fromEntries(
        Object.entries(s.vsManual).map(([k, v]) => [k, v.atrNormalizedError])
      ),
    })),
  };
  writeFileSync("out/or-asr-phase-d-lsb-comparison.json", JSON.stringify(comparison, null, 2));
  console.log(JSON.stringify(comparison, null, 2));
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
