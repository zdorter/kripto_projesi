import type { Candle } from "../wave/types";
import type {
  OpportunityRadarSymbol,
  OpportunityRadarTimeframeId,
  OpportunityStructuralSnapshot,
  OpportunityTimeframeStructureSnapshot,
} from "./opportunity-radar-types";
import type { TrendDirection } from "../wave/types";
import { OPPORTUNITY_RADAR_SWING_CONFIG, OPPORTUNITY_RADAR_TIMEFRAMES } from "./opportunity-radar-config";
import { buildStructuralSnapshotFromCandles } from "./opportunity-radar-structure";
import {
  classifyMtfLongPattern,
  selectLongInvalidationReference,
  type MtfLongPattern,
} from "./opportunity-radar-long-review";
import {
  pairRowFromSnapshot,
  type StructuralValidationLegRow,
  type StructuralValidationPairRow,
} from "./opportunity-radar-structural-validation";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import { closedEvaluationBarIndex } from "./opportunity-radar-config";
import { activeLegFromSwings } from "./opportunity-radar-structural-validation";

export type LongDiagnosticStage =
  | "NO_LONG_CONTEXT"
  | "HTF_NOT_CONFIRMED"
  | "LONG_CONTEXT"
  | "PULLBACK_DEVELOPING"
  | "PULLBACK_MATURE_RECOVERY"
  | "MANUAL_REVIEW_CANDIDATE";

export type LongExampleClarity =
  | "CLEAR_EXAMPLE"
  | "PARTIAL_EXAMPLE"
  | "DEVELOPING_EXAMPLE"
  | "NO_EXAMPLE";

export type TriState = "YES" | "NO" | "N/A";

export type MtfDiagnosticContextLabel =
  | "ALIGNED"
  | "HTF ALIGNED / LTF PULLBACK"
  | "HTF CONFLICT"
  | "HTF NOT CONFIRMED"
  | "NO CLEAR HIERARCHY";

export interface LongDiagnosticPairMetrics {
  label: string | null;
  atrNormalized: number | null;
  pctChange: number | null;
  barsBetween: number | null;
  band: string | null;
}

export interface LongDiagnosticVisualPairRow {
  timeframeId: OpportunityRadarTimeframeId;
  pairKind: "HIGH" | "LOW";
  previousBarIndex: number | null;
  latestBarIndex: number | null;
  label: string;
  previousPrice: number | null;
  latestPrice: number | null;
  atrNormalized: number | null;
  barDistance: number | null;
  trend: TrendDirection;
  lastConfirmedSwing: string | null;
}

export interface LongDiagnosticTfSummary {
  timeframeId: OpportunityRadarTimeframeId;
  hierarchyRole: string;
  trend: TrendDirection;
  highLabel: string | null;
  lowLabel: string | null;
  lastConfirmedSwing: string | null;
  highPair: LongDiagnosticPairMetrics;
  lowPair: LongDiagnosticPairMetrics;
  activeLeg: {
    atrNormalized: number | null;
    bars: number | null;
    band: string | null;
  };
  location: string;
  liquiditySummary: string;
}

export interface LongDiagnosticPullbackEvidence {
  htfBullish: TriState;
  h1Bullish: TriState;
  m15CounterMove: TriState;
  m5CounterMove: TriState;
  llPresent15m: TriState;
  lhPresent15m: TriState;
  llPresent5m: TriState;
  lhPresent5m: TriState;
  m5ChochUp: TriState;
  m5BosUp: TriState;
  m5BullishStructure: TriState;
  hlPresent5m: TriState;
  locationNoted: TriState;
  liquidityNoted: TriState;
}

export interface LongDiagnosticSymbolRow {
  symbol: OpportunityRadarSymbol;
  fetchOk: boolean;
  fetchError: string | null;
  trends: Record<OpportunityRadarTimeframeId, TrendDirection>;
  diagnosticStage: LongDiagnosticStage;
  diagnosticStageLabel: string;
  strictHierarchy: boolean;
  developingHierarchy: boolean;
  mtfContext: MtfDiagnosticContextLabel;
  mtfPattern: MtfLongPattern;
  state15m: string;
  state5m: string;
  recovery5m: string;
  location4h: string;
  location1h: string;
  exampleClarity: LongExampleClarity;
  invalidationReference: string;
  tfSummaries: LongDiagnosticTfSummary[];
  pullbackEvidence: LongDiagnosticPullbackEvidence;
  visualPairs: LongDiagnosticVisualPairRow[];
}

export interface LongDiagnosticRepresentativeExample {
  category:
    | "4H_BULLISH"
    | "HTF_ALIGNED_PULLBACK"
    | "RECOVERY"
    | "4H_NEUTRAL_DEVELOPING";
  clarity: LongExampleClarity;
  symbol: OpportunityRadarSymbol | null;
  selectionReason: string;
  visualPairs: LongDiagnosticVisualPairRow[];
}

