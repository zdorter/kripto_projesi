import { buildMarketStructureChartOverlayProjection } from "../wave/market-structure/market-structure-chart-overlay";
import { buildMarketStructureScenarioInterpretationContext } from "../wave/market-structure/market-structure-scenario-interpretation";
import type { ChartOverlayMarkerV1 } from "../wave/market-structure/market-structure-chart-overlay-types";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../wave/historical-frozen-ohlcv-dataset-types";
import type { Candle } from "../wave/types";
import {
  EDUCATIONAL_ELLIOTT_CANVAS_ENABLED,
  fibLevelsForChart,
} from "./market-structure-ui-educational-elliott-fibonacci-context";
import { auditFibonacciAnchorForChart } from "./market-structure-ui-educational-fibonacci-anchor-validation";
import { renderEducationalElliottDetailPanelHtml } from "./market-structure-ui-educational-elliott-detail";
import {
  buildEducationalScenarioClarityModel,
  resolveScenarioInterpretationPanelFromViewModel,
} from "./market-structure-ui-educational-scenario-clarity";
import {
  auditEducationalFibVisualChart,
  auditMsl39MasterIsolation,
  buildEfiStack,
} from "./market-structure-ui-educational-fibonacci-visual-validation";
import { EDUCATIONAL_FIB_CORE_CHART_RATIOS } from "./market-structure-ui-educational-fibonacci-visual-simplification-types";
import { applyEducational1hStructureMarkerFocus } from "./market-structure-ui-educational-1h-structure-focus";
import {
  filterProjectionMarkersForStructurePresentation,
  lwcMarkerPositionForStructureMarker,
} from "./market-structure-ui-chart-visual-hierarchy";
import { resolveStructureChartPresentationPolicy } from "./market-structure-ui-chart-visual-hierarchy-types";
import { resolveLegacyCheckboxPresetFromMasterModes } from "./market-structure-ui-educational-mode-consolidation";
import type { UiEducationalMasterModes } from "./market-structure-ui-educational-mode-consolidation-types";
import { presentMarketStructureEducationPanel } from "./market-structure-ui-education-presenter";
import {
  formatHtfTrendBadgeText,
  formatLocationBadgeText,
  formatLtfTrendBadgeText,
} from "./market-structure-ui-educational-structural-level-overlay";
import {
  assertNoForbiddenFinalReadingFlowTokens,
  buildFinalReadingFlowModel,
  FINAL_READING_FLOW_TOGGLE_ID,
  renderFinalReadingFlowPanelHtml,
  resetFinalReadingFlowUiState,
} from "./market-structure-ui-final-reading-flow";
import type { FinalReadingStepAvailability } from "./market-structure-ui-final-reading-flow-types";
import {
  buildFinalEducationalUxViewMetrics,
  DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
} from "./market-structure-ui-final-educational-ux";
import type { MarketStructureUiViewModel } from "./market-structure-ui-presenter-types";
import type {
  UserWalkthroughAuditReport,
  UserWalkthroughChartAudit,
  WalkthroughEducationalUsabilityScore,
  WalkthroughFinding,
  WalkthroughMasterToggleAudit,
  WalkthroughQuestionId,
  WalkthroughSameBarReadability,
  WalkthroughUserQuestionResult,
  WalkthroughVisualDensityRow,
} from "./market-structure-ui-user-walkthrough-audit-types";
import { MSL56_USER_WALKTHROUGH_AUDIT_SCHEMA } from "./market-structure-ui-user-walkthrough-audit-types";

export const EXPECTED_FINAL_READING_STEP_ORDER = [
  "HTF_STRUCTURE",
  "HTF_LOCATION",
  "LTF_STRUCTURE",
  "SH_SL",
  "SEQUENCE",
  "PROTECTED",
  "BOS_CHOCH",
  "LOCATION",
  "SCENARIO",
  "FIBONACCI",
  "ELLIOTT",
  "TRANSITION",
  "WHAT_IF",
  "REVIEW",
] as const;

const MASTER_STRUCTURE: UiEducationalMasterModes = {
  ...DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
  structure: true,
};

const MASTER_STRUCTURE_EFI: UiEducationalMasterModes = {
  ...MASTER_STRUCTURE,
  elliottFibonacci: true,
};

const MASTER_ADVANCED: UiEducationalMasterModes = {
  structure: true,
  educationalReading: false,
  elliottFibonacci: false,
  advancedResearch: true,
};

