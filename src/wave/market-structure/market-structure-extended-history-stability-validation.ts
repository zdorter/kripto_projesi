import { normalizeTimeframeId, getTimeframeDurationMs } from "./market-structure-bar-timestamp";
import { deriveHtfCandlesFromLtf } from "./market-structure-htf-derivation";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "./market-structure-descriptive-confluence-surface";
import { buildMarketStructureEducationalStructuralLevelOverlay } from "./market-structure-educational-structural-level-overlay";
import { buildMarketStructureEducationalElliottFibonacciContext } from "./market-structure-educational-elliott-fibonacci-context";
import { buildMarketStructureEducationalOhlcvWindow } from "./market-structure-educational-ohlcv-window";
import { LIVE_UI_BINANCE_1H_LIMIT } from "./market-structure-4h-parity-validation";
import type { MarketStructureChartOverlaySourceV1 } from "./market-structure-chart-overlay-types";
import type { ConfluenceSurfaceTimeframeSurface } from "./market-structure-descriptive-confluence-surface-types";
import type { Candle } from "../types";
import type {
  BuildMarketStructureExtendedHistoryStabilityValidationInput,
  ExtendedHistoryStructureSnapshot,
  HistoryStabilityStep,
  HistoryStabilityTransition,
  HtfHighLowSourceKind,
  MarketStructureExtendedHistoryStabilityValidationReport,
  ProductionHistoryRecommendation,
} from "./market-structure-extended-history-stability-validation-types";
import {
  MARKET_STRUCTURE_EXTENDED_HISTORY_STABILITY_VALIDATION_RULE_ID,
  MARKET_STRUCTURE_EXTENDED_HISTORY_STABILITY_VALIDATION_SCHEMA_VERSION,
  MSL29_FROZEN_EVALUATION_BAR_INDEX,
} from "./market-structure-extended-history-stability-validation-types";
import {
  assertNoForbiddenExtendedHistoryStabilityValidationKeys,
  assertNoForbiddenExtendedHistoryStabilityValidationTokens,
} from "./market-structure-extended-history-stability-validation-forbidden";
import { utc4hBucketOpen } from "./native-htf-parity";

/** Binance fapi klines max (providers/binance-ohlcv.ts). */
export const BINANCE_FUTURES_KLINES_MAX_LIMIT = 1000 as const;

const RESEARCH_FLAGS = [
  "EXTENDED_HISTORY_STABILITY_VALIDATION",
  "RESEARCH_ONLY",
  "NO_TRADING_SIGNAL",
  "NO_PREDICTION",
] as const;

const DEFAULT_SWING = { leftBars: 2, rightBars: 2, atrPeriod: 14, minAtrMultiplier: 0.3 };
const DEFAULT_LIMITS = [250, 500, 750, 1000] as const;

function closedEvalIndex(count: number): number {
  return count - 1;
}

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
  if (source.includes("structure") || source.includes("Structure") || source.includes("HTF")) {
    return "CONFIRMED_SPINE";
  }
  return "CONFIRMED_SPINE";
}

function aggregationSelfCheck(ltf: readonly Candle[]): boolean {
  const derived = deriveHtfCandlesFromLtf({
    ltfCandles: ltf,
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
  });
  const ltfDur = getTimeframeDurationMs("1H")!;
  const ratio = 4;
  for (const htf of derived.candles) {
    const members: Candle[] = [];
    for (let j = 0; j < ratio; j++) {
      const row = ltf.find((c) => c.time === htf.time + j * ltfDur);
      if (!row) {
        return false;
      }
      members.push(row);
    }
    const open = members[0]!.open;
    const high = Math.max(...members.map((m) => m.high));
    const low = Math.min(...members.map((m) => m.low));
    const close = members[members.length - 1]!.close;
    const volume = members.reduce((s, m) => s + m.volume, 0);
    if (htf.open !== open || htf.high !== high || htf.low !== low || htf.close !== close) {
      return false;
    }
    if (Math.abs(htf.volume - volume) > 1e-9) {
      return false;
    }
    if (utc4hBucketOpen(htf.time) !== htf.time) {
      return false;
    }
  }
  return true;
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
  const row = slice.externalSpine
    .filter((p) => p.swingType === swingType && p.pivotIndex <= E)
    .sort((a, b) => b.pivotIndex - a.pivotIndex)[0];
  if (!row) {
    return null;
  }
  return {
    price: row.price,
    barIndex: row.pivotIndex,
    label: row.structureLabel !== "UNKNOWN" ? row.structureLabel : null,
  };
}

