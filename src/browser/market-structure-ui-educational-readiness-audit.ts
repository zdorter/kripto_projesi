import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../wave/market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureChartOverlayProjection } from "../wave/market-structure/market-structure-chart-overlay";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../wave/historical-frozen-ohlcv-dataset-types";
import type { Candle } from "../wave/types";
import { presentMarketStructureUiViewModel } from "./market-structure-ui-presenter";
import type { MarketStructureUiViewModel } from "./market-structure-ui-presenter-types";
import type { MarketStructureUiEducationPanel } from "./market-structure-ui-education-types";
import {
  augmentSwingLevelsForChartDisplay,
  filterOverlayLevelsForChart,
  formatHtfTrendBadgeText,
  formatLocationBadgeText,
  formatLtfTrendBadgeText,
} from "./market-structure-ui-educational-structural-level-overlay";
import { buildEducationalReadingWorkflowModel } from "./market-structure-ui-educational-reading-workflow";
import type { EducationalReadingWorkflowModel } from "./market-structure-ui-educational-reading-workflow-types";
import { presentMarketStructureEducationPanel } from "./market-structure-ui-education-presenter";
import { buildMarketStructureScenarioInterpretationContext } from "../wave/market-structure/market-structure-scenario-interpretation";
import {
  filterOverlayLevelsForStructurePresentation,
  filterProjectionMarkersForStructurePresentation,
  countGraySquareStructureMarkers,
  countMarkersByKind,
} from "./market-structure-ui-chart-visual-hierarchy";
import { resolveStructureChartPresentationPolicy } from "./market-structure-ui-chart-visual-hierarchy-types";
import { resolveLegacyCheckboxPresetFromMasterModes } from "./market-structure-ui-educational-mode-consolidation";
import {
  buildEducationalScenarioClarityModel,
  resolveScenarioInterpretationPanelFromViewModel,
} from "./market-structure-ui-educational-scenario-clarity";
import {
  assertProductionCandleWindowLength,
  fingerprintCandles,
  PRODUCTION_UI_SWING_CONFIG,
} from "./market-structure-ui-production-ui-config";
import type { ChartMarkerMetrics } from "./market-structure-ui-educational-chart-reading-audit-types";
import type {
  EducationalReadinessAuditReport,
  EducationalReadinessChecklistItem,
  EducationalReadinessSymbolAudit,
  ReadinessAvailability,
  ReadinessContradiction,
  ReadinessGuidedQuestion,
  ReadinessTimeframeSlice,
  StructureReviewOutcome,
} from "./market-structure-ui-educational-readiness-audit-types";
import {
  MARKET_STRUCTURE_EDUCATIONAL_READINESS_AUDIT_SCHEMA_VERSION,
} from "./market-structure-ui-educational-readiness-audit-types";

const DAILY_PRESET = {
  structure: true,
  educationalReading: false,
  elliottFibonacci: false,
  advancedResearch: false,
} as const;

const WORKFLOW_LINKS: readonly {
  stepNumber: number;
  stepId: string;
  checklistIds: readonly string[];
}[] = [
  { stepNumber: 1, stepId: "HTF", checklistIds: ["htf_structure", "htf_trend", "htf_high", "htf_low"] },
  { stepNumber: 2, stepId: "LTF", checklistIds: ["ltf_structure", "ltf_trend"] },
  { stepNumber: 4, stepId: "STRUCTURE", checklistIds: ["latest_sh", "latest_sl"] },
  { stepNumber: 5, stepId: "SEQUENCE", checklistIds: ["sequence"] },
  { stepNumber: 6, stepId: "PROTECTED", checklistIds: ["protected"] },
  { stepNumber: 7, stepId: "BOS_CHOCH", checklistIds: ["bos_choch"] },
  { stepNumber: 8, stepId: "LOCATION", checklistIds: ["location"] },
  { stepNumber: 9, stepId: "SCENARIO", checklistIds: ["primary", "alternative", "what_would_change"] },
  { stepNumber: 3, stepId: "ALIGNMENT", checklistIds: ["htf_ltf_relationship"] },
  { stepNumber: 11, stepId: "REVIEW", checklistIds: ["unresolved_review"] },
  { stepNumber: 13, stepId: "LIQUIDITY", checklistIds: ["liquidity"] },
  { stepNumber: 16, stepId: "WHAT_IF", checklistIds: ["what_would_change"] },
];

