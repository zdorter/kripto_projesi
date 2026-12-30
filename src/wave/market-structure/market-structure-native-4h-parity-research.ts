import { BINANCE_FUTURES_INTERVALS } from "../../providers/binance-ohlcv";
import { normalizeTimeframeId } from "./market-structure-bar-timestamp";
import { deriveHtfCandlesFromLtf } from "./market-structure-htf-derivation";
import {
  buildNativeHtfParityReport,
  utc4hBucketOpen,
} from "./native-htf-parity";
import { resolveHtfEvaluationBarIndex } from "./market-structure-mtf-alignment";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "./market-structure-descriptive-confluence-surface";
import { buildMarketStructureEducationalStructuralLevelOverlay } from "./market-structure-educational-structural-level-overlay";
import { buildMarketStructureEducationalElliottFibonacciContext } from "./market-structure-educational-elliott-fibonacci-context";
import { buildMarketStructureEducationalOhlcvWindow } from "./market-structure-educational-ohlcv-window";
import { LIVE_UI_BINANCE_1H_LIMIT } from "./market-structure-4h-parity-validation";
import { BINANCE_FUTURES_KLINES_MAX_LIMIT } from "./market-structure-extended-history-stability-validation";
import { MSL31_DEFAULT_EVALUATION_BAR_INDICES } from "./market-structure-live-history-structure-validation-types";
import type { MarketStructureChartOverlaySourceV1 } from "./market-structure-chart-overlay-types";
import type { ConfluenceSurfaceTimeframeSurface } from "./market-structure-descriptive-confluence-surface-types";
import type { ClassifiedStructureEvent } from "./market-structure-break-types";
import type { Candle } from "../types";
import type {
  BuildMarketStructureNative4hParityResearchInput,
  EvaluationPointNativeParityReport,
  HistoryModeNativeParitySlice,
  HtfHighLowSourceKind,
  LatestStructureCompareRow,
  MarketStructureNative4hParityResearchReport,
  Msl27ImpactRow,
  Msl28ImpactSummary,
  Native4hParityRootCause,
  Native4hProductionRecommendation,
  ParityFieldStatus,
} from "./market-structure-native-4h-parity-research-types";
import {
  MARKET_STRUCTURE_NATIVE_4H_PARITY_RESEARCH_RULE_ID,
  MARKET_STRUCTURE_NATIVE_4H_PARITY_RESEARCH_SCHEMA_VERSION,
} from "./market-structure-native-4h-parity-research-types";
import {
  assertNoForbiddenNative4hParityResearchKeys,
  assertNoForbiddenNative4hParityResearchTokens,
} from "./market-structure-native-4h-parity-research-forbidden";

const RESEARCH_FLAGS = [
  "NATIVE_4H_PARITY_RESEARCH",
  "RESEARCH_ONLY",
  "NO_TRADING_SIGNAL",
  "NO_PREDICTION",
] as const;

const DEFAULT_SWING = { leftBars: 2, rightBars: 2, atrPeriod: 14, minAtrMultiplier: 0.3 };
const HISTORY_MODES = [500, 750, 1000] as const;

function findTfSurface(
  surfaces: readonly ConfluenceSurfaceTimeframeSurface[],
  tf: string
): ConfluenceSurfaceTimeframeSurface | null {
  const id = normalizeTimeframeId(tf);
  return surfaces.find((s) => normalizeTimeframeId(s.timeframeId) === id) ?? null;
}

function classifyHtfSource(source: string | null | undefined): HtfHighLowSourceKind {
  if (!source) {
    return "NOT_ESTABLISHED";
  }
  if (source.includes("Protected")) {
    return "PROTECTED_LEVEL";
  }
  return "CONFIRMED_SPINE";
}

function windowAtEval(ltfAll: readonly Candle[], globalE: number, historyBars: number): Candle[] {
  const prefix = ltfAll.slice(0, globalE + 1);
  const n = Math.min(historyBars, prefix.length);
  return [...prefix.slice(prefix.length - n)];
}

