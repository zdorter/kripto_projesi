import { normalizeTimeframeId } from "./market-structure-bar-timestamp";
import type {
  BuildMarketStructureEducationalStructuralChartAnnotationInput,
  EducationalImportantLevelsSection,
  EducationalStructuralChartAnnotationItem,
  EducationalStructureEventsSection,
  MarketStructureEducationalStructuralChartAnnotation,
} from "./market-structure-educational-structural-chart-annotation-types";
import {
  MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_CHART_ANNOTATION_RULE_ID,
  MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_CHART_ANNOTATION_SCHEMA_VERSION,
} from "./market-structure-educational-structural-chart-annotation-types";
import {
  assertNoForbiddenEducationalStructuralChartAnnotationKeys,
  assertNoForbiddenEducationalStructuralChartAnnotationTokens,
} from "./market-structure-educational-structural-chart-annotation-forbidden";
import type { ConfluenceSurfaceTimeframeSurface } from "./market-structure-descriptive-confluence-surface-types";
import type { ClassifiedStructureEvent } from "./market-structure-break-types";

const RESEARCH_FLAGS = [
  "EDUCATIONAL_CHART_ANNOTATION",
  "RESEARCH_ONLY",
  "NO_TRADING_SIGNAL",
  "NO_PREDICTION",
  "NO_AUTOMATED_TRADE",
] as const;

const WHAT_IF_NOTES_TR = [
  "Önemli SH seviyesine yalnızca wick gelirse tek başına yapısal kırılım kabul edilmez (MSL wick/close kuralları).",
  "SH üzerinde close oluşursa mevcut MSL break kuralları kontrol edilir.",
  "Yapısal kırılım doğrulanırsa sonraki geri çekilme ve HL/LH yapısı izlenir.",
  "Mevcut HL bozulursa yapı yeniden değerlendirilir.",
  "HTF ve LTF farklılaşırsa MTF context yeniden değerlendirilir.",
] as const;

function findTfSurface(
  surface: BuildMarketStructureEducationalStructuralChartAnnotationInput["structureSurface"],
  tf: string
): ConfluenceSurfaceTimeframeSurface | null {
  if (!surface) {
    return null;
  }
  const id = normalizeTimeframeId(tf);
  return surface.timeframeSurfaces.find((s) => normalizeTimeframeId(s.timeframeId) === id) ?? null;
}

function filterEventsAtOrBeforeE(
  events: readonly ClassifiedStructureEvent[],
  E: number
): ClassifiedStructureEvent[] {
  return events.filter((e) => e.triggerBarIndex <= E && e.knownAtBarIndex <= E);
}

function buildStructureEvents(
  ltf: ConfluenceSurfaceTimeframeSurface | null,
  chartTf: string,
  E: number,
  overlaySpine: readonly {
    pivotIndex: number;
    price: number;
    swingType: string;
    structureLabel: string;
  }[]
): EducationalStructureEventsSection {
  const spine = overlaySpine.filter((p) => p.pivotIndex <= E);
  const highs = spine
    .filter((p) => p.swingType === "HIGH")
    .map((p) => ({
      barIndex: p.pivotIndex,
      price: p.price,
      label: p.structureLabel !== "UNKNOWN" ? p.structureLabel : null,
    }))
    .sort((a, b) => b.barIndex - a.barIndex);
  const lows = spine
    .filter((p) => p.swingType === "LOW")
    .map((p) => ({
      barIndex: p.pivotIndex,
      price: p.price,
      label: p.structureLabel !== "UNKNOWN" ? p.structureLabel : null,
    }))
    .sort((a, b) => b.barIndex - a.barIndex);

  const structure = ltf?.structure;
  const bos = structure
    ? filterEventsAtOrBeforeE(structure.bosEvents, E).slice(-3).map((e) => ({
        barIndex: e.triggerBarIndex,
        price: e.referencePrice,
        direction: e.direction,
        eventId: e.eventId,
      }))
    : [];
  const choch = structure
    ? filterEventsAtOrBeforeE(structure.chochEvents, E).slice(-3).map((e) => ({
        barIndex: e.triggerBarIndex,
        price: e.referencePrice,
        direction: e.direction,
        eventId: e.eventId,
      }))
    : [];

  const classifications: string[] = [];
  if (structure) {
    const hs = structure.highStructure.slice(-4);
    const ls = structure.lowStructure.slice(-4);
    classifications.push(...hs, ...ls);
  }

  return {
    recentSH: highs.slice(0, 5),
    recentSL: lows.slice(0, 5),
    structureClassifications: [...new Set(classifications)],
    recentBos: bos,
    recentChoch: choch,
  };
}