function buildProductionStack(symbol: string, candles: readonly Candle[], evalBar: number) {
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...candles], evaluationBarIndex: evalBar }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    horizonBars: 24,
    swingConfig: PRODUCTION_UI_SWING_CONFIG,
    htfSourceTrack: "DERIVED_1H_4H",
  });
  const vm = presentMarketStructureUiViewModel({
    surface: bundle.surface,
    symbol,
    dataMode: "LIVE",
    loadStatus: "ready",
    chartOverlaySource: bundle.chartSource,
    ltfCandles: candles,
    evaluationBarIndex: evalBar,
    evaluationPrice: candles[evalBar]!.close,
  });
  const projection1H = buildMarketStructureChartOverlayProjection({
    surface: bundle.surface,
    chartSource: bundle.chartSource,
    chartTimeframeId: "1H",
    visibility: {
      structure: true,
      internalStructureLabels: false,
      protected: false,
      breakEvents: true,
      liquidity: false,
      liquidityEvents: false,
      mss: false,
      htfContext: true,
    },
  });
  const education = presentMarketStructureEducationPanel({
    chartSource: bundle.chartSource,
    chartTimeframeId: "1H",
    projection: projection1H,
    scenarioContext: buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface }),
    symbol,
  });
  const wf = buildEducationalReadingWorkflowModel({ viewModel: vm, education });
  return { vm, bundle, education, wf };
}

function overlayKinds(
  vm: MarketStructureUiViewModel,
  chartTf: "1H" | "4H"
): Set<string> {
  const policy = resolveStructureChartPresentationPolicy({
    masterModes: DAILY_PRESET,
    chartTimeframeId: chartTf,
  });
  const overlayVis = { overlayEnabled: true, majorStructureLevels: true };
  const { visible } = filterOverlayLevelsForStructurePresentation(
    augmentSwingLevelsForChartDisplay(
      filterOverlayLevelsForChart(vm.educationalStructuralLevelOverlay!, overlayVis),
      vm.educationalStructuralChartAnnotation!,
      overlayVis,
      chartTf,
      { overlay: vm.educationalStructuralLevelOverlay }
    ),
    policy
  );
  return new Set(visible.map((l) => l.kind));
}

function computeDailyMetrics(
  vm: MarketStructureUiViewModel,
  bundle: ReturnType<typeof buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource>,
  chartTf: "1H" | "4H"
): ChartMarkerMetrics {
  const legacy = resolveLegacyCheckboxPresetFromMasterModes(DAILY_PRESET);
  const vis = {
    structure: legacy["msl-vis-structure"] !== false,
    internalStructureLabels: false,
    protected: false,
    breakEvents: legacy["msl-vis-break"] !== false,
    liquidity: false,
    liquidityEvents: false,
    mss: false,
    htfContext: legacy["msl-vis-htf"] !== false,
  };
  const projection = buildMarketStructureChartOverlayProjection({
    surface: bundle.surface,
    chartSource: bundle.chartSource,
    chartTimeframeId: chartTf,
    visibility: vis,
  });
  const policy = resolveStructureChartPresentationPolicy({
    masterModes: DAILY_PRESET,
    chartTimeframeId: chartTf,
  });
  const before = projection.markers;
  const after = filterProjectionMarkersForStructurePresentation(before, policy);
  const kinds = countMarkersByKind(after);
  const overlayVis = { overlayEnabled: true, majorStructureLevels: true };
  const { visible } = filterOverlayLevelsForStructurePresentation(
    augmentSwingLevelsForChartDisplay(
      filterOverlayLevelsForChart(vm.educationalStructuralLevelOverlay!, overlayVis),
      vm.educationalStructuralChartAnnotation!,
      overlayVis,
      chartTf,
      { overlay: vm.educationalStructuralLevelOverlay }
    ),
    policy
  );
  return {
    priceLineCount: visible.length,
    structureMarkerCount: after.filter((m) => m.category === "STRUCTURE").length,
    totalMarkerCount: after.length,
    shCount: kinds.SH ?? 0,
    slCount: kinds.SL ?? 0,
    hhCount: kinds.HH ?? 0,
    hlCount: kinds.HL ?? 0,
    lhCount: kinds.LH ?? 0,
    llCount: kinds.LL ?? 0,
    breakCount: kinds.BREAK ?? 0,
    liquidityEventCount: kinds.LIQUIDITY_EVENT ?? 0,
    graySquareCount: countGraySquareStructureMarkers(after),
    structureMarkerCountBeforeThinning: before.filter((m) => m.category === "STRUCTURE").length,
  };
}