export interface LongDiagnosticRadarCoverage {
  longDevelopmentSequence: "AVAILABLE" | "PARTIAL" | "MISSING";
  majorVsInternalDistinction: "AVAILABLE" | "PARTIAL" | "MISSING";
  recoveryWithoutNewDetector: "AVAILABLE" | "PARTIAL" | "MISSING";
  notes: string[];
}

export interface LongCandidateDiagnosticReport {
  evaluationTime: string;
  config: typeof OPPORTUNITY_RADAR_SWING_CONFIG;
  symbolsRequested: number;
  symbolsFetchedOk: number;
  fetchStatus: Record<OpportunityRadarSymbol, { ok: boolean; error: string | null }>;
  rows: LongDiagnosticSymbolRow[];
  table: {
    symbol: string;
    h4: string;
    h1: string;
    m15: string;
    m5: string;
    diagnosticStage: string;
    mtfContext: string;
    state15m: string;
    state5m: string;
    recovery5m: string;
    location4h: string;
    location1h: string;
  }[];
  representatives: LongDiagnosticRepresentativeExample[];
  mtfObservations: string[];
  structureObservations: string[];
  radarCoverage: LongDiagnosticRadarCoverage;
  potentialFutureImprovements: string[];
  mainQuestionFindings: string[];
  hhHlFindings: string[];
  recovery5mFindings: string[];
}

const TF_ORDER: OpportunityRadarTimeframeId[] = ["4H", "1H", "15M", "5M"];

const HIERARCHY_ROLE: Record<OpportunityRadarTimeframeId, string> = {
  "4H": "major (4H confirmed structure)",
  "1H": "intermediate (1H confirmed structure)",
  "15M": "internal (15M confirmed structure)",
  "5M": "micro / timing (5M confirmed structure)",
};

const STAGE_LABEL: Record<LongDiagnosticStage, string> = {
  NO_LONG_CONTEXT: "NO LONG CONTEXT",
  HTF_NOT_CONFIRMED: "HTF NOT CONFIRMED",
  LONG_CONTEXT: "LONG CONTEXT",
  PULLBACK_DEVELOPING: "PULLBACK DEVELOPING",
  PULLBACK_MATURE_RECOVERY: "PULLBACK MATURE / RECOVERY",
  MANUAL_REVIEW_CANDIDATE: "MANUAL REVIEW CANDIDATE",
};

function trendShort(t: TrendDirection): string {
  if (t === "BULLISH") {
    return "BULL";
  }
  if (t === "BEARISH") {
    return "BEAR";
  }
  return "NEUT";
}

function latestHighLabel(t: OpportunityTimeframeStructureSnapshot): string | null {
  const labels = t.highStructureLabels;
  return labels.length ? labels[labels.length - 1]! : null;
}

function latestLowLabel(t: OpportunityTimeframeStructureSnapshot): string | null {
  const labels = t.lowStructureLabels;
  return labels.length ? labels[labels.length - 1]! : null;
}

function pairMetricsFromSnap(
  snap: OpportunityTimeframeStructureSnapshot,
  kind: "HIGH" | "LOW"
): LongDiagnosticPairMetrics {
  const pair = kind === "HIGH" ? snap.latestHighPair : snap.latestLowPair;
  const m = kind === "HIGH" ? snap.latestHighPairMetrics : snap.latestLowPairMetrics;
  return {
    label: pair?.structureLabel ?? null,
    atrNormalized: m?.atrNormalized ?? null,
    pctChange: m?.pctChange ?? null,
    barsBetween: m?.barsBetween ?? null,
    band: m?.significanceBand ?? null,
  };
}

function locationText(t: OpportunityTimeframeStructureSnapshot): string {
  if (!t.location) {
    return "—";
  }
  return `${t.location.classification.replace(/_/g, " ")} · ${t.location.source}`;
}

export function hasCounterMoveEvidence(t: OpportunityTimeframeStructureSnapshot): boolean {
  const hi = latestHighLabel(t);
  const lo = latestLowLabel(t);
  if (t.trendContext === "BEARISH") {
    return true;
  }
  if (hi === "LH" || lo === "LL") {
    return true;
  }
  if (t.latestConfirmedSwingType === "LOW" && (hi === "LH" || lo === "LL")) {
    return true;
  }
  return false;
}

export function has5mRecoveryEvidence(t: OpportunityTimeframeStructureSnapshot): boolean {
  if (t.latestChochDirection === "UP") {
    return true;
  }
  if (t.latestBosDirection === "UP") {
    return true;
  }
  if (t.trendContext === "BULLISH") {
    return true;
  }
  const hi = latestHighLabel(t);
  const lo = latestLowLabel(t);
  if (lo === "HL") {
    return true;
  }
  if (hi === "HH" && lo === "HL") {
    return true;
  }
  return false;
}

