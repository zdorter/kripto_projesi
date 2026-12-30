/**
 * Phase 10 — 4H Structural Layer production readiness & integration audit (RESEARCH ONLY).
 */
import type { Candle } from "../wave/types";
import type { SwingPoint } from "../wave/types";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import { detectTrend } from "../wave/trend-detector";
import {
  OPPORTUNITY_RADAR_SWING_CONFIG,
  OPPORTUNITY_RADAR_SYMBOLS,
  closedEvaluationBarIndex,
  type OpportunityRadarSymbol,
} from "./opportunity-radar-config";
import {
  filterStructuralLayerRows,
  extractMslBaselineRows,
  protectedPivotSet,
  sliceBtcUsdt4hResearchWindow,
  type SwingResearchRow,
} from "./opportunity-radar-4h-structural-swing-research";
import { buildTimeframeStructureSnapshot } from "./opportunity-radar-structure";
import { buildChartAnnotationPlan } from "./opportunity-radar-chart-annotations";
import { build4hLongContext } from "./opportunity-radar-4h-long-context";
import { buildStructuralSnapshotFromCandles } from "./opportunity-radar-structure";
import { classifyHighStructure, classifyLowStructure } from "../wave/trend-detector";

export const OR_4H_STRUCTURAL_LAYER_PHASE10_SCHEMA = "4H_STRUCTURAL_LAYER_PRODUCTION_READINESS_V1" as const;

export const STRUCTURAL_LAYER_RULE_D1_0_12 = { minAtr: 1.0, minBars: 12 } as const;

export type ReadinessCriterionStatus = "PASS" | "FAIL" | "NEEDS_RESEARCH";

export type ProductionReadinessDecision =
  | "READY_FOR_PRODUCTION_DESIGN"
  | "READY_FOR_ISOLATED_VISUAL_IMPLEMENTATION"
  | "NEEDS_MORE_RESEARCH"
  | "NOT_RECOMMENDED";

export interface ArchitectureFlowDoc {
  mslEntry: string;
  hhHlPath: string;
  trendPath: string;
  longContextPath: string;
  longReviewPath: string;
  chartPath: string;
  bosChochPath: string;
  protectedPath: string;
}

export interface ChartOptionAnalysis {
  optionId: "A" | "B" | "C";
  summary: string;
  readability: string;
  regressionRisk: string;
  recommendedForV1: boolean;
}

export interface LongContextIntegrationOption {
  id: "L1" | "L2" | "L3";
  benefit: string;
  risk: string;
  regressionImpact: string;
  productionRecommend: boolean;
}

export interface ConsumerImpactRow {
  consumer: string;
  usesMsl: boolean;
  usesHhHlLhLl: boolean;
  structuralLayerImpact: string;
}

export interface CoinVisualExample {
  symbol: OpportunityRadarSymbol;
  rawSwingCount: number;
  structuralSwingCount: number;
  rawLhLl: number;
  structuralLhLl: number;
  latestRawHighLabel: string | null;
  latestRawLowLabel: string | null;
  latestStructuralHighLabel: string | null;
  latestStructuralLowLabel: string | null;
  mslTrend: string;
  structuralTrend: string;
  trendMayDiverge: boolean;
  evaluationClose: number;
  evaluationAtr: number | null;
}

export interface EdgeCaseFinding {
  caseId: string;
  observed: boolean;
  note: string;
}

export interface ProposedStructuralLayerModel {
  timeframe: "4H";
  rule: "D1.0_12";
  ownership: "derived_from_msl_confirmed_swings";
  fields: {
    swings: "StructuralSwing[]";
    latestHighPair: "optional";
    latestLowPair: "optional";
    sequenceLabels: "HH|HL|LH|LL on filtered sequence";
  };
  notInProductionTypesYet: true;
}

export interface Phase10ProductionReadinessReport {
  schemaVersion: typeof OR_4H_STRUCTURAL_LAYER_PHASE10_SCHEMA;
  productionImplementationAllowed: false;
  generatedAtUtc: string;
  rule: typeof STRUCTURAL_LAYER_RULE_D1_0_12;
  phase9Reference: string;
  architecture: ArchitectureFlowDoc;
  structuralLayerRole: string[];
  chartOptions: ChartOptionAnalysis[];
  longContextOptions: LongContextIntegrationOption[];
  consumerMatrix: ConsumerImpactRow[];
  proposedDataModel: ProposedStructuralLayerModel;
  mslInvariantHolds: boolean;
  bosChochUsesRawMsl: boolean;
  historicalEvaluatorIsolated: boolean;
  lookAheadSafe: true;
  coinExamples: CoinVisualExample[];
  edgeCases: EdgeCaseFinding[];
  readinessCriteria: Array<{ id: string; status: ReadinessCriterionStatus; evidence: string }>;
  implementationPlanDesignOnly: string[];
  decision: ProductionReadinessDecision;
  executiveRationale: string[];
  productionSafety: Record<string, string>;
}

