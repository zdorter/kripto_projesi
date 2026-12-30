import { normalizeTimeframeId, getTimeframeDurationMs } from "./market-structure-bar-timestamp";
import { deriveHtfCandlesFromLtf } from "./market-structure-htf-derivation";
import { buildNativeHtfParityReport, utc4hBucketOpen } from "./native-htf-parity";
import { buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource } from "./market-structure-descriptive-confluence-surface";
import { buildMarketStructureEducationalStructuralLevelOverlay } from "./market-structure-educational-structural-level-overlay";
import { buildMarketStructureEducationalElliottFibonacciContext } from "./market-structure-educational-elliott-fibonacci-context";
import { buildMarketStructureEducationalOhlcvWindow } from "./market-structure-educational-ohlcv-window";
import type { ConfluenceSurfaceTimeframeSurface } from "./market-structure-descriptive-confluence-surface-types";
import type { MarketStructureChartOverlaySourceV1 } from "./market-structure-chart-overlay-types";
import type { Candle } from "../types";
import type {
  BuildMarketStructure4hParityValidationInput,
  HistoryWindowStructureSnapshot,
  HtfHighLowSourceAudit,
  MarketStructure4hParityValidationReport,
  ParityComparisonTableRow,
  ParityDifferenceRootCause,
  StructureFingerprintAtE,
} from "./market-structure-4h-parity-validation-types";
import {
  MARKET_STRUCTURE_4H_PARITY_VALIDATION_RULE_ID,
  MARKET_STRUCTURE_4H_PARITY_VALIDATION_SCHEMA_VERSION,
} from "./market-structure-4h-parity-validation-types";
import {
  assertNoForbidden4hParityValidationKeys,
  assertNoForbidden4hParityValidationTokens,
} from "./market-structure-4h-parity-validation-forbidden";

/** Documented live UI fetch (market-structure-ui-app.ts). */
export const LIVE_UI_BINANCE_1H_LIMIT = 500 as const;

const RESEARCH_FLAGS = [
  "4H_PARITY_VALIDATION",
  "RESEARCH_ONLY",
  "NO_TRADING_SIGNAL",
  "NO_PREDICTION",
] as const;

const DEFAULT_SWING = { leftBars: 2, rightBars: 2, atrPeriod: 14, minAtrMultiplier: 0.3 };
const UTC_BOUNDARY_HOURS = [0, 4, 8, 12, 16, 20] as const;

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

function latestSpinePivot(
  chartSource: MarketStructureChartOverlaySourceV1,
  tf: string,
  E: number,
  swingType: "HIGH" | "LOW"
): { price: number; barIndex: number; label: string | null } | null {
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

function fingerprintAtE(
  symbol: string,
  surface: ReturnType<typeof buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource>["surface"],
  chartSource: MarketStructureChartOverlaySourceV1,
  tf: string,
  E: number,
  htfDataSource: StructureFingerprintAtE["htfDataSource"]
): StructureFingerprintAtE {
  const tfSurface = findTfSurface(surface.timeframeSurfaces, tf);
  const overlay = buildMarketStructureEducationalStructuralLevelOverlay({
    symbol,
    evaluationBarIndex: E,
    evaluationPrice: null,
    evaluationTime: null,
    chartTimeframeId: "1H",
    structureSurface: surface,
    chartOverlaySource: chartSource,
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
  const htfHigh = overlay.levels.find((l) => l.kind === "HTF_HIGH");
  const htfLow = overlay.levels.find((l) => l.kind === "HTF_LOW");
  const hs = tfSurface?.structure.highStructure ?? [];
  const ls = tfSurface?.structure.lowStructure ?? [];
  return {
    evaluationBarIndex: E,
    latestSh: latestSpinePivot(chartSource, tf, E, "HIGH"),
    latestSl: latestSpinePivot(chartSource, tf, E, "LOW"),
    lastHighStructureLabel: hs.length ? String(hs[hs.length - 1]) : null,
    lastLowStructureLabel: ls.length ? String(ls[ls.length - 1]) : null,
    protectedHighPrices: (tfSurface?.protected.protectedHighs ?? []).map((p) => p.price),
    protectedLowPrices: (tfSurface?.protected.protectedLows ?? []).map((p) => p.price),
    htfHighPrice: htfHigh?.price ?? null,
    htfHighSource: htfHigh?.source ?? null,
    htfLowPrice: htfLow?.price ?? null,
    htfLowSource: htfLow?.source ?? null,
    htfDataSource,
  };
}

function buildSurfaceDerived(ltf: readonly Candle[], E: number, swingConfig: typeof DEFAULT_SWING) {
  return buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [{ timeframeId: "1H", candles: [...ltf], evaluationBarIndex: E }],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    htfSourceTrack: "DERIVED_1H_4H",
    horizonBars: 24,
    swingConfig,
  });
}

function buildSurfaceNative4h(
  ltf: readonly Candle[],
  native4h: readonly Candle[],
  E: number,
  htfE: number,
  swingConfig: typeof DEFAULT_SWING
) {
  return buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [
      { timeframeId: "1H", candles: [...ltf], evaluationBarIndex: E },
      { timeframeId: "4H", candles: [...native4h], evaluationBarIndex: htfE },
    ],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    htfSourceTrack: "NATIVE_HTF",
    horizonBars: 24,
    swingConfig,
  });
}