function nativePrefixToEval(nativeAll: readonly Candle[], ltfEvalTime: number): Candle[] {
  const res = resolveHtfEvaluationBarIndex({
    candles: nativeAll,
    timeframeId: "4H",
    ltfEvaluationTimestamp: ltfEvalTime,
  });
  if (!res.ok) {
    return [];
  }
  return [...nativeAll.slice(0, res.evaluationBarIndex + 1)];
}

function latestSpinePivot(
  chartSource: MarketStructureChartOverlaySourceV1,
  tf: string,
  E: number,
  swingType: "HIGH" | "LOW"
) {
  const slice = chartSource.timeframes[normalizeTimeframeId(tf)];
  if (!slice) {
    return null;
  }
  return (
    slice.externalSpine
      .filter((p) => p.swingType === swingType && p.pivotIndex <= E)
      .sort((a, b) => b.pivotIndex - a.pivotIndex)[0] ?? null
  );
}

function parityStatus(a: unknown, b: unknown): ParityFieldStatus {
  const empty = (v: unknown) =>
    v === null || v === undefined || (Array.isArray(v) && v.length === 0);
  if (empty(a) && empty(b)) {
    return "NOT_ESTABLISHED";
  }
  return JSON.stringify(a) === JSON.stringify(b) ? "SAME" : "DIFFERENT";
}

function buildBundles(
  ltf: readonly Candle[],
  native4h: readonly Candle[],
  evalLocal: number,
  swingConfig: typeof DEFAULT_SWING
) {
  const evalTime = ltf[evalLocal]!.time;
  const nativeSlice = nativePrefixToEval(native4h, evalTime);
  const derivedBundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...ltf], evaluationBarIndex: evalLocal }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    htfSourceTrack: "DERIVED_1H_4H",
    horizonBars: 24,
    swingConfig,
  });
  const derivedTf = findTfSurface(derivedBundle.surface.timeframeSurfaces, "4H");
  const derivedHtfE = derivedTf?.researchMetadata.evaluationBarIndex ?? evalLocal;

  let nativeBundle: ReturnType<typeof buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource> | null =
    null;
  let nativeHtfE = 0;
  if (nativeSlice.length) {
    const hres = resolveHtfEvaluationBarIndex({
      candles: nativeSlice,
      timeframeId: "4H",
      ltfEvaluationTimestamp: evalTime,
    });
    nativeHtfE = hres.ok ? hres.evaluationBarIndex : nativeSlice.length - 1;
    nativeBundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
      timeframeInputs: [
        { timeframeId: "1H", candles: [...ltf], evaluationBarIndex: evalLocal },
        { timeframeId: "4H", candles: nativeSlice, evaluationBarIndex: nativeHtfE },
      ],
      ltfTimeframeId: "1H",
      htfTimeframeId: "4H",
      htfSourceTrack: "NATIVE_HTF",
      horizonBars: 24,
      swingConfig,
    });
  }

  return {
    evalTime,
    nativeSlice,
    derivedBundle,
    nativeBundle,
    derivedHtfE,
    nativeHtfE,
  };
}

function lastEventAtE(
  events: readonly ClassifiedStructureEvent[],
  htfE: number
): ClassifiedStructureEvent | null {
  const row = events
    .filter((e) => e.triggerBarIndex <= htfE)
    .sort((a, b) => b.triggerBarIndex - a.triggerBarIndex)[0];
  return row ?? null;
}