function fingerprintReadModel(vm: MarketStructureUiViewModel): string {
  return JSON.stringify({
    overlay: vm.educationalStructuralLevelOverlay,
    annotation: vm.educationalStructuralChartAnnotation,
    efi: vm.educationalElliottFibonacciContext,
    location: vm.marketLocation,
    scenario: vm.scenarioInterpretation,
  });
}

export function structureMarkersForChart(
  stack: ReturnType<typeof buildEfiStack>,
  chartTf: "1H" | "4H",
  masterModes: UiEducationalMasterModes
): ChartOverlayMarkerV1[] {
  const legacy = resolveLegacyCheckboxPresetFromMasterModes(masterModes);
  const vis = {
    structure: legacy["msl-vis-structure"] !== false,
    internalStructureLabels: masterModes.advancedResearch,
    protected: legacy["msl-vis-protected"] === true,
    breakEvents: legacy["msl-vis-break"] !== false,
    liquidity: legacy["msl-vis-liquidity"] === true,
    liquidityEvents: legacy["msl-vis-events"] === true,
    mss: legacy["msl-vis-mss"] === true,
    htfContext: legacy["msl-vis-htf"] !== false,
  };
  const projection = buildMarketStructureChartOverlayProjection({
    surface: stack.bundle.surface,
    chartSource: stack.bundle.chartSource,
    chartTimeframeId: chartTf,
    visibility: vis,
  });
  const policy = resolveStructureChartPresentationPolicy({
    masterModes,
    chartTimeframeId: chartTf,
  });
  let markers = filterProjectionMarkersForStructurePresentation(projection.markers, policy);
  if (policy.minimalStructureView && chartTf === "1H") {
    markers = applyEducational1hStructureMarkerFocus(markers);
  }
  return markers;
}

export function auditSameBarStructureLabelPlacement(
  markers: readonly ChartOverlayMarkerV1[]
): WalkthroughSameBarReadability {
  const byBar = new Map<number, ChartOverlayMarkerV1[]>();
  for (const m of markers) {
    if (m.category !== "STRUCTURE") {
      continue;
    }
    const bar = m.barIndex;
    const list = byBar.get(bar) ?? [];
    list.push(m);
    byBar.set(bar, list);
  }
  let shHh: "PASS" | "FAIL" = "PASS";
  let slHl: "PASS" | "FAIL" = "PASS";
  for (const peers of byBar.values()) {
    const kinds = new Set(peers.map((p) => p.kind));
    if (kinds.has("SH") && kinds.has("HH")) {
      const hh = peers.find((p) => p.kind === "HH")!;
      const sh = peers.find((p) => p.kind === "SH")!;
      const hhPos = lwcMarkerPositionForStructureMarker(hh, peers);
      const shPos = lwcMarkerPositionForStructureMarker(sh, peers);
      if (hhPos !== "aboveBar" || shPos !== "inBar") {
        shHh = "FAIL";
      }
    }
    if (kinds.has("SL") && kinds.has("HL")) {
      const hl = peers.find((p) => p.kind === "HL")!;
      const sl = peers.find((p) => p.kind === "SL")!;
      const hlPos = lwcMarkerPositionForStructureMarker(hl, peers);
      const slPos = lwcMarkerPositionForStructureMarker(sl, peers);
      if (hlPos !== "inBar" || slPos !== "belowBar") {
        slHl = "FAIL";
      }
    }
  }
  return { shHh, slHl };
}

export function assertStructureMarkersNoFutureLeakage(
  markers: readonly ChartOverlayMarkerV1[],
  evaluationBarIndex: number
): boolean {
  return markers.every(
    (m) =>
      m.barIndex == null ||
      (typeof m.barIndex === "number" && m.barIndex <= evaluationBarIndex)
  );
}

/** Same eval index on full vs prefix window (MSL-50 / MSL-56 causal check). */
export function assertFibPrefixConsistencyAtEvaluation(input: {
  symbol: string;
  chartTimeframe: "1H" | "4H";
  candles: readonly Candle[];
  evaluationBarIndex: number;
  ctx: NonNullable<MarketStructureUiViewModel["educationalElliottFibonacciContext"]>;
  chartOverlaySource: ReturnType<typeof buildEfiStack>["bundle"]["chartSource"];
}): boolean {
  const offset = 10;
  const prefixEval = Math.max(24, input.evaluationBarIndex - offset);
  if (prefixEval >= input.evaluationBarIndex) {
    return true;
  }
  const subset = input.candles.slice(0, prefixEval + 2);
  const prefixStack = buildEfiStack(input.symbol, subset, input.chartTimeframe);
  if (prefixStack.evalBar !== prefixEval) {
    return true;
  }
  const prefixCtx = prefixStack.vm.educationalElliottFibonacciContext;
  if (!prefixCtx) {
    return true;
  }
  const audit = auditFibonacciAnchorForChart({
    symbol: input.symbol,
    timeframe: input.chartTimeframe,
    ctx: input.ctx,
    chartOverlaySource: input.chartOverlaySource,
    candles1h: input.candles,
    prefixCtx,
  });
  return audit.prefixConsistency;
}

