/**
 * ASR proxy replay & comparison (RESEARCH ONLY).
 */
import type { Candle } from "../wave/types";
import { computeAtrSeries } from "../wave/swing-detector";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import type { MarketStructureSnapshot } from "../wave/market-structure/market-structure-types";
import {
  OPPORTUNITY_RADAR_SWING_CONFIG,
  closedEvaluationBarIndex,
} from "./opportunity-radar-config";
import { buildStructuralSnapshotFromCandles } from "./opportunity-radar-structure";
import type {
  OpportunityRadarSymbol,
  OpportunityRadarTimeframeId,
  OpportunityTimeframeStructureSnapshot,
} from "./opportunity-radar-types";
import {
  type AsrManualLabelEntry,
  ASR_RESEARCH_SYMBOLS,
  ASR_RESEARCH_TIMEFRAMES,
  buildAsrManualLabelCatalogV1,
} from "./opportunity-radar-asr-manual-dataset";

export const ASR_PROXY_REPLAY_SCHEMA_VERSION = "1.0" as const;

export type AsrProxyId =
  | "SPINE_SH_SL"
  | "PAIR_ENVELOPE"
  | "ACTIVE_LEG_EXTREMES"
  | "PROTECTED_SINGLE"
  | "MAJOR_COUNTER_PAIR";

export type AsrProxyStatus = "OK" | "UNAVAILABLE" | "INVALID_PROXY";

export type AsrStructuralAgreement = "STRUCTURAL_MATCH" | "STRUCTURAL_PARTIAL" | "STRUCTURAL_MISMATCH";

export interface AsrProxyBoundarySource {
  usbPivotIndex: number | null;
  lsbPivotIndex: number | null;
  usbSourceNote: string;
  lsbSourceNote: string;
  usbSignificanceBand: string | null;
  lsbSignificanceBand: string | null;
}

export interface AsrProxyResult {
  proxyId: AsrProxyId;
  status: AsrProxyStatus;
  usb: number | null;
  lsb: number | null;
  sources: AsrProxyBoundarySource;
}

export interface AsrBoundaryBreakTiming {
  wickBreakBarIndex: number | null;
  closeBreakBarIndex: number | null;
}

export interface AsrComparisonMetrics {
  usbAbsError: number | null;
  lsbAbsError: number | null;
  usbErrorAtr: number | null;
  lsbErrorAtr: number | null;
  manualRange: number | null;
  proxyRange: number | null;
  rangeError: number | null;
  rangeErrorPercent: number | null;
  structuralAgreement: AsrStructuralAgreement;
  structuralAgreementNote: string;
  manualUpperBreak: AsrBoundaryBreakTiming;
  manualLowerBreak: AsrBoundaryBreakTiming;
  proxyUpperBreak: AsrBoundaryBreakTiming;
  proxyLowerBreak: AsrBoundaryBreakTiming;
  breakTimingMatchUpper: "MATCH" | "MISMATCH" | "NO_BREAK" | "N/A";
  breakTimingMatchLower: "MATCH" | "MISMATCH" | "NO_BREAK" | "N/A";
}

export interface AsrReplayRow {
  symbol: OpportunityRadarSymbol;
  timeframeId: OpportunityRadarTimeframeId;
  manual: AsrManualLabelEntry;
  evaluationBarIndex: number;
  atrAtEvaluation: number | null;
  proxy: AsrProxyResult;
  metrics: AsrComparisonMetrics | null;
}

const PROXY_IDS: AsrProxyId[] = [
  "SPINE_SH_SL",
  "PAIR_ENVELOPE",
  "ACTIVE_LEG_EXTREMES",
  "PROTECTED_SINGLE",
  "MAJOR_COUNTER_PAIR",
];

const ATR_MATCH_TOLERANCE = 0.25;

function atrAtBar(candles: readonly Candle[], barIndex: number): number | null {
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const v = atr[barIndex];
  return v != null && isFinite(v) && v > 0 ? v : null;
}

