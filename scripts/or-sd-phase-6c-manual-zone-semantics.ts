/**
 * S/D Phase 6C — manual zone semantics audit runner (research only).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import { buildBtcUsdt4hPhase6cManualZoneSemanticsReport } from "../src/opportunity-radar/opportunity-radar-supply-demand-phase6c-manual-zone-semantics";

function renderMarkdown(
  report: ReturnType<typeof buildBtcUsdt4hPhase6cManualZoneSemanticsReport>
): string {
  const lines: string[] = [];
  lines.push("# OR S/D Phase 6C — Manual Zone Semantics V1");
  lines.push("");
  lines.push("## Executive Summary");
  for (const b of report.executiveSummary) {
    lines.push(`- ${b}`);
  }
  lines.push("");
  lines.push("## 1. Manual Reference");
  lines.push("- D1: 75.7K – 76.5K (documented origin ~16 Oct — **ORIGIN_TIME_UNVERIFIED** without screenshot)");
  lines.push("- D2: 76.5K – 77.6K");
  lines.push("");
  lines.push("## 2. D1 Timeline");
  for (const m of report.d1.milestones) {
    lines.push(`- **${m.kind}** @ ${m.timestampUtc} — ${m.detail}`);
  }
  lines.push("");
  lines.push("## 3. D2 Timeline");
  for (const m of report.d2.milestones) {
    lines.push(`- **${m.kind}** @ ${m.timestampUtc} — ${m.detail}`);
  }
  lines.push("");
  lines.push("## 4. D1 vs D2 Comparison");
  lines.push("| Attribute | D1 | D2 |");
  lines.push("|---|---|---|");
  for (const [k, v] of Object.entries(report.comparisonTable)) {
    lines.push(`| ${k} | ${v.d1} | ${v.d2} |`);
  }
  lines.push("");
  lines.push("## 5. Origin vs First Touch vs First Reaction");
  lines.push("### D1");
  lines.push(`- Origin: ${report.d1.timeline.origin.label}`);
  lines.push(`- First touch: ${report.d1.timeline.firstTouch?.timestampUtc ?? "none"}`);
  lines.push(`- First reaction: ${report.d1.timeline.firstReaction?.timestampUtc ?? "none"}`);
  lines.push(`- Confirmation (BOS UP): ${report.d1.timeline.confirmation?.timestampUtc ?? "none"}`);
  lines.push("### D2");
  lines.push(`- Origin: ${report.d2.timeline.origin.label}`);
  lines.push(`- First touch: ${report.d2.timeline.firstTouch?.timestampUtc ?? "none"}`);
  lines.push(`- First reaction: ${report.d2.timeline.firstReaction?.timestampUtc ?? "none"}`);
  lines.push(`- Confirmation (BOS UP): ${report.d2.timeline.confirmation?.timestampUtc ?? "none"}`);
  lines.push("");
  lines.push("## 6. HTF Projected-Level Investigation");
  lines.push(report.htfProjectedLevelInvestigation.summary);
  for (const e of report.htfProjectedLevelInvestigation.candidateEvents) {
    lines.push(`- ${e}`);
  }
  lines.push("");
  lines.push("## 7. Manual vs Production Semantics");
  lines.push(`- Assessment: **${report.manualVsProduction}**`);
  lines.push(`- D1 compatibility: ${report.d1.productionCompatibility}`);
  lines.push(`- D2 compatibility: ${report.d2.productionCompatibility}`);
  lines.push("");
  lines.push("## 8. Classification");
  lines.push(`- D1: **${report.d1.classification}** (${report.d1.confidence})`);
  lines.push(`- D2: **${report.d2.classification}** (${report.d2.confidence})`);
  lines.push("");
  lines.push("## 9. Evidence");
  lines.push("### Hypotheses");
  for (const h of report.hypotheses) {
    lines.push(`- ${h.id} ${h.label}: supported=${h.supported} — ${h.evidence}`);
  }
  lines.push("### Shared 76.5K boundary");
  lines.push(report.sharedBoundary76500.interpretation);
  lines.push("");
  lines.push("## 10. Conclusion");
  lines.push(`- Q1: ${report.answers.q1_d1_oct16_sd_origin}`);
  lines.push(`- Q2: ${report.answers.q2_d1_bestHistoricalEvent}`);
  lines.push(`- Q3: ${report.answers.q3_d2_separateFromD1}`);
  lines.push(`- Q4: ${report.answers.q4_differentDefinitionFromProduction}`);
  lines.push("");
  lines.push("## 11. Production Recommendation");
  lines.push(`**${report.answers.q5_productionChange}**`);
  return lines.join("\n");
}

async function main(): Promise<void> {
  mkdirSync("out", { recursive: true });
  mkdirSync("docs", { recursive: true });
  const provider = new BinanceFuturesOhlcvProvider();
  const byTf = await fetchOpportunityRadarCandles(provider, "BTCUSDT");
  const report = buildBtcUsdt4hPhase6cManualZoneSemanticsReport(byTf["4H"]);
  writeFileSync("out/or-sd-phase-6c-manual-zone-semantics.json", JSON.stringify(report, null, 2));
  writeFileSync("docs/OR_SD_PHASE_6C_MANUAL_ZONE_SEMANTICS_V1.md", renderMarkdown(report));
  console.log(
    JSON.stringify(
      {
        ok: true,
        d1: { class: report.d1.classification, confidence: report.d1.confidence },
        d2: { class: report.d2.classification, confidence: report.d2.confidence },
        relationship: report.d1D2Relationship,
        q5: report.answers.q5_productionChange,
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
