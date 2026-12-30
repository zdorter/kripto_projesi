import type {
  BuildMarketStructureTradeDecisionReadinessContextInput,
  DecisionContextWarning,
  MarketStructureTradeDecisionReadinessContext,
  ReadinessChecklistItem,
  ReadinessChecklistStatus,
  ReadinessReadingStep,
  TradeDecisionReadinessState,
  WhatWouldClarifyItem,
} from "./market-structure-trade-decision-readiness-context-types";
import {
  MARKET_STRUCTURE_TRADE_DECISION_READINESS_CONTEXT_RULE_ID,
  MARKET_STRUCTURE_TRADE_DECISION_READINESS_CONTEXT_SCHEMA_VERSION,
} from "./market-structure-trade-decision-readiness-context-types";
import {
  assertNoForbiddenTradeDecisionReadinessContextKeys,
  assertNoForbiddenTradeDecisionReadinessContextTokens,
} from "./market-structure-trade-decision-readiness-context-forbidden";

function trendLabel(t: string | null | undefined): string {
  return t ? t.replace(/_/g, " ") : "NOT ESTABLISHED";
}

function checklistItem(
  id: string,
  label: string,
  status: ReadinessChecklistStatus,
  description: string,
  source: string,
  whatToObserve: string
): ReadinessChecklistItem {
  return { id, label, status, description, source, whatToObserve };
}

function resolveReadinessState(input: {
  decision: BuildMarketStructureTradeDecisionReadinessContextInput["decisionContext"];
  transition: BuildMarketStructureTradeDecisionReadinessContextInput["contextTransition"];
  review: BuildMarketStructureTradeDecisionReadinessContextInput["structuralReviewContext"];
  planning: BuildMarketStructureTradeDecisionReadinessContextInput["tradePlanningContext"];
  annotation: BuildMarketStructureTradeDecisionReadinessContextInput["educationalStructuralChartAnnotation"];
  warnings: DecisionContextWarning[];
}): TradeDecisionReadinessState {
  const { decision, transition, review, planning, annotation, warnings } = input;
  if (!decision) {
    return "INSUFFICIENT_CONTEXT";
  }
  if (transition?.state === "INITIAL" && !transition.previousContext) {
    if (
      !decision.marketState.htfTrend &&
      !decision.marketState.ltfTrend &&
      !decision.marketState.primaryScenarioFamily
    ) {
      return "INITIAL";
    }
  }
  const inv = planning?.primaryPlanning?.structuralInvalidation.status ?? "";
  if (inv === "AMBIGUOUS" || inv.includes("AMBIGUOUS")) {
    return "CONTEXT_UNRESOLVED";
  }
  if (warnings.some((w) => w.code === "PRIMARY_ALTERNATIVE_CONFLICT")) {
    return "CONTEXT_CONFLICT";
  }
  if (review?.reviewEvent.required) {
    return "STRUCTURE_REQUIRES_REASSESSMENT";
  }
  if (transition?.reassessment.required || planning?.reassessment.required) {
    return "STRUCTURE_REQUIRES_REASSESSMENT";
  }
  if (transition?.state === "CONTEXT_UNRESOLVED") {
    return "CONTEXT_UNRESOLVED";
  }
  if (
    !decision.marketState.htfTrend &&
    !decision.marketState.ltfTrend &&
    decision.structureSnapshot.availability === "NOT_AVAILABLE"
  ) {
    return "INSUFFICIENT_CONTEXT";
  }
  const phAmb = annotation?.importantLevels.protectedHighStatus === "AMBIGUOUS";
  const plAmb = annotation?.importantLevels.protectedLowStatus === "AMBIGUOUS";
  if (
    phAmb &&
    plAmb &&
    !decision.marketState.primaryScenarioFamily &&
    !decision.marketLocationSection.ltfClassification
  ) {
    return "CONTEXT_UNRESOLVED";
  }
  return "STRUCTURE_READABLE";
}