export function format5mRecoveryLine(t: OpportunityTimeframeStructureSnapshot): string {
  const parts: string[] = [];
  if (t.latestChochDirection === "UP" && t.latestChochBarIndex != null) {
    parts.push(`5M CHoCH UP · bar ${t.latestChochBarIndex}`);
  }
  if (t.latestBosDirection === "UP" && t.latestBosBarIndex != null) {
    parts.push(`5M BOS UP · bar ${t.latestBosBarIndex}`);
  }
  const hi = latestHighLabel(t);
  const lo = latestLowLabel(t);
  if (t.trendContext === "BULLISH") {
    parts.push("5M BULLISH structure");
    if (hi && lo) {
      parts.push(`5M ${hi} + ${lo}`);
    }
  } else if (lo === "HL") {
    parts.push("5M HL present");
    if (hi === "HH" && lo === "HL") {
      parts.push("5M HH + HL");
    }
  } else if (hi === "HH" && lo === "HL") {
    parts.push("5M HH + HL");
  }
  if (parts.length === 0) {
    return "No classified recovery";
  }
  return parts.join("; ");
}

export function describeLtfState(
  tf: "15M" | "5M",
  trend: TrendDirection,
  h4: TrendDirection,
  h1: TrendDirection,
  snap: OpportunityTimeframeStructureSnapshot
): string {
  if (trend === "BEARISH") {
    return "COUNTER-MOVE";
  }
  if (trend === "NEUTRAL" && hasCounterMoveEvidence(snap)) {
    return "MIXED / COUNTER-MOVE";
  }
  if (trend === "NEUTRAL") {
    return "MIXED";
  }
  if (tf === "5M" && has5mRecoveryEvidence(snap)) {
    return "RECOVERY";
  }
  if (h4 === "BULLISH" && h1 === "BULLISH") {
    return "ALIGNED";
  }
  return "ALIGNED";
}

export function mtfDiagnosticContextLabel(
  pattern: MtfLongPattern,
  h4: TrendDirection,
  h1: TrendDirection,
  m15: TrendDirection,
  m5: TrendDirection
): MtfDiagnosticContextLabel {
  if (h4 === "BULLISH" && h1 === "BULLISH" && m15 === "BULLISH" && m5 === "BULLISH") {
    return "ALIGNED";
  }
  switch (pattern) {
    case "HTF_ALIGNED_LTF_PULLBACK":
      return "HTF ALIGNED / LTF PULLBACK";
    case "HTF_CONFLICT":
      return "HTF CONFLICT";
    case "HTF_NOT_CONFIRMED":
      return "HTF NOT CONFIRMED";
    default:
      return "NO CLEAR HIERARCHY";
  }
}

export function classifyLongDiagnosticStage(
  snap: OpportunityStructuralSnapshot
): LongDiagnosticStage {
  const h4 = snap.timeframes["4H"];
  const h1 = snap.timeframes["1H"];
  const m15 = snap.timeframes["15M"];
  const m5 = snap.timeframes["5M"];

  if (h4.trendContext === "BEARISH") {
    return "NO_LONG_CONTEXT";
  }

  const htfBull = h4.trendContext === "BULLISH" && h1.trendContext === "BULLISH";
  const ltfCounter =
    m15.trendContext === "BEARISH" ||
    m5.trendContext === "BEARISH" ||
    (htfBull &&
      (m15.trendContext === "NEUTRAL" || m5.trendContext === "NEUTRAL") &&
      (hasCounterMoveEvidence(m15) || hasCounterMoveEvidence(m5)));
  const recovery5 = has5mRecoveryEvidence(m5);
  const m15PullbackContext =
    m15.trendContext === "BEARISH" ||
    m15.trendContext === "NEUTRAL" ||
    (htfBull && hasCounterMoveEvidence(m15));

  if (htfBull && m15PullbackContext && recovery5) {
    return "MANUAL_REVIEW_CANDIDATE";
  }
  if (htfBull && ltfCounter && recovery5) {
    return "PULLBACK_MATURE_RECOVERY";
  }
  if (htfBull && ltfCounter) {
    return "PULLBACK_DEVELOPING";
  }
  if (htfBull) {
    return "LONG_CONTEXT";
  }
  if (
    h4.trendContext === "NEUTRAL" &&
    (h1.trendContext === "BULLISH" ||
      m15.trendContext === "BULLISH" ||
      m5.trendContext === "BULLISH")
  ) {
    return "HTF_NOT_CONFIRMED";
  }
  return "NO_LONG_CONTEXT";
}

function tri(has: boolean, applicable: boolean): TriState {
  if (!applicable) {
    return "N/A";
  }
  return has ? "YES" : "NO";
}

