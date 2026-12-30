import type { Candle } from "../wave/types";
import type { SwingPoint } from "../wave/types";
import type {
  OpportunityRadarSymbol,
  OpportunityRadarTimeframeId,
  OpportunityStructureSignificanceBand,
  OpportunityTimeframeStructureSnapshot,
} from "./opportunity-radar-types";
import {
  buildTrendDecisionExplanation,
  classifyStructureSignificanceBand,
} from "./opportunity-radar-structure-visual";
import { computeAtrSeries } from "../wave/swing-detector";
import { OPPORTUNITY_RADAR_SWING_CONFIG } from "./opportunity-radar-config";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import { closedEvaluationBarIndex } from "./opportunity-radar-config";
import { buildTimeframeStructureSnapshot } from "./opportunity-radar-structure";

export type StructuralValidationPairKind = "HIGH" | "LOW";

export interface StructuralValidationPairRow {
  symbol: OpportunityRadarSymbol;
  timeframeId: OpportunityRadarTimeframeId;
  pairKind: StructuralValidationPairKind;
  label: string;
  previousBarIndex: number | null;
  latestBarIndex: number | null;
  previousPrice: number | null;
  latestPrice: number | null;
  priceDifference: number | null;
  percentageDifference: number | null;
  atrNormalizedDifference: number | null;
  barsBetween: number | null;
  band: OpportunityStructureSignificanceBand | null;
}

export interface StructuralValidationLegRow {
  symbol: OpportunityRadarSymbol;
  timeframeId: OpportunityRadarTimeframeId;
  startSwingType: "HIGH" | "LOW";
  endSwingType: "HIGH" | "LOW";
  startBarIndex: number;
  endBarIndex: number;
  startPrice: number;
  endPrice: number;
  direction: "UP" | "DOWN";
  priceMove: number;
  percentageMove: number | null;
  atrNormalizedMove: number | null;
  bars: number;
  band: OpportunityStructureSignificanceBand | null;
}

export interface StructuralValidationTrendCheck {
  symbol: OpportunityRadarSymbol;
  timeframeId: OpportunityRadarTimeframeId;
  trendContext: OpportunityTimeframeStructureSnapshot["trendContext"];
  latestHighLabel: string | null;
  latestLowLabel: string | null;
  latestConfirmedSwingType: OpportunityTimeframeStructureSnapshot["latestConfirmedSwingType"];
  explanation: string;
  consistentWithMslTrend: boolean;
}

export interface StructuralValidationMtfRow {
  symbol: OpportunityRadarSymbol;
  ltf: OpportunityRadarTimeframeId;
  htf: OpportunityRadarTimeframeId | null;
  htfTrend: string | null;
  ltfTrend: string;
  ltfHighPairAtr: number | null;
  ltfHighPairBand: OpportunityStructureSignificanceBand | null;
  ltfLowPairAtr: number | null;
  ltfLowPairBand: OpportunityStructureSignificanceBand | null;
  pairLegComboHigh: string | null;
  pairLegComboLow: string | null;
}

export interface NumericAggregate {
  count: number;
  min: number | null;
  p25: number | null;
  median: number | null;
  p75: number | null;
  max: number | null;
}

export interface BandDistribution {
  count: number;
  microPct: number;
  localPct: number;
  structuralPct: number;
  extendedPct: number;
  unknownPct: number;
}

export interface TimeframePairAggregate {
  timeframeId: OpportunityRadarTimeframeId;
  pairKind: StructuralValidationPairKind | "ALL";
  atrNormalized: NumericAggregate;
  bands: BandDistribution;
}

export interface TimeframeLegAggregate {
  timeframeId: OpportunityRadarTimeframeId;
  atrNormalized: NumericAggregate;
  bands: BandDistribution;
}

export interface StructuralValidationCell {
  symbol: OpportunityRadarSymbol;
  timeframeId: OpportunityRadarTimeframeId;
  evaluationTimestampUtc: string;
  evaluationBarIndex: number;
  pairs: StructuralValidationPairRow[];
  leg: StructuralValidationLegRow | null;
  trend: StructuralValidationTrendCheck;
  pairLegProfile: string | null;
}