function protectedStatusSummary(
  candidates: readonly { statusAtE: string }[],
  unresolvedCount: number
): string {
  if (unresolvedCount > 0 || candidates.length > 1) {
    return "AMBIGUOUS";
  }
  if (candidates.length === 1) {
    return candidates[0]!.statusAtE;
  }
  return "NONE";
}

function buildImportantLevels(
  ltf: ConfluenceSurfaceTimeframeSurface | null,
  events: EducationalStructureEventsSection
): EducationalImportantLevelsSection {
  const ph = ltf?.protected.protectedHighs ?? [];
  const pl = ltf?.protected.protectedLows ?? [];
  const unres = ltf?.protected.unresolved ?? [];
  const phStatus = protectedStatusSummary(ph, unres.length);
  const plStatus = protectedStatusSummary(pl, unres.length);

  const latestSh = events.recentSH[0] ?? null;
  const latestSl = events.recentSL[0] ?? null;

  return {
    confirmedSH: latestSh
      ? { barIndex: latestSh.barIndex, price: latestSh.price, label: latestSh.label }
      : null,
    confirmedSL: latestSl
      ? { barIndex: latestSl.barIndex, price: latestSl.price, label: latestSl.label }
      : null,
    protectedHigh:
      ph.length === 1
        ? { price: ph[0]!.price, status: ph[0]!.statusAtE, candidateCount: 1 }
        : ph.length > 1
          ? { price: ph[0]!.price, status: "AMBIGUOUS", candidateCount: ph.length }
          : null,
    protectedLow:
      pl.length === 1
        ? { price: pl[0]!.price, status: pl[0]!.statusAtE, candidateCount: 1 }
        : pl.length > 1
          ? { price: pl[0]!.price, status: "AMBIGUOUS", candidateCount: pl.length }
          : null,
    protectedHighStatus: phStatus,
    protectedLowStatus: plStatus,
    protectedHighCandidates: ph.map((c) => ({
      barIndex: c.pivotIndex,
      price: c.price,
      status: c.statusAtE,
    })),
    protectedLowCandidates: pl.map((c) => ({
      barIndex: c.pivotIndex,
      price: c.price,
      status: c.statusAtE,
    })),
    candidateCounts: {
      protectedHigh: ph.length,
      protectedLow: pl.length,
      bsl: ltf?.liquidity.bslCandidates.length ?? 0,
      ssl: ltf?.liquidity.sslCandidates.length ?? 0,
    },
  };
}

function pushAnnotation(
  list: EducationalStructuralChartAnnotationItem[],
  item: EducationalStructuralChartAnnotationItem
): void {
  list.push(item);
}

function sortAnnotations(
  items: EducationalStructuralChartAnnotationItem[]
): EducationalStructuralChartAnnotationItem[] {
  return [...items].sort((a, b) => {
    if (a.priority !== b.priority) {
      return a.priority - b.priority;
    }
    const ba = a.barIndex ?? -1;
    const bb = b.barIndex ?? -1;
    if (ba !== bb) {
      return ba - bb;
    }
    return a.id.localeCompare(b.id);
  });
}

