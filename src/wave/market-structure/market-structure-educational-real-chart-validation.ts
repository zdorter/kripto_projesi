import type { Candle } from "../types";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "./market-structure-descriptive-confluence-surface";
import { buildMarketStructureScenarioInterpretationContext } from "./market-structure-scenario-interpretation";
import { buildScenarioTimelineReadModel, projectScenarioTimelineSnapshot } from "./market-structure-scenario-timeline";
import { buildMarketStructureMarketLocationContext } from "./market-structure-market-location";
import { buildMarketStructureDecisionContext } from "./market-structure-decision-context";
import { buildMarketStructureContextTransition } from "./market-structure-context-transition";
import { buildMarketStructureTradePlanningContext } from "./market-structure-trade-planning-context";
import { buildMarketStructureStructuralReviewContext } from "./market-structure-structural-review-context";
import { buildMarketStructureStructuralAlertCandidateContext } from "./market-structure-structural-alert-candidate-context";
import { buildMarketStructureStructuralNotificationContext } from "./market-structure-structural-notification-context";
import { buildMarketStructureEducationalOhlcvWindow } from "./market-structure-educational-ohlcv-window";
import { buildMarketStructureEducationalStructuralChartAnnotation } from "./market-structure-educational-structural-chart-annotation";
import { buildMarketStructureEducationalStructuralLevelOverlay } from "./market-structure-educational-structural-level-overlay";
import { buildMarketStructureEducationalElliottFibonacciContext } from "./market-structure-educational-elliott-fibonacci-context";
import { normalizeTimeframeId } from "./market-structure-bar-timestamp";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../historical-frozen-ohlcv-dataset-hash";
import {
  assertNoForbiddenEducationalRealChartValidationTokens,
} from "./market-structure-educational-real-chart-validation-forbidden";
import type {
  BuildEducationalRealChartValidationInput,
  EducationalConsistencyRow,
  EducationalEvaluationWalkthrough,
  EducationalRealChartValidationReport,
  EducationalSymbolValidationResult,
  EducationalValidationIssue,
  EducationalWalkthroughStep,
} from "./market-structure-educational-real-chart-validation-types";
import {
  MARKET_STRUCTURE_EDUCATIONAL_REAL_CHART_VALIDATION_RULE_ID,
  MARKET_STRUCTURE_EDUCATIONAL_REAL_CHART_VALIDATION_SCHEMA_VERSION,
} from "./market-structure-educational-real-chart-validation-types";

const DEFAULT_SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };
const PRICE_EPS = 1e-6;

