import type { ChartOverlayMarkerV1 } from "../wave/market-structure/market-structure-chart-overlay-types";
import type { Candle } from "../wave/types";
import type { MarketStructureUiEducationPanel } from "./market-structure-ui-education-types";
import type { MarketStructureUiViewModel } from "./market-structure-ui-presenter-types";
import { EDUCATIONAL_ELLIOTT_CANVAS_ENABLED } from "./market-structure-ui-educational-elliott-fibonacci-context";
import { renderFibonacciAnchorPanelBlock } from "./market-structure-ui-educational-elliott-fibonacci-context";
import { renderEducationalElliottDetailPanelHtml } from "./market-structure-ui-educational-elliott-detail";
import {
  buildEducationalScenarioClarityModel,
  buildEducationalScenarioReadingStepLines,
  resolveScenarioInterpretationPanelFromViewModel,
} from "./market-structure-ui-educational-scenario-clarity";
import { buildEducationalReadinessAuditFromViewModel } from "./market-structure-ui-educational-readiness-audit";
import { representativeSequenceKinds } from "./market-structure-ui-educational-1h-structure-focus";
import {
  formatHtfTrendBadgeText,
  formatLocationBadgeText,
  formatLtfTrendBadgeText,
} from "./market-structure-ui-educational-structural-level-overlay";
import type {
  FinalReadingFlowModel,
  FinalReadingFlowStep,
  FinalReadingFlowUiState,
  FinalReadingStepAvailability,
} from "./market-structure-ui-final-reading-flow-types";
import {
  FINAL_READING_FLOW_STEP_COUNT,
  MSL55_FINAL_READING_FLOW_SCHEMA,
} from "./market-structure-ui-final-reading-flow-types";

export const FINAL_READING_FLOW_TOGGLE_ID = "msl-ui-mode-final-reading";

export { FINAL_READING_FLOW_STEP_COUNT } from "./market-structure-ui-final-reading-flow-types";

export const FINAL_READING_FLOW_DISCLAIMER =
  "Final educational market structure reading only — not a trading signal, entry, exit, or position recommendation.";

let uiState: FinalReadingFlowUiState = { currentStepNumber: 1, showAllSteps: false };

export function getFinalReadingFlowUiState(): FinalReadingFlowUiState {
  return { ...uiState };
}

export function resetFinalReadingFlowUiState(): void {
  uiState = { currentStepNumber: 1, showAllSteps: false };
}

export function setFinalReadingFlowUiState(partial: Partial<FinalReadingFlowUiState>): void {
  uiState = {
    currentStepNumber: Math.min(
      FINAL_READING_FLOW_STEP_COUNT,
      Math.max(1, partial.currentStepNumber ?? uiState.currentStepNumber)
    ),
    showAllSteps: partial.showAllSteps ?? uiState.showAllSteps,
  };
}

export function navigateFinalReadingFlow(delta: number): void {
  setFinalReadingFlowUiState({ currentStepNumber: uiState.currentStepNumber + delta });
}

