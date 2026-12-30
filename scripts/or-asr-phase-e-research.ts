/**
 * ASR Phase E research runner (RESEARCH ONLY).
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import { ASR_RESEARCH_SYMBOLS } from "../src/opportunity-radar/opportunity-radar-asr-manual-dataset";
import {
  buildPhaseEReport,
  allPhaseECandidateIds,
  BOUNDED_FLOOR_IDS,
} from "../src/opportunity-radar/opportunity-radar-asr-phase-e-research";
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
  const report = buildPhaseEReport(candlesBySymbol);
  writeFileSync("out/or-asr-phase-e-research.json", JSON.stringify(report, null, 2));

  const topCandidates = [...allPhaseECandidateIds()]
    .map((id) => ({
      id,
      ...report.aggregateByCandidate[id],
    }))
    .sort((a, b) => (a.medianLsbErrorAtr ?? 999) - (b.medianLsbErrorAtr ?? 999))
    .slice(0, 8);

  const comparison = {
    schemaVersion: report.schemaVersion,
    generatedAtUtc: report.generatedAtUtc,
    sampleCount: report.sampleCount,
    decisionCode: report.decisionCode,
    wickPivotSummary: report.wickPivotSummary,
    aggregateByBasis: report.aggregateByBasis,
    aggregateByFloor: report.aggregateByFloor,
    aggregate4HByFloor: report.aggregate4HByFloor,
    topCandidates,
    structuralMatchSensitivity: report.structuralMatchSensitivity,
    leaveOneCoinOut: report.leaveOneCoinOut,
    answers: report.answers,
    sampleSummary: report.samples.map((s) => ({
      symbol: s.symbol,
      timeframeId: s.timeframeId,
      manualLsbSource: s.manual.lsbSource,
      manualLsbAbovePairMin: s.manualLsbAbovePairMin,
      closestCandidateId: s.closestCandidateId,
      manualWickProbe: s.manualWickProbe,
      floorRefs: Object.fromEntries(
        BOUNDED_FLOOR_IDS.map((f) => [f, s.floorRefs[f]?.pivotPrice ?? null])
      ),
    })),
  };
  writeFileSync("out/or-asr-phase-e-comparison.json", JSON.stringify(comparison, null, 2));
  console.log(JSON.stringify(comparison, null, 2));
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
