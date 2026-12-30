/**
 * S/D Phase 6B — D1 origin root cause (research only).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import { buildBtcUsdt4hPhase6bD1RootCauseReport } from "../src/opportunity-radar/opportunity-radar-supply-demand-phase6b-d1-root-cause-research";

function renderMarkdown(report: ReturnType<typeof buildBtcUsdt4hPhase6bD1RootCauseReport>): string {
  const lines: string[] = [];
  lines.push("# OR S/D Phase 6B — BTC 4H D1 Origin Root Cause V1");
  lines.push("");
  lines.push("Read-only research — production S/D logic unchanged.");
  lines.push("");
  lines.push(`Generated: ${report.generatedAtUtc}`);
  lines.push(`Root cause category: **${report.rootCause.category}**`);
  lines.push(`Summary: ${report.rootCause.summary}`);
  lines.push("");
  lines.push("## Manual D1 hypothesis");
  lines.push(`- Band: ${report.manualD1.lower} – ${report.manualD1.upper}`);
  lines.push(`- Mid: ${report.manualD1.mid.toFixed(1)} · width/ATR: ${report.manualD1.widthOverEvaluationAtr?.toFixed(3) ?? "n/a"}`);
  lines.push("");
  lines.push("## Oct 14–20 candle window (close-to-open demand geometry)");
  lines.push("| UTC | O | H | L | C | overlaps D1 | IoU if origin |");
  lines.push("|-----|---|---|---|---|-------------|---------------|");
  for (const r of report.windowCandles) {
    lines.push(
      `| ${r.timestampUtc.slice(0, 16)} | ${r.open.toFixed(0)} | ${r.high.toFixed(0)} | ${r.low.toFixed(0)} | ${r.close.toFixed(0)} | ${r.overlapsManualD1} | ${r.manualD1IouIfUsedAsOrigin.toFixed(3)} |`
    );
  }
  lines.push("");
  lines.push("## Oct-window raw demand emits (production rule mirror)");
  if (!report.octWindowRawEmits.length) {
    lines.push("- None");
  } else {
    for (const e of report.octWindowRawEmits) {
      lines.push(
        `- E=${e.evaluationBar} ${e.timestampUtc} ${e.sourceFamily} origin=${e.originIndex} (${e.originTimestampUtc}) disp=${e.displacementATR.toFixed(3)} ${e.rulePath}`
      );
    }
  }
  lines.push("");
  lines.push("## Oct-window rejections (sample)");
  for (const r of report.octWindowRejections.slice(0, 25)) {
    lines.push(`- ${r.timestampUtc} ${r.rulePath}: ${r.reason}${r.displacementATR != null ? ` d=${r.displacementATR.toFixed(3)}` : ""}`);
  }
  lines.push("");
  lines.push("## Production demand candidates overlapping manual D1");
  for (const c of report.productionDemandNearD1) {
    lines.push(
      `- ${c.candidateId} origin=${c.originTimestamp} zone=${c.zoneLower.toFixed(1)}–${c.zoneUpper.toFixed(1)} IoU=${c.iouWithManualD1.toFixed(3)} lifecycle=${c.lifecycleState}`
    );
  }
  if (report.origin290Analysis) {
    lines.push("");
    lines.push("## origin_290 vs D1/D2");
    lines.push(`- D1 overlap=${report.origin290Analysis.overlapsD1.toFixed(1)} IoU=${report.origin290Analysis.iouD1.toFixed(3)}`);
    lines.push(`- D2 overlap=${report.origin290Analysis.overlapsD2.toFixed(1)} IoU=${report.origin290Analysis.iouD2.toFixed(3)}`);
  }
  lines.push("");
  lines.push("## Supported evidence");
  for (const e of report.rootCause.supportedEvidence) {
    lines.push(`- ${e}`);
  }
  lines.push("");
  lines.push("## Key findings");
  for (const f of report.keyFindings) {
    lines.push(`- ${f}`);
  }
  return lines.join("\n");
}

async function main(): Promise<void> {
  mkdirSync("out", { recursive: true });
  mkdirSync("docs", { recursive: true });
  const provider = new BinanceFuturesOhlcvProvider();
  const byTf = await fetchOpportunityRadarCandles(provider, "BTCUSDT");
  const report = buildBtcUsdt4hPhase6bD1RootCauseReport(byTf["4H"]);
  writeFileSync("out/or-sd-phase-6b-d1-root-cause.json", JSON.stringify(report, null, 2));
  writeFileSync("docs/OR_SD_PHASE_6B_D1_ORIGIN_ROOT_CAUSE_V1.md", renderMarkdown(report));
  console.log(
    JSON.stringify(
      {
        ok: true,
        rootCause: report.rootCause,
        octRawEmitCount: report.octWindowRawEmits.length,
        octRejectionCount: report.octWindowRejections.length,
      },
      null,
      2
    )
  );
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