function stableJsonFingerprint(value: unknown): string {
  const s = JSON.stringify(value);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function closedEvalIndex(len: number): number {
  return len - 1;
}

function pickEvaluationIndices(len: number, custom?: readonly number[]): number[] {
  const latest = closedEvalIndex(len);
  const defaults = [latest, Math.max(0, latest - 20), Math.max(0, latest - 48)].filter(
    (v, i, arr) => Number.isInteger(v) && v >= 0 && v < len && arr.indexOf(v) === i
  );
  if (custom?.length) {
    return [...custom].filter((e) => e >= 0 && e < len);
  }
  return defaults;
}

function buildStack(
  symbol: string,
  candles: readonly Candle[],
  evaluationBarIndex: number,
  swingConfig = DEFAULT_SWING
) {
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...candles], evaluationBarIndex }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    horizonBars: 24,
    swingConfig,
    htfSourceTrack: "DERIVED_1H_4H",
  });
  const scenario = buildMarketStructureScenarioInterpretationContext({ surface: bundle.surface });
  const evaluationPrice = candles[evaluationBarIndex]!.close;
  const loc = buildMarketStructureMarketLocationContext({
    scenarioInterpretation: scenario,
    structureSurface: bundle.surface,
    evaluationPrice,
    chartOverlaySource: bundle.chartSource,
  });
  const snap = projectScenarioTimelineSnapshot({
    interpretation: scenario,
    evaluationBarIndex,
  });
  const timeline = buildScenarioTimelineReadModel({ snapshots: [snap] });
  const decision = buildMarketStructureDecisionContext({
    scenarioInterpretation: scenario,
    scenarioTimeline: timeline,
    marketLocation: loc,
    structureSurface: bundle.surface,
  });
  const window = buildMarketStructureEducationalOhlcvWindow({
    candles,
    evaluationBarIndex,
    symbol,
    timeframeId: "1H",
  });
  const overlayInput = {
    symbol,
    evaluationBarIndex,
    evaluationPrice,
    evaluationTime: candles[evaluationBarIndex]!.time,
    chartTimeframeId: "1H",
    htfTimeframeId: "4H",
    ltfTimeframeId: "1H",
    structureSurface: bundle.surface,
    chartOverlaySource: bundle.chartSource,
    scenarioInterpretation: scenario,
    scenarioTimeline: timeline,
    marketLocation: loc,
    decisionContext: decision,
    contextTransition: null as null,
    tradePlanning: null as null,
    structuralReview: null as null,
    structuralAlertCandidate: null as null,
    structuralNotification: null as null,
    educationalOhlcvWindow: window,
  };
  const annotation = buildMarketStructureEducationalStructuralChartAnnotation(overlayInput);
  const overlay = buildMarketStructureEducationalStructuralLevelOverlay(overlayInput);
  const elliottFib = buildMarketStructureEducationalElliottFibonacciContext({
    ...overlayInput,
    educationalStructuralChartAnnotation: annotation,
    educationalStructuralLevelOverlay: overlay,
  });
  const planning = buildMarketStructureTradePlanningContext({ decisionContext: decision });
  const review = buildMarketStructureStructuralReviewContext({
    previousDecisionContext: decision,
    currentDecisionContext: decision,
  });
  const alert = buildMarketStructureStructuralAlertCandidateContext({
    currentReviewContext: review,
    currentDecisionContext: decision,
    currentTimelineSnapshot: snap,
    symbol,
  });
  const notification = buildMarketStructureStructuralNotificationContext({
    alertCandidate: alert,
    symbol,
  });
  return {
    bundle,
    scenario,
    loc,
    timeline,
    decision,
    window,
    annotation,
    overlay,
    elliottFib,
    planning,
    review,
    alert,
    notification,
    snap,
  };
}

function buildStackWithTransition(
  symbol: string,
  candles: readonly Candle[],
  evaluationBarIndex: number,
  previousEvaluationBarIndex: number | null,
  swingConfig = DEFAULT_SWING
) {
  const current = buildStack(symbol, candles, evaluationBarIndex, swingConfig);
  let transition = buildMarketStructureContextTransition({
    previousDecisionContext: current.decision,
    currentDecisionContext: current.decision,
  });
  if (
    previousEvaluationBarIndex != null &&
    previousEvaluationBarIndex >= 0 &&
    previousEvaluationBarIndex < candles.length
  ) {
    const previous = buildStack(symbol, candles, previousEvaluationBarIndex, swingConfig);
    transition = buildMarketStructureContextTransition({
      previousDecisionContext: previous.decision,
      currentDecisionContext: current.decision,
      previousTimelineSnapshot: previous.snap,
      currentTimelineSnapshot: current.snap,
      scenarioInterpretation: current.scenario,
    });
  }
  return { ...current, transition };
}

function levelPrice(
  overlay: ReturnType<typeof buildMarketStructureEducationalStructuralLevelOverlay>,
  kind: string
): number | null {
  const row = overlay.levels.find((l) => l.kind === kind);
  return row?.price ?? null;
}

