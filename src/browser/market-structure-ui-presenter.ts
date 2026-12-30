import type {
  ConfluenceSurfaceTimeframeSurface,
  MarketStructureDescriptiveConfluenceSurfaceContext,
} from "../wave/market-structure/market-structure-descriptive-confluence-surface-types";
import type { ClassifiedStructureEvent } from "../wave/market-structure/market-structure-break-types";
import type { AdvancedLiquidityInteractionEvent } from "../wave/market-structure/market-structure-liquidity-advanced-interaction-types";
import type { HtfLiquidityLtfStructureAssociation } from "../wave/market-structure/market-structure-htf-liquidity-ltf-structure-association-types";
import type { MarketStructureMtfMssAssociation } from "../wave/market-structure/market-structure-mtf-mss-association-types";
import type { CrossTfEventOrderingRelation } from "../wave/market-structure/market-structure-mtf-event-ordering-types";
import type { MarketStructureMssEvent } from "../wave/market-structure/market-structure-mss-types";
import type { ProtectedLevelCandidate } from "../wave/market-structure/market-structure-types";
import type { LiquidityStructureAssociation } from "../wave/market-structure/market-structure-liquidity-structure-association-types";
import { buildMarketStructureScenarioInterpretationContext } from "../wave/market-structure/market-structure-scenario-interpretation";
import type { MarketStructureScenarioInterpretation } from "../wave/market-structure/market-structure-scenario-interpretation-types";
import { buildScenarioTimelineReadModel } from "../wave/market-structure/market-structure-scenario-timeline";
import { presentScenarioTimelinePanel } from "./market-structure-ui-scenario-timeline";
import { buildMarketStructureMarketLocationContext } from "../wave/market-structure/market-structure-market-location";
import { presentMarketLocationPanel } from "./market-structure-ui-market-location";
import { buildMarketStructureDecisionContext } from "../wave/market-structure/market-structure-decision-context";
import type { MarketStructureDecisionContext } from "../wave/market-structure/market-structure-decision-context-types";
import { presentDecisionContextPanel } from "./market-structure-ui-decision-context";
import { buildMarketStructureContextTransition } from "../wave/market-structure/market-structure-context-transition";
import { presentContextTransitionPanel } from "./market-structure-ui-context-transition";
import { buildMarketStructureTradePlanningContext } from "../wave/market-structure/market-structure-trade-planning-context";
import type { MarketStructureContextTransition } from "../wave/market-structure/market-structure-context-transition-types";
import type { MarketStructureTradePlanningContext } from "../wave/market-structure/market-structure-trade-planning-context-types";
import { presentTradePlanningContextPanel } from "./market-structure-ui-trade-planning-context";
import { buildMarketStructureStructuralReviewContext } from "../wave/market-structure/market-structure-structural-review-context";
import type { MarketStructureStructuralReviewContext } from "../wave/market-structure/market-structure-structural-review-context-types";
import { presentStructuralReviewContextPanel } from "./market-structure-ui-structural-review-context";
import { buildMarketStructureStructuralAlertCandidateContext } from "../wave/market-structure/market-structure-structural-alert-candidate-context";
import { presentStructuralAlertCandidateContextPanel } from "./market-structure-ui-structural-alert-candidate-context";
import { buildMarketStructureStructuralNotificationContext } from "../wave/market-structure/market-structure-structural-notification-context";
import { buildMarketStructureTradeDecisionReadinessContext } from "../wave/market-structure/market-structure-trade-decision-readiness-context";
import { presentTradeDecisionReadinessContextPanel } from "./market-structure-ui-trade-decision-readiness-context";
import type { MarketStructureStructuralNotificationContext } from "../wave/market-structure/market-structure-structural-notification-context-types";
import type { NotificationHistoryEntry } from "../wave/market-structure/market-structure-structural-notification-context-types";
import { presentStructuralNotificationContextPanel } from "./market-structure-ui-structural-notification-context";
import { buildMarketStructureEducationalOhlcvWindow } from "../wave/market-structure/market-structure-educational-ohlcv-window";
import { buildMarketStructureEducationalStructuralChartAnnotation } from "../wave/market-structure/market-structure-educational-structural-chart-annotation";
import { buildMarketStructureEducationalStructuralLevelOverlay } from "../wave/market-structure/market-structure-educational-structural-level-overlay";
import { buildMarketStructureEducationalElliottFibonacciContext } from "../wave/market-structure/market-structure-educational-elliott-fibonacci-context";
import {
  assertNoForbiddenTradingTokens,
  type MarketStructureUiCompactRow,
  type MarketStructureUiMtfSummary,
  type MarketStructureUiMtfTier1Summary,
  type MarketStructureUiMtfTier2Summary,
  type MarketStructureUiScenarioCard,
  type MarketStructureUiScenarioInterpretationPanel,
  type MarketStructureUiProtectedCandidateRow,
  type MarketStructureUiTier1Presentation,
  type MarketStructureUiTier2Presentation,
  type MarketStructureUiTimeframeCard,
  type MarketStructureUiTimeframeTier1Card,
  type MarketStructureUiTimeframeTier2Card,
  type MarketStructureUiViewModel,
  type PresentMarketStructureUiInput,
} from "./market-structure-ui-presenter-types";