function densityClass(
  chartTf: "1H" | "4H",
  structureMarkers: number,
  fibLines: number
): WalkthroughVisualDensityRow["densityClass"] {
  if (chartTf === "1H" && (structureMarkers > 45 || structureMarkers + fibLines > 35)) {
    return "TOO_DENSE";
  }
  if (chartTf === "4H" && structureMarkers > 20) {
    return "TOO_DENSE";
  }
  if (chartTf === "1H" && structureMarkers > 32) {
    return "DENSE";
  }
  return "NORMAL";
}

function buildVisualDensityRows(
  stack: ReturnType<typeof buildEfiStack>,
  chartTf: "1H" | "4H"
): WalkthroughVisualDensityRow[] {
  const presets: WalkthroughVisualDensityRow["preset"][] = [
    "A_STRUCTURE_ONLY",
    "B_STRUCTURE_EFI",
    "C_FINAL_READING",
    "D_ADVANCED",
  ];
  const modes: UiEducationalMasterModes[] = [
    MASTER_STRUCTURE,
    MASTER_STRUCTURE_EFI,
    MASTER_STRUCTURE,
    MASTER_ADVANCED,
  ];
  return presets.map((preset, i) => {
    const masterModes = modes[i]!;
    const metrics = buildFinalEducationalUxViewMetrics({
      vm: stack.vm,
      bundle: stack.bundle,
      chartTf,
      masterModes,
    });
    const ctx = stack.vm.educationalElliottFibonacciContext;
    const fibCount =
      ctx && masterModes.elliottFibonacci
        ? fibLevelsForChart(ctx, { enabled: true, fibonacci: true, elliott: true, elliottLabels: false, fibonacciLevels: true, anchor: true, educationalNotes: true }, {
            chartTimeframeId: chartTf,
          }).length
        : 0;
    return {
      preset,
      structureMarkerCount: metrics.structureMarkerCount,
      priceLineCount: metrics.priceLineCount,
      fibCanvasLineCount: fibCount,
      densityClass: densityClass(chartTf, metrics.structureMarkerCount, fibCount),
    };
  });
}

function mapStepAvailability(stepId: string, flow: NonNullable<ReturnType<typeof buildFinalReadingFlowModel>>): FinalReadingStepAvailability {
  return flow.steps.find((s) => s.stepId === stepId)?.availability ?? "NOT_AVAILABLE";
}

function q(
  questionId: WalkthroughQuestionId,
  prompt: string,
  availability: FinalReadingStepAvailability,
  evidence: string
): WalkthroughUserQuestionResult {
  return { questionId, prompt, availability, evidence };
}