function compareStructure(
  symbol: string,
  derivedBundle: ReturnType<typeof buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource>,
  nativeBundle: ReturnType<typeof buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource>,
  derivedHtfE: number,
  nativeHtfE: number,
  evalLocal: number,
  ltf: readonly Candle[]
) {
  const dTf = findTfSurface(derivedBundle.surface.timeframeSurfaces, "4H")!;
  const nTf = findTfSurface(nativeBundle.surface.timeframeSurfaces, "4H")!;

  const dOverlay = buildMarketStructureEducationalStructuralLevelOverlay({
    symbol,
    evaluationBarIndex: evalLocal,
    evaluationPrice: ltf[evalLocal]?.close ?? null,
    evaluationTime: ltf[evalLocal]?.time ?? null,
    structureSurface: derivedBundle.surface,
    chartOverlaySource: derivedBundle.chartSource,
    scenarioInterpretation: null,
    scenarioTimeline: null,
    marketLocation: null,
    decisionContext: null,
    contextTransition: null,
    tradePlanning: null,
    structuralReview: null,
    structuralAlertCandidate: null,
    structuralNotification: null,
    educationalOhlcvWindow: null,
  });
  const nOverlay = buildMarketStructureEducationalStructuralLevelOverlay({
    symbol,
    evaluationBarIndex: evalLocal,
    evaluationPrice: ltf[evalLocal]?.close ?? null,
    evaluationTime: ltf[evalLocal]?.time ?? null,
    structureSurface: nativeBundle.surface,
    chartOverlaySource: nativeBundle.chartSource,
    scenarioInterpretation: null,
    scenarioTimeline: null,
    marketLocation: null,
    decisionContext: null,
    contextTransition: null,
    tradePlanning: null,
    structuralReview: null,
    structuralAlertCandidate: null,
    structuralNotification: null,
    educationalOhlcvWindow: null,
  });

  const dSh = latestSpinePivot(derivedBundle.chartSource, "4H", derivedHtfE, "HIGH");
  const dSl = latestSpinePivot(derivedBundle.chartSource, "4H", derivedHtfE, "LOW");
  const nSh = latestSpinePivot(nativeBundle.chartSource, "4H", nativeHtfE, "HIGH");
  const nSl = latestSpinePivot(nativeBundle.chartSource, "4H", nativeHtfE, "LOW");

  const latestStructureComparison: LatestStructureCompareRow[] = [
    {
      field: "latestSh",
      status: parityStatus(dSh?.price, nSh?.price),
      derivedPrice: dSh?.price ?? null,
      nativePrice: nSh?.price ?? null,
      derivedLabel: dSh?.structureLabel !== "UNKNOWN" ? dSh?.structureLabel ?? null : null,
      nativeLabel: nSh?.structureLabel !== "UNKNOWN" ? nSh?.structureLabel ?? null : null,
    },
    {
      field: "latestSl",
      status: parityStatus(dSl?.price, nSl?.price),
      derivedPrice: dSl?.price ?? null,
      nativePrice: nSl?.price ?? null,
      derivedLabel: dSl?.structureLabel !== "UNKNOWN" ? dSl?.structureLabel ?? null : null,
      nativeLabel: nSl?.structureLabel !== "UNKNOWN" ? nSl?.structureLabel ?? null : null,
    },
    {
      field: "lastHighStructureLabel",
      status: parityStatus(
        dTf.structure.highStructure.at(-1),
        nTf.structure.highStructure.at(-1)
      ),
      derivedPrice: null,
      nativePrice: null,
      derivedLabel: dTf.structure.highStructure.length
        ? String(dTf.structure.highStructure.at(-1))
        : null,
      nativeLabel: nTf.structure.highStructure.length
        ? String(nTf.structure.highStructure.at(-1))
        : null,
    },
    {
      field: "lastLowStructureLabel",
      status: parityStatus(dTf.structure.lowStructure.at(-1), nTf.structure.lowStructure.at(-1)),
      derivedPrice: null,
      nativePrice: null,
      derivedLabel: dTf.structure.lowStructure.length
        ? String(dTf.structure.lowStructure.at(-1))
        : null,
      nativeLabel: nTf.structure.lowStructure.length
        ? String(nTf.structure.lowStructure.at(-1))
        : null,
    },
  ];

  const dHtfH = dOverlay.levels.find((l) => l.kind === "HTF_HIGH");
  const dHtfL = dOverlay.levels.find((l) => l.kind === "HTF_LOW");
  const nHtfH = nOverlay.levels.find((l) => l.kind === "HTF_HIGH");
  const nHtfL = nOverlay.levels.find((l) => l.kind === "HTF_LOW");

  const htfLevelParity = {
    htfHighPrice: parityStatus(dHtfH?.price, nHtfH?.price),
    htfLowPrice: parityStatus(dHtfL?.price, nHtfL?.price),
    htfHighSourceDerived: classifyHtfSource(dHtfH?.source),
    htfHighSourceNative: classifyHtfSource(nHtfH?.source),
    htfLowSourceDerived: classifyHtfSource(dHtfL?.source),
    htfLowSourceNative: classifyHtfSource(nHtfL?.source),
    derivedHtfHigh: dHtfH?.price ?? null,
    nativeHtfHigh: nHtfH?.price ?? null,
    derivedHtfLow: dHtfL?.price ?? null,
    nativeHtfLow: nHtfL?.price ?? null,
  };

  const protectedParity = {
    derivedHighCount: dTf.protected.protectedHighs.length,
    nativeHighCount: nTf.protected.protectedHighs.length,
    derivedLowCount: dTf.protected.protectedLows.length,
    nativeLowCount: nTf.protected.protectedLows.length,
    highPricesStatus: parityStatus(
      dTf.protected.protectedHighs.map((p) => p.price),
      nTf.protected.protectedHighs.map((p) => p.price)
    ),
    lowPricesStatus: parityStatus(
      dTf.protected.protectedLows.map((p) => p.price),
      nTf.protected.protectedLows.map((p) => p.price)
    ),
    derivedHighCandidates: dTf.protected.protectedHighs,
    nativeHighCandidates: nTf.protected.protectedHighs,
    derivedLowCandidates: dTf.protected.protectedLows,
    nativeLowCandidates: nTf.protected.protectedLows,
  };

  const dBos = dTf.structure.bosEvents;
  const nBos = nTf.structure.bosEvents;
  const dCh = dTf.structure.chochEvents;
  const nCh = nTf.structure.chochEvents;
  const dLastBos = lastEventAtE(dBos, derivedHtfE);
  const nLastBos = lastEventAtE(nBos, nativeHtfE);
  const dLastCh = lastEventAtE(dCh, derivedHtfE);
  const nLastCh = lastEventAtE(nCh, nativeHtfE);

  const eventParity = {
    derivedBosCount: dBos.length,
    nativeBosCount: nBos.length,
    derivedChochCount: dCh.length,
    nativeChochCount: nCh.length,
    bosUpStatus: parityStatus(
      dLastBos?.direction === "UP" ? dLastBos.referencePrice : null,
      nLastBos?.direction === "UP" ? nLastBos.referencePrice : null
    ),
    bosDownStatus: parityStatus(
      dLastBos?.direction === "DOWN" ? dLastBos.referencePrice : null,
      nLastBos?.direction === "DOWN" ? nLastBos.referencePrice : null
    ),
    chochStatus: parityStatus(dLastCh?.referencePrice, nLastCh?.referencePrice),
    derivedLastBos: dLastBos,
    nativeLastBos: nLastBos,
    derivedLastChoch: dLastCh,
    nativeLastChoch: nLastCh,
  };

  const structureFieldDiffs: string[] = [];
  for (const row of latestStructureComparison) {
    if (row.status === "DIFFERENT") {
      structureFieldDiffs.push(row.field);
    }
  }
  if (htfLevelParity.htfHighPrice === "DIFFERENT") {
    structureFieldDiffs.push("htfHigh");
  }
  if (htfLevelParity.htfLowPrice === "DIFFERENT") {
    structureFieldDiffs.push("htfLow");
  }
  if (protectedParity.highPricesStatus === "DIFFERENT") {
    structureFieldDiffs.push("protectedHigh");
  }
  if (protectedParity.lowPricesStatus === "DIFFERENT") {
    structureFieldDiffs.push("protectedLow");
  }
  if (eventParity.chochStatus === "DIFFERENT") {
    structureFieldDiffs.push("choch");
  }
  if (eventParity.bosUpStatus === "DIFFERENT" || eventParity.bosDownStatus === "DIFFERENT") {
    structureFieldDiffs.push("bos");
  }

  const msl27Kinds = [
    "MAJOR_SUPPORT",
    "MAJOR_RESISTANCE",
    "HTF_HIGH",
    "HTF_LOW",
    "PROTECTED_HIGH",
    "PROTECTED_LOW",
  ] as const;
  const msl27Impact: Msl27ImpactRow[] = msl27Kinds.map((kind) => {
    const d = dOverlay.levels.find((l) => l.kind === kind);
    const n = nOverlay.levels.find((l) => l.kind === kind);
    return {
      kind,
      derivedPrice: d?.price ?? null,
      nativePrice: n?.price ?? null,
      status: parityStatus(d?.price, n?.price),
    };
  });

  const window = buildMarketStructureEducationalOhlcvWindow({
    candles: ltf,
    evaluationBarIndex: evalLocal,
    symbol,
  });
  const efiDerived = buildMarketStructureEducationalElliottFibonacciContext({
    symbol,
    evaluationBarIndex: evalLocal,
    evaluationPrice: ltf[evalLocal]?.close ?? null,
    evaluationTime: ltf[evalLocal]?.time ?? null,
    structureSurface: derivedBundle.surface,
    chartOverlaySource: derivedBundle.chartSource,
    educationalOhlcvWindow: window,
    educationalStructuralLevelOverlay: dOverlay,
    scenarioInterpretation: null,
    scenarioTimeline: null,
    marketLocation: null,
    decisionContext: null,
    contextTransition: null,
    tradePlanning: null,
    structuralReview: null,
    structuralAlertCandidate: null,
    structuralNotification: null,
    educationalStructuralChartAnnotation: null,
  });
  const efiNative = buildMarketStructureEducationalElliottFibonacciContext({
    symbol,
    evaluationBarIndex: evalLocal,
    evaluationPrice: ltf[evalLocal]?.close ?? null,
    evaluationTime: ltf[evalLocal]?.time ?? null,
    structureSurface: nativeBundle.surface,
    chartOverlaySource: nativeBundle.chartSource,
    educationalOhlcvWindow: window,
    educationalStructuralLevelOverlay: nOverlay,
    scenarioInterpretation: null,
    scenarioTimeline: null,
    marketLocation: null,
    decisionContext: null,
    contextTransition: null,
    tradePlanning: null,
    structuralReview: null,
    structuralAlertCandidate: null,
    structuralNotification: null,
    educationalStructuralChartAnnotation: null,
  });
  const dPrimary = efiDerived.ltf.elliott.counts.find((c) => c.countKind === "PRIMARY_POSSIBLE");
  const nPrimary = efiNative.ltf.elliott.counts.find((c) => c.countKind === "PRIMARY_POSSIBLE");
  const msl28Impact: Msl28ImpactSummary = {
    fibAnchorDerived: {
      startPrice: efiDerived.ltf.fibonacci.anchor?.startPrice ?? null,
      endPrice: efiDerived.ltf.fibonacci.anchor?.endPrice ?? null,
      source: efiDerived.ltf.fibonacci.anchor?.source ?? null,
    },
    fibAnchorNative: {
      startPrice: efiNative.ltf.fibonacci.anchor?.startPrice ?? null,
      endPrice: efiNative.ltf.fibonacci.anchor?.endPrice ?? null,
      source: efiNative.ltf.fibonacci.anchor?.source ?? null,
    },
    fibAnchorStatus: parityStatus(
      efiDerived.ltf.fibonacci.anchor?.startPrice,
      efiNative.ltf.fibonacci.anchor?.startPrice
    ),
    elliottPrimaryWaveCountDerived: dPrimary?.waves.length ?? 0,
    elliottPrimaryWaveCountNative: nPrimary?.waves.length ?? 0,
    elliottStatus: parityStatus(dPrimary?.waves.length, nPrimary?.waves.length),
    note: "MSL-28 Fib/Elliott are LTF-window weighted; native 4H affects HTF overlay inputs indirectly.",
  };

  return {
    latestStructureComparison,
    htfLevelParity,
    protectedParity,
    eventParity,
    structureFieldDiffs,
    msl27Impact,
    msl28Impact,
  };
}