export function buildPullbackEvidence(
  snap: OpportunityStructuralSnapshot
): LongDiagnosticPullbackEvidence {
  const h4 = snap.timeframes["4H"];
  const h1 = snap.timeframes["1H"];
  const m15 = snap.timeframes["15M"];
  const m5 = snap.timeframes["5M"];
  const htfBull = h4.trendContext === "BULLISH";

  return {
    htfBullish: tri(h4.trendContext === "BULLISH", true),
    h1Bullish: tri(h1.trendContext === "BULLISH", htfBull || h4.trendContext === "NEUTRAL"),
    m15CounterMove: tri(
      hasCounterMoveEvidence(m15) || m15.trendContext === "BEARISH",
      true
    ),
    m5CounterMove: tri(hasCounterMoveEvidence(m5) || m5.trendContext === "BEARISH", true),
    llPresent15m: tri(latestLowLabel(m15) === "LL", true),
    lhPresent15m: tri(latestHighLabel(m15) === "LH", true),
    llPresent5m: tri(latestLowLabel(m5) === "LL", true),
    lhPresent5m: tri(latestHighLabel(m5) === "LH", true),
    m5ChochUp: tri(m5.latestChochDirection === "UP", true),
    m5BosUp: tri(m5.latestBosDirection === "UP", true),
    m5BullishStructure: tri(m5.trendContext === "BULLISH", true),
    hlPresent5m: tri(latestLowLabel(m5) === "HL", true),
    locationNoted: tri(
      TF_ORDER.some((tf) => snap.timeframes[tf].location != null),
      true
    ),
    liquidityNoted: tri(
      TF_ORDER.some((tf) => snap.timeframes[tf].liquiditySummary.trim().length > 0),
      true
    ),
  };
}

function buildVisualPairsForSymbol(
  symbol: OpportunityRadarSymbol,
  snap: OpportunityStructuralSnapshot
): LongDiagnosticVisualPairRow[] {
  const out: LongDiagnosticVisualPairRow[] = [];
  for (const tf of TF_ORDER) {
    const t = snap.timeframes[tf];
    for (const kind of ["HIGH", "LOW"] as const) {
      const row = pairRowFromSnapshot(symbol, t, kind);
      if (!row) {
        continue;
      }
      out.push({
        timeframeId: tf,
        pairKind: kind,
        previousBarIndex: row.previousBarIndex,
        latestBarIndex: row.latestBarIndex,
        label: row.label,
        previousPrice: row.previousPrice,
        latestPrice: row.latestPrice,
        atrNormalized: row.atrNormalizedDifference,
        barDistance: row.barsBetween,
        trend: t.trendContext,
        lastConfirmedSwing: t.latestConfirmedSwingType,
      });
    }
  }
  return out;
}

function exampleClarityForStage(
  stage: LongDiagnosticStage,
  mtf: MtfDiagnosticContextLabel,
  h4: TrendDirection
): LongExampleClarity {
  if (stage === "NO_LONG_CONTEXT" && h4 !== "BEARISH") {
    return "NO_EXAMPLE";
  }
  if (stage === "NO_LONG_CONTEXT") {
    return "PARTIAL_EXAMPLE";
  }
  if (stage === "MANUAL_REVIEW_CANDIDATE" || stage === "PULLBACK_MATURE_RECOVERY") {
    return mtf === "HTF ALIGNED / LTF PULLBACK" || mtf === "ALIGNED"
      ? "CLEAR_EXAMPLE"
      : "PARTIAL_EXAMPLE";
  }
  if (stage === "PULLBACK_DEVELOPING" || stage === "LONG_CONTEXT") {
    return "DEVELOPING_EXAMPLE";
  }
  if (stage === "HTF_NOT_CONFIRMED") {
    return "DEVELOPING_EXAMPLE";
  }
  return "NO_EXAMPLE";
}

function is4hBullishClearRow(r: LongDiagnosticSymbolRow): boolean {
  const t = r.tfSummaries.find((x) => x.timeframeId === "4H");
  return (
    t?.trend === "BULLISH" &&
    t.highLabel === "HH" &&
    t.lowLabel === "HL" &&
    t.lastConfirmedSwing === "HIGH"
  );
}

function score4hBullishClarityRow(r: LongDiagnosticSymbolRow): number {
  const t = r.tfSummaries.find((x) => x.timeframeId === "4H");
  if (!t || t.trend !== "BULLISH") {
    return 0;
  }
  let s = 10;
  if (t.highLabel === "HH") {
    s += 3;
  }
  if (t.lowLabel === "HL") {
    s += 3;
  }
  if (t.lastConfirmedSwing === "HIGH") {
    s += 2;
  }
  s += Math.min(t.activeLeg.atrNormalized ?? 0, 3);
  return s;
}