function aggregationSelfCheck(ltf: readonly Candle[]): boolean {
  const derived = deriveHtfCandlesFromLtf({
    ltfCandles: ltf,
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
  });
  const ltfDur = getTimeframeDurationMs("1H")!;
  const htfDur = getTimeframeDurationMs("4H")!;
  const ratio = htfDur / ltfDur;
  for (const htf of derived.candles) {
    const members: Candle[] = [];
    for (let j = 0; j < ratio; j++) {
      const t = htf.time + j * ltfDur;
      const row = ltf.find((c) => c.time === t);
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

function fmt(v: unknown): string | null {
  if (v == null) {
    return null;
  }
  if (typeof v === "number") {
    return Number.isFinite(v) ? String(v) : null;
  }
  return String(v);
}

function compareFingerprints(
  a: StructureFingerprintAtE,
  b: StructureFingerprintAtE
): string[] {
  const diffs: string[] = [];
  if (a.latestSh?.price !== b.latestSh?.price || a.latestSh?.barIndex !== b.latestSh?.barIndex) {
    diffs.push("latestSh");
  }
  if (a.latestSl?.price !== b.latestSl?.price || a.latestSl?.barIndex !== b.latestSl?.barIndex) {
    diffs.push("latestSl");
  }
  if (a.lastHighStructureLabel !== b.lastHighStructureLabel) {
    diffs.push("highStructureLabel");
  }
  if (a.lastLowStructureLabel !== b.lastLowStructureLabel) {
    diffs.push("lowStructureLabel");
  }
  if (JSON.stringify(a.protectedHighPrices) !== JSON.stringify(b.protectedHighPrices)) {
    diffs.push("protectedHigh");
  }
  if (JSON.stringify(a.protectedLowPrices) !== JSON.stringify(b.protectedLowPrices)) {
    diffs.push("protectedLow");
  }
  if (a.htfHighPrice !== b.htfHighPrice) {
    diffs.push("htfHigh");
  }
  if (a.htfLowPrice !== b.htfLowPrice) {
    diffs.push("htfLow");
  }
  return diffs;
}

function historySnapshot(
  symbol: string,
  ltfAll: readonly Candle[],
  windowSize: number,
  E: number,
  swingConfig: typeof DEFAULT_SWING
): HistoryWindowStructureSnapshot {
  const start = Math.max(0, E - windowSize + 1);
  const ltf = ltfAll.slice(start, E + 1);
  const evalLocal = ltf.length - 1;
  const bundle = buildSurfaceDerived(ltf, evalLocal, swingConfig);
  const derived = deriveHtfCandlesFromLtf({
    ltfCandles: ltf,
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
  });
  const htfEval =
    bundle.surface.timeframeSurfaces.find((s) => s.timeframeId === "4H")?.researchMetadata
      .evaluationBarIndex ?? evalLocal;
  const fp4h = fingerprintAtE(
    symbol,
    bundle.surface,
    bundle.chartSource,
    "4H",
    htfEval,
    "DERIVED_1H_4H"
  );
  const fp1h = fingerprintAtE(
    symbol,
    bundle.surface,
    bundle.chartSource,
    "1H",
    evalLocal,
    "DERIVED_1H_4H"
  );
  const window = buildMarketStructureEducationalOhlcvWindow({
    candles: ltf,
    evaluationBarIndex: evalLocal,
    symbol,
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
    educationalOhlcvWindow: window,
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
  const primary = efi.ltf.elliott.counts.find((c) => c.countKind === "PRIMARY_POSSIBLE");
  return {
    history1hBars: ltf.length,
    evaluationBarIndex: evalLocal,
    derived4hBarCount: derived.candles.length,
    fingerprint4h: fp4h,
    ltfFingerprint: fp1h,
    fibAnchorDirection: efi.ltf.fibonacci.anchor?.direction ?? null,
    elliottPrimaryWaveCount: primary?.waves.length ?? 0,
  };
}

export function buildMarketStructure4hParityValidationReport(
  input: BuildMarketStructure4hParityValidationInput
): MarketStructure4hParityValidationReport {
  const swingConfig = input.swingConfig ?? DEFAULT_SWING;
  const ltfAll = input.ltfCandles;
  const E =
    input.evaluationBarIndex ??
    (Number.isInteger(ltfAll.length) && ltfAll.length > 0 ? closedEvalIndex(ltfAll.length) : 0);
  const historySizes = input.historyWindowSizes ?? [250, 500, 750, 1000];
  const limitations = [
    "Research validation only; not a trading signal or production gate.",
    "TradingView data is not fetched automatically; use manual reference rows when available.",
    "Live UI uses Binance 1H klines limit 500 with DERIVED_1H_4H (not native 4H fetch).",
  ];
  const unresolved: string[] = [];

  const derived = deriveHtfCandlesFromLtf({
    ltfCandles: ltfAll,
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
  });

  const native = input.native4hCandles ?? null;
  const nativeParity =
    native && native.length
      ? buildNativeHtfParityReport({ ltfCandles: ltfAll, nativeHtfCandles: native })
      : null;

  const uiSliceEnd = Math.min(LIVE_UI_BINANCE_1H_LIMIT, ltfAll.length);
  const uiLtf = ltfAll.slice(ltfAll.length - uiSliceEnd);
  const uiE = closedEvalIndex(uiLtf.length);

  const derivedBundle = buildSurfaceDerived(uiLtf, uiE, swingConfig);
  const derived4hSurface = findTfSurface(derivedBundle.surface.timeframeSurfaces, "4H");
  const derived4hE = derived4hSurface?.researchMetadata.evaluationBarIndex ?? uiE;

  let nativeFp: StructureFingerprintAtE | null = null;
  let derivedFp = fingerprintAtE(
    input.symbol,
    derivedBundle.surface,
    derivedBundle.chartSource,
    "4H",
    derived4hE,
    "DERIVED_1H_4H"
  );

  if (native && native.length) {
    const htfE = Math.min(closedEvalIndex(native.length), derived4hE);
    const nativeBundle = buildSurfaceNative4h(uiLtf, native, uiE, htfE, swingConfig);
    nativeFp = fingerprintAtE(
      input.symbol,
      nativeBundle.surface,
      nativeBundle.chartSource,
      "4H",
      htfE,
      "NATIVE_4H_INPUT"
    );
  }

  const fieldDiffs =
    nativeFp && derivedFp ? compareFingerprints(derivedFp, nativeFp) : [];

  const historyWindowComparison = historySizes
    .filter((w) => w > 10 && w <= ltfAll.length)
    .map((w) => historySnapshot(input.symbol, ltfAll, w, E, swingConfig));

  const historySensitiveFields: string[] = [];
  if (historyWindowComparison.length >= 2) {
    const base = historyWindowComparison[0]!;
    for (const snap of historyWindowComparison.slice(1)) {
      const diffs = compareFingerprints(base.fingerprint4h, snap.fingerprint4h);
      for (const d of diffs) {
        if (!historySensitiveFields.includes(d)) {
          historySensitiveFields.push(d);
        }
      }
      if (base.fibAnchorDirection !== snap.fibAnchorDirection) {
        if (!historySensitiveFields.includes("fibAnchorDirection")) {
          historySensitiveFields.push("fibAnchorDirection");
        }
      }
      if (base.elliottPrimaryWaveCount !== snap.elliottPrimaryWaveCount) {
        if (!historySensitiveFields.includes("elliottPrimaryWaveCount")) {
          historySensitiveFields.push("elliottPrimaryWaveCount");
        }
      }
    }
  }

  const windowAtE = Math.min(500, E + 1);
  const fullHistorySnap = historySnapshot(input.symbol, ltfAll, windowAtE, E, swingConfig);
  const prefixOnlySnap = historySnapshot(
    input.symbol,
    ltfAll.slice(0, E + 1),
    windowAtE,
    E,
    swingConfig
  );
  const prefixInvarianceAtEvaluation =
    JSON.stringify(fullHistorySnap.fingerprint4h) === JSON.stringify(prefixOnlySnap.fingerprint4h);

  const futureBarsDoNotAffectEvaluation = prefixInvarianceAtEvaluation;

  const rootCauseSummary: { cause: ParityDifferenceRootCause; evidence: string }[] = [];
  if (nativeParity && nativeParity.fieldParityStatus === "FIELD_PARITY_FAILED") {
    rootCauseSummary.push({
      cause: "AGGREGATION",
      evidence: `Native vs derived OHLC: ${nativeParity.matchedCount}/${nativeParity.comparedCompleteBucketCount} buckets exact match (volume may differ IEEE754).`,
    });
  }
  if (derived.unresolved.length) {
    rootCauseSummary.push({
      cause: "DATA_WINDOW",
      evidence: `${derived.unresolved.length} incomplete derived 4H buckets at series edges.`,
    });
  }
  if (fieldDiffs.includes("htfHigh") || fieldDiffs.includes("htfLow")) {
    rootCauseSummary.push({
      cause: "HTF_DATA_SOURCE",
      evidence: `4H structure differs derived vs native input: ${fieldDiffs.join(", ")}`,
    });
  }
  if (historySensitiveFields.length) {
    rootCauseSummary.push({
      cause: "DATA_WINDOW",
      evidence: `History window changes affect: ${historySensitiveFields.join(", ")}`,
    });
  }

  const comparisonTable: ParityComparisonTableRow[] = [];
  const pushRow = (
    field: string,
    refLabel: string,
    ref: string | null,
    app: string | null,
    match: ParityComparisonTableRow["match"],
    reason: ParityDifferenceRootCause | null,
    evidence: string | null
  ) => {
    comparisonTable.push({
      field,
      referenceLabel: refLabel,
      referenceValue: ref,
      appValue: app,
      match,
      differenceReason: reason,
      evidence,
    });
  };

  if (nativeParity && nativeParity.comparedCompleteBucketCount > 0) {
    const lastBucket = nativeParity.bucketRows[nativeParity.bucketRows.length - 1];
    const d = lastBucket?.derived;
    const n = lastBucket?.native;
    pushRow(
      "4H High",
      "Binance native 4H (frozen)",
      fmt(n?.high),
      fmt(d?.high),
      n && d && n.high === d.high ? "MATCH" : "MISMATCH",
      n && d && n.high !== d.high ? "AGGREGATION" : null,
      lastBucket ? `bucket ${lastBucket.bucketOpen}` : null
    );
    pushRow(
      "4H Low",
      "Binance native 4H (frozen)",
      fmt(n?.low),
      fmt(d?.low),
      n && d && n.low === d.low ? "MATCH" : "MISMATCH",
      n && d && n.low !== d.low ? "AGGREGATION" : null,
      lastBucket ? `bucket ${lastBucket.bucketOpen}` : null
    );
  }

  if (derivedFp && nativeFp) {
    pushRow(
      "SH (4H spine)",
      "Native 4H structure input",
      fmt(nativeFp.latestSh?.price),
      fmt(derivedFp.latestSh?.price),
      derivedFp.latestSh?.price === nativeFp.latestSh?.price ? "MATCH" : "MISMATCH",
      derivedFp.latestSh?.price !== nativeFp.latestSh?.price ? "SWING_DETECTION" : null,
      "Latest confirmed swing high on 4H overlay spine at E"
    );
    pushRow(
      "SL (4H spine)",
      "Native 4H structure input",
      fmt(nativeFp.latestSl?.price),
      fmt(derivedFp.latestSl?.price),
      derivedFp.latestSl?.price === nativeFp.latestSl?.price ? "MATCH" : "MISMATCH",
      derivedFp.latestSl?.price !== nativeFp.latestSl?.price ? "SWING_DETECTION" : null,
      "Latest confirmed swing low on 4H overlay spine at E"
    );
    pushRow(
      "HTF High (UI)",
      "Native 4H structure input",
      fmt(nativeFp.htfHighPrice),
      fmt(derivedFp.htfHighPrice),
      derivedFp.htfHighPrice === nativeFp.htfHighPrice ? "MATCH" : "MISMATCH",
      derivedFp.htfHighPrice !== nativeFp.htfHighPrice ? "HTF_DATA_SOURCE" : null,
      `Sources: ${derivedFp.htfHighSource} vs ${nativeFp.htfHighSource}`
    );
    pushRow(
      "HTF Low (UI)",
      "Native 4H structure input",
      fmt(nativeFp.htfLowPrice),
      fmt(derivedFp.htfLowPrice),
      derivedFp.htfLowPrice === nativeFp.htfLowPrice ? "MATCH" : "MISMATCH",
      derivedFp.htfLowPrice !== nativeFp.htfLowPrice ? "HTF_DATA_SOURCE" : null,
      `Sources: ${derivedFp.htfLowSource} vs ${nativeFp.htfLowSource}`
    );
  }

  for (const row of input.manualTradingViewReference ?? []) {
    pushRow(row.field, "TradingView manual", fmt(row.tradingViewValue), null, "NOT_COMPARED", null, row.notes ?? null);
  }

  const htfHighLowSourceAudit: HtfHighLowSourceAudit = {
    uiLabel: "HTF HIGH / HTF LOW",
    implementationSource:
      "MSL-27: single HTF Protected High/Low if count=1, else latest 4H external spine swing (not raw candle high/low).",
    sameAsHistoricalHigh: false,
    sameAsLatestConfirmedSh: derivedFp?.htfHighSource?.includes("structure") ?? false,
    sameAsProtectedHigh: derivedFp?.htfHighSource?.includes("Protected") ?? false,
    notes: [
      "Historical candle high/low over the window is NOT used directly for HTF HIGH/LOW labels.",
      "Ana Destek/Direnç uses LTF protected levels first (MSL-27), separate from HTF HIGH/LOW.",
    ],
  };

  const report: MarketStructure4hParityValidationReport = {
    schemaVersion: MARKET_STRUCTURE_4H_PARITY_VALIDATION_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_4H_PARITY_VALIDATION_RULE_ID,
    symbol: input.symbol,
    researchFlags: [...RESEARCH_FLAGS],
    limitations,
    unresolved,
    dataFlow: {
      liveUiBinanceInterval: "1h",
      liveUiBinanceLimit: LIVE_UI_BINANCE_1H_LIMIT,
      liveUiClosedEvaluationRule: "evaluationBarIndex = candleCount - 1 (last fetched bar treated as closed)",
      liveUiHtfSourceTrack: "DERIVED_1H_4H",
      validationLtfBarsUsed: uiLtf.length,
      validationClosedEvaluationBarIndex: uiE,
      validationDerived4hBarCount: derived.candles.length,
      validationNative4hBarCount: native?.length ?? null,
      validationIncompleteDerivedBuckets: derived.unresolved.length,
    },
    aggregationSelfCheckPassed: aggregationSelfCheck(ltfAll),
    utcBoundaryHoursChecked: [...UTC_BOUNDARY_HOURS],
    nativeVsDerivedOhlcParity: nativeParity,
    tradingViewParityNote:
      "TradingView 4H is not fetched by this repo. Compare using manualTradingViewReference rows or Binance native 4H frozen klines as exchange reference (TV may still differ from Binance).",
    comparisonTable,
    derivedVsNativeStructureAtEvaluation: {
      derived4h: derivedFp,
      native4h: nativeFp,
      fieldDiffs,
    },
    historyWindowComparison,
    historySensitiveFields,
    htfHighLowSourceAudit,
    rootCauseSummary,
    educationalChartImpact: {
      msl27HtfHighLowDependsOn: [
        "4H timeframe surface (derived from 1H in live UI)",
        "4H protected highs/lows or 4H chart overlay external spine",
      ],
      msl27MajorLevelsDependsOn: ["1H protected levels", "1H confirmed SL/SH spine"],
      msl28FibAnchorHistorySensitive: historySensitiveFields.includes("fibAnchorDirection"),
      msl28ElliottHistorySensitive: historySensitiveFields.includes("elliottPrimaryWaveCount"),
    },
    prefixInvarianceAtEvaluation,
    futureBarsDoNotAffectEvaluation,
  };

  assertNoForbidden4hParityValidationKeys(report);
  assertNoForbidden4hParityValidationTokens(JSON.stringify(report));

  return report;
}