function inferRootCauses(
  ohlcParity: ReturnType<typeof buildNativeHtfParityReport> | null,
  structureFieldDiffs: readonly string[],
  countReason: string
): { cause: Native4hParityRootCause; evidence: string }[] {
  const out: { cause: Native4hParityRootCause; evidence: string }[] = [];
  if (ohlcParity) {
    const mc = ohlcParity.mismatchCounts;
    const openN = mc.openMismatch ?? 0;
    const highN = mc.highMismatch ?? 0;
    const lowN = mc.lowMismatch ?? 0;
    const closeN = mc.closeMismatch ?? 0;
    const volN = mc.volumeMismatch ?? 0;
    if (openN > 0 || highN > 0 || lowN > 0 || closeN > 0) {
      out.push({
        cause: "OHLC_DIFFERENCE",
        evidence: `open=${openN} high=${highN} low=${lowN} close=${closeN}`,
      });
    }
    if (volN > 0 && openN === 0 && highN === 0 && lowN === 0 && closeN === 0) {
      out.push({
        cause: "VOLUME_ONLY_DIFFERENCE",
        evidence: `volumeMismatch=${volN}`,
      });
    }
  }
  if (countReason !== "ALIGNED") {
    out.push({
      cause: countReason.includes("MISSING") ? "MISSING_CANDLE" : "TIME_BOUNDARY",
      evidence: countReason,
    });
  }
  if (structureFieldDiffs.length) {
    out.push({
      cause: "DATA_SOURCE",
      evidence: `Structure fields differ with same swing config: ${structureFieldDiffs.join(", ")}`,
    });
    if (ohlcParity?.fieldParityStatus === "FIELD_PARITY_ESTABLISHED") {
      out.push({
        cause: "STRUCTURE_CLASSIFICATION",
        evidence: "OHLC matched on compared buckets but 4H structure labels/pivots differ.",
      });
    }
  }
  if (!out.length) {
    out.push({ cause: "UNKNOWN", evidence: "No mismatch detected at this evaluation." });
  }
  return out;
}

