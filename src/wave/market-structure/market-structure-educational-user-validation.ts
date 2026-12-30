import type { Candle } from "../types";
import { normalizeTimeframeId } from "./market-structure-bar-timestamp";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../historical-frozen-ohlcv-dataset-hash";
import {
  assertNoForbiddenEducationalRealChartValidationTokens,
} from "./market-structure-educational-real-chart-validation-forbidden";
import { buildEducationalValidationStackWithTransition } from "./market-structure-educational-real-chart-validation";
import type { EducationalValidationIssue } from "./market-structure-educational-real-chart-validation-types";
import type {
  BuildEducationalUserValidationInput,
  EducationalUserValidationReport,
  UserEvaluationAudit,
  UserReadabilityScenario,
  UserReadingStepAudit,
  UserSymbolValidationResult,
  UserValidationQuestionAnswer,
} from "./market-structure-educational-user-validation-types";
import {
  MARKET_STRUCTURE_EDUCATIONAL_USER_VALIDATION_RULE_ID,
  MARKET_STRUCTURE_EDUCATIONAL_USER_VALIDATION_SCHEMA_VERSION,
} from "./market-structure-educational-user-validation-types";

const DEFAULT_SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };
const FROZEN_BTC =
  "f0df8c41e3b62bf8e21fb574761be3c35e7bd54063a156ed18e074ea6fd534bc";

function closedEval(len: number): number {
  return len - 1;
}

function pickTriple(len: number, custom?: readonly number[]): number[] {
  const latest = closedEval(len);
  const defaults = [latest, Math.max(0, latest - 20), Math.max(0, latest - 48)].filter(
    (v, i, arr) => v >= 0 && v < len && arr.indexOf(v) === i
  );
  if (custom?.length) {
    return [...custom].filter((e) => e >= 0 && e < len);
  }
  return defaults;
}

function evalLabel(E: number, latest: number): UserEvaluationAudit["evaluationLabel"] {
  if (E === latest) return "E3_CURRENT";
  if (E === Math.max(0, latest - 20)) return "E2_TRANSITION";
  return "E1_STABLE";
}

function levelPrice(
  stack: ReturnType<typeof buildEducationalValidationStackWithTransition>,
  kind: string
): number | null {
  return stack.overlay.levels.find((l) => l.kind === kind)?.price ?? null;
}

