/**
 * 4H structural swing significance research (RESEARCH ONLY).
 * MSL output is preserved; models simulate a separate structural display layer.
 */
import type { Candle } from "../wave/types";
import type { SwingPoint } from "../wave/types";
import type { ClassifiedStructureEvent } from "../wave/market-structure/market-structure-break-types";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import type { MarketStructureSwingAnnotation } from "../wave/market-structure/market-structure-types";
import { computeAtrSeries } from "../wave/swing-detector";
import {
  classifyHighStructure,
  classifyLowStructure,
} from "../wave/trend-detector";
import {
  closedEvaluationBarIndex,
  OPPORTUNITY_RADAR_SWING_CONFIG,
  OPPORTUNITY_RADAR_SYMBOLS,
} from "./opportunity-radar-config";
import {
  buildTimeframeStructureSnapshot,
} from "./opportunity-radar-structure";
import {
  classifyStructureSignificanceBand,
  computeStructurePairMetrics,
} from "./opportunity-radar-structure-visual";
import type { OpportunityRadarSymbol, OpportunityStructureSignificanceBand } from "./opportunity-radar-types";

export const OR_4H_STRUCTURAL_SWING_SCHEMA = "4H_STRUCTURAL_SWING_RESEARCH_V1" as const;
export const RESEARCH_BTCUSDT_4H_CLOSED_BARS = 299 as const;

export type ResearchAssessment = "POOR" | "WEAK" | "ACCEPTABLE" | "PROMISING" | "STRONG";
export type StructuralLayerDecision =
  | "KEEP_MSL_UNCHANGED"
  | "ADD_STRUCTURAL_LAYER"
  | "RESEARCH_MORE"
  | "MSL_CHANGE_CONSIDERED";

export interface SwingResearchRow {
  pivotIndex: number;
  timestampUtc: string;
  price: number;
  type: "HIGH" | "LOW";
  mslStructureLabel: string;
  confirmationBarIndex: number;
  barsSincePrevSameSide: number | null;
  priceDeltaPrevSameSide: number | null;
  atrAtPivot: number | null;
  atrMultipleSameSide: number | null;
  significanceBand: OpportunityStructureSignificanceBand | null;
  isProtectedAnchor: boolean;
}

export interface ProductionFlowDoc {
  swingDetection: string;
  swingConfirmation: string;
  hhHlLhLl: string;
  significance: string;
  chartDisplay: string;
  protectedLevels: string;
  trend: string;
}

export interface ModelResultSummary {
  modelId: string;
  swingCount: number;
  lhCount: number;
  llCount: number;
  hhCount: number;
  hlCount: number;
  lhLlReductionPct: number;
  avgForwardMfeAtr12: number | null;
  lowQualityRate: number | null;
  assessment: ResearchAssessment;
}

export interface Coin4hStructuralReport {
  symbol: OpportunityRadarSymbol;
  candleCount: number;
  evaluationBarIndex: number;
  evaluationClose: number;
  evaluationAtr: number | null;
  latestHighPairLabel: string | null;
  latestLowPairLabel: string | null;
  latestHighPairBand: OpportunityStructureSignificanceBand | null;
  latestLowPairBand: OpportunityStructureSignificanceBand | null;
  baselineSwingCount: number;
  significanceByLabel: Record<string, Record<string, number>>;
  models: ModelResultSummary[];
}

export interface FourHourStructuralSwingResearchReport {
  schemaVersion: typeof OR_4H_STRUCTURAL_SWING_SCHEMA;
  productionImplementationAllowed: false;
  generatedAtUtc: string;
  productionFlow: ProductionFlowDoc;
  lookAhead: {
    selectionUsesFuture: false;
    validationUsesFuture: true;
    note: string;
  };
  btcBaseline: {
    swings: SwingResearchRow[];
    latestFocus: Array<{
      role: string;
      label: string;
      price: number;
      bars: number | null;
      atrMultiple: number | null;
      band: string | null;
    }>;
    pairSignificanceTable: Record<string, Record<string, number>>;
    bosChochAfterStructuralLh: { bosDown: number; chochDown: number; none: number };
    protectedOverlapRate: number;
  };
  coinReports: Coin4hStructuralReport[];
  modelComparisonTable: ModelResultSummary[];
  recommendation: {
    decision: StructuralLayerDecision;
    bestModelId: string;
    structuralRule: string;
    rationale: string[];
  };
  productionSafety: Record<string, string>;
}