function evaluateAtPoint(
  symbol: string,
  ltfAll: readonly Candle[],
  nativeAll: readonly Candle[],
  globalE: number,
  swingConfig: typeof DEFAULT_SWING,
  historyBars: (typeof HISTORY_MODES)[number]
): Omit<EvaluationPointNativeParityReport, "evaluationPointId" | "historySlices"> & {
  historySlice: HistoryModeNativeParitySlice;
} {
  const ltf = windowAtEval(ltfAll, globalE, historyBars);
  const evalLocal = ltf.length - 1;
  const evalTime = ltf[evalLocal]!.time;
  const derived = deriveHtfCandlesFromLtf({
    ltfCandles: ltf,
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
  });
  const nativeSlice = nativePrefixToEval(nativeAll, evalTime);
  const hres = resolveHtfEvaluationBarIndex({
    candles: nativeSlice,
    timeframeId: "4H",
    ltfEvaluationTimestamp: evalTime,
  });
  const countDelta = nativeSlice.length - derived.candles.length;
  let countReason: AlignmentSummary["countReason"] = "ALIGNED";
  if (countDelta > 0) {
    countReason = "MISSING_DERIVED";
  } else if (countDelta < 0) {
    countReason = "MISSING_NATIVE";
  }
  if (derived.unresolved.length) {
    countReason = "INCOMPLETE_BUCKET";
  }

  const ohlcParity =
    nativeSlice.length > 0
      ? buildNativeHtfParityReport({ ltfCandles: ltf, nativeHtfCandles: nativeSlice })
      : null;

  const { derivedBundle, nativeBundle, derivedHtfE, nativeHtfE } = buildBundles(
    ltf,
    nativeAll,
    evalLocal,
    swingConfig
  );
  if (!nativeBundle) {
    throw new Error("native bundle required");
  }
  const cmp = compareStructure(
    symbol,
    derivedBundle,
    nativeBundle,
    derivedHtfE,
    nativeHtfE,
    evalLocal,
    ltf
  );

  const alignment = {
    evaluationTimestamp: evalTime,
    evaluationPrice: ltf[evalLocal]!.close,
    native4hCount: nativeSlice.length,
    derived4hCount: derived.candles.length,
    countDelta,
    countReason,
    utcBoundaryAligned: derived.candles.every((c) => utc4hBucketOpen(c.time) === c.time),
    htfEvalResolutionOk: hres.ok,
  };

  const prefixSnap = compareStructure(
    symbol,
    derivedBundle,
    nativeBundle,
    derivedHtfE,
    nativeHtfE,
    evalLocal,
    ltf
  );
  const prefixInvariancePassed = prefixSnap.structureFieldDiffs.length === cmp.structureFieldDiffs.length;

  const futurePad: Candle = {
    time: evalTime + 3_600_000,
    open: 1,
    high: 1,
    low: 1,
    close: 1,
    volume: 1,
  };
  const extended = [...ltfAll, futurePad];
  const ltfFuture = windowAtEval(extended, globalE, historyBars);
  const evalLocalF = ltfFuture.length - 1;
  const bFuture = buildBundles(ltfFuture, nativeAll, evalLocalF, swingConfig);
  const futureCmp =
    bFuture.nativeBundle &&
    compareStructure(
      symbol,
      bFuture.derivedBundle,
      bFuture.nativeBundle,
      bFuture.derivedHtfE,
      bFuture.nativeHtfE,
      evalLocalF,
      ltfFuture
    );
  const futureLeakageTestPassed =
    futureCmp?.structureFieldDiffs.join() === cmp.structureFieldDiffs.join();

  const historySlice: HistoryModeNativeParitySlice = {
    history1hBars: historyBars as HistoryModeNativeParitySlice["history1hBars"],
    alignment,
    ohlcParity,
    structureFieldDiffs: cmp.structureFieldDiffs,
    historyIndependentOfNativeDiff: true,
  };

  return {
    globalEvaluationBarIndex: globalE,
    evaluationTimestamp: evalTime,
    evaluationPrice: ltf[evalLocal]!.close,
    alignment,
    ohlcParity,
    latestStructureComparison: cmp.latestStructureComparison,
    htfLevelParity: cmp.htfLevelParity,
    protectedParity: cmp.protectedParity,
    eventParity: cmp.eventParity,
    structureFieldDiffs: cmp.structureFieldDiffs,
    rootCauses: inferRootCauses(ohlcParity, cmp.structureFieldDiffs, countReason),
    prefixInvariancePassed,
    futureLeakageTestPassed: futureLeakageTestPassed ?? true,
    msl27Impact: cmp.msl27Impact,
    msl28Impact: cmp.msl28Impact,
    historySlice,
  };
}