const DEMO_UNAVAILABLE_DEFAULT =
  "DEMO MSL data unavailable: 1H-aligned research fixture required";

const lastDecisionContextBySymbol = new Map<string, MarketStructureDecisionContext>();
const lastContextTransitionBySymbol = new Map<string, MarketStructureContextTransition>();
const lastTradePlanningBySymbol = new Map<string, MarketStructureTradePlanningContext>();
const lastStructuralReviewBySymbol = new Map<string, MarketStructureStructuralReviewContext>();
const lastAlertFingerprintBySymbol = new Map<string, string>();
const lastNotificationBySymbol = new Map<string, MarketStructureStructuralNotificationContext>();
const notificationHistoryBySymbol = new Map<string, NotificationHistoryEntry[]>();

const CORE_RESEARCH_DISCLAIMER =
  "Observational co-occurrence only. Not a trading signal, entry, exit, stop, target, or production rule.";

const SCENARIO_GLOBAL_DISCLAIMER =
  "Scenario interpretation only. Descriptive structure context at evaluation — not a trading signal, prediction, or entry/exit.";

function formatScenarioTypeLabel(type: string): string {
  return type.replace(/_/g, " ");
}

function formatScenarioStatusLabel(status: string): string {
  return status.replace(/_/g, " ");
}

function presentScenarioCard(
  role: MarketStructureUiScenarioCard["role"],
  scenario: MarketStructureScenarioInterpretation
): MarketStructureUiScenarioCard {
  const inv = scenario.structuralInvalidation;
  const liq = scenario.liquidityContext;
  const liqParts: string[] = [];
  if (liq.bslCandidateCount > 0) {
    liqParts.push(`BSL candidates ${liq.bslCandidateCount}`);
  }
  if (liq.sslCandidateCount > 0) {
    liqParts.push(`SSL candidates ${liq.sslCandidateCount}`);
  }
  if (liq.eqhObservationCount > 0) {
    liqParts.push(`EQH ${liq.eqhObservationCount}`);
  }
  if (liq.eqlObservationCount > 0) {
    liqParts.push(`EQL ${liq.eqlObservationCount}`);
  }
  const refLabel =
    inv.status === "SINGLE_REFERENCE" && inv.referencePrice != null
      ? `${inv.side === "PROTECTED_LOW" ? "SL" : inv.side === "PROTECTED_HIGH" ? "SH" : "REF"} ${formatPrice(inv.referencePrice)}`
      : null;
  return {
    role,
    scenarioTypeLabel: formatScenarioTypeLabel(scenario.scenarioType),
    statusLabel: formatScenarioStatusLabel(scenario.status),
    htfTrend: scenario.timeframeContext.htfTrendContext,
    ltfTrend: scenario.timeframeContext.ltfTrendContext,
    observedEvidence: [...scenario.observedEvidence],
    requiredTransitions: scenario.requiredTransitions.map((t) => t.replace(/_/g, " ")),
    structuralInvalidationLabel: inv.status.replace(/_/g, " "),
    structuralInvalidationNote: inv.descriptiveNote,
    structuralReferencePivotIndex:
      inv.status === "SINGLE_REFERENCE" ? inv.pivotIndex : null,
    structuralReferenceLabel: refLabel,
    liquiditySummary: liqParts.length ? liqParts.join(" · ") : "No BSL/SSL candidates counted at LTF",
    liquidityInteractionFamilies: [...liq.observedInteractionFamilies],
    interpretation: scenario.interpretation,
  };
}