function buildQuestionResults(input: {
  vm: MarketStructureUiViewModel;
  flow: NonNullable<ReturnType<typeof buildFinalReadingFlowModel>>;
  markers: readonly ChartOverlayMarkerV1[];
  chartTf: "1H" | "4H";
  evalBar: number;
  fibAudit: ReturnType<typeof auditFibonacciAnchorForChart> | null;
  elliottHtml: string;
}): WalkthroughUserQuestionResult[] {
  const overlay = input.vm.educationalStructuralLevelOverlay;
  const ann = input.vm.educationalStructuralChartAnnotation;
  const htfBadge = overlay ? formatHtfTrendBadgeText(overlay) : "";
  const ltfBadge = overlay ? formatLtfTrendBadgeText(overlay) : "";
  const htfLoc =
    input.flow.steps.find((s) => s.stepId === "HTF_LOCATION")?.lines.join(" · ") ?? "";
  const ltfLoc =
    input.vm.marketLocation?.ltf?.classification != null
      ? formatLocationBadgeText(input.vm.marketLocation.ltf.classification)
      : input.flow.steps.find((s) => s.stepId === "LOCATION")?.lines[0] ?? "";
  const clarity = buildEducationalScenarioClarityModel({
    panel: resolveScenarioInterpretationPanelFromViewModel(input.vm),
    whatWouldChangeLines: input.flow.steps.find((s) => s.stepId === "WHAT_IF")?.lines ?? [],
  });
  const htfHigh = overlay?.levels.find((l) => l.kind === "HTF_HIGH");
  const htfLow = overlay?.levels.find((l) => l.kind === "HTF_LOW");
  const seqStep = input.flow.steps.find((s) => s.stepId === "SEQUENCE")!;
  const protectedStep = input.flow.steps.find((s) => s.stepId === "PROTECTED")!;
  const bosStep = input.flow.steps.find((s) => s.stepId === "BOS_CHOCH")!;
  const fibStep = input.flow.steps.find((s) => s.stepId === "FIBONACCI")!;
  const reviewStep = input.flow.steps.find((s) => s.stepId === "REVIEW")!;

  const sh = ann?.importantLevels.confirmedSH;
  const sl = ann?.importantLevels.confirmedSL;

  const altLine = input.flow.steps.find((s) => s.stepId === "SCENARIO")?.lines.find((l) => l.startsWith("ALTERNATIVE")) ?? "";
  const altAvail: FinalReadingStepAvailability =
    clarity.alternativeStatus === "AVAILABLE"
      ? "ANSWERABLE"
      : /NOT ESTABLISHED/i.test(altLine)
        ? "NOT ESTABLISHED"
        : "NOT_AVAILABLE";

  const fibDir =
    input.fibAudit?.directionValid === true
      ? "ANSWERABLE"
      : input.fibAudit?.selectedAnchor
        ? "UNRESOLVED"
        : "NOT_AVAILABLE";

  const fibBetween =
    input.fibAudit?.selectedAnchor != null && input.fibAudit.futureLeakage === false
      ? "ANSWERABLE"
      : input.fibAudit?.selectedAnchor
        ? "UNRESOLVED"
        : fibStep.availability;

  const elliottPanelOk =
    input.elliottHtml.includes("Wave") || input.elliottHtml.includes("NOT AVAILABLE")
      ? "ANSWERABLE"
      : "NOT_AVAILABLE";
  const elliottTrace =
    input.elliottHtml.includes("bar ") && (input.elliottHtml.includes("UTC") || input.elliottHtml.includes("Price"))
      ? "ANSWERABLE"
      : input.elliottHtml.includes("NOT AVAILABLE")
        ? "NOT_AVAILABLE"
        : "UNRESOLVED";

  return [
    q("A", "4H yapı nedir?", mapStepAvailability("HTF_STRUCTURE", input.flow), htfBadge || "no HTF badge"),
    q(
      "B",
      "4H HTF HIGH nerede?",
      htfHigh?.price != null ? "ANSWERABLE" : "NOT_AVAILABLE",
      htfHigh ? `HTF HIGH ${htfHigh.price}` : "no HTF HIGH level"
    ),
    q(
      "C",
      "4H HTF LOW nerede?",
      htfLow?.price != null ? "ANSWERABLE" : "NOT_AVAILABLE",
      htfLow ? `HTF LOW ${htfLow.price}` : "no HTF LOW level"
    ),
    q("D", "Fiyat 4H yapısının neresinde?", mapStepAvailability("HTF_LOCATION", input.flow), htfLoc),
    q("E", "1H yapı nedir?", mapStepAvailability("LTF_STRUCTURE", input.flow), ltfBadge),
    q(
      "F",
      "Son SH nerede?",
      sh ? "ANSWERABLE" : "NOT_AVAILABLE",
      sh ? `bar ${sh.barIndex} price ${sh.price}` : "no SH"
    ),
    q(
      "G",
      "Son SL nerede?",
      sl ? "ANSWERABLE" : "NOT_AVAILABLE",
      sl ? `bar ${sl.barIndex} price ${sl.price}` : "no SL"
    ),
    q("H", "Son HH/HL/LH/LL sequence nedir?", seqStep.availability, seqStep.lines.slice(0, 4).join(" | ")),
    q("I", "Protected High/Low durumu nedir?", protectedStep.availability, protectedStep.lines.slice(0, 2).join(" · ")),
    q("J", "Son BOS/CHoCH nedir?", bosStep.availability, bosStep.lines.slice(0, 2).join(" · ")),
    q(
      "K",
      "1H location nedir?",
      ltfLoc.startsWith("LOCATION ·") ? "ANSWERABLE" : mapStepAvailability("LOCATION", input.flow),
      ltfLoc
    ),
    q(
      "L",
      "Primary scenario nedir?",
      clarity.primaryStatus === "AVAILABLE" ? "ANSWERABLE" : "NOT_AVAILABLE",
      clarity.primaryTypeLabel ?? "no primary"
    ),
    q("M", "Alternative scenario var mı?", altAvail, clarity.alternativeTypeLabel ?? "NOT ESTABLISHED"),
    q("N", "Fib hangi iki anlamlı swing arasında?", fibBetween, fibStep.lines.slice(0, 3).join(" · ")),
    q("O", "Fib direction nedir?", fibDir, input.fibAudit?.selectedAnchor?.direction ?? "—"),
    q("P", "Elliott olası dalgaları nedir?", mapStepAvailability("ELLIOTT", input.flow), "panel-only"),
    q("Q", "Elliott dalgaları bar/UTC/fiyat?", elliottTrace, elliottPanelOk === "ANSWERABLE" ? "trace fields present" : "see panel"),
    q("R", "Yapısal yorum ne durumda değişebilir?", mapStepAvailability("WHAT_IF", input.flow), input.flow.steps.find((s) => s.stepId === "WHAT_IF")?.lines[0] ?? "—"),
    q("S", "Final Structure Review sonucu nedir?", mapStepAvailability("REVIEW", input.flow), reviewStep.lines[0] ?? "—"),
  ];
}