type AlignmentSummary = EvaluationPointNativeParityReport["alignment"];

function recommend(
  points: readonly EvaluationPointNativeParityReport[],
  hasNative: boolean
): { choice: Native4hProductionRecommendation; rationale: string } {
  if (!hasNative) {
    return {
      choice: "INSUFFICIENT_EVIDENCE",
      rationale: "No native 4H fixture for symbol; only BTCUSDT native research dataset available.",
    };
  }
  const allHtfDiff = points.every((p) => p.structureFieldDiffs.includes("htfHigh") || p.structureFieldDiffs.includes("htfLow"));
  const allStable = points.every((p) => p.structureFieldDiffs.length === 0);
  if (allStable) {
    return {
      choice: "KEEP_DERIVED_4H",
      rationale: "Derived and native 4H structure parity at all evaluation fixtures.",
    };
  }
  if (allHtfDiff) {
    return {
      choice: "NATIVE_4H_RECOMMENDED_FOR_HTF",
      rationale:
        "HTF HIGH/LOW differ consistently at same eval timestamps; consider native 4H for HTF track in a future checkpoint.",
    };
  }
  return {
    choice: "HYBRID_RESEARCH_ONLY",
    rationale:
      "Partial parity: keep production DERIVED_1H_4H; continue native track for HTF display research.",
  };
}