function resolveEvaluationBarIndex(
  candles: readonly Candle[],
  entry: AsrManualLabelEntry
): number {
  if (entry.evaluationTimestampUtc) {
    const target = Date.parse(entry.evaluationTimestampUtc);
    let best = closedEvaluationBarIndex(candles.length);
    let bestDelta = Infinity;
    for (let i = 0; i < candles.length; i++) {
      const d = Math.abs(candles[i]!.time - target);
      if (d < bestDelta) {
        bestDelta = d;
        best = i;
      }
    }
    return best;
  }
  return closedEvaluationBarIndex(candles.length);
}

function lastPairPrices(
  snap: OpportunityTimeframeStructureSnapshot,
  kind: "HIGH" | "LOW"
): { upper: number; lower: number; fromBar: number; toBar: number } | null {
  const pair = kind === "HIGH" ? snap.latestHighPair : snap.latestLowPair;
  if (!pair?.previous.price || !pair.latest.price) {
    return null;
  }
  const a = pair.previous.price;
  const b = pair.latest.price;
  return {
    upper: Math.max(a, b),
    lower: Math.min(a, b),
    fromBar: pair.previous.barIndex ?? -1,
    toBar: pair.latest.barIndex ?? -1,
  };
}

export function computeAsrProxy(
  proxyId: AsrProxyId,
  tfSnap: OpportunityTimeframeStructureSnapshot,
  msl: MarketStructureSnapshot
): AsrProxyResult {
  const emptySources: AsrProxyBoundarySource = {
    usbPivotIndex: null,
    lsbPivotIndex: null,
    usbSourceNote: "",
    lsbSourceNote: "",
    usbSignificanceBand: null,
    lsbSignificanceBand: null,
  };

  if (proxyId === "SPINE_SH_SL") {
    const sh = tfSnap.location?.referenceSh ?? tfSnap.latestSpineHigh?.price ?? null;
    const sl = tfSnap.location?.referenceSl ?? tfSnap.latestSpineLow?.price ?? null;
    if (sh == null || sl == null) {
      return { proxyId, status: "UNAVAILABLE", usb: null, lsb: null, sources: emptySources };
    }
    return {
      proxyId,
      status: sh > sl ? "OK" : "INVALID_PROXY",
      usb: sh,
      lsb: sl,
      sources: {
        usbPivotIndex: tfSnap.latestSpineHigh?.barIndex ?? tfSnap.location?.referenceShBar ?? null,
        lsbPivotIndex: tfSnap.latestSpineLow?.barIndex ?? tfSnap.location?.referenceSlBar ?? null,
        usbSourceNote: "MSL-9F spine SH",
        lsbSourceNote: "MSL-9F spine SL",
        usbSignificanceBand: null,
        lsbSignificanceBand: null,
      },
    };
  }

  if (proxyId === "PAIR_ENVELOPE") {
    const hi = lastPairPrices(tfSnap, "HIGH");
    const lo = lastPairPrices(tfSnap, "LOW");
    if (!hi || !lo) {
      return { proxyId, status: "UNAVAILABLE", usb: null, lsb: null, sources: emptySources };
    }
    const usb = hi.upper;
    const lsb = lo.lower;
    return {
      proxyId,
      status: usb > lsb ? "OK" : "INVALID_PROXY",
      usb,
      lsb,
      sources: {
        usbPivotIndex: hi.toBar,
        lsbPivotIndex: lo.toBar,
        usbSourceNote: "max(latest HIGH pair from/to)",
        lsbSourceNote: "min(latest LOW pair from/to)",
        usbSignificanceBand: tfSnap.latestHighPairMetrics?.significanceBand ?? null,
        lsbSignificanceBand: tfSnap.latestLowPairMetrics?.significanceBand ?? null,
      },
    };
  }

  if (proxyId === "ACTIVE_LEG_EXTREMES") {
    const swings = msl.confirmedSwings;
    if (swings.length < 2) {
      return { proxyId, status: "UNAVAILABLE", usb: null, lsb: null, sources: emptySources };
    }
    const ordered = [...swings].sort((a, b) => a.index - b.index);
    let cur = ordered[ordered.length - 1]!;
    let prev = ordered[ordered.length - 2]!;
    if (prev.type === cur.type) {
      for (let i = ordered.length - 2; i >= 0; i--) {
        if (ordered[i]!.type !== cur.type) {
          prev = ordered[i]!;
          break;
        }
      }
    }
    if (prev.type === cur.type) {
      return { proxyId, status: "UNAVAILABLE", usb: null, lsb: null, sources: emptySources };
    }
    const usb = Math.max(prev.price, cur.price);
    const lsb = Math.min(prev.price, cur.price);
    const legBand = tfSnap.activeLegMetrics?.significanceBand ?? null;
    return {
      proxyId,
      status: usb > lsb ? "OK" : "INVALID_PROXY",
      usb,
      lsb,
      sources: {
        usbPivotIndex: cur.type === "HIGH" ? cur.index : prev.index,
        lsbPivotIndex: cur.type === "LOW" ? cur.index : prev.index,
        usbSourceNote: "active leg price envelope (last two alternating swings)",
        lsbSourceNote: "active leg price envelope (last two alternating swings)",
        usbSignificanceBand: legBand,
        lsbSignificanceBand: legBand,
      },
    };
  }

  if (proxyId === "PROTECTED_SINGLE") {
    const ph = msl.protected.protectedHighs;
    const pl = msl.protected.protectedLows;
    if (ph.length !== 1 || pl.length !== 1) {
      return { proxyId, status: "UNAVAILABLE", usb: null, lsb: null, sources: emptySources };
    }
    const usb = ph[0]!.price;
    const lsb = pl[0]!.price;
    return {
      proxyId,
      status: usb > lsb ? "OK" : "INVALID_PROXY",
      usb,
      lsb,
      sources: {
        usbPivotIndex: ph[0]!.pivotIndex,
        lsbPivotIndex: pl[0]!.pivotIndex,
        usbSourceNote: "single protected high candidate",
        lsbSourceNote: "single protected low candidate",
        usbSignificanceBand: null,
        lsbSignificanceBand: null,
      },
    };
  }

  // MAJOR_COUNTER_PAIR
  const hi = tfSnap.latestHighPair;
  const lo = tfSnap.latestLowPair;
  if (!hi?.previous.price || !hi.latest.price || !lo?.previous.price || !lo.latest.price) {
    return { proxyId, status: "UNAVAILABLE", usb: null, lsb: null, sources: emptySources };
  }
  const usb = hi.previous.price;
  const lsb = lo.latest.price;
  return {
    proxyId,
    status: usb > lsb ? "OK" : "INVALID_PROXY",
    usb,
    lsb,
    sources: {
      usbPivotIndex: hi.previous.barIndex,
      lsbPivotIndex: lo.latest.barIndex,
      usbSourceNote: "HIGH pair from (major side)",
      lsbSourceNote: "LOW pair to (counter side)",
      usbSignificanceBand: tfSnap.latestHighPairMetrics?.significanceBand ?? null,
      lsbSignificanceBand: tfSnap.latestLowPairMetrics?.significanceBand ?? null,
    },
  };
}