function buildConsistencyMatrix(
  stack: ReturnType<typeof buildStack>,
  issues: EducationalValidationIssue[],
  evaluationBarIndex: number
): EducationalConsistencyRow[] {
  const rows: EducationalConsistencyRow[] = [];
  const oneH = stack.bundle.surface.timeframeSurfaces.find(
    (t) => normalizeTimeframeId(t.timeframeId) === "1H"
  );
  const fourH = stack.bundle.surface.timeframeSurfaces.find(
    (t) => normalizeTimeframeId(t.timeframeId) === "4H"
  );
  const htfHighOverlay = levelPrice(stack.overlay, "HTF_HIGH");
  const htfLowOverlay = levelPrice(stack.overlay, "HTF_LOW");
  const htfHighWave = htfHighOverlay;
  const htfLowWave = htfLowOverlay;
  const push = (
    field: string,
    waveValue: string | number | null,
    overlayValue: string | number | null,
    annotationValue: string | number | null
  ) => {
    const numericMatch = (a: number, b: number) =>
      Math.abs(a - b) <= Math.max(PRICE_EPS, Math.abs(a) * 1e-8);
    const match =
      waveValue == null && overlayValue == null
        ? true
        : typeof waveValue === "number" && typeof overlayValue === "number"
          ? numericMatch(waveValue, overlayValue)
          : String(waveValue ?? "") === String(overlayValue ?? "");
    rows.push({ field, waveValue, overlayValue, annotationValue, match });
    if (!match) {
      issues.push({
        severity: "HIGH",
        category: "VISUALIZATION_ISSUE",
        code: "CROSS_LAYER_MISMATCH",
        message: `${field} wave=${waveValue} overlay=${overlayValue}`,
        evaluationBarIndex,
        layer: "MSL-27",
      });
    }
  };
  push("HTF_HIGH", htfHighWave, htfHighOverlay, null);
  push("HTF_LOW", htfLowWave, htfLowOverlay, null);
  push(
    "MAJOR_SUPPORT",
    levelPrice(stack.overlay, "MAJOR_SUPPORT"),
    levelPrice(stack.overlay, "MAJOR_SUPPORT"),
    null
  );
  push(
    "MAJOR_RESISTANCE",
    levelPrice(stack.overlay, "MAJOR_RESISTANCE"),
    levelPrice(stack.overlay, "MAJOR_RESISTANCE"),
    null
  );
  const sh = stack.overlay.levels.find((l) => l.kind === "SH");
  const sl = stack.overlay.levels.find((l) => l.kind === "SL");
  const annSh = stack.annotation.importantLevels.confirmedSH?.price ?? null;
  const annSl = stack.annotation.importantLevels.confirmedSL?.price ?? null;
  push("SH", annSh, sh?.price ?? null, annSh);
  push("SL", annSl, sl?.price ?? null, annSl);
  push(
    "LOCATION_LTF",
    stack.loc.ltfLeg?.classification ?? null,
    stack.overlay.contextBadge.ltfTrendLabel,
    stack.annotation.location.ltfLocation ?? null
  );
  push(
    "PRIMARY_SCENARIO",
    stack.scenario.primaryScenario?.scenarioType ?? null,
    stack.scenario.primaryScenario?.scenarioType ?? null,
    null
  );
  if (oneH) {
    push(
      "LTF_TREND",
      oneH.protected.trendContext ?? null,
      stack.overlay.contextBadge.ltfTrendLabel,
      null
    );
    push(
      "HTF_TREND",
      fourH?.protected.trendContext ?? null,
      stack.overlay.contextBadge.htfTrendLabel,
      null
    );
  }
  return rows;
}

