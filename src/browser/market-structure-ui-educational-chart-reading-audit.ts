import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../wave/market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureChartOverlayProjection } from "../wave/market-structure/market-structure-chart-overlay";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../wave/historical-frozen-ohlcv-dataset-types";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../wave/historical-frozen-ohlcv-dataset-hash";
import type { Candle } from "../wave/types";
import { presentMarketStructureUiViewModel } from "./market-structure-ui-presenter";
import type { MarketStructureUiViewModel } from "./market-structure-ui-presenter-types";
import {
  augmentSwingLevelsForChartDisplay,
  describeSwingLevelChartGap,
  filterOverlayLevelsForChart,
  formatHtfTrendBadgeText,
  formatLocationBadgeText,
  formatLtfTrendBadgeText,
} from "./market-structure-ui-educational-structural-level-overlay";
import { buildEducationalReadingWorkflowModel } from "./market-structure-ui-educational-reading-workflow";
import { presentMarketStructureEducationPanel } from "./market-structure-ui-education-presenter";
import { buildMarketStructureScenarioInterpretationContext } from "../wave/market-structure/market-structure-scenario-interpretation";
import {
  countGraySquareStructureMarkers,
  countMarkersByKind,
  filterOverlayLevelsForStructurePresentation,
  filterProjectionMarkersForStructurePresentation,
} from "./market-structure-ui-chart-visual-hierarchy";
import { resolveStructureChartPresentationPolicy } from "./market-structure-ui-chart-visual-hierarchy-types";
import { resolveLegacyCheckboxPresetFromMasterModes } from "./market-structure-ui-educational-mode-consolidation";
import type { UiEducationalMasterModes } from "./market-structure-ui-educational-mode-consolidation-types";
import { fibLevelsForChart } from "./market-structure-ui-educational-elliott-fibonacci-context";
import type {
  AuditFinding,
  AuditSeverity,
  ChartMarkerMetrics,
  EducationalChartReadingAuditReport,
  MasterModeCombinationAudit,
  ShSlDisplayAudit,
  TimeframeChartAudit,
  UserQuestionAudit,
  ViewModeVerdict,
} from "./market-structure-ui-educational-chart-reading-audit-types";
import {
  MARKET_STRUCTURE_EDUCATIONAL_CHART_READING_AUDIT_SCHEMA_VERSION,
} from "./market-structure-ui-educational-chart-reading-audit-types";
import {
  buildEducationalScenarioClarityModel,
  resolveScenarioInterpretationPanelFromViewModel,
} from "./market-structure-ui-educational-scenario-clarity";

const SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };

const DAILY_PRESET: UiEducationalMasterModes = {
  structure: true,
  educationalReading: false,
  elliottFibonacci: false,
  advancedResearch: false,
};

const EDU_PRESET: UiEducationalMasterModes = {
  structure: true,
  educationalReading: true,
  elliottFibonacci: false,
  advancedResearch: false,
};

const EFI_PRESET: UiEducationalMasterModes = {
  structure: true,
  educationalReading: true,
  elliottFibonacci: true,
  advancedResearch: false,
};

function closedEval(len: number): number {
  return len - 1;
}

function masterPresetLabel(m: UiEducationalMasterModes): string {
  const parts: string[] = [];
  if (m.structure) parts.push("STRUCTURE");
  if (m.educationalReading) parts.push("READING");
  if (m.elliottFibonacci) parts.push("EFI");
  if (m.advancedResearch) parts.push("ADVANCED");
  return parts.join("+") || "NONE";
}

function buildVm(
  symbol: string,
  candles: readonly Candle[],
  evalBar: number
): { vm: MarketStructureUiViewModel; bundle: ReturnType<typeof buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource> } {
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...candles], evaluationBarIndex: evalBar }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    horizonBars: 24,
    swingConfig: SWING,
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
  return { vm, bundle };
}

function chartVisibilityForPreset(m: UiEducationalMasterModes) {
  const legacy = resolveLegacyCheckboxPresetFromMasterModes(m);
  return {
    structure: legacy["msl-vis-structure"] !== false,
    internalStructureLabels: legacy["msl-vis-internal"] === true,
    protected: legacy["msl-vis-protected"] === true,
    breakEvents: legacy["msl-vis-break"] !== false,
    liquidity: legacy["msl-vis-liquidity"] === true,
    liquidityEvents: legacy["msl-vis-events"] === true,
    mss: legacy["msl-vis-mss"] === true,
    htfContext: legacy["msl-vis-htf"] !== false,
  };
}

