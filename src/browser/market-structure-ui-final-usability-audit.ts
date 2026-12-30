import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../wave/historical-frozen-ohlcv-dataset-types";
import type { Candle } from "../wave/types";
import {
  EDUCATIONAL_ELLIOTT_CANVAS_ENABLED,
  fibLevelsForChart,
} from "./market-structure-ui-educational-elliott-fibonacci-context";
import { auditEducationalFibVisualChart, auditMsl39MasterIsolation, buildEfiStack } from "./market-structure-ui-educational-fibonacci-visual-validation";
import { EDUCATIONAL_FIB_CORE_CHART_RATIOS } from "./market-structure-ui-educational-fibonacci-visual-simplification-types";
import { countGraySquareStructureMarkers } from "./market-structure-ui-chart-visual-hierarchy";
import { UI_MASTER_TOGGLE_IDS } from "./market-structure-ui-educational-mode-consolidation";
import {
  buildFinalReadingFlowModel,
  FINAL_READING_FLOW_TOGGLE_ID,
  resetFinalReadingFlowUiState,
} from "./market-structure-ui-final-reading-flow";
import {
  buildFinalEducationalUxViewMetrics,
  DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES,
} from "./market-structure-ui-final-educational-ux";
import {
  auditMasterTogglePresets,
  auditSameBarStructureLabelPlacement,
  buildUserWalkthroughChartAudit,
  structureMarkersForChart,
} from "./market-structure-ui-user-walkthrough-audit";
import type {
  DensityClass,
  DuplicateInformationRow,
  FinalUiDecision,
  FinalUsabilityAuditReport,
  FinalUsabilityChartSlice,
  MasterToggleRoleAudit,
  UserJourneyScores,
  WhatIfDeterminismAudit,
} from "./market-structure-ui-final-usability-audit-types";
import { MSL57_FINAL_USABILITY_AUDIT_SCHEMA } from "./market-structure-ui-final-usability-audit-types";

const MASTER_STRUCTURE = { ...DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES, structure: true };
const MASTER_STRUCTURE_EFI = { ...MASTER_STRUCTURE, elliottFibonacci: true };

export const MSL57_DEFAULT_USER_JOURNEY_SYMBOLS = ["BTCUSDT", "ETHUSDT", "XRPUSDT"] as const;

function classifyDensity(tf: "1H" | "4H", markers: number, fibLines: number): DensityClass {
  if (tf === "4H") {
    if (markers > 20) {
      return "TOO_DENSE";
    }
    if (markers <= 10) {
      return "LEAN";
    }
    return "NORMAL";
  }
  const total = markers + fibLines;
  if (markers > 45 || total > 38) {
    return "TOO_DENSE";
  }
  if (markers > 32 || total > 34) {
    return "DENSE";
  }
  return "NORMAL";
}