function findBreaks(
  candles: readonly Candle[],
  fromBar: number,
  level: number,
  direction: "UP" | "DOWN"
): AsrBoundaryBreakTiming {
  let wickBreakBarIndex: number | null = null;
  let closeBreakBarIndex: number | null = null;
  for (let i = fromBar + 1; i < candles.length; i++) {
    const c = candles[i]!;
    if (direction === "UP") {
      if (wickBreakBarIndex === null && c.high > level) {
        wickBreakBarIndex = i;
      }
      if (closeBreakBarIndex === null && c.close > level) {
        closeBreakBarIndex = i;
      }
    } else {
      if (wickBreakBarIndex === null && c.low < level) {
        wickBreakBarIndex = i;
      }
      if (closeBreakBarIndex === null && c.close < level) {
        closeBreakBarIndex = i;
      }
    }
    if (wickBreakBarIndex !== null && closeBreakBarIndex !== null) {
      break;
    }
  }
  return { wickBreakBarIndex, closeBreakBarIndex };
}

function compareBreakMatch(
  manual: AsrBoundaryBreakTiming,
  proxy: AsrBoundaryBreakTiming
): "MATCH" | "MISMATCH" | "NO_BREAK" | "N/A" {
  if (manual.closeBreakBarIndex === null && proxy.closeBreakBarIndex === null) {
    return "NO_BREAK";
  }
  if (manual.closeBreakBarIndex === null || proxy.closeBreakBarIndex === null) {
    return "MISMATCH";
  }
  return manual.closeBreakBarIndex === proxy.closeBreakBarIndex ? "MATCH" : "MISMATCH";
}