export interface StructuralValidationReport {
  evaluationTime: string;
  config: typeof OPPORTUNITY_RADAR_SWING_CONFIG;
  symbols: readonly OpportunityRadarSymbol[];
  timeframes: readonly OpportunityRadarTimeframeId[];
  cells: StructuralValidationCell[];
  diagnosticTable: StructuralValidationPairRow[];
  pairMeasurements: StructuralValidationPairRow[];
  legMeasurements: StructuralValidationLegRow[];
  timeframeAggregates: {
    pairsByTf: TimeframePairAggregate[];
    legsByTf: TimeframeLegAggregate[];
    microStructureObservedPctByTf: Record<
      OpportunityRadarTimeframeId,
      { highPairMicroPct: number; lowPairMicroPct: number; anyPairMicroPct: number }
    >;
  };
  mtfContext: StructuralValidationMtfRow[];
  extremeExamples: {
    smallestPair: StructuralValidationPairRow | null;
    largestPair: StructuralValidationPairRow | null;
    smallPairLargeLeg: Array<{
      symbol: OpportunityRadarSymbol;
      timeframeId: OpportunityRadarTimeframeId;
      pair: StructuralValidationPairRow;
      leg: StructuralValidationLegRow;
      profile: string;
    }>;
    largePairSmallLeg: Array<{
      symbol: OpportunityRadarSymbol;
      timeframeId: OpportunityRadarTimeframeId;
      pair: StructuralValidationPairRow;
      leg: StructuralValidationLegRow;
      profile: string;
    }>;
    chartVerificationSamples: Array<{
      symbol: OpportunityRadarSymbol;
      timeframeId: OpportunityRadarTimeframeId;
      pairKind: StructuralValidationPairKind;
      previousBarIndex: number;
      latestBarIndex: number;
      previousPrice: number;
      latestPrice: number;
      label: string;
      atrNormalizedDifference: number | null;
    }>;
  };
  trendValidation: StructuralValidationTrendCheck[];
}

const HTF_OF: Partial<Record<OpportunityRadarTimeframeId, OpportunityRadarTimeframeId>> = {
  "5M": "15M",
  "15M": "1H",
  "1H": "4H",
};

export function quantile(sorted: number[], q: number): number | null {
  if (sorted.length === 0) {
    return null;
  }
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) {
    return sorted[lo]!;
  }
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

export function numericAggregate(values: (number | null | undefined)[]): NumericAggregate {
  const v = values.filter((x): x is number => x != null && isFinite(x));
  if (!v.length) {
    return { count: 0, min: null, p25: null, median: null, p75: null, max: null };
  }
  v.sort((a, b) => a - b);
  return {
    count: v.length,
    min: v[0]!,
    p25: quantile(v, 0.25),
    median: quantile(v, 0.5),
    p75: quantile(v, 0.75),
    max: v[v.length - 1]!,
  };
}

export function bandDistribution(
  bands: (OpportunityStructureSignificanceBand | null | undefined)[]
): BandDistribution {
  const n = bands.length;
  if (n === 0) {
    return {
      count: 0,
      microPct: 0,
      localPct: 0,
      structuralPct: 0,
      extendedPct: 0,
      unknownPct: 0,
    };
  }
  const pct = (kind: OpportunityStructureSignificanceBand | "UNKNOWN") =>
    (bands.filter((b) => (kind === "UNKNOWN" ? b == null : b === kind)).length / n) * 100;
  return {
    count: n,
    microPct: pct("MICRO"),
    localPct: pct("LOCAL"),
    structuralPct: pct("STRUCTURAL"),
    extendedPct: pct("EXTENDED"),
    unknownPct: pct("UNKNOWN"),
  };
}

function pctChange(from: number, to: number): number | null {
  if (!isFinite(from) || from === 0) {
    return null;
  }
  return ((to - from) / from) * 100;
}