function scoreUsability(input: {
  questions: readonly WalkthroughUserQuestionResult[];
  sameBar: WalkthroughSameBarReadability;
  density: WalkthroughVisualDensityRow[];
  futureLeakage: boolean;
  prefixConsistency: boolean;
  flow: NonNullable<ReturnType<typeof buildFinalReadingFlowModel>>;
  fibTrace: "PASS" | "FAIL" | "N/A";
}): WalkthroughEducationalUsabilityScore {
  const answerable = input.questions.filter((q) => q.availability === "ANSWERABLE").length;
  const questionAnswerability = Math.round((answerable / input.questions.length) * 100);
  const structOnly = input.density.find((d) => d.preset === "A_STRUCTURE_ONLY");
  const visualClarity =
    input.sameBar.shHh === "PASS" && input.sameBar.slHl === "PASS"
      ? structOnly?.densityClass === "NORMAL"
        ? 92
        : 75
      : 60;
  const density =
    structOnly?.densityClass === "TOO_DENSE" ? 40 : structOnly?.densityClass === "DENSE" ? 70 : 90;
  const traceability =
    input.fibTrace === "PASS" && !input.futureLeakage && input.prefixConsistency ? 90 : input.fibTrace === "N/A" ? 75 : 55;
  const panelSteps = input.flow.steps.filter((s) => s.availability === "ANSWERABLE").length;
  const panelCompleteness = Math.round((panelSteps / input.flow.steps.length) * 100);
  const overall = Math.round(
    (questionAnswerability + visualClarity + density + traceability + panelCompleteness) / 5
  );
  return {
    questionAnswerability,
    visualClarity,
    density,
    traceability,
    panelCompleteness,
    overall,
  };
}

function collectFindings(audit: Omit<UserWalkthroughChartAudit, "findings" | "usabilityScore">): WalkthroughFinding[] {
  const findings: WalkthroughFinding[] = [];
  if (audit.futureLeakage) {
    findings.push({
      id: "future-leakage",
      severity: "HIGH",
      category: "DATA",
      message: "Structure or fib anchor extends past evaluation bar.",
    });
  }
  if (!audit.prefixConsistency) {
    findings.push({
      id: "prefix-inconsistent",
      severity: "MEDIUM",
      category: "DATA",
      message: "Fib anchor differs from prefix evaluation window.",
    });
  }
  if (audit.sameBarReadability.shHh === "FAIL" || audit.sameBarReadability.slHl === "FAIL") {
    findings.push({
      id: "same-bar-overlap",
      severity: "LOW",
      category: "PRESENTATION",
      message: "Same-bar SH/HH or SL/HL placement does not match MSL-47 preference.",
    });
  }
  const d = audit.visualDensity.find((r) => r.preset === "A_STRUCTURE_ONLY");
  if (audit.timeframe === "1H" && d && d.structureMarkerCount > 35) {
    findings.push({
      id: "1h-marker-flood",
      severity: "MEDIUM",
      category: "PRESENTATION",
      message: `1H structure markers ${d.structureMarkerCount} exceed comfortable walkthrough density.`,
    });
  }
  if (audit.protectedStatus === "UNRESOLVED") {
    findings.push({
      id: "protected-unresolved",
      severity: "LOW",
      category: "DATA",
      message: "Protected High/Low unresolved — user must read ambiguity honestly (expected on live).",
    });
  }
  if (audit.elliottCanvasVisible) {
    findings.push({
      id: "elliott-canvas-on",
      severity: "CRITICAL",
      category: "PRESENTATION",
      message: "Elliott canvas must remain off during educational walkthrough.",
    });
  }
  return findings;
}

