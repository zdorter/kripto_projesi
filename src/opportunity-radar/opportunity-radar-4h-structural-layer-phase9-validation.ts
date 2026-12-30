/**
 * Phase 9 — 4H Structural Layer cross-coin validation (RESEARCH ONLY).
 */
import type { Candle } from "../wave/types";
import {
  OPPORTUNITY_RADAR_SYMBOLS,
  closedEvaluationBarIndex,
  type OpportunityRadarSymbol,
} from "./opportunity-radar-config";
import {
  RESEARCH_BTCUSDT_4H_CLOSED_BARS,
  type ModelResultSummary,
  type ResearchAssessment,
  extractMslBaselineRows,
  filterSignificanceStructuralExt,
  filterStructuralLayerRows,
  protectedPivotSet,
  sliceBtcUsdt4hResearchWindow,
  summarizeStructuralLayerModel,
} from "./opportunity-radar-4h-structural-swing-research";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import { OPPORTUNITY_RADAR_SWING_CONFIG } from "./opportunity-radar-config";

export const OR_4H_STRUCTURAL_LAYER_PHASE9_SCHEMA = "4H_STRUCTURAL_LAYER_PHASE9_V1" as const;

export interface LayerCandidateSpec {
  modelId: string;
  minAtr: number | null;
  minBars: number | null;
  kind: "D_ATR_BARS" | "A_SIGNIFICANCE" | "CURRENT_MSL";
}

export const PHASE9_LAYER_CANDIDATES: readonly LayerCandidateSpec[] = [
  { modelId: "CURRENT_MSL", minAtr: null, minBars: null, kind: "CURRENT_MSL" },
  { modelId: "A_STRUCT_EXT", minAtr: null, minBars: null, kind: "A_SIGNIFICANCE" },
  { modelId: "D0.5_8", minAtr: 0.5, minBars: 8, kind: "D_ATR_BARS" },
  { modelId: "D0.75_10", minAtr: 0.75, minBars: 10, kind: "D_ATR_BARS" },
  { modelId: "D0.75_12", minAtr: 0.75, minBars: 12, kind: "D_ATR_BARS" },
  { modelId: "D1.0_8", minAtr: 1.0, minBars: 8, kind: "D_ATR_BARS" },
  { modelId: "D1.0_10", minAtr: 1.0, minBars: 10, kind: "D_ATR_BARS" },
  { modelId: "D1.0_12", minAtr: 1.0, minBars: 12, kind: "D_ATR_BARS" },
  { modelId: "D1.25_12", minAtr: 1.25, minBars: 12, kind: "D_ATR_BARS" },
  { modelId: "D1.5_16", minAtr: 1.5, minBars: 16, kind: "D_ATR_BARS" },
] as const;

export interface CoinLayerValidationRow {
  symbol: OpportunityRadarSymbol;
  candleCount: number;
  mslSwingCount: number;
  models: ModelResultSummary[];
  modelD1_12: ModelResultSummary;
  tooSparseOnD1_12: boolean;
}

export interface CrossCoinModelAggregate {
  modelId: string;
  coinsMeasured: number;
  avgSwingCount: number;
  medianSwingCount: number;
  avgLhLlReductionPct: number;
  coinsPromisingOrBetter: number;
  coinsTooSparse: number;
  coinsAssessmentPOOR: number;
  generalizationScore: number;
  assessment: ResearchAssessment;
}

export interface Phase9StructuralLayerValidationReport {
  schemaVersion: typeof OR_4H_STRUCTURAL_LAYER_PHASE9_SCHEMA;
  productionImplementationAllowed: false;
  derivedFromResearch: "4H_STRUCTURAL_SWING_RESEARCH_V1";
  generatedAtUtc: string;
  modelDReference: { minAtr: 1.0; minBars: 12; btcSwings: number | null };
  coinRows: CoinLayerValidationRow[];
  crossCoinTable: CrossCoinModelAggregate[];
  btcVsMedian: {
    modelD1_12_btcSwings: number;
    modelD1_12_medianSwings: number;
    btcIsOutlierSparse: boolean;
  };
  lookAhead: { selectionUsesFuture: false; note: string };
  recommendation: {
    generalizedModelId: string;
    modelDGeneralizes: boolean;
    rationale: string[];
  };
  productionSafety: Record<string, string>;
}