export function pairRowFromSnapshot(
  symbol: OpportunityRadarSymbol,
  snap: OpportunityTimeframeStructureSnapshot,
  pairKind: StructuralValidationPairKind
): StructuralValidationPairRow | null {
  const pair = pairKind === "HIGH" ? snap.latestHighPair : snap.latestLowPair;
  const metrics = pairKind === "HIGH" ? snap.latestHighPairMetrics : snap.latestLowPairMetrics;
  if (!pair) {
    return null;
  }
  const fromPrice = pair.previous.price;
  const toPrice = pair.latest.price;
  const priceDifference =
    fromPrice != null && toPrice != null ? Math.abs(toPrice - fromPrice) : null;
  return {
    symbol,
    timeframeId: snap.timeframeId,
    pairKind,
    label: pair.structureLabel,
    previousBarIndex: pair.previous.barIndex,
    latestBarIndex: pair.latest.barIndex,
    previousPrice: fromPrice,
    latestPrice: toPrice,
    priceDifference,
    percentageDifference: metrics?.pctChange ?? null,
    atrNormalizedDifference: metrics?.atrNormalized ?? null,
    barsBetween: metrics?.barsBetween ?? null,
    band: metrics?.significanceBand ?? null,
  };
}

export function resolveActiveLegSwings(
  confirmedSwings: readonly SwingPoint[]
): { prev: SwingPoint; cur: SwingPoint } | null {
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
  return { prev, cur };
}

export function activeLegFromSwings(
  symbol: OpportunityRadarSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  confirmedSwings: readonly SwingPoint[],
  candles: readonly Candle[]
): StructuralValidationLegRow | null {
  const legs = resolveActiveLegSwings(confirmedSwings);
  if (!legs) {
    return null;
  }
  const { prev, cur } = legs;
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const atrAt = atr[cur.index] ?? null;
  const priceMove = Math.abs(cur.price - prev.price);
  const atrNormalizedMove =
    atrAt != null && atrAt > 0 ? priceMove / atrAt : null;
  const direction: "UP" | "DOWN" = cur.price >= prev.price ? "UP" : "DOWN";
  const band = classifyStructureSignificanceBand(atrNormalizedMove);
  return {
    symbol,
    timeframeId,
    startSwingType: prev.type,
    endSwingType: cur.type,
    startBarIndex: prev.index,
    endBarIndex: cur.index,
    startPrice: prev.price,
    endPrice: cur.price,
    direction,
    priceMove,
    percentageMove: pctChange(prev.price, cur.price),
    atrNormalizedMove,
    bars: cur.index - prev.index,
    band,
  };
}

export function pairLegProfileLabel(
  pairBand: OpportunityStructureSignificanceBand | null,
  legBand: OpportunityStructureSignificanceBand | null
): string | null {
  if (!pairBand || !legBand) {
    return null;
  }
  return `PAIR ${pairBand} + LEG ${legBand}`;
}

export function trendValidationFromSnapshot(
  symbol: OpportunityRadarSymbol,
  snap: OpportunityTimeframeStructureSnapshot
): StructuralValidationTrendCheck {
  const explanation = buildTrendDecisionExplanation(snap);
  const hi = snap.highStructureLabels[snap.highStructureLabels.length - 1] ?? null;
  const lo = snap.lowStructureLabels[snap.lowStructureLabels.length - 1] ?? null;
  const last = snap.latestConfirmedSwingType;
  let consistent = true;
  if (snap.trendContext === "BULLISH") {
    consistent = hi === "HH" && lo === "HL" && last === "HIGH";
  } else if (snap.trendContext === "BEARISH") {
    consistent = hi === "LH" && lo === "LL" && last === "LOW";
  }
  return {
    symbol,
    timeframeId: snap.timeframeId,
    trendContext: snap.trendContext,
    latestHighLabel: hi,
    latestLowLabel: lo,
    latestConfirmedSwingType: last,
    explanation,
    consistentWithMslTrend: consistent,
  };
}

export function buildValidationCell(
  symbol: OpportunityRadarSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  snap: OpportunityTimeframeStructureSnapshot,
  candles: readonly Candle[],
  confirmedSwings: readonly SwingPoint[]
): StructuralValidationCell {
  const high = pairRowFromSnapshot(symbol, snap, "HIGH");
  const low = pairRowFromSnapshot(symbol, snap, "LOW");
  const pairs = [high, low].filter((p): p is StructuralValidationPairRow => p != null);
  const leg = activeLegFromSwings(symbol, timeframeId, confirmedSwings, candles);
  const trend = trendValidationFromSnapshot(symbol, snap);
  const pairLegProfile =
    high && leg
      ? pairLegProfileLabel(high.band, leg.band)
      : null;
  return {
    symbol,
    timeframeId,
    evaluationTimestampUtc: snap.evaluationTimestampUtc,
    evaluationBarIndex: snap.evaluationBarIndex,
    pairs,
    leg,
    trend,
    pairLegProfile,
  };
}