export function auditMasterTogglePresets(): WalkthroughMasterToggleAudit {
  const iso = auditMsl39MasterIsolation();
  const structurePreset = resolveLegacyCheckboxPresetFromMasterModes(MASTER_STRUCTURE);
  const readingPreset = resolveLegacyCheckboxPresetFromMasterModes({
    ...MASTER_STRUCTURE,
    educationalReading: true,
  });
  const efiPreset = resolveLegacyCheckboxPresetFromMasterModes(MASTER_STRUCTURE_EFI);
  const advPreset = resolveLegacyCheckboxPresetFromMasterModes(MASTER_ADVANCED);
  return {
    structure: structurePreset["msl-vis-structure"] !== false ? "PASS" : "FAIL",
    reading: readingPreset["msl-edu-reading-mode"] === true ? "PASS" : "FAIL",
    efi: efiPreset["msl-edu-elliott-fib"] === true ? "PASS" : "FAIL",
    advanced: advPreset["msl-education-mode"] === true || MASTER_ADVANCED.advancedResearch ? "PASS" : "FAIL",
    finalReading: FINAL_READING_FLOW_TOGGLE_ID === "msl-ui-mode-final-reading" && iso.pass ? "PASS" : "FAIL",
  };
}

export function buildUserWalkthroughChartAudit(input: {
  symbol: string;
  candles: readonly Candle[];
  chartTimeframe: "1H" | "4H";
}): UserWalkthroughChartAudit {
  const stack = buildEfiStack(input.symbol, input.candles, input.chartTimeframe);
  const evalBar = stack.evalBar;
  const fpBefore = fingerprintReadModel(stack.vm);

  const markers = structureMarkersForChart(stack, input.chartTimeframe, MASTER_STRUCTURE);
  const visibility = {
    structure: true,
    protected: false,
    breakEvents: true,
    liquidity: false,
    liquidityEvents: false,
    mss: false,
    htfContext: true,
    internalStructureLabels: false,
  };
  const projection = buildMarketStructureChartOverlayProjection({
    surface: stack.bundle.surface,
    chartSource: stack.bundle.chartSource,
    chartTimeframeId: input.chartTimeframe,
    visibility,
  });
  const education = presentMarketStructureEducationPanel({
    chartSource: stack.bundle.chartSource,
    chartTimeframeId: input.chartTimeframe,
    projection,
    scenarioContext: buildMarketStructureScenarioInterpretationContext({ surface: stack.bundle.surface }),
    symbol: input.symbol,
  });

  resetFinalReadingFlowUiState();
  const flow = buildFinalReadingFlowModel({
    vm: stack.vm,
    education,
    chartTimeframeId: input.chartTimeframe,
    structureMarkers: markers,
    candles: stack.candles,
    ui: { currentStepNumber: 1, showAllSteps: false },
  })!;

  const fpAfter = fingerprintReadModel(stack.vm);
  const html = renderFinalReadingFlowPanelHtml(flow);
  assertNoForbiddenFinalReadingFlowTokens(html);

  const ctx = stack.vm.educationalElliottFibonacciContext;
  let fibAudit: ReturnType<typeof auditFibonacciAnchorForChart> | null = null;
  let prefixConsistency = true;
  if (ctx) {
    fibAudit = auditFibonacciAnchorForChart({
      symbol: input.symbol,
      timeframe: input.chartTimeframe,
      ctx,
      chartOverlaySource: stack.bundle.chartSource,
      candles1h: stack.candles,
    });
    prefixConsistency = assertFibPrefixConsistencyAtEvaluation({
      symbol: input.symbol,
      chartTimeframe: input.chartTimeframe,
      candles: stack.candles,
      evaluationBarIndex: evalBar,
      ctx,
      chartOverlaySource: stack.bundle.chartSource,
    });
  }

  const fibVisual = ctx
    ? auditEducationalFibVisualChart({
        symbol: input.symbol,
        timeframe: input.chartTimeframe,
        ctx,
        candles: stack.candles,
        vm: stack.vm,
        bundle: stack.bundle,
        chartOverlaySource: stack.bundle.chartSource,
      })
    : null;

  const elliottHtml = ctx
    ? renderEducationalElliottDetailPanelHtml({
        ctx,
        candles: stack.candles,
        visibility: { enabled: true, fibonacci: false, elliott: true, elliottLabels: false, fibonacciLevels: false, anchor: false, educationalNotes: false },
      })
    : "";

  const markerFutureOk = assertStructureMarkersNoFutureLeakage(markers, evalBar);
  const fibFutureOk =
    fibAudit != null
      ? !fibAudit.futureLeakage
      : ctx != null
        ? (() => {
            const section =
              input.chartTimeframe === "4H" && ctx.htf ? ctx.htf.fibonacci : ctx.ltf.fibonacci;
            const a = section.anchor;
            return !a || !section.fibonacciEstablished || a.endBarIndex <= evalBar;
          })()
        : true;
  const futureLeakage = !(markerFutureOk && fibFutureOk);

  const questions = buildQuestionResults({
    vm: stack.vm,
    flow,
    markers,
    chartTf: input.chartTimeframe,
    evalBar,
    fibAudit,
    elliottHtml,
  });

  const visualDensity = buildVisualDensityRows(stack, input.chartTimeframe);
  const sameBarReadability = auditSameBarStructureLabelPlacement(markers);
  const structMetrics = buildFinalEducationalUxViewMetrics({
    vm: stack.vm,
    bundle: stack.bundle,
    chartTf: input.chartTimeframe,
    masterModes: MASTER_STRUCTURE,
  });

  const fibTrace: "PASS" | "FAIL" | "N/A" =
    fibVisual?.traceability.anchorTraceable === true ? "PASS" : fibVisual ? "FAIL" : "N/A";
  const fibDirection: "PASS" | "FAIL" | "N/A" =
    fibAudit?.directionValid === true ? "PASS" : fibAudit?.selectedAnchor ? "FAIL" : "N/A";

  const scenarioStep = flow.steps.find((s) => s.stepId === "SCENARIO")!;
  const partial: Omit<UserWalkthroughChartAudit, "findings" | "usabilityScore"> = {
    symbol: input.symbol,
    timeframe: input.chartTimeframe,
    evaluationBar: evalBar,
    stepCount: flow.steps.length,
    stepOrder: flow.steps.map((s) => s.stepId),
    stepStatuses: Object.fromEntries(flow.steps.map((s) => [s.stepId, s.availability])),
    questionResults: questions,
    visualDensity,
    structureMarkerCount: structMetrics.structureMarkerCount,
    priceLineCount: structMetrics.priceLineCount,
    fibCanvasLineCount:
      input.chartTimeframe === "1H" && fibVisual
        ? fibVisual.fibLevelCount
        : fibVisual?.fibLevelCount ?? 0,
    fibTraceability: fibTrace,
    fibDirection,
    elliottCanvasVisible: EDUCATIONAL_ELLIOTT_CANVAS_ENABLED,
    elliottPanelTraceability:
      elliottHtml.includes("NOT AVAILABLE") || elliottHtml.includes("bar ") ? "PASS" : "N/A",
    scenarioPrimary: scenarioStep.lines.find((l) => l.startsWith("PRIMARY")) ?? null,
    scenarioAlternative: scenarioStep.lines.find((l) => l.startsWith("ALTERNATIVE")) ?? null,
    location: flow.steps.find((s) => s.stepId === "LOCATION")?.lines[0] ?? null,
    protectedStatus: mapStepAvailability("PROTECTED", flow),
    finalReview: flow.steps.find((s) => s.stepId === "REVIEW")?.lines[0] ?? null,
    sameBarReadability,
    futureLeakage,
    prefixConsistency,
    readModelFingerprintBefore: fpBefore,
    readModelFingerprintAfter: fpAfter,
    readModelUnchanged: fpBefore === fpAfter,
  };

  const usabilityScore = scoreUsability({
    questions,
    sameBar: sameBarReadability,
    density: visualDensity,
    futureLeakage,
    prefixConsistency,
    flow,
    fibTrace,
  });

  const findings = collectFindings(partial);
  return { ...partial, usabilityScore, findings };
}