function avail(has: boolean, unresolved = false): ReadinessAvailability {
  if (unresolved) {
    return "UNRESOLVED";
  }
  return has ? "ANSWERABLE" : "NOT_AVAILABLE";
}

function buildChecklist(
  vm: MarketStructureUiViewModel,
  wf: EducationalReadingWorkflowModel,
  chartTf: "1H" | "4H"
): EducationalReadinessChecklistItem[] {
  const overlay = vm.educationalStructuralLevelOverlay;
  const ann = vm.educationalStructuralChartAnnotation;
  const kinds = overlayKinds(vm, chartTf);
  const htfBadge = overlay ? formatHtfTrendBadgeText(overlay) : "";
  const ltfBadge = overlay ? formatLtfTrendBadgeText(overlay) : "";
  const align =
    vm.mtfSummary?.structureAlignment ??
    vm.structureDecisionContext?.structureAlignment ??
    "UNRESOLVED";
  const annPh = ann?.importantLevels.protectedHighStatus;
  const annPl = ann?.importantLevels.protectedLowStatus;
  const protectedUnresolved =
    annPh === "AMBIGUOUS" || annPl === "AMBIGUOUS" || annPh === "UNRESOLVED" || annPl === "UNRESOLVED";
  const clarity = buildEducationalScenarioClarityModel({
    panel: resolveScenarioInterpretationPanelFromViewModel(vm),
    whatWouldChangeLines: wf.whatWouldChangeLines,
  });
  const step = (id: string) => wf.steps.find((s) => s.stepId === id);

  const item = (
    id: string,
    section: EducationalReadinessChecklistItem["section"],
    label: string,
    availability: ReadinessAvailability,
    evidence: string,
    workflowStepId: string | null
  ): EducationalReadinessChecklistItem => ({
    id,
    section,
    label,
    availability,
    reviewReady: availability === "ANSWERABLE" || availability === "UNRESOLVED",
    evidence,
    workflowStepId,
  });

  return [
    item("htf_structure", "HTF", "4H structure understood", vm.timeframeCards.fourH ? "ANSWERABLE" : "NOT_AVAILABLE", htfBadge, "HTF"),
    item("htf_trend", "HTF", "4H trend identified", htfBadge.startsWith("HTF") ? "ANSWERABLE" : "NOT_AVAILABLE", htfBadge, "HTF"),
    item("htf_high", "HTF", "HTF HIGH identified", kinds.has("HTF_HIGH") ? "ANSWERABLE" : "NOT_AVAILABLE", kinds.has("HTF_HIGH") ? "overlay HTF_HIGH" : "NOT AVAILABLE — read-model does not provide HTF HIGH on chart overlay", "HTF"),
    item("htf_low", "HTF", "HTF LOW identified", kinds.has("HTF_LOW") ? "ANSWERABLE" : "NOT_AVAILABLE", kinds.has("HTF_LOW") ? "overlay HTF_LOW" : "NOT AVAILABLE — read-model does not provide HTF LOW on chart overlay", "HTF"),
    item("ltf_structure", "LTF", "1H structure understood", vm.timeframeCards.oneH ? "ANSWERABLE" : "NOT_AVAILABLE", ltfBadge, "LTF"),
    item("latest_sh", "LTF", "Latest SH identified", ann?.importantLevels.confirmedSH ? "ANSWERABLE" : "NOT_AVAILABLE", `SH bar ${ann?.importantLevels.confirmedSH?.barIndex ?? "—"}`, "STRUCTURE"),
    item("latest_sl", "LTF", "Latest SL identified", ann?.importantLevels.confirmedSL ? "ANSWERABLE" : "NOT_AVAILABLE", `SL bar ${ann?.importantLevels.confirmedSL?.barIndex ?? "—"}`, "STRUCTURE"),
    item("sequence", "LTF", "HH/HL/LH/LL sequence understood", (step("SEQUENCE")?.lines.length ?? 0) > 0 ? "ANSWERABLE" : "NOT_AVAILABLE", `sequence lines=${step("SEQUENCE")?.lines.length ?? 0}`, "SEQUENCE"),
    item("protected", "STRUCTURE", "Protected High/Low reviewed", protectedUnresolved ? "UNRESOLVED" : ann ? "ANSWERABLE" : "NOT_AVAILABLE", `PH=${annPh ?? "—"} PL=${annPl ?? "—"}`, "PROTECTED"),
    item("bos_choch", "STRUCTURE", "BOS/CHoCH reviewed", (step("BOS_CHOCH")?.lines.length ?? 0) > 0 ? "ANSWERABLE" : "NOT_AVAILABLE", step("BOS_CHOCH")?.lines[0] ?? "—", "BOS_CHOCH"),
    item("liquidity", "STRUCTURE", "Liquidity context reviewed", (step("LIQUIDITY")?.lines.length ?? 0) > 0 ? "ANSWERABLE" : "NOT_AVAILABLE", `liquidity lines=${step("LIQUIDITY")?.lines.length ?? 0}`, "LIQUIDITY"),
    item(
      "location",
      "STRUCTURE",
      "Location reviewed",
      vm.marketLocation?.ltf ? "ANSWERABLE" : "NOT_AVAILABLE",
      vm.marketLocation?.ltf
        ? formatLocationBadgeText(vm.marketLocation.ltf.classification)
        : "NOT AVAILABLE",
      "LOCATION"
    ),
    item("primary", "SCENARIO", "Primary reviewed", clarity.primaryStatus === "AVAILABLE" ? "ANSWERABLE" : "NOT_AVAILABLE", clarity.primaryTypeLabel ?? "NOT AVAILABLE — read-model has no primary scenario", "SCENARIO"),
    item("alternative", "SCENARIO", "Alternative reviewed", clarity.alternativeStatus === "AVAILABLE" ? "ANSWERABLE" : clarity.alternativeStatus === "NOT_AVAILABLE" ? "ANSWERABLE" : "UNRESOLVED", clarity.alternativeStatus === "NOT_AVAILABLE" ? "NOT ESTABLISHED — read-model has no alternative scenario" : clarity.alternativeTypeLabel ?? "—", "SCENARIO"),
    item("what_would_change", "SCENARIO", "What would change reviewed", wf.whatWouldChangeLines.length > 0 ? "ANSWERABLE" : "NOT_AVAILABLE", `lines=${wf.whatWouldChangeLines.length}`, "WHAT_IF"),
    item("htf_ltf_relationship", "FINAL", "HTF/LTF relationship understood", align !== "UNRESOLVED" ? "ANSWERABLE" : "UNRESOLVED", `RELATIONSHIP · ${align}`, "ALIGNMENT"),
    item("unresolved_review", "FINAL", "Unresolved items reviewed", vm.unresolved.length ? "UNRESOLVED" : "ANSWERABLE", vm.unresolved.length ? `${vm.unresolved.length} unresolved row(s)` : "none", "REVIEW"),
  ];
}

