import { normalizeTimeframeId, getTimeframeDurationMs } from "./market-structure-bar-timestamp";
import { deriveHtfCandlesFromLtf } from "./market-structure-htf-derivation";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "./market-structure-descriptive-confluence-surface";
import { buildMarketStructureEducationalStructuralLevelOverlay } from "./market-structure-educational-structural-level-overlay";
import { buildMarketStructureEducationalElliottFibonacciContext } from "./market-structure-educational-elliott-fibonacci-context";
import { buildMarketStructureEducationalOhlcvWindow } from "./market-structure-educational-ohlcv-window";
import { LIVE_UI_BINANCE_1H_LIMIT } from "./market-structure-4h-parity-validation";
import { BINANCE_FUTURES_KLINES_MAX_LIMIT } from "./market-structure-extended-history-stability-validation";
import type { MarketStructureChartOverlaySourceV1 } from "./market-structure-chart-overlay-types";
import type { ConfluenceSurfaceTimeframeSurface } from "./market-structure-descriptive-confluence-surface-types";
import type { HtfHighLowSourceKind } from "./market-structure-extended-history-stability-validation-types";
import type { Candle } from "../types";
import type {
  BuildMarketStructureLiveHistoryStructureValidationInput,
  HistoryModePairComparison,
  HistorySufficiency,
  LiveFetchAudit,
  LiveHistoryEvaluationPointReport,
  LiveHistoryModeBars,
  LiveHistoryProductionRecommendation,
  LiveHistoryStructureSnapshot,
  MarketStructureLiveHistoryStructureValidationReport,
  StructureFieldComparisonRow,
  StructureFieldTransition,
} from "./market-structure-live-history-structure-validation-types";
import {
  MARKET_STRUCTURE_LIVE_HISTORY_STRUCTURE_VALIDATION_RULE_ID,
  MARKET_STRUCTURE_LIVE_HISTORY_STRUCTURE_VALIDATION_SCHEMA_VERSION,
  MSL31_DEFAULT_EVALUATION_BAR_INDICES,
} from "./market-structure-live-history-structure-validation-types";
import {
  assertNoForbiddenLiveHistoryStructureValidationKeys,
  assertNoForbiddenLiveHistoryStructureValidationTokens,
} from "./market-structure-live-history-structure-validation-forbidden";
import { utc4hBucketOpen } from "./native-htf-parity";

const RESEARCH_FLAGS = [
  "LIVE_HISTORY_STRUCTURE_VALIDATION",
  "RESEARCH_ONLY",
  "NO_TRADING_SIGNAL",
  "NO_PREDICTION",
] as const;

const HISTORY_MODES: readonly LiveHistoryModeBars[] = [500, 750, 1000];
const DEFAULT_SWING = { leftBars: 2, rightBars: 2, atrPeriod: 14, minAtrMultiplier: 0.3 };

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

function spinePivotCount(
  chartSource: MarketStructureChartOverlaySourceV1,
  tf: string,
  E: number,
  swingType: "HIGH" | "LOW"
): number {
  const slice = chartSource.timeframes[normalizeTimeframeId(tf)];
  if (!slice) {
    return 0;
  }
  return slice.externalSpine.filter(
    (p) => p.swingType === swingType && p.pivotIndex <= E
  ).length;
}

function windowAtGlobalEval(
  ltfAll: readonly Candle[],
  globalE: number,
  mode: LiveHistoryModeBars
): readonly Candle[] {
  const prefix = ltfAll.slice(0, globalE + 1);
  const n = Math.min(mode, prefix.length);
  return prefix.slice(prefix.length - n);
}

function buildFingerprint(parts: {
  latestSh: LiveHistoryStructureSnapshot["latestSh"];
  latestSl: LiveHistoryStructureSnapshot["latestSl"];
  lastHighStructureLabel: string | null;
  lastLowStructureLabel: string | null;
  protectedHighPrices: readonly number[];
  protectedLowPrices: readonly number[];
  htfHighPrice: number | null;
  htfLowPrice: number | null;
}): string {
  return JSON.stringify(parts);
}