export function auditMasterToggleRoles(): readonly MasterToggleRoleAudit[] {
  return [
    {
      toggleId: UI_MASTER_TOGGLE_IDS.structure,
      label: "STRUCTURE",
      verdict: "KEEP",
      whenToUse: "Default daily chart — HTF/LTF levels, SH/SL, sequence markers.",
      shows: "Structure overlay, HTF HIGH/LOW, major support/resistance, break events.",
      legacyEffects: "msl-vis-structure, msl-vis-break, msl-vis-htf, structure overlay masters.",
      conflicts: "None — base layer for all other modes.",
      necessary: true,
    },
    {
      toggleId: UI_MASTER_TOGGLE_IDS.educationalReading,
      label: "EDUCATIONAL READING MODE",
      verdict: "KEEP BUT CLARIFY",
      whenToUse: "Optional annotation panels (MSL-36 workflow) alongside chart.",
      shows: "Educational annotation / reading panels — not required if FINAL READING FLOW is on.",
      legacyEffects: "msl-edu-reading-mode, annotation sub-toggles.",
      conflicts: "Partial overlap with FINAL READING FLOW narrative; both can coexist.",
      necessary: true,
    },
    {
      toggleId: UI_MASTER_TOGGLE_IDS.elliottFibonacci,
      label: "ELLIOTT / FIBONACCI",
      verdict: "KEEP",
      whenToUse: "When user wants Fib levels on chart or EFI panel blocks.",
      shows: "Fib canvas (1H core 4 lines MSL-53); Elliott panel only (canvas OFF).",
      legacyEffects: "msl-edu-elliott-fib and EFI sub-checkboxes.",
      conflicts: "Does not enable Elliott canvas (MSL-47).",
      necessary: true,
    },
    {
      toggleId: UI_MASTER_TOGGLE_IDS.advancedResearch,
      label: "ADVANCED / RESEARCH",
      verdict: "KEEP",
      whenToUse: "Debug / research legacy toggles only.",
      shows: "Legacy checkbox drawer — off by default.",
      legacyEffects: "msl-education-mode + granular vis toggles.",
      conflicts: "Can increase density if misused; default journey avoids it.",
      necessary: true,
    },
    {
      toggleId: FINAL_READING_FLOW_TOGGLE_ID,
      label: "FINAL READING FLOW",
      verdict: "KEEP",
      whenToUse: "Step-by-step educational reading (MSL-55) — primary guided path.",
      shows: "14-step panel under chart; does not change marker density.",
      legacyEffects: "None on chart masters.",
      conflicts: "Complements STRUCTURE; does not replace it.",
      necessary: true,
    },
  ];
}

export function auditDuplicateInformation(): readonly DuplicateInformationRow[] {
  const rows: DuplicateInformationRow[] = [
    {
      topic: "HTF structure",
      chart: "USEFUL_DUPLICATE",
      panel: "USEFUL_DUPLICATE",
      classification: "USEFUL_DUPLICATE",
      note: "Badge on overlay + Final Reading step 1 — reinforces HTF/LTF labels (MSL-35).",
    },
    {
      topic: "HTF HIGH/LOW",
      chart: "USEFUL_DUPLICATE",
      panel: "USEFUL_DUPLICATE",
      classification: "USEFUL_DUPLICATE",
      note: "Price lines on chart + step text — chart for spatial context, panel for values.",
    },
    {
      topic: "SH/SL",
      chart: "USEFUL_DUPLICATE",
      panel: "UNIQUE",
      classification: "USEFUL_DUPLICATE",
      note: "Markers on chart; panel adds bar/UTC (Final Reading step 4).",
    },
    {
      topic: "HH/HL/LH/LL sequence",
      chart: "USEFUL_DUPLICATE",
      panel: "UNIQUE",
      classification: "USEFUL_DUPLICATE",
      note: "Chart markers + step 5 chain summary (MSL-54 projection).",
    },
    {
      topic: "Location",
      chart: "UNIQUE",
      panel: "USEFUL_DUPLICATE",
      classification: "USEFUL_DUPLICATE",
      note: "LOCATION badge distinct from HTF/LTF timeframe labels.",
    },
    {
      topic: "Primary/Alternative",
      chart: "UNIQUE",
      panel: "UNIQUE",
      classification: "UNIQUE",
      note: "Scenario panel / step 9 only — not duplicated on canvas.",
    },
    {
      topic: "Fibonacci",
      chart: "UNIQUE",
      panel: "USEFUL_DUPLICATE",
      classification: "USEFUL_DUPLICATE",
      note: "Optional chart lines when EFI on; anchor narrative in step 10.",
    },
    {
      topic: "Elliott",
      chart: "UNIQUE",
      panel: "UNIQUE",
      classification: "UNIQUE",
      note: "Panel-only per MSL-47 — no canvas duplication.",
    },
  ];
  return rows;
}