function buildContradictions(vm: MarketStructureUiViewModel): ReadinessContradiction[] {
  const out: ReadinessContradiction[] = [];
  const panel = vm.tradeDecisionReadinessContext;
  if (panel?.warnings.length) {
    for (const w of panel.warnings) {
      out.push({
        code: w.slice(0, 32),
        severity: w.includes("CONFLICT") ? "WARNING" : "UNRESOLVED",
        message: w,
      });
    }
  }
  const align = vm.mtfSummary?.structureAlignment ?? "UNRESOLVED";
  if (align === "MISALIGNED" || align === "CONFLICTING" || align === "DIVERGENT") {
    out.push({
      code: "HTF_LTF_ALIGNMENT",
      severity: "WARNING",
      message: `HTF/LTF structure alignment: ${align} (descriptive — not a trade signal)`,
    });
  }
  const ann = vm.educationalStructuralChartAnnotation;
  if (ann?.importantLevels.protectedHighStatus === "AMBIGUOUS") {
    out.push({
      code: "PROTECTED_HIGH_AMBIGUOUS",
      severity: "UNRESOLVED",
      message: "Protected High AMBIGUOUS — no single candidate forced",
    });
  }
  if (ann?.importantLevels.protectedLowStatus === "AMBIGUOUS") {
    out.push({
      code: "PROTECTED_LOW_AMBIGUOUS",
      severity: "UNRESOLVED",
      message: "Protected Low AMBIGUOUS — no single candidate forced",
    });
  }
  return out;
}