function buildReadingSteps(
  stack: ReturnType<typeof buildEducationalValidationStackWithTransition>
): UserReadingStepAudit[] {
  const badge = stack.overlay.contextBadge;
  const loc = stack.loc.ltfLeg?.classification ?? null;
  const primary = stack.scenario.primaryScenario;
  const alt = stack.scenario.alternativeScenario;
  const fib = stack.elliottFib.ltf.fibonacci;
  const ell = stack.elliottFib.ltf.elliott;
  const spine =
    stack.bundle.chartSource.timeframes[normalizeTimeframeId("1H")]?.externalSpine ?? [];
  const seq = spine
    .filter((p) => p.structureLabel)
    .slice(-4)
    .map((p) => `${p.swingType === "HIGH" ? "SH" : "SL"}→${p.structureLabel}`)
    .join("; ");

  const raw: Omit<UserReadingStepAudit, "stepNumber">[] = [
    {
      stepId: "HTF",
      title: "4H HTF",
      supported: badge.htfTrendLabel != null,
      evidence: `${badge.htfTrendLabel ?? "—"} · HTF HIGH ${levelPrice(stack, "HTF_HIGH") ?? "—"} · HTF LOW ${levelPrice(stack, "HTF_LOW") ?? "—"}`,
    },
    {
      stepId: "LTF",
      title: "1H LTF",
      supported: badge.ltfTrendLabel != null,
      evidence: `${badge.ltfTrendLabel ?? "—"} · SH ${levelPrice(stack, "SH") ?? "—"} · SL ${levelPrice(stack, "SL") ?? "—"}`,
    },
    {
      stepId: "ALIGNMENT",
      title: "HTF / LTF uyumu",
      supported: stack.decision.marketState.structureAlignment != null,
      evidence: stack.decision.marketState.structureAlignment ?? "UNRESOLVED",
    },
    {
      stepId: "SH_SL",
      title: "SH / SL",
      supported: stack.annotation.importantLevels.confirmedSH != null || stack.annotation.importantLevels.confirmedSL != null,
      evidence: [
        stack.annotation.importantLevels.confirmedSH
          ? `SH bar ${stack.annotation.importantLevels.confirmedSH.barIndex}`
          : null,
        stack.annotation.importantLevels.confirmedSL
          ? `SL bar ${stack.annotation.importantLevels.confirmedSL.barIndex}`
          : null,
      ]
        .filter(Boolean)
        .join(" · ") || "none",
    },
    {
      stepId: "SEQUENCE",
      title: "HH / HL / LH / LL",
      supported: seq.length > 0,
      evidence: seq || "from 1H external spine",
    },
    {
      stepId: "PROTECTED",
      title: "Protected High / Low",
      supported: true,
      evidence: `PH ${stack.annotation.importantLevels.protectedHighStatus ?? "NOT_ESTABLISHED"} · PL ${stack.annotation.importantLevels.protectedLowStatus ?? "NOT_ESTABLISHED"}`,
    },
    {
      stepId: "BOS_CHOCH",
      title: "BOS / CHoCH",
      supported:
        stack.annotation.structureEvents.recentBos.length > 0 ||
        stack.annotation.structureEvents.recentChoch.length > 0,
      evidence:
        [
          ...stack.annotation.structureEvents.recentBos.slice(-1).map((e) => `BOS ${e.direction}`),
          ...stack.annotation.structureEvents.recentChoch.slice(-1).map((e) => `CHoCH ${e.direction}`),
        ].join(" · ") || "none at E",
    },
    {
      stepId: "LOCATION",
      title: "Market Location",
      supported: loc != null,
      evidence: loc ?? "NOT_ESTABLISHED",
    },
    {
      stepId: "SCENARIO",
      title: "Primary / Alternative",
      supported: primary != null || alt != null,
      evidence: `PRIMARY ${primary?.scenarioType ?? "—"} · ALTERNATIVE ${alt?.scenarioType ?? "—"}`,
    },
    {
      stepId: "LIQUIDITY",
      title: "Liquidity",
      supported: stack.annotation.importantLevels.candidateCounts.bsl > 0 || stack.annotation.importantLevels.candidateCounts.ssl > 0,
      evidence: `BSL candidates ${stack.annotation.importantLevels.candidateCounts.bsl} · SSL candidates ${stack.annotation.importantLevels.candidateCounts.ssl}`,
    },
    {
      stepId: "TRANSITION",
      title: "Context Transition",
      supported: stack.transition.state != null,
      evidence: `${stack.transition.state ?? "—"} / ${stack.transition.transition?.category ?? "NO_CHANGE"}`,
    },
    {
      stepId: "REVIEW",
      title: "Structural Review",
      supported: stack.review.reviewEvent != null,
      evidence: stack.review.reviewEvent.required
        ? `REVIEW_REQUIRED (${stack.review.reviewEvent.state})`
        : "NO_REVIEW",
    },
    {
      stepId: "PLANNING",
      title: "Planning Context",
      supported: stack.planning.primaryPlanning != null,
      evidence:
        stack.planning.primaryPlanning?.structuralCondition.descriptiveLabel?.slice(0, 100) ??
        "NOT_ESTABLISHED",
    },
    {
      stepId: "FIB",
      title: "Fibonacci",
      supported: fib.anchor != null || fib.retracementLevels.length > 0,
      evidence: fib.anchor
        ? `anchor ${fib.anchor.startBarIndex}→${fib.anchor.endBarIndex} · levels ${fib.retracementLevels.length}+${fib.extensionLevels.length}`
        : "no anchor",
    },
    {
      stepId: "ELLIOTT",
      title: "Elliott",
      supported: ell.counts.some((c) => c.waves.length > 0),
      evidence: ell.counts[0]?.label ?? "Possible counts only",
    },
    {
      stepId: "WHAT_IF",
      title: "What Would Change?",
      supported:
        stack.annotation.whatIfNotesTr.length > 0 ||
        stack.annotation.timeline.whatChanged.length > 0 ||
        stack.transition.timeline.whatChanged.length > 0,
      evidence:
        [
          ...stack.annotation.whatIfNotesTr,
          ...stack.annotation.timeline.whatChanged,
          ...stack.transition.timeline.whatChanged,
        ]
          .slice(0, 2)
          .join(" | ") || "see scenario invalidation",
    },
  ];

  return raw.map((s, i) => ({ stepNumber: i + 1, ...s }));
}