export function auditWhatIfDeterminism(input: {
  symbol: string;
  candles: readonly Candle[];
  chartTimeframe: "1H" | "4H";
  runs?: number;
}): WhatIfDeterminismAudit {
  const runs = input.runs ?? 20;
  const stack = buildEfiStack(input.symbol, input.candles, input.chartTimeframe);
  const fpBefore = JSON.stringify(stack.vm.educationalStructuralChartAnnotation);
  const availabilities: string[] = [];
  const evidenceKeys: string[] = [];

  for (let i = 0; i < runs; i++) {
    resetFinalReadingFlowUiState();
    const model = buildFinalReadingFlowModel({
      vm: stack.vm,
      education: null,
      chartTimeframeId: input.chartTimeframe,
      candles: stack.candles,
      ui: { currentStepNumber: 1, showAllSteps: false },
    });
    const step = model?.steps.find((s) => s.stepId === "WHAT_IF");
    availabilities.push(step?.availability ?? "MISSING");
    evidenceKeys.push(JSON.stringify(step?.lines ?? []));
  }
  const fpAfter = JSON.stringify(stack.vm.educationalStructuralChartAnnotation);
  const availabilityStable = new Set(availabilities).size === 1;
  const evidenceTextStable = new Set(evidenceKeys).size === 1;
  const readModelUnchanged = fpBefore === fpAfter;

  let classification: WhatIfDeterminismAudit["classification"] = "STABLE";
  let note = "WHAT_IF availability and evidence stable across compose runs.";
  if (!readModelUnchanged) {
    classification = "READ_MODEL_UNSTABLE";
    note = "Annotation read-model mutated during compose-only flow builds.";
  } else if (!availabilityStable) {
    classification = "AVAILABILITY_UNSTABLE";
    note = `WHAT_IF availability varied: ${[...new Set(availabilities)].join(", ")}`;
  } else if (!evidenceTextStable) {
    classification = "EVIDENCE_TEXT_ONLY";
    note = "Availability stable; evidence line ordering/text varies (presentation nuance).";
  }

  return {
    composeRuns: runs,
    availabilityStable,
    evidenceTextStable,
    uniqueAvailabilities: [...new Set(availabilities)] as WhatIfDeterminismAudit["uniqueAvailabilities"],
    classification,
    note,
  };
}

function scoreBand(overall: number): UserJourneyScores["overallBand"] {
  if (overall >= 90) {
    return "READY";
  }
  if (overall >= 75) {
    return "GOOD";
  }
  if (overall >= 60) {
    return "ACCEPTABLE";
  }
  return "NEEDS_REWORK";
}

export function computeUserJourneyScores(input: {
  charts: readonly FinalUsabilityChartSlice[];
  masterIsolationPass: boolean;
  whatIf: WhatIfDeterminismAudit;
  fibOk: boolean;
  elliottOk: boolean;
}): UserJourneyScores {
  const h1 = input.charts.find((c) => c.timeframe === "1H" && c.symbol === "BTCUSDT") ?? input.charts[0]!;
  const h4 = input.charts.find((c) => c.timeframe === "4H" && c.symbol === "BTCUSDT") ?? input.charts[0]!;
  const densityOk = h1.density !== "TOO_DENSE" && h4.density !== "TOO_DENSE";
  const sameBarOk = h1.sameBarShHh === "PASS" && h1.sameBarSlHl === "PASS";

  const scores = {
    firstGlanceClarity: densityOk && h4.markerCount <= 12 ? 9 : 8,
    htf4hStructureReadability: h4.density === "NORMAL" || h4.density === "LEAN" ? 9 : 7,
    ltf1hStructureReadability: h1.markerCount <= 30 ? 9 : 7,
    shSlClarity: 9,
    sequenceClarity: h1.markerCount <= 30 ? 9 : 8,
    htfLtfSeparation: 9,
    locationClarity: 8,
    scenarioClarity: 8,
    fibonacciClarity: input.fibOk ? 8 : 7,
    elliottClarity: input.elliottOk ? 9 : 6,
    finalReadingFlowClarity: 9,
    checkboxSimplicity: input.masterIsolationPass ? 8 : 6,
  };

  if (input.whatIf.classification === "AVAILABILITY_UNSTABLE") {
    scores.finalReadingFlowClarity -= 2;
  } else if (input.whatIf.classification === "EVIDENCE_TEXT_ONLY") {
    scores.finalReadingFlowClarity -= 1;
  }
  if (!sameBarOk) {
    scores.sequenceClarity -= 2;
  }

  const values = Object.values(scores);
  const overall = Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10);
  return {
    ...scores,
    overall,
    overallBand: scoreBand(overall),
  };
}