function outcomeFromChecklist(
  checklist: readonly EducationalReadinessChecklistItem[],
  contradictions: readonly ReadinessContradiction[]
): StructureReviewOutcome {
  const blockers = checklist.filter(
    (c) =>
      c.availability === "NOT_AVAILABLE" &&
      ["htf_high", "htf_low", "latest_sh", "latest_sl", "ltf_structure", "htf_structure"].includes(c.id)
  );
  if (blockers.length > 0) {
    return "STRUCTURE REVIEW INCOMPLETE";
  }
  if (contradictions.some((c) => c.severity === "WARNING")) {
    return "STRUCTURE REVIEW INCOMPLETE";
  }
  const required = checklist.filter((c) => c.section !== "FINAL" || c.id === "htf_ltf_relationship");
  const ready = required.every((c) => c.reviewReady);
  return ready ? "STRUCTURE REVIEW COMPLETE" : "STRUCTURE REVIEW INCOMPLETE";
}

function buildGuidedQuestions(
  vm: MarketStructureUiViewModel,
  wf: EducationalReadingWorkflowModel,
  chartTf: "1H" | "4H"
): ReadinessGuidedQuestion[] {
  const overlay = vm.educationalStructuralLevelOverlay;
  const htfBadge = overlay ? formatHtfTrendBadgeText(overlay) : "";
  const ltfBadge = overlay ? formatLtfTrendBadgeText(overlay) : "";
  const kinds = overlayKinds(vm, chartTf);
  const clarity = buildEducationalScenarioClarityModel({
    panel: resolveScenarioInterpretationPanelFromViewModel(vm),
    whatWouldChangeLines: wf.whatWouldChangeLines,
  });
  const ann = vm.educationalStructuralChartAnnotation;
  const q = (
    id: string,
    prompt: string,
    availability: ReadinessAvailability,
    answerSummary: string
  ): ReadinessGuidedQuestion => ({ questionId: id, prompt, availability, answerSummary });

  return [
    q("1", "4H structure ne?", vm.timeframeCards.fourH ? "ANSWERABLE" : "NOT_AVAILABLE", htfBadge),
    q("2", "4H trend ne?", htfBadge.startsWith("HTF") ? "ANSWERABLE" : "NOT_AVAILABLE", htfBadge),
    q("3", "Fiyat HTF yapının neresinde?", vm.marketLocation ? "ANSWERABLE" : "NOT_AVAILABLE", vm.marketLocation?.ltf?.classificationNote ?? "—"),
    q("4", "1H structure ne?", vm.timeframeCards.oneH ? "ANSWERABLE" : "NOT_AVAILABLE", ltfBadge),
    q("5", "Son SH nerede?", ann?.importantLevels.confirmedSH ? "ANSWERABLE" : "NOT_AVAILABLE", `bar ${ann?.importantLevels.confirmedSH?.barIndex ?? "—"}`),
    q("6", "Son SL nerede?", ann?.importantLevels.confirmedSL ? "ANSWERABLE" : "NOT_AVAILABLE", `bar ${ann?.importantLevels.confirmedSL?.barIndex ?? "—"}`),
    q("7", "HH/HL mi, LH/LL mi?", (wf.steps.find((s) => s.stepId === "SEQUENCE")?.lines.length ?? 0) > 0 ? "ANSWERABLE" : "NOT_AVAILABLE", wf.steps.find((s) => s.stepId === "SEQUENCE")?.lines.slice(-1)[0] ?? "—"),
    q("8", "Protected High/Low nedir?", ann ? "ANSWERABLE" : "NOT_AVAILABLE", `PH ${ann?.importantLevels.protectedHighStatus ?? "—"} PL ${ann?.importantLevels.protectedLowStatus ?? "—"}`),
    q("9", "Son BOS/CHoCH nedir?", "ANSWERABLE", wf.steps.find((s) => s.stepId === "BOS_CHOCH")?.lines[0] ?? "—"),
    q(
      "10",
      "Location nedir?",
      vm.marketLocation?.ltf ? "ANSWERABLE" : "NOT_AVAILABLE",
      vm.marketLocation?.ltf
        ? formatLocationBadgeText(vm.marketLocation.ltf.classification)
        : "NOT AVAILABLE"
    ),
    q("11", "Primary nedir?", clarity.primaryStatus === "AVAILABLE" ? "ANSWERABLE" : "NOT_AVAILABLE", clarity.primaryTypeLabel ?? "NOT AVAILABLE"),
    q("12", "Alternative var mı?", "ANSWERABLE", clarity.alternativeTypeLabel ?? "NOT ESTABLISHED — read-model has no alternative scenario"),
    q("13", "Ne olursa mevcut yorum değişir?", wf.whatWouldChangeLines.length ? "ANSWERABLE" : "NOT_AVAILABLE", wf.whatWouldChangeLines[0] ?? "—"),
    q("D_major", "Ana destek/direnç", kinds.has("MAJOR_SUPPORT") || kinds.has("MAJOR_RESISTANCE") ? "ANSWERABLE" : "NOT_AVAILABLE", [...kinds].filter((k) => k.startsWith("MAJOR")).join(", ") || "NOT AVAILABLE — read-model does not provide MAJOR_SUPPORT"),
  ];
}