function presentScenarioInterpretationPanel(
  surface: MarketStructureDescriptiveConfluenceSurfaceContext
): MarketStructureUiScenarioInterpretationPanel {
  const ctx = buildMarketStructureScenarioInterpretationContext({ surface });
  const primary = ctx.primaryScenario ? presentScenarioCard("PRIMARY", ctx.primaryScenario) : null;
  const alternative = ctx.alternativeScenario
    ? presentScenarioCard("ALTERNATIVE", ctx.alternativeScenario)
    : null;
  const globalInterpretation =
    primary?.statusLabel === "WAITING FOR TRANSITION" && alternative
      ? "Current HTF/LTF relationship does not establish a directional execution condition. Scenario interpretation only."
      : "Descriptive scenario read-model at evaluation. No trading signal.";
  return {
    schemaVersion: ctx.schemaVersion,
    globalDisclaimer: SCENARIO_GLOBAL_DISCLAIMER,
    researchOnlyBanner: "RESEARCH ONLY · No trading signal · No prediction · No entry/exit",
    primary,
    alternative,
    globalInterpretation,
    limitations: [...ctx.limitations],
  };
}

export function formatUtcTimestamp(ms: number | null | undefined): string | null {
  if (ms == null || !Number.isFinite(ms) || ms <= 0) {
    return null;
  }
  return new Date(ms).toISOString().replace("T", " ").replace(".000Z", " UTC");
}

function formatPrice(value: number): string {
  if (!Number.isFinite(value)) {
    return "—";
  }
  return value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8,
  });
}

function structureEventRow(e: ClassifiedStructureEvent): MarketStructureUiCompactRow {
  return {
    id: e.eventId,
    summary: `${e.eventType} ${e.direction} ref@${formatPrice(e.referencePrice)} bar ${e.triggerBarIndex}`,
  };
}

function protectedRow(
  index: number,
  c: ProtectedLevelCandidate
): MarketStructureUiProtectedCandidateRow {
  return {
    index,
    price: formatPrice(c.price),
    pivotIndex: c.pivotIndex,
    statusAtE: c.statusAtE,
    type: c.type,
  };
}

function countAdvanced(
  events: readonly AdvancedLiquidityInteractionEvent[],
  type: AdvancedLiquidityInteractionEvent["eventType"]
): number {
  return events.filter((e) => e.eventType === type).length;
}

function lifecycleCounts(
  phases: readonly { phase: string }[]
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const p of phases) {
    counts[p.phase] = (counts[p.phase] ?? 0) + 1;
  }
  return Object.fromEntries(
    Object.entries(counts).sort(([a], [b]) => a.localeCompare(b))
  );
}

function mssRow(e: MarketStructureMssEvent): MarketStructureUiCompactRow {
  return {
    id: e.eventId,
    summary: `${e.mssDirection} ${e.primaryReferenceKind} @ ${formatPrice(e.referencePrice)} scope ${e.referenceScope} pivot ${e.referencePivotIndex} trigger ${e.triggerBarIndex}`,
  };
}

function sameTfRow(a: LiquidityStructureAssociation): MarketStructureUiCompactRow {
  return {
    id: a.associationId,
    summary: `${a.associationType} liq ${a.sourceLiquidityEventId} → struct ${a.targetStructureEventId}`,
  };
}

function orderingRow(r: CrossTfEventOrderingRelation): MarketStructureUiCompactRow {
  return {
    id: r.relationId,
    summary: `${r.htfEventFamily} / ${r.ltfEventFamily} · ${r.orderingRelation}`,
  };
}

function assoc9dRow(a: HtfLiquidityLtfStructureAssociation): MarketStructureUiCompactRow {
  return {
    id: a.associationId,
    summary: `${a.associationType} · ${a.orderingRelation} · ${a.htfLiquidityEventFamily}→${a.ltfStructureEventFamily}`,
  };
}

function assoc9eRow(a: MarketStructureMtfMssAssociation): MarketStructureUiCompactRow {
  return {
    id: a.associationId,
    summary: `${a.associationType} · ${a.orderingRelation} · ${a.htfEventFamily}→${a.ltfEventFamily}`,
  };
}