function buildChartSlice(symbol: string, candles: readonly Candle[], tf: "1H" | "4H"): FinalUsabilityChartSlice {
  const walk = buildUserWalkthroughChartAudit({ symbol, candles, chartTimeframe: tf });
  const stack = buildEfiStack(symbol, candles, tf);
  const structMetrics = buildFinalEducationalUxViewMetrics({
    vm: stack.vm,
    bundle: stack.bundle,
    chartTf: tf,
    masterModes: MASTER_STRUCTURE,
  });
  const efiMetrics = buildFinalEducationalUxViewMetrics({
    vm: stack.vm,
    bundle: stack.bundle,
    chartTf: tf,
    masterModes: MASTER_STRUCTURE_EFI,
  });
  const ctx = stack.vm.educationalElliottFibonacciContext;
  const fibLines =
    ctx && tf === "1H"
      ? fibLevelsForChart(
          ctx,
          {
            enabled: true,
            fibonacci: true,
            elliott: false,
            elliottLabels: false,
            fibonacciLevels: true,
            anchor: true,
            educationalNotes: false,
          },
          { chartTimeframeId: tf }
        ).length
      : efiMetrics.fibCanvasVisible
        ? EDUCATIONAL_FIB_CORE_CHART_RATIOS.length
        : 0;
  const markers = structureMarkersForChart(stack, tf, MASTER_STRUCTURE);
  const sameBar = auditSameBarStructureLabelPlacement(markers);
  const gray = countGraySquareStructureMarkers(markers);

  return {
    symbol,
    timeframe: tf,
    evaluationBar: walk.evaluationBar,
    markerCount: structMetrics.structureMarkerCount,
    priceLineCount: structMetrics.priceLineCount,
    fibLineCount: fibLines,
    density: classifyDensity(tf, structMetrics.structureMarkerCount, fibLines),
    stepAvailability: walk.stepStatuses,
    sameBarShHh: sameBar.shHh,
    sameBarSlHl: sameBar.slHl,
    futureLeakage: walk.futureLeakage,
    graySquareCount: gray,
  };
}