function selectRepresentatives(
  rows: LongDiagnosticSymbolRow[]
): LongDiagnosticRepresentativeExample[] {
  const ok = rows.filter((r) => r.fetchOk);
  const pick = (
    category: LongDiagnosticRepresentativeExample["category"],
    candidates: LongDiagnosticSymbolRow[],
    reason: (r: LongDiagnosticSymbolRow) => string,
    clarity: (r: LongDiagnosticSymbolRow) => LongExampleClarity,
    sort?: (a: LongDiagnosticSymbolRow, b: LongDiagnosticSymbolRow) => number
  ): LongDiagnosticRepresentativeExample => {
    const sorted = [...candidates].sort(
      sort ?? ((a, b) => a.symbol.localeCompare(b.symbol))
    );
    const best = sorted[0] ?? null;
    return {
      category,
      clarity: best ? clarity(best) : "NO_EXAMPLE",
      symbol: best?.symbol ?? null,
      selectionReason: best ? reason(best) : "No symbol in the 9-coin universe matched this pattern at evaluation time.",
      visualPairs: best?.visualPairs ?? [],
    };
  };

  const h4Bull = ok.filter((r) => r.trends["4H"] === "BULLISH");

  const pullback = ok.filter(
    (r) =>
      r.trends["4H"] === "BULLISH" &&
      r.trends["1H"] === "BULLISH" &&
      r.mtfContext === "HTF ALIGNED / LTF PULLBACK"
  );

  const recovery = ok.filter(
    (r) =>
      (r.trends["4H"] === "BULLISH" || r.trends["1H"] === "BULLISH") &&
      (r.diagnosticStage === "PULLBACK_MATURE_RECOVERY" ||
        r.diagnosticStage === "MANUAL_REVIEW_CANDIDATE") &&
      r.recovery5m !== "No classified recovery"
  );

  const neutralDev = ok.filter(
    (r) =>
      r.trends["4H"] === "NEUTRAL" &&
      r.trends["1H"] === "BULLISH" &&
      (r.trends["15M"] === "BULLISH" ||
        r.trends["5M"] === "BULLISH" ||
        r.developingHierarchy)
  );

  return [
    pick(
      "4H_BULLISH",
      h4Bull,
      (r) => {
        const t = r.tfSummaries.find((x) => x.timeframeId === "4H")!;
        return `4H ${t.trend} with ${t.highLabel ?? "—"}+${t.lowLabel ?? "—"}, last swing ${t.lastConfirmedSwing ?? "—"}; active leg ${t.activeLeg.band ?? "—"} · ${t.activeLeg.atrNormalized?.toFixed(2) ?? "—"} ATR.`;
      },
      (r) => (is4hBullishClearRow(r) ? "CLEAR_EXAMPLE" : "PARTIAL_EXAMPLE"),
      (a, b) => {
        const d = score4hBullishClarityRow(b) - score4hBullishClarityRow(a);
        return d !== 0 ? d : a.symbol.localeCompare(b.symbol);
      }
    ),
    pick(
      "HTF_ALIGNED_PULLBACK",
      pullback,
      (r) =>
        `${r.symbol}: 4H/1H BULL with 15M ${r.state15m} and 5M ${r.state5m}; MTF ${r.mtfContext}.`,
      (r) => (r.exampleClarity === "CLEAR_EXAMPLE" ? "CLEAR_EXAMPLE" : "PARTIAL_EXAMPLE")
    ),
    pick(
      "RECOVERY",
      recovery,
      (r) => `${r.symbol}: ${r.recovery5m}; stage ${r.diagnosticStageLabel}.`,
      (r) =>
        r.diagnosticStage === "MANUAL_REVIEW_CANDIDATE" ? "CLEAR_EXAMPLE" : "PARTIAL_EXAMPLE"
    ),
    pick(
      "4H_NEUTRAL_DEVELOPING",
      neutralDev,
      (r) =>
        `${r.symbol}: 4H NEUTRAL, 1H ${trendShort(r.trends["1H"])}, 15M/5M developing; ${r.diagnosticStageLabel}.`,
      () => "DEVELOPING_EXAMPLE"
    ),
  ];
}

function buildRadarCoverage(rows: LongDiagnosticSymbolRow[]): LongDiagnosticRadarCoverage {
  const ok = rows.filter((r) => r.fetchOk);
  const hasSequence = ok.some(
    (r) =>
      r.diagnosticStage === "PULLBACK_DEVELOPING" ||
      r.diagnosticStage === "PULLBACK_MATURE_RECOVERY" ||
      r.diagnosticStage === "MANUAL_REVIEW_CANDIDATE" ||
      r.diagnosticStage === "LONG_CONTEXT"
  );
  const hasPullbackExample = ok.some((r) => r.mtfContext === "HTF ALIGNED / LTF PULLBACK");
  const hasRecoveryFields = ok.every((r) => r.recovery5m.length > 0);
  const hasPairLeg = ok.every((r) =>
    r.tfSummaries.every((t) => t.highPair.band != null || t.activeLeg.band != null)
  );

  const microOn4h = ok.filter((r) => {
    const t = r.tfSummaries.find((x) => x.timeframeId === "4H");
    return t?.highPair.band === "MICRO" || t?.lowPair.band === "MICRO";
  }).length;

  return {
    longDevelopmentSequence:
      hasSequence && hasPullbackExample ? "AVAILABLE" : hasSequence ? "PARTIAL" : "MISSING",
    majorVsInternalDistinction: hasPairLeg ? (microOn4h > 0 ? "PARTIAL" : "AVAILABLE") : "MISSING",
    recoveryWithoutNewDetector: hasRecoveryFields
      ? ok.some((r) => r.pullbackEvidence.m5ChochUp === "YES" || r.pullbackEvidence.m5BosUp === "YES")
        ? "AVAILABLE"
        : "PARTIAL"
      : "MISSING",
    notes: [
      "Trend, pair bands, leg bands, BOS/CHoCH, location, and liquidity are present on each timeframe snapshot.",
      "Diagnostic stages are research labels only — not OpportunityAlertLevel values.",
    ],
  };
}