export function sliceBtcUsdt4hResearchWindow(candles: readonly Candle[]): readonly Candle[] {
  if (candles.length <= RESEARCH_BTCUSDT_4H_CLOSED_BARS) {
    return candles;
  }
  return candles.slice(-RESEARCH_BTCUSDT_4H_CLOSED_BARS);
}

function atrAt(candles: readonly Candle[], idx: number): number | null {
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const v = atr[idx];
  return v != null && isFinite(v) && v > 0 ? v : null;
}

function sameSideMetrics(
  swings: readonly SwingPoint[],
  idx: number,
  candles: readonly Candle[]
): Pick<
  SwingResearchRow,
  "barsSincePrevSameSide" | "priceDeltaPrevSameSide" | "atrMultipleSameSide" | "significanceBand" | "atrAtPivot"
> {
  const cur = swings[idx]!;
  const atrAtPivot = atrAt(candles, cur.index);
  let prev: SwingPoint | null = null;
  for (let j = idx - 1; j >= 0; j--) {
    if (swings[j]!.type === cur.type) {
      prev = swings[j]!;
      break;
    }
  }
  if (!prev) {
    return {
      barsSincePrevSameSide: null,
      priceDeltaPrevSameSide: null,
      atrMultipleSameSide: null,
      significanceBand: null,
      atrAtPivot,
    };
  }
  const bars = cur.index - prev.index;
  const delta = Math.abs(cur.price - prev.price);
  const atrMult = atrAtPivot != null ? delta / atrAtPivot : null;
  return {
    barsSincePrevSameSide: bars,
    priceDeltaPrevSameSide: delta,
    atrMultipleSameSide: atrMult,
    significanceBand: classifyStructureSignificanceBand(atrMult),
    atrAtPivot,
  };
}

export function buildMslBaselineRowsFromSnapshot(
  snapshot: ReturnType<typeof buildMarketStructureSnapshotAtBar>,
  candles: readonly Candle[],
  protectedPivotIndices?: Set<number>
): SwingResearchRow[] {
  const byPivot = new Map(
    snapshot.zigzag.externalStructure.map((a) => [a.pivotIndex, a] as const)
  );
  const confirmed = snapshot.confirmedSwings;
  return confirmed.map((s, i) => {
    const ann = byPivot.get(s.index);
    const m = sameSideMetrics(confirmed, i, candles);
    return {
      pivotIndex: s.index,
      timestampUtc: new Date(s.time).toISOString(),
      price: s.price,
      type: s.type,
      mslStructureLabel: ann?.structureLabel ?? "UNKNOWN",
      confirmationBarIndex: s.index + OPPORTUNITY_RADAR_SWING_CONFIG.rightBars,
      ...m,
      isProtectedAnchor: protectedPivotIndices?.has(s.index) ?? false,
    };
  });
}