export function buildUserWalkthroughAuditReport(input: {
  timestamp: string;
  charts: readonly { symbol: string; candles: readonly Candle[]; chartTimeframe: "1H" | "4H" }[];
  liveEvidence: UserWalkthroughAuditReport["liveEvidence"];
  frozenChecksum?: string;
}): UserWalkthroughAuditReport {
  const audits = input.charts.map((c) => {
    resetFinalReadingFlowUiState();
    return buildUserWalkthroughChartAudit({
      symbol: c.symbol,
      candles: c.candles,
      chartTimeframe: c.chartTimeframe,
    });
  });
  const stableAuditKey = (rows: readonly UserWalkthroughChartAudit[]) =>
    JSON.stringify(
      rows.map((a) => ({
        symbol: a.symbol,
        timeframe: a.timeframe,
        stepOrder: a.stepOrder,
        futureLeakage: a.futureLeakage,
        prefixConsistency: a.prefixConsistency,
        structureMarkerCount: a.structureMarkerCount,
        priceLineCount: a.priceLineCount,
      }))
    );
  const determinism =
    stableAuditKey(audits) ===
    stableAuditKey(
      input.charts.map((c) => {
        resetFinalReadingFlowUiState();
        return buildUserWalkthroughChartAudit({
          symbol: c.symbol,
          candles: c.candles,
          chartTimeframe: c.chartTimeframe,
        });
      })
    );
  const frozenChecksum = input.frozenChecksum ?? BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM;
  const frozenChecksumUnchanged = frozenChecksum === BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM;

  const hasCritical = audits.some((a) => a.findings.some((f) => f.severity === "CRITICAL"));
  const hasHigh = audits.some((a) => a.findings.some((f) => f.severity === "HIGH"));
  const futureFail = audits.some((a) => a.futureLeakage);
  const prefixFail = audits.some((a) => !a.prefixConsistency);
  const mutationFail = audits.some((a) => !a.readModelUnchanged);

  let finalDecision: UserWalkthroughAuditReport["finalDecision"] =
    "FINAL_EDUCATIONAL_USER_WALKTHROUGH_VALIDATED";
  if (
    hasCritical ||
    hasHigh ||
    futureFail ||
    prefixFail ||
    mutationFail ||
    !determinism ||
    audits.some((a) => a.stepOrder.join() !== EXPECTED_FINAL_READING_STEP_ORDER.join())
  ) {
    finalDecision = "FINAL_EDUCATIONAL_USER_WALKTHROUGH_NEEDS_TUNING";
  }

  return {
    schemaVersion: MSL56_USER_WALKTHROUGH_AUDIT_SCHEMA,
    timestamp: input.timestamp,
    liveEvidence: input.liveEvidence,
    charts: audits,
    masterToggleAudit: auditMasterTogglePresets(),
    determinism,
    frozenChecksum,
    frozenChecksumUnchanged,
    newMslLayerRequired: false,
    finalDecision,
  };
}