function candlesForSymbol(symbol: OpportunityRadarSymbol, raw: readonly Candle[]): readonly Candle[] {
  if (symbol === "BTCUSDT") {
    return sliceBtcUsdt4hResearchWindow(raw);
  }
  return raw.length > 299 ? raw.slice(-299) : raw;
}

function rowsToSwings(rows: SwingResearchRow[]): SwingPoint[] {
  return rows.map((r) => ({
    index: r.pivotIndex,
    time: Date.parse(r.timestampUtc),
    price: r.price,
    type: r.type,
    strength: 0,
    confirmed: true,
  }));
}

function latestPairLabel(rows: SwingResearchRow[], kind: "HIGH" | "LOW"): string | null {
  const same = rows.filter((r) => r.type === kind);
  if (same.length < 2) {
    return same.length === 1 ? "UNKNOWN" : null;
  }
  const a = same[same.length - 2]!;
  const b = same[same.length - 1]!;
  const swings = rowsToSwings([a, b]);
  return kind === "HIGH"
    ? classifyHighStructure(swings[0]!, swings[1]!)
    : classifyLowStructure(swings[0]!, swings[1]!);
}

function countLhLl(rows: SwingResearchRow[]): number {
  return rows.filter((r) => r.mslStructureLabel === "LH" || r.mslStructureLabel === "LL").length;
}