export function aggregatePairsByTimeframe(
  rows: StructuralValidationPairRow[],
  timeframes: readonly OpportunityRadarTimeframeId[]
): TimeframePairAggregate[] {
  const out: TimeframePairAggregate[] = [];
  for (const tf of timeframes) {
    for (const kind of ["HIGH", "LOW", "ALL"] as const) {
      const subset = rows.filter((r) => {
        if (r.timeframeId !== tf) {
          return false;
        }
        return kind === "ALL" ? true : r.pairKind === kind;
      });
      out.push({
        timeframeId: tf,
        pairKind: kind,
        atrNormalized: numericAggregate(subset.map((r) => r.atrNormalizedDifference)),
        bands: bandDistribution(subset.map((r) => r.band)),
      });
    }
  }
  return out;
}

export function aggregateLegsByTimeframe(
  legs: StructuralValidationLegRow[],
  timeframes: readonly OpportunityRadarTimeframeId[]
): TimeframeLegAggregate[] {
  return timeframes.map((tf) => {
    const subset = legs.filter((l) => l.timeframeId === tf);
    return {
      timeframeId: tf,
      atrNormalized: numericAggregate(subset.map((l) => l.atrNormalizedMove)),
      bands: bandDistribution(subset.map((l) => l.band)),
    };
  });
}

export function microStructureObservedByTf(
  rows: StructuralValidationPairRow[],
  timeframes: readonly OpportunityRadarTimeframeId[]
): Record<
  OpportunityRadarTimeframeId,
  { highPairMicroPct: number; lowPairMicroPct: number; anyPairMicroPct: number }
> {
  const out = {} as Record<
    OpportunityRadarTimeframeId,
    { highPairMicroPct: number; lowPairMicroPct: number; anyPairMicroPct: number }
  >;
  for (const tf of timeframes) {
    const tfRows = rows.filter((r) => r.timeframeId === tf);
    const highRows = tfRows.filter((r) => r.pairKind === "HIGH");
    const lowRows = tfRows.filter((r) => r.pairKind === "LOW");
    const microPct = (rs: StructuralValidationPairRow[]) =>
      rs.length === 0
        ? 0
        : (rs.filter((r) => r.band === "MICRO").length / rs.length) * 100;
    out[tf] = {
      highPairMicroPct: microPct(highRows),
      lowPairMicroPct: microPct(lowRows),
      anyPairMicroPct: microPct(tfRows),
    };
  }
  return out;
}

export function buildMtfContextRows(
  cells: StructuralValidationCell[],
  snapshotsBySymbol: Record<
    OpportunityRadarSymbol,
    Record<OpportunityRadarTimeframeId, OpportunityTimeframeStructureSnapshot>
  >
): StructuralValidationMtfRow[] {
  const out: StructuralValidationMtfRow[] = [];
  for (const cell of cells) {
    const htf = HTF_OF[cell.timeframeId];
    if (!htf) {
      continue;
    }
    const htfSnap = snapshotsBySymbol[cell.symbol]?.[htf];
    const high = cell.pairs.find((p) => p.pairKind === "HIGH");
    const low = cell.pairs.find((p) => p.pairKind === "LOW");
    out.push({
      symbol: cell.symbol,
      ltf: cell.timeframeId,
      htf,
      htfTrend: htfSnap?.trendContext ?? null,
      ltfTrend: cell.trend.trendContext,
      ltfHighPairAtr: high?.atrNormalizedDifference ?? null,
      ltfHighPairBand: high?.band ?? null,
      ltfLowPairAtr: low?.atrNormalizedDifference ?? null,
      ltfLowPairBand: low?.band ?? null,
      pairLegComboHigh:
        high && cell.leg
          ? pairLegProfileLabel(high.band, cell.leg.band)
          : null,
      pairLegComboLow:
        low && cell.leg
          ? pairLegProfileLabel(low.band, cell.leg.band)
          : null,
    });
  }
  return out;
}