function presentTimeframeCard(
  surface: ConfluenceSurfaceTimeframeSurface
): MarketStructureUiTimeframeCard {
  const { structure, protected: prot, liquidity, events, mss, sameTfAssociations, researchMetadata } =
    surface;
  return {
    timeframeId: surface.timeframeId,
    trendContext: prot.trendContext,
    highStructure: [...structure.highStructure],
    lowStructure: [...structure.lowStructure],
    structurePairCount: structure.structurePairCount,
    zigzagSpineCount: structure.zigzagSpineCount,
    internalStructureCount: structure.internalStructureCount,
    externalStructureCount: structure.externalStructureCount,
    structureEvents: {
      bosCount: structure.bosEvents.length,
      chochCount: structure.chochEvents.length,
      bosRows: structure.bosEvents.map(structureEventRow),
      chochRows: structure.chochEvents.map(structureEventRow),
    },
    protectedHighs: prot.protectedHighs.map((c, i) => protectedRow(i + 1, c)),
    protectedLows: prot.protectedLows.map((c, i) => protectedRow(i + 1, c)),
    multipleProtectedHighs: prot.protectedHighs.length > 1,
    multipleProtectedLows: prot.protectedLows.length > 1,
    bslCount: liquidity.bslCandidates.length,
    sslCount: liquidity.sslCandidates.length,
    eqhCount: liquidity.equalHighObservations.length,
    eqlCount: liquidity.equalLowObservations.length,
    poolCount: liquidity.liquidityPools.length,
    wickTouchCount: events.wickTouches.length,
    sweepCount: countAdvanced(events.advancedEvents, "LIQUIDITY_SWEEP"),
    takenCount: countAdvanced(events.advancedEvents, "LIQUIDITY_TAKEN"),
    reclaimCount: countAdvanced(events.advancedEvents, "LIQUIDITY_RECLAIM"),
    lifecycleCounts: lifecycleCounts(events.lifecycleProjections),
    mssEventRows: mss.events.map(mssRow),
    mssCount: mss.events.length,
    sameTfAssociationCount: sameTfAssociations.liquidityStructureAssociations.length,
    sameTfAssociationRows: sameTfAssociations.liquidityStructureAssociations.map(sameTfRow),
    evaluationBarIndex: researchMetadata.evaluationBarIndex,
    evaluationTimestampUtc: formatUtcTimestamp(researchMetadata.evaluationTimestamp) ?? "—",
  };
}

function presentTimeframeTier1Card(
  card: MarketStructureUiTimeframeCard
): MarketStructureUiTimeframeTier1Card {
  return {
    timeframeId: card.timeframeId,
    trendContext: card.trendContext,
    highStructure: card.highStructure,
    lowStructure: card.lowStructure,
    structurePairCount: card.structurePairCount,
    bosCount: card.structureEvents.bosCount,
    chochCount: card.structureEvents.chochCount,
    protectedHighs: card.protectedHighs,
    protectedLows: card.protectedLows,
    multipleProtectedHighs: card.multipleProtectedHighs,
    multipleProtectedLows: card.multipleProtectedLows,
    bslCount: card.bslCount,
    sslCount: card.sslCount,
    eqhCount: card.eqhCount,
    eqlCount: card.eqlCount,
    poolCount: card.poolCount,
  };
}

function presentTimeframeTier2Card(
  card: MarketStructureUiTimeframeCard
): MarketStructureUiTimeframeTier2Card {
  return {
    timeframeId: card.timeframeId,
    zigzagSpineCount: card.zigzagSpineCount,
    internalStructureCount: card.internalStructureCount,
    externalStructureCount: card.externalStructureCount,
    structureEvents: card.structureEvents,
    wickTouchCount: card.wickTouchCount,
    sweepCount: card.sweepCount,
    takenCount: card.takenCount,
    reclaimCount: card.reclaimCount,
    lifecycleCounts: card.lifecycleCounts,
    mssPresentationNote: "MSS_RESEARCH_ONLY_NOT_SIGNAL",
    mssEventRows: card.mssEventRows,
    mssCount: card.mssCount,
    sameTfAssociationCount: card.sameTfAssociationCount,
    sameTfAssociationRows: card.sameTfAssociationRows,
    evaluationBarIndex: card.evaluationBarIndex,
    evaluationTimestampUtc: card.evaluationTimestampUtc,
  };
}

function presentMtfTier1(mtf: MarketStructureUiMtfSummary): MarketStructureUiMtfTier1Summary {
  return {
    htfTimeframeId: mtf.htfTimeframeId,
    ltfTimeframeId: mtf.ltfTimeframeId,
    htfSourceTrack: mtf.htfSourceTrack,
    structureAlignment: mtf.structureAlignment,
    liquiditySideAlignment: mtf.liquiditySideAlignment,
    liquidityLifecycleAlignment: mtf.liquidityLifecycleAlignment,
    ltfEvaluationTimestampUtc: mtf.ltfEvaluationTimestampUtc,
    htfEvaluationTimestampUtc: mtf.htfEvaluationTimestampUtc,
  };
}

function presentMtfTier2(mtf: MarketStructureUiMtfSummary): MarketStructureUiMtfTier2Summary {
  return {
    relationCount: mtf.relationCount,
    evaluationRelationCount: mtf.evaluationRelationCount,
    htfEventFamilyCounts: mtf.htfEventFamilyCounts,
    ltfEventFamilyCounts: mtf.ltfEventFamilyCounts,
    representativeRelationRows: mtf.representativeRelationRows,
    replayRelationRows: mtf.replayRelationRows,
    liquidityToStructureCount: mtf.liquidityToStructureCount,
    liquidityToStructureRows: mtf.liquidityToStructureRows,
    structureToMssCount: mtf.structureToMssCount,
    structureToMssRows: mtf.structureToMssRows,
    orderingPresentationNote: "TEMPORAL_ORDERING_ONLY",
    associationPresentationNote: "DESCRIPTIVE_ASSOCIATION_ONLY",
  };
}

