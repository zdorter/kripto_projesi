/**
 * Phase 8A — BTCUSDT 4H S/D historical visibility audit (research only).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import { buildBtcUsdt4hPhase8aVisibilityReport } from "../src/opportunity-radar/opportunity-radar-supply-demand-phase8a-visibility-audit";

function renderMarkdown(
  report: ReturnType<typeof buildBtcUsdt4hPhase8aVisibilityReport>
): string {
  const s = report.summary;
  const lines: string[] = [];
  lines.push("# OR S/D Phase 8A — Historical Visibility Audit V1");
  lines.push("");
  lines.push("**RESEARCH ONLY** — productionImplementationAllowed: **false**");
  lines.push("");
  lines.push(`Generated: ${report.generatedAtUtc}`);
  lines.push(
    `Dataset: BTCUSDT 4H · ${report.candleCount} candles · eval bar ${report.evaluationBarIndex}`
  );
  lines.push(`Reference close: ${report.referenceClose}`);
  lines.push("");
  lines.push("## Summary");
  lines.push(`- Detected: ${s.totalDetected} (SUPPLY ${s.supplyDetected}, DEMAND ${s.demandDetected})`);
  lines.push(`- Visible (Model A production): ${s.visibleCount}`);
  lines.push(`- Detected but not visible: ${s.detectedButNotVisible}`);
  lines.push(
    `- Hidden by max-visible cap only: ${report.maxVisibleAnalysis.hiddenByCapOnly}`
  );
  lines.push(
    `- Model B (all eligible, no cap simulation): ${report.visibilityModels.modelB_allEligibleNoCap.visibleCount} would show`
  );
  lines.push("");
  lines.push("## Lifecycle → chart visibility");
  lines.push("| Lifecycle | Count | Visible | Rate |");
  lines.push("|-----------|------:|--------:|-----:|");
  for (const row of report.lifecycleVisibility) {
    lines.push(
      `| ${row.lifecycle} | ${row.count} | ${row.visible} | ${(row.visibilityRate * 100).toFixed(1)}% |`
    );
  }
  lines.push("");
  lines.push("## Age buckets (evalBar − originIndex)");
  lines.push("| Bucket | Total | Visible | Not visible | Rate |");
  lines.push("|--------|------:|--------:|------------:|-----:|");
  for (const b of report.ageBuckets) {
    lines.push(
      `| ${b.bucket} | ${b.total} | ${b.visible} | ${b.notVisible} | ${(b.visibilityRate * 100).toFixed(1)}% |`
    );
  }
  lines.push("");
  lines.push("## Strength (strengthLevelTf)");
  lines.push("| Level | Count | Visible | Rate |");
  lines.push("|-------|------:|--------:|-----:|");
  for (const row of report.strengthVisibility) {
    lines.push(
      `| ${row.strengthLevelTf} | ${row.count} | ${row.visible} | ${(row.visibilityRate * 100).toFixed(1)}% |`
    );
  }
  lines.push("");
  lines.push("## Manual reference (Phase 6A zones)");
  lines.push("| ID | Best match | Visible | Classification | Reason |");
  lines.push("|----|------------|---------|----------------|--------|");
  for (const m of report.manualZoneVisibility) {
    lines.push(
      `| ${m.manualId} | ${m.bestMatchCandidateId ?? "—"} | ${m.visible} | ${m.classification} | ${m.notVisiblePrimaryReason ?? "—"} |`
    );
  }
  lines.push("");
  lines.push("## Why zones may not appear (code map)");
  lines.push("");
  lines.push("1. **Not detected** — `detectSupplyDemandCandidates` never emitted (detector).");
  lines.push(
    "2. **BROKEN / EXPIRED** — excluded in `selectVisibleSupplyDemandCandidates` before ranking (visibility/lifecycle)."
  );
  lines.push(
    "3. **maxVisibleSupply/Demand (3+3)** — eligible zones ranked by lifecycle → strengthLevelTf → createdAtBar → distance to ref close; slice(0,3) (design)."
  );
  lines.push(
    "4. **Chart** — only `sdVisible` from step 3 is passed to overlay (`opportunity-radar-app.ts`); renderer draws all passed zones."
  );
  lines.push(
    "5. **Viewport** — zones off-screen still counted visible if in overlay list; coordinate null skips draw only."
  );
  lines.push(
    "6. **Wick-only** — does not set BROKEN; may affect lifecycle TOUCHED/MITIGATED but not auto-hide unless BROKEN/EXPIRED or cap."
  );
  return lines.join("\n");
}

async function main(): Promise<void> {
  mkdirSync("out", { recursive: true });
  const provider = new BinanceFuturesOhlcvProvider();
  const byTf = await fetchOpportunityRadarCandles(provider, "BTCUSDT");
  const report = buildBtcUsdt4hPhase8aVisibilityReport(byTf["4H"]);
  writeFileSync("out/or-sd-phase-8a-visibility-audit.json", JSON.stringify(report, null, 2));
  writeFileSync("docs/OR_SD_PHASE_8A_VISIBILITY_AUDIT_V1.md", renderMarkdown(report));
  console.log(
    JSON.stringify(
      {
        ok: true,
        candleCount: report.candleCount,
        detected: report.summary.totalDetected,
        visible: report.summary.visibleCount,
        hiddenByCap: report.maxVisibleAnalysis.hiddenByCapOnly,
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