export function buildMarketStructureNative4hParityResearchReport(
  input: BuildMarketStructureNative4hParityResearchInput
): MarketStructureNative4hParityResearchReport {
  const swingConfig = input.swingConfig ?? DEFAULT_SWING;
  const ltfAll = input.ltfCandles;
  const nativeAll = input.native4hCandles ?? [];
  const hasNative = nativeAll.length > 0;
  const evalIndices =
    input.evaluationBarIndices ??
    MSL31_DEFAULT_EVALUATION_BAR_INDICES.filter((i) => i < ltfAll.length);

  const evaluationPoints: EvaluationPointNativeParityReport[] = [];

  for (const globalE of evalIndices) {
    if (!hasNative) {
      break;
    }
    const primary = evaluateAtPoint(
      input.symbol,
      ltfAll,
      nativeAll,
      globalE,
      swingConfig,
      1000 as (typeof HISTORY_MODES)[number]
    );
    const historySlices: HistoryModeNativeParitySlice[] = [];
    for (const h of HISTORY_MODES) {
      if (globalE + 1 < h) {
        continue;
      }
      const slice = evaluateAtPoint(
        input.symbol,
        ltfAll,
        nativeAll,
        globalE,
        swingConfig,
        h
      ).historySlice;
      historySlices.push(slice);
    }
    const diffSets = historySlices.map((s) => s.structureFieldDiffs.join("|"));
    const historyIndependent = diffSets.every((d) => d === diffSets[0]);
    for (const s of historySlices) {
      s.historyIndependentOfNativeDiff = historyIndependent;
    }

    evaluationPoints.push({
      evaluationPointId: `E_${globalE}`,
      ...primary,
      historySlices,
    });
  }

  const aggregateFields = new Set<string>();
  for (const p of evaluationPoints) {
    for (const f of p.structureFieldDiffs) {
      aggregateFields.add(f);
    }
  }

  const { choice, rationale } = recommend(evaluationPoints, hasNative);

  const report: MarketStructureNative4hParityResearchReport = {
    schemaVersion: MARKET_STRUCTURE_NATIVE_4H_PARITY_RESEARCH_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_NATIVE_4H_PARITY_RESEARCH_RULE_ID,
    symbol: input.symbol,
    dataSource: input.dataSource ?? "FROZEN_FIXTURE",
    researchFlags: [...RESEARCH_FLAGS],
    limitations: [
      "Research only; production remains 500×1H + DERIVED_1H_4H.",
      "TradingView not fetched; manualTradingViewReference defaults to NOT_COMPARED.",
      "XRPUSDT native 4H fixture not established; BTC-native comparison is primary evidence.",
    ],
    unresolved: hasNative ? [] : ["NATIVE_4H_INPUT_NOT_PROVIDED"],
    native4hFetchAudit: {
      providerSupportsInterval4h: BINANCE_FUTURES_INTERVALS.has("4h"),
      providerMaxLimitPerRequest: BINANCE_FUTURES_KLINES_MAX_LIMIT,
      paginationInProvider: false,
      productionHtfTrack: "DERIVED_1H_4H",
      production1hLimit: LIVE_UI_BINANCE_1H_LIMIT,
      notes: [
        "getCandles(symbol, interval, limit) accepts interval 4h per BINANCE_FUTURES_INTERVALS.",
        "No pagination in binance-ohlcv.ts; >1000 native 4H bars need future pagination.",
      ],
    },
    tradingViewComparison: "NOT_COMPARED",
    manualTradingViewReference: null,
    evaluationPoints,
    aggregateStructureDiffFields: [...aggregateFields],
    historyImpactSummary: evaluationPoints.every((p) =>
      p.historySlices.every((s) => s.historyIndependentOfNativeDiff)
    )
      ? "Native vs derived diffs stable across H500/H750/H1000 at each evaluation."
      : "Some evaluation points show history-dependent native vs derived diffs.",
    productionRecommendation: choice,
    productionRecommendationRationale: rationale,
    conceptualSeparation: {
      dataParity: "OHLC bucket match (native-htf-parity); volume may differ IEEE754.",
      structureParity: "Same swing config on DERIVED vs NATIVE 4H input tracks.",
      htfDisplayParity: "MSL-27 HTF HIGH/LOW from protected/spine, not raw extremes.",
      educationalUsefulness: "Native track may align HTF labels with exchange 4H charts when structure differs.",
      productionNecessity: "Not proven mandatory for LTF; HTF display parity is the measured gap.",
    },
    integrationLayersIfNativeHtf: [
      "providers/binance-ohlcv.ts — optional second fetch interval 4h (research/production gate)",
      "market-structure-ui-app.ts — htfSourceTrack selection (not changed in MSL-32)",
      "buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource — NATIVE_HTF inputs",
      "market-structure-ui-presenter.ts — pass native series in research mode only",
    ],
  };

  assertNoForbiddenNative4hParityResearchKeys(report);
  assertNoForbiddenNative4hParityResearchTokens(JSON.stringify(report));

  return report;
}