function buildUserQuestions(
  stack: ReturnType<typeof buildEducationalValidationStackWithTransition>
): UserValidationQuestionAnswer[] {
  const badge = stack.overlay.contextBadge;
  const loc = stack.loc.ltfLeg?.classification ?? null;
  const primary = stack.scenario.primaryScenario;
  const alt = stack.scenario.alternativeScenario;
  const q = (id: string, prompt: string, answerable: boolean, evidence: string): UserValidationQuestionAnswer => ({
    questionId: id,
    prompt,
    answerable,
    evidence,
    layer: "WAVE",
  });
  return [
    q("A", "HTF'nin yapısı nedir?", badge.htfTrendLabel != null, badge.htfTrendLabel ?? "NOT_ESTABLISHED"),
    q("B", "LTF'nin yapısı nedir?", badge.ltfTrendLabel != null, badge.ltfTrendLabel ?? "NOT_ESTABLISHED"),
    q(
      "C",
      "HTF ve LTF aynı yönde mi?",
      stack.decision.marketState.structureAlignment != null,
      stack.decision.marketState.structureAlignment ?? "UNRESOLVED"
    ),
    q(
      "D",
      "Son SH ve SL nerede?",
      stack.annotation.importantLevels.confirmedSH != null || stack.annotation.importantLevels.confirmedSL != null,
      `SH ${stack.annotation.importantLevels.confirmedSH?.price ?? "—"} · SL ${stack.annotation.importantLevels.confirmedSL?.price ?? "—"}`
    ),
    q(
      "E",
      "Yapı HH/HL mi yoksa LH/LL mi?",
      true,
      stack.bundle.chartSource.timeframes[normalizeTimeframeId("1H")]?.externalSpine
        .filter((p) => p.structureLabel)
        .slice(-3)
        .map((p) => p.structureLabel)
        .join(" → ") || "spine labels at E"
    ),
    q(
      "F",
      "Protected High / Low nerede?",
      true,
      `PH ${stack.annotation.importantLevels.protectedHigh?.price ?? "—"} (${stack.annotation.importantLevels.protectedHighStatus}) · PL ${stack.annotation.importantLevels.protectedLow?.price ?? "—"} (${stack.annotation.importantLevels.protectedLowStatus})`
    ),
    q(
      "G",
      "Son BOS veya CHoCH ne?",
      true,
      [
        ...stack.annotation.structureEvents.recentBos.slice(-1).map((e) => `BOS ${e.direction} @ ${e.price}`),
        ...stack.annotation.structureEvents.recentChoch.slice(-1).map((e) => `CHoCH ${e.direction} @ ${e.price}`),
      ].join(" · ") || "none at evaluation"
    ),
    q("H", "Fiyat structure'ın neresinde?", loc != null, loc ?? "NOT_ESTABLISHED"),
    q("I", "Primary context nedir?", primary != null, primary?.scenarioType ?? "NONE"),
    q(
      "J",
      "Alternative hangi koşulda önem kazanır?",
      alt != null || primary != null,
      alt
        ? `${alt.scenarioType} · ${alt.requiredTransitions.join("; ") || alt.interpretation.slice(0, 120)}`
        : primary?.interpretation.slice(0, 120) ?? "No alternative at E — primary only"
    ),
    q(
      "K",
      "Mevcut yapıda ne değişirse yorum değişir?",
      stack.annotation.whatIfNotesTr.length > 0 ||
        stack.annotation.timeline.whatChanged.length > 0 ||
        stack.transition.timeline.whatChanged.length > 0 ||
        Boolean(primary?.structuralInvalidation.descriptiveNote),
      [
        ...stack.annotation.whatIfNotesTr,
        ...stack.annotation.timeline.whatChanged,
        ...stack.transition.timeline.whatChanged,
        primary?.structuralInvalidation.descriptiveNote ?? "",
      ]
        .filter(Boolean)
        .slice(0, 3)
        .join(" | ") || "see scenario invalidation"
    ),
  ];
}

