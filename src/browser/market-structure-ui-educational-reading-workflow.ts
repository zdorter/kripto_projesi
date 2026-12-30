import type { MarketStructureUiViewModel } from "./market-structure-ui-presenter-types";
import type { MarketStructureUiEducationPanel } from "./market-structure-ui-education-types";
import type {
  EducationalReadingChecklistItem,
  EducationalReadingWorkflowModel,
  EducationalReadingWorkflowStep,
} from "./market-structure-ui-educational-reading-workflow-types";
export type { EducationalReadingWorkflowModel } from "./market-structure-ui-educational-reading-workflow-types";
import {
  formatHtfTrendBadgeText,
  formatLtfTrendBadgeText,
  formatLocationBadgeText,
} from "./market-structure-ui-educational-structural-level-overlay";
import {
  buildEducationalScenarioReadingStepLines,
  resolveScenarioInterpretationPanelFromViewModel,
} from "./market-structure-ui-educational-scenario-clarity";
import { renderEducationalReadingUxGuideHtml } from "./market-structure-ui-final-educational-ux";

export const EDUCATIONAL_READING_DISCLAIMER =
  "Educational structural reading only. Not a trading signal, entry, exit, or position recommendation.";

export const EDUCATIONAL_READING_SEMANTIC_GUARDS = {
  noLongShort: true,
  noBuySell: true,
  noEnterTrade: true,
  trendIsNotLocation: true,
} as const;

