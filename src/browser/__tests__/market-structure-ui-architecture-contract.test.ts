import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(process.cwd(), "src/browser");

function readModule(name: string): string {
  return readFileSync(join(ROOT, name), "utf8");
}

describe("DT — market structure research UI (MSL-11)", () => {
  it("app uses 9F only; page/presenter no MSL builders or production imports", () => {
    const app = readModule("market-structure-ui-app.ts");
    const presenter = readModule("market-structure-ui-presenter.ts");
    const page = readModule("market-structure-ui-page.ts");

    assert.ok(app.includes("buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource"));
    assert.ok(app.includes("buildMarketStructureChartOverlayProjection"));
    assert.ok(!app.includes("detectSwings"));
    assert.ok(!app.includes("runProductionWaveScanner"));
    assert.ok(!app.includes("trade-evaluation"));

    for (const mod of [presenter, page]) {
      assert.ok(!mod.includes("buildMarketStructureBreakContext"));
      assert.ok(!mod.includes("buildMarketStructureLiquidityContext"));
      assert.ok(!mod.includes("buildMarketStructureLiquidityInteractionContext"));
      assert.ok(!mod.includes("buildMarketStructureMssContext"));
      assert.ok(!mod.includes("buildMarketStructureMtfStructureAlignmentContext"));
      assert.ok(!mod.includes("buildMarketStructureMtfLiquidityAlignmentContext"));
      assert.ok(!mod.includes("buildMarketStructureMtfEventOrderingContext"));
      assert.ok(
        !mod.includes("buildMarketStructureHtfLiquidityLtfStructureAssociationContext")
      );
      assert.ok(!mod.includes("buildMarketStructureMtfMssAssociationContext"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("production-wave-scanner"));
      assert.ok(!mod.includes("trade-evaluation"));
    }

    assert.ok(!page.includes("createChart"));
    assert.ok(!page.includes("<canvas"));
    assert.ok(!presenter.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
  });

  it("structural notification presenter is read-only on notification read-model", () => {
    const nt = readModule("market-structure-ui-structural-notification-context.ts");
    const presenter = readModule("market-structure-ui-presenter.ts");
    const app = readModule("market-structure-ui-app.ts");
    assert.ok(nt.includes("presentStructuralNotificationContextPanel"));
    assert.ok(!nt.includes("buildMarketStructureStructuralNotificationContext"));
    assert.ok(presenter.includes("buildMarketStructureStructuralNotificationContext"));
    assert.ok(!app.includes("TELEGRAM_BOT_TOKEN"));
    assert.ok(!presenter.includes("TELEGRAM_BOT_TOKEN"));
    assert.ok(!app.includes("sendStructuralTelegramNotification"));
  });

  it("structural alert candidate presenter is read-only on alert read-model", () => {
    const al = readModule("market-structure-ui-structural-alert-candidate-context.ts");
    const presenter = readModule("market-structure-ui-presenter.ts");
    assert.ok(al.includes("presentStructuralAlertCandidateContextPanel"));
    assert.ok(!al.includes("buildMarketStructureStructuralAlertCandidateContext"));
    assert.ok(presenter.includes("buildMarketStructureStructuralAlertCandidateContext"));
  });

  it("structural review presenter is read-only on review read-model", () => {
    const rv = readModule("market-structure-ui-structural-review-context.ts");
    const presenter = readModule("market-structure-ui-presenter.ts");
    assert.ok(rv.includes("presentStructuralReviewContextPanel"));
    assert.ok(!rv.includes("buildMarketStructureStructuralReviewContext"));
    assert.ok(presenter.includes("buildMarketStructureStructuralReviewContext"));
  });

  it("trade planning presenter is read-only on planning read-model", () => {
    const tp = readModule("market-structure-ui-trade-planning-context.ts");
    const presenter = readModule("market-structure-ui-presenter.ts");
    assert.ok(tp.includes("presentTradePlanningContextPanel"));
    assert.ok(!tp.includes("buildMarketStructureTradePlanningContext"));
    assert.ok(presenter.includes("buildMarketStructureTradePlanningContext"));
  });

  it("context transition presenter is read-only on transition read-model", () => {
    const tr = readModule("market-structure-ui-context-transition.ts");
    const presenter = readModule("market-structure-ui-presenter.ts");
    assert.ok(tr.includes("presentContextTransitionPanel"));
    assert.ok(!tr.includes("buildMarketStructureContextTransition"));
    assert.ok(presenter.includes("buildMarketStructureContextTransition"));
  });

  it("structure decision context presenter is read-only on decision read-model", () => {
    const dc = readModule("market-structure-ui-decision-context.ts");
    const presenter = readModule("market-structure-ui-presenter.ts");
    assert.ok(dc.includes("presentDecisionContextPanel"));
    assert.ok(!dc.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
    assert.ok(!dc.includes("detectSwings"));
    assert.ok(presenter.includes("buildMarketStructureDecisionContext"));
  });

  it("market location presenter is read-only on location read-model", () => {
    const loc = readModule("market-structure-ui-market-location.ts");
    assert.ok(loc.includes("presentMarketLocationPanel"));
    assert.ok(!loc.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
    assert.ok(!loc.includes("detectSwings"));
  });

  it("scenario timeline presenter is read-only on timeline read-model", () => {
    const timeline = readModule("market-structure-ui-scenario-timeline.ts");
    const app = readModule("market-structure-ui-app.ts");
    assert.ok(timeline.includes("presentScenarioTimelinePanel"));
    assert.ok(!timeline.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
    assert.ok(!timeline.includes("detectSwings"));
    assert.ok(app.includes("projectScenarioTimelineSnapshot"));
    assert.ok(app.includes("buildMarketStructureScenarioInterpretationContext"));
    assert.ok(!app.includes("trade-evaluation"));
  });

  it("education presenter maps chart source only; no MSL rebuild", () => {
    const edu = readModule("market-structure-ui-education-presenter.ts");
    assert.ok(!edu.includes("detectSwings"));
    assert.ok(!edu.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
    assert.ok(!edu.includes("trade-evaluation"));
    assert.ok(edu.includes("buildMarketStructureEducationalOhlcvWindow"));
    assert.ok(!edu.includes("fetchBinanceFuturesKlines"));
  });

  it("MSL-35 chart clarity is browser compose-only", () => {
    const overlay = readModule("market-structure-ui-educational-structural-level-overlay.ts");
    assert.ok(overlay.includes("augmentSwingLevelsForChartDisplay"));
    assert.ok(overlay.includes("formatLocationBadgeText"));
    assert.ok(!overlay.includes("buildMarketStructureEducationalStructuralLevelOverlay"));
    assert.ok(!overlay.includes("detectSwings"));
  });

  it("MSL-33 educational MTF visualization is compose-only in browser", () => {
    const mtf = readModule("market-structure-ui-educational-mtf-visualization.ts");
    const app = readModule("market-structure-ui-app.ts");
    assert.ok(mtf.includes("buildEducationalMtfVisualizationModel"));
    assert.ok(!mtf.includes("buildMarketStructureEducationalStructuralLevelOverlay"));
    assert.ok(!mtf.includes("detectSwings"));
    assert.ok(app.includes("readEducationalMtfVisualizationVisibilityFromDom"));
  });

  it("MSL-38 trade decision readiness is presentation-only in browser", () => {
    const rd = readModule("market-structure-ui-trade-decision-readiness-context.ts");
    const presenter = readModule("market-structure-ui-presenter.ts");
    assert.ok(rd.includes("presentTradeDecisionReadinessContextPanel"));
    assert.ok(!rd.includes("buildMarketStructureTradeDecisionReadinessContext"));
    assert.ok(presenter.includes("buildMarketStructureTradeDecisionReadinessContext"));
    assert.ok(presenter.includes("tradeDecisionReadinessContext"));
  });

  it("MSL-36 educational reading workflow is compose-only in browser", () => {
    const wf = readModule("market-structure-ui-educational-reading-workflow.ts");
    const app = readModule("market-structure-ui-app.ts");
    assert.ok(wf.includes("buildEducationalReadingWorkflowModel"));
    assert.ok(!wf.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
    assert.ok(!wf.includes("detectSwings"));
    assert.ok(!wf.includes("fetch("));
    assert.ok(app.includes("readEducationalReadingModeFromDom"));
    assert.ok(app.includes("msl-edu-reading-mode"));
  });

  it("MSL-48 final educational UX is presentation-only in browser", () => {
    const mod = readModule("market-structure-ui-final-educational-ux.ts");
    assert.ok(mod.includes("buildFinalEducationalUxViewMetrics"));
    assert.ok(!mod.includes("buildMarketStructureEducationalElliottFibonacciContext"));
    assert.ok(!mod.includes("detectSwings"));
  });

  it("MSL-55 final reading flow is presentation-only in browser", () => {
    const mod = readModule("market-structure-ui-final-reading-flow.ts");
    assert.ok(mod.includes("buildFinalReadingFlowModel"));
    assert.ok(!mod.includes("detectSwings"));
    assert.ok(!mod.includes("fetch("));
  });

  it("MSL-56 user walkthrough audit is presentation-only in browser", () => {
    const mod = readModule("market-structure-ui-user-walkthrough-audit.ts");
    assert.ok(mod.includes("buildUserWalkthroughChartAudit"));
    assert.ok(!mod.includes("detectSwings"));
    assert.ok(!mod.includes("fetch("));
    assert.ok(!mod.includes("buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource"));
  });

  it("MSL-57 final usability audit is presentation-only in browser", () => {
    const mod = readModule("market-structure-ui-final-usability-audit.ts");
    assert.ok(mod.includes("buildFinalUsabilityAuditReport"));
    assert.ok(!mod.includes("detectSwings"));
    assert.ok(!mod.includes("fetch("));
    assert.ok(!mod.includes("buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource"));
  });

  it("MSL-54 1H structure focus is presentation-only in browser", () => {
    const mod = readModule("market-structure-ui-educational-1h-structure-focus.ts");
    assert.ok(mod.includes("applyEducational1hStructureMarkerFocus"));
    assert.ok(!mod.includes("detectSwings"));
    assert.ok(!mod.includes("pickMeaningfulFibonacciAnchor"));
  });

  it("MSL-53 fib visual simplification is presentation-only in browser", () => {
    const mod = readModule("market-structure-ui-educational-fibonacci-visual-simplification.ts");
    assert.ok(mod.includes("filterEducationalFibLevelsForChartPresentation"));
    assert.ok(!mod.includes("pickMeaningfulFibonacciAnchor"));
    assert.ok(!mod.includes("detectSwings"));
  });

  it("MSL-52 fib visual validation is audit-only in browser", () => {
    const mod = readModule("market-structure-ui-educational-fibonacci-visual-validation.ts");
    assert.ok(mod.includes("auditEducationalFibVisualChart"));
    assert.ok(!mod.includes("detectSwings"));
    assert.ok(!mod.includes("selectMeaningfulFibonacciAnchor"));
  });

  it("MSL-51 fib anchor tuning preserves legacy picker in wave", () => {
    const mod = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-educational-fibonacci-anchor-tuning.ts"),
      "utf8"
    );
    assert.ok(mod.includes("compareLegacyAndTunedFibonacciAnchor"));
    assert.ok(mod.includes("pickMeaningfulFibonacciAnchorForTimeframe"));
    assert.ok(!mod.includes("detectSwings"));
  });

  it("MSL-50 fib anchor validation is audit-only in browser", () => {
    const mod = readModule("market-structure-ui-educational-fibonacci-anchor-validation.ts");
    assert.ok(mod.includes("auditFibonacciAnchorForChart"));
    assert.ok(mod.includes("classifyFibAnchorMeaningfulness"));
    assert.ok(!mod.includes("selectMeaningfulFibonacciAnchor"));
    assert.ok(!mod.includes("detectSwings"));
  });

  it("MSL-49 meaningful Fibonacci anchor reuses read-model spine only", () => {
    const mod = readFileSync(
      join(process.cwd(), "src/wave/market-structure/market-structure-educational-fibonacci-anchor.ts"),
      "utf8"
    );
    assert.ok(mod.includes("selectMeaningfulFibonacciAnchor"));
    assert.ok(!mod.includes("detectSwings"));
    assert.ok(!mod.includes("pickAnchorFromOverlay"));
  });

  it("MSL-47 educational Elliott detail is presentation-only in browser", () => {
    const mod = readModule("market-structure-ui-educational-elliott-detail.ts");
    assert.ok(mod.includes("renderEducationalElliottDetailPanelHtml"));
    assert.ok(!mod.includes("buildMarketStructureEducationalElliottFibonacciContext"));
    assert.ok(!mod.includes("detectSwings"));
  });

  it("MSL-46 HTF overlay visibility is presentation-only in browser", () => {
    const mod = readModule("market-structure-ui-htf-overlay-visibility.ts");
    assert.ok(mod.includes("buildHtfOverlayVisibilityReport"));
    assert.ok(mod.includes("augmentHtfBoundaryLevelsForChartDisplay") === false);
    assert.ok(!mod.includes("buildMarketStructureEducationalStructuralLevelOverlay"));
    assert.ok(!mod.includes("detectSwings"));
  });

  it("MSL-45 educational readiness audit is compose-only in browser", () => {
    const mod = readModule("market-structure-ui-educational-readiness-audit.ts");
    assert.ok(mod.includes("buildEducationalReadinessAuditReport"));
    assert.ok(!mod.includes("buildMarketStructureTradeDecisionReadinessContext"));
    assert.ok(!mod.includes("BinanceFuturesOhlcvProvider"));
  });

  it("MSL-44 real market educational trial is compose-only in browser", () => {
    const mod = readModule("market-structure-ui-real-market-educational-trial.ts");
    assert.ok(mod.includes("buildSymbolTrialReport"));
    assert.ok(!mod.includes("BinanceFuturesOhlcvProvider"));
    assert.ok(!mod.includes("fetch("));
  });

  it("MSL-43 educational scenario clarity is compose-only in browser", () => {
    const mod = readModule("market-structure-ui-educational-scenario-clarity.ts");
    assert.ok(mod.includes("buildEducationalScenarioClarityModel"));
    assert.ok(!mod.includes("buildMarketStructureScenarioInterpretationContext"));
    assert.ok(!mod.includes("detectSwings"));
  });

  it("MSL-42 educational chart reading audit is compose-only in browser", () => {
    const mod = readModule("market-structure-ui-educational-chart-reading-audit.ts");
    assert.ok(mod.includes("buildEducationalChartReadingAuditReport"));
    assert.ok(!mod.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
    assert.ok(!mod.includes("detectSwings"));
  });

  it("MSL-41 chart marker density is presentation-only in browser", () => {
    const mod = readModule("market-structure-ui-chart-visual-hierarchy.ts");
    assert.ok(mod.includes("filterProjectionMarkersForStructurePresentation"));
    assert.ok(mod.includes("structureMarkerDisplayShape"));
    assert.ok(!mod.includes("buildMarketStructureEducationalStructuralLevelOverlay"));
  });

  it("MSL-40 chart visual hierarchy is presentation-only in browser", () => {
    const mod = readModule("market-structure-ui-chart-visual-hierarchy.ts");
    const chart = readModule("market-structure-ui-chart.ts");
    assert.ok(mod.includes("displayPriorityForOverlayKind"));
    assert.ok(!mod.includes("buildMarketStructureDescriptiveConfluenceSurface"));
    assert.ok(chart.includes("filterProjectionMarkersForStructurePresentation"));
  });

  it("MSL-39 UI mode consolidation maps masters to legacy toggles only", () => {
    const mod = readModule("market-structure-ui-educational-mode-consolidation.ts");
    const app = readModule("market-structure-ui-app.ts");
    const html = readFileSync(join(process.cwd(), "market-structure-ui.html"), "utf8");
    assert.ok(mod.includes("resolveLegacyCheckboxPresetFromMasterModes"));
    assert.ok(mod.includes("applyMasterModesToLegacyCheckboxes"));
    assert.ok(!mod.includes("buildMarketStructureChartOverlayProjection"));
    assert.ok(!mod.includes("detectSwings"));
    assert.ok(app.includes("bindEducationalUiMasterModes"));
    assert.ok(html.includes("msl-ui-mode-structure"));
    assert.ok(html.includes("msl-ui-advanced-research"));
  });
});
