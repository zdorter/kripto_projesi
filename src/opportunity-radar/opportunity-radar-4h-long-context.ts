/**
 * Production 4H LONG CONTEXT (descriptive). Does not replace MSL trendContext / detectTrend.
 */
import type { Candle } from "../wave/types";
import type { TrendDirection } from "../wave/types";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import {
  OPPORTUNITY_RADAR_SWING_CONFIG,
  closedEvaluationBarIndex,
} from "./opportunity-radar-config";
import type {
  Opportunity4hLongContext,
  Opportunity4hLongContextLabel,
  OpportunityRadarSymbol,
  OpportunityTimeframeStructureSnapshot,
} from "./opportunity-radar-types";
import { classifyStructureSignificanceBand } from "./opportunity-radar-structure-visual";
import { computeAtrSeries } from "../wave/swing-detector";
import { activeLegFromSwings } from "./opportunity-radar-structural-validation";
import type { OpportunityStructureSignificanceBand } from "./opportunity-radar-types";

export const OR_4H_LONG_CONTEXT_RULE_ID = "OR_4H_LONG_CONTEXT_V1" as const;

export interface Classify4hLongContextInput {
  mslTrend: TrendDirection;
  highPairBand: OpportunityStructureSignificanceBand | null;
  lowPairBand: OpportunityStructureSignificanceBand | null;
  legBand: OpportunityStructureSignificanceBand | null;
  legDirection: "UP" | "DOWN" | null;
  locationClassification: string | null;
  visibleBearishStructure: boolean;
}

export interface Classify4hLongContextResult {
  label: Opportunity4hLongContextLabel;
  decisionTrend: TrendDirection;
  reason: string;
  appliedRule: string;
  alignedWithMsl: boolean;
}

function mapProfessionalContextToLabel(
  professional: "SUPPORTIVE" | "CAUTION" | "NOT_SUPPORTIVE"
): Opportunity4hLongContextLabel {
  if (professional === "SUPPORTIVE") {
    return "SUPPORTIVE";
  }
  if (professional === "NOT_SUPPORTIVE") {
    return "NOT_SUPPORTIVE";
  }
  return "NEUTRAL";
}

/**
 * Same rule chain as OR_4H_PROFESSIONAL_DECISION_TREND_RESEARCH_V1 (frozen); production label uses NEUTRAL for CAUTION.
 */
export function classify4hLongContextV1(
  input: Classify4hLongContextInput
): Classify4hLongContextResult {
  const {
    mslTrend,
    highPairBand,
    lowPairBand,
    legBand,
    legDirection,
    locationClassification,
    visibleBearishStructure,
  } = input;
  const bothMicro = highPairBand === "MICRO" && lowPairBand === "MICRO";
  const legExtended = legBand === "EXTENDED" || legBand === "STRUCTURAL";
  const belowSpine = locationClassification === "BELOW_STRUCTURE_RANGE";

  if (mslTrend !== "BULLISH") {
    const professional = mslTrend === "BEARISH" ? "NOT_SUPPORTIVE" : "CAUTION";
    return {
      label: mapProfessionalContextToLabel(professional),
      decisionTrend: mslTrend,
      alignedWithMsl: true,
      reason: "MSL not BULLISH — LONG context follows MSL trend (descriptive).",
      appliedRule: "R4H-PASS-THROUGH",
    };
  }

  if (bothMicro && legExtended && legDirection === "DOWN") {
    return {
      label: "NOT_SUPPORTIVE",
      decisionTrend: "BEARISH",
      alignedWithMsl: false,
      reason:
        "MICRO HH+HL labels while active leg is extended DOWN — larger bearish leg dominates for LONG context.",
      appliedRule: "R4H-1-MICRO-PAIRS-EXTENDED-DOWN-LEG",
    };
  }

  if (visibleBearishStructure && bothMicro) {
    return {
      label: "NOT_SUPPORTIVE",
      decisionTrend: "NEUTRAL",
      alignedWithMsl: false,
      reason:
        "MSL BULLISH on MICRO pairs but price sits in lower visible 4H range with material drop from window high.",
      appliedRule: "R4H-2-MICRO-BULLISH-VISIBLE-BEARISH-RANGE",
    };
  }

  if (belowSpine) {
    return {
      label: "NEUTRAL",
      decisionTrend: "NEUTRAL",
      alignedWithMsl: false,
      reason:
        "Price BELOW_STRUCTURE_RANGE vs spine SL — MSL BULLISH label does not imply LONG context at spine.",
      appliedRule: "R4H-3-BELOW-SPINE",
    };
  }

  if (bothMicro && legExtended && legDirection === "UP") {
    return {
      label: "NEUTRAL",
      decisionTrend: "NEUTRAL",
      alignedWithMsl: false,
      reason:
        "MICRO HH+HL on extended UP leg — short internal bounce, not structural HTF permission.",
      appliedRule: "R4H-4-MICRO-PAIRS-EXTENDED-UP-LEG",
    };
  }

  if (
    (highPairBand === "STRUCTURAL" || highPairBand === "EXTENDED") &&
    (lowPairBand === "STRUCTURAL" || lowPairBand === "EXTENDED") &&
    legDirection === "UP"
  ) {
    return {
      label: "SUPPORTIVE",
      decisionTrend: "BULLISH",
      alignedWithMsl: true,
      reason:
        "MSL BULLISH with non-micro latest pairs and UP active leg — supportive LONG context profile.",
      appliedRule: "R4H-5-STRUCTURAL-PAIRS-UP-LEG",
    };
  }

  return {
    label: "NEUTRAL",
    decisionTrend: "NEUTRAL",
    alignedWithMsl: false,
    reason:
      "MSL BULLISH without structural pair + leg profile that supports supportive LONG context.",
    appliedRule: "R4H-DEFAULT-CAUTION",
  };
}

