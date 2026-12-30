/**
 * Phase 8B — S/D historical retention research (research only).
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import { buildBtcUsdt4hPhase8aVisibilityReport } from "../src/opportunity-radar/opportunity-radar-supply-demand-phase8a-visibility-audit";
import {
  buildPhase8bFromPhase8aJsonOrRebuild,
  buildPhase8bRetentionReportFromPhase8a,
  loadPhase8aReportFromJson,
  type Phase8bRetentionResearchReport,
} from "../src/opportunity-radar/opportunity-radar-supply-demand-phase8b-retention-research";

function cell(r: Phase8bRetentionResearchReport, zone: string, model: string): string {
  return r.manualMatrix[zone]?.[model as keyof (typeof r.manualMatrix)[string]] ?? "—";
}

function renderMarkdown(r: Phase8bRetentionResearchReport): string {
  const lines: string[] = [];
  lines.push("# OR S/D Phase 8B — Historical Retention Research V1");
  lines.push("");
  lines.push("**RESEARCH ONLY** — `productionImplementationAllowed: false`");
  lines.push("");
  lines.push("## Executive Conclusion");
  lines.push(`- **Recommendation:** ${r.recommendation.choice}`);
  for (const t of r.recommendation.rationale) {
    lines.push(`- ${t}`);
  }
  lines.push("");
  lines.push("### Three questions");
  lines.push(
    `1. **Historical S/D zones on chart?** ${
      r.recommendation.choice === "NO_RETENTION"
        ? "No — crowding outweighs context."
        : "Selective yes — BROKEN (not full MITIGATED fade stack) with a separate layer or age cap."
    }`
  );
  lines.push("2. **Which lifecycles?** Research favors **BROKEN** (and optionally EXPIRED in two-layer Model C); keep production **ACTIVE/MITIGATED/TOUCHED** as current.");
  lines.push("3. **How without clutter?** **3+3 current** + capped historical (age ≤ 50–100) or **D3/D4 BROKEN only**, rendered at low opacity — not Model B (93 zones).");
  lines.push("");
  lines.push("## Dataset");
  lines.push(`- Source: Phase 8A schema \`${r.derivedFromPhase8aSchema}\``);
  lines.push(`- BTCUSDT 4H · ${r.candleCount} candles · ref close ${r.referenceClose}`);
  lines.push("");
  lines.push("## Baseline Model A");
  const a = r.baselineModelA;
  lines.push(
    `| current | historical | total | manual | assessment |
|${a.currentZoneCount}|${a.historicalZoneCount}|${a.totalVisible}|${a.manualCoverageCount}/5|${a.assessment}|`
  );
  lines.push("");
  lines.push("## Model comparison");
  lines.push(
    "| Model | Current | Historical | Total | Manual | Hist cov | Assessment |"
  );
  lines.push("|-------|--------:|-----------:|------:|-------:|---------:|------------|");
  const summaryIds = [
    "A_CURRENT_PRODUCTION",
    "B_HISTORICAL_RETENTION",
    "C_CURRENT_PLUS_HISTORICAL",
    "D_BROKEN_ONLY",
    "E_AGE_LIMITED_50",
    "F2_D34_AGE_200",
  ];
  for (const id of summaryIds) {
    const m = r.modelComparisonTable.find((x) => x.modelId === id);
    if (!m) continue;
    lines.push(
      `| ${id} | ${m.currentZoneCount} | ${m.historicalZoneCount} | ${m.totalVisible} | ${m.manualCoverageCount}/5 | ${m.historicalCoverageCount} | ${m.assessment} |`
    );
  }
  lines.push("");
  lines.push("## Manual BTC 4H");
  lines.push("| Zone | A | B | C | D | E≤50 | F2 |");
  lines.push("|------|---|---|---|---|------|-----|");
  for (const mid of ["S1", "S2", "S3", "D1", "D2"]) {
    lines.push(
      `| ${mid} | ${cell(r, mid, "A_CURRENT_PRODUCTION")} | ${cell(r, mid, "B_HISTORICAL_RETENTION")} | ${cell(r, mid, "C_CURRENT_PLUS_HISTORICAL")} | ${cell(r, mid, "D_BROKEN_ONLY")} | ${cell(r, mid, "E_AGE_LIMITED_50")} | ${cell(r, mid, "F2_D34_AGE_200")} |`
    );
  }
  lines.push("");
  lines.push("## BROKEN zone analysis");
  lines.push(`- Total: ${r.brokenAnalysis.total}`);
  lines.push(`- D4 BROKEN: ${r.brokenAnalysis.d4Count}`);
  lines.push(`- Manual overlap (IoU≥0.25): ${r.brokenAnalysis.manualOverlapCount}`);
  lines.push("");
  lines.push("## Look-ahead");
  lines.push(`- ${r.lookAheadAnalysis.mode}`);
  lines.push(`- ${r.lookAheadAnalysis.pointInTimeNote}`);
  lines.push(`- ${r.lookAheadAnalysis.contaminationRisk}`);
  lines.push("");
  lines.push("## Visual semantics (proposal only)");
  for (const v of r.visualSemanticsProposal) {
    lines.push(`- ${v}`);
  }
  lines.push("");
  lines.push("## Production safety");
  for (const [k, v] of Object.entries(r.productionSafety)) {
    lines.push(`- ${k}: ${v}`);
  }
  return lines.join("\n");
}

async function main(): Promise<void> {
  mkdirSync("out", { recursive: true });
  const jsonPath = "out/or-sd-phase-8a-visibility-audit.json";
  let report: Phase8bRetentionResearchReport;
  if (existsSync(jsonPath)) {
    report = buildPhase8bFromPhase8aJsonOrRebuild(jsonPath);
  } else {
    const provider = new BinanceFuturesOhlcvProvider();
    const byTf = await fetchOpportunityRadarCandles(provider, "BTCUSDT");
    const phase8a = buildBtcUsdt4hPhase8aVisibilityReport(byTf["4H"]);
    writeFileSync(jsonPath, JSON.stringify(phase8a, null, 2));
    report = buildPhase8bRetentionReportFromPhase8a(
      loadPhase8aReportFromJson(jsonPath)
    );
  }
  writeFileSync(
    "out/or-sd-phase8b-historical-retention-research.json",
    JSON.stringify(report, null, 2)
  );
  writeFileSync("docs/OR_SD_PHASE8B_HISTORICAL_RETENTION_RESEARCH_V1.md", renderMarkdown(report));
  console.log(
    JSON.stringify(
      {
        ok: true,
        recommendation: report.recommendation.choice,
        baselineVisible: report.baselineModelA.totalVisible,
        modelC: report.modelComparisonTable.find((m) => m.modelId === "C_CURRENT_PLUS_HISTORICAL")
          ?.totalVisible,
        broken: report.brokenAnalysis.total,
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