function chartBadgeForState(state: TradeDecisionReadinessState): string | null {
  switch (state) {
    case "STRUCTURE_READABLE":
      return "STRUCTURE READABLE";
    case "STRUCTURE_REQUIRES_REASSESSMENT":
      return "REASSESSMENT REQUIRED";
    case "CONTEXT_UNRESOLVED":
    case "CONTEXT_CONFLICT":
      return "CONTEXT UNRESOLVED";
    default:
      return null;
  }
}

export function buildMarketStructureTradeDecisionReadinessContext(
  input: BuildMarketStructureTradeDecisionReadinessContextInput
): MarketStructureTradeDecisionReadinessContext {
  const dc = input.decisionContext;
  const tr = input.contextTransition ?? null;
  const plan = input.tradePlanningContext ?? null;
  const rev = input.structuralReviewContext ?? null;
  const ann = input.educationalStructuralChartAnnotation ?? null;
  const overlay = input.educationalStructuralLevelOverlay ?? null;
  const loc = input.marketLocation ?? null;
  const scenario = input.scenarioInterpretation ?? null;
  const timeline = input.scenarioTimeline ?? null;
  const efi = input.educationalElliottFibonacciContext ?? null;
  const invStatus = plan?.primaryPlanning?.structuralInvalidation.status ?? "";
  const cond = plan?.primaryPlanning?.structuralCondition.status ?? "";
  const timelineAvailable =
    timeline?.current != null && (timeline.entries.length > 0 || timeline.previous != null);

  const warnings: DecisionContextWarning[] = [];
  const align = dc?.marketState.structureAlignment?.toUpperCase() ?? "";
  if (align.includes("COUNTER") || tr?.state === "COUNTER_TRANSITION_OBSERVED") {
    warnings.push({
      code: "HTF_LTF_CONFLICT",
      message:
        "HTF ve LTF yapısı aynı yönde görünmüyor; mevcut bağlam yeniden değerlendirilmeli.",
    });
  }
  if (ann?.importantLevels.protectedHighStatus === "AMBIGUOUS") {
    warnings.push({
      code: "PROTECTED_LEVEL_AMBIGUOUS",
      message: "Protected High belirsiz; tek aday zorlanmamalı.",
    });
  }
  if (ann?.importantLevels.protectedLowStatus === "AMBIGUOUS") {
    warnings.push({
      code: "PROTECTED_LEVEL_AMBIGUOUS",
      message: "Protected Low belirsiz; tek aday zorlanmamalı.",
    });
  }
  if (invStatus.includes("AMBIGUOUS")) {
    warnings.push({
      code: "INVALIDATION_AMBIGUOUS",
      message: "Yapısal invalidation referansı belirsiz; otomatik seçim yapılmaz.",
    });
  }
  if (cond === "NOT_OBSERVED" || cond === "NOT_ESTABLISHED") {
    warnings.push({
      code: "STRUCTURAL_CONDITION_NOT_ESTABLISHED",
      message: "Yapısal condition henüz gözlemlenmedi; mevcut geçiş/kanıt izlenmeli.",
    });
  }
  if (rev?.reviewEvent.required) {
    warnings.push({
      code: "REASSESSMENT_REQUIRED",
      message: "Structural review gerekli — eğitimsel yeniden okuma, işlem sinyali değil.",
    });
  }
  if (tr?.reassessment.required || plan?.reassessment.required) {
    warnings.push({
      code: "REASSESSMENT_REQUIRED",
      message: tr?.reassessment.reason || plan?.reassessment.reason || "Reassessment required.",
    });
  }
  if (!timelineAvailable) {
    warnings.push({
      code: "TIMELINE_NOT_AVAILABLE",
      message: "Scenario timeline yok; önceki/sonraki karşılaştırma sınırlı.",
    });
  }
  if (!loc?.ltfLeg?.classification && !loc?.htfLeg?.classification) {
    warnings.push({
      code: "LOCATION_NOT_AVAILABLE",
      message: "Market location henüz kurulmadı.",
    });
  }
  if (!dc) {
    warnings.push({
      code: "INSUFFICIENT_CONTEXT",
      message: "Decision context eksik.",
    });
  }

  const readinessState = resolveReadinessState({
    decision: dc,
    transition: tr,
    review: rev,
    planning: plan,
    annotation: ann,
    warnings,
  });

  const htfTrend = dc?.marketState.htfTrend ?? null;
  const ltfTrend = dc?.marketState.ltfTrend ?? null;
  const htfObs = htfTrend != null;
  const ltfObs = ltfTrend != null;

  const checklist: ReadinessChecklistItem[] = [
    checklistItem(
      "htf_trend",
      "HTF trend",
      htfObs ? "OBSERVED" : "NOT_ESTABLISHED",
      trendLabel(htfTrend),
      "MSL-17 decisionContext",
      "4H derived trend — trade direction değil."
    ),
    checklistItem(
      "ltf_trend",
      "LTF trend",
      ltfObs ? "OBSERVED" : "NOT_ESTABLISHED",
      trendLabel(ltfTrend),
      "MSL-17 decisionContext",
      "1H trend — location ile karıştırma."
    ),
    checklistItem(
      "alignment",
      "HTF/LTF alignment",
      dc?.marketState.structureAlignment ? "OBSERVED" : "NOT_ESTABLISHED",
      dc?.marketState.structureAlignment ?? "—",
      "MSL-17",
      "Alignment ≠ trade signal."
    ),
    checklistItem(
      "primary",
      "Primary scenario",
      scenario?.primaryScenario ? "OBSERVED" : "NOT_ESTABLISHED",
      scenario?.primaryScenario?.scenarioType ?? "—",
      "MSL-16",
      "Primary otomatik trade yönü değil."
    ),
    checklistItem(
      "alternative",
      "Alternative scenario",
      scenario?.alternativeScenario ? "OBSERVED" : "NOT_OBSERVED",
      scenario?.alternativeScenario?.scenarioType ?? "—",
      "MSL-16",
      "Alternative hangi geçişle anlam kazanır?"
    ),
    checklistItem(
      "location",
      "Current market location",
      loc?.ltfLeg?.classification ? "OBSERVED" : "NOT_AVAILABLE",
      loc?.ltfLeg?.classification ?? "—",
      "MSL-18",
      "Location ≠ trend."
    ),
    checklistItem(
      "sh",
      "Latest confirmed SH",
      ann?.importantLevels.confirmedSH ? "OBSERVED" : "NOT_ESTABLISHED",
      ann?.importantLevels.confirmedSH
        ? `bar ${ann.importantLevels.confirmedSH.barIndex} @ ${ann.importantLevels.confirmedSH.price}`
        : "—",
      "MSL-26 annotation",
      "Wick ≠ close."
    ),
    checklistItem(
      "sl",
      "Latest confirmed SL",
      ann?.importantLevels.confirmedSL ? "OBSERVED" : "NOT_ESTABLISHED",
      ann?.importantLevels.confirmedSL
        ? `bar ${ann.importantLevels.confirmedSL.barIndex} @ ${ann.importantLevels.confirmedSL.price}`
        : "—",
      "MSL-26 annotation",
      "Structure point semantiği."
    ),
    checklistItem(
      "protected_high",
      "Protected High",
      ann?.importantLevels.protectedHighStatus === "AMBIGUOUS"
        ? "AMBIGUOUS"
        : ann?.importantLevels.protectedHigh
          ? "OBSERVED"
          : "NOT_ESTABLISHED",
      ann?.importantLevels.protectedHighStatus ?? "NOT_ESTABLISHED",
      "MSL-26/27",
      "AMBIGUOUS ise aday listesine bak."
    ),
    checklistItem(
      "protected_low",
      "Protected Low",
      ann?.importantLevels.protectedLowStatus === "AMBIGUOUS"
        ? "AMBIGUOUS"
        : ann?.importantLevels.protectedLow
          ? "OBSERVED"
          : "NOT_ESTABLISHED",
      ann?.importantLevels.protectedLowStatus ?? "NOT_ESTABLISHED",
      "MSL-26/27",
      "Tek aday seçme."
    ),
    checklistItem(
      "bos_choch",
      "BOS / CHoCH context",
      ann &&
        (ann.structureEvents.recentBos.length > 0 || ann.structureEvents.recentChoch.length > 0)
        ? "OBSERVED"
        : "NOT_OBSERVED",
      ann
        ? [
            ...ann.structureEvents.recentBos.slice(-1).map((e) => `BOS ${e.direction}`),
            ...ann.structureEvents.recentChoch.slice(-1).map((e) => `CHoCH ${e.direction}`),
          ].join(" · ") || "none at E"
        : "none at E",
      "MSL-26",
      "Event ≠ entry trigger."
    ),
    checklistItem(
      "supporting_transition",
      "Supporting transition",
      tr?.state === "SUPPORTING_TRANSITION_OBSERVED" ? "OBSERVED" : "NOT_OBSERVED",
      tr?.state ?? "—",
      "MSL-20",
      "Supporting — reversal sinyali değil."
    ),
    checklistItem(
      "counter_transition",
      "Counter transition",
      tr?.state === "COUNTER_TRANSITION_OBSERVED" ? "OBSERVED" : "NOT_OBSERVED",
      tr?.transition.category ?? "—",
      "MSL-20",
      "Counter — otomatik ters yön değil."
    ),
    checklistItem(
      "structural_condition",
      "Structural condition",
      cond === "OBSERVED" ? "OBSERVED" : cond ? "NOT_OBSERVED" : "NOT_ESTABLISHED",
      plan?.primaryPlanning?.structuralCondition.descriptiveLabel ?? "—",
      "MSL-21",
      "Condition ≠ entry."
    ),
    checklistItem(
      "invalidation",
      "Structural invalidation reference",
      invStatus.includes("AMBIGUOUS")
        ? "AMBIGUOUS"
        : invStatus.includes("ESTABLISHED") || invStatus === "OBSERVED"
          ? "OBSERVED"
          : "NOT_ESTABLISHED",
      plan?.primaryPlanning?.structuralInvalidation.descriptiveNote ?? "—",
      "MSL-21",
      "Invalidation ≠ stop order."
    ),
    checklistItem(
      "planning_ref",
      "Planning reference",
      plan?.primaryPlanning ? "OBSERVED" : "NOT_ESTABLISHED",
      plan?.planningStatus ?? "—",
      "MSL-21",
      "Reference-only planning."
    ),
    checklistItem(
      "reassessment",
      "Reassessment state",
      rev?.reviewEvent.required || tr?.reassessment.required ? "OBSERVED" : "NOT_OBSERVED",
      rev?.reviewEvent.required ? "REVIEW_REQUIRED" : "NO_REVIEW",
      "MSL-22/20",
      "Review ≠ trade signal."
    ),
    checklistItem(
      "timeline",
      "Timeline evidence",
      timelineAvailable ? "OBSERVED" : "NOT_AVAILABLE",
      timelineAvailable ? "ACTIVE" : "NOT_AVAILABLE",
      "MSL-19",
      "Previous/current timeline."
    ),
    checklistItem(
      "liquidity",
      "Liquidity context",
      dc?.liquidity.availability === "ACTIVE" ? "OBSERVED" : "NOT_AVAILABLE",
      `BSL ${dc?.liquidity.bslCandidateCount ?? 0} · SSL ${dc?.liquidity.sslCandidateCount ?? 0}`,
      "MSL-9F/16",
      "Reference-only — hedef değil."
    ),
    checklistItem(
      "eval_price",
      "Current evaluation price",
      input.evaluationPrice != null ? "OBSERVED" : "NOT_AVAILABLE",
      input.evaluationPrice != null ? String(input.evaluationPrice) : "—",
      "evaluation",
      "Closed bar evaluation price."
    ),
  ];

  const readingSequence: ReadinessReadingStep[] = [
    {
      stepId: "HTF_CONTEXT",
      title: "HTF context",
      status: htfObs ? "OBSERVED" : "NOT_ESTABLISHED",
      explanation: "HTF yapısı nedir?",
      observation: trendLabel(htfTrend),
      nextObservation: overlay?.contextBadge.htfTrendLabel ?? "HTF overlay badge",
    },
    {
      stepId: "LTF_CONTEXT",
      title: "LTF context",
      status: ltfObs ? "OBSERVED" : "NOT_ESTABLISHED",
      explanation: "LTF yapısı nedir?",
      observation: trendLabel(ltfTrend),
      nextObservation: overlay?.contextBadge.ltfTrendLabel ?? "LTF overlay badge",
    },
    {
      stepId: "MTF_ALIGNMENT",
      title: "MTF alignment",
      status: dc?.marketState.structureAlignment ? "OBSERVED" : "NOT_ESTABLISHED",
      explanation: "HTF/LTF uyumu",
      observation: dc?.marketState.structureAlignment ?? "UNRESOLVED",
      nextObservation: "Decision context alignment field",
    },
    {
      stepId: "STRUCTURE_POINTS",
      title: "Structure points",
      status: ann?.importantLevels.confirmedSH || ann?.importantLevels.confirmedSL ? "OBSERVED" : "NOT_ESTABLISHED",
      explanation: "Son SH/SL",
      observation: `SH ${ann?.importantLevels.confirmedSH?.price ?? "—"} · SL ${ann?.importantLevels.confirmedSL?.price ?? "—"}`,
      nextObservation: "Educational structure table",
    },
    {
      stepId: "PROTECTED_LEVELS",
      title: "Protected levels",
      status:
        ann?.importantLevels.protectedHighStatus === "AMBIGUOUS" ||
        ann?.importantLevels.protectedLowStatus === "AMBIGUOUS"
          ? "AMBIGUOUS"
          : ann?.importantLevels.protectedHigh || ann?.importantLevels.protectedLow
            ? "OBSERVED"
            : "NOT_ESTABLISHED",
      explanation: "Protected High/Low",
      observation: `PH ${ann?.importantLevels.protectedHighStatus ?? "—"} · PL ${ann?.importantLevels.protectedLowStatus ?? "—"}`,
      nextObservation: "Overlay protected labels",
    },
    {
      stepId: "BOS_CHOCH",
      title: "BOS / CHoCH",
      status:
        ann &&
        (ann.structureEvents.recentBos.length || ann.structureEvents.recentChoch.length)
          ? "OBSERVED"
          : "NOT_OBSERVED",
      explanation: "Son structural events",
      observation: checklist.find((c) => c.id === "bos_choch")!.description,
      nextObservation: "Chart overlay BOS/CHoCH toggles",
    },
    {
      stepId: "MARKET_LOCATION",
      title: "Market location",
      status: loc?.ltfLeg?.classification ? "OBSERVED" : "NOT_AVAILABLE",
      explanation: "Fiyat yapının neresinde?",
      observation: loc?.ltfLeg?.classification ?? "NOT_ESTABLISHED",
      nextObservation: loc?.ltfLeg?.classificationNote ?? "MSL-18 panel",
    },
    {
      stepId: "PRIMARY_ALTERNATIVE",
      title: "Primary / Alternative",
      status: scenario?.primaryScenario ? "OBSERVED" : "NOT_ESTABLISHED",
      explanation: "Senaryo bağlamı",
      observation: `PRIMARY ${scenario?.primaryScenario?.scenarioType ?? "—"} · ALT ${scenario?.alternativeScenario?.scenarioType ?? "—"}`,
      nextObservation: "Scenario interpretation panel",
    },
    {
      stepId: "TRANSITION",
      title: "Transition",
      status: tr?.state ? "OBSERVED" : "NOT_AVAILABLE",
      explanation: "Previous → current",
      observation: tr?.state ?? "INITIAL",
      nextObservation: tr?.timeline.whatChanged.join("; ") || "Context transition panel",
    },
    {
      stepId: "STRUCTURAL_CONDITION",
      title: "Structural condition",
      status: cond === "OBSERVED" ? "OBSERVED" : "NOT_ESTABLISHED",
      explanation: "Planning condition (descriptive)",
      observation: plan?.primaryPlanning?.structuralCondition.descriptiveLabel ?? "—",
      nextObservation: "MSL-21 — not entry signal",
    },
    {
      stepId: "INVALIDATION",
      title: "Invalidation",
      status: invStatus.includes("AMBIGUOUS") ? "AMBIGUOUS" : invStatus ? "OBSERVED" : "NOT_ESTABLISHED",
      explanation: "Invalidation reference",
      observation: plan?.primaryPlanning?.structuralInvalidation.descriptiveNote ?? "—",
      nextObservation: "Do not auto-pick candidate",
    },
    {
      stepId: "PLANNING_REFERENCE",
      title: "Planning reference",
      status: plan?.primaryPlanning ? "OBSERVED" : "NOT_ESTABLISHED",
      explanation: "Planning side semantic context",
      observation: plan?.primaryPlanning?.planningSide ?? "UNRESOLVED",
      nextObservation: "Risk/reward rows are descriptive",
    },
    {
      stepId: "REASSESSMENT",
      title: "Reassessment",
      status: rev?.reviewEvent.required ? "OBSERVED" : "NOT_OBSERVED",
      explanation: "Review / reassessment",
      observation: rev?.reviewEvent.required ? "REVIEW_REQUIRED" : "NO_REVIEW",
      nextObservation: rev?.reviewEvent.reasons.map((r) => r.label).join("; ") || "—",
    },
    {
      stepId: "WHAT_WOULD_CHANGE",
      title: "What would change",
      status:
        (dc?.whatWouldChange.primaryRequiredTransitions.length ?? 0) > 0 ||
        (ann?.whatIfNotesTr.length ?? 0) > 0
          ? "OBSERVED"
          : "NOT_OBSERVED",
      explanation: "Yorumu değiştirecek yapısal değişiklikler",
      observation: [
        ...(dc?.whatWouldChange.primaryRequiredTransitions ?? []),
        ...(ann?.whatIfNotesTr ?? []).slice(0, 2),
      ].join(" · "),
      nextObservation: "Scenario invalidation notes",
    },
  ];

  const whatWouldClarify: WhatWouldClarifyItem[] = [];
  if (!ltfObs) {
    whatWouldClarify.push({
      condition: "LTF trend not established",
      currentStatus: "NOT_ESTABLISHED",
      requiredObservation: "Observe next confirmed structure on 1H.",
      source: "MSL-17",
    });
  }
  if (!scenario?.primaryScenario) {
    whatWouldClarify.push({
      condition: "Primary scenario unresolved",
      currentStatus: "NOT_ESTABLISHED",
      requiredObservation: "Observe scenario-changing structural evidence.",
      source: "MSL-16",
    });
  }
  if (ann?.importantLevels.protectedHighStatus === "AMBIGUOUS") {
    whatWouldClarify.push({
      condition: "Protected High ambiguous",
      currentStatus: "AMBIGUOUS",
      requiredObservation: "Do not force a single protected reference.",
      source: "MSL-26",
    });
  }
  if (tr?.reassessment.required) {
    whatWouldClarify.push({
      condition: "MSL-20 reassessment required",
      currentStatus: "OBSERVED",
      requiredObservation: "Reassess HTF/LTF transition context.",
      source: "MSL-20",
    });
  }
  if (cond === "NOT_OBSERVED") {
    whatWouldClarify.push({
      condition: "Structural condition not observed",
      currentStatus: "NOT_OBSERVED",
      requiredObservation: "Wait for existing required transition/evidence from MSL-16.",
      source: "MSL-21",
    });
  }
  for (const code of dc?.whatWouldChange.primaryRequiredTransitions ?? []) {
    whatWouldClarify.push({
      condition: `Primary required transition: ${code}`,
      currentStatus: "NOT_OBSERVED",
      requiredObservation: `Observe ${code.replace(/_/g, " ")}.`,
      source: "MSL-16/17",
    });
  }

  const confirmed = checklist
    .filter((c) => c.status === "OBSERVED")
    .map((c) => `${c.label}: ${c.description}`);
  const notConfirmed = checklist
    .filter((c) => c.status !== "OBSERVED")
    .map((c) => `${c.label}: ${c.status}`);

  const mainUncertainty =
    warnings[0]?.message ??
    whatWouldClarify[0]?.requiredObservation ??
    "Belirsizlik için mevcut read-model alanlarını izleyin.";

  const summary = {
    headline: `Readiness: ${readinessState.replace(/_/g, " ")} (descriptive only)`,
    currentContext: `HTF ${trendLabel(htfTrend)} · LTF ${trendLabel(ltfTrend)} · Alignment ${dc?.marketState.structureAlignment ?? "—"}`,
    mainObservation: confirmed.slice(0, 3).join(" | ") || "Limited structural observations at E.",
    mainUncertainty,
    whatWouldChange:
      dc?.whatWouldChange.contextChangeObservations.map((o) => o.descriptiveLine).join(" ") ||
      ann?.whatIfNotesTr.slice(0, 2).join(" ") ||
      "See primary required transitions.",
    educationalConclusion:
      "Bu panel işlem kararı vermez. Yapı okunabilir ≠ işlem yapılmalı. Kullanıcı kararı gerekir.",
  };

  const fib = efi?.ltf.fibonacci ?? null;
  const ell = efi?.ltf.elliott ?? null;
  const supplementary = {
    fibonacci: fib?.anchor
      ? `SUPPLEMENTARY · anchor ${fib.anchor.startBarIndex}→${fib.anchor.endBarIndex} · ${fib.retracementLevels.length} retracements`
      : "NOT_AVAILABLE",
    elliott: ell?.counts[0]
      ? `SUPPLEMENTARY · ${ell.counts[0].label} (possible only)`
      : "NOT_AVAILABLE",
    liquidity: `REFERENCE_ONLY · BSL ${dc?.liquidity.bslCandidateCount ?? 0} · SSL ${dc?.liquidity.sslCandidateCount ?? 0}`,
    alignmentNote: "Structure önceliklidir; Fib/Elliott yapının yerine geçmez.",
  };

  const ctx: MarketStructureTradeDecisionReadinessContext = {
    schemaVersion: MARKET_STRUCTURE_TRADE_DECISION_READINESS_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_TRADE_DECISION_READINESS_CONTEXT_RULE_ID,
    symbol: input.symbol,
    evaluationBarIndex: input.evaluationBarIndex ?? null,
    evaluationPrice: input.evaluationPrice ?? null,
    readinessState,
    descriptiveOnly: true,
    noSignal: true,
    noPrediction: true,
    noExecution: true,
    userDecisionRequired: true,
    structureReadableNotTradeReady: true,
    chartBadgeLabel: chartBadgeForState(readinessState),
    checklist,
    readingSequence,
    confirmedObservations: confirmed,
    notConfirmedObservations: notConfirmed,
    whatWouldClarify,
    decisionContextWarnings: warnings,
    summary,
    supplementary,
    limitations: [
      "Trade Decision Readiness is educational only.",
      "STRUCTURE_READABLE does not mean trade ready.",
    ],
    researchFlags: ["MSL-38_TRADE_DECISION_READINESS_DESCRIPTIVE"],
    unresolved: [],
  };

  assertNoForbiddenTradeDecisionReadinessContextKeys(ctx);
  assertNoForbiddenTradeDecisionReadinessContextTokens(JSON.stringify(ctx));
  return ctx;
}
