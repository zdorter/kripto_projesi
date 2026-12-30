/**
 * S/D Phase 6A — BTCUSDT 4H manual reference vs production audit (research only).
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import {
  buildBtcUsdt4hPhase6aAuditReport,
  BTCUSDT_4H_PHASE_6A_MANUAL_ZONES,
} from "../src/opportunity-radar/opportunity-radar-supply-demand-phase6a-audit";

function formatRange(lower: number, upper: number): string {
  return `${(lower / 1000).toFixed(1)}K–${(upper / 1000).toFixed(1)}K`;
}

function renderMarkdown(report: ReturnType<typeof buildBtcUsdt4hPhase6aAuditReport>): string {
  const lines: string[] = [];
  lines.push("# OR S/D Phase 6A — BTCUSDT 4H Manual Reference Audit V1");
  lines.push("");
  lines.push("Research / audit only — no production behavior changes.");
  lines.push("");
  lines.push(`Generated: ${report.generatedAtUtc}`);
  lines.push(`Candles: ${report.candleCount} (${report.firstCandleUtc} → ${report.lastCandleUtc})`);
  lines.push(`Evaluation ATR: ${report.evaluationAtr?.toFixed(2) ?? "n/a"}`);
  lines.push(`Production candidates: ${report.productionCandidateCount} · Visible on chart: ${report.visibleCandidateCount}`);
  lines.push("");
  lines.push("## Manual reference zones (TradingView labels)");
  for (const m of BTCUSDT_4H_PHASE_6A_MANUAL_ZONES) {
    lines.push(`- **${m.id}** ${m.type} ${formatRange(m.zoneLower, m.zoneUpper)}`);
  }
  lines.push("");
  lines.push("## Manual vs production");
  lines.push("");
  lines.push("| ID | Type | Manual Range | Best Match | Source | IoU | Center Dist ATR | Width Ratio | Classification |");
  lines.push("|----|------|--------------|------------|--------|-----|-----------------|-------------|----------------|");
  for (const z of report.manualZones) {
    lines.push(
      `| ${z.id} | ${z.type} | ${formatRange(z.manualRange.lower, z.manualRange.upper)} | ${z.bestMatchCandidateId ?? "NONE"} | ${z.bestMatchSource ?? "-"} | ${z.bestIou.toFixed(3)} | ${z.bestCenterDistanceAtr?.toFixed(2) ?? "-"} | ${z.bestWidthRatio?.toFixed(2) ?? "-"} | ${z.summaryClassification} |`
    );
  }
  lines.push("");
  lines.push("## Per-zone detail");
  for (const z of report.manualZones) {
    lines.push(`### ${z.id}`);
    lines.push(`- Classification: **${z.summaryClassification}**`);
    lines.push(`- Cardinality: ${z.matchCardinality}`);
    if (z.missReasons.length) {
      lines.push(`- Miss / visibility reasons: ${z.missReasons.join("; ")}`);
    }
    if (z.matchingCandidates.length) {
      lines.push("- Matches:");
      for (const m of z.matchingCandidates) {
        lines.push(
          `  - ${m.candidateId} (${m.sourceFamily}) ${m.pairClassification} IoU=${m.iou.toFixed(3)} lifecycle=${m.lifecycleState} BOS=${m.bosStateAtCreation}/${m.bosStateResolved} wickOnly=${m.wickOnlyViolation} visible=${m.visibleOnChart}`
        );
      }
    }
    if (z.d1Special) {
      const d = z.d1Special;
      lines.push("- D1 special:");
      lines.push(`  - productionCandidateExists: ${d.productionCandidateExists}`);
      lines.push(`  - originNear16October: ${d.originNear16October}`);
      lines.push(`  - wickOnlyViolationOnMatches: ${d.wickOnlyViolationOnMatches}`);
      lines.push(`  - closeBreakOnMatches: ${d.closeBreakOnMatches}`);
      lines.push(`  - lifecycleStates: ${d.lifecycleStates.join(", ") || "—"}`);
    }
    lines.push("");
  }
  lines.push("## Reference alignment metrics");
  const m = report.referenceAlignment;
  lines.push(`- Manual Reference Coverage: ${(m.manualReferenceCoverage * 100).toFixed(1)}%`);
  lines.push(`- Strong Match Rate: ${(m.strongMatchRate * 100).toFixed(1)}%`);
  lines.push(`- Partial-inclusive Match Rate: ${(m.partialInclusiveMatchRate * 100).toFixed(1)}%`);
  lines.push(`- Miss Rate: ${(m.missRate * 100).toFixed(1)}%`);
  lines.push(`- Extra Candidate Rate: ${(m.extraCandidateRate * 100).toFixed(1)}%`);
  lines.push("");
  lines.push("## Detected but not visible");
  if (!report.detectedButNotVisible.length) {
    lines.push("- None");
  } else {
    for (const row of report.detectedButNotVisible) {
      lines.push(`- ${row.manualId} ← ${row.candidateId} (${row.sourceFamily}) IoU=${row.iou.toFixed(3)}`);
    }
  }
  lines.push("");
  lines.push("## Extra production zones (no manual match)");
  for (const ex of report.extraCandidates.slice(0, 40)) {
    lines.push(
      `- ${ex.candidateId} ${ex.type} ${ex.sourceFamily} ${formatRange(ex.zoneLower, ex.zoneUpper)} lifecycle=${ex.lifecycleState}`
    );
  }
  if (report.extraCandidates.length > 40) {
    lines.push(`- … +${report.extraCandidates.length - 40} more (see JSON)`);
  }
  lines.push("");
  lines.push("## Ambiguity");
  lines.push(`- one-to-many: ${JSON.stringify(report.ambiguity.oneToMany)}`);
  lines.push(`- many-to-one: ${JSON.stringify(report.ambiguity.manyToOne)}`);
  return lines.join("\n");
}

async function main(): Promise<void> {
  mkdirSync("out", { recursive: true });
  const provider = new BinanceFuturesOhlcvProvider();
  const byTf = await fetchOpportunityRadarCandles(provider, "BTCUSDT");
  const candles = byTf["4H"];
  const report = buildBtcUsdt4hPhase6aAuditReport(candles);
  writeFileSync("out/or-sd-phase-6a-btc-4h-audit.json", JSON.stringify(report, null, 2));
  writeFileSync("docs/OR_SD_PHASE_6A_BTC_4H_MANUAL_AUDIT_V1.md", renderMarkdown(report));
  console.log(JSON.stringify({ ok: true, referenceAlignment: report.referenceAlignment }, null, 2));
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