export function buildLongDiagnosticSymbolRow(
  symbol: OpportunityRadarSymbol,
  snap: OpportunityStructuralSnapshot,
  fetchOk: boolean,
  fetchError: string | null
): LongDiagnosticSymbolRow {
  const h4t = snap.timeframes["4H"].trendContext;
  const h1t = snap.timeframes["1H"].trendContext;
  const m15t = snap.timeframes["15M"].trendContext;
  const m5t = snap.timeframes["5M"].trendContext;
  const { pattern } = classifyMtfLongPattern(h4t, h1t, m15t, m5t);
  const mtf = mtfDiagnosticContextLabel(pattern, h4t, h1t, m15t, m5t);
  const stage = classifyLongDiagnosticStage(snap);

  const tfSummaries: LongDiagnosticTfSummary[] = TF_ORDER.map((tf) => {
    const t = snap.timeframes[tf];
    const leg = t.activeLegMetrics;
    return {
      timeframeId: tf,
      hierarchyRole: HIERARCHY_ROLE[tf],
      trend: t.trendContext,
      highLabel: latestHighLabel(t),
      lowLabel: latestLowLabel(t),
      lastConfirmedSwing: t.latestConfirmedSwingType,
      highPair: pairMetricsFromSnap(t, "HIGH"),
      lowPair: pairMetricsFromSnap(t, "LOW"),
      activeLeg: {
        atrNormalized: leg?.atrNormalized ?? null,
        bars: leg?.bars ?? null,
        band: leg?.significanceBand ?? null,
      },
      location: locationText(t),
      liquiditySummary: t.liquiditySummary,
    };
  });

  const recovery5m = format5mRecoveryLine(snap.timeframes["5M"]);
  const state15m = describeLtfState("15M", m15t, h4t, h1t, snap.timeframes["15M"]);
  const state5m = describeLtfState("5M", m5t, h4t, h1t, snap.timeframes["5M"]);

  return {
    symbol,
    fetchOk,
    fetchError,
    trends: { "4H": h4t, "1H": h1t, "15M": m15t, "5M": m5t },
    diagnosticStage: stage,
    diagnosticStageLabel: STAGE_LABEL[stage],
    strictHierarchy: h4t === "BULLISH" && h1t === "BULLISH",
    developingHierarchy:
      h4t === "NEUTRAL" &&
      h1t === "BULLISH" &&
      (m15t === "BULLISH" || m5t === "BULLISH" || m15t === "NEUTRAL" || m5t === "NEUTRAL"),
    mtfContext: mtf,
    mtfPattern: pattern,
    state15m,
    state5m,
    recovery5m,
    location4h: locationText(snap.timeframes["4H"]),
    location1h: locationText(snap.timeframes["1H"]),
    exampleClarity: exampleClarityForStage(stage, mtf, h4t),
    invalidationReference: selectLongInvalidationReference(snap),
    tfSummaries,
    pullbackEvidence: buildPullbackEvidence(snap),
    visualPairs: buildVisualPairsForSymbol(symbol, snap),
  };
}