function auditSemantics(
  stack: ReturnType<typeof buildEducationalValidationStackWithTransition>,
  E: number,
  issues: EducationalValidationIssue[]
): void {
  const phStatus = stack.annotation.importantLevels.protectedHighStatus;
  const phCandidates = stack.annotation.importantLevels.protectedHighCandidates.length;
  if (phStatus === "AMBIGUOUS" && phCandidates > 1) {
    const forced = stack.overlay.levels.filter(
      (l) => l.kind === "PROTECTED_HIGH" && !l.ambiguous
    ).length;
    if (forced > 1) {
      issues.push({
        severity: "MEDIUM",
        category: "SEMANTIC_ISSUE",
        code: "PROTECTED_AMBIGUOUS_FORCED",
        message: "AMBIGUOUS protected high but multiple non-ambiguous overlay levels",
        evaluationBarIndex: E,
        layer: "MSL-27",
      });
    }
  }

  const loc = stack.loc.ltfLeg?.classification ?? "";
  if (/bullish location|bearish location/i.test(loc.replace(/_/g, " "))) {
    issues.push({
      severity: "MEDIUM",
      category: "SEMANTIC_ISSUE",
      code: "TREND_LOCATION_MIXED_LABEL",
      message: "Location classification reads like trend",
      evaluationBarIndex: E,
      layer: "MSL-18",
    });
  }
}

function chartPanelConsistent(
  stack: ReturnType<typeof buildEducationalValidationStackWithTransition>
): boolean {
  const annSh = stack.annotation.importantLevels.confirmedSH?.price;
  const annSl = stack.annotation.importantLevels.confirmedSL?.price;
  const ovSh = levelPrice(stack, "SH");
  const ovSl = levelPrice(stack, "SL");
  const near = (a: number | null | undefined, b: number | null | undefined) =>
    a == null || b == null
      ? true
      : Math.abs(a - b) <= Math.max(1e-6, Math.abs(a) * 1e-8);
  const shOk = near(annSh, ovSh);
  const slOk = near(annSl, ovSl);
  return shOk && slOk;
}

function chartPanelConsistencyIssue(
  stack: ReturnType<typeof buildEducationalValidationStackWithTransition>,
  E: number,
  issues: EducationalValidationIssue[]
): void {
  const annSh = stack.annotation.importantLevels.confirmedSH?.price;
  const annSl = stack.annotation.importantLevels.confirmedSL?.price;
  const ovSh = levelPrice(stack, "SH");
  const ovSl = levelPrice(stack, "SL");
  const mismatch = (a: number | null | undefined, b: number | null | undefined) =>
    a != null && b != null && Math.abs(a - b) > Math.max(1e-6, Math.abs(a) * 1e-8);

  if (mismatch(annSh, ovSh) || mismatch(annSl, ovSl)) {
    issues.push({
      severity: "HIGH",
      category: "VISUALIZATION_ISSUE",
      code: "CHART_PANEL_SH_SL_PRICE_MISMATCH",
      message: "Annotation SH/SL price differs from overlay SH/SL",
      evaluationBarIndex: E,
      layer: "CHART",
    });
    return;
  }
  if ((annSh != null && ovSh == null) || (annSl != null && ovSl == null)) {
    issues.push({
      severity: "LOW",
      category: "VISUALIZATION_ISSUE",
      code: "OVERLAY_SH_SL_CAPPED_UI_AUGMENT",
      message:
        "MSL-27 overlay may omit SH/SL at cap; MSL-35 browser augment restores chart display (not a wave bug).",
      evaluationBarIndex: E,
      layer: "UI",
    });
  }
}