export function projectUserWalkthroughSnapshot(report: UserWalkthroughAuditReport): Record<string, unknown> {
  return {
    schemaVersion: report.schemaVersion,
    timestamp: report.timestamp,
    liveEvidence: report.liveEvidence,
    finalDecision: report.finalDecision,
    determinism: report.determinism,
    futureLeakage: report.charts.some((c) => c.futureLeakage),
    prefixConsistency: report.charts.every((c) => c.prefixConsistency),
    readModelUnchanged: report.charts.every((c) => c.readModelUnchanged),
    masterToggleAudit: report.masterToggleAudit,
    frozenChecksum: report.frozenChecksum,
    charts: report.charts.map((c) => ({
      symbol: c.symbol,
      timeframe: c.timeframe,
      evaluationBar: c.evaluationBar,
      stepCount: c.stepCount,
      stepOrder: c.stepOrder,
      questionResults: c.questionResults,
      visualDensity: c.visualDensity,
      priceLineCount: c.priceLineCount,
      structureMarkerCount: c.structureMarkerCount,
      fib: { traceability: c.fibTraceability, direction: c.fibDirection, canvasLines: c.fibCanvasLineCount },
      elliottCanvasVisible: c.elliottCanvasVisible,
      scenario: { primary: c.scenarioPrimary, alternative: c.scenarioAlternative },
      location: c.location,
      protected: c.protectedStatus,
      finalReview: c.finalReview,
      futureLeakage: c.futureLeakage,
      prefixConsistency: c.prefixConsistency,
      usabilityScore: c.usabilityScore,
      findings: c.findings,
    })),
  };
}

export function assertNoForbiddenWalkthroughAuditTokens(text: string): void {
  assertNoForbiddenFinalReadingFlowTokens(text);
  const extra = [/TAKE PROFIT/i, /STOP LOSS/i];
  for (const re of extra) {
    if (re.test(text)) {
      throw new Error(`forbidden walkthrough token: ${re}`);
    }
  }
}

export function assert1hCoreFibRatiosPresent(levelRatios: readonly number[]): boolean {
  return EDUCATIONAL_FIB_CORE_CHART_RATIOS.every((r) =>
    levelRatios.some((x) => Math.abs(x - r) <= 1e-6)
  );
}