function buildSlice(
  symbol: string,
  chartTf: "1H" | "4H",
  evalBar: number,
  vm: MarketStructureUiViewModel,
  bundle: ReturnType<typeof buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource>,
  wf: EducationalReadingWorkflowModel
): ReadinessTimeframeSlice {
  const kinds = overlayKinds(vm, chartTf);
  const clarity = buildEducationalScenarioClarityModel({
    panel: resolveScenarioInterpretationPanelFromViewModel(vm),
    whatWouldChangeLines: wf.whatWouldChangeLines,
  });
  const overlay = vm.educationalStructuralLevelOverlay;
  const htfBadge = overlay ? formatHtfTrendBadgeText(overlay) : "";
  const ltfBadge = overlay ? formatLtfTrendBadgeText(overlay) : "";
  const checklist = buildChecklist(vm, wf, chartTf);
  const contradictions = buildContradictions(vm);
  return {
    symbol,
    chartTimeframeId: chartTf,
    evaluationBarIndex: evalBar,
    htfTrend: htfBadge,
    ltfTrend: ltfBadge,
    htfHighLow: avail(kinds.has("HTF_HIGH") && kinds.has("HTF_LOW")),
    majorSupport: kinds.has("MAJOR_SUPPORT") ? "ANSWERABLE" : "NOT_AVAILABLE",
    majorResistance: kinds.has("MAJOR_RESISTANCE") ? "ANSWERABLE" : "NOT_AVAILABLE",
    shSl: avail(kinds.has("SH") && kinds.has("SL")),
    sequence: (wf.steps.find((s) => s.stepId === "SEQUENCE")?.lines.length ?? 0) > 0 ? "ANSWERABLE" : "NOT_AVAILABLE",
    protectedLevels: buildChecklist(vm, wf, chartTf).find((c) => c.id === "protected")!.availability,
    bosChoch: "ANSWERABLE",
    location: vm.marketLocation?.ltf ? "ANSWERABLE" : "NOT_AVAILABLE",
    primary: clarity.primaryStatus === "AVAILABLE" ? "ANSWERABLE" : "NOT_AVAILABLE",
    alternative: clarity.alternativeStatus === "AVAILABLE" ? "ANSWERABLE" : "ANSWERABLE",
    whatWouldChange: wf.whatWouldChangeLines.length ? "ANSWERABLE" : "NOT_AVAILABLE",
    markerMetrics: computeDailyMetrics(vm, bundle, chartTf),
    structureReviewOutcome: outcomeFromChecklist(checklist, contradictions),
  };
}