function computeMetrics(
  vm: MarketStructureUiViewModel,
  bundle: ReturnType<typeof buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource>,
  chartTf: "1H" | "4H",
  preset: UiEducationalMasterModes
): ChartMarkerMetrics {
  const vis = chartVisibilityForPreset(preset);
  const projection = buildMarketStructureChartOverlayProjection({
    surface: bundle.surface,
    chartSource: bundle.chartSource,
    chartTimeframeId: chartTf,
    visibility: vis,
  });
  const policy = resolveStructureChartPresentationPolicy({
    masterModes: preset,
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
      chartTf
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

function auditShSl(
  vm: MarketStructureUiViewModel,
  chartTf: "1H" | "4H",
  metrics: ChartMarkerMetrics
): ShSlDisplayAudit {
  const ann = vm.educationalStructuralChartAnnotation!;
  const overlay = vm.educationalStructuralLevelOverlay!;
  const vis = { overlayEnabled: true, majorStructureLevels: true };
  const filtered = filterOverlayLevelsForChart(overlay, vis);
  const gapSh = describeSwingLevelChartGap({
    kind: "SH",
    overlayLevels: filtered,
    annotation: ann,
    visibility: vis,
    chartLevelsAfterAugment: augmentSwingLevelsForChartDisplay(
      filtered,
      ann,
      vis,
      chartTf
    ),
  });
  const gapSl = describeSwingLevelChartGap({
    kind: "SL",
    overlayLevels: filtered,
    annotation: ann,
    visibility: vis,
    chartLevelsAfterAugment: augmentSwingLevelsForChartDisplay(
      filtered,
      ann,
      vis,
      chartTf
    ),
  });
  const policy = resolveStructureChartPresentationPolicy({
    masterModes: DAILY_PRESET,
    chartTimeframeId: chartTf,
  });
  const { visible } = filterOverlayLevelsForStructurePresentation(
    augmentSwingLevelsForChartDisplay(filtered, ann, vis, chartTf),
    policy
  );
  return {
    annotationSh: ann.importantLevels.confirmedSH,
    annotationSl: ann.importantLevels.confirmedSL,
    overlayShVisible: visible.some((l) => l.kind === "SH"),
    overlaySlVisible: visible.some((l) => l.kind === "SL"),
    markerShCount: metrics.shCount,
    markerSlCount: metrics.slCount,
    gapReasonSh: gapSh,
    gapReasonSl: gapSl,
    consistent:
      (!ann.importantLevels.confirmedSH || visible.some((l) => l.kind === "SH")) &&
      (!ann.importantLevels.confirmedSL || visible.some((l) => l.kind === "SL")),
  };
}

function auditTimeframe(
  vm: MarketStructureUiViewModel,
  bundle: ReturnType<typeof buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource>,
  chartTf: "1H" | "4H"
): TimeframeChartAudit {
  const metrics = computeMetrics(vm, bundle, chartTf, DAILY_PRESET);
  const policy = resolveStructureChartPresentationPolicy({
    masterModes: DAILY_PRESET,
    chartTimeframeId: chartTf,
  });
  const overlayVis = { overlayEnabled: true, majorStructureLevels: true };
  const { visible, decisions } = filterOverlayLevelsForStructurePresentation(
    augmentSwingLevelsForChartDisplay(
      filterOverlayLevelsForChart(vm.educationalStructuralLevelOverlay!, overlayVis),
      vm.educationalStructuralChartAnnotation!,
      overlayVis,
      chartTf
    ),
    policy
  );
  const hidden = decisions.filter((d) => !d.visible).map((d) => d.kind);
  const flood =
    chartTf === "4H"
      ? metrics.structureMarkerCount > 25
      : metrics.structureMarkerCount > 70;
  return {
    chartTimeframeId: chartTf,
    visibleOverlayKinds: [...new Set(visible.map((l) => l.kind))],
    hiddenOverlayKinds: [...new Set(hidden)],
    markerMetrics: metrics,
    shSlAudit: auditShSl(vm, chartTf, metrics),
    htfHighLowVisible:
      visible.some((l) => l.kind === "HTF_HIGH") &&
      visible.some((l) => l.kind === "HTF_LOW"),
    anaDestekDirencVisible:
      visible.some((l) => l.kind === "MAJOR_SUPPORT") &&
      visible.some((l) => l.kind === "MAJOR_RESISTANCE"),
    markerFloodLikely: flood,
    labelsReadable: metrics.graySquareCount === 0,
  };
}

function buildUserQuestions(
  vm: MarketStructureUiViewModel,
  wf: ReturnType<typeof buildEducationalReadingWorkflowModel>
): UserQuestionAudit[] {
  const overlay = vm.educationalStructuralLevelOverlay;
  const ann = vm.educationalStructuralChartAnnotation;
  const scenarioPanel = resolveScenarioInterpretationPanelFromViewModel(vm);
  const loc = vm.marketLocation;
  const htfBadge = overlay ? formatHtfTrendBadgeText(overlay) : "";
  const ltfBadge = overlay ? formatLtfTrendBadgeText(overlay) : "";
  const locText =
    loc?.ltf?.classification != null
      ? formatLocationBadgeText(loc.ltf.classification)
      : "";
  const hasBos =
    overlay?.levels.some((l) => l.kind === "BOS_UP" || l.kind === "BOS_DOWN") ?? false;
  const hasChoch = overlay?.levels.some((l) => l.kind === "CHOCH") ?? false;
  const protectedLevels =
    overlay?.levels.filter(
      (l) => l.kind === "PROTECTED_HIGH" || l.kind === "PROTECTED_LOW"
    ) ?? [];
  const ambiguousProtected = protectedLevels.some((l) => l.ambiguous);

  return [
    {
      questionId: "A",
      prompt: "4H'ta yapı ne?",
      answerability:
        htfBadge.includes("HTF") && overlay?.levels.some((l) => l.kind === "HTF_HIGH")
          ? "ANSWERABLE"
          : "NOT_CLEAR",
      evidence: htfBadge,
    },
    {
      questionId: "B",
      prompt: "Fiyat 4H yapının neresinde?",
      answerability:
        overlay?.levels.some((l) => l.kind === "CURRENT") &&
        overlay.levels.some((l) => l.kind === "HTF_HIGH")
          ? "ANSWERABLE"
          : "NOT_CLEAR",
      evidence: `CURRENT + HTF bounds in overlay (${overlay?.levels.length ?? 0} levels)`,
    },
    {
      questionId: "C",
      prompt: "1H'ta son SH ve SL nerede?",
      answerability:
        ann?.importantLevels.confirmedSH && ann.importantLevels.confirmedSL
          ? "ANSWERABLE"
          : "NOT_CLEAR",
      evidence: `SH bar ${ann?.importantLevels.confirmedSH?.barIndex ?? "—"} SL bar ${ann?.importantLevels.confirmedSL?.barIndex ?? "—"}`,
    },
    {
      questionId: "D",
      prompt: "1H structure HH/HL mi LH/LL mi?",
      answerability:
        wf && wf.steps.some((s) => s.stepId === "SEQUENCE" && s.lines.length > 0)
          ? "ANSWERABLE"
          : "NOT_CLEAR",
      evidence: "Reading workflow structure label step",
    },
    {
      questionId: "E",
      prompt: "Son BOS / CHoCH ne?",
      answerability:
        hasBos ||
        hasChoch ||
        (wf?.steps.some((s) => s.stepId === "BOS_CHOCH" && s.lines.length > 0) ?? false)
          ? "ANSWERABLE"
          : "NOT_CLEAR",
      evidence: `BOS=${hasBos} CHoCH=${hasChoch}; reading step lines=${wf?.steps.find((s) => s.stepId === "BOS_CHOCH")?.lines.length ?? 0}`,
    },
    {
      questionId: "F",
      prompt: "Protected High/Low nedir?",
      answerability:
        protectedLevels.length > 0 ||
        (wf?.steps.some((s) => /protected/i.test(s.title)) ?? false)
          ? "ANSWERABLE"
          : "NOT_CLEAR",
      evidence: ambiguousProtected
        ? "Protected present; AMBIGUOUS flagged in overlay"
        : `Protected levels in overlay: ${protectedLevels.length}`,
    },
    {
      questionId: "G",
      prompt: "Location nedir?",
      answerability: locText.startsWith("LOCATION ·") ? "ANSWERABLE" : "NOT_CLEAR",
      evidence: locText || ltfBadge,
    },
    {
      questionId: "H",
      prompt: "Primary / Alternative nedir?",
      answerability: (() => {
        const clarity = buildEducationalScenarioClarityModel({
          panel: scenarioPanel,
          whatWouldChangeLines: wf?.whatWouldChangeLines ?? [],
        });
        return clarity.questionH;
      })(),
      evidence: (() => {
        const clarity = buildEducationalScenarioClarityModel({
          panel: scenarioPanel,
          whatWouldChangeLines: wf?.whatWouldChangeLines ?? [],
        });
        return clarity.questionHEvidence;
      })(),
    },
    {
      questionId: "I",
      prompt: "Ne olursa mevcut yorum değişir?",
      answerability:
        (wf?.whatWouldChangeLines.length ?? 0) > 0 ? "ANSWERABLE" : "NOT_CLEAR",
      evidence: `whatWouldChange lines: ${wf?.whatWouldChangeLines.length ?? 0}`,
    },
  ];
}

function collectFindings(
  tfAudits: TimeframeChartAudit[],
  userQuestions: UserQuestionAudit[],
  masterCombos: MasterModeCombinationAudit[]
): AuditFinding[] {
  const findings: AuditFinding[] = [];
  const fourH = tfAudits.find((t) => t.chartTimeframeId === "4H")!;
  const oneH = tfAudits.find((t) => t.chartTimeframeId === "1H")!;

  if (fourH.markerMetrics.structureMarkerCount > 25) {
    findings.push({
      id: "4H_MARKER_DENSITY",
      severity: "MEDIUM",
      category: "DISPLAY",
      message: `4H structure markers ${fourH.markerMetrics.structureMarkerCount} exceed HTF map target (~25)`,
    });
  }
  if (oneH.markerMetrics.structureMarkerCount > 60) {
    findings.push({
      id: "1H_MARKER_DENSITY",
      severity: "LOW",
      category: "PRESENTATION_DENSITY",
      message: `1H structure markers ${oneH.markerMetrics.structureMarkerCount} may reduce candle readability`,
    });
  }
  if (!fourH.htfHighLowVisible) {
    findings.push({
      id: "4H_HTF_LINES_HIDDEN",
      severity: "HIGH",
      category: "DISPLAY",
      message: "HTF HIGH/LOW not visible in daily structure overlay",
    });
  }
  if (!fourH.shSlAudit.consistent) {
    findings.push({
      id: "SH_SL_DISPLAY_GAP",
      severity: "MEDIUM",
      category: "DISPLAY",
      message: `SH/SL overlay gap SH=${fourH.shSlAudit.gapReasonSh} SL=${fourH.shSlAudit.gapReasonSl}`,
    });
  }
  if (fourH.markerMetrics.graySquareCount > 0 || oneH.markerMetrics.graySquareCount > 0) {
    findings.push({
      id: "GRAY_SQUARE_MARKERS",
      severity: "HIGH",
      category: "DISPLAY",
      message: "Gray square structure markers detected",
    });
  }

  const efiCombo = masterCombos.find((c) => c.label.includes("EFI"));
  if (efiCombo && efiCombo.metrics1H.totalMarkerCount > 80) {
    findings.push({
      id: "EFI_COMBO_DENSITY",
      severity: "LOW",
      category: "PRESENTATION_DENSITY",
      message: "STRUCTURE+READING+EFI increases chart density (presentation limitation, not model bug)",
    });
  }

  const presetStructureOnly = resolveLegacyCheckboxPresetFromMasterModes(DAILY_PRESET);
  if (presetStructureOnly["msl-edu-reading-mode"] || presetStructureOnly["msl-edu-elliott-fib"]) {
    findings.push({
      id: "MASTER_ISOLATION_BROKEN",
      severity: "CRITICAL",
      category: "DISPLAY",
      message: "STRUCTURE preset auto-enabled Reading or EFI legacy toggles",
    });
  }

  return findings;
}

function groupBySeverity(findings: readonly AuditFinding[]): Record<AuditSeverity, AuditFinding[]> {
  const out: Record<AuditSeverity, AuditFinding[]> = {
    CRITICAL: [],
    HIGH: [],
    MEDIUM: [],
    LOW: [],
    COSMETIC: [],
  };
  for (const f of findings) {
    out[f.severity].push(f);
  }
  return out;
}

function verdictDaily(tfAudits: TimeframeChartAudit[], findings: AuditFinding[]): ViewModeVerdict {
  const fourH = tfAudits.find((t) => t.chartTimeframeId === "4H")!;
  const block = findings.some((f) => f.severity === "CRITICAL" || f.severity === "HIGH");
  if (block) return "NEEDS_UI_TUNING";
  if (!fourH.htfHighLowVisible || !fourH.anaDestekDirencVisible || fourH.markerFloodLikely) {
    return "NEEDS_UI_TUNING";
  }
  return "PASS";
}

function verdictEducational(wf: ReturnType<typeof buildEducationalReadingWorkflowModel>): ViewModeVerdict {
  if (!wf || wf.steps.length < 8) return "NEEDS_UI_TUNING";
  if (wf.steps.filter((s) => s.status === "COMPLETE").length < 4) return "NEEDS_UI_TUNING";
  return "PASS";
}

function verdictEfi(metrics1H: ChartMarkerMetrics, efiLineCount: number): ViewModeVerdict {
  if (efiLineCount > 0 && metrics1H.totalMarkerCount > 90) {
    return "NEEDS_UI_TUNING";
  }
  return "PASS";
}

export function buildEducationalChartReadingAuditReport(input: {
  symbol: string;
  candles: readonly Candle[];
  evaluationBarIndex?: number;
}): EducationalChartReadingAuditReport {
  const evalBar = input.evaluationBarIndex ?? closedEval(input.candles.length);
  const checksum = computeHistoricalFrozenOhlcvDatasetChecksum(input.candles);
  const { vm, bundle } = buildVm(input.symbol, input.candles, evalBar);

  const projection1H = buildMarketStructureChartOverlayProjection({
    surface: bundle.surface,
    chartSource: bundle.chartSource,
    chartTimeframeId: "1H",
    visibility: chartVisibilityForPreset(DAILY_PRESET),
  });
  const education = presentMarketStructureEducationPanel({
    chartSource: bundle.chartSource,
    chartTimeframeId: "1H",
    projection: projection1H,
    scenarioContext: buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface }),
    symbol: input.symbol,
  });
  const wf = buildEducationalReadingWorkflowModel({ viewModel: vm, education });

  const tfAudits = [
    auditTimeframe(vm, bundle, "4H"),
    auditTimeframe(vm, bundle, "1H"),
  ];

  const presets: UiEducationalMasterModes[] = [
    DAILY_PRESET,
    EDU_PRESET,
    EFI_PRESET,
    { structure: true, educationalReading: false, elliottFibonacci: true, advancedResearch: false },
    { structure: true, educationalReading: true, elliottFibonacci: false, advancedResearch: true },
    { structure: true, educationalReading: true, elliottFibonacci: true, advancedResearch: false },
  ];

  const masterModeCombinations: MasterModeCombinationAudit[] = presets.map((preset) => {
    const m1 = computeMetrics(vm, bundle, "1H", preset);
    const m4 = computeMetrics(vm, bundle, "4H", preset);
    const legacy = resolveLegacyCheckboxPresetFromMasterModes(preset);
    return {
      preset,
      label: masterPresetLabel(preset),
      metrics1H: m1,
      metrics4H: m4,
      readingWorkflowSteps: preset.educationalReading ? (wf?.steps.length ?? 0) : 0,
      efiLayersActive: legacy["msl-edu-elliott-fib"] === true,
    };
  });

  const userQuestions = buildUserQuestions(vm, wf);
  const findings = collectFindings(tfAudits, userQuestions, masterModeCombinations);
  const bySev = groupBySeverity(findings);

  const efiLines =
    vm.educationalElliottFibonacciContext != null
      ? fibLevelsForChart(vm.educationalElliottFibonacciContext, {
          enabled: true,
          fib: true,
          elliott: true,
          elliottLabels: true,
          fibLevels: true,
          anchor: true,
          notes: true,
        }).length
      : 0;

  const dailyStructureView = verdictDaily(tfAudits, findings);
  const educationalReadingView = verdictEducational(wf);
  const optionalEfiView = verdictEfi(
    masterModeCombinations.find((c) => c.label === "STRUCTURE+READING+EFI")!.metrics1H,
    efiLines
  );

  const modelBlocking = findings.some(
    (f) =>
      f.category === "DATA_MODEL" &&
      (f.severity === "CRITICAL" || f.severity === "HIGH")
  );

  return {
    schemaVersion: MARKET_STRUCTURE_EDUCATIONAL_CHART_READING_AUDIT_SCHEMA_VERSION,
    symbol: input.symbol,
    checksum,
    evaluationBarIndex: evalBar,
    dailyStructureView,
    educationalReadingView,
    optionalEfiView,
    timeframeAudits: tfAudits,
    masterModeCombinations,
    userQuestions,
    readingWorkflowCoverage: {
      stepCount: wf?.steps.length ?? 0,
      completeSteps: wf?.steps.filter((s) => s.status === "COMPLETE").length ?? 0,
      hasWhatWouldChange: (wf?.whatWouldChangeLines.length ?? 0) > 0,
      panelOnlyLongText: true,
    },
    findings,
    findingsBySeverity: bySev,
    finalDecision: modelBlocking ? "NEW_MSL_LAYER_REQUIRED" : "NEW_MSL_LAYER_NOT_REQUIRED",
    validationStatus:
      checksum === BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM ? "PASS" : "FAIL",
  };
}

export function projectEducationalChartReadingAuditSnapshot(
  report: EducationalChartReadingAuditReport
): Record<string, unknown> {
  return JSON.parse(JSON.stringify(report)) as Record<string, unknown>;
}