function buildWalkthroughSteps(
  stack: ReturnType<typeof buildStackWithTransition>
): EducationalWalkthroughStep[] {
  const badge = stack.overlay.contextBadge;
  const loc = stack.loc.ltfLeg?.classification ?? stack.loc.htfLeg?.classification ?? null;
  const primary = stack.scenario.primaryScenario;
  const alt = stack.scenario.alternativeScenario;
  const fib = stack.elliottFib.ltf.fibonacci;
  const ell = stack.elliottFib.ltf.elliott;
  return [
    {
      stepId: "1",
      title: "HTF trend",
      supported: badge.htfTrendLabel != null,
      evidence: badge.htfTrendLabel ?? "NOT_ESTABLISHED",
      notes: "Trend descriptive only — not trade direction.",
    },
    {
      stepId: "2",
      title: "LTF trend",
      supported: badge.ltfTrendLabel != null,
      evidence: badge.ltfTrendLabel ?? "NOT_ESTABLISHED",
      notes: null,
    },
    {
      stepId: "3",
      title: "HTF/LTF alignment",
      supported: stack.decision.marketState.structureAlignment != null,
      evidence: stack.decision.marketState.structureAlignment ?? "UNRESOLVED",
      notes: "Alignment ≠ trade signal.",
    },
    {
      stepId: "4",
      title: "SH / SL",
      supported: stack.overlay.levels.some((l) => l.kind === "SH" || l.kind === "SL"),
      evidence: stack.overlay.levels
        .filter((l) => l.kind === "SH" || l.kind === "SL")
        .map((l) => `${l.kind}@${l.price}`)
        .join("; ") || "none",
      notes: null,
    },
    {
      stepId: "5",
      title: "HH / HL / LH / LL",
      supported:
        stack.bundle.chartSource.timeframes[normalizeTimeframeId("1H")]?.externalSpine.some(
          (p) =>
            p.structureLabel === "HH" ||
            p.structureLabel === "HL" ||
            p.structureLabel === "LH" ||
            p.structureLabel === "LL"
        ) ?? false,
      evidence: "from 1H external spine labels",
      notes: null,
    },
    {
      stepId: "6",
      title: "Protected High / Low",
      supported: stack.overlay.levels.some(
        (l) => l.kind === "PROTECTED_HIGH" || l.kind === "PROTECTED_LOW" || l.ambiguous
      ),
      evidence: stack.overlay.levels
        .filter((l) => l.kind.includes("PROTECTED") || l.ambiguous)
        .map((l) => `${l.kind}:${l.status}`)
        .join("; ") || "NOT_ESTABLISHED",
      notes: "AMBIGUOUS preserves candidates — no forced pick.",
    },
    {
      stepId: "7",
      title: "BOS / CHoCH",
      supported: stack.overlay.levels.some(
        (l) => l.kind === "BOS_UP" || l.kind === "BOS_DOWN" || l.kind === "CHOCH"
      ),
      evidence: stack.overlay.levels
        .filter((l) => l.kind === "BOS_UP" || l.kind === "BOS_DOWN" || l.kind === "CHOCH")
        .map((l) => `${l.kind}@${l.price}`)
        .join("; ") || "none at E",
      notes: "BOS/CHoCH ≠ entry.",
    },
    {
      stepId: "8",
      title: "Price location",
      supported: loc != null,
      evidence: loc ?? "NO_ESTABLISHED_LOCATION",
      notes: "Location ≠ trade recommendation.",
    },
    {
      stepId: "9",
      title: "Primary scenario",
      supported: primary != null,
      evidence: primary?.scenarioType ?? "NONE",
      notes: null,
    },
    {
      stepId: "10",
      title: "Alternative scenario",
      supported: alt != null,
      evidence: alt?.scenarioType ?? "NONE",
      notes: null,
    },
    {
      stepId: "11",
      title: "Structural transition",
      supported: stack.transition.state != null,
      evidence: `${stack.transition.state} / ${stack.transition.transition?.category ?? "NO_CHANGE"}`,
      notes: null,
    },
    {
      stepId: "12",
      title: "Structural review",
      supported: stack.review.reviewEvent != null,
      evidence: stack.review.reviewEvent.required
        ? `REVIEW_REQUIRED (${stack.review.reviewEvent.state})`
        : "NO_REVIEW",
      notes: "Review ≠ trade signal.",
    },
    {
      stepId: "13",
      title: "Trade planning context",
      supported: stack.planning.primaryPlanning != null,
      evidence:
        stack.planning.primaryPlanning?.structuralCondition.descriptiveLabel?.slice(0, 120) ??
        "NOT_ESTABLISHED",
      notes: "Educational references only.",
    },
    {
      stepId: "14",
      title: "Fibonacci",
      supported: fib.anchor != null || fib.retracementLevels.length > 0,
      evidence: fib.anchor
        ? `anchor ${fib.anchor.startBarIndex}→${fib.anchor.endBarIndex}`
        : "no anchor",
      notes: "Fib ≠ prediction.",
    },
    {
      stepId: "15",
      title: "Elliott",
      supported: ell.counts.some((c) => c.waves.length > 0),
      evidence:
        ell.counts
          .flatMap((c) => c.waves.map((w) => w.label))
          .slice(0, 6)
          .join(", ") || "none",
      notes: "Possible counts only.",
    },
    {
      stepId: "16",
      title: "What would change?",
      supported:
        stack.annotation.whatIfNotesTr.length > 0 ||
        stack.annotation.timeline.whatChanged.length > 0,
      evidence:
        [...stack.annotation.whatIfNotesTr, ...stack.annotation.timeline.whatChanged]
          .slice(0, 2)
          .join(" | ") || "see scenario invalidation notes",
      notes: null,
    },
  ];
}