export function buildMarketStructureEducationalStructuralChartAnnotation(
  input: BuildMarketStructureEducationalStructuralChartAnnotationInput
): MarketStructureEducationalStructuralChartAnnotation {
  const E = input.evaluationBarIndex;
  const chartTf = normalizeTimeframeId(input.chartTimeframeId ?? "1H");
  const ltfTf = normalizeTimeframeId(input.ltfTimeframeId ?? "1H");
  const htfTf = normalizeTimeframeId(input.htfTimeframeId ?? "4H");
  const ltfSurface = findTfSurface(input.structureSurface, ltfTf);
  const slice = input.chartOverlaySource?.timeframes[chartTf];
  const spine =
    slice?.externalSpine.map((p) => ({
      pivotIndex: p.pivotIndex,
      price: p.price,
      swingType: p.swingType,
      structureLabel: p.structureLabel,
    })) ?? [];

  const ms = input.decisionContext?.marketState;
  const structureEvents = buildStructureEvents(ltfSurface, chartTf, E, spine);
  const importantLevels = buildImportantLevels(ltfSurface, structureEvents);

  const loc = input.decisionContext?.marketLocationSection;
  const transition = input.contextTransition;
  const review = input.structuralReview;
  const alert = input.structuralAlertCandidate;
  const timelineEntry =
    input.scenarioTimeline?.entries[input.scenarioTimeline.entries.length - 1] ?? null;
  const timelineDiff = timelineEntry?.diffFromPrevious ?? null;

  const annotations: EducationalStructuralChartAnnotationItem[] = [];
  const limitations = [
    "Educational chart annotations are descriptive only. Colors are not trade signals.",
  ];
  const unresolved: string[] = [];

  if (chartTf !== "1H") {
    unresolved.push("Educational structural chart annotations target 1H chart timeframe.");
  }

  if (input.evaluationPrice != null && Number.isFinite(input.evaluationPrice)) {
    pushAnnotation(annotations, {
      id: "current-price",
      type: "CURRENT_PRICE",
      category: "META",
      priority: 1,
      barIndex: E,
      price: input.evaluationPrice,
      price2: null,
      title: "MEVCUT FİYAT",
      text: `Mevcut fiyat (evaluation close): ${input.evaluationPrice}`,
      shortText: String(input.evaluationPrice),
      side: "RIGHT",
      visible: true,
      source: "evaluationPrice",
      sourceCode: null,
      semanticColor: "EDUCATIONAL_META",
    });
  }

  if (importantLevels.confirmedSH) {
    const sh = importantLevels.confirmedSH;
    pushAnnotation(annotations, {
      id: `sh-${sh.barIndex}`,
      type: "IMPORTANT_HIGH",
      category: "STRUCTURE",
      priority: 10,
      barIndex: sh.barIndex,
      price: sh.price,
      price2: null,
      title: "Önemli SH",
      text: sh.label ? `Önemli SH · ${sh.label}` : "Önemli yapı tepesi (SH)",
      shortText: `SH ${sh.price}`,
      side: "CHART",
      visible: true,
      source: "chartOverlaySpine",
      sourceCode: sh.label,
      semanticColor: "STRUCTURAL_REFERENCE",
    });
  }

  if (importantLevels.confirmedSL) {
    const sl = importantLevels.confirmedSL;
    pushAnnotation(annotations, {
      id: `sl-${sl.barIndex}`,
      type: "IMPORTANT_LOW",
      category: "STRUCTURE",
      priority: 10,
      barIndex: sl.barIndex,
      price: sl.price,
      price2: null,
      title: "Önemli SL",
      text: sl.label ? `Önemli SL · ${sl.label}` : "Önemli yapı dibi (SL)",
      shortText: `SL ${sl.price}`,
      side: "CHART",
      visible: true,
      source: "chartOverlaySpine",
      sourceCode: sl.label,
      semanticColor: "STRUCTURAL_REFERENCE",
    });
  }

  if (importantLevels.protectedHighStatus === "AMBIGUOUS") {
    pushAnnotation(annotations, {
      id: "protected-high-ambiguous",
      type: "PROTECTED_HIGH",
      category: "WATCH",
      priority: 15,
      barIndex: null,
      price: importantLevels.protectedHigh?.price ?? null,
      price2: null,
      title: "Protected High — belirsiz",
      text: `Protected High: AMBIGUOUS (${importantLevels.protectedHighCandidates.length} aday)`,
      shortText: "PH ?",
      side: "PANEL",
      visible: true,
      source: "MSL-9F protected",
      sourceCode: "AMBIGUOUS",
      semanticColor: "WATCH",
    });
  } else if (importantLevels.protectedHigh) {
    pushAnnotation(annotations, {
      id: "protected-high",
      type: "PROTECTED_HIGH",
      category: "STRUCTURE",
      priority: 16,
      barIndex: importantLevels.protectedHighCandidates[0]?.barIndex ?? null,
      price: importantLevels.protectedHigh.price,
      price2: null,
      title: "Protected High",
      text: `Protected High referansı (${importantLevels.protectedHigh.status})`,
      shortText: `PH ${importantLevels.protectedHigh.price}`,
      side: "CHART",
      visible: true,
      source: "MSL-9F protected",
      sourceCode: importantLevels.protectedHigh.status,
      semanticColor: "STRUCTURAL_REFERENCE",
    });
  }

  if (importantLevels.protectedLowStatus === "AMBIGUOUS") {
    pushAnnotation(annotations, {
      id: "protected-low-ambiguous",
      type: "PROTECTED_LOW",
      category: "WATCH",
      priority: 15,
      barIndex: null,
      price: importantLevels.protectedLow?.price ?? null,
      price2: null,
      title: "Protected Low — belirsiz",
      text: `Protected Low: AMBIGUOUS (${importantLevels.protectedLowCandidates.length} aday)`,
      shortText: "PL ?",
      side: "PANEL",
      visible: true,
      source: "MSL-9F protected",
      sourceCode: "AMBIGUOUS",
      semanticColor: "WATCH",
    });
  } else if (importantLevels.protectedLow) {
    pushAnnotation(annotations, {
      id: "protected-low",
      type: "PROTECTED_LOW",
      category: "STRUCTURE",
      priority: 16,
      barIndex: importantLevels.protectedLowCandidates[0]?.barIndex ?? null,
      price: importantLevels.protectedLow.price,
      price2: null,
      title: "Protected Low",
      text: `Protected Low referansı (${importantLevels.protectedLow.status})`,
      shortText: `PL ${importantLevels.protectedLow.price}`,
      side: "CHART",
      visible: true,
      source: "MSL-9F protected",
      sourceCode: importantLevels.protectedLow.status,
      semanticColor: "STRUCTURAL_REFERENCE",
    });
  }

  for (const bos of structureEvents.recentBos) {
    pushAnnotation(annotations, {
      id: `bos-${bos.eventId}`,
      type: "BOS_REFERENCE",
      category: "STRUCTURE",
      priority: 20,
      barIndex: bos.barIndex,
      price: bos.price,
      price2: null,
      title: bos.direction === "UP" ? "BOS UP" : "BOS DOWN",
      text: `BOS ${bos.direction} (yapısal referans)`,
      shortText: `BOS ${bos.direction}`,
      side: "CHART",
      visible: true,
      source: "MSL-9F bosEvents",
      sourceCode: bos.direction,
      semanticColor: bos.direction === "UP" ? "BULLISH_CONTEXT" : "BEARISH_CONTEXT",
    });
  }

  for (const ch of structureEvents.recentChoch) {
    pushAnnotation(annotations, {
      id: `choch-${ch.eventId}`,
      type: "CHOCH_REFERENCE",
      category: "STRUCTURE",
      priority: 21,
      barIndex: ch.barIndex,
      price: ch.price,
      price2: null,
      title: ch.direction === "UP" ? "CHoCH UP" : "CHoCH DOWN",
      text: `CHoCH ${ch.direction} (karşı yapı referansı)`,
      shortText: `CHoCH ${ch.direction}`,
      side: "CHART",
      visible: true,
      source: "MSL-9F chochEvents",
      sourceCode: ch.direction,
      semanticColor: "WATCH",
    });
  }

  if (ms?.htfTrend) {
    pushAnnotation(annotations, {
      id: "htf-context",
      type: "HTF_CONTEXT",
      category: "HTF_LTF",
      priority: 30,
      barIndex: null,
      price: null,
      price2: null,
      title: `HTF ${htfTf}`,
      text: `HTF trend: ${ms.htfTrend.replace(/_/g, " ")}`,
      shortText: ms.htfTrend,
      side: "PANEL",
      visible: true,
      source: "MSL-19 decisionContext",
      sourceCode: ms.htfTrend,
      semanticColor:
        ms.htfTrend === "BULLISH"
          ? "BULLISH_CONTEXT"
          : ms.htfTrend === "BEARISH"
            ? "BEARISH_CONTEXT"
            : "NEUTRAL",
    });
  }

  if (ms?.ltfTrend) {
    pushAnnotation(annotations, {
      id: "ltf-context",
      type: "LTF_CONTEXT",
      category: "HTF_LTF",
      priority: 31,
      barIndex: null,
      price: null,
      price2: null,
      title: `LTF ${ltfTf}`,
      text: `LTF trend: ${ms.ltfTrend.replace(/_/g, " ")}`,
      shortText: ms.ltfTrend,
      side: "PANEL",
      visible: true,
      source: "MSL-19 decisionContext",
      sourceCode: ms.ltfTrend,
      semanticColor:
        ms.ltfTrend === "BULLISH"
          ? "BULLISH_CONTEXT"
          : ms.ltfTrend === "BEARISH"
            ? "BEARISH_CONTEXT"
            : "NEUTRAL",
    });
  }

  if (loc?.availability === "ACTIVE") {
    pushAnnotation(annotations, {
      id: "location-note",
      type: "LOCATION_NOTE",
      category: "LOCATION",
      priority: 40,
      barIndex: null,
      price: null,
      price2: null,
      title: "Market Location",
      text: `HTF: ${loc.htfClassification ?? "—"} · LTF: ${loc.ltfClassification ?? "—"}`,
      shortText: loc.locationComparison ?? "—",
      side: "PANEL",
      visible: true,
      source: "MSL-18 marketLocation",
      sourceCode: loc.locationComparison,
      semanticColor: loc.locationComparison === "DIFFERENT" ? "WATCH" : "NEUTRAL",
    });
  }

  if (transition?.state) {
    pushAnnotation(annotations, {
      id: "transition-note",
      type: "TRANSITION_NOTE",
      category: "WATCH",
      priority: 50,
      barIndex: E,
      price: null,
      price2: null,
      title: "Transition",
      text: transition.state.replace(/_/g, " "),
      shortText: transition.state,
      side: "PANEL",
      visible: true,
      source: "MSL-20 contextTransition",
      sourceCode: transition.state,
      semanticColor: transition.state.includes("COUNTER")
        ? "BEARISH_CONTEXT"
        : transition.state.includes("SUPPORTING")
          ? "BULLISH_CONTEXT"
          : "NEUTRAL",
    });
  }

  if (review?.reviewEvent.state) {
    const required = review.reviewEvent.required;
    pushAnnotation(annotations, {
      id: "review-note",
      type: "REVIEW_NOTE",
      category: "REVIEW",
      priority: 60,
      barIndex: E,
      price: null,
      price2: null,
      title: required ? "Review gerekli" : "Review",
      text: review.reviewEvent.state.replace(/_/g, " "),
      shortText: review.reviewEvent.state,
      side: "PANEL",
      visible: true,
      source: "MSL-22 structuralReview",
      sourceCode: review.reviewEvent.state,
      semanticColor: required ? "WATCH" : "NEUTRAL",
    });
  }

  if (alert?.alertCandidate.state) {
    pushAnnotation(annotations, {
      id: "alert-note",
      type: "WATCH_NOTE",
      category: "REVIEW",
      priority: 70,
      barIndex: E,
      price: null,
      price2: null,
      title: "Alert candidate",
      text: `${alert.alertCandidate.state.replace(/_/g, " ")} · ${alert.alertCandidate.priority}`,
      shortText: alert.alertCandidate.state,
      side: "PANEL",
      visible: true,
      source: "MSL-23 alertCandidate",
      sourceCode: alert.alertCandidate.state,
      semanticColor: "WATCH",
    });
  }

  if (input.scenarioInterpretation?.primaryScenario) {
    const p = input.scenarioInterpretation.primaryScenario;
    pushAnnotation(annotations, {
      id: "scenario-primary",
      type: "SCENARIO_NOTE",
      category: "SCENARIOS",
      priority: 80,
      barIndex: null,
      price: null,
      price2: null,
      title: "PRIMARY (descriptive)",
      text: `${p.scenarioType.replace(/_/g, " ")} · ${p.status.replace(/_/g, " ")}`,
      shortText: p.scenarioType,
      side: "PANEL",
      visible: true,
      source: "MSL-16 scenarioInterpretation",
      sourceCode: p.scenarioType,
      semanticColor: "NEUTRAL",
    });
  }

  const window = input.educationalOhlcvWindow;
  if (window && window.candles.length) {
    for (const row of window.candles) {
      if (row.structurePointType) {
        const candle = row;
        const wickNote =
          candle.structurePointType === "SH"
            ? `Wick High: ${candle.wickHigh} · Close: ${candle.close}`
            : `Wick Low: ${candle.wickLow} · Close: ${candle.close}`;
        pushAnnotation(annotations, {
          id: `candle-sp-${row.candleIndex}`,
          type: "STRUCTURE_POINT",
          category: "STRUCTURE",
          priority: 25,
          barIndex: row.candleIndex,
          price: row.structurePointType === "SH" ? row.wickHigh : row.wickLow,
          price2: row.close,
          title: `${row.candleIndex} ${row.structurePointType}`,
          text: wickNote,
          shortText: `${row.structurePointType} @ ${row.candleIndex}`,
          side: "CHART",
          visible: row.candleIndex >= (window.evaluationBarIndex - 50),
          source: "MSL-25 educationalOHLCVWindow",
          sourceCode: row.structurePointType,
          semanticColor: "STRUCTURAL_REFERENCE",
        });
      }
    }
  }

  if (ltfSurface && importantLevels.candidateCounts.bsl > 0) {
    pushAnnotation(annotations, {
      id: "bsl-ref",
      type: "LIQUIDITY_REFERENCE",
      category: "WATCH",
      priority: 90,
      barIndex: null,
      price: null,
      price2: null,
      title: "BSL reference",
      text: `BSL aday sayısı: ${importantLevels.candidateCounts.bsl}`,
      shortText: "BSL ref",
      side: "PANEL",
      visible: true,
      source: "MSL-9F liquidity",
      sourceCode: "BSL",
      semanticColor: "NEUTRAL",
    });
  }

  pushAnnotation(annotations, {
    id: "edu-disclaimer",
    type: "EDUCATIONAL_NOTE",
    category: "META",
    priority: 100,
    barIndex: null,
    price: null,
    price2: null,
    title: "RESEARCH ONLY",
    text: "Eğitim amaçlı görsel anlatım. Trading signal değildir.",
    shortText: "RESEARCH ONLY",
    side: "PANEL",
    visible: true,
    source: "MSL-26",
    sourceCode: null,
    semanticColor: "EDUCATIONAL_META",
  });

  const scenarioSummaryLines: string[] = [];
  if (ms) {
    scenarioSummaryLines.push(`HTF ${htfTf}: ${ms.htfTrend ?? "—"}`);
    scenarioSummaryLines.push(`LTF ${ltfTf}: ${ms.ltfTrend ?? "—"}`);
    scenarioSummaryLines.push(`PRIMARY: ${ms.primaryScenarioFamily ?? "—"}`);
    scenarioSummaryLines.push(`ALTERNATIVE: ${ms.alternativeScenarioFamily ?? "—"}`);
    scenarioSummaryLines.push(`LOCATION: ${ms.currentMarketLocationSummary ?? "—"}`);
    scenarioSummaryLines.push(`TRANSITION: ${transition?.state ?? "—"}`);
    scenarioSummaryLines.push(`REVIEW: ${review?.reviewEvent.state ?? "—"}`);
  }

  const out: MarketStructureEducationalStructuralChartAnnotation = {
    schemaVersion: MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_CHART_ANNOTATION_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_CHART_ANNOTATION_RULE_ID,
    symbol: input.symbol,
    evaluation: {
      evaluationBarIndex: E,
      evaluationTime: input.evaluationTime,
      evaluationPrice: input.evaluationPrice,
    },
    timeframe: {
      chartTimeframe: chartTf,
      htfTimeframe: htfTf,
      ltfTimeframe: ltfTf,
    },
    currentStructure: {
      htfTrend: ms?.htfTrend ?? null,
      ltfTrend: ms?.ltfTrend ?? null,
      structureAlignment: ms?.structureAlignment ?? null,
      primaryFamily: ms?.primaryScenarioFamily ?? null,
      primaryStatus: ms?.primaryScenarioStatus ?? null,
      alternativeFamily: ms?.alternativeScenarioFamily ?? null,
      alternativeStatus: ms?.alternativeScenarioStatus ?? null,
    },
    importantLevels,
    structureEvents,
    location: {
      htfLocation:
        input.marketLocation?.htfLeg?.classification ?? loc?.htfClassification ?? null,
      ltfLocation:
        input.marketLocation?.ltfLeg?.classification ?? loc?.ltfClassification ?? null,
      comparison:
        input.marketLocation?.locationComparison ?? loc?.locationComparison ?? null,
    },
    transition: {
      state: transition?.state ?? null,
      summary: transition?.transition.changes[0] ?? transition?.transition.observations[0] ?? null,
      reassessmentStatus: transition?.reassessment.required ? "REQUIRED" : "NOT_REQUIRED",
    },
    review: {
      state: review?.reviewEvent.state ?? null,
      reviewRequired: review?.reviewEvent.required ?? false,
      primaryReason: review?.reviewEvent.reasons[0]?.code ?? null,
      reviewTargets: review?.reviewEvent.reviewTargets.map((t) => t.replace(/_/g, " ")) ?? [],
    },
    alert: {
      state: alert?.alertCandidate.state ?? null,
      candidateState: alert?.alertCandidate.state ?? null,
      priority: alert?.alertCandidate.priority ?? null,
      reasons: alert?.reasons.map((r) => r.code) ?? [],
    },
    timeline: {
      changeCodes: timelineDiff?.changeCodes ?? [],
      whatChanged: timelineDiff?.whatChangedLines ?? [],
      whyChanged: timelineDiff?.whyChangedLines ?? [],
    },
    scenarioSummaryLines,
    whatIfNotesTr: [...WHAT_IF_NOTES_TR],
    educationalAnnotations: sortAnnotations(annotations),
    limitations: [...limitations],
    researchFlags: [...RESEARCH_FLAGS],
    unresolved,
  };

  assertNoForbiddenEducationalStructuralChartAnnotationKeys(out);
  assertNoForbiddenEducationalStructuralChartAnnotationTokens(JSON.stringify(out));
  return out;
}
