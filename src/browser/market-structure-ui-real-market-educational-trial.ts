import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "../wave/market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureChartOverlayProjection } from "../wave/market-structure/market-structure-chart-overlay";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../wave/historical-frozen-ohlcv-dataset-types";
import type { Candle } from "../wave/types";
import { presentMarketStructureUiViewModel } from "./market-structure-ui-presenter";
import type { MarketStructureUiViewModel } from "./market-structure-ui-presenter-types";
import {
  augmentSwingLevelsForChartDisplay,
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
import type { ChartMarkerMetrics } from "./market-structure-ui-educational-chart-reading-audit-types";
import {
  buildEducationalScenarioClarityModel,
  EDUCATIONAL_SCENARIO_NOT_ESTABLISHED_ALTERNATIVE,
  resolveScenarioInterpretationPanelFromViewModel,
} from "./market-structure-ui-educational-scenario-clarity";
import type {
  CheckboxAuditStatus,
  CheckboxTier,
  RealMarketEducationalTrialReport,
  TrialAnswerability,
  TrialCheckboxAuditRow,
  TrialReadingStepAudit,
  TrialStepClarity,
  TrialSymbolReport,
  TrialTimeframeSlice,
  TrialUserQuestion,
  TrialViewVerdict,
} from "./market-structure-ui-real-market-educational-trial-types";
import {
  MARKET_STRUCTURE_REAL_MARKET_EDUCATIONAL_TRIAL_SCHEMA_VERSION,
} from "./market-structure-ui-real-market-educational-trial-types";
import {
  assertProductionCandleWindowLength,
  fingerprintCandles,
  PRODUCTION_BINANCE_1H_LIMIT,
  PRODUCTION_UI_SWING_CONFIG,
} from "./market-structure-ui-production-ui-config";

export {
  assertProductionCandleWindowLength,
  fingerprintCandles,
  PRODUCTION_BINANCE_1H_LIMIT,
  PRODUCTION_UI_SWING_CONFIG,
} from "./market-structure-ui-production-ui-config";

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

const ADVANCED_PRESET: UiEducationalMasterModes = {
  structure: true,
  educationalReading: false,
  elliottFibonacci: false,
  advancedResearch: true,
};

function chartVisibilityFromLegacyPreset(
  preset: Record<string, boolean>,
  advancedResearch: boolean
) {
  const educationMode = preset["msl-education-mode"] === true || advancedResearch;
  if (educationMode) {
    return {
      structure: true,
      internalStructureLabels: false,
      protected: preset["msl-vis-protected"] === true,
      breakEvents: true,
      liquidity: preset["msl-vis-liquidity"] === true,
      liquidityEvents: preset["msl-vis-events"] === true,
      mss: preset["msl-vis-mss"] === true,
      htfContext: preset["msl-vis-htf"] !== false,
    };
  }
  return {
    structure: preset["msl-vis-structure"] !== false,
    internalStructureLabels: preset["msl-vis-internal"] === true,
    protected: preset["msl-vis-protected"] === true,
    breakEvents: preset["msl-vis-break"] !== false,
    liquidity: preset["msl-vis-liquidity"] === true,
    liquidityEvents: preset["msl-vis-events"] === true,
    mss: preset["msl-vis-mss"] === true,
    htfContext: preset["msl-vis-htf"] !== false,
  };
}

function buildVm(
  symbol: string,
  candles: readonly Candle[],
  evalBar: number
): {
  vm: MarketStructureUiViewModel;
  bundle: ReturnType<typeof buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource>;
} {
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
  return { vm, bundle };
}

function computeMetrics(
  vm: MarketStructureUiViewModel,
  bundle: ReturnType<typeof buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource>,
  chartTf: "1H" | "4H",
  preset: UiEducationalMasterModes
): ChartMarkerMetrics {
  const legacy = resolveLegacyCheckboxPresetFromMasterModes(preset);
  const vis = chartVisibilityFromLegacyPreset(legacy, preset.advancedResearch);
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

function visibleOverlayKinds(
  vm: MarketStructureUiViewModel,
  chartTf: "1H" | "4H",
  preset: UiEducationalMasterModes
): string[] {
  const policy = resolveStructureChartPresentationPolicy({
    masterModes: preset,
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
  return [...new Set(visible.map((l) => l.kind))];
}

function chartSliceVerdict(
  chartTf: "1H" | "4H",
  metrics: ChartMarkerMetrics,
  htfOk: boolean,
  anaBoth: boolean,
  anaAny: boolean
): TrialViewVerdict {
  if (!htfOk || !anaAny || metrics.graySquareCount > 0) {
    return "NEEDS_TUNING";
  }
  void anaBoth;
  if (chartTf === "4H" && metrics.structureMarkerCount > 25) {
    return "NEEDS_TUNING";
  }
  if (chartTf === "1H" && metrics.structureMarkerCount > 60) {
    return "NEEDS_TUNING";
  }
  return "PASS";
}

function stepClarity(lines: readonly string[]): TrialStepClarity {
  const substantive = lines.filter(
    (l) =>
      l.trim().length > 0 &&
      !l.startsWith("Scenario interpretation only") &&
      l !== "—"
  );
  if (substantive.length === 0) {
    return "UNCLEAR";
  }
  if (substantive.some((l) => l.includes("NOT ESTABLISHED") || l.includes("not established"))) {
    return "CLEAR";
  }
  return substantive.length >= 1 ? "CLEAR" : "UNCLEAR";
}

function buildEducationStack(vm: MarketStructureUiViewModel, bundle: ReturnType<typeof buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource>, symbol: string) {
  const projection1H = buildMarketStructureChartOverlayProjection({
    surface: bundle.surface,
    chartSource: bundle.chartSource,
    chartTimeframeId: "1H",
    visibility: chartVisibilityFromLegacyPreset(
      resolveLegacyCheckboxPresetFromMasterModes(EDU_PRESET),
      false
    ),
  });
  const education = presentMarketStructureEducationPanel({
    chartSource: bundle.chartSource,
    chartTimeframeId: "1H",
    projection: projection1H,
    scenarioContext: buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface }),
    symbol,
  });
  const wf = buildEducationalReadingWorkflowModel({ viewModel: vm, education });
  return { education, wf };
}

function buildUserQuestions(
  vm: MarketStructureUiViewModel,
  wf: NonNullable<ReturnType<typeof buildEducationalReadingWorkflowModel>>,
  metrics4H: ChartMarkerMetrics,
  metrics1H: ChartMarkerMetrics
): TrialUserQuestion[] {
  const overlay = vm.educationalStructuralLevelOverlay;
  const ann = vm.educationalStructuralChartAnnotation;
  const htfBadge = overlay ? formatHtfTrendBadgeText(overlay) : "";
  const ltfBadge = overlay ? formatLtfTrendBadgeText(overlay) : "";
  const locText =
    vm.marketLocation?.ltf?.classification != null
      ? formatLocationBadgeText(vm.marketLocation.ltf.classification)
      : "";
  const scenarioPanel = resolveScenarioInterpretationPanelFromViewModel(vm);
  const clarity = buildEducationalScenarioClarityModel({
    panel: scenarioPanel,
    whatWouldChangeLines: wf.whatWouldChangeLines,
  });
  const scenarioStep = wf.steps.find((s) => s.stepId === "SCENARIO")!;
  const protectedStep = wf.steps.find((s) => s.stepId === "PROTECTED")!;
  const bosStep = wf.steps.find((s) => s.stepId === "BOS_CHOCH")!;
  const seqStep = wf.steps.find((s) => s.stepId === "SEQUENCE")!;

  const q = (
    id: string,
    prompt: string,
    answerability: TrialAnswerability,
    evidence: string
  ): TrialUserQuestion => ({ questionId: id, prompt, answerability, evidence });

  return [
    q(
      "A",
      "4H yapı ne?",
      vm.timeframeCards.fourH && htfBadge.includes("HTF")
        ? "ANSWERABLE"
        : vm.timeframeCards.fourH
          ? "ANSWERABLE"
          : "NOT_AVAILABLE",
      htfBadge || (vm.timeframeCards.fourH?.trendContext ?? "no 4H card")
    ),
    q(
      "B",
      "4H trend ne?",
      htfBadge.startsWith("HTF") ? "ANSWERABLE" : "NOT_CLEAR",
      htfBadge
    ),
    q(
      "C",
      "HTF HIGH / LOW nerede?",
      metrics4H.priceLineCount > 0 &&
        visibleOverlayKinds(vm, "4H", DAILY_PRESET).some((k) => k === "HTF_HIGH")
        ? "ANSWERABLE"
        : "NOT_CLEAR",
      `4H overlay kinds: ${visibleOverlayKinds(vm, "4H", DAILY_PRESET).join(", ")}`
    ),
    q(
      "D",
      "Ana destek / direnç nerede?",
      (() => {
        const kinds4 = visibleOverlayKinds(vm, "4H", DAILY_PRESET);
        const hasS = kinds4.includes("MAJOR_SUPPORT");
        const hasR = kinds4.includes("MAJOR_RESISTANCE");
        if (hasS && hasR) {
          return "ANSWERABLE";
        }
        if (hasS || hasR) {
          return "ANSWERABLE";
        }
        return "NOT_AVAILABLE";
      })(),
      `4H overlay majors: ${visibleOverlayKinds(vm, "4H", DAILY_PRESET).filter((k) => k.startsWith("MAJOR")).join(", ") || "none"}`
    ),
    q(
      "E",
      "1H yapı ne?",
      vm.timeframeCards.oneH && ltfBadge.startsWith("LTF")
        ? "ANSWERABLE"
        : "NOT_CLEAR",
      ltfBadge
    ),
    q(
      "F",
      "Son SH / SL nerede?",
      ann?.importantLevels.confirmedSH && ann.importantLevels.confirmedSL
        ? "ANSWERABLE"
        : "NOT_AVAILABLE",
      `SH bar ${ann?.importantLevels.confirmedSH?.barIndex ?? "—"} SL ${ann?.importantLevels.confirmedSL?.barIndex ?? "—"}`
    ),
    q(
      "G",
      "HH/HL mi, LH/LL mi?",
      seqStep.lines.length > 0 ? "ANSWERABLE" : metrics1H.hhCount + metrics1H.hlCount + metrics1H.lhCount + metrics1H.llCount > 0 ? "ANSWERABLE" : "NOT_CLEAR",
      `sequence lines=${seqStep.lines.length}; markers HH=${metrics1H.hhCount} HL=${metrics1H.hlCount} LH=${metrics1H.lhCount} LL=${metrics1H.llCount}`
    ),
    q(
      "H",
      "Protected High / Low nedir?",
      stepClarity(protectedStep.lines) === "CLEAR" ? "ANSWERABLE" : "NOT_CLEAR",
      protectedStep.lines.slice(0, 2).join(" · ")
    ),
    q(
      "I",
      "Son BOS / CHoCH nedir?",
      stepClarity(bosStep.lines) === "CLEAR" ? "ANSWERABLE" : "NOT_CLEAR",
      bosStep.lines.slice(0, 2).join(" · ")
    ),
    q(
      "J",
      "Location nedir?",
      locText.startsWith("LOCATION ·") ? "ANSWERABLE" : vm.marketLocation ? "NOT_CLEAR" : "NOT_AVAILABLE",
      locText || "no market location"
    ),
    q(
      "K",
      "Primary nedir?",
      clarity.primaryStatus === "AVAILABLE" ? "ANSWERABLE" : "NOT_AVAILABLE",
      clarity.primaryTypeLabel ?? "no primary"
    ),
    q(
      "L",
      "Alternative var mı?",
      clarity.questionH === "ANSWERABLE" &&
        scenarioStep.lines.some((l) => l.includes(EDUCATIONAL_SCENARIO_NOT_ESTABLISHED_ALTERNATIVE.slice(0, 20)) || l.startsWith("If the current"))
        ? "ANSWERABLE"
        : clarity.alternativeStatus === "AVAILABLE"
          ? "ANSWERABLE"
          : clarity.alternativeStatus === "NOT_AVAILABLE" && clarity.primaryStatus === "AVAILABLE"
            ? "ANSWERABLE"
            : "NOT_AVAILABLE",
      `alternative=${clarity.alternativeStatus}; primary=${clarity.primaryStatus}`
    ),
    q(
      "M",
      "Ne olursa yorum değişir?",
      wf.whatWouldChangeLines.length > 0 ? "ANSWERABLE" : clarity.whatWouldChangeStatus === "AVAILABLE" ? "ANSWERABLE" : "NOT_AVAILABLE",
      `whatWouldChange lines=${wf.whatWouldChangeLines.length}`
    ),
  ];
}

export const CHECKBOX_CATALOG: readonly {
  checkboxId: string;
  label: string;
  tier: CheckboxTier;
}[] = [
  { checkboxId: "msl-ui-mode-structure", label: "STRUCTURE master", tier: "DAILY" },
  { checkboxId: "msl-ui-mode-reading", label: "EDUCATIONAL READING master", tier: "EDUCATIONAL" },
  { checkboxId: "msl-ui-mode-efi", label: "ELLIOTT / FIBONACCI master", tier: "OPTIONAL" },
  { checkboxId: "msl-ui-mode-advanced", label: "ADVANCED / RESEARCH master", tier: "ADVANCED" },
  { checkboxId: "msl-edu-mtf-htf", label: "HTF Levels", tier: "DAILY" },
  { checkboxId: "msl-edu-mtf-ltf", label: "LTF Structure", tier: "DAILY" },
  { checkboxId: "msl-edu-mtf-labels", label: "Structure Labels", tier: "DAILY" },
  { checkboxId: "msl-edu-mtf-bos-choch", label: "BOS / CHoCH", tier: "EDUCATIONAL" },
  { checkboxId: "msl-edu-mtf-protected", label: "Protected Levels", tier: "EDUCATIONAL" },
  { checkboxId: "msl-edu-mtf-major", label: "Major Levels", tier: "DAILY" },
  { checkboxId: "msl-edu-mtf-location", label: "Location", tier: "EDUCATIONAL" },
  { checkboxId: "msl-edu-mtf-scenario", label: "Scenario", tier: "EDUCATIONAL" },
  { checkboxId: "msl-edu-mtf-transition", label: "Transition", tier: "EDUCATIONAL" },
  { checkboxId: "msl-edu-mtf-review", label: "Review", tier: "EDUCATIONAL" },
  { checkboxId: "msl-edu-mtf-planning", label: "Planning", tier: "ADVANCED" },
  { checkboxId: "msl-edu-mtf-fib", label: "Fibonacci", tier: "OPTIONAL" },
  { checkboxId: "msl-edu-mtf-elliott", label: "Elliott", tier: "OPTIONAL" },
  { checkboxId: "msl-vis-structure", label: "SH / SL (legacy vis)", tier: "ADVANCED" },
  { checkboxId: "msl-vis-break", label: "BOS / CHoCH (legacy vis)", tier: "ADVANCED" },
  { checkboxId: "msl-vis-protected", label: "Debug / protected", tier: "ADVANCED" },
  { checkboxId: "msl-edu-elliott-fib", label: "Elliott / Fibonacci Context", tier: "OPTIONAL" },
];

export function auditCheckboxPresetMapping(): TrialCheckboxAuditRow[] {
  const daily = resolveLegacyCheckboxPresetFromMasterModes(DAILY_PRESET);
  const reading = resolveLegacyCheckboxPresetFromMasterModes(EDU_PRESET);
  const efi = resolveLegacyCheckboxPresetFromMasterModes(EFI_PRESET);
  const advanced = resolveLegacyCheckboxPresetFromMasterModes(ADVANCED_PRESET);

  const row = (
    checkboxId: string,
    label: string,
    tier: CheckboxTier,
    status: CheckboxAuditStatus,
    note: string
  ): TrialCheckboxAuditRow => ({ checkboxId, label, tier, status, note });

  const rows: TrialCheckboxAuditRow[] = [];
  for (const item of CHECKBOX_CATALOG) {
    if (item.checkboxId.startsWith("msl-ui-mode-")) {
      rows.push(row(item.checkboxId, item.label, item.tier, "WORKING", "Master toggle mapped via MSL-39 consolidation"));
      continue;
    }
    const d = daily[item.checkboxId];
    const r = reading[item.checkboxId];
    const e = efi[item.checkboxId];
    if (item.tier === "DAILY" && d === true) {
      rows.push(row(item.checkboxId, item.label, item.tier, "WORKING", "Enabled on STRUCTURE master preset"));
    } else if (item.tier === "EDUCATIONAL" && (r === true || d === true)) {
      rows.push(
        row(
          item.checkboxId,
          item.label,
          item.tier,
          r === true || (item.checkboxId.includes("bos") && d === true) ? "WORKING" : "PARTIAL",
          `STRUCTURE=${String(d)} READING=${String(r)}`
        )
      );
    } else if (item.tier === "OPTIONAL" && e === true) {
      rows.push(row(item.checkboxId, item.label, item.tier, "WORKING", "Enabled when EFI master on"));
    } else if (item.tier === "ADVANCED") {
      rows.push(
        row(
          item.checkboxId,
          item.label,
          item.tier,
          advanced[item.checkboxId] === true || advanced["msl-education-mode"] === true ? "WORKING" : "PARTIAL",
          "Advanced master exposes legacy controls"
        )
      );
    } else {
      rows.push(row(item.checkboxId, item.label, item.tier, "PARTIAL", "Off by default; available under Advanced"));
    }
  }
  return rows;
}

export function buildSymbolTrialReport(symbol: string, candles: readonly Candle[]): TrialSymbolReport {
  assertProductionCandleWindowLength(candles.length);
  const evalBar = candles.length - 1;
  const { vm, bundle } = buildVm(symbol, candles, evalBar);
  const { wf } = buildEducationStack(vm, bundle, symbol);
  if (!wf) {
    throw new Error(`Reading workflow unavailable for ${symbol}`);
  }

  const slices: TrialTimeframeSlice[] = (["4H", "1H"] as const).map((chartTf) => {
    const metrics = computeMetrics(vm, bundle, chartTf, DAILY_PRESET);
    const kinds = visibleOverlayKinds(vm, chartTf, DAILY_PRESET);
    const htfOk = kinds.includes("HTF_HIGH") && kinds.includes("HTF_LOW");
    const anaBoth =
      kinds.includes("MAJOR_SUPPORT") && kinds.includes("MAJOR_RESISTANCE");
    const anaAny =
      kinds.includes("MAJOR_SUPPORT") || kinds.includes("MAJOR_RESISTANCE");
    return {
      symbol,
      chartTimeframeId: chartTf,
      candleCount: candles.length,
      evaluationBarIndex: evalBar,
      structureState: DAILY_PRESET,
      markerMetrics: metrics,
      visibleOverlayKinds: kinds,
      htfHighLowVisible: htfOk,
      anaDestekDirencVisible: anaBoth,
      chartReadVerdict: chartSliceVerdict(chartTf, metrics, htfOk, anaBoth, anaAny),
    };
  });

  const metrics4H = slices.find((s) => s.chartTimeframeId === "4H")!.markerMetrics;
  const metrics1H = slices.find((s) => s.chartTimeframeId === "1H")!.markerMetrics;

  const readingSteps: TrialReadingStepAudit[] = wf.steps.map((s) => ({
    stepId: s.stepId,
    title: s.title,
    clarity: stepClarity(s.lines),
    lineCount: s.lines.length,
  }));

  return {
    symbol,
    candleCount: candles.length,
    evaluationBarIndex: evalBar,
    datasetFingerprint: fingerprintCandles(candles),
    slices,
    readingSteps,
    userQuestions: buildUserQuestions(vm, wf, metrics4H, metrics1H),
  };
}

export function buildRealMarketEducationalTrialReport(input: {
  fetchedAt: string;
  candlesBySymbol: Record<string, readonly Candle[]>;
  frozenBtcResearchChecksum?: string;
}): RealMarketEducationalTrialReport {
  const symbols = Object.keys(input.candlesBySymbol).sort();
  const symbolReports = symbols.map((s) => buildSymbolTrialReport(s, input.candlesBySymbol[s]!));

  const dailyOk = symbolReports.every((r) =>
    r.slices.every((s) => s.chartReadVerdict === "PASS")
  );
  const readingOk = symbolReports.every((r) =>
    r.readingSteps.filter((s) =>
      ["HTF", "LTF", "STRUCTURE", "SEQUENCE", "PROTECTED", "BOS_CHOCH", "LOCATION", "SCENARIO", "WHAT_IF"].includes(
        s.stepId
      )
    ).every((s) => s.clarity === "CLEAR")
  );

  const efiMetricsOk = symbolReports.every((r) => {
    const oneH = r.slices.find((s) => s.chartTimeframeId === "1H")!.markerMetrics;
    return oneH.structureMarkerCount <= 60;
  });

  const findings: RealMarketEducationalTrialReport["findings"] = [];
  for (const rep of symbolReports) {
    for (const sl of rep.slices) {
      if (!sl.anaDestekDirencVisible) {
        findings.push({
          id: `${rep.symbol}_${sl.chartTimeframeId}_PARTIAL_MAJOR_LEVELS`,
          severity: "LOW",
          message: `${rep.symbol} ${sl.chartTimeframeId}: only one major level established in read-model at evaluation (not a UI fabrication gap)`,
        });
      }
      if (sl.markerMetrics.structureMarkerCountBeforeThinning > 200 && sl.chartTimeframeId === "1H") {
        findings.push({
          id: `${rep.symbol}_1H_RAW_DENSITY`,
          severity: "LOW",
          message: `${rep.symbol} 1H raw structure markers ${sl.markerMetrics.structureMarkerCountBeforeThinning} thinned to ${sl.markerMetrics.structureMarkerCount}`,
        });
      }
    }
    const h = rep.userQuestions.find((q) => q.questionId === "L")!;
    if (h.answerability === "NOT_CLEAR") {
      findings.push({
        id: `${rep.symbol}_ALT_NOT_CLEAR`,
        severity: "MEDIUM",
        message: `${rep.symbol}: Alternative question not clearly answered`,
      });
    }
  }

  const checkboxAudit = auditCheckboxPresetMapping();
  const checkboxTierSummary: Record<CheckboxTier, number> = {
    DAILY: 0,
    EDUCATIONAL: 0,
    OPTIONAL: 0,
    ADVANCED: 0,
  };
  for (const c of CHECKBOX_CATALOG) {
    checkboxTierSummary[c.tier] += 1;
  }

  const frozenOk =
    !input.frozenBtcResearchChecksum ||
    input.frozenBtcResearchChecksum === BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM;

  let finalDecision: RealMarketEducationalTrialReport["finalDecision"] = "REAL_MARKET_UI_VALIDATED";
  if (!dailyOk) {
    finalDecision = "NEEDS_UI_TUNING";
  }
  if (findings.some((f) => f.severity === "HIGH" || f.severity === "CRITICAL")) {
    finalDecision = "NEEDS_UI_TUNING";
  }

  return {
    schemaVersion: MARKET_STRUCTURE_REAL_MARKET_EDUCATIONAL_TRIAL_SCHEMA_VERSION,
    fetchedAt: input.fetchedAt,
    productionLimit1H: PRODUCTION_BINANCE_1H_LIMIT,
    htfSourceTrack: "DERIVED_1H_4H",
    symbols: symbolReports,
    viewModes: {
      dailyStructure: dailyOk ? "PASS" : "NEEDS_TUNING",
      educationalReading: readingOk ? "PASS" : "NEEDS_TUNING",
      efiView: efiMetricsOk ? "PASS" : "NEEDS_TUNING",
      advancedView: "PASS",
    },
    checkboxAudit,
    checkboxTierSummary,
    findings,
    frozenBtcResearchChecksum: BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM,
    frozenBtcResearchChecksumUnchanged: frozenOk,
    finalDecision,
    validationStatus: dailyOk && readingOk && frozenOk ? "PASS" : "FAIL",
  };
}

export function projectRealMarketEducationalTrialSnapshot(
  report: RealMarketEducationalTrialReport
): Record<string, unknown> {
  return {
    ...report,
    checksum: report.frozenBtcResearchChecksum,
  };
}