export function readFinalReadingFlowFromDom(): boolean {
  if (typeof document === "undefined") {
    return false;
  }
  return (
    (document.getElementById(FINAL_READING_FLOW_TOGGLE_ID) as HTMLInputElement | null)?.checked ===
    true
  );
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function levelPrice(vm: MarketStructureUiViewModel, kind: string): string {
  const l = vm.educationalStructuralLevelOverlay?.levels.find((x) => x.kind === kind);
  return l?.price != null ? String(l.price) : "—";
}

function availFromLines(lines: readonly string[]): FinalReadingStepAvailability {
  if (!lines.length || lines.every((l) => l === "—" || !l.trim())) {
    return "NOT_AVAILABLE";
  }
  if (lines.some((l) => /UNRESOLVED|AMBIGUOUS|NOT ESTABLISHED/i.test(l))) {
    return lines.some((l) => l.length > 20 && !/NOT ESTABLISHED/i.test(l)) ? "UNRESOLVED" : "NOT ESTABLISHED";
  }
  return "ANSWERABLE";
}

/** MSL-57 — WHAT_IF uses read-model presence, not substring heuristics on note body. */
function whatIfStepAvailability(lines: readonly string[]): FinalReadingStepAvailability {
  if (
    !lines.length ||
    lines.every((l) => !l.trim() || l === "—") ||
    (lines.length === 1 && lines[0]!.includes("NOT ESTABLISHED — no what-would-change"))
  ) {
    return "NOT ESTABLISHED";
  }
  return "ANSWERABLE";
}

function sequenceLinesFromMarkers(markers: readonly ChartOverlayMarkerV1[]): string[] {
  const kinds = representativeSequenceKinds(markers);
  if (!kinds.length) {
    return ["NOT AVAILABLE — no structure sequence markers in current projection."];
  }
  const visual = kinds.join("\n↓\n");
  return [`RECENT STRUCTURE SEQUENCE`, visual, `Sequence labels from chart projection (MSL-54 focus).`];
}

export function buildFinalReadingFlowModel(input: {
  vm: MarketStructureUiViewModel;
  education: MarketStructureUiEducationPanel | null;
  chartTimeframeId: "1H" | "4H";
  structureMarkers?: readonly ChartOverlayMarkerV1[];
  candles?: readonly Candle[];
  ui?: Partial<FinalReadingFlowUiState>;
}): FinalReadingFlowModel | null {
  if (input.vm.loadStatus !== "ready") {
    return null;
  }
  const ui = input.ui
    ? {
        currentStepNumber: input.ui.currentStepNumber ?? 1,
        showAllSteps: input.ui.showAllSteps ?? false,
      }
    : { ...uiState, ...input.ui };
  if (input.ui == null) {
    setFinalReadingFlowUiState(ui);
  }
  const vm = input.vm;
  const ann = vm.educationalStructuralChartAnnotation;
  const overlay = vm.educationalStructuralLevelOverlay;
  const efi = vm.educationalElliottFibonacciContext;
  const points = input.education?.structurePoints ?? [];
  const scenarioPanel = resolveScenarioInterpretationPanelFromViewModel(vm);
  const whatWouldChangeLines = [
    ...(ann?.whatIfNotesTr ?? []),
    ...(ann?.timeline.whatChanged ?? []),
    ...(vm.contextTransition?.whatChanged ?? []),
    scenarioPanel?.primary?.structuralInvalidationNote ?? "",
  ].filter(Boolean);

  const htfStructure: string[] = [
    "HTF 4H",
    overlay ? formatHtfTrendBadgeText(overlay) : "HTF trend: NOT AVAILABLE",
    `HTF HIGH: ${levelPrice(vm, "HTF_HIGH")}`,
    `HTF LOW: ${levelPrice(vm, "HTF_LOW")}`,
    "These levels are educational structural references — not trade targets.",
  ];

  const htfLocation: string[] = [];
  if (vm.marketLocation?.htf) {
    htfLocation.push(formatLocationBadgeText(vm.marketLocation.htf.classification));
    htfLocation.push(vm.marketLocation.htf.classificationNote);
  } else {
    htfLocation.push("LOCATION · NOT AVAILABLE at evaluation");
  }

  const ltfStructure: string[] = [
    "LTF 1H",
    overlay ? formatLtfTrendBadgeText(overlay) : "LTF trend: NOT AVAILABLE",
    `SH ref: ${levelPrice(vm, "SH")} · SL ref: ${levelPrice(vm, "SL")}`,
  ];

  const shSl: string[] = [];
  const lastSh = points.filter((p) => p.type === "SH").slice(-1)[0];
  const lastSl = points.filter((p) => p.type === "SL").slice(-1)[0];
  if (lastSh) {
    shSl.push(
      `LAST SH · bar ${lastSh.pivotIndex} · ${lastSh.timeUtc} · wick ${lastSh.wickPrice}`
    );
  } else {
    shSl.push("LAST SH · NOT AVAILABLE");
  }
  if (lastSl) {
    shSl.push(
      `LAST SL · bar ${lastSl.pivotIndex} · ${lastSl.timeUtc} · wick ${lastSl.wickPrice}`
    );
  } else {
    shSl.push("LAST SL · NOT AVAILABLE");
  }

  const sequence =
    input.structureMarkers && input.structureMarkers.length
      ? sequenceLinesFromMarkers(input.structureMarkers)
      : points
          .filter((p) => p.relationLabel)
          .slice(-6)
          .map((p) => `${p.type} → ${p.relationLabel} @ ${p.wickPrice}`);

  const protectedLines: string[] = [];
  if (ann) {
    protectedLines.push(`Protected High: ${ann.importantLevels.protectedHighStatus ?? "NOT_ESTABLISHED"}`);
    protectedLines.push(`Protected Low: ${ann.importantLevels.protectedLowStatus ?? "NOT_ESTABLISHED"}`);
    if (ann.importantLevels.protectedHighStatus === "AMBIGUOUS") {
      protectedLines.push(
        `AMBIGUOUS — ${ann.importantLevels.protectedHighCandidates.length} Protected High candidate(s); no forced pick.`
      );
    }
    if (ann.importantLevels.protectedLowStatus === "AMBIGUOUS") {
      protectedLines.push(
        `AMBIGUOUS — ${ann.importantLevels.protectedLowCandidates.length} Protected Low candidate(s); no forced pick.`
      );
    }
  } else {
    protectedLines.push("NOT AVAILABLE — annotation read-model missing.");
  }

  const eventLines: string[] = [];
  if (ann) {
    const bos = ann.structureEvents.recentBos.slice(-1)[0];
    const choch = ann.structureEvents.recentChoch.slice(-1)[0];
    if (bos) {
      eventLines.push(`LAST BOS · ${bos.direction} · bar ${bos.barIndex} · ${bos.price}`);
    }
    if (choch) {
      eventLines.push(`LAST CHoCH · ${choch.direction} · bar ${choch.barIndex} · ${choch.price}`);
    }
  }
  if (!eventLines.length) {
    eventLines.push("NO RECENT BOS / CHoCH AVAILABLE (descriptive only).");
  }

  const locationLines: string[] = [];
  if (vm.marketLocation?.ltf) {
    locationLines.push(formatLocationBadgeText(vm.marketLocation.ltf.classification));
    locationLines.push(vm.marketLocation.ltf.classificationNote);
    locationLines.push(`Evaluation price: ${vm.evaluationPrice ?? "—"}`);
  } else {
    locationLines.push("LOCATION · NOT AVAILABLE");
  }

  const scenarioLines = buildEducationalScenarioReadingStepLines({
    panel: scenarioPanel,
    whatWouldChangeLines,
  });
  const clarity = buildEducationalScenarioClarityModel({
    panel: scenarioPanel,
    whatWouldChangeLines,
  });

  const fibLines: string[] = [];
  const fibSection = efi?.ltf.fibonacci;
  if (fibSection?.fibonacciEstablished && fibSection.anchor) {
    fibLines.push(...renderFibonacciAnchorPanelBlock(fibSection, input.candles ?? [])
      .replace(/<[^>]+>/g, "\n")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean));
    fibLines.push(`Status: ${fibSection.anchor.status ?? "ESTABLISHED"}`);
  } else {
    fibLines.push("FIBONACCI · NOT ESTABLISHED");
  }

  const elliottDetail = efi
    ? renderEducationalElliottDetailPanelHtml({
        ctx: efi,
        candles: input.candles ?? [],
        visibility: {
          enabled: true,
          fibonacci: false,
          elliott: true,
          elliottLabels: true,
          fibonacciLevels: false,
          anchor: false,
          educationalNotes: false,
        },
      })
        .replace(/<[^>]+>/g, "\n")
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.length > 0)
        .slice(0, 24)
    : ["ELLIOTT · NOT AVAILABLE"];
  elliottDetail.unshift("ELLIOTT — EDUCATIONAL (POSSIBLE counts only)");
  if (efi?.htf?.elliott.counts.length === 0) {
    elliottDetail.push("4H ELLIOTT · NOT AVAILABLE");
  }

  const transitionLines: string[] = [];
  if (vm.contextTransition) {
    transitionLines.push(
      `PREVIOUS HTF → CURRENT HTF: ${vm.contextTransition.previousHtfTrend} → ${vm.contextTransition.currentHtfTrend}`
    );
    transitionLines.push(`Transition: ${vm.contextTransition.transitionCategory}`);
    transitionLines.push(...vm.contextTransition.whatChanged.slice(0, 4));
  } else {
    transitionLines.push("NO CONFIRMED TRANSITION in read-model.");
  }

  const whatIfLines = whatWouldChangeLines.length
    ? whatWouldChangeLines.slice(0, 8)
    : ["NOT ESTABLISHED — no what-would-change notes at evaluation."];

  const review = buildEducationalReadinessAuditFromViewModel({
    vm,
    education: input.education,
    chartTimeframeId: input.chartTimeframeId,
  });
  const reviewLines = [
    review.outcome,
    ...review.checklist.map(
      (c) => `${c.label} · ${c.availability}${c.reviewReady ? "" : " · needs review"}`
    ),
    "Educational market structure reading complete — not a trade decision.",
  ];

  const rawSteps: FinalReadingFlowStep[] = [
    { stepNumber: 1, stepId: "HTF_STRUCTURE", title: "4H — HTF Structure", availability: availFromLines(htfStructure), lines: htfStructure },
    { stepNumber: 2, stepId: "HTF_LOCATION", title: "4H — HTF Location", availability: availFromLines(htfLocation), lines: htfLocation },
    { stepNumber: 3, stepId: "LTF_STRUCTURE", title: "1H — LTF Structure", availability: availFromLines(ltfStructure), lines: ltfStructure },
    { stepNumber: 4, stepId: "SH_SL", title: "SH / SL", availability: availFromLines(shSl), lines: shSl },
    { stepNumber: 5, stepId: "SEQUENCE", title: "HH / HL / LH / LL Sequence", availability: availFromLines(sequence), lines: sequence },
    { stepNumber: 6, stepId: "PROTECTED", title: "Protected High / Low", availability: availFromLines(protectedLines), lines: protectedLines },
    { stepNumber: 7, stepId: "BOS_CHOCH", title: "BOS / CHoCH", availability: availFromLines(eventLines), lines: eventLines },
    { stepNumber: 8, stepId: "LOCATION", title: "Market Location (LTF)", availability: availFromLines(locationLines), lines: locationLines },
    {
      stepNumber: 9,
      stepId: "SCENARIO",
      title: "Primary / Alternative",
      availability:
        clarity.primaryStatus === "AVAILABLE"
          ? "ANSWERABLE"
          : clarity.primaryStatus === "NOT_AVAILABLE"
            ? "NOT ESTABLISHED"
            : "NOT AVAILABLE",
      lines: scenarioLines,
    },
    {
      stepNumber: 10,
      stepId: "FIBONACCI",
      title: "Fibonacci",
      availability: fibSection?.fibonacciEstablished ? "ANSWERABLE" : "NOT ESTABLISHED",
      lines: fibLines,
      hint: "Fibonacci chart levels: enable ELLIOTT / FIBONACCI master (1H shows core ratios per MSL-53).",
    },
    {
      stepNumber: 11,
      stepId: "ELLIOTT",
      title: "Elliott (panel)",
      availability: efi?.ltf.elliott.counts.length ? "ANSWERABLE" : "NOT AVAILABLE",
      lines: elliottDetail,
      hint: "Elliott is panel-only — canvas lines stay off (MSL-47).",
    },
    { stepNumber: 12, stepId: "TRANSITION", title: "Structure Transition", availability: availFromLines(transitionLines), lines: transitionLines },
    {
      stepNumber: 13,
      stepId: "WHAT_IF",
      title: "What Would Change?",
      availability: whatIfStepAvailability(whatIfLines),
      lines: whatIfLines,
    },
    { stepNumber: 14, stepId: "REVIEW", title: "Final Structure Review", availability: "ANSWERABLE", lines: reviewLines },
  ];

  const nextRecommended =
    rawSteps.find((s) => s.stepNumber > ui.currentStepNumber && s.availability !== "NOT AVAILABLE")
      ?.stepNumber ?? null;

  return {
    schemaVersion: MSL55_FINAL_READING_FLOW_SCHEMA,
    symbol: vm.symbol,
    chartTimeframeId: input.chartTimeframeId,
    disclaimer: FINAL_READING_FLOW_DISCLAIMER,
    currentStepNumber: ui.currentStepNumber,
    showAllSteps: ui.showAllSteps,
    steps: rawSteps,
    nextRecommendedStep: nextRecommended,
    elliottCanvasVisible: EDUCATIONAL_ELLIOTT_CANVAS_ENABLED,
    fibHint: "Enable ELLIOTT / FIBONACCI to see core Fib levels on chart (optional).",
    elliottHint: "Elliott detail stays in this panel; not drawn on canvas.",
  };
}