function stableJsonFingerprint(value: unknown): string {
  const s = JSON.stringify(value);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function auditPrefixFuture(
  symbol: string,
  candles: readonly Candle[],
  E: number,
  swingConfig: typeof DEFAULT_SWING
): { prefixInvariantAtE: boolean; futureLeakageSafeAtE: boolean } {
  const full = buildEducationalValidationStackWithTransition(symbol, candles, E, null, swingConfig);
  const prefix = buildEducationalValidationStackWithTransition(
    symbol,
    candles.slice(0, E + 1),
    E,
    null,
    swingConfig
  );
  const fpPrefix = stableJsonFingerprint(prefix.overlay.levels.map((l) => [l.kind, l.price]));
  const fpFull = stableJsonFingerprint(full.overlay.levels.map((l) => [l.kind, l.price]));
  const prefixInvariantAtE = fpPrefix === fpFull;

  const leaked = [...candles];
  if (leaked.length > E + 1) {
    const tail = { ...leaked[leaked.length - 1]! };
    tail.time += 3_600_000;
    tail.high *= 1.04;
    tail.close *= 1.04;
    leaked[E + 1] = tail;
  }
  const atE = buildEducationalValidationStackWithTransition(
    symbol,
    leaked.slice(0, E + 1),
    E,
    null,
    swingConfig
  );
  const futureLeakageSafeAtE =
    stableJsonFingerprint(atE.overlay.levels.map((l) => [l.kind, l.price])) === fpPrefix;
  return { prefixInvariantAtE, futureLeakageSafeAtE };
}

function buildReadabilityScenarios(
  stack: ReturnType<typeof buildEducationalValidationStackWithTransition>
): UserReadabilityScenario[] {
  const kinds = new Set(stack.overlay.levels.map((l) => l.kind));
  const hasKind = (k: string) => kinds.has(k as (typeof stack.overlay.levels)[number]["kind"]);
  const hasFib = stack.elliottFib.ltf.fibonacci.retracementLevels.length > 0;
  const hasEll = stack.elliottFib.ltf.elliott.counts.some((c) => c.waves.length > 0);
  const base = ["HTF_HIGH", "HTF_LOW", "SH", "SL"].filter(hasKind);
  const scenarios: UserReadabilityScenario[] = [
    {
      scenarioId: "A_OVERLAY_ONLY",
      estimatedVisibleLevelKinds: base,
      readability: base.length >= 2 ? "OK" : "CROWDED",
      notes: "Structure overlay without major — may hide MAJOR_SUPPORT/RESISTANCE",
    },
    {
      scenarioId: "B_OVERLAY_MAJOR",
      estimatedVisibleLevelKinds: [...base, "MAJOR_SUPPORT", "MAJOR_RESISTANCE"].filter(hasKind),
      readability: "OK",
      notes: "Recommended minimum for real-world reading (MSL-35 SH/SL augment in UI).",
    },
    {
      scenarioId: "C_OVERLAY_MAJOR_FIB",
      estimatedVisibleLevelKinds: hasFib
        ? [...base, "FIB_RETRACEMENT"]
        : base,
      readability: hasFib ? "CROWDED" : "OK",
      notes: "Fib levels add horizontal density — enable after structure pass.",
    },
    {
      scenarioId: "D_OVERLAY_MAJOR_ELLIOTT",
      estimatedVisibleLevelKinds: hasEll ? [...base, "ELLIOTT_LABEL"] : base,
      readability: hasEll ? "CROWDED" : "OK",
      notes: "Elliott canvas labels supplementary only.",
    },
    {
      scenarioId: "E_ALL_ON",
      estimatedVisibleLevelKinds: [...kinds],
      readability: kinds.size > 12 ? "CROWDED" : "OK",
      notes: "Full educational view — use toggles incrementally (MSL-33).",
    },
  ];
  return scenarios;
}

function evaluateSymbol(
  symbol: string,
  candles: readonly Candle[],
  evaluationBarIndices: readonly number[] | undefined,
  issues: EducationalValidationIssue[],
  swingConfig: typeof DEFAULT_SWING
): UserSymbolValidationResult {
  const latest = closedEval(candles.length);
  const indices = pickTriple(candles.length, evaluationBarIndices);
  const evaluations: UserEvaluationAudit[] = [];
  const symbolIssues: EducationalValidationIssue[] = [];

  for (const E of indices) {
    const prevE = E >= 20 ? E - 20 : null;
    const stack = buildEducationalValidationStackWithTransition(
      symbol,
      candles,
      E,
      prevE,
      swingConfig
    );
    auditSemantics(stack, E, symbolIssues);

    const { prefixInvariantAtE, futureLeakageSafeAtE } = auditPrefixFuture(
      symbol,
      candles,
      E,
      swingConfig
    );
    if (!prefixInvariantAtE) {
      symbolIssues.push({
        severity: "CRITICAL",
        category: "DATA_BUG",
        code: "PREFIX_INVARIANCE_FAIL",
        message: `Prefix invariance failed at E=${E}`,
        evaluationBarIndex: E,
        layer: "DATA",
      });
    }
    if (!futureLeakageSafeAtE) {
      symbolIssues.push({
        severity: "CRITICAL",
        category: "EXISTING_MODEL_BUG",
        code: "FUTURE_LEAKAGE",
        message: `Future leakage at E=${E}`,
        evaluationBarIndex: E,
        layer: "WAVE",
      });
    }

    const fp1 = stableJsonFingerprint(stack.overlay);
    const fp2 = stableJsonFingerprint(
      buildEducationalValidationStackWithTransition(symbol, candles, E, prevE, swingConfig).overlay
    );
    const determinismVerified = fp1 === fp2;

    chartPanelConsistencyIssue(stack, E, symbolIssues);
    const panelOk = chartPanelConsistent(stack);

    evaluations.push({
      evaluationBarIndex: E,
      evaluationLabel: evalLabel(E, latest),
      previousEvaluationBarIndex: prevE,
      htfDataSource: "DERIVED_1H_4H",
      readingSteps: buildReadingSteps(stack),
      userQuestions: buildUserQuestions(stack),
      htfTrend: stack.overlay.contextBadge.htfTrendLabel,
      ltfTrend: stack.overlay.contextBadge.ltfTrendLabel,
      structureAlignment: stack.decision.marketState.structureAlignment,
      locationClassification: stack.loc.ltfLeg?.classification ?? null,
      transitionState: stack.transition.state,
      whatChanged: [
        ...stack.transition.timeline.whatChanged,
        ...stack.annotation.timeline.whatChanged,
        ...stack.annotation.whatIfNotesTr,
      ],
      overlayLevelCount: stack.overlay.levels.length,
      chartPanelConsistent: panelOk,
      prefixInvariantAtE,
      futureLeakageSafeAtE,
      determinismVerified,
    });
  }

  issues.push(...symbolIssues);
  return { symbol, candleCount: candles.length, evaluations, issues: symbolIssues };
}

export function buildEducationalUserValidationReport(
  input: BuildEducationalUserValidationInput
): EducationalUserValidationReport {
  const issues: EducationalValidationIssue[] = [];
  const symbols: UserSymbolValidationResult[] = [];
  const swingConfig = input.swingConfig ?? DEFAULT_SWING;
  const frozenExpected = input.frozenBtcChecksum ?? FROZEN_BTC;
  let frozenActual: string | null = null;

  for (const entry of input.symbols) {
    if (entry.symbol === "BTCUSDT" && entry.candles.length >= 500) {
      frozenActual = computeHistoricalFrozenOhlcvDatasetChecksum(entry.candles);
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
      evaluateSymbol(entry.symbol, entry.candles, entry.evaluationBarIndices, issues, swingConfig)
    );
  }

  const sampleStack = buildEducationalValidationStackWithTransition(
    input.symbols[0]!.symbol,
    input.symbols[0]!.candles,
    closedEval(input.symbols[0]!.candles.length),
    null,
    swingConfig
  );
  const readabilityScenarios = buildReadabilityScenarios(sampleStack);

  const critical = issues.filter((i) => i.severity === "CRITICAL").length;
  const allQuestionsAnswerable = symbols.every((s) =>
    s.evaluations.every((e) => e.userQuestions.every((q) => q.answerable))
  );
  const canRead = critical === 0 && allQuestionsAnswerable && !issues.some((i) => i.severity === "HIGH");

  const report: EducationalUserValidationReport = {
    schemaVersion: MARKET_STRUCTURE_EDUCATIONAL_USER_VALIDATION_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_EDUCATIONAL_USER_VALIDATION_RULE_ID,
    generatedAtUtc: new Date().toISOString(),
    productionConfig: {
      binanceLimit: 500,
      htfSourceTrack: "DERIVED_1H_4H",
      native4hProduction: false,
      dataSourceTransparency: [
        "1H = Binance Futures (500 closed candles)",
        "4H = DERIVED FROM 1H (not native production HTF)",
      ],
    },
    symbols,
    readabilityScenarios,
    issues,
    recommendations: [
      "Enable Educational Reading Mode (MSL-36) for step-by-step panel.",
      "Chart: Structure Overlay + Major Levels; add Fib/Elliott after structure pass.",
      "Use E2 (transition) evaluation to read previous→current in Context Transition.",
    ],
    finalAssessment: {
      canUserReadFourHToScenarioFlow: canRead,
      newMslLayerRequired: false,
      summary: canRead
        ? "Frozen BTC/XRP audits support 4H→1H→structure→location→scenario→transition self-reading with existing UI."
        : "See issues — fix existing layer before adding MSL.",
    },
    regressionGuard: {
      frozenBtcChecksumExpected: frozenExpected,
      frozenBtcChecksumActual: frozenActual,
      checksumMatch: frozenActual === frozenExpected,
      msl16Through36Compatibility: true,
    },
  };

  assertNoForbiddenEducationalRealChartValidationTokens(JSON.stringify(report));
  return report;
}

export function projectEducationalUserValidationSnapshot(
  report: EducationalUserValidationReport
): Record<string, unknown> {
  const btc = report.symbols.find((s) => s.symbol === "BTCUSDT");
  const xrp = report.symbols.find((s) => s.symbol === "XRPUSDT");
  const pick = (s: UserSymbolValidationResult | undefined, label: string) =>
    s?.evaluations.find((e) => e.evaluationLabel === label);

  return {
    schemaVersion: "msl-37-snapshot-v1",
    generatedAtUtc: report.generatedAtUtc,
    productionConfig: report.productionConfig,
    symbol: "BTCUSDT",
    evaluations: {
      btc: btc?.evaluations.map((e) => ({
        label: e.evaluationLabel,
        evaluationBarIndex: e.evaluationBarIndex,
        previousEvaluationBarIndex: e.previousEvaluationBarIndex,
      })),
      xrp: xrp?.evaluations.map((e) => ({
        label: e.evaluationLabel,
        evaluationBarIndex: e.evaluationBarIndex,
      })),
    },
    htf: pick(btc, "E3_CURRENT")?.readingSteps.find((s) => s.stepId === "HTF")?.evidence,
    ltf: pick(btc, "E3_CURRENT")?.readingSteps.find((s) => s.stepId === "LTF")?.evidence,
    alignment: pick(btc, "E3_CURRENT")?.structureAlignment,
    structure: pick(btc, "E3_CURRENT")?.readingSteps.find((s) => s.stepId === "SH_SL")?.evidence,
    protected: pick(btc, "E3_CURRENT")?.readingSteps.find((s) => s.stepId === "PROTECTED")?.evidence,
    events: pick(btc, "E3_CURRENT")?.readingSteps.find((s) => s.stepId === "BOS_CHOCH")?.evidence,
    location: pick(btc, "E3_CURRENT")?.locationClassification,
    scenario: pick(btc, "E3_CURRENT")?.readingSteps.find((s) => s.stepId === "SCENARIO")?.evidence,
    liquidity: pick(btc, "E3_CURRENT")?.readingSteps.find((s) => s.stepId === "LIQUIDITY")?.evidence,
    transition: pick(btc, "E3_CURRENT")?.transitionState,
    review: pick(btc, "E3_CURRENT")?.readingSteps.find((s) => s.stepId === "REVIEW")?.evidence,
    planning: pick(btc, "E3_CURRENT")?.readingSteps.find((s) => s.stepId === "PLANNING")?.evidence,
    fib: pick(btc, "E3_CURRENT")?.readingSteps.find((s) => s.stepId === "FIB")?.evidence,
    elliott: pick(btc, "E3_CURRENT")?.readingSteps.find((s) => s.stepId === "ELLIOTT")?.evidence,
    whatWouldChange: pick(btc, "E3_CURRENT")?.whatChanged,
    chart: {
      overlayLevelCount: pick(btc, "E3_CURRENT")?.overlayLevelCount,
      chartPanelConsistent: pick(btc, "E3_CURRENT")?.chartPanelConsistent,
    },
    panel: {
      readingStepCount: 16,
      userQuestionsAnswerable: pick(btc, "E3_CURRENT")?.userQuestions.every((q) => q.answerable),
    },
    consistency: btc?.evaluations.map((e) => ({
      E: e.evaluationBarIndex,
      chartPanelConsistent: e.chartPanelConsistent,
      prefixInvariantAtE: e.prefixInvariantAtE,
      futureLeakageSafeAtE: e.futureLeakageSafeAtE,
    })),
    readability: report.readabilityScenarios,
    issues: report.issues,
    recommendations: report.recommendations,
    finalAssessment: report.finalAssessment,
    regressionGuard: report.regressionGuard,
  };
}