export function extractMslBaselineRows(
  candles: readonly Candle[],
  protectedPivotIndices?: Set<number>
): { snapshot: ReturnType<typeof buildMarketStructureSnapshotAtBar>; rows: SwingResearchRow[] } {
  const E = closedEvaluationBarIndex(candles.length);
  const snapshot = buildMarketStructureSnapshotAtBar({
    candles: [...candles],
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  return {
    snapshot,
    rows: buildMslBaselineRowsFromSnapshot(snapshot, candles, protectedPivotIndices),
  };
}

export function protectedPivotSet(snapshot: ReturnType<typeof buildMarketStructureSnapshotAtBar>): Set<number> {
  const set = new Set<number>();
  for (const p of snapshot.protected.protectedHighs) {
    if (p.statusAtE === "ACTIVE") {
      set.add(p.pivotIndex);
    }
  }
  for (const p of snapshot.protected.protectedLows) {
    if (p.statusAtE === "ACTIVE") {
      set.add(p.pivotIndex);
    }
  }
  return set;
}

export function significanceTableForLabels(rows: SwingResearchRow[]): Record<string, Record<string, number>> {
  const labels = ["HH", "HL", "LH", "LL", "UNKNOWN", "SH", "SL"] as const;
  const bands = ["MICRO", "LOCAL", "STRUCTURAL", "EXTENDED", "null"] as const;
  const table: Record<string, Record<string, number>> = {};
  for (const l of labels) {
    table[l] = Object.fromEntries(bands.map((b) => [b, 0]));
  }
  for (const r of rows) {
    const band = r.significanceBand ?? "null";
    const key = labels.includes(r.mslStructureLabel as (typeof labels)[number])
      ? r.mslStructureLabel
      : "UNKNOWN";
    table[key]![band] = (table[key]![band] ?? 0) + 1;
  }
  return table;
}

function swingsFromRows(rows: SwingResearchRow[]): SwingPoint[] {
  return rows.map((r) => ({
    index: r.pivotIndex,
    time: Date.parse(r.timestampUtc),
    price: r.price,
    type: r.type,
    strength: 0,
    confirmed: true,
  }));
}

export function relabelStructuralSequence(filtered: SwingResearchRow[]): SwingResearchRow[] {
  const swings = swingsFromRows(filtered);
  let prevHigh: SwingPoint | null = null;
  let prevLow: SwingPoint | null = null;
  return filtered.map((row) => {
    const s = swings.find((x) => x.index === row.pivotIndex)!;
    let label = row.mslStructureLabel;
    if (s.type === "HIGH") {
      label = prevHigh ? classifyHighStructure(prevHigh, s) : "UNKNOWN";
      prevHigh = s;
    } else {
      label = prevLow ? classifyLowStructure(prevLow, s) : "UNKNOWN";
      prevLow = s;
    }
    return { ...row, mslStructureLabel: label };
  });
}

function modelA(rows: SwingResearchRow[]): SwingResearchRow[] {
  return rows.filter(
    (r) => r.significanceBand === "STRUCTURAL" || r.significanceBand === "EXTENDED"
  );
}

function modelB(rows: SwingResearchRow[], minAtr: number): SwingResearchRow[] {
  return rows.filter((r) => r.atrMultipleSameSide != null && r.atrMultipleSameSide >= minAtr);
}

function modelC(rows: SwingResearchRow[], minBars: number): SwingResearchRow[] {
  return rows.filter((r) => r.barsSincePrevSameSide != null && r.barsSincePrevSameSide >= minBars);
}

function modelD(rows: SwingResearchRow[], minAtr: number, minBars: number): SwingResearchRow[] {
  return rows.filter(
    (r) =>
      r.atrMultipleSameSide != null &&
      r.atrMultipleSameSide >= minAtr &&
      r.barsSincePrevSameSide != null &&
      r.barsSincePrevSameSide >= minBars
  );
}

/** Research structural layer: filter + HH/HL/LH/LL relabel on filtered sequence only. */
export function filterStructuralLayerRows(
  rows: SwingResearchRow[],
  minAtr: number,
  minBars: number
): SwingResearchRow[] {
  return relabelStructuralSequence(modelD(rows, minAtr, minBars));
}

export function filterSignificanceStructuralExt(rows: SwingResearchRow[]): SwingResearchRow[] {
  return relabelStructuralSequence(modelA(rows));
}

export function summarizeStructuralLayerModel(
  modelId: string,
  baselineRows: SwingResearchRow[],
  layeredRows: SwingResearchRow[],
  candles: readonly Candle[]
): ModelResultSummary {
  const baseCounts = labelCounts(baselineRows);
  return summarizeModel(
    modelId,
    layeredRows,
    baseCounts.LH! + baseCounts.LL!,
    candles
  );
}

function legExcursionAtr(
  candles: readonly Candle[],
  startIdx: number,
  endIdx: number
): number | null {
  if (endIdx <= startIdx) {
    return null;
  }
  let hi = -Infinity;
  let lo = Infinity;
  for (let i = startIdx; i <= endIdx; i++) {
    hi = Math.max(hi, candles[i]!.high);
    lo = Math.min(lo, candles[i]!.low);
  }
  const atr = atrAt(candles, endIdx);
  if (atr == null) {
    return null;
  }
  return (hi - lo) / atr;
}

function modelE(rows: SwingResearchRow[], candles: readonly Candle[], minExcursion: number): SwingResearchRow[] {
  const out: SwingResearchRow[] = [];
  const swings = swingsFromRows(rows);
  for (let i = 0; i < swings.length; i++) {
    if (i === 0) {
      continue;
    }
    const ex = legExcursionAtr(candles, swings[i - 1]!.index, swings[i]!.index);
    if (ex != null && ex >= minExcursion) {
      out.push(rows[i]!);
    }
  }
  return out;
}

function modelF(rows: SwingResearchRow[]): SwingResearchRow[] {
  return rows.filter((r) => {
    if (r.significanceBand === "EXTENDED") {
      return true;
    }
    if (r.significanceBand === "STRUCTURAL" && (r.barsSincePrevSameSide ?? 0) >= 8) {
      return true;
    }
    if ((r.atrMultipleSameSide ?? 0) >= 1.25 && (r.barsSincePrevSameSide ?? 0) >= 12) {
      return true;
    }
    return false;
  });
}

/** Validation only — uses candles after pivot (look-ahead for quality). */
export function forwardMfeAtr(
  candles: readonly Candle[],
  pivotIndex: number,
  horizonBars: number,
  type: "HIGH" | "LOW"
): number | null {
  const E = closedEvaluationBarIndex(candles.length);
  const end = Math.min(E, pivotIndex + horizonBars);
  if (end <= pivotIndex) {
    return null;
  }
  const pivot = candles[pivotIndex]!.price;
  const atr = atrAt(candles, pivotIndex);
  if (atr == null) {
    return null;
  }
  if (type === "LOW") {
    let maxUp = 0;
    for (let i = pivotIndex + 1; i <= end; i++) {
      maxUp = Math.max(maxUp, candles[i]!.high - pivot);
    }
    return maxUp / atr;
  }
  let maxDown = 0;
  for (let i = pivotIndex + 1; i <= end; i++) {
    maxDown = Math.max(maxDown, pivot - candles[i]!.low);
  }
  return maxDown / atr;
}

function labelCounts(rows: SwingResearchRow[]): Record<string, number> {
  const c: Record<string, number> = { HH: 0, HL: 0, LH: 0, LL: 0 };
  for (const r of rows) {
    if (r.mslStructureLabel in c) {
      c[r.mslStructureLabel]!++;
    }
  }
  return c;
}

function assessModel(
  swingCount: number,
  lhLlReduction: number,
  lowQualityRate: number | null
): ResearchAssessment {
  if (swingCount < 4) {
    return "POOR";
  }
  if (swingCount > 80) {
    return "WEAK";
  }
  if (lhLlReduction >= 35 && swingCount <= 40 && (lowQualityRate ?? 1) < 0.45) {
    return "PROMISING";
  }
  if (lhLlReduction >= 20 && swingCount <= 55) {
    return "ACCEPTABLE";
  }
  return "WEAK";
}

function summarizeModel(
  modelId: string,
  relabeled: SwingResearchRow[],
  baselineLhLl: number,
  candles: readonly Candle[]
): ModelResultSummary {
  const counts = labelCounts(relabeled);
  const lhLl = counts.LH! + counts.LL!;
  const reduction = baselineLhLl > 0 ? ((baselineLhLl - lhLl) / baselineLhLl) * 100 : 0;
  const mfe: number[] = [];
  let lowQ = 0;
  for (const r of relabeled) {
    const m = forwardMfeAtr(candles, r.pivotIndex, 12, r.type);
    if (m != null) {
      mfe.push(m);
      if (m < 0.5) {
        lowQ++;
      }
    }
  }
  return {
    modelId,
    swingCount: relabeled.length,
    lhCount: counts.LH ?? 0,
    llCount: counts.LL ?? 0,
    hhCount: counts.HH ?? 0,
    hlCount: counts.HL ?? 0,
    lhLlReductionPct: Math.round(reduction * 10) / 10,
    avgForwardMfeAtr12: mfe.length ? mfe.reduce((a, b) => a + b, 0) / mfe.length : null,
    lowQualityRate: mfe.length ? lowQ / mfe.length : null,
    assessment: assessModel(relabeled.length, reduction, mfe.length ? lowQ / mfe.length : null),
  };
}

const MODEL_SPECS: Array<{
  id: string;
  apply: (rows: SwingResearchRow[], candles: readonly Candle[]) => SwingResearchRow[];
}> = [
  { id: "CURRENT_MSL", apply: (rows) => rows },
  { id: "A_SIGNIFICANCE_STRUCT_EXT", apply: (rows) => relabelStructuralSequence(modelA(rows)) },
  { id: "B_ATR_1.0", apply: (rows) => relabelStructuralSequence(modelB(rows, 1.0)) },
  { id: "C_BARS_12", apply: (rows) => relabelStructuralSequence(modelC(rows, 12)) },
  { id: "D_ATR1_BARS12", apply: (rows) => relabelStructuralSequence(modelD(rows, 1.0, 12)) },
  { id: "D_ATR1.25_BARS12", apply: (rows) => relabelStructuralSequence(modelD(rows, 1.25, 12)) },
  { id: "E_EXCURSION_1.5", apply: (rows, c) => relabelStructuralSequence(modelE(rows, c, 1.5)) },
  { id: "F_HIERARCHICAL", apply: (rows) => relabelStructuralSequence(modelF(rows)) },
];

export function runModelsForCandles(
  candles: readonly Candle[]
): { rows: SwingResearchRow[]; models: ModelResultSummary[]; snapshot: ReturnType<typeof buildMarketStructureSnapshotAtBar> } {
  const prot = protectedPivotSet(
    buildMarketStructureSnapshotAtBar({
      candles: [...candles],
      evaluationBarIndex: closedEvaluationBarIndex(candles.length),
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    })
  );
  const { snapshot, rows } = extractMslBaselineRows(candles, prot);
  const baseCounts = labelCounts(rows);
  const baselineLhLl = baseCounts.LH! + baseCounts.LL!;
  const models = MODEL_SPECS.map((m) =>
    summarizeModel(m.id, m.apply(rows, candles), baselineLhLl, candles)
  );
  return { rows, models, snapshot };
}

function bosChochAfterLh(
  events: readonly ClassifiedStructureEvent[],
  structuralLhPivots: number[],
  horizon = 48
): { bosDown: number; chochDown: number; none: number } {
  let bosDown = 0;
  let chochDown = 0;
  let none = 0;
  for (const p of structuralLhPivots) {
    let hit: "BOS" | "CHoCH" | null = null;
    for (const e of events) {
      if (e.knownAtBarIndex < p || e.knownAtBarIndex > p + horizon) {
        continue;
      }
      if (e.direction !== "DOWN") {
        continue;
      }
      if (e.eventType === "BOS") {
        hit = "BOS";
      } else if (e.eventType === "CHoCH" && hit !== "BOS") {
        hit = "CHoCH";
      }
    }
    if (hit === "BOS") {
      bosDown++;
    } else if (hit === "CHoCH") {
      chochDown++;
    } else {
      none++;
    }
  }
  return { bosDown, chochDown, none };
}

export function buildFourHourStructuralSwingReport(
  candlesBySymbol: Record<OpportunityRadarSymbol, readonly Candle[]>
): FourHourStructuralSwingResearchReport {
  const productionFlow: ProductionFlowDoc = {
    swingDetection:
      "detectSwings(candles[0..E], OPPORTUNITY_RADAR_SWING_CONFIG { left:2, right:2, atr:14, minAtrMult:0.3 })",
    swingConfirmation: "pivotIndex + rightBars <= evaluationBarIndex",
    hhHlLhLl:
      "Same-side pairs via classifyHighStructure / classifyLowStructure; chart shows latestHighPair & latestLowPair markers",
    significance:
      "Opportunity Radar band on pair leg: |Δprice|/ATR at latest swing — MICRO<0.5 LOCAL<1 STRUCTURAL<1.5 else EXTENDED (structure-visual.ts)",
    chartDisplay: "buildChartAnnotationPlan — latest high/low pair only + BOS/CHoCH (not full spine)",
    protectedLevels: "buildMarketStructureProtectedContext — ESTABLISHED PH/PL pivot anchors (research rule MSL-3)",
    trend: "detectTrend(confirmedSwings) via protected context — unchanged in this research",
  };

  const btcCandles = sliceBtcUsdt4hResearchWindow(candlesBySymbol.BTCUSDT ?? []);
  const { rows, models, snapshot } = runModelsForCandles(btcCandles);
  const tfSnap = buildTimeframeStructureSnapshot("4H", btcCandles, { symbol: "BTCUSDT" });
  const pairTable = significanceTableForLabels(rows);
  const baseLhLl = (pairTable.LH?.MICRO ?? 0) +
    (pairTable.LH?.LOCAL ?? 0) +
    (pairTable.LH?.STRUCTURAL ?? 0) +
    (pairTable.LH?.EXTENDED ?? 0);
  const dModel = relabelStructuralSequence(modelD(rows, 1.0, 12));
  const structuralLh = dModel.filter((r) => r.mslStructureLabel === "LH").map((r) => r.pivotIndex);
  const bos = bosChochAfterLh(snapshot.break.classifiedEvents, structuralLh);
  const protSet = protectedPivotSet(snapshot);
  const protectedOverlap =
    rows.filter((r) => protSet.has(r.pivotIndex)).length / Math.max(1, rows.length);

  const latestHigh = tfSnap.latestHighPair;
  const latestLow = tfSnap.latestLowPair;
  const hiM = computeStructurePairMetrics(latestHigh, btcCandles);
  const loM = computeStructurePairMetrics(latestLow, btcCandles);

  const latestFocus = [
    {
      role: "latestHighPair",
      label: latestHigh?.latest.kind ?? "—",
      price: latestHigh?.latest.price ?? 0,
      bars: hiM?.barsBetween ?? null,
      atrMultiple: hiM?.atrNormalized ?? null,
      band: hiM?.significanceBand ?? null,
    },
    {
      role: "latestLowPair",
      label: latestLow?.latest.kind ?? "—",
      price: latestLow?.latest.price ?? 0,
      bars: loM?.barsBetween ?? null,
      atrMultiple: loM?.atrNormalized ?? null,
      band: loM?.significanceBand ?? null,
    },
  ];

  const coinReports: Coin4hStructuralReport[] = [];
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const raw = candlesBySymbol[symbol];
    if (!raw?.length) {
      continue;
    }
    const c4 =
      symbol === "BTCUSDT" ? sliceBtcUsdt4hResearchWindow(raw) : raw.slice(-RESEARCH_BTCUSDT_4H_CLOSED_BARS);
    const run = runModelsForCandles(c4);
    const snap = buildTimeframeStructureSnapshot("4H", c4, { symbol });
    coinReports.push({
      symbol,
      candleCount: c4.length,
      evaluationBarIndex: closedEvaluationBarIndex(c4.length),
      evaluationClose: c4[c4.length - 1]!.close,
      evaluationAtr: atrAt(c4, c4.length - 1),
      latestHighPairLabel: snap.latestHighPair?.latest.kind ?? null,
      latestLowPairLabel: snap.latestLowPair?.latest.kind ?? null,
      latestHighPairBand: snap.latestHighPairMetrics?.significanceBand ?? null,
      latestLowPairBand: snap.latestLowPairMetrics?.significanceBand ?? null,
      baselineSwingCount: run.rows.length,
      significanceByLabel: significanceTableForLabels(run.rows),
      models: run.models,
    });
  }

  const modelComparisonTable = models;
  const best = [...models]
    .filter((m) => m.modelId.startsWith("D_") || m.modelId.startsWith("A_") || m.modelId === "F_HIERARCHICAL")
    .sort((a, b) => b.lhLlReductionPct - a.lhLlReductionPct)[0] ?? models[0]!;

  const lhMicroLocal =
    (pairTable.LH?.MICRO ?? 0) + (pairTable.LH?.LOCAL ?? 0);
  const llMicroLocal =
    (pairTable.LL?.MICRO ?? 0) + (pairTable.LL?.LOCAL ?? 0);
  const lhTotal = Object.values(pairTable.LH ?? {}).reduce((a, b) => a + b, 0);
  const llTotal = Object.values(pairTable.LL ?? {}).reduce((a, b) => a + b, 0);

  return {
    schemaVersion: OR_4H_STRUCTURAL_SWING_SCHEMA,
    productionImplementationAllowed: false,
    generatedAtUtc: new Date().toISOString(),
    productionFlow,
    lookAhead: {
      selectionUsesFuture: false,
      validationUsesFuture: true,
      note: "Model filters use confirmed swings + historical ATR only; forwardMfeAtr is validation-only.",
    },
    btcBaseline: {
      swings: rows,
      latestFocus,
      pairSignificanceTable: pairTable,
      bosChochAfterStructuralLh: bos,
      protectedOverlapRate: Math.round(protectedOverlap * 1000) / 1000,
    },
    coinReports,
    modelComparisonTable,
    recommendation: {
      decision: "ADD_STRUCTURAL_LAYER",
      bestModelId: best.modelId,
      structuralRule: "Separate 4H layer: same-side leg ≥1.0 ATR AND ≥12 bars, then relabel HH/HL/LH/LL on filtered sequence",
      rationale: [
        `BTC LH swings: ${lhMicroLocal}/${lhTotal} (${Math.round((lhMicroLocal / Math.max(1, lhTotal)) * 100)}%) MICRO+LOCAL on same-side leg metric.`,
        `BTC LL swings: ${llMicroLocal}/${llTotal} (${Math.round((llMicroLocal / Math.max(1, llTotal)) * 100)}%) MICRO+LOCAL.`,
        `Latest chart pairs: high=${latestFocus[0]!.band}, low=${latestFocus[1]!.band} — explains visually "small" LH/LL when band is MICRO/LOCAL.`,
        `Model ${best.modelId}: ${best.lhLlReductionPct}% LH+LL reduction, ${best.swingCount} swings, assessment ${best.assessment}.`,
        "MSL pivot config unchanged; structural view is an overlay filter + relabel.",
      ],
    },
    productionSafety: {
      productionCodeChanged: "NO",
      mslDetectorChanged: "NO",
      detectTrendChanged: "NO",
      longContextChanged: "NO",
      supplyDemandChanged: "NO",
      ssrChanged: "NO",
      chartRendererChanged: "NO",
      commit: "NO",
      push: "NO",
    },
  };
}