export function readEducationalReadingModeFromDom(): boolean {
  if (typeof document === "undefined") {
    return false;
  }
  const el = document.getElementById("msl-edu-reading-mode") as HTMLInputElement | null;
  return el?.checked === true;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function levelPrice(
  vm: MarketStructureUiViewModel,
  kind: string
): string {
  const l = vm.educationalStructuralLevelOverlay?.levels.find((x) => x.kind === kind);
  return l?.price != null ? String(l.price) : "—";
}

function stepComplete(lines: readonly string[]): boolean {
  return lines.some((l) => l.trim().length > 0 && l !== "—");
}

function assignStepStatuses(steps: EducationalReadingWorkflowStep[]): EducationalReadingWorkflowStep[] {
  let currentAssigned = false;
  return steps.map((s) => {
    const complete = stepComplete(s.lines);
    if (complete) {
      return { ...s, status: "COMPLETE" };
    }
    if (!currentAssigned) {
      currentAssigned = true;
      return { ...s, status: "CURRENT" };
    }
    return { ...s, status: "PENDING" };
  });
}

export function buildEducationalReadingWorkflowModel(input: {
  viewModel: MarketStructureUiViewModel;
  education: MarketStructureUiEducationPanel | null;
}): EducationalReadingWorkflowModel | null {
  const { viewModel: vm, education } = input;
  if (vm.loadStatus !== "ready") {
    return null;
  }
  const ann = vm.educationalStructuralChartAnnotation;
  const overlay = vm.educationalStructuralLevelOverlay;
  const efi = vm.educationalElliottFibonacciContext;
  const fourH = vm.timeframeCards.fourH;
  const oneH = vm.timeframeCards.oneH;
  const mtf = vm.mtfSummary;
  const points = education?.structurePoints ?? [];

  const htfLines: string[] = [];
  if (overlay) {
    htfLines.push(formatHtfTrendBadgeText(overlay));
  }
  if (fourH) {
    htfLines.push(`HTF structure events: BOS ${fourH.structureEvents.bosCount}, CHoCH ${fourH.structureEvents.chochCount}`);
  }
  htfLines.push(`HTF HIGH: ${levelPrice(vm, "HTF_HIGH")}`);
  htfLines.push(`HTF LOW: ${levelPrice(vm, "HTF_LOW")}`);
  if (ann?.importantLevels.protectedHigh) {
    htfLines.push(`Protected High: ${ann.importantLevels.protectedHigh.price} (${ann.importantLevels.protectedHigh.status})`);
  }
  if (ann?.importantLevels.protectedLow) {
    htfLines.push(`Protected Low: ${ann.importantLevels.protectedLow.price} (${ann.importantLevels.protectedLow.status})`);
  }
  htfLines.push("Trend describes structure bias — not trade direction.");

  const ltfLines: string[] = [];
  if (overlay) {
    ltfLines.push(formatLtfTrendBadgeText(overlay));
  }
  ltfLines.push(`SH: ${levelPrice(vm, "SH")} · SL: ${levelPrice(vm, "SL")}`);
  if (oneH) {
    ltfLines.push(`BOS: ${oneH.structureEvents.bosCount} · CHoCH: ${oneH.structureEvents.chochCount}`);
  }
  const align = mtf?.structureAlignment ?? vm.structureDecisionContext?.structureAlignment ?? "UNRESOLVED";
  ltfLines.push(`LTF vs HTF (read-model): ${align}`);
  ltfLines.push("Does LTF support HTF? Use alignment field above — not a trade signal.");

  const alignmentLines = [
    `Structure alignment: ${align}`,
    mtf?.liquiditySideAlignment ? `Liquidity side alignment: ${mtf.liquiditySideAlignment}` : "",
    vm.marketLocation?.locationComparison ?? "",
    vm.marketLocation?.locationComparisonNote ?? "",
  ].filter(Boolean);

  const structureLines: string[] = [];
  const lastSh = points.filter((p) => p.type === "SH").slice(-1)[0];
  const lastSl = points.filter((p) => p.type === "SL").slice(-1)[0];
  if (lastSh) {
    structureLines.push(
      `SH bar ${lastSh.pivotIndex}: wick ${lastSh.wickPrice}, close ${lastSh.close} (WICK ≠ CLOSE)`
    );
  }
  if (lastSl) {
    structureLines.push(
      `SL bar ${lastSl.pivotIndex}: wick ${lastSl.wickPrice}, close ${lastSl.close} (WICK ≠ CLOSE)`
    );
  }

  const sequenceLines = points
    .filter((p) => p.relationLabel)
    .slice(-6)
    .map((p) => `${p.type} → ${p.relationLabel} @ ${p.wickPrice}`);

  const protectedLines: string[] = [];
  if (ann) {
    protectedLines.push(`Protected High status: ${ann.importantLevels.protectedHighStatus ?? "NOT_ESTABLISHED"}`);
    protectedLines.push(`Protected Low status: ${ann.importantLevels.protectedLowStatus ?? "NOT_ESTABLISHED"}`);
    if (ann.importantLevels.protectedHighStatus === "AMBIGUOUS") {
      protectedLines.push(
        `PH candidates: ${ann.importantLevels.protectedHighCandidates.length} (no forced pick)`
      );
    }
    if (ann.importantLevels.protectedLowStatus === "AMBIGUOUS") {
      protectedLines.push(
        `PL candidates: ${ann.importantLevels.protectedLowCandidates.length} (no forced pick)`
      );
    }
  }

  const eventLines: string[] = [];
  if (ann) {
    for (const e of ann.structureEvents.recentBos.slice(-2)) {
      eventLines.push(`BOS ${e.direction} bar ${e.barIndex} @ ${e.price}`);
    }
    for (const e of ann.structureEvents.recentChoch.slice(-2)) {
      eventLines.push(`CHoCH ${e.direction} bar ${e.barIndex} @ ${e.price}`);
    }
  }
  if (!eventLines.length) {
    eventLines.push("No recent BOS/CHoCH at evaluation (descriptive only — not entry).");
  }

  const locationLines: string[] = [];
  if (overlay) {
    locationLines.push(formatHtfTrendBadgeText(overlay));
    locationLines.push(formatLtfTrendBadgeText(overlay));
  }
  if (vm.marketLocation?.ltf) {
    locationLines.push(formatLocationBadgeText(vm.marketLocation.ltf.classification));
    locationLines.push(vm.marketLocation.ltf.classificationNote);
  }
  locationLines.push(vm.marketLocation?.descriptiveNote ?? "");

  const transitionLines: string[] = [];
  if (vm.contextTransition) {
    transitionLines.push(`State: ${vm.contextTransition.state}`);
    transitionLines.push(`Category: ${vm.contextTransition.transitionCategory}`);
    transitionLines.push(
      `Previous HTF → Current HTF: ${vm.contextTransition.previousHtfTrend} → ${vm.contextTransition.currentHtfTrend}`
    );
    transitionLines.push(...vm.contextTransition.whatChanged);
    transitionLines.push(...vm.contextTransition.whyChanged);
  }

  const reviewLines: string[] = [];
  if (vm.structuralReviewContext) {
    reviewLines.push(
      vm.structuralReviewContext.reviewRequired ? "REVIEW REQUIRED (not a trade signal)" : "No review flag"
    );
    reviewLines.push(...vm.structuralReviewContext.whyReview);
  }

  const planningLines: string[] = [];
  if (vm.tradePlanningContext) {
    planningLines.push(vm.tradePlanningContext.importantNote);
    planningLines.push(vm.tradePlanningContext.disclaimer);
    planningLines.push(`Structural condition: ${vm.tradePlanningContext.structuralCondition}`);
    planningLines.push(`Planning side (semantic): ${vm.tradePlanningContext.planningSide}`);
    planningLines.push(`Invalidation reference: ${vm.tradePlanningContext.invalidationSummary}`);
    planningLines.push(...vm.tradePlanningContext.potentialReactions.slice(0, 3));
    planningLines.push(`Risk distance: ${vm.tradePlanningContext.riskDistance}`);
    planningLines.push(...vm.tradePlanningContext.riskRewardRows.slice(0, 2));
  }

  const liquidityLines: string[] = [];
  if (oneH) {
    liquidityLines.push(`BSL pools: ${oneH.bslCount} · SSL pools: ${oneH.sslCount}`);
  }
  liquidityLines.push(`BSL overlay ref: ${levelPrice(vm, "BSL")}`);
  liquidityLines.push(`SSL overlay ref: ${levelPrice(vm, "SSL")}`);
  if (ann) {
    liquidityLines.push(`BSL candidates: ${ann.importantLevels.candidateCounts.bsl}`);
    liquidityLines.push(`SSL candidates: ${ann.importantLevels.candidateCounts.ssl}`);
  }

  const fibLines: string[] = [];
  if (efi?.ltf.fibonacci.anchor) {
    const a = efi.ltf.fibonacci.anchor;
    fibLines.push(`Fib anchor bars ${a.startBarIndex}→${a.endBarIndex}`);
    fibLines.push(`Retracements: ${efi.ltf.fibonacci.retracementLevels.length}`);
    fibLines.push(`Extensions: ${efi.ltf.fibonacci.extensionLevels.length}`);
    fibLines.push("Fibonacci supplements structure — does not replace it.");
  } else {
    fibLines.push("Fibonacci context not established at E.");
  }

  const elliottLines: string[] = [];
  if (efi?.ltf.elliott.counts.length) {
    for (const c of efi.ltf.elliott.counts.slice(0, 2)) {
      elliottLines.push(`${c.label}: ${c.waves.map((w) => w.label).join(", ")}`);
    }
    elliottLines.push("Supplementary educational context — possible counts only.");
  } else {
    elliottLines.push("Elliott possible counts not established at E.");
  }

  const whatWouldChangeLines = [
    ...(ann?.whatIfNotesTr ?? []),
    ...(ann?.timeline.whatChanged ?? []),
    ...(vm.contextTransition?.whatChanged ?? []),
    resolveScenarioInterpretationPanelFromViewModel(vm)?.primary?.structuralInvalidationNote ??
      "",
  ].filter(Boolean);

  const scenarioPanel = resolveScenarioInterpretationPanelFromViewModel(vm);
  const scenarioLines = buildEducationalScenarioReadingStepLines({
    panel: scenarioPanel,
    whatWouldChangeLines,
  });
  if (scenarioPanel?.globalDisclaimer) {
    scenarioLines.push(scenarioPanel.globalDisclaimer);
  }

  const rawSteps: EducationalReadingWorkflowStep[] = [
    { stepNumber: 1, stepId: "HTF", title: "HTF", status: "PENDING", prompt: "HTF'nin mevcut yapısı nedir?", lines: htfLines },
    { stepNumber: 2, stepId: "LTF", title: "LTF", status: "PENDING", prompt: "LTF, HTF yapısını destekliyor mu?", lines: ltfLines },
    { stepNumber: 3, stepId: "ALIGNMENT", title: "HTF/LTF alignment", status: "PENDING", prompt: "HTF ve LTF uyumu nedir?", lines: alignmentLines },
    { stepNumber: 4, stepId: "STRUCTURE", title: "Structure Points", status: "PENDING", prompt: "Son SH/SL pivotları nerede?", lines: structureLines },
    { stepNumber: 5, stepId: "SEQUENCE", title: "HH / HL / LH / LL", status: "PENDING", prompt: "Son yapısal sequence nedir?", lines: sequenceLines },
    { stepNumber: 6, stepId: "PROTECTED", title: "Protected High/Low", status: "PENDING", prompt: "Protected seviyeler nedir?", lines: protectedLines },
    { stepNumber: 7, stepId: "BOS_CHOCH", title: "BOS / CHoCH", status: "PENDING", prompt: "Son structural events neler?", lines: eventLines },
    { stepNumber: 8, stepId: "LOCATION", title: "Market Location", status: "PENDING", prompt: "Fiyat yapının neresinde?", lines: locationLines.filter(Boolean) },
    {
      stepNumber: 9,
      stepId: "SCENARIO",
      title: "Primary / Alternative",
      status: "PENDING",
      prompt:
        "Ana yapısal yorum nedir? Alternatif hangi koşulda devreye girer? Mevcut yorum neyi değiştirir?",
      lines: scenarioLines.filter(Boolean),
    },
    { stepNumber: 10, stepId: "TRANSITION", title: "Context Transition", status: "PENDING", prompt: "Previous → current ne değişti?", lines: transitionLines },
    { stepNumber: 11, stepId: "REVIEW", title: "Structural Review", status: "PENDING", prompt: "Review gerekli mi, neden?", lines: reviewLines },
    { stepNumber: 12, stepId: "PLANNING", title: "Planning Context", status: "PENDING", prompt: "Eğitimsel planning references?", lines: planningLines },
    { stepNumber: 13, stepId: "LIQUIDITY", title: "Liquidity", status: "PENDING", prompt: "Hangi liquidity reference'ları var?", lines: liquidityLines },
    { stepNumber: 14, stepId: "FIB", title: "Fibonacci", status: "PENDING", prompt: "Fib anchor ve seviyeler?", lines: fibLines },
    { stepNumber: 15, stepId: "ELLIOTT", title: "Elliott", status: "PENDING", prompt: "Olası wave sayımı?", lines: elliottLines },
    { stepNumber: 16, stepId: "WHAT_IF", title: "What Would Change?", status: "PENDING", prompt: "Bu yorumu değiştirecek ne olur?", lines: whatWouldChangeLines.slice(0, 8) },
  ];

  const steps = assignStepStatuses(rawSteps);
  const current = steps.find((s) => s.status === "CURRENT") ?? steps[steps.length - 1]!;
  const next = steps.find((s) => s.status === "PENDING");

  const checklist: EducationalReadingChecklistItem[] = [
    { id: "htf", label: "HTF understood", understood: stepComplete(htfLines) },
    { id: "ltf", label: "LTF understood", understood: stepComplete(ltfLines) },
    { id: "alignment", label: "Alignment understood", understood: stepComplete(alignmentLines) },
    { id: "structure", label: "Structure understood", understood: stepComplete(structureLines) },
    { id: "protected", label: "Protected levels understood", understood: stepComplete(protectedLines) },
    { id: "bos", label: "BOS/CHoCH understood", understood: stepComplete(eventLines) },
    { id: "location", label: "Location understood", understood: stepComplete(locationLines.filter(Boolean)) },
    { id: "scenario", label: "Scenario understood", understood: stepComplete(scenarioLines.filter(Boolean)) },
    { id: "transition", label: "Transition understood", understood: stepComplete(transitionLines) },
    { id: "review", label: "Review understood", understood: stepComplete(reviewLines) },
  ];

  return {
    schemaVersion: "1.0",
    title: "EDUCATIONAL MARKET STRUCTURE READING",
    disclaimer: EDUCATIONAL_READING_DISCLAIMER,
    currentStepNumber: current.stepNumber,
    nextStepNumber: next?.stepNumber ?? null,
    steps,
    checklist,
    whatWouldChangeLines,
  };
}

export function renderEducationalReadingWorkflowPanelHtml(
  model: EducationalReadingWorkflowModel | null
): string {
  if (!model) {
    return "";
  }
  const parts: string[] = [
    `<div class="edu-struct-panel edu-reading-workflow" data-msl="edu-reading-workflow">`,
    `<div class="edu-struct-title">${escapeHtml(model.title)}</div>`,
    `<div class="edu-ann-line">${escapeHtml(model.disclaimer)}</div>`,
    renderEducationalReadingUxGuideHtml(model),
    `<div class="edu-struct-title">Progress</div>`,
  ];
  for (const s of model.steps) {
    const mark = s.status === "COMPLETE" ? "✓" : s.status === "CURRENT" ? "→" : "·";
    parts.push(
      `<div class="edu-ann-line">${s.stepNumber}. ${escapeHtml(s.title)} ${mark}</div>`
    );
  }
  const cur = model.steps.find((s) => s.stepNumber === model.currentStepNumber);
  if (cur) {
    parts.push(`<div class="edu-struct-title">CURRENT: ${escapeHtml(cur.title.toUpperCase())}</div>`);
    parts.push(`<div class="edu-ann-line">${escapeHtml(cur.prompt)}</div>`);
    for (const line of cur.lines) {
      parts.push(`<div class="edu-ann-line">${escapeHtml(line)}</div>`);
    }
  }
  if (model.nextStepNumber != null) {
    const next = model.steps.find((s) => s.stepNumber === model.nextStepNumber);
    if (next) {
      parts.push(`<div class="edu-ann-line">Next step: ${escapeHtml(next.title)}</div>`);
    }
  }
  parts.push(`<div class="edu-struct-title">MARKET STRUCTURE CHECKLIST</div>`);
  parts.push(`<ul class="edu-what-if">`);
  for (const c of model.checklist) {
    parts.push(`<li>${c.understood ? "✓" : "○"} ${escapeHtml(c.label)}</li>`);
  }
  parts.push(`</ul>`);
  if (model.whatWouldChangeLines.length) {
    parts.push(`<div class="edu-struct-title">BU YAPIYI YORUMLARKEN NE DEĞİŞEBİLİR?</div>`);
    parts.push(`<ul class="edu-what-if">`);
    for (const line of model.whatWouldChangeLines.slice(0, 6)) {
      parts.push(`<li>${escapeHtml(line)}</li>`);
    }
    parts.push(`</ul>`);
  }
  parts.push(`</div>`);
  return parts.join("");
}

export function projectEducationalReadingWorkflowSnapshot(
  model: EducationalReadingWorkflowModel,
  meta: { symbol: string; evaluationBarIndex: number; evaluationPrice: number | null }
): Record<string, unknown> {
  const step = (id: string) => model.steps.find((s) => s.stepId === id)?.lines ?? [];
  return {
    schemaVersion: "msl-36-snapshot-v1",
    symbol: meta.symbol,
    evaluation: {
      evaluationBarIndex: meta.evaluationBarIndex,
      evaluationPrice: meta.evaluationPrice,
    },
    readingWorkflow: {
      currentStep: model.currentStepNumber,
      nextStep: model.nextStepNumber,
      steps: model.steps.map((s) => ({
        id: s.stepId,
        status: s.status,
        lineCount: s.lines.length,
      })),
    },
    htf: step("HTF"),
    ltf: step("LTF"),
    alignment: step("ALIGNMENT"),
    structure: step("STRUCTURE"),
    protected: step("PROTECTED"),
    events: step("BOS_CHOCH"),
    location: step("LOCATION"),
    scenario: step("SCENARIO"),
    transition: step("TRANSITION"),
    review: step("REVIEW"),
    planning: step("PLANNING"),
    liquidity: step("LIQUIDITY"),
    fib: step("FIB"),
    elliott: step("ELLIOTT"),
    whatWouldChange: model.whatWouldChangeLines,
    checklist: model.checklist,
    issues: [],
  };
}

export function assertNoForbiddenEducationalReadingTokens(text: string): void {
  const forbidden = [
    /\bLONG\b/,
    /\bSHORT\b/,
    /\bBUY\b/,
    /\bSELL\b/,
    /\bENTER\b/,
    /OPEN POSITION/i,
    /TRADE NOW/i,
    /PROFIT TARGET/i,
  ];
  for (const re of forbidden) {
    if (re.test(text)) {
      throw new Error(`forbidden educational reading token: ${re}`);
    }
  }
}