export function buildLongCandidateDiagnosticReport(input: {
  evaluationTime: string;
  symbols: readonly OpportunityRadarSymbol[];
  symbolCandles: Partial<
    Record<OpportunityRadarSymbol, Record<OpportunityRadarTimeframeId, readonly Candle[]>>
  >;
  fetchErrors?: Partial<Record<OpportunityRadarSymbol, string>>;
}): LongCandidateDiagnosticReport {
  const rows: LongDiagnosticSymbolRow[] = [];
  const fetchStatus = {} as Record<
    OpportunityRadarSymbol,
    { ok: boolean; error: string | null }
  >;

  for (const symbol of input.symbols) {
    const byTf = input.symbolCandles[symbol];
    const err = input.fetchErrors?.[symbol] ?? null;
    if (!byTf || err) {
      fetchStatus[symbol] = { ok: false, error: err ?? "missing candles" };
      rows.push({
        symbol,
        fetchOk: false,
        fetchError: fetchStatus[symbol]!.error,
        trends: { "4H": "NEUTRAL", "1H": "NEUTRAL", "15M": "NEUTRAL", "5M": "NEUTRAL" },
        diagnosticStage: "NO_LONG_CONTEXT",
        diagnosticStageLabel: STAGE_LABEL.NO_LONG_CONTEXT,
        strictHierarchy: false,
        developingHierarchy: false,
        mtfContext: "NO CLEAR HIERARCHY",
        mtfPattern: "NO_CLEAR_HIERARCHY",
        state15m: "—",
        state5m: "—",
        recovery5m: "—",
        location4h: "—",
        location1h: "—",
        exampleClarity: "NO_EXAMPLE",
        invalidationReference: "—",
        tfSummaries: [],
        pullbackEvidence: {
          htfBullish: "N/A",
          h1Bullish: "N/A",
          m15CounterMove: "N/A",
          m5CounterMove: "N/A",
          llPresent15m: "N/A",
          lhPresent15m: "N/A",
          llPresent5m: "N/A",
          lhPresent5m: "N/A",
          m5ChochUp: "N/A",
          m5BosUp: "N/A",
          m5BullishStructure: "N/A",
          hlPresent5m: "N/A",
          locationNoted: "N/A",
          liquidityNoted: "N/A",
        },
        visualPairs: [],
      });
      continue;
    }
    fetchStatus[symbol] = { ok: true, error: null };
    const snap = buildStructuralSnapshotFromCandles(byTf);
    rows.push(buildLongDiagnosticSymbolRow(symbol, snap, true, null));
  }

  const representatives = selectRepresentatives(rows);
  const radarCoverage = buildRadarCoverage(rows);

  const mtfObservations = [
    "4H permission is visible via MSL trendContext and latest HH/HL/LH/LL on each symbol.",
    "1H setup uses the same snapshot fields; developing-hierarchy cases (4H NEUTRAL, 1H BULLISH) are reported separately from strict 4H+1H BULLISH paths.",
    "15M/5M counter-move vs recovery is described from trend, labels, and BOS/CHoCH — not from new thresholds.",
  ];

  const structureObservations = rows
    .filter((r) => r.fetchOk)
    .map((r) => {
      const h4 = r.tfSummaries.find((t) => t.timeframeId === "4H");
      const m5 = r.tfSummaries.find((t) => t.timeframeId === "5M");
      if (!h4 || !m5) {
        return null;
      }
      return `${r.symbol}: 4H pair ${h4.highPair.band ?? "—"}/${h4.lowPair.band ?? "—"} vs 5M ${m5.highPair.band ?? "—"}/${m5.lowPair.band ?? "—"} — compare pair ATR to leg ATR per timeframe manually.`;
    })
    .filter((x): x is string => x != null);

  const mainQuestionFindings = [
    okCount(rows) >= 9
      ? "All nine symbols expose 4H→1H→15M→5M trend and structure in the existing Radar snapshot."
      : `Only ${okCount(rows)}/9 symbols fetched; sequence inspection is partial.`,
    rows.some((r) => r.strictHierarchy)
      ? "Strict hierarchy examples (4H+1H BULLISH) exist in the current universe."
      : "No strict 4H+1H BULLISH hierarchy at this evaluation — compare with developing-hierarchy rows.",
    rows.some((r) => r.mtfContext === "HTF ALIGNED / LTF PULLBACK")
      ? "HTF-aligned / LTF pullback patterns are observable without detector changes."
      : "No clear HTF-aligned / LTF pullback example at this evaluation.",
  ];

  const hhHlFindings = [
    "Pair ATR bands and leg ATR bands are exported per TF; MICRO high steps on 1H/15M/5M can coexist with EXTENDED legs on the same TF.",
    "HTF context (4H trend) must be read alongside LTF MICRO labels — labels are not filtered by significance.",
  ];

  const recovery5mFindings = [
    "Recovery is reported from existing 5M CHoCH UP, BOS UP, HH+HL, HL, or BULLISH trendContext.",
    rows.filter((r) => r.fetchOk && r.recovery5m !== "No classified recovery").length === 0
      ? "At this evaluation, no symbol showed classified 5M recovery evidence."
      : `${rows.filter((r) => r.fetchOk && r.recovery5m !== "No classified recovery").length} symbol(s) show some 5M recovery evidence in existing fields.`,
  ];

  const table = rows.map((r) => ({
    symbol: r.symbol.replace("USDT", ""),
    h4: trendShort(r.trends["4H"]),
    h1: trendShort(r.trends["1H"]),
    m15: trendShort(r.trends["15M"]),
    m5: trendShort(r.trends["5M"]),
    diagnosticStage: r.diagnosticStageLabel,
    mtfContext: r.mtfContext,
    state15m: r.state15m,
    state5m: r.state5m,
    recovery5m: r.recovery5m,
    location4h: r.location4h,
    location1h: r.location1h,
  }));

  return {
    evaluationTime: input.evaluationTime,
    config: OPPORTUNITY_RADAR_SWING_CONFIG,
    symbolsRequested: input.symbols.length,
    symbolsFetchedOk: okCount(rows),
    fetchStatus,
    rows,
    table,
    representatives,
    mtfObservations,
    structureObservations,
    radarCoverage,
    potentialFutureImprovements: [
      "Research whether Protected Low should surface on Opportunity snapshots for invalidation copy (currently HL / SL context only).",
      "Optional UI grouping of diagnostic stage next to detail LONG REVIEW (display-only; not overview table).",
      "Further read-only studies on 4H NEUTRAL vs 4H BULLISH requirement using historical replay — no detector change implied.",
    ],
    mainQuestionFindings,
    hhHlFindings,
    recovery5mFindings,
  };
}

function okCount(rows: LongDiagnosticSymbolRow[]): number {
  return rows.filter((r) => r.fetchOk).length;
}