function findSurface(
  ctx: MarketStructureDescriptiveConfluenceSurfaceContext,
  tf: string
): ConfluenceSurfaceTimeframeSurface | null {
  return ctx.timeframeSurfaces.find((s) => s.timeframeId === tf) ?? null;
}

function presentMtfSummary(
  ctx: MarketStructureDescriptiveConfluenceSurfaceContext,
  includeReplay: boolean
): MarketStructureUiMtfSummary | null {
  const panel = ctx.mtfPanel;
  if (!panel) {
    return null;
  }
  const ordering = panel.eventOrdering;
  return {
    htfTimeframeId: panel.htfTimeframeId,
    ltfTimeframeId: panel.ltfTimeframeId,
    htfSourceTrack: panel.htfSourceTrack,
    structureAlignment: panel.structureAlignment?.state ?? null,
    liquiditySideAlignment: panel.liquidityAlignment?.sideAlignment ?? null,
    liquidityLifecycleAlignment: panel.liquidityAlignment?.lifecycleAlignment ?? null,
    relationCount: ordering?.relationCount ?? 0,
    evaluationRelationCount: ordering?.evaluationRelationCount ?? 0,
    htfEventFamilyCounts: ordering?.htfEventFamilyCounts ?? {},
    ltfEventFamilyCounts: ordering?.ltfEventFamilyCounts ?? {},
    representativeRelationRows: (ordering?.representativeEvaluationRelations ?? []).map(orderingRow),
    replayRelationRows:
      includeReplay && ordering?.replayRelations
        ? ordering.replayRelations.map(orderingRow)
        : null,
    liquidityToStructureCount: panel.liquidityToStructureAssociations.length,
    liquidityToStructureRows: panel.liquidityToStructureAssociations.map(assoc9dRow),
    structureToMssCount: panel.structureToMssAssociations.length,
    structureToMssRows: panel.structureToMssAssociations.map(assoc9eRow),
    ltfEvaluationTimestampUtc: formatUtcTimestamp(
      panel.evaluationMetadata?.ltfEvaluationTimestamp
    ),
    htfEvaluationTimestampUtc: formatUtcTimestamp(
      panel.evaluationMetadata?.htfEvaluationTimestamp ?? null
    ),
  };
}

function collectDebugLines(
  ctx: MarketStructureDescriptiveConfluenceSurfaceContext
): string[] {
  const lines: string[] = [];
  for (const s of ctx.timeframeSurfaces) {
    lines.push(
      `${s.timeframeId} evalBar=${s.researchMetadata.evaluationBarIndex} evalTs=${s.researchMetadata.evaluationTimestamp}`
    );
  }
  if (ctx.mtfPanel?.evaluationMetadata) {
    const m = ctx.mtfPanel.evaluationMetadata;
    lines.push(`MTF horizonBars=${m.horizonBars}`);
  }
  for (const a of ctx.mtfPanel?.liquidityToStructureAssociations ?? []) {
    lines.push(
      `9D ${a.associationId} knownAt=${a.knownAtTimestamp} visibleAtEval=${a.visibleAtEvaluation}`
    );
  }
  for (const a of ctx.mtfPanel?.structureToMssAssociations ?? []) {
    lines.push(
      `9E ${a.associationId} knownAt=${a.knownAtTimestamp} visibleAtEval=${a.visibleAtEvaluation}`
    );
  }
  for (const s of ctx.timeframeSurfaces) {
    for (const e of s.mss.events) {
      lines.push(`MSS ${e.eventId} knownAtBar=${e.knownAtBarIndex} trigger=${e.triggerBarIndex}`);
    }
  }
  return lines.sort((a, b) => a.localeCompare(b));
}

/**
 * Pure presenter: MSL-9F DTO → research UI view-model (no MSL builders).
 */