export function renderFinalReadingFlowPanelHtml(model: FinalReadingFlowModel | null): string {
  if (!model) {
    return "";
  }
  const parts: string[] = [
    `<div class="edu-struct-panel edu-final-reading-flow" data-msl="final-reading-flow">`,
    `<div class="edu-struct-title">FINAL MARKET STRUCTURE READING</div>`,
    `<div class="muted">${escapeHtml(model.disclaimer)}</div>`,
    `<div class="edu-ann-line">STEP ${model.currentStepNumber} / ${FINAL_READING_FLOW_STEP_COUNT}</div>`,
    `<div class="edu-final-reading-progress">`,
  ];
  for (const s of model.steps) {
    const mark =
      s.stepNumber < model.currentStepNumber ? "✓" : s.stepNumber === model.currentStepNumber ? "●" : "○";
    parts.push(`<span class="edu-step-dot" title="${escapeHtml(s.title)}">${mark}</span>`);
  }
  parts.push(`</div>`);
  parts.push(
    `<div class="edu-final-reading-nav"><button type="button" id="msl-final-reading-prev">← Previous</button> <button type="button" id="msl-final-reading-next">Next →</button> <button type="button" id="msl-final-reading-show-all">${model.showAllSteps ? "CURRENT STEP ONLY" : "SHOW ALL"}</button></div>`
  );

  const renderStep = (s: FinalReadingFlowStep) => {
    parts.push(`<div class="edu-struct-title">STEP ${s.stepNumber} — ${escapeHtml(s.title)}</div>`);
    parts.push(`<div class="edu-ann-line">Status: ${escapeHtml(s.availability)}</div>`);
    for (const line of s.lines) {
      parts.push(`<div class="edu-ann-line">${escapeHtml(line)}</div>`);
    }
    if (s.hint) {
      parts.push(`<div class="muted">${escapeHtml(s.hint)}</div>`);
    }
    parts.push(`<div class="edu-ann-line">↓</div>`);
  };

  if (model.showAllSteps) {
    for (const s of model.steps) {
      renderStep(s);
    }
  } else {
    const cur = model.steps.find((s) => s.stepNumber === model.currentStepNumber) ?? model.steps[0]!;
    renderStep(cur);
    if (model.nextRecommendedStep != null) {
      parts.push(
        `<div class="muted">Next recommended step: ${model.nextRecommendedStep}</div>`
      );
    }
  }

  parts.push(`</div>`);
  return parts.join("");
}

export function assertNoForbiddenFinalReadingFlowTokens(text: string): void {
  const forbidden = [
    /\bLONG\b/,
    /\bSHORT\b/,
    /\bBUY\b/,
    /\bSELL\b/,
    /TRADE READY/i,
    /BUY SIGNAL/i,
    /SELL SIGNAL/i,
    /ENTRY SIGNAL/i,
  ];
  for (const re of forbidden) {
    if (re.test(text)) {
      throw new Error(`forbidden final reading token: ${re}`);
    }
  }
}

let finalReadingActionsBound = false;

export function bindFinalReadingFlowPanelActions(onChange: () => void): void {
  if (typeof document === "undefined" || finalReadingActionsBound) {
    return;
  }
  finalReadingActionsBound = true;
  document.body.addEventListener("click", (ev) => {
    const id = (ev.target as HTMLElement | null)?.id;
    if (id === "msl-final-reading-prev") {
      navigateFinalReadingFlow(-1);
      onChange();
    } else if (id === "msl-final-reading-next") {
      navigateFinalReadingFlow(1);
      onChange();
    } else if (id === "msl-final-reading-show-all") {
      setFinalReadingFlowUiState({ showAllSteps: !uiState.showAllSteps });
      onChange();
    }
  });
}
