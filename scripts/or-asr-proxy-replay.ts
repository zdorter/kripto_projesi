/**
 * Generate ASR manual label export + proxy replay JSON (research only).
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import {
  ASR_RESEARCH_SYMBOLS,
  buildAsrManualLabelCatalogV1,
  buildFullAsrManualLabelCatalogForExport,
} from "../src/opportunity-radar/opportunity-radar-asr-manual-dataset";
import { runAsrProxyReplayFromCandles } from "../src/opportunity-radar/opportunity-radar-asr-proxy-replay";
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

  const catalogExport = buildFullAsrManualLabelCatalogForExport(buildAsrManualLabelCatalogV1());
  writeFileSync(
    "out/or-asr-manual-labels.json",
    JSON.stringify(
      {
        schemaVersion: "1.0",
        labelKind: "REFERENCE_LABEL",
        validReferenceCount: catalogExport.validReferenceCount,
        entries: catalogExport.entries,
      },
      null,
      2
    )
  );

  const report = await runAsrProxyReplayFromCandles(candlesBySymbol);
  writeFileSync("out/or-asr-proxy-replay.json", JSON.stringify(report, null, 2));

  const comparisonSummary = {
    schemaVersion: report.schemaVersion,
    generatedAtUtc: report.generatedAtUtc,
    productionDecision: report.productionDecision,
    phaseNotes: report.phaseNotes,
    manualLabelConsistencyNote: report.manualLabelConsistencyNote,
    perProxyAggregate: report.perProxyAggregate,
    detailRows: report.rows
      .filter((r) => r.metrics != null)
      .map((r) => ({
        symbol: r.symbol,
        timeframeId: r.timeframeId,
        proxyId: r.proxy.proxyId,
        proxyStatus: r.proxy.status,
        manualUsb: r.manual.usb,
        manualLsb: r.manual.lsb,
        proxyUsb: r.proxy.usb,
        proxyLsb: r.proxy.lsb,
        usbErrorAtr: r.metrics!.usbErrorAtr,
        lsbErrorAtr: r.metrics!.lsbErrorAtr,
        rangeErrorPercent: r.metrics!.rangeErrorPercent,
        structuralAgreement: r.metrics!.structuralAgreement,
        breakMatchUpper: r.metrics!.breakTimingMatchUpper,
        breakMatchLower: r.metrics!.breakTimingMatchLower,
      })),
  };

  writeFileSync("out/or-asr-proxy-comparison.json", JSON.stringify(comparisonSummary, null, 2));
  console.log(JSON.stringify(comparisonSummary, null, 2));
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