export function presentMarketStructureUiViewModel(
  input: PresentMarketStructureUiInput
): MarketStructureUiViewModel {
  const includeReplay = input.includeReplayRelations === true;
  const demoMsg =
    input.loadStatus === "demo_unavailable"
      ? input.demoUnavailableMessage ?? DEMO_UNAVAILABLE_DEFAULT
      : null;

  if (input.loadStatus !== "ready" || !input.surface) {
    const vm: MarketStructureUiViewModel = {
      loadStatus: input.loadStatus,
      symbol: input.symbol,
      dataMode: input.dataMode,
      demoUnavailableMessage: demoMsg,
      errorMessage: input.errorMessage ?? null,
      researchFlags: [],
      limitations: [],
      presentationTaxonomy: null,
      evaluationLtfUtc: null,
      evaluationHtfUtc: null,
      fifteenMStatus: "NOT_ESTABLISHED",
      timeframeCards: { fourH: null, oneH: null },
      mtfSummary: null,
      tier1: null,
      tier2: null,
      scenarioInterpretation: null,
      scenarioTimeline: null,
      marketLocation: null,
      structureDecisionContext: null,
      contextTransition: null,
      tradePlanningContext: null,
      structuralReviewContext: null,
      structuralAlertCandidateContext: null,
      structuralNotificationContext: null,
      tradeDecisionReadinessContext: null,
      education: null,
      educationalStructuralChartAnnotation: null,
      educationalStructuralLevelOverlay: null,
      educationalElliottFibonacciContext: null,
      unresolved: [],
      debugDetailLines: [],
      forbiddenTokenScan: { ok: true },
    };
    const json = JSON.stringify(vm);
    assertNoForbiddenTradingTokens(json);
    return vm;
  }

  const ctx = input.surface;
  const fourH = findSurface(ctx, "4H");
  const oneH = findSurface(ctx, "1H");
  const mtf = presentMtfSummary(ctx, includeReplay);

  const unresolved = [...ctx.unresolved]
    .map((u) => ({
      sourceContext: u.sourceContext,
      code: u.code,
      message: u.message,
    }))
    .sort((a, b) => {
      if (a.sourceContext !== b.sourceContext) {
        return a.sourceContext.localeCompare(b.sourceContext);
      }
      if (a.code !== b.code) {
        return a.code.localeCompare(b.code);
      }
      return a.message.localeCompare(b.message);
    });

  const fourHCard = fourH ? presentTimeframeCard(fourH) : null;
  const oneHCard = oneH ? presentTimeframeCard(oneH) : null;
  const debugDetailLines = collectDebugLines(ctx);
  const taxonomy = ctx.presentationTaxonomy;

  const scenarioInterpretation = presentScenarioInterpretationPanel(ctx);
  const scenarioTimelineReadModel = buildScenarioTimelineReadModel({
    snapshots: input.scenarioTimelineSnapshots ?? [],
  });
  const scenarioTimeline = presentScenarioTimelinePanel(scenarioTimelineReadModel);
  const scenarioCtx = buildMarketStructureScenarioInterpretationContext({ surface: ctx });
  const marketLocationCtx =
    input.evaluationPrice != null && Number.isFinite(input.evaluationPrice)
      ? buildMarketStructureMarketLocationContext({
          scenarioInterpretation: scenarioCtx,
          structureSurface: ctx,
          evaluationPrice: input.evaluationPrice,
          chartOverlaySource: input.chartOverlaySource ?? null,
        })
      : null;
  const marketLocation = presentMarketLocationPanel(marketLocationCtx);
  const previousDecisionContext =
    input.previousDecisionContext ?? lastDecisionContextBySymbol.get(input.symbol) ?? null;
  const decisionContextModel = buildMarketStructureDecisionContext({
    scenarioInterpretation: scenarioCtx,
    scenarioTimeline: scenarioTimelineReadModel,
    marketLocation: marketLocationCtx,
    structureSurface: ctx,
  });
  const structureDecisionContext = presentDecisionContextPanel(decisionContextModel);
  const contextTransitionModel = buildMarketStructureContextTransition({
    previousDecisionContext,
    currentDecisionContext: decisionContextModel,
    previousTimelineSnapshot: scenarioTimelineReadModel.previous,
    currentTimelineSnapshot: scenarioTimelineReadModel.current,
    scenarioInterpretation: scenarioCtx,
  });
  const contextTransition = presentContextTransitionPanel(contextTransitionModel);
  const tradePlanningModel = buildMarketStructureTradePlanningContext({
    decisionContext: decisionContextModel,
    contextTransition: contextTransitionModel,
    scenarioInterpretation: scenarioCtx,
    marketLocation: marketLocationCtx,
    structureSurface: ctx,
    evaluationPrice: input.evaluationPrice ?? null,
  });
  const tradePlanningContext = presentTradePlanningContextPanel(tradePlanningModel);
  const previousContextTransition = lastContextTransitionBySymbol.get(input.symbol) ?? null;
  const previousTradePlanning = lastTradePlanningBySymbol.get(input.symbol) ?? null;
  const structuralReviewModel = buildMarketStructureStructuralReviewContext({
    previousDecisionContext,
    currentDecisionContext: decisionContextModel,
    previousContextTransition,
    currentContextTransition: contextTransitionModel,
    previousTradePlanningContext: previousTradePlanning,
    currentTradePlanningContext: tradePlanningModel,
    previousTimelineSnapshot: scenarioTimelineReadModel.previous,
    currentTimelineSnapshot: scenarioTimelineReadModel.current,
    scenarioInterpretation: scenarioCtx,
    evaluationPrice: input.evaluationPrice ?? null,
  });
  const structuralReviewContext = presentStructuralReviewContextPanel(structuralReviewModel);
  const previousStructuralReview = lastStructuralReviewBySymbol.get(input.symbol) ?? null;
  const structuralAlertCandidateModel = buildMarketStructureStructuralAlertCandidateContext({
    currentReviewContext: structuralReviewModel,
    previousReviewContext: previousStructuralReview,
    currentDecisionContext: decisionContextModel,
    previousDecisionContext,
    currentContextTransition: contextTransitionModel,
    previousContextTransition,
    currentTradePlanningContext: tradePlanningModel,
    previousTradePlanningContext: previousTradePlanning,
    currentTimelineSnapshot: scenarioTimelineReadModel.current,
    previousTimelineSnapshot: scenarioTimelineReadModel.previous,
    evaluationPrice: input.evaluationPrice ?? null,
    symbol: input.symbol,
    previousAlertFingerprint: lastAlertFingerprintBySymbol.get(input.symbol) ?? null,
  });
  const structuralAlertCandidateContext = presentStructuralAlertCandidateContextPanel(
    structuralAlertCandidateModel
  );
  if (structuralAlertCandidateModel.deduplication.fingerprint) {
    lastAlertFingerprintBySymbol.set(
      input.symbol,
      structuralAlertCandidateModel.deduplication.fingerprint
    );
  }
  const structuralNotificationModel = buildMarketStructureStructuralNotificationContext({
    alertCandidate: structuralAlertCandidateModel,
    previousNotificationContext: lastNotificationBySymbol.get(input.symbol) ?? null,
    notificationHistory: notificationHistoryBySymbol.get(input.symbol) ?? [],
    symbol: input.symbol,
    channel: "TELEGRAM",
  });
  const structuralNotificationContext = presentStructuralNotificationContextPanel(
    structuralNotificationModel
  );
  lastNotificationBySymbol.set(input.symbol, structuralNotificationModel);
  lastStructuralReviewBySymbol.set(input.symbol, structuralReviewModel);
  lastDecisionContextBySymbol.set(input.symbol, decisionContextModel);
  lastContextTransitionBySymbol.set(input.symbol, contextTransitionModel);
  lastTradePlanningBySymbol.set(input.symbol, tradePlanningModel);

  const evalBar = input.evaluationBarIndex ?? oneH?.evaluationBarIndex ?? 0;
  const evalTs =
    findSurface(ctx, "1H")?.researchMetadata.evaluationTimestamp ??
    (oneH?.evaluationTimestampUtc
      ? Date.parse(`${oneH.evaluationTimestampUtc.replace(" UTC", "")}Z`)
      : null);
  const educationalOhlcvWindow =
    input.ltfCandles?.length && Number.isInteger(evalBar)
      ? buildMarketStructureEducationalOhlcvWindow({
          candles: input.ltfCandles,
          evaluationBarIndex: evalBar,
          symbol: input.symbol,
          timeframeId: "1H",
        })
      : null;
  const educationalOverlayInput = {
    symbol: input.symbol,
    evaluationBarIndex: evalBar,
    evaluationPrice: input.evaluationPrice ?? null,
    evaluationTime: Number.isFinite(evalTs) ? evalTs : null,
    chartTimeframeId: "1H",
    htfTimeframeId: "4H",
    ltfTimeframeId: "1H",
    structureSurface: ctx,
    chartOverlaySource: input.chartOverlaySource ?? null,
    scenarioInterpretation: scenarioCtx,
    scenarioTimeline: scenarioTimelineReadModel,
    marketLocation: marketLocationCtx,
    decisionContext: decisionContextModel,
    contextTransition: contextTransitionModel,
    tradePlanning: tradePlanningModel,
    structuralReview: structuralReviewModel,
    structuralAlertCandidate: structuralAlertCandidateModel,
    structuralNotification: structuralNotificationModel,
    educationalOhlcvWindow,
  };
  const educationalStructuralChartAnnotation =
    buildMarketStructureEducationalStructuralChartAnnotation(educationalOverlayInput);
  const educationalStructuralLevelOverlay =
    buildMarketStructureEducationalStructuralLevelOverlay(educationalOverlayInput);
  const educationalElliottFibonacciContext = buildMarketStructureEducationalElliottFibonacciContext({
    ...educationalOverlayInput,
    educationalStructuralChartAnnotation,
    educationalStructuralLevelOverlay,
  });

  const tradeDecisionReadinessModel = buildMarketStructureTradeDecisionReadinessContext({
    symbol: input.symbol,
    evaluationBarIndex: evalBar,
    evaluationPrice: input.evaluationPrice ?? null,
    decisionContext: decisionContextModel,
    contextTransition: contextTransitionModel,
    tradePlanningContext: tradePlanningModel,
    structuralReviewContext: structuralReviewModel,
    structuralAlertCandidateContext: structuralAlertCandidateModel,
    structuralNotificationContext: structuralNotificationModel,
    scenarioInterpretation: scenarioCtx,
    scenarioTimeline: scenarioTimelineReadModel,
    marketLocation: marketLocationCtx,
    structureSurface: ctx,
    educationalOhlcvWindow,
    educationalStructuralChartAnnotation,
    educationalStructuralLevelOverlay,
    educationalElliottFibonacciContext,
  });
  const tradeDecisionReadinessContext = presentTradeDecisionReadinessContextPanel(
    tradeDecisionReadinessModel
  );

  const tier1: MarketStructureUiTier1Presentation = {
    timeframeCards: {
      fourH: fourHCard ? presentTimeframeTier1Card(fourHCard) : null,
      oneH: oneHCard ? presentTimeframeTier1Card(oneHCard) : null,
    },
    mtfSummary: mtf ? presentMtfTier1(mtf) : null,
    scenarioInterpretation,
    scenarioTimeline,
    marketLocation,
    structureDecisionContext,
    contextTransition,
    tradePlanningContext,
    structuralReviewContext,
    structuralAlertCandidateContext,
    structuralNotificationContext,
    tradeDecisionReadinessContext,
    coreLimitations: [...taxonomy.coreLimitations],
    coreResearchDisclaimer: CORE_RESEARCH_DISCLAIMER,
    unresolved,
    nativeHtfResearchPresentation: ctx.nativeHtfResearchPresentation,
    confluencePresentationStatus: ctx.confluencePresentationStatus,
  };

  const tier2: MarketStructureUiTier2Presentation = {
    timeframeCards: {
      fourH: fourHCard ? presentTimeframeTier2Card(fourHCard) : null,
      oneH: oneHCard ? presentTimeframeTier2Card(oneHCard) : null,
    },
    mtfSummary: mtf ? presentMtfTier2(mtf) : null,
    researchPresentationFlags: [...taxonomy.researchPresentationFlags],
    technicalLimitations: [...taxonomy.technicalLimitations],
    limitations: [...ctx.limitations],
    debugDetailLines,
  };

  const vm: MarketStructureUiViewModel = {
    loadStatus: "ready",
    symbol: input.symbol,
    dataMode: input.dataMode,
    demoUnavailableMessage: null,
    errorMessage: null,
    researchFlags: [...ctx.researchFlags],
    limitations: [...ctx.limitations],
    presentationTaxonomy: taxonomy,
    evaluationLtfUtc: mtf?.ltfEvaluationTimestampUtc ?? oneH?.evaluationTimestampUtc ?? null,
    evaluationHtfUtc: mtf?.htfEvaluationTimestampUtc ?? fourH?.evaluationTimestampUtc ?? null,
    fifteenMStatus: "NOT_ESTABLISHED",
    timeframeCards: {
      fourH: fourHCard,
      oneH: oneHCard,
    },
    mtfSummary: mtf,
    tier1,
    tier2,
    scenarioInterpretation,
    scenarioTimeline,
    marketLocation,
    structureDecisionContext,
    contextTransition,
    tradePlanningContext,
    structuralReviewContext,
    structuralAlertCandidateContext,
    structuralNotificationContext,
    tradeDecisionReadinessContext,
    education: null,
    educationalStructuralChartAnnotation,
    educationalStructuralLevelOverlay,
    educationalElliottFibonacciContext,
    unresolved,
    debugDetailLines,
    forbiddenTokenScan: { ok: true },
  };

  const json = JSON.stringify(vm);
  assertNoForbiddenTradingTokens(json);
  return vm;
}

export function attachEducationPanelToViewModel(
  vm: MarketStructureUiViewModel,
  education: import("./market-structure-ui-education-types").MarketStructureUiEducationPanel | null
): MarketStructureUiViewModel {
  return { ...vm, education };
}