function findExtremes(
  cells: StructuralValidationCell[]
): StructuralValidationReport["extremeExamples"] {
  const pairs = cells.flatMap((c) => c.pairs);
  const withAtr = pairs.filter((p) => p.atrNormalizedDifference != null);
  withAtr.sort(
    (a, b) => (a.atrNormalizedDifference ?? 0) - (b.atrNormalizedDifference ?? 0)
  );
  const smallestPair = withAtr[0] ?? null;
  const largestPair = withAtr[withAtr.length - 1] ?? null;

  const smallPairLargeLeg: StructuralValidationReport["extremeExamples"]["smallPairLargeLeg"] =
    [];
  const largePairSmallLeg: StructuralValidationReport["extremeExamples"]["largePairSmallLeg"] =
    [];

  for (const cell of cells) {
    if (!cell.leg || cell.leg.atrNormalizedMove == null) {
      continue;
    }
    for (const pair of cell.pairs) {
      if (pair.atrNormalizedDifference == null) {
        continue;
      }
      if (pair.atrNormalizedDifference < 0.5 && cell.leg.atrNormalizedMove >= 1.5) {
        smallPairLargeLeg.push({
          symbol: cell.symbol,
          timeframeId: cell.timeframeId,
          pair,
          leg: cell.leg,
          profile: pairLegProfileLabel(pair.band, cell.leg.band) ?? "",
        });
      }
      if (pair.atrNormalizedDifference >= 1.0 && cell.leg.atrNormalizedMove < 1.0) {
        largePairSmallLeg.push({
          symbol: cell.symbol,
          timeframeId: cell.timeframeId,
          pair,
          leg: cell.leg,
          profile: pairLegProfileLabel(pair.band, cell.leg.band) ?? "",
        });
      }
    }
  }

  const chartVerificationSamples = [
    smallestPair,
    largestPair,
    smallPairLargeLeg[0]?.pair,
    largePairSmallLeg[0]?.pair,
  ]
    .filter((p): p is StructuralValidationPairRow => p != null)
    .map((p) => ({
      symbol: p.symbol,
      timeframeId: p.timeframeId,
      pairKind: p.pairKind,
      previousBarIndex: p.previousBarIndex!,
      latestBarIndex: p.latestBarIndex!,
      previousPrice: p.previousPrice!,
      latestPrice: p.latestPrice!,
      label: p.label,
      atrNormalizedDifference: p.atrNormalizedDifference,
    }));

  return {
    smallestPair,
    largestPair,
    smallPairLargeLeg: smallPairLargeLeg.slice(0, 12),
    largePairSmallLeg: largePairSmallLeg.slice(0, 12),
    chartVerificationSamples,
  };
}

export function buildStructuralValidationReport(
  symbolCandles: Record<
    OpportunityRadarSymbol,
    Record<OpportunityRadarTimeframeId, readonly Candle[]>
  >,
  options?: { evaluationTime?: string; symbols?: readonly OpportunityRadarSymbol[] }
): StructuralValidationReport {
  const symbols = options?.symbols ?? (Object.keys(symbolCandles) as OpportunityRadarSymbol[]);
  const timeframes = ["4H", "1H", "15M", "5M"] as const;
  const cells: StructuralValidationCell[] = [];
  const snapshotsBySymbol = {} as Record<
    OpportunityRadarSymbol,
    Record<OpportunityRadarTimeframeId, OpportunityTimeframeStructureSnapshot>
  >;

  for (const symbol of symbols) {
    snapshotsBySymbol[symbol] = {} as Record<
      OpportunityRadarTimeframeId,
      OpportunityTimeframeStructureSnapshot
    >;
    for (const tf of timeframes) {
      const candles = symbolCandles[symbol]![tf]!;
      const snap = buildTimeframeStructureSnapshot(tf, candles);
      snapshotsBySymbol[symbol][tf] = snap;
      const E = closedEvaluationBarIndex(candles.length);
      const msl = buildMarketStructureSnapshotAtBar({
        candles: [...candles],
        evaluationBarIndex: E,
        swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
      });
      cells.push(
        buildValidationCell(symbol, tf, snap, candles, msl.confirmedSwings)
      );
    }
  }

  const pairMeasurements = cells.flatMap((c) => c.pairs);
  const legMeasurements = cells.map((c) => c.leg).filter((l): l is StructuralValidationLegRow => l != null);
  const trendValidation = cells.map((c) => c.trend);
  const evaluationTime =
    options?.evaluationTime ??
    cells.find((c) => c.timeframeId === "5M")?.evaluationTimestampUtc ??
    new Date().toISOString();

  return {
    evaluationTime,
    config: OPPORTUNITY_RADAR_SWING_CONFIG,
    symbols,
    timeframes,
    cells,
    diagnosticTable: pairMeasurements,
    pairMeasurements,
    legMeasurements,
    timeframeAggregates: {
      pairsByTf: aggregatePairsByTimeframe(pairMeasurements, timeframes),
      legsByTf: aggregateLegsByTimeframe(legMeasurements, timeframes),
      microStructureObservedPctByTf: microStructureObservedByTf(pairMeasurements, timeframes),
    },
    mtfContext: buildMtfContextRows(cells, snapshotsBySymbol),
    extremeExamples: findExtremes(cells),
    trendValidation,
  };
}