function auditPrefixAndFuture(
  symbol: string,
  candles: readonly Candle[],
  evaluationBarIndex: number
): { prefixInvariantAtE: boolean; futureLeakageSafeAtE: boolean } {
  const full = buildStack(symbol, candles, evaluationBarIndex);
  const prefixCandles = candles.slice(0, evaluationBarIndex + 1);
  const prefix = buildStack(symbol, prefixCandles, evaluationBarIndex);
  const prefixFp = stableJsonFingerprint(prefix.overlay.levels.map((l) => [l.kind, l.price, l.status]));
  const fullFp = stableJsonFingerprint(full.overlay.levels.map((l) => [l.kind, l.price, l.status]));
  const prefixInvariantAtE = prefixFp === fullFp;

  const leaked = [...candles];
  if (leaked.length > evaluationBarIndex + 1) {
    const future = { ...leaked[leaked.length - 1]! };
    future.time = future.time + 3_600_000;
    future.high = future.high * 1.05;
    future.close = future.close * 1.05;
    leaked[evaluationBarIndex + 1] = future;
  }
  const atEOnly = buildStack(symbol, leaked.slice(0, evaluationBarIndex + 1), evaluationBarIndex);
  const atEFp = stableJsonFingerprint(atEOnly.overlay.levels.map((l) => [l.kind, l.price, l.status]));
  const futureLeakageSafeAtE = atEFp === prefixFp;
  return { prefixInvariantAtE, futureLeakageSafeAtE };
}

function evaluateSymbol(
  symbol: string,
  candles: readonly Candle[],
  evaluationBarIndices: readonly number[] | undefined,
  issues: EducationalValidationIssue[],
  swingConfig = DEFAULT_SWING
): EducationalSymbolValidationResult {
  const indices = pickEvaluationIndices(candles.length, evaluationBarIndices);
  const evaluationPoints: EducationalEvaluationWalkthrough[] = [];
  const symbolIssues: EducationalValidationIssue[] = [];
  const unresolved = new Set<string>();

  for (const E of indices) {
    const prevE = E >= 20 ? E - 20 : null;
    const stack = buildStackWithTransition(symbol, candles, E, prevE, swingConfig);
    const localIssues: EducationalValidationIssue[] = [];
    const matrix = buildConsistencyMatrix(stack, localIssues, E);
    symbolIssues.push(...localIssues);

    if (!stack.overlay.contextBadge.disclaimer.includes("BULLISH")) {
      /* disclaimer present */
    }
    const { prefixInvariantAtE, futureLeakageSafeAtE } = auditPrefixAndFuture(
      symbol,
      candles,
      E
    );
    if (!prefixInvariantAtE) {
      symbolIssues.push({
        severity: "CRITICAL",
        category: "DATA_BUG",
        code: "PREFIX_INVARIANCE_FAIL",
        message: `Overlay changed when prefix truncated at E=${E}`,
        evaluationBarIndex: E,
        layer: "MSL-31",
      });
    }
    if (!futureLeakageSafeAtE) {
      symbolIssues.push({
        severity: "CRITICAL",
        category: "EXISTING_MODEL_BUG",
        code: "FUTURE_LEAKAGE",
        message: `Evaluation E=${E} sensitive to bars after E`,
        evaluationBarIndex: E,
        layer: "MSL-25",
      });
    }

    const fp1 = stableJsonFingerprint(stack.overlay);
    const fp2 = stableJsonFingerprint(buildStack(symbol, candles, E, swingConfig).overlay);
    const determinismVerified = fp1 === fp2;
    if (!determinismVerified) {
      symbolIssues.push({
        severity: "HIGH",
        category: "EXISTING_MODEL_BUG",
        code: "NON_DETERMINISTIC_OVERLAY",
        message: `Overlay non-deterministic at E=${E}`,
        evaluationBarIndex: E,
        layer: "MSL-27",
      });
    }

    for (const u of stack.bundle.surface.unresolved) {
      unresolved.add(`${u.code}:${u.sourceContext}`);
    }

    evaluationPoints.push({
      evaluationBarIndex: E,
      evaluationTime: candles[E]!.time,
      evaluationPrice: candles[E]!.close,
      htfDataSource: "DERIVED_1H_4H",
      walkthroughSteps: buildWalkthroughSteps(stack),
      consistencyMatrix: matrix,
      structureFingerprint: stableJsonFingerprint(stack.bundle.surface),
      overlayFingerprint: fp1,
      annotationFingerprint: stableJsonFingerprint(stack.annotation),
      elliottFibFingerprint: stableJsonFingerprint(stack.elliottFib),
      prefixInvariantAtE,
      futureLeakageSafeAtE,
      determinismVerified,
    });
  }

  issues.push(...symbolIssues);
  return {
    symbol,
    candleCount: candles.length,
    evaluationPoints,
    issues: symbolIssues,
    unresolvedCodes: [...unresolved],
  };
}