function candlesForSymbol(symbol: OpportunityRadarSymbol, raw: readonly Candle[]): readonly Candle[] {
  if (symbol === "BTCUSDT") {
    return sliceBtcUsdt4hResearchWindow(raw);
  }
  if (raw.length <= RESEARCH_BTCUSDT_4H_CLOSED_BARS) {
    return raw;
  }
  return raw.slice(-RESEARCH_BTCUSDT_4H_CLOSED_BARS);
}

function applyCandidate(
  spec: LayerCandidateSpec,
  baselineRows: ReturnType<typeof extractMslBaselineRows>["rows"],
  candles: readonly Candle[]
): ModelResultSummary {
  if (spec.kind === "CURRENT_MSL") {
    return summarizeStructuralLayerModel(spec.modelId, baselineRows, baselineRows, candles);
  }
  if (spec.kind === "A_SIGNIFICANCE") {
    const layered = filterSignificanceStructuralExt(baselineRows);
    return summarizeStructuralLayerModel(spec.modelId, baselineRows, layered, candles);
  }
  const layered = filterStructuralLayerRows(baselineRows, spec.minAtr!, spec.minBars!);
  return summarizeStructuralLayerModel(spec.modelId, baselineRows, layered, candles);
}

function median(nums: number[]): number {
  if (nums.length === 0) {
    return 0;
  }
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

function assessGeneralization(
  avgSwings: number,
  sparseCount: number,
  coins: number,
  promising: number
): ResearchAssessment {
  const sparseRate = sparseCount / Math.max(1, coins);
  if (sparseRate > 0.5 || avgSwings < 6) {
    return "POOR";
  }
  if (promising >= coins * 0.7 && avgSwings >= 10 && avgSwings <= 35) {
    return "STRONG";
  }
  if (promising >= coins * 0.55 && avgSwings >= 8) {
    return "PROMISING";
  }
  if (sparseRate <= 0.22 && avgSwings >= 6) {
    return "ACCEPTABLE";
  }
  return "WEAK";
}

function generalizationScore(
  promising: number,
  sparse: number,
  coins: number,
  medianSwings: number
): number {
  const coverage = promising / Math.max(1, coins);
  const sparsePenalty = sparse / Math.max(1, coins);
  const swingFit = medianSwings >= 8 && medianSwings <= 30 ? 1 : 0.6;
  return Math.round((coverage * 0.5 + (1 - sparsePenalty) * 0.35 + swingFit * 0.15) * 1000) / 1000;
}

export function buildPhase9StructuralLayerValidationReport(
  candlesBySymbol: Record<OpportunityRadarSymbol, readonly Candle[]>
): Phase9StructuralLayerValidationReport {
  const coinRows: CoinLayerValidationRow[] = [];
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const raw = candlesBySymbol[symbol];
    if (!raw?.length) {
      continue;
    }
    const candles = candlesForSymbol(symbol, raw);
    const E = closedEvaluationBarIndex(candles.length);
    const snap = buildMarketStructureSnapshotAtBar({
      candles: [...candles],
      evaluationBarIndex: E,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    });
    const prot = protectedPivotSet(snap);
    const { rows } = extractMslBaselineRows(candles, prot);
    const models = PHASE9_LAYER_CANDIDATES.map((spec) => applyCandidate(spec, rows, candles));
    const d112 = models.find((m) => m.modelId === "D1.0_12")!;
    coinRows.push({
      symbol,
      candleCount: candles.length,
      mslSwingCount: rows.length,
      models,
      modelD1_12: d112,
      tooSparseOnD1_12: d112.swingCount < 4,
    });
  }

  const crossCoinTable: CrossCoinModelAggregate[] = [];
  for (const spec of PHASE9_LAYER_CANDIDATES) {
    const sums = coinRows.map((c) => c.models.find((m) => m.modelId === spec.modelId)!);
    const swingCounts = sums.map((s) => s.swingCount);
    const reductions = sums.map((s) => s.lhLlReductionPct);
    const promising = sums.filter(
      (s) => s.assessment === "PROMISING" || s.assessment === "STRONG" || s.assessment === "ACCEPTABLE"
    ).length;
    const poor = sums.filter((s) => s.assessment === "POOR").length;
    const sparse = sums.filter((s) => s.swingCount < 4).length;
    const avgSwings = swingCounts.reduce((a, b) => a + b, 0) / Math.max(1, swingCounts.length);
    crossCoinTable.push({
      modelId: spec.modelId,
      coinsMeasured: coinRows.length,
      avgSwingCount: Math.round(avgSwings * 10) / 10,
      medianSwingCount: median(swingCounts),
      avgLhLlReductionPct:
        Math.round((reductions.reduce((a, b) => a + b, 0) / Math.max(1, reductions.length)) * 10) / 10,
      coinsPromisingOrBetter: promising,
      coinsTooSparse: sparse,
      coinsAssessmentPOOR: poor,
      generalizationScore: generalizationScore(promising, sparse, coinRows.length, median(swingCounts)),
      assessment: assessGeneralization(avgSwings, sparse, coinRows.length, promising),
    });
  }

  crossCoinTable.sort((a, b) => b.generalizationScore - a.generalizationScore);

  const btc = coinRows.find((c) => c.symbol === "BTCUSDT");
  const d112All = coinRows.map((c) => c.modelD1_12.swingCount);
  const medianD = median(d112All);
  const btcSwings = btc?.modelD1_12.swingCount ?? null;

  const dRow = crossCoinTable.find((x) => x.modelId === "D1.0_12");
  const dVariants = crossCoinTable.filter((x) => x.modelId.startsWith("D"));
  const best = [...dVariants].sort((a, b) => b.generalizationScore - a.generalizationScore)[0]!;
  const dGeneralizes =
    (dRow?.coinsTooSparse ?? 9) <= 2 &&
    (dRow?.coinsPromisingOrBetter ?? 0) >= 5 &&
    (dRow?.generalizationScore ?? 0) >= 0.55;

  let generalizedModelId = best.modelId;
  if (best.modelId === "D1.0_12" || dGeneralizes) {
    generalizedModelId = "D1.0_12";
  } else if (best.generalizationScore > (dRow?.generalizationScore ?? 0) + 0.05) {
    generalizedModelId = best.modelId;
  } else if (dRow && dRow.generalizationScore >= 0.45) {
    generalizedModelId = "D1.0_12";
  }

  return {
    schemaVersion: OR_4H_STRUCTURAL_LAYER_PHASE9_SCHEMA,
    productionImplementationAllowed: false,
    derivedFromResearch: "4H_STRUCTURAL_SWING_RESEARCH_V1",
    generatedAtUtc: new Date().toISOString(),
    modelDReference: { minAtr: 1.0, minBars: 12, btcSwings },
    coinRows,
    crossCoinTable,
    btcVsMedian: {
      modelD1_12_btcSwings: btcSwings ?? 0,
      modelD1_12_medianSwings: medianD,
      btcIsOutlierSparse: btcSwings != null && btcSwings < medianD * 0.7,
    },
    lookAhead: {
      selectionUsesFuture: false,
      note: "Layer filters use confirmed swings and historical ATR/bars only.",
    },
    recommendation: {
      generalizedModelId,
      modelDGeneralizes: dGeneralizes,
      rationale: [
        `D1.0_12 sparse on ${dRow?.coinsTooSparse ?? "?"}/${coinRows.length} coins (swingCount < 4).`,
        `D1.0_12 promising+ on ${dRow?.coinsPromisingOrBetter ?? "?"}/${coinRows.length} coins.`,
        `Cross-coin best generalization score: ${best.modelId} (${best.generalizationScore}).`,
        btc
          ? `BTC D1.0_12: ${btc.modelD1_12.swingCount} swings (${btc.modelD1_12.lhLlReductionPct}% LH+LL reduction).`
          : "BTC missing.",
        dGeneralizes
          ? "Model D generalizes acceptably — still recommend as research default with per-coin sparsity checks."
          : `Model D too sparse on several alts; prefer ${generalizedModelId} for cross-coin structural layer research.`,
      ],
    },
    productionSafety: {
      productionCodeChanged: "NO",
      mslChanged: "NO",
      structuralLayerInProduction: "NO",
      chartChanged: "NO",
      commit: "NO",
      push: "NO",
    },
  };
}