function evaluateStructuralAgreement(
  manual: AsrManualLabelEntry,
  proxy: AsrProxyResult,
  metrics: { usbErrorAtr: number | null; lsbErrorAtr: number | null }
): { agreement: AsrStructuralAgreement; note: string } {
  const usbOk =
    metrics.usbErrorAtr != null && metrics.usbErrorAtr <= ATR_MATCH_TOLERANCE;
  const lsbOk =
    metrics.lsbErrorAtr != null && metrics.lsbErrorAtr <= ATR_MATCH_TOLERANCE;
  if (usbOk && lsbOk) {
    return { agreement: "STRUCTURAL_MATCH", note: "Both boundaries within 0.25 ATR of manual reference." };
  }
  if (usbOk || lsbOk) {
    return {
      agreement: "STRUCTURAL_PARTIAL",
      note: `Partial ATR match (USB ${usbOk ? "ok" : "miss"}, LSB ${lsbOk ? "ok" : "miss"}). Manual hints: ${manual.usbSource ?? "—"}/${manual.lsbSource ?? "—"} vs ${proxy.sources.usbSourceNote}.`,
    };
  }
  return {
    agreement: "STRUCTURAL_MISMATCH",
    note: `Proxy ${proxy.proxyId} does not align within ${ATR_MATCH_TOLERANCE} ATR; review manual ${manual.usbSource ?? "—"}/${manual.lsbSource ?? "—"}.`,
  };
}

export function compareManualToProxy(
  manual: AsrManualLabelEntry,
  proxy: AsrProxyResult,
  candles: readonly Candle[],
  evaluationBarIndex: number,
  atr: number | null
): AsrComparisonMetrics | null {
  if (manual.status !== "REFERENCE_LABEL" || manual.usb == null || manual.lsb == null) {
    return null;
  }
  if (proxy.status !== "OK" || proxy.usb == null || proxy.lsb == null) {
    return null;
  }

  const usbAbsError = Math.abs(proxy.usb - manual.usb);
  const lsbAbsError = Math.abs(proxy.lsb - manual.lsb);
  const usbErrorAtr = atr != null ? usbAbsError / atr : null;
  const lsbErrorAtr = atr != null ? lsbAbsError / atr : null;
  const manualRange = manual.usb - manual.lsb;
  const proxyRange = proxy.usb - proxy.lsb;
  const rangeError = Math.abs(proxyRange - manualRange);
  const rangeErrorPercent =
    manualRange > 0 ? (rangeError / manualRange) * 100 : null;

  const manualUpperBreak = findBreaks(candles, evaluationBarIndex, manual.usb, "UP");
  const manualLowerBreak = findBreaks(candles, evaluationBarIndex, manual.lsb, "DOWN");
  const proxyUpperBreak = findBreaks(candles, evaluationBarIndex, proxy.usb, "UP");
  const proxyLowerBreak = findBreaks(candles, evaluationBarIndex, proxy.lsb, "DOWN");

  const { agreement, note } = evaluateStructuralAgreement(manual, proxy, {
    usbErrorAtr,
    lsbErrorAtr,
  });

  return {
    usbAbsError,
    lsbAbsError,
    usbErrorAtr,
    lsbErrorAtr,
    manualRange,
    proxyRange,
    rangeError,
    rangeErrorPercent,
    structuralAgreement: agreement,
    structuralAgreementNote: note,
    manualUpperBreak,
    manualLowerBreak,
    proxyUpperBreak,
    proxyLowerBreak,
    breakTimingMatchUpper: compareBreakMatch(manualUpperBreak, proxyUpperBreak),
    breakTimingMatchLower: compareBreakMatch(manualLowerBreak, proxyLowerBreak),
  };
}