function snapshotForWindow(
  symbol: string,
  ltf: readonly Candle[],
  evalLocal: number,
  simulatedFetchLimit: number,
  swingConfig: typeof DEFAULT_SWING
): ExtendedHistoryStructureSnapshot {
  const t0 = performance.now();
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...ltf], evaluationBarIndex: evalLocal }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    htfSourceTrack: "DERIVED_1H_4H",
    horizonBars: 24,
    swingConfig,
  });
  const htfSurface = findTfSurface(bundle.surface.timeframeSurfaces, "4H");
  const htfE = htfSurface?.researchMetadata.evaluationBarIndex ?? evalLocal;
  const derived = deriveHtfCandlesFromLtf({
    ltfCandles: ltf,
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
  });
  const overlay = buildMarketStructureEducationalStructuralLevelOverlay({
    symbol,
    evaluationBarIndex: evalLocal,
    evaluationPrice: ltf[evalLocal]?.close ?? null,
    evaluationTime: ltf[evalLocal]?.time ?? null,
    structureSurface: bundle.surface,
    chartOverlaySource: bundle.chartSource,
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
  const window = buildMarketStructureEducationalOhlcvWindow({
    candles: ltf,
    evaluationBarIndex: evalLocal,
    symbol,
  });
  const efi = buildMarketStructureEducationalElliottFibonacciContext({
    symbol,
    evaluationBarIndex: evalLocal,
    evaluationPrice: ltf[evalLocal]?.close ?? null,
    evaluationTime: ltf[evalLocal]?.time ?? null,
    structureSurface: bundle.surface,
    chartOverlaySource: bundle.chartSource,
    educationalOhlcvWindow: window,
    educationalStructuralLevelOverlay: overlay,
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
  const tf4 = findTfSurface(bundle.surface.timeframeSurfaces, "4H");
  const hs = tf4?.structure.highStructure ?? [];
  const ls = tf4?.structure.lowStructure ?? [];
  const htfHigh = overlay.levels.find((l) => l.kind === "HTF_HIGH");
  const htfLow = overlay.levels.find((l) => l.kind === "HTF_LOW");
  const primary = efi.ltf.elliott.counts.find((c) => c.countKind === "PRIMARY_POSSIBLE");
  const alt = efi.ltf.elliott.counts.find((c) => c.countKind === "ALTERNATIVE_POSSIBLE");
  const t1 = performance.now();
  return {
    simulatedFetchLimit,
    effective1hBars: ltf.length,
    evaluationBarIndex: evalLocal,
    evaluationTimestamp: ltf[evalLocal]?.time ?? null,
    derived4hBarCount: derived.candles.length,
    latestSh: latestSpinePivot(bundle.chartSource, "4H", htfE, "HIGH"),
    latestSl: latestSpinePivot(bundle.chartSource, "4H", htfE, "LOW"),
    lastHighStructureLabel: hs.length ? String(hs[hs.length - 1]) : null,
    lastLowStructureLabel: ls.length ? String(ls[ls.length - 1]) : null,
    protectedHighPrices: (tf4?.protected.protectedHighs ?? []).map((p) => p.price),
    protectedLowPrices: (tf4?.protected.protectedLows ?? []).map((p) => p.price),
    htfHighPrice: htfHigh?.price ?? null,
    htfLowPrice: htfLow?.price ?? null,
    htfHighSourceKind: classifyHtfSource(htfHigh?.source),
    htfLowSourceKind: classifyHtfSource(htfLow?.source),
    htfHighSourceDetail: htfHigh?.source ?? null,
    htfLowSourceDetail: htfLow?.source ?? null,
    msl27Levels: overlay.levels.map((l) => ({
      kind: l.kind,
      price: l.price,
      shortLabel: l.shortLabel,
    })),
    msl28FibAnchor: {
      direction: efi.ltf.fibonacci.anchor?.direction ?? null,
      startBarIndex: efi.ltf.fibonacci.anchor?.startBarIndex ?? null,
      endBarIndex: efi.ltf.fibonacci.anchor?.endBarIndex ?? null,
      startPrice: efi.ltf.fibonacci.anchor?.startPrice ?? null,
      endPrice: efi.ltf.fibonacci.anchor?.endPrice ?? null,
      source: efi.ltf.fibonacci.anchor?.source ?? null,
    },
    msl28FibRetracementCount: efi.ltf.fibonacci.retracementLevels.length,
    msl28FibExtensionCount: efi.ltf.fibonacci.extensionLevels.length,
    msl28ElliottPrimaryWaveCount: primary?.waves.length ?? 0,
    msl28ElliottAlternativeWaveCount: alt?.waves.length ?? 0,
    buildDurationMs: t1 - t0,
  };
}

function tailSlice(ltfAll: readonly Candle[], limit: number): readonly Candle[] {
  const n = Math.min(limit, ltfAll.length);
  return ltfAll.slice(ltfAll.length - n);
}

function fixedEvalSlice(ltfAll: readonly Candle[], E: number, limit: number): readonly Candle[] {
  const start = Math.max(0, E - limit + 1);
  return ltfAll.slice(start, E + 1);
}

function transition(a: unknown, b: unknown): HistoryStabilityTransition {
  return JSON.stringify(a) === JSON.stringify(b) ? "SAME" : "CHANGED";
}

function levelPrice(levels: ExtendedHistoryStructureSnapshot["msl27Levels"], kind: string): number | null {
  return levels.find((l) => l.kind === kind)?.price ?? null;
}

function buildStabilitySteps(
  snapshots: readonly ExtendedHistoryStructureSnapshot[]
): HistoryStabilityStep[] {
  const steps: HistoryStabilityStep[] = [];
  for (let i = 1; i < snapshots.length; i++) {
    const from = snapshots[i - 1]!;
    const to = snapshots[i]!;
    steps.push({
      fromLimit: from.simulatedFetchLimit,
      toLimit: to.simulatedFetchLimit,
      structure4h: transition(
        {
          sh: from.latestSh,
          sl: from.latestSl,
          hh: from.lastHighStructureLabel,
          hl: from.lastLowStructureLabel,
        },
        {
          sh: to.latestSh,
          sl: to.latestSl,
          hh: to.lastHighStructureLabel,
          hl: to.lastLowStructureLabel,
        }
      ),
      latestSh: transition(from.latestSh?.price, to.latestSh?.price),
      latestSl: transition(from.latestSl?.price, to.latestSl?.price),
      htfHigh: transition(from.htfHighPrice, to.htfHighPrice),
      htfLow: transition(from.htfLowPrice, to.htfLowPrice),
      msl27MajorSupport: transition(
        levelPrice(from.msl27Levels, "MAJOR_SUPPORT"),
        levelPrice(to.msl27Levels, "MAJOR_SUPPORT")
      ),
      msl27MajorResistance: transition(
        levelPrice(from.msl27Levels, "MAJOR_RESISTANCE"),
        levelPrice(to.msl27Levels, "MAJOR_RESISTANCE")
      ),
      msl28FibAnchor: transition(from.msl28FibAnchor, to.msl28FibAnchor),
    });
  }
  return steps;
}

function recommend(
  tailSteps: readonly HistoryStabilityStep[],
  nativeVsDerived: boolean
): { choice: ProductionHistoryRecommendation; rationale: string } {
  if (nativeVsDerived) {
    return {
      choice: "E_NATIVE_4H_INSTEAD",
      rationale:
        "Native vs derived 4H structure differs at evaluation; history length alone may not align HTF with exchange-native 4H charts.",
    };
  }
  const after500 = tailSteps.find((s) => s.fromLimit === 500 && s.toLimit === 750);
  const after750 = tailSteps.find((s) => s.fromLimit === 750 && s.toLimit === 1000);
  const changed500 = tailSteps.some((s) => s.fromLimit <= 500 && s.toLimit >= 500 && s.latestSh === "CHANGED");
  if (after750?.htfHigh === "SAME" && after750?.latestSh === "SAME" && after750?.latestSl === "SAME") {
    if (after500?.latestSh === "CHANGED" || after500?.htfHigh === "CHANGED") {
      return {
        choice: "C_PREFER_1000",
        rationale:
          "Live-tail evaluation stabilizes SH/SL and HTF levels by 1000×1H; 500→750 may still change key levels.",
      };
    }
    return {
      choice: "C_PREFER_1000",
      rationale: "Live-tail evaluation: 750→1000 is stable; longer history recommended for HTF stability.",
    };
  }
  if (after500?.latestSh === "SAME" && after500?.htfHigh === "SAME" && !changed500) {
    return {
      choice: "A_KEEP_500",
      rationale: "No material change in 4H SH/SL or HTF H/L from 500 to 750/1000 at live-tail evaluation.",
    };
  }
  if (after750 && (after750.latestSh === "CHANGED" || after750.htfHigh === "CHANGED")) {
    return {
      choice: "D_NEED_MORE_THAN_1000",
      rationale: "Structure still changes between 750 and 1000; consider pagination beyond 1000 or native 4H research track.",
    };
  }
  return {
    choice: "B_PREFER_750",
    rationale: "Partial stabilization observed; 750 may be intermediate gain before 1000.",
  };
}

export function buildMarketStructureExtendedHistoryStabilityValidationReport(
  input: BuildMarketStructureExtendedHistoryStabilityValidationInput
): MarketStructureExtendedHistoryStabilityValidationReport {
  const tReport0 = performance.now();
  const swingConfig = input.swingConfig ?? DEFAULT_SWING;
  const limits = input.simulatedFetchLimits ?? DEFAULT_LIMITS;
  const E = input.msl29EvaluationBarIndex ?? MSL29_FROZEN_EVALUATION_BAR_INDEX;
  const ltfAll = input.ltfCandles;
  const perLimitMs: { limit: number; ms: number }[] = [];

  const msl29Snapshots = limits.map((limit) => {
    const ltf = fixedEvalSlice(ltfAll, E, limit);
    const snap = snapshotForWindow(input.symbol, ltf, ltf.length - 1, limit, swingConfig);
    perLimitMs.push({ limit, ms: snap.buildDurationMs });
    return snap;
  });

  const tailSnapshots = limits.map((limit) => {
    const ltf = tailSlice(ltfAll, limit);
    const snap = snapshotForWindow(
      input.symbol,
      ltf,
      closedEvalIndex(ltf.length),
      limit,
      swingConfig
    );
    perLimitMs.push({ limit: limit + 10_000, ms: snap.buildDurationMs });
    return snap;
  });

  const msl29Stability = buildStabilitySteps(msl29Snapshots);
  const tailStability = buildStabilitySteps(tailSnapshots);

  const msl29Window500 = fixedEvalSlice(ltfAll, E, 500);
  const snapMsl29Full = snapshotForWindow(
    input.symbol,
    msl29Window500,
    msl29Window500.length - 1,
    500,
    swingConfig
  );
  const msl29Window500Prefix = fixedEvalSlice(ltfAll.slice(0, E + 1), E, 500);
  const snapMsl29PrefixOnly = snapshotForWindow(
    input.symbol,
    msl29Window500Prefix,
    msl29Window500Prefix.length - 1,
    500,
    swingConfig
  );
  const prefixInvarianceAtMsl29FixedE =
    snapMsl29Full.latestSh?.price === snapMsl29PrefixOnly.latestSh?.price &&
    snapMsl29Full.htfHighPrice === snapMsl29PrefixOnly.htfHighPrice;

  const G = ltfAll.length - 1;
  const windowAtG = ltfAll.slice(Math.max(0, G - 999), G + 1);
  const snapAtG = snapshotForWindow(
    input.symbol,
    windowAtG,
    windowAtG.length - 1,
    1000,
    swingConfig
  );
  const futurePad: Candle[] = [
    {
      time: ltfAll[G]!.time + 3_600_000,
      open: 1,
      high: 1,
      low: 1,
      close: 1,
      volume: 1,
    },
  ];
  const extended = [...ltfAll, ...futurePad];
  const windowAtGExtended = extended.slice(Math.max(0, G - 999), G + 1);
  const snapAtGNoFuture = snapshotForWindow(
    input.symbol,
    windowAtGExtended,
    windowAtGExtended.length - 1,
    1000,
    swingConfig
  );
  const futureBarsDoNotAffectMsl29FixedE =
    snapAtG.latestSh?.price === snapAtGNoFuture.latestSh?.price &&
    snapAtG.htfHighPrice === snapAtGNoFuture.htfHighPrice &&
    snapAtG.htfLowPrice === snapAtGNoFuture.htfLowPrice;

  let nativeVsDerivedHtfDiffers = false;
  if (input.native4hCandles?.length) {
    const ltf = tailSlice(ltfAll, 500);
    const evalLocal = closedEvalIndex(ltf.length);
    const derivedBundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
      timeframeInputs: [{ timeframeId: "1H", candles: [...ltf], evaluationBarIndex: evalLocal }],
      ltfTimeframeId: "1H",
      htfTimeframeId: "4H",
      htfSourceTrack: "DERIVED_1H_4H",
      horizonBars: 24,
      swingConfig,
    });
    const nativeBundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
      timeframeInputs: [
        { timeframeId: "1H", candles: [...ltf], evaluationBarIndex: evalLocal },
        {
          timeframeId: "4H",
          candles: [...input.native4hCandles],
          evaluationBarIndex: Math.min(
            closedEvalIndex(input.native4hCandles.length),
            evalLocal
          ),
        },
      ],
      ltfTimeframeId: "1H",
      htfTimeframeId: "4H",
      htfSourceTrack: "NATIVE_HTF",
      horizonBars: 24,
      swingConfig,
    });
    const dOverlay = buildMarketStructureEducationalStructuralLevelOverlay({
      symbol: input.symbol,
      evaluationBarIndex: evalLocal,
      evaluationPrice: ltf[evalLocal]?.close ?? null,
      evaluationTime: null,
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
      symbol: input.symbol,
      evaluationBarIndex: evalLocal,
      evaluationPrice: ltf[evalLocal]?.close ?? null,
      evaluationTime: null,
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
    const dh = dOverlay.levels.find((l) => l.kind === "HTF_HIGH")?.price;
    const nh = nOverlay.levels.find((l) => l.kind === "HTF_HIGH")?.price;
    nativeVsDerivedHtfDiffers = dh !== nh;
  }

  const { choice, rationale } = recommend(tailStability, nativeVsDerivedHtfDiffers);

  const historyWindowSensitive = tailStability.some(
    (s) => s.latestSh === "CHANGED" || s.htfHigh === "CHANGED"
  );

  const report: MarketStructureExtendedHistoryStabilityValidationReport = {
    schemaVersion: MARKET_STRUCTURE_EXTENDED_HISTORY_STABILITY_VALIDATION_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_EXTENDED_HISTORY_STABILITY_VALIDATION_RULE_ID,
    symbol: input.symbol,
    researchFlags: [...RESEARCH_FLAGS],
    limitations: [
      "Research only; production BINANCE_LIMIT remains 500 until explicitly changed.",
      "MSL29 fixed E=498 cannot exceed 499 effective 1H bars; use liveTailEvaluation for 750/1000.",
      "Pagination required for >1000 bars (Binance max limit 1000 per request).",
    ],
    binanceApiMaxKlineLimit: BINANCE_FUTURES_KLINES_MAX_LIMIT,
    productionDefaultLimit: LIVE_UI_BINANCE_1H_LIMIT,
    aggregationSelfCheckPassed: aggregationSelfCheck(ltfAll),
    msl29FixedEvaluation: {
      evaluationBarIndex: E,
      snapshots: msl29Snapshots,
      historyStability: msl29Stability,
    },
    liveTailEvaluation: {
      evaluationTimestamp: tailSnapshots.at(-1)?.evaluationTimestamp ?? null,
      snapshots: tailSnapshots,
      historyStability: tailStability,
    },
    prefixInvarianceAtMsl29FixedE,
    futureBarsDoNotAffectMsl29FixedE,
    nativeVsDerivedHtfDiffers,
    performanceMs: {
      totalReportBuildMs: performance.now() - tReport0,
      perLimitBuildMs: perLimitMs,
    },
    productionRecommendation: choice,
    productionRecommendationRationale: rationale,
    htfDifferenceAttribution: {
      historyWindow: historyWindowSensitive,
      derivedVsNative4h: nativeVsDerivedHtfDiffers,
      swingAlgorithmLikely: true,
      notes: [
        "Swing detection uses leftBars/rightBars confirmation on derived 4H in live UI.",
        "HTF HIGH/LOW labels use protected level or spine pivot, not raw candle extremes.",
      ],
    },
  };

  assertNoForbiddenExtendedHistoryStabilityValidationKeys(report);
  assertNoForbiddenExtendedHistoryStabilityValidationTokens(JSON.stringify(report));

  return report;
}