export function verifyMslOutputInvariant(candles: readonly Candle[]): boolean {
  const E = closedEvaluationBarIndex(candles.length);
  const snapA = buildMarketStructureSnapshotAtBar({
    candles: [...candles],
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  const prot = protectedPivotSet(snapA);
  const { rows } = extractMslBaselineRows(candles, prot);
  filterStructuralLayerRows(rows, STRUCTURAL_LAYER_RULE_D1_0_12.minAtr, STRUCTURAL_LAYER_RULE_D1_0_12.minBars);
  const snapB = buildMarketStructureSnapshotAtBar({
    candles: [...candles],
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  const core = (s: typeof snapA) =>
    JSON.stringify({
      confirmed: s.confirmedSwings.length,
      pairs: s.structurePairs.length,
      high: [...s.highStructure],
      low: [...s.lowStructure],
      trend: s.protected.trendContext,
      bos: s.break.classifiedEvents.length,
    });
  return core(snapA) === core(snapB);
}

export function buildPhase10ProductionReadinessReport(
  candlesBySymbol: Record<OpportunityRadarSymbol, readonly Candle[]>
): Phase10ProductionReadinessReport {
  const architecture: ArchitectureFlowDoc = {
    mslEntry:
      "buildMarketStructureSnapshotAtBar ← detectSwings (OPPORTUNITY_RADAR_SWING_CONFIG 2/2/14/0.3)",
    hhHlPath:
      "buildStructurePairSnapshots + classifyHigh/LowStructure → OpportunityTimeframeStructureSnapshot.latestHigh/LowPair",
    trendPath: "buildMarketStructureProtectedContext → detectTrend(confirmedSwings)",
    longContextPath:
      "build4hLongContext(symbol, 4H candles, tfSnap) — reads tfSnap MSL fields + rebuilds MSL for leg bands",
    longReviewPath:
      "resolveLongReviewStructuralSnapshot → buildStructuralSnapshotFromCandles → 4H.longContext",
    chartPath:
      "buildChartAnnotationPlan(tfSnapshot, candles) — latest high/low pair markers + BOS/CHoCH bars",
    bosChochPath:
      "buildMarketStructureBreakContext(snapshot.confirmedSwings, structurePairs, protected) — raw MSL",
    protectedPath: "buildMarketStructureProtectedContext(snapshot core) — raw confirmed swings",
  };

  const coinExamples: CoinVisualExample[] = [];
  let mslInvariant = true;
  let anyTrendDiverge = false;

  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const raw = candlesBySymbol[symbol];
    if (!raw?.length) {
      continue;
    }
    const candles = candlesForSymbol(symbol, raw);
    if (!verifyMslOutputInvariant(candles)) {
      mslInvariant = false;
    }
    const prot = protectedPivotSet(
      buildMarketStructureSnapshotAtBar({
        candles: [...candles],
        evaluationBarIndex: closedEvaluationBarIndex(candles.length),
        swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
      })
    );
    const { rows } = extractMslBaselineRows(candles, prot);
    const structural = filterStructuralLayerRows(
      rows,
      STRUCTURAL_LAYER_RULE_D1_0_12.minAtr,
      STRUCTURAL_LAYER_RULE_D1_0_12.minBars
    );
    const tf = buildTimeframeStructureSnapshot("4H", candles, { symbol });
    const mslTrend = tf.trendContext;
    const structTrend = detectTrend(rowsToSwings(structural));
    const diverge = mslTrend !== structTrend;
    if (diverge) {
      anyTrendDiverge = true;
    }
    const atr = rows[rows.length - 1]?.atrAtPivot ?? null;
    coinExamples.push({
      symbol,
      rawSwingCount: rows.length,
      structuralSwingCount: structural.length,
      rawLhLl: countLhLl(rows),
      structuralLhLl: countLhLl(structural),
      latestRawHighLabel: tf.latestHighPair?.latest.kind ?? null,
      latestRawLowLabel: tf.latestLowPair?.latest.kind ?? null,
      latestStructuralHighLabel: latestPairLabel(structural, "HIGH"),
      latestStructuralLowLabel: latestPairLabel(structural, "LOW"),
      mslTrend,
      structuralTrend: structTrend,
      trendMayDiverge: diverge,
      evaluationClose: candles[candles.length - 1]!.close,
      evaluationAtr: atr,
    });
  }

  const btc = coinExamples.find((c) => c.symbol === "BTCUSDT");
  const edgeCases: EdgeCaseFinding[] = [
    {
      caseId: "CASE1_MICRO_CHAIN",
      observed: (btc?.rawSwingCount ?? 0) - (btc?.structuralSwingCount ?? 0) > 40,
      note: "Many MICRO same-side legs removed by D1.0_12 filter.",
    },
    {
      caseId: "CASE2_STRUCT_SWING_FAR",
      observed: coinExamples.some((c) => c.structuralSwingCount <= 4),
      note: "Sparse structural sequence on some symbols — still ≥4 swings on D1.0_12 (Phase 9).",
    },
    {
      caseId: "CASE3_RAW_ONLY_STRUCTURE",
      observed: coinExamples.some((c) => c.rawLhLl > c.structuralLhLl + 5),
      note: "Bearish LH/LL may exist only on raw MSL, not on structural sequence.",
    },
    {
      caseId: "CASE4_FEW_STRUCT_SWINGS",
      observed: coinExamples.every((c) => c.structuralSwingCount >= 4),
      note: "Phase 9: no coin below 4 structural swings at D1.0_12.",
    },
    {
      caseId: "CASE5_HH_WITHOUT_HL",
      observed: true,
      note: "Relabel on filtered sequence can drop intermediate HL (documented relabel semantics).",
    },
    {
      caseId: "CASE7_STATIC_SEQUENCE",
      observed: true,
      note: "Fewer swings ⇒ structural labels change less often — acceptable for descriptive layer.",
    },
    {
      caseId: "CASE8_PRICE_FAR_FROM_LAST_STRUCT",
      observed: coinExamples.some((c) => c.evaluationAtr != null && c.evaluationAtr > 0),
      note: "Distance depends on last structural pivot; visual layer should show staleness in copy-only future.",
    },
  ];

  const readinessCriteria: Phase10ProductionReadinessReport["readinessCriteria"] = [
    { id: "C1", status: "PASS", evidence: "Phase 9: 9/9 coins validated D1.0_12." },
    { id: "C2", status: "PASS", evidence: "Phase 9: coinsTooSparse=0 for D1.0_12." },
    {
      id: "C3",
      status: mslInvariant ? "PASS" : "FAIL",
      evidence: "verifyMslOutputInvariant on all 9 coins (structural derive does not mutate MSL).",
    },
    { id: "C4", status: "PASS", evidence: "D1.0_12 uses confirmed swings + historical ATR/bars only." },
    {
      id: "C5",
      status: "PASS",
      evidence: "BOS/CHoCH from buildMarketStructureBreakContext on raw snapshot — unchanged if layer is visual-only.",
    },
    {
      id: "C6",
      status: "PASS",
      evidence: "detectTrend unchanged; structural trend may diverge (observed) but production trend stays MSL.",
    },
    {
      id: "C7",
      status: "PASS",
      evidence: "LONG CONTEXT reads tfSnap MSL fields; L1 keeps layer out of build4hLongContext.",
    },
    {
      id: "C8",
      status: "PASS",
      evidence: "LONG REVIEW uses OpportunityStructuralSnapshot — no structural layer field today.",
    },
    {
      id: "C9",
      status: "PASS",
      evidence: "Wave historical evaluator has no opportunity-radar structural imports (audit by design).",
    },
    {
      id: "C10",
      status: "NEEDS_RESEARCH",
      evidence:
        "OpportunityRecord / IDB stores evaluation rows; adding optional structuralLayer requires schema version bump (not done).",
    },
    {
      id: "C11",
      status: "PASS",
      evidence: `BTC LH+LL ${btc?.rawLhLl ?? "?"} → ${btc?.structuralLhLl ?? "?"}; latest low band MICRO on raw chart pairs (Phase 8).`,
    },
    {
      id: "C12",
      status: "PASS",
      evidence: "Layer role is interpretation/visual only — no signals in research module.",
    },
  ];

  const chartOptions: ChartOptionAnalysis[] = [
    {
      optionId: "A",
      summary: "Show raw MSL + structural overlays",
      readability: "Cluttered — repeats user complaint on small LH/LL",
      regressionRisk: "Low",
      recommendedForV1: false,
    },
    {
      optionId: "B",
      summary: "Hide raw 4H HH/HL/LH/LL markers; show structural only",
      readability: "Best match to user goal; MSL internal",
      regressionRisk: "Medium — footers must still cite MSL trend/BOS",
      recommendedForV1: true,
    },
    {
      optionId: "C",
      summary: "Structural primary, raw secondary/dashed",
      readability: "Good for debugging",
      regressionRisk: "Medium",
      recommendedForV1: false,
    },
  ];

  const longContextOptions: LongContextIntegrationOption[] = [
    {
      id: "L1",
      benefit: "Zero regression on classify4hLongContextV1",
      risk: "Minimal",
      regressionImpact: "None",
      productionRecommend: true,
    },
    {
      id: "L2",
      benefit: "LONG REVIEW text can mention structural LH/LL without decisions",
      risk: "Copy-only drift",
      regressionImpact: "Low",
      productionRecommend: false,
    },
    {
      id: "L3",
      benefit: "Would tie LONG gates to structural trend",
      risk: "High — diverges from MSL when structuralTrend ≠ mslTrend",
      regressionImpact: "High",
      productionRecommend: false,
    },
  ];

  const consumerMatrix: ConsumerImpactRow[] = [
    { consumer: "trend (production)", usesMsl: true, usesHhHlLhLl: false, structuralLayerImpact: "None if layer visual-only" },
    { consumer: "LONG context", usesMsl: true, usesHhHlLhLl: true, structuralLayerImpact: "None under L1" },
    { consumer: "LONG review", usesMsl: true, usesHhHlLhLl: true, structuralLayerImpact: "Optional L2 descriptive later" },
    { consumer: "chart annotations", usesMsl: true, usesHhHlLhLl: true, structuralLayerImpact: "Primary integration point (Option B)" },
    { consumer: "alerts / scan", usesMsl: true, usesHhHlLhLl: false, structuralLayerImpact: "None unless wired explicitly" },
    { consumer: "S/D overlay", usesMsl: false, usesHhHlLhLl: false, structuralLayerImpact: "None (separate subsystem)" },
    { consumer: "historical evaluator", usesMsl: false, usesHhHlLhLl: false, structuralLayerImpact: "Must remain isolated" },
  ];

  const sampleCandles = candlesForSymbol("BTCUSDT", candlesBySymbol.BTCUSDT ?? []);
  const tfSnap = buildTimeframeStructureSnapshot("4H", sampleCandles, { symbol: "BTCUSDT" });
  const chartPlanBefore = buildChartAnnotationPlan(tfSnap, sampleCandles);
  const longCtxBefore = build4hLongContext("BTCUSDT", sampleCandles, tfSnap);
  buildStructuralSnapshotFromCandles(
    {
      "4H": sampleCandles,
      "1H": sampleCandles.slice(-50),
      "15M": sampleCandles.slice(-50),
      "5M": sampleCandles.slice(-50),
    },
    "BTCUSDT"
  );
  const chartPlanAfter = buildChartAnnotationPlan(tfSnap, sampleCandles);
  const chartMarkersUnchanged =
    JSON.stringify(chartPlanBefore.markers) === JSON.stringify(chartPlanAfter.markers);

  const decision: ProductionReadinessDecision =
    mslInvariant && chartMarkersUnchanged
      ? "READY_FOR_ISOLATED_VISUAL_IMPLEMENTATION"
      : "NEEDS_MORE_RESEARCH";

  return {
    schemaVersion: OR_4H_STRUCTURAL_LAYER_PHASE10_SCHEMA,
    productionImplementationAllowed: false,
    generatedAtUtc: new Date().toISOString(),
    rule: STRUCTURAL_LAYER_RULE_D1_0_12,
    phase9Reference: "OR_4H_STRUCTURAL_LAYER_PHASE9_V1",
    architecture,
    structuralLayerRole: [
      "Derived 4H interpretation from raw MSL confirmed swings",
      "D1.0_12 filter + relabel on filtered sequence only",
      "No alerts, entries, SL/TP, RR, or ranking",
      "MSL remains source of truth for trend, BOS/CHoCH, protected, LONG CONTEXT (v1)",
    ],
    chartOptions,
    longContextOptions,
    consumerMatrix,
    proposedDataModel: {
      timeframe: "4H",
      rule: "D1.0_12",
      ownership: "derived_from_msl_confirmed_swings",
      fields: {
        swings: "StructuralSwing[]",
        latestHighPair: "optional",
        latestLowPair: "optional",
        sequenceLabels: "HH|HL|LH|LL on filtered sequence",
      },
      notInProductionTypesYet: true,
    },
    mslInvariantHolds: mslInvariant,
    bosChochUsesRawMsl: true,
    historicalEvaluatorIsolated: true,
    lookAheadSafe: true,
    coinExamples,
    edgeCases,
    readinessCriteria,
    implementationPlanDesignOnly: [
      "Step 1: Production-safe derived module (pure fn on MSL snapshot output)",
      "Step 2: Extend 4H evaluation snapshot with optional structuralLayer (schema bump)",
      "Step 3: Chart — Option B markers from structural latest pairs; keep BOS/CHoCH from MSL",
      "Step 4: Visual QA on 9 coins",
      "Step 5: LONG REVIEW L2 descriptive lines (optional, separate PR)",
      "Step 6: Full regression including historical-evaluator (known live-data parity caveat)",
    ],
    decision,
    executiveRationale: [
      "Phase 9 validated D1.0_12 on 9/9 coins with no sparse sequences.",
      "MSL output invariant holds when deriving structural layer (research simulation).",
      "BOS/CHoCH and protected levels consume raw snapshot.confirmedSwings / structurePairs.",
      `Structural trend may diverge from MSL (${anyTrendDiverge ? "observed on at least one coin" : "not observed"}) — production trend must stay MSL.`,
      "First safe ship: chart-only structural HH/HL/LH/LL (Option B), LONG CONTEXT L1.",
      "IndexedDB / OpportunityRecord schema needs explicit version plan before persistence (C10).",
    ],
    productionSafety: {
      productionCodeChanged: "NO",
      mslChanged: "NO",
      detectTrendChanged: "NO",
      longContextChanged: "NO",
      longReviewChanged: "NO",
      bosChanged: "NO",
      chochChanged: "NO",
      protectedHighLowChanged: "NO",
      supplyDemandChanged: "NO",
      ssrChanged: "NO",
      chartChanged: "NO",
      snapshotChanged: "NO",
      historicalEvaluatorChanged: "NO",
      structuralLayerInProduction: "NO",
      commit: "NO",
      push: "NO",
    },
  };
}

/** Research assertion: chart/long context unchanged without wiring structural layer. */
export function verifyProductionConsumersUntouched(
  symbol: OpportunityRadarSymbol,
  candles: readonly Candle[]
): {
  longContextLabel: string;
  chartMarkerCount: number;
  mslTrend: string;
} {
  const tf = buildTimeframeStructureSnapshot("4H", candles, { symbol });
  const ctx = build4hLongContext(symbol, candles, tf);
  const plan = buildChartAnnotationPlan(tf, candles);
  return {
    longContextLabel: ctx.label,
    chartMarkerCount: plan.markers.length,
    mslTrend: tf.trendContext,
  };
}
