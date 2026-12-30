/**
 * ASR Phase C research runner (RESEARCH ONLY).
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import { ASR_RESEARCH_SYMBOLS } from "../src/opportunity-radar/opportunity-radar-asr-manual-dataset";
import { buildPhaseCReport } from "../src/opportunity-radar/opportunity-radar-asr-phase-c-research";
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
  const report = buildPhaseCReport(candlesBySymbol);
  writeFileSync("out/or-asr-phase-c-research.json", JSON.stringify(report, null, 2));

  const comparison = {
    schemaVersion: report.schemaVersion,
    generatedAtUtc: report.generatedAtUtc,
    sampleCount: report.sampleCount,
    decisionCode: report.decisionCode,
    pairEnvelopeAssessment: report.pairEnvelopeAssessment,
    hypothesisAggregate: report.hypothesisAggregate,
    usbCandidateWinCounts: report.usbCandidateWinCounts,
    lsbCandidateWinCounts: report.lsbCandidateWinCounts,
    structuralMatchSensitivity: report.structuralMatchSensitivity,
    lsbBiasSummary: report.lsbBiasSummary,
    pairEnvelopeRangeNarrowingRate: report.pairEnvelopeRangeNarrowingRate,
    leaveOneCoinOut: report.leaveOneCoinOut,
    sampleSummary: report.samples.map((s) => ({
      symbol: s.symbol,
      timeframeId: s.timeframeId,
      closestUsb: s.closestUsbCandidate,
      closestLsb: s.closestLsbCandidate,
      H1_jointErrorAtrSum: s.hypotheses.H1_PAIR_ENVELOPE?.jointErrorAtrSum ?? null,
      H1_lsbBias: s.hypotheses.H1_PAIR_ENVELOPE?.lsbBias ?? null,
      H4_jointErrorAtrSum: s.hypotheses.H4_HYBRID_PAIR_USB_STRUCT_LSB?.jointErrorAtrSum ?? null,
    })),
  };
  writeFileSync("out/or-asr-phase-c-comparison.json", JSON.stringify(comparison, null, 2));
  console.log(JSON.stringify(comparison, null, 2));
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