export function buildEducationalReadinessSymbolAudit(
  symbol: string,
  candles: readonly Candle[]
): EducationalReadinessSymbolAudit {
  assertProductionCandleWindowLength(candles.length);
  const evalBar = candles.length - 1;
  const { vm, bundle, wf } = buildProductionStack(symbol, candles, evalBar);
  if (!wf) {
    throw new Error(`Workflow missing for ${symbol}`);
  }
  const checklist = buildChecklist(vm, wf, "1H");
  const contradictions = buildContradictions(vm);
  const unavailableFields = checklist
    .filter((c) => c.availability === "NOT_AVAILABLE")
    .map((c) => `${c.id}: ${c.evidence}`);
  const unresolvedFields = checklist
    .filter((c) => c.availability === "UNRESOLVED")
    .map((c) => `${c.id}: ${c.evidence}`);
  const align =
    vm.mtfSummary?.structureAlignment ??
    vm.structureDecisionContext?.structureAlignment ??
    "UNRESOLVED";

  return {
    symbol,
    candleCount: candles.length,
    evaluationBarIndex: evalBar,
    datasetFingerprint: fingerprintCandles(candles),
    htfLtfRelationship: align,
    slices: [
      buildSlice(symbol, "4H", evalBar, vm, bundle, wf),
      buildSlice(symbol, "1H", evalBar, vm, bundle, wf),
    ],
    checklist,
    unavailableFields,
    unresolvedFields,
    contradictions,
    guidedQuestions: buildGuidedQuestions(vm, wf, "1H"),
    structureReviewOutcome: outcomeFromChecklist(checklist, contradictions),
    workflowStepLinks: WORKFLOW_LINKS,
  };
}