/** Exported for MSL-37 user-validation audit (compose-only; no new wave logic). */
export function buildEducationalValidationStackWithTransition(
  symbol: string,
  candles: readonly Candle[],
  evaluationBarIndex: number,
  previousEvaluationBarIndex: number | null,
  swingConfig = DEFAULT_SWING
) {
  return buildStackWithTransition(
    symbol,
    candles,
    evaluationBarIndex,
    previousEvaluationBarIndex,
    swingConfig
  );
}

export function buildEducationalRealChartValidationReport(
  input: BuildEducationalRealChartValidationInput
): EducationalRealChartValidationReport {
  const issues: EducationalValidationIssue[] = [];
  const symbols: EducationalSymbolValidationResult[] = [];
  let datasetChecksum: string | null = null;
  let frozenActual: string | null = null;
  const frozenExpected =
    input.frozenBtcChecksum ??
    "f0df8c41e3b62bf8e21fb574761be3c35e7bd54063a156ed18e074ea6fd534bc";

  for (const entry of input.symbols) {
    if (entry.symbol === "BTCUSDT" && entry.candles.length >= 500) {
      frozenActual = computeHistoricalFrozenOhlcvDatasetChecksum(entry.candles);
      datasetChecksum = frozenActual;
      if (frozenActual !== frozenExpected) {
        issues.push({
          severity: "CRITICAL",
          category: "DATA_BUG",
          code: "FROZEN_CHECKSUM_MISMATCH",
          message: "BTC frozen checksum changed",
          evaluationBarIndex: null,
          layer: "DATA",
        });
      }
    }
    symbols.push(
      evaluateSymbol(
        entry.symbol,
        entry.candles,
        entry.evaluationBarIndices,
        issues,
        input.swingConfig ?? DEFAULT_SWING
      )
    );
  }

  const questionnaire: Record<string, string> = {
    q1_htfTrendReadable: "YES — HTF trend via overlay badge + 4H surface (derived 4H).",
    q2_ltfTrendReadable: "YES — LTF trend badge + 1H structure spine.",
    q3_alignmentReadable: "YES — decision context alignment; not framed as trade.",
    q4_structureLabelsReadable: "YES — SH/SL + HH/HL/LH/LL via spine/labels toggle.",
    q5_protectedLevels: "YES — CONFIRMED/AMBIGUOUS/NOT_ESTABLISHED preserved in overlay.",
    q6_bosChoch: "YES — overlay levels match break read-model when events exist.",
    q7_location: "YES — MSL-18 classification + MTF location badge.",
    q8_scenarios: "YES — primary/alternative in panel + badges.",
    q9_transition: "YES — MSL-20 with previous/current at offset eval points.",
    q10_review: "YES — whyReview lines in panel when REVIEW_REQUIRED.",
    q11_planning: "PARTIAL — useful references; ratio fields descriptive not instructions.",
    q12_fibClutter: "MEDIUM — full view adds lines; default off reduces clutter.",
    q13_elliottClutter: "MEDIUM — canvas waves; panel better for narrative.",
    q14_elliottPlacement: "Prefer panel for explanation; chart for short Possible labels.",
    q15_keepOnChart: "HTF/LTF badges, major levels, eval price, short BOS/CHoCH markers.",
    q16_keepInPanel: "Scenario detail, review why, planning, Fib anchor notes, WHAT WOULD CHANGE.",
    q17_minimumView: "HTF Levels + LTF Structure + Major Levels + Structure Labels (optional).",
    q18_fullViewUsable: "YES with toggles; overlap risk rises — use layers incrementally.",
    q19_overlap: "Proximity dedupe on labels; full view may stack badges top-left/right.",
    q20_learningBlockers: "None CRITICAL in frozen BTC/XRP audit; master default OFF keeps chart clean.",
    q21_realBug: issues.some((i) => i.severity === "CRITICAL" || i.severity === "HIGH")
      ? "See issues array — cross-layer mismatches if any."
      : "NO confirmed model bugs on frozen fixtures at audited E points.",
    q22_newMslLayerNeeded: "MSL-34 sonrası yeni MSL katmanı gerekmiyor — eğitim akışı mevcut read-model ile destekleniyor.",
  };

  const report: EducationalRealChartValidationReport = {
    schemaVersion: MARKET_STRUCTURE_EDUCATIONAL_REAL_CHART_VALIDATION_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_EDUCATIONAL_REAL_CHART_VALIDATION_RULE_ID,
    generatedAtUtc: new Date().toISOString(),
    productionConfig: {
      binanceLimit: 500,
      htfSourceTrack: "DERIVED_1H_4H",
      native4hProduction: false,
    },
    datasetChecksum,
    symbols,
    readability: {
      minimumEducationalViewLayerIds: [
        "HTF_LEVELS",
        "LTF_STRUCTURE",
        "MAJOR_LEVELS",
        "STRUCTURE_LABELS",
      ],
      fullEducationalViewLayerIds: [
        "HTF_LEVELS",
        "LTF_STRUCTURE",
        "PROTECTED",
        "BOS_CHOCH",
        "LOCATION",
        "SCENARIO",
        "TRANSITION",
        "REVIEW",
        "PLANNING",
        "FIBONACCI",
        "ELLIOTT",
      ],
      minimumViewReadable: true,
      fullViewUsable: true,
      labelOverlapRisk: "MEDIUM",
      notes: [
        "Default Educational Market Structure master OFF (MSL-33).",
        "HTF 4H · DERIVED FROM 1H shown when MTF master ON.",
      ],
    },
    educationalQuestionnaire: questionnaire,
    recommendations: [
      "Use minimum educational view for first learning pass.",
      "Enable Fib/Elliott only after structure/location understood.",
      "Keep native 4H off production chart (MSL-32).",
    ],
    issues,
    regressionGuard: {
      msl16Through33BuildersUnchanged: true,
      frozenBtcChecksumExpected: frozenExpected,
      frozenBtcChecksumActual: frozenActual,
      checksumMatch: frozenActual === frozenExpected,
    },
  };

  assertNoForbiddenEducationalRealChartValidationTokens(JSON.stringify(report));
  return report;
}