export function formatValidationSummaryText(report: StructuralValidationReport): string {
  const lines: string[] = [];
  lines.push(`Structural Validation Diagnostic`);
  lines.push(`Evaluation: ${report.evaluationTime}`);
  lines.push(`Config: ${JSON.stringify(report.config)}`);
  lines.push(``);
  lines.push(`SYMBOL | TF | STRUCTURE | PAIR | ATR | % | BARS | BAND`);
  for (const row of report.diagnosticTable) {
    const sym = row.symbol.replace("USDT", "");
    const pct =
      row.percentageDifference != null
        ? `${row.percentageDifference >= 0 ? "+" : ""}${row.percentageDifference.toFixed(2)}%`
        : "N/A";
    const atr =
      row.atrNormalizedDifference != null
        ? row.atrNormalizedDifference.toFixed(2)
        : "N/A";
    const bars = row.barsBetween != null ? String(row.barsBetween) : "N/A";
    lines.push(
      `${sym} | ${row.timeframeId} | ${row.pairKind} | ${row.label} | ${atr} | ${pct} | ${bars} | ${row.band ?? "N/A"}`
    );
  }
  lines.push(``);
  lines.push(`--- Timeframe aggregates (ALL pairs) ---`);
  for (const tf of report.timeframes) {
    const agg = report.timeframeAggregates.pairsByTf.find(
      (a) => a.timeframeId === tf && a.pairKind === "ALL"
    );
    const micro = report.timeframeAggregates.microStructureObservedPctByTf[tf];
    const leg = report.timeframeAggregates.legsByTf.find((l) => l.timeframeId === tf);
    if (!agg) {
      continue;
    }
    lines.push(`${tf}`);
    lines.push(
      `  Median pair ATR: ${agg.atrNormalized.median?.toFixed(2) ?? "N/A"} (p25 ${agg.atrNormalized.p25?.toFixed(2) ?? "N/A"}, p75 ${agg.atrNormalized.p75?.toFixed(2) ?? "N/A"})`
    );
    lines.push(
      `  MICRO ${agg.bands.microPct.toFixed(1)}% | LOCAL ${agg.bands.localPct.toFixed(1)}% | STRUCTURAL ${agg.bands.structuralPct.toFixed(1)}% | EXTENDED ${agg.bands.extendedPct.toFixed(1)}%`
    );
    lines.push(
      `  MICRO STRUCTURE OBSERVED (latest pairs): high ${micro?.highPairMicroPct.toFixed(1)}% | low ${micro?.lowPairMicroPct.toFixed(1)}% | any ${micro?.anyPairMicroPct.toFixed(1)}%`
    );
    if (leg) {
      lines.push(
        `  Leg median ATR: ${leg.atrNormalized.median?.toFixed(2) ?? "N/A"} (p25 ${leg.atrNormalized.p25?.toFixed(2) ?? "N/A"}, p75 ${leg.atrNormalized.p75?.toFixed(2) ?? "N/A"})`
      );
    }
    lines.push(``);
  }
  return lines.join("\n");
}
