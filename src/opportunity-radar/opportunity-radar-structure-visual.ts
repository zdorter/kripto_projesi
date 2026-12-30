import type { Candle } from "../wave/types";
import { computeAtrSeries } from "../wave/swing-detector";
import type { SwingPoint } from "../wave/types";
import type {
  OpportunityActiveLegMetrics,
  OpportunityStructurePairMetrics,
  OpportunityStructureSignificanceBand,
  OpportunityTimeframeStructureSnapshot,
  OpportunityTrendComparisonPair,
} from "./opportunity-radar-types";
import { OPPORTUNITY_RADAR_SWING_CONFIG } from "./opportunity-radar-config";

export function classifyStructureSignificanceBand(
  atrNormalized: number | null | undefined
): OpportunityStructureSignificanceBand | null {
  if (atrNormalized == null || !isFinite(atrNormalized)) {
    return null;
  }
  if (atrNormalized < 0.5) {
    return "MICRO";
  }
  if (atrNormalized < 1.0) {
    return "LOCAL";
  }
  if (atrNormalized < 1.5) {
    return "STRUCTURAL";
  }
  return "EXTENDED";
}

function pctChange(from: number, to: number): number | null {
  if (!isFinite(from) || from === 0) {
    return null;
  }
  return ((to - from) / from) * 100;
}

export function computeStructurePairMetrics(
  pair: OpportunityTrendComparisonPair | null,
  candles: readonly Candle[]
): OpportunityStructurePairMetrics | null {
  if (!pair) {
    return null;
  }
  const fromIdx = pair.previous.barIndex;
  const toIdx = pair.latest.barIndex;
  const fromPrice = pair.previous.price;
  const toPrice = pair.latest.price;
  if (
    fromIdx === null ||
    toIdx === null ||
    fromPrice === null ||
    toPrice === null
  ) {
    return null;
  }
  const barsBetween = toIdx - fromIdx;
  const abs = Math.abs(toPrice - fromPrice);
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const atrAt = atr[toIdx] ?? null;
  const atrNormalized =
    atrAt != null && atrAt > 0 && isFinite(atrAt) ? abs / atrAt : null;
  return {
    pctChange: pctChange(fromPrice, toPrice),
    atrNormalized,
    barsBetween,
    significanceBand: classifyStructureSignificanceBand(atrNormalized),
  };
}

export function computeActiveLegMetrics(
  confirmedSwings: readonly SwingPoint[],
  candles: readonly Candle[]
): OpportunityActiveLegMetrics | null {
  if (confirmedSwings.length < 2) {
    return null;
  }
  const ordered = [...confirmedSwings].sort((a, b) => a.index - b.index);
  let prev = ordered[ordered.length - 2]!;
  let cur = ordered[ordered.length - 1]!;
  if (prev.type === cur.type) {
    for (let i = ordered.length - 2; i >= 0; i--) {
      if (ordered[i]!.type !== cur.type) {
        prev = ordered[i]!;
        break;
      }
    }
    if (prev.type === cur.type) {
      return null;
    }
  }
  const bars = cur.index - prev.index;
  const abs = Math.abs(cur.price - prev.price);
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const atrAt = atr[cur.index] ?? null;
  const atrNormalized =
    atrAt != null && atrAt > 0 && isFinite(atrAt) ? abs / atrAt : null;
  return {
    atrNormalized,
    bars,
    significanceBand: classifyStructureSignificanceBand(atrNormalized),
  };
}

export function structureSummaryHeadline(
  snap: OpportunityTimeframeStructureSnapshot
): string {
  const hi = snap.highStructureLabels[snap.highStructureLabels.length - 1];
  const lo = snap.lowStructureLabels[snap.lowStructureLabels.length - 1];
  const labels = [hi, lo].filter(Boolean).join(" + ") || "—";
  const last =
    snap.latestConfirmedSwingType === "HIGH"
      ? "Last swing HIGH"
      : snap.latestConfirmedSwingType === "LOW"
        ? "Last swing LOW"
        : "Last swing —";
  return `${labels} · ${last}`;
}

export function buildTrendDecisionExplanation(
  snap: OpportunityTimeframeStructureSnapshot
): string {
  const hi = snap.highStructureLabels[snap.highStructureLabels.length - 1] ?? "—";
  const lo = snap.lowStructureLabels[snap.lowStructureLabels.length - 1] ?? "—";
  const structPart = `${hi} + ${lo}`;
  const last = snap.latestConfirmedSwingType;

  if (snap.trendContext === "BULLISH") {
    return `${structPart} + last swing HIGH → BULLISH`;
  }
  if (snap.trendContext === "BEARISH") {
    return `${structPart} + last swing LOW → BEARISH`;
  }

  if (hi === "HH" && lo === "HL" && last === "LOW") {
    return `${structPart} + last swing LOW → NEUTRAL`;
  }
  if (hi === "LH" && lo === "LL" && last === "HIGH") {
    return `${structPart} + last swing HIGH → NEUTRAL`;
  }
  const bullishPair = hi === "HH" && lo === "HL";
  const bearishPair = hi === "LH" && lo === "LL";
  if (!bullishPair && !bearishPair) {
    return `${structPart} → mixed structure → NEUTRAL`;
  }
  const lastLabel =
    last === "HIGH" ? "last swing HIGH" : last === "LOW" ? "last swing LOW" : "last swing —";
  return `${structPart} + ${lastLabel} → NEUTRAL`;
}

export function formatSignedPct(pct: number | null): string {
  if (pct == null || !isFinite(pct)) {
    return "N/A";
  }
  const sign = pct >= 0 ? "+" : "";
  return `${sign}${pct.toFixed(2)}%`;
}

export function formatAtrValue(atrNormalized: number | null): string {
  if (atrNormalized == null || !isFinite(atrNormalized)) {
    return "N/A";
  }
  return `${atrNormalized.toFixed(2)} ATR`;
}

export function formatPairMetricsLine(
  kind: "High pair" | "Low pair",
  label: string,
  metrics: OpportunityStructurePairMetrics | null
): string {
  if (!metrics) {
    return `${kind}\n${label} · N/A`;
  }
  const band = metrics.significanceBand ?? "N/A";
  const atr = formatAtrValue(metrics.atrNormalized);
  const pct = formatSignedPct(metrics.pctChange);
  const bars =
    metrics.barsBetween != null ? `${metrics.barsBetween} bars` : "N/A";
  return `${kind}\n${label} · ${band} · ${atr} · ${pct} · ${bars}`;
}

export function formatActiveLegLine(
  metrics: OpportunityActiveLegMetrics | null
): string {
  if (!metrics) {
    return "Active leg\nN/A";
  }
  const band = metrics.significanceBand ?? "N/A";
  const atr = formatAtrValue(metrics.atrNormalized);
  const bars = metrics.bars != null ? `${metrics.bars} bars` : "N/A";
  return `Active leg\n${band} · ${atr} · ${bars}`;
}