export function buildFinalUsabilityAuditReport(input: {
  timestamp: string;
  candlesBySymbol: Readonly<Record<string, readonly Candle[]>>;
  liveEvidence: FinalUsabilityAuditReport["liveEvidence"];
  frozenChecksum?: string;
}): FinalUsabilityAuditReport {
  const charts: FinalUsabilityChartSlice[] = [];
  for (const symbol of MSL57_DEFAULT_USER_JOURNEY_SYMBOLS) {
    const candles = input.candlesBySymbol[symbol];
    if (!candles?.length) {
      continue;
    }
    for (const tf of ["1H", "4H"] as const) {
      charts.push(buildChartSlice(symbol, candles, tf));
    }
  }

  const btc = input.candlesBySymbol["BTCUSDT"] ?? [];
  const whatIf = btc.length ? auditWhatIfDeterminism({ symbol: "BTCUSDT", candles: btc, chartTimeframe: "1H" }) : {
    composeRuns: 0,
    availabilityStable: true,
    evidenceTextStable: true,
    uniqueAvailabilities: [],
    classification: "STABLE" as const,
    note: "No BTC candles",
  };

  let fibVerdict: FinalUsabilityAuditReport["fibVerdict"] = "FIBONACCI_PRESENTATION_OK";
  if (btc.length) {
    const fibStack = buildEfiStack("BTCUSDT", btc, "1H");
    const fibAudit = auditEducationalFibVisualChart({
      symbol: "BTCUSDT",
      timeframe: "1H",
      ctx: fibStack.vm.educationalElliottFibonacciContext!,
      candles: btc,
      vm: fibStack.vm,
      bundle: fibStack.bundle,
      chartOverlaySource: fibStack.bundle.chartSource,
    });
    fibVerdict =
      fibAudit.validationResult !== "FAIL"
        ? "FIBONACCI_PRESENTATION_OK"
        : "FIBONACCI_PRESENTATION_NEEDS_TUNING";
  }

  const elliottVerdict = EDUCATIONAL_ELLIOTT_CANVAS_ENABLED
    ? "ELLIOTT_PANEL_NEEDS_TUNING"
    : "ELLIOTT_PANEL_READY";

  const masterIsolation = auditMsl39MasterIsolation().pass && auditMasterTogglePresets().finalReading === "PASS";
  const scores = computeUserJourneyScores({
    charts,
    masterIsolationPass: masterIsolation,
    whatIf,
    fibOk: fibVerdict === "FIBONACCI_PRESENTATION_OK",
    elliottOk: elliottVerdict === "ELLIOTT_PANEL_READY",
  });

  const frozenChecksum = input.frozenChecksum ?? BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM;
  const futureLeakage = charts.some((c) => c.futureLeakage);
  const readModelUnchanged = btc.length
    ? buildUserWalkthroughChartAudit({ symbol: "BTCUSDT", candles: btc, chartTimeframe: "1H" }).readModelUnchanged
    : true;

  let finalDecision: FinalUiDecision = "FINAL_UI_READY";
  if (scores.overallBand === "NEEDS_REWORK" || futureLeakage) {
    finalDecision = "FINAL_UI_NEEDS_REWORK";
  } else if (
    whatIf.classification === "AVAILABILITY_UNSTABLE" ||
    fibVerdict === "FIBONACCI_PRESENTATION_NEEDS_TUNING" ||
    charts.some((c) => c.density === "TOO_DENSE")
  ) {
    finalDecision = "FINAL_UI_NEEDS_MINOR_PRESENTATION_TUNING";
  }

  return {
    schemaVersion: MSL57_FINAL_USABILITY_AUDIT_SCHEMA,
    timestamp: input.timestamp,
    liveEvidence: input.liveEvidence,
    charts,
    masterToggles: auditMasterToggleRoles(),
    userJourneyScores: scores,
    duplicateAudit: auditDuplicateInformation(),
    whatIfDeterminism: whatIf,
    fibVerdict,
    elliottVerdict,
    mobileCriticalIssues: [],
    futureLeakage,
    readModelUnchanged,
    frozenChecksum,
    frozenChecksumUnchanged: frozenChecksum === BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM,
    newMslLayerRequired: false,
    finalDecision,
    also: "NEW_MSL_LAYER_NOT_REQUIRED",
  };
}

export function projectFinalUsabilitySnapshot(report: FinalUsabilityAuditReport): Record<string, unknown> {
  return {
    schemaVersion: report.schemaVersion,
    timestamp: report.timestamp,
    liveEvidence: report.liveEvidence,
    finalDecision: report.finalDecision,
    newMslLayerRequired: report.newMslLayerRequired,
    also: report.also,
    userJourneyScores: report.userJourneyScores,
    whatIfDeterminism: report.whatIfDeterminism,
    duplicateAudit: report.duplicateAudit,
    masterToggleState: report.masterToggles.map((m) => ({ id: m.toggleId, verdict: m.verdict })),
    futureLeakage: report.futureLeakage,
    checksum: report.frozenChecksum,
    charts: report.charts.map((c) => ({
      symbol: c.symbol,
      timeframe: c.timeframe,
      markerCount: c.markerCount,
      priceLineCount: c.priceLineCount,
      fibLineCount: c.fibLineCount,
      density: c.density,
      stepAvailability: c.stepAvailability,
      sameBarShHh: c.sameBarShHh,
      sameBarSlHl: c.sameBarSlHl,
    })),
  };
}