function visibleRangePosition(
  close: number,
  low: number,
  high: number
): number | null {
  if (high <= low) {
    return null;
  }
  return (close - low) / (high - low);
}

function dropFromHighAtr(
  close: number,
  windowHigh: number,
  candles: readonly Candle[],
  barIndex: number
): number | null {
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const atrAt = atr[barIndex] ?? null;
  if (atrAt == null || atrAt <= 0) {
    return null;
  }
  return (windowHigh - close) / atrAt;
}

export function computeVisibleBearishStructure4h(
  candles4h: readonly Candle[],
  evaluationBarIndex: number
): boolean {
  if (!Array.isArray(candles4h) || evaluationBarIndex < 0 || evaluationBarIndex >= candles4h.length) {
    return false;
  }
  const windowHigh = Math.max(...candles4h.map((c) => c.high));
  const windowLow = Math.min(...candles4h.map((c) => c.low));
  const close = candles4h[evaluationBarIndex]!.close;
  const rangePos = visibleRangePosition(close, windowLow, windowHigh);
  const dropAtr = dropFromHighAtr(close, windowHigh, candles4h, evaluationBarIndex);
  const dropBand = classifyStructureSignificanceBand(dropAtr);
  return (
    rangePos != null &&
    rangePos < 0.35 &&
    (dropBand === "STRUCTURAL" || dropBand === "EXTENDED")
  );
}

export function build4hLongContext(
  symbol: OpportunityRadarSymbol,
  candles4h: readonly Candle[],
  tfSnap: OpportunityTimeframeStructureSnapshot
): Opportunity4hLongContext {
  const E = tfSnap.evaluationBarIndex;
  const msl = buildMarketStructureSnapshotAtBar({
    candles: [...candles4h],
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  const leg = activeLegFromSwings(symbol, "4H", msl.confirmedSwings, candles4h);
  const classified = classify4hLongContextV1({
    mslTrend: tfSnap.trendContext,
    highPairBand: tfSnap.latestHighPairMetrics?.significanceBand ?? null,
    lowPairBand: tfSnap.latestLowPairMetrics?.significanceBand ?? null,
    legBand: leg?.band ?? tfSnap.activeLegMetrics?.significanceBand ?? null,
    legDirection: leg?.direction ?? null,
    locationClassification: tfSnap.location?.classification ?? null,
    visibleBearishStructure: computeVisibleBearishStructure4h(candles4h, E),
  });
  return {
    ruleId: OR_4H_LONG_CONTEXT_RULE_ID,
    mslTrend: tfSnap.trendContext,
    label: classified.label,
    decisionTrend: classified.decisionTrend,
    reason: classified.reason,
    appliedRule: classified.appliedRule,
    alignedWithMsl: classified.alignedWithMsl,
  };
}

/** Guard: long context uses only bars through evaluation bar (same as tf snapshot). */
export function assert4hLongContextNoLookahead(
  candles4h: readonly Candle[],
  tfSnap: OpportunityTimeframeStructureSnapshot
): void {
  const E = closedEvaluationBarIndex(candles4h.length);
  if (E !== tfSnap.evaluationBarIndex) {
    throw new Error("4H LONG CONTEXT evaluation bar mismatch");
  }
}

export function describe4hLongContextProduction(
  ctx: Opportunity4hLongContext | null | undefined,
  mslTrend: TrendDirection
): string {
  if (!ctx) {
    return describe4hLongContextFallback(mslTrend);
  }
  if (mslTrend !== "BULLISH") {
    return `MSL ${mslTrend}. ${ctx.reason}`;
  }
  if (ctx.label === "SUPPORTIVE") {
    return `MSL BULLISH · LONG context SUPPORTIVE — ${ctx.reason}`;
  }
  if (ctx.label === "NOT_SUPPORTIVE") {
    return `MSL BULLISH · LONG context NOT SUPPORTIVE (descriptive only) — ${ctx.reason}`;
  }
  return `MSL BULLISH · LONG context NEUTRAL — ${ctx.reason}`;
}

function describe4hLongContextFallback(mslTrend: TrendDirection): string {
  if (mslTrend === "BULLISH") {
    return "Major structure supports LONG review.";
  }
  if (mslTrend === "BEARISH") {
    return "Major structure conflicts with LONG review.";
  }
  return "No confirmed bullish HTF trend. LONG review requires additional confirmation.";
}