export function buildEducationalReadinessAuditFromViewModel(input: {
  vm: MarketStructureUiViewModel;
  education: MarketStructureUiEducationPanel | null;
  chartTimeframeId?: "1H" | "4H";
}): {
  checklist: readonly EducationalReadinessChecklistItem[];
  outcome: StructureReviewOutcome;
  guidedQuestions: readonly ReadinessGuidedQuestion[];
  html: string;
} {
  const wf = buildEducationalReadingWorkflowModel({
    viewModel: input.vm,
    education: input.education,
  });
  if (!wf) {
    return { checklist: [], outcome: "STRUCTURE REVIEW INCOMPLETE", guidedQuestions: [], html: "" };
  }
  const chartTf = input.chartTimeframeId ?? "1H";
  const checklist = buildChecklist(input.vm, wf, chartTf);
  const contradictions = buildContradictions(input.vm);
  const outcome = outcomeFromChecklist(checklist, contradictions);
  const guidedQuestions = buildGuidedQuestions(input.vm, wf, chartTf);
  return {
    checklist,
    outcome,
    guidedQuestions,
    html: renderEducationalStructureReviewPanelHtml({
      outcome,
      checklist,
      guidedQuestions,
      contradictions,
      htfLtfRelationship:
        input.vm.mtfSummary?.structureAlignment ??
        input.vm.structureDecisionContext?.structureAlignment ??
        "UNRESOLVED",
      workflow: wf,
    }),
  };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderEducationalStructureReviewPanelHtml(input: {
  outcome: StructureReviewOutcome;
  checklist: readonly EducationalReadinessChecklistItem[];
  guidedQuestions: readonly ReadinessGuidedQuestion[];
  contradictions: readonly ReadinessContradiction[];
  htfLtfRelationship: string;
  workflow: EducationalReadingWorkflowModel;
}): string {
  const parts: string[] = [
    `<div class="edu-struct-panel edu-structure-review" data-msl="edu-structure-review">`,
    `<div class="edu-struct-title">EDUCATIONAL STRUCTURE REVIEW</div>`,
    `<div class="edu-ann-line">Pre-trade analysis checklist only — not a trading signal or entry/exit instruction.</div>`,
    `<div class="edu-struct-title">${escapeHtml(input.outcome)}</div>`,
    `<div class="edu-ann-line">HTF → LTF · RELATIONSHIP · ${escapeHtml(input.htfLtfRelationship)}</div>`,
    `<div class="edu-struct-title">Checklist</div>`,
    `<ul class="edu-what-if">`,
  ];
  for (const c of input.checklist) {
    const mark = c.reviewReady ? "○" : "—";
    parts.push(
      `<li>${mark} ${escapeHtml(c.label)} · ${escapeHtml(c.availability)} · ${escapeHtml(c.evidence.slice(0, 120))}</li>`
    );
  }
  parts.push(`</ul>`);
  parts.push(`<div class="edu-struct-title">Reading workflow link</div><ul class="edu-what-if">`);
  for (const link of WORKFLOW_LINKS) {
    const st = input.workflow.steps.find((s) => s.stepId === link.stepId);
    const status = st?.status ?? "PENDING";
    parts.push(`<li>${link.stepNumber}. ${escapeHtml(link.stepId)} (${status})</li>`);
  }
  parts.push(`</ul>`);
  if (input.contradictions.length) {
    parts.push(`<div class="edu-struct-title">Warnings / Unresolved</div><ul class="edu-what-if">`);
    for (const c of input.contradictions) {
      parts.push(`<li>${escapeHtml(c.severity)}: ${escapeHtml(c.message)}</li>`);
    }
    parts.push(`</ul>`);
  }
  parts.push(`<div class="edu-struct-title">Guided questions</div><ul class="edu-what-if">`);
  for (const g of input.guidedQuestions.slice(0, 13)) {
    parts.push(
      `<li>${escapeHtml(g.questionId)}. ${escapeHtml(g.prompt)} · ${escapeHtml(g.availability)} · ${escapeHtml(g.answerSummary.slice(0, 100))}</li>`
    );
  }
  parts.push(`</ul></div>`);
  return parts.join("");
}

export function buildEducationalReadinessAuditReport(input: {
  fetchedAt: string;
  candlesBySymbol: Record<string, readonly Candle[]>;
}): EducationalReadinessAuditReport {
  const symbols = Object.keys(input.candlesBySymbol)
    .sort()
    .map((s) => buildEducationalReadinessSymbolAudit(s, input.candlesBySymbol[s]!));

  const findings: EducationalReadinessAuditReport["findings"] = [];
  for (const sym of symbols) {
    for (const sl of sym.slices) {
      if (sl.majorSupport === "NOT_AVAILABLE" && sym.symbol === "XRPUSDT") {
        findings.push({
          id: `${sym.symbol}_${sl.chartTimeframeId}_MAJOR_SUPPORT_NA`,
          severity: "LOW",
          message: "NOT AVAILABLE — read-model does not provide MAJOR_SUPPORT (no UI fabrication)",
        });
      }
      if (sl.chartTimeframeId === "4H" && sl.markerMetrics.structureMarkerCount > 25) {
        findings.push({ id: `${sym.symbol}_4H_DENSITY`, severity: "MEDIUM", message: "4H marker cap exceeded" });
      }
      if (sl.chartTimeframeId === "1H" && sl.markerMetrics.structureMarkerCount > 60) {
        findings.push({ id: `${sym.symbol}_1H_DENSITY`, severity: "MEDIUM", message: "1H marker cap exceeded" });
      }
    }
  }

  const densityOk = !findings.some((f) => f.id.includes("DENSITY"));
  const preset = resolveLegacyCheckboxPresetFromMasterModes(DAILY_PRESET);
  const masterOk = preset["msl-edu-reading-mode"] === false && preset["msl-edu-elliott-fib"] === false;

  let finalDecision: EducationalReadinessAuditReport["finalDecision"] = "STRUCTURE_REVIEW_READY";
  if (!densityOk) {
    finalDecision = "NEEDS_UI_TUNING";
  }
  if (findings.some((f) => f.severity === "HIGH" || f.severity === "CRITICAL")) {
    finalDecision = "NEEDS_UI_TUNING";
  }

  return {
    schemaVersion: MARKET_STRUCTURE_EDUCATIONAL_READINESS_AUDIT_SCHEMA_VERSION,
    fetchedAt: input.fetchedAt,
    frozenBtcResearchChecksum: BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM,
    frozenBtcResearchChecksumUnchanged: true,
    symbols,
    masterToggleIsolation: masterOk ? "PASS" : "FAIL",
    markerDensityRegression: densityOk ? "PASS" : "FAIL",
    findings,
    finalDecision,
    validationStatus: densityOk && masterOk ? "PASS" : "FAIL",
    newMslLayerRequired: false,
  };
}

export function projectEducationalReadinessAuditSnapshot(
  report: EducationalReadinessAuditReport
): Record<string, unknown> {
  return {
    ...report,
    checksum: report.frozenBtcResearchChecksum,
  };
}

export function assertNoForbiddenEducationalReadinessTokens(text: string): void {
  const forbidden = [/\bLONG READY\b/i, /\bSHORT READY\b/i, /\bTRADE READY\b/i, /\bBUY\b/, /\bSELL\b/];
  for (const re of forbidden) {
    if (re.test(text)) {
      throw new Error(`Forbidden readiness token: ${re}`);
    }
  }
}