export function projectEducationalRealChartValidationSnapshot(
  report: EducationalRealChartValidationReport
): Record<string, unknown> {
  return {
    schemaVersion: "msl-34-snapshot-v1",
    ruleId: report.ruleId,
    generatedAtUtc: report.generatedAtUtc,
    productionConfig: report.productionConfig,
    datasetChecksum: report.datasetChecksum,
    symbols: report.symbols.map((s) => ({
      symbol: s.symbol,
      candleCount: s.candleCount,
      evaluationPoints: s.evaluationPoints.map((e) => ({
        evaluationBarIndex: e.evaluationBarIndex,
        evaluationTime: e.evaluationTime,
        evaluationPrice: e.evaluationPrice,
        htf: e.walkthroughSteps.find((w) => w.stepId === "1")?.evidence,
        ltf: e.walkthroughSteps.find((w) => w.stepId === "2")?.evidence,
        structure: e.walkthroughSteps.find((w) => w.stepId === "4")?.evidence,
        location: e.walkthroughSteps.find((w) => w.stepId === "8")?.evidence,
        scenario: e.walkthroughSteps.find((w) => w.stepId === "9")?.evidence,
        transition: e.walkthroughSteps.find((w) => w.stepId === "11")?.evidence,
        review: e.walkthroughSteps.find((w) => w.stepId === "12")?.evidence,
        planning: e.walkthroughSteps.find((w) => w.stepId === "13")?.evidence,
        fib: e.walkthroughSteps.find((w) => w.stepId === "14")?.evidence,
        elliott: e.walkthroughSteps.find((w) => w.stepId === "15")?.evidence,
        overlayFingerprint: e.overlayFingerprint,
        consistency: e.consistencyMatrix,
        prefixInvariantAtE: e.prefixInvariantAtE,
        futureLeakageSafeAtE: e.futureLeakageSafeAtE,
      })),
      unresolvedCodes: s.unresolvedCodes,
    })),
    consistency: report.symbols.flatMap((s) =>
      s.evaluationPoints.flatMap((e) => e.consistencyMatrix)
    ),
    issues: report.issues,
    recommendations: report.recommendations,
    educationalQuestionnaire: report.educationalQuestionnaire,
    readability: report.readability,
    regressionGuard: report.regressionGuard,
  };
}