export function formatLongCandidateDiagnosticMarkdown(
  report: LongCandidateDiagnosticReport
): string {
  const lines: string[] = [];
  lines.push("# Opportunity Radar — LONG structure candidate diagnostic");
  lines.push("");
  lines.push(`Evaluation: ${report.evaluationTime}`);
  lines.push(`Fetch: ${report.symbolsFetchedOk}/${report.symbolsRequested} OK`);
  lines.push(`MSL config: ${report.config.leftBars}/${report.config.rightBars}/${report.config.atrPeriod}/${report.config.minAtrMultiplier}`);
  lines.push("");

  lines.push("## CURRENT MARKET");
  lines.push("");
  lines.push(
    "| Coin | 4H | 1H | 15M | 5M | Diagnostic stage | MTF context | 15M state | 5M state | 5M recovery | 4H location | 1H location |"
  );
  lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const t of report.table) {
    lines.push(
      `| ${t.symbol} | ${t.h4} | ${t.h1} | ${t.m15} | ${t.m5} | ${t.diagnosticStage} | ${t.mtfContext} | ${t.state15m} | ${t.state5m} | ${t.recovery5m} | ${t.location4h} | ${t.location1h} |`
    );
  }
  lines.push("");

  lines.push("## REPRESENTATIVE LONG EXAMPLES");
  lines.push("");
  for (const rep of report.representatives) {
    const title =
      rep.category === "4H_BULLISH"
        ? "4H bullish example"
        : rep.category === "HTF_ALIGNED_PULLBACK"
          ? "HTF-aligned pullback example"
          : rep.category === "RECOVERY"
            ? "Recovery example"
            : "4H-neutral developing example";
    lines.push(`### ${title}`);
    lines.push("");
    lines.push(`- Clarity: **${rep.clarity.replace(/_/g, " ")}**`);
    lines.push(`- Symbol: ${rep.symbol ?? "—"}`);
    lines.push(`- Why: ${rep.selectionReason}`);
    if (rep.visualPairs.length) {
      lines.push("- Chart-aligned pairs:");
      for (const v of rep.visualPairs) {
        lines.push(
          `  - ${v.timeframeId} ${v.pairKind} ${v.label}: bars ${v.previousBarIndex}→${v.latestBarIndex}, prices ${v.previousPrice}→${v.latestPrice}, ${v.atrNormalized?.toFixed(2) ?? "—"} ATR, trend ${v.trend}, last swing ${v.lastConfirmedSwing ?? "—"}`
        );
      }
    }
    lines.push("");
  }

  lines.push("## MTF OBSERVATIONS");
  lines.push("");
  for (const o of report.mtfObservations) {
    lines.push(`- ${o}`);
  }
  lines.push("");

  lines.push("## STRUCTURE OBSERVATIONS");
  lines.push("");
  for (const o of report.structureObservations) {
    lines.push(`- ${o}`);
  }
  lines.push("");

  lines.push("## CURRENT RADAR COVERAGE");
  lines.push("");
  lines.push(`- Long development sequence: **${report.radarCoverage.longDevelopmentSequence}**`);
  lines.push(`- Major vs internal distinction: **${report.radarCoverage.majorVsInternalDistinction}**`);
  lines.push(`- 5M recovery without new detector: **${report.radarCoverage.recoveryWithoutNewDetector}**`);
  for (const n of report.radarCoverage.notes) {
    lines.push(`- ${n}`);
  }
  lines.push("");

  lines.push("## MAIN QUESTION (professional LONG sequence)");
  lines.push("");
  for (const f of report.mainQuestionFindings) {
    lines.push(`- ${f}`);
  }
  lines.push("");

  lines.push("## HH/HL FINDINGS");
  lines.push("");
  for (const f of report.hhHlFindings) {
    lines.push(`- ${f}`);
  }
  lines.push("");

  lines.push("## 5M RECOVERY FINDINGS");
  lines.push("");
  for (const f of report.recovery5mFindings) {
    lines.push(`- ${f}`);
  }
  lines.push("");

  lines.push("## POTENTIAL FUTURE IMPROVEMENTS");
  lines.push("");
  for (const p of report.potentialFutureImprovements) {
    lines.push(`- ${p}`);
  }
  lines.push("");

  return lines.join("\n");
}

/** Test helper: leg row from candles (matches validation diagnostic). */
export function legRowForTf(
  symbol: OpportunityRadarSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  candles: readonly Candle[]
): StructuralValidationLegRow | null {
  const E = closedEvaluationBarIndex(candles.length);
  const msl = buildMarketStructureSnapshotAtBar({
    candles: [...candles],
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  return activeLegFromSwings(symbol, timeframeId, msl.confirmedSwings, candles);
}

export function pairRowsForSnap(
  symbol: OpportunityRadarSymbol,
  snap: OpportunityTimeframeStructureSnapshot
): StructuralValidationPairRow[] {
  return (["HIGH", "LOW"] as const)
    .map((k) => pairRowFromSnapshot(symbol, snap, k))
    .filter((p): p is StructuralValidationPairRow => p != null);
}

export { OPPORTUNITY_RADAR_TIMEFRAMES };