export function replayAsrProxiesForSymbol(
  symbol: OpportunityRadarSymbol,
  candlesByTf: Record<OpportunityRadarTimeframeId, Candle[]>,
  catalog: AsrManualLabelEntry[]
): AsrReplayRow[] {
  const rows: AsrReplayRow[] = [];
  const structural = buildStructuralSnapshotFromCandles(candlesByTf, symbol);

  for (const tf of ASR_RESEARCH_TIMEFRAMES) {
    const manual = catalog.find((e) => e.symbol === symbol && e.timeframeId === tf);
    if (!manual) {
      continue;
    }
    const candles = candlesByTf[tf];
    const E = resolveEvaluationBarIndex(candles, manual);
    const atr = atrAtBar(candles, E);
    const tfSnap = structural.timeframes[tf];
    const msl = buildMarketStructureSnapshotAtBar({
      candles,
      evaluationBarIndex: E,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
      timeframeId: tf,
    });

    for (const proxyId of PROXY_IDS) {
      const proxy = computeAsrProxy(proxyId, tfSnap, msl);
      const metrics =
        manual.status === "REFERENCE_LABEL"
          ? compareManualToProxy(manual, proxy, candles, E, atr)
          : null;
      rows.push({
        symbol,
        timeframeId: tf,
        manual,
        evaluationBarIndex: E,
        atrAtEvaluation: atr,
        proxy,
        metrics,
      });
    }
  }
  return rows;
}