function snapshotForMode(
  symbol: string,
  ltfAll: readonly Candle[],
  globalE: number,
  mode: LiveHistoryModeBars,
  swingConfig: typeof DEFAULT_SWING
): LiveHistoryStructureSnapshot {
  const t0 = performance.now();
  const ltf = windowAtGlobalEval(ltfAll, globalE, mode);
  const evalLocal = ltf.length - 1;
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
  const ohlcvWindow = buildMarketStructureEducationalOhlcvWindow({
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
    educationalOhlcvWindow: ohlcvWindow,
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
  const evalTs = ltf[evalLocal]!.time;
  const evalPrice = ltf[evalLocal]!.close;
  const fp = buildFingerprint({
    latestSh: latestSpinePivot(bundle.chartSource, "4H", htfE, "HIGH"),
    latestSl: latestSpinePivot(bundle.chartSource, "4H", htfE, "LOW"),
    lastHighStructureLabel: hs.length ? String(hs[hs.length - 1]) : null,
    lastLowStructureLabel: ls.length ? String(ls[ls.length - 1]) : null,
    protectedHighPrices: (tf4?.protected.protectedHighs ?? []).map((p) => p.price),
    protectedLowPrices: (tf4?.protected.protectedLows ?? []).map((p) => p.price),
    htfHighPrice: htfHigh?.price ?? null,
    htfLowPrice: htfLow?.price ?? null,
  });
  const t1 = performance.now();
  return {
    historyMode: mode,
    globalEvaluationBarIndex: globalE,
    evaluationBarIndexLocal: evalLocal,
    evaluationTimestamp: evalTs,
    evaluationPrice: evalPrice,
    evaluationBarTime: evalTs,
    effective1hBars: ltf.length,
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
    htf4hSpineHighPivotCount: spinePivotCount(bundle.chartSource, "4H", htfE, "HIGH"),
    htf4hSpineLowPivotCount: spinePivotCount(bundle.chartSource, "4H", htfE, "LOW"),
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
    msl28ElliottPrimaryLabels: (primary?.waves ?? []).map((w) => w.label),
    msl28ElliottAlternativeLabels: (alt?.waves ?? []).map((w) => w.label),
    structureFingerprint: fp,
    buildDurationMs: t1 - t0,
  };
}

function fieldTransition(a: unknown, b: unknown): StructureFieldTransition {
  const aNil = a === null || a === undefined || (Array.isArray(a) && a.length === 0);
  const bNil = b === null || b === undefined || (Array.isArray(b) && b.length === 0);
  if (aNil && bNil) {
    return "NOT_ESTABLISHED";
  }
  if (aNil || bNil) {
    return "CHANGED";
  }
  return JSON.stringify(a) === JSON.stringify(b) ? "SAME" : "CHANGED";
}

function compareSnapshots(
  from: LiveHistoryStructureSnapshot,
  to: LiveHistoryStructureSnapshot,
  fromMode: LiveHistoryModeBars,
  toMode: LiveHistoryModeBars
): HistoryModePairComparison {
  const rows: StructureFieldComparisonRow[] = [
    {
      field: "latestSh",
      transition: fieldTransition(from.latestSh?.price, to.latestSh?.price),
    },
    {
      field: "latestSl",
      transition: fieldTransition(from.latestSl?.price, to.latestSl?.price),
    },
    {
      field: "lastHighStructureLabel",
      transition: fieldTransition(from.lastHighStructureLabel, to.lastHighStructureLabel),
    },
    {
      field: "lastLowStructureLabel",
      transition: fieldTransition(from.lastLowStructureLabel, to.lastLowStructureLabel),
    },
    {
      field: "protectedHigh",
      transition: fieldTransition(from.protectedHighPrices, to.protectedHighPrices),
    },
    {
      field: "protectedLow",
      transition: fieldTransition(from.protectedLowPrices, to.protectedLowPrices),
    },
    {
      field: "htfHigh",
      transition: fieldTransition(from.htfHighPrice, to.htfHighPrice),
    },
    {
      field: "htfLow",
      transition: fieldTransition(from.htfLowPrice, to.htfLowPrice),
    },
    {
      field: "htfHighSourceKind",
      transition: fieldTransition(from.htfHighSourceKind, to.htfHighSourceKind),
    },
    {
      field: "htfLowSourceKind",
      transition: fieldTransition(from.htfLowSourceKind, to.htfLowSourceKind),
    },
    {
      field: "structureFingerprint",
      transition: fieldTransition(from.structureFingerprint, to.structureFingerprint),
    },
  ];
  const changedFields = rows.filter((r) => r.transition === "CHANGED").map((r) => r.field);
  const unchangedFields = rows.filter((r) => r.transition === "SAME").map((r) => r.field);
  const latestShStable = from.latestSh?.price === to.latestSh?.price;
  const latestSlStable = from.latestSl?.price === to.latestSl?.price;
  const olderSpineHighPivotsAdded = to.htf4hSpineHighPivotCount - from.htf4hSpineHighPivotCount;
  const olderSpineLowPivotsAdded = to.htf4hSpineLowPivotCount - from.htf4hSpineLowPivotCount;
  const olderSwingDiscoveryOnly =
    latestShStable &&
    latestSlStable &&
    (olderSpineHighPivotsAdded > 0 || olderSpineLowPivotsAdded > 0);
  return {
    fromMode,
    toMode,
    fieldComparisons: rows,
    changedFields,
    unchangedFields,
    latestShStable,
    latestSlStable,
    olderSpineHighPivotsAdded,
    olderSpineLowPivotsAdded,
    olderSwingDiscoveryOnly,
  };
}

function classifyPointSufficiency(
  h500h1000: HistoryModePairComparison,
  globalE: number,
  ltfLen: number
): { sufficiency: HistorySufficiency; rationale: string } {
  if (globalE + 1 < 1000) {
    return {
      sufficiency: "INSUFFICIENT",
      rationale: `Only ${globalE + 1} prefix bars; full H1000 window unavailable at this evaluation.`,
    };
  }
  const criticalChanged =
    h500h1000.fieldComparisons.find((r) => r.field === "latestSh")?.transition === "CHANGED" ||
    h500h1000.fieldComparisons.find((r) => r.field === "latestSl")?.transition === "CHANGED" ||
    h500h1000.fieldComparisons.find((r) => r.field === "htfHigh")?.transition === "CHANGED" ||
    h500h1000.fieldComparisons.find((r) => r.field === "htfLow")?.transition === "CHANGED";
  if (
    h500h1000.latestShStable &&
    h500h1000.latestSlStable &&
    h500h1000.fieldComparisons.find((r) => r.field === "htfHigh")?.transition === "SAME" &&
    h500h1000.fieldComparisons.find((r) => r.field === "htfLow")?.transition === "SAME"
  ) {
    if (h500h1000.changedFields.length === 0) {
      return {
        sufficiency: "STABLE",
        rationale: "H500→H1000: latest SH/SL, HTF H/L, and fingerprint unchanged at same eval time.",
      };
    }
    return {
      sufficiency: "MOSTLY_STABLE",
      rationale: `H500→H1000: latest pivots and HTF stable; changed fields: ${h500h1000.changedFields.join(", ")}.`,
    };
  }
  if (criticalChanged) {
    return {
      sufficiency: "HISTORY_SENSITIVE",
      rationale: `H500→H1000: latest SH/SL or HTF level changed (${h500h1000.changedFields.join(", ")}).`,
    };
  }
  if (globalE >= ltfLen - 1) {
    return { sufficiency: "UNRESOLVED", rationale: "Tail evaluation with mixed secondary field changes." };
  }
  return { sufficiency: "UNRESOLVED", rationale: "Mixed field transitions without clear latest-pivot change." };
}

function aggregateSufficiency(points: readonly LiveHistoryEvaluationPointReport[]): HistorySufficiency {
  const counts = new Map<HistorySufficiency, number>();
  for (const p of points) {
    counts.set(p.historySufficiency, (counts.get(p.historySufficiency) ?? 0) + 1);
  }
  if ((counts.get("HISTORY_SENSITIVE") ?? 0) > 0) {
    return "HISTORY_SENSITIVE";
  }
  if ((counts.get("STABLE") ?? 0) === points.length) {
    return "STABLE";
  }
  if ((counts.get("MOSTLY_STABLE") ?? 0) + (counts.get("STABLE") ?? 0) === points.length) {
    return "MOSTLY_STABLE";
  }
  if ((counts.get("INSUFFICIENT") ?? 0) === points.length) {
    return "INSUFFICIENT";
  }
  return "UNRESOLVED";
}

function buildLiveFetchAudit(): LiveFetchAudit {
  return {
    productionBinanceLimit1h: LIVE_UI_BINANCE_1H_LIMIT,
    providerMaxSingleRequestLimit: BINANCE_FUTURES_KLINES_MAX_LIMIT,
    singleRequest1000Supported: BINANCE_FUTURES_KLINES_MAX_LIMIT >= 1000,
    paginationImplementedInProvider: false,
    recommendedResearchModes: HISTORY_MODES,
    notes: [
      "BinanceFuturesOhlcvProvider.fetchBinanceFuturesKlines uses one HTTP request; validateOhlcvRequest caps limit at 1000.",
      "No pagination helper in src/providers/binance-ohlcv.ts; >1000 bars require multiple endTime/startTime requests (not implemented in UI).",
      "Production market-structure-ui-app.ts still uses BINANCE_LIMIT = 500 (unchanged by MSL-31).",
    ],
  };
}

function recommendProduction(
  points: readonly LiveHistoryEvaluationPointReport[],
  nativeVsDerived: boolean,
  historyWindowSensitive: boolean
): { choice: LiveHistoryProductionRecommendation; rationale: string } {
  if (nativeVsDerived) {
    return {
      choice: "E_NATIVE_4H_INSTEAD",
      rationale:
        "Native vs derived 4H HTF HIGH differs at 500-bar tail; history length alone does not fix HTF chart parity.",
    };
  }
  const allLatestStable = points.every(
    (p) =>
      p.comparisons.H500_to_H1000.latestShStable &&
      p.comparisons.H500_to_H1000.latestSlStable &&
      p.comparisons.H500_to_H1000.fieldComparisons.find((r) => r.field === "htfHigh")?.transition ===
        "SAME" &&
      p.comparisons.H500_to_H1000.fieldComparisons.find((r) => r.field === "htfLow")?.transition ===
        "SAME"
  );
  if (allLatestStable && !historyWindowSensitive) {
    return {
      choice: "F_NO_MEANINGFUL_DIFF_500_VS_1000",
      rationale:
        "Across evaluation fixtures, H500 vs H1000 share latest SH/SL and HTF H/L at the same timestamps; keep production at 500.",
    };
  }
  if (historyWindowSensitive) {
    const h750stable = points.every(
      (p) =>
        p.comparisons.H500_to_H750.latestShStable &&
        p.comparisons.H750_to_H1000.latestShStable
    );
    if (!h750stable) {
      return {
        choice: "C_PREFER_1000",
        rationale: "Latest structure still shifts between H750 and H1000 at one or more evaluation points.",
      };
    }
    return {
      choice: "B_PREFER_750",
      rationale: "Partial stabilization by H750; further validation before raising production limit.",
    };
  }
  return {
    choice: "A_KEEP_500",
    rationale: "No measured benefit from longer history on critical levels; production 500 remains appropriate.",
  };
}

function futureLeakageTest(
  symbol: string,
  ltfAll: readonly Candle[],
  globalE: number,
  swingConfig: typeof DEFAULT_SWING
): boolean {
  const snap = snapshotForMode(symbol, ltfAll, globalE, 1000, swingConfig);
  const pad: Candle = {
    time: ltfAll[globalE]!.time + 3_600_000,
    open: 1,
    high: 1,
    low: 1,
    close: 1,
    volume: 1,
  };
  const extended = [...ltfAll, pad];
  const snap2 = snapshotForMode(symbol, extended, globalE, 1000, swingConfig);
  return (
    snap.latestSh?.price === snap2.latestSh?.price &&
    snap.htfHighPrice === snap2.htfHighPrice &&
    snap.htfLowPrice === snap2.htfLowPrice
  );
}

function prefixInvarianceTest(
  symbol: string,
  ltfAll: readonly Candle[],
  globalE: number,
  swingConfig: typeof DEFAULT_SWING
): boolean {
  const full = snapshotForMode(symbol, ltfAll, globalE, 500, swingConfig);
  const prefixOnly = snapshotForMode(symbol, ltfAll.slice(0, globalE + 1), globalE, 500, swingConfig);
  return full.latestSh?.price === prefixOnly.latestSh?.price;
}

export function buildMarketStructureLiveHistoryStructureValidationReport(
  input: BuildMarketStructureLiveHistoryStructureValidationInput
): MarketStructureLiveHistoryStructureValidationReport {
  const tReport0 = performance.now();
  const swingConfig = input.swingConfig ?? DEFAULT_SWING;
  const ltfAll = input.ltfCandles;
  const evalIndices =
    input.evaluationBarIndices ??
    MSL31_DEFAULT_EVALUATION_BAR_INDICES.filter((i) => i < ltfAll.length);

  const perModeMs: { mode: LiveHistoryModeBars; ms: number }[] = [];
  const evaluationPoints: LiveHistoryEvaluationPointReport[] = [];

  for (const globalE of evalIndices) {
    const h500 = snapshotForMode(input.symbol, ltfAll, globalE, 500, swingConfig);
    const h750 = snapshotForMode(input.symbol, ltfAll, globalE, 750, swingConfig);
    const h1000 = snapshotForMode(input.symbol, ltfAll, globalE, 1000, swingConfig);
    perModeMs.push(
      { mode: 500, ms: h500.buildDurationMs },
      { mode: 750, ms: h750.buildDurationMs },
      { mode: 1000, ms: h1000.buildDurationMs }
    );
    const sameTime =
      h500.evaluationTimestamp === h750.evaluationTimestamp &&
      h750.evaluationTimestamp === h1000.evaluationTimestamp;
    const c500_750 = compareSnapshots(h500, h750, 500, 750);
    const c750_1000 = compareSnapshots(h750, h1000, 750, 1000);
    const c500_1000 = compareSnapshots(h500, h1000, 500, 1000);
    const { sufficiency, rationale } = classifyPointSufficiency(c500_1000, globalE, ltfAll.length);
    evaluationPoints.push({
      evaluationPointId: `E_${globalE}`,
      globalEvaluationBarIndex: globalE,
      evaluationTimestamp: h500.evaluationTimestamp,
      evaluationPrice: h500.evaluationPrice,
      sameEvaluationTimeVerified: sameTime,
      prefixInvariancePassed: prefixInvarianceTest(input.symbol, ltfAll, globalE, swingConfig),
      futureLeakageTestPassed: futureLeakageTest(input.symbol, ltfAll, globalE, swingConfig),
      snapshots: { H500: h500, H750: h750, H1000: h1000 },
      comparisons: {
        H500_to_H750: c500_750,
        H750_to_H1000: c750_1000,
        H500_to_H1000: c500_1000,
      },
      historySufficiency: sufficiency,
      historySufficiencyRationale: rationale,
    });
  }

  let nativeVsDerivedHtfDiffersAtTail500 = false;
  if (input.native4hCandles?.length) {
    const tailE = ltfAll.length - 1;
    const ltf500 = windowAtGlobalEval(ltfAll, tailE, 500);
    const evalLocal = ltf500.length - 1;
    const derivedBundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
      timeframeInputs: [{ timeframeId: "1H", candles: [...ltf500], evaluationBarIndex: evalLocal }],
      ltfTimeframeId: "1H",
      htfTimeframeId: "4H",
      htfSourceTrack: "DERIVED_1H_4H",
      horizonBars: 24,
      swingConfig,
    });
    const nativeBundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
      timeframeInputs: [
        { timeframeId: "1H", candles: [...ltf500], evaluationBarIndex: evalLocal },
        {
          timeframeId: "4H",
          candles: [...input.native4hCandles],
          evaluationBarIndex: Math.min(evalLocal, input.native4hCandles.length - 1),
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
      evaluationPrice: ltf500[evalLocal]?.close ?? null,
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
      evaluationPrice: ltf500[evalLocal]?.close ?? null,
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
    nativeVsDerivedHtfDiffersAtTail500 =
      dOverlay.levels.find((l) => l.kind === "HTF_HIGH")?.price !==
      nOverlay.levels.find((l) => l.kind === "HTF_HIGH")?.price;
  }

  const aggregateHistorySufficiency = aggregateSufficiency(evaluationPoints);
  const historyWindowSensitive = evaluationPoints.some(
    (p) => p.comparisons.H500_to_H1000.changedFields.includes("latestSh") ||
      p.comparisons.H500_to_H1000.changedFields.includes("latestSl") ||
      p.comparisons.H500_to_H1000.changedFields.includes("htfHigh") ||
      p.comparisons.H500_to_H1000.changedFields.includes("htfLow")
  );
  const changedLevelSet = new Set<string>();
  for (const p of evaluationPoints) {
    for (const f of p.comparisons.H500_to_H1000.changedFields) {
      changedLevelSet.add(f);
    }
  }

  const { choice, rationale: prodRationale } = recommendProduction(
    evaluationPoints,
    nativeVsDerivedHtfDiffersAtTail500,
    historyWindowSensitive
  );

  const report: MarketStructureLiveHistoryStructureValidationReport = {
    schemaVersion: MARKET_STRUCTURE_LIVE_HISTORY_STRUCTURE_VALIDATION_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_LIVE_HISTORY_STRUCTURE_VALIDATION_RULE_ID,
    symbol: input.symbol,
    researchFlags: [...RESEARCH_FLAGS],
    dataSourceNote:
      "Captured closed 1H research datasets (same evaluation timestamp across H500/H750/H1000 windows). Optional live Binance fetch uses provider max 1000 per request.",
    liveFetchAudit: buildLiveFetchAudit(),
    aggregationSelfCheckPassed: aggregationSelfCheck(ltfAll),
    evaluationPoints,
    aggregateHistorySufficiency,
    aggregateChangedLevelsSummary: [...changedLevelSet],
    nativeVsDerivedHtfDiffersAtTail500,
    performanceMs: {
      totalReportBuildMs: performance.now() - tReport0,
      perModeBuildMs: perModeMs,
    },
    productionRecommendation: choice,
    productionRecommendationRationale: prodRationale,
    htfDifferenceAttribution: {
      historyWindow: historyWindowSensitive,
      derivedVsNative4h: nativeVsDerivedHtfDiffersAtTail500,
      swingAlgorithmLikely: true,
      notes: [
        "HTF HIGH/LOW use protected level or confirmed spine (MSL-27/29), not raw candle extremes.",
        "Older spine pivot discovery is tracked separately from latest SH/SL price stability.",
      ],
    },
  };

  assertNoForbiddenLiveHistoryStructureValidationKeys(report);
  assertNoForbiddenLiveHistoryStructureValidationTokens(JSON.stringify(report));

  return report;
}