function median(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export type AsrProxyTier =
  | "STRONG_CANDIDATE"
  | "PARTIAL_CANDIDATE"
  | "WEAK_CANDIDATE"
  | "INVALID";

export type AsrProductionResearchDecision =
  | "ASR_PRODUCTION_READY"
  | "ASR_NEEDS_MORE_RESEARCH"
  | "ASR_MANUAL_METHOD_INCONSISTENT"
  | "ASR_NO_RELIABLE_PROXY_FOUND";

export interface AsrProxyAggregateRow {
  proxyId: AsrProxyId;
  samples: number;
  medianUsbErrorAtr: number | null;
  medianLsbErrorAtr: number | null;
  structuralMatchRate: number | null;
  tier: AsrProxyTier;
  overfitRisk: boolean;
}

export interface AsrProxyComparisonReport {
  schemaVersion: typeof ASR_PROXY_REPLAY_SCHEMA_VERSION;
  generatedAtUtc: string;
  rows: AsrReplayRow[];
  perProxyAggregate: AsrProxyAggregateRow[];
  phaseNotes: {
    phaseA: string;
    phaseB: string;
    phaseC: string;
  };
  productionDecision: AsrProductionResearchDecision;
  manualLabelConsistencyNote: string;
}

function classifyProxyTier(
  samples: number,
  medianUsb: number | null,
  medianLsb: number | null,
  matchRate: number | null,
  invalidRate: number
): AsrProxyTier {
  if (samples === 0 || invalidRate > 0.5) {
    return "INVALID";
  }
  const mUsb = medianUsb ?? Infinity;
  const mLsb = medianLsb ?? Infinity;
  const mr = matchRate ?? 0;
  if (mUsb <= 0.35 && mLsb <= 0.35 && mr >= 0.5) {
    return "STRONG_CANDIDATE";
  }
  if (mUsb <= 0.75 || mLsb <= 0.75 || mr >= 0.25) {
    return "PARTIAL_CANDIDATE";
  }
  return "WEAK_CANDIDATE";
}

export function buildAsrProxyComparisonReport(rows: AsrReplayRow[]): AsrProxyComparisonReport {
  const perProxyAggregate: AsrProxyAggregateRow[] = [];
  const avaxRows = rows.filter((r) => r.symbol === "AVAXUSDT" && r.metrics);
  const validationRows = rows.filter(
    (r) => (r.symbol === "BTCUSDT" || r.symbol === "ETHUSDT") && r.metrics
  );
  const oosRows = rows.filter((r) => r.symbol === "SOLUSDT" && r.metrics);

  for (const proxyId of PROXY_IDS) {
    const subset = rows.filter((r) => r.proxy.proxyId === proxyId);
    const withMetrics = subset.filter((r) => r.metrics != null);
    const usbAtr = withMetrics
      .map((r) => r.metrics!.usbErrorAtr)
      .filter((v): v is number => v != null);
    const lsbAtr = withMetrics
      .map((r) => r.metrics!.lsbErrorAtr)
      .filter((v): v is number => v != null);
    const matchCount = withMetrics.filter(
      (r) => r.metrics!.structuralAgreement === "STRUCTURAL_MATCH"
    ).length;
    const invalidCount = subset.filter((r) => r.proxy.status === "INVALID_PROXY").length;
    const avaxOnly = withMetrics.filter((r) => r.symbol === "AVAXUSDT");
    const nonAvax = withMetrics.filter((r) => r.symbol !== "AVAXUSDT");

    perProxyAggregate.push({
      proxyId,
      samples: withMetrics.length,
      medianUsbErrorAtr: median(usbAtr),
      medianLsbErrorAtr: median(lsbAtr),
      structuralMatchRate:
        withMetrics.length > 0 ? matchCount / withMetrics.length : null,
      tier: classifyProxyTier(
        withMetrics.length,
        median(usbAtr),
        median(lsbAtr),
        withMetrics.length > 0 ? matchCount / withMetrics.length : null,
        subset.length > 0 ? invalidCount / subset.length : 0
      ),
      overfitRisk:
        avaxOnly.length > 0 &&
        nonAvax.length === 0 &&
        withMetrics.length > 0,
    });
  }

  let productionDecision: AsrProductionResearchDecision = "ASR_NEEDS_MORE_RESEARCH";
  const labelsIncomplete = validationRows.length === 0 && oosRows.length === 0;
  if (labelsIncomplete) {
    productionDecision = "ASR_NEEDS_MORE_RESEARCH";
  } else if (
    perProxyAggregate.every((p) => p.tier === "WEAK_CANDIDATE" || p.tier === "INVALID")
  ) {
    productionDecision = "ASR_NO_RELIABLE_PROXY_FOUND";
  } else if (
    perProxyAggregate.some((p) => p.tier === "STRONG_CANDIDATE" && !p.overfitRisk)
  ) {
    productionDecision = "ASR_NEEDS_MORE_RESEARCH";
  }

  return {
    schemaVersion: ASR_PROXY_REPLAY_SCHEMA_VERSION,
    generatedAtUtc: new Date().toISOString(),
    rows,
    perProxyAggregate,
    phaseNotes: {
      phaseA: `AVAX labeled samples with metrics: ${avaxRows.length}.`,
      phaseB: `BTC+ETH validation metric rows: ${validationRows.length}.`,
      phaseC: `SOL labeled metric rows: ${oosRows.length} (2 TF missing labels).`,
    },
    productionDecision,
    manualLabelConsistencyNote:
      "Phase B applies AVAX tier logic (4H macro / 1H setup / LTF leg) across coins; 4 slots remain MISSING where no clear bullish ASR was observed.",
  };
}

export async function runAsrProxyReplayFromCandles(
  candlesBySymbol: Map<
    OpportunityRadarSymbol,
    Record<OpportunityRadarTimeframeId, Candle[]>
  >
): Promise<AsrProxyComparisonReport> {
  const catalog = buildAsrManualLabelCatalogV1();
  const allRows: AsrReplayRow[] = [];
  for (const symbol of ASR_RESEARCH_SYMBOLS) {
    const byTf = candlesBySymbol.get(symbol);
    if (!byTf) {
      continue;
    }
    allRows.push(...replayAsrProxiesForSymbol(symbol, byTf, catalog));
  }
  return buildAsrProxyComparisonReport(allRows);
}
