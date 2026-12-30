/**
 * Isolated descriptive UI model for Bullish Reclaim (4H).
 * Not wired into alerts, detector, or LONG CONTEXT gates.
 */
import type { Candle } from "../wave/types";
import type { OpportunityRadarSymbol } from "./opportunity-radar-types";
import {
  PHASE12_FILTER_TIERS,
  buildDescriptiveHeadline,
  detectReclaimOnEvaluationBar,
  highestMatchedTier,
  type ReclaimFilterTierId,
} from "./opportunity-radar-bullish-reclaim-phase12-validation";
import {
  detectBullishReclaimCandidates,
  filterCloseReclaimOnly,
  reclaimHasDipContext,
  reclaimNearMeaningfulLow,
} from "./opportunity-radar-bullish-reclaim-research";

export const OR_BULLISH_RECLAIM_DESCRIPTIVE_PANEL_SCHEMA =
  "OR_BULLISH_RECLAIM_DESCRIPTIVE_PANEL_V1" as const;

export const OR_RECLAIM_DESCRIPTIVE_PANEL_FLAG = "orReclaimDescriptivePanelEnabled" as const;

export const RECLAIM_PANEL_FORBIDDEN_TOKENS = [
  "BUY",
  "LONG",
  "ENTRY",
  "SL",
  "TP",
  "RR",
  "SIGNAL",
  "WATCH",
  "IMPORTANT",
] as const;

export type ReclaimPanelStatus = "ACTIVE" | "INACTIVE" | "INSUFFICIENT_DATA";

export interface ReclaimChartMarkerResearch {
  rIndex: number;
  gIndex: number;
  rTimeSec: number;
  gTimeSec: number;
  rHigh: number;
  gClose: number;
}

/** Historical CLOSE_RECLAIM detections for 4H chart audit dots (no outcome classification). */
export type ReclaimHistoricalMarkerType = "RECLAIM_HISTORICAL";

export interface ReclaimHistoricalChartMarker {
  type: ReclaimHistoricalMarkerType;
  gIndex: number;
  gTimeSec: number;
  tooltip: "Bullish Reclaim — historical detection";
}

export const RECLAIM_HISTORICAL_DOT_COLOR = "#e8b84a";

/**
 * All frozen CLOSE_RECLAIM G bars in range (runtime derive, no persistence).
 * Uses includeDemandContext:false for performance on ~300 bars.
 */
export function buildHistoricalReclaimChartMarkers(
  symbol: OpportunityRadarSymbol,
  candles4h: readonly Candle[],
  panelEnabled: boolean
): ReclaimHistoricalChartMarker[] {
  if (!panelEnabled || !candles4h.length) {
    return [];
  }
  return filterCloseReclaimOnly(
    detectBullishReclaimCandidates({
      symbol,
      candles: candles4h,
      includeDemandContext: false,
    })
  ).map((c) => ({
    type: "RECLAIM_HISTORICAL" as const,
    gIndex: c.gIndex,
    gTimeSec: Math.floor(candles4h[c.gIndex]!.time / 1000),
    tooltip: "Bullish Reclaim — historical detection" as const,
  }));
}

export interface BullishReclaimDescriptivePanelModel {
  schemaVersion: typeof OR_BULLISH_RECLAIM_DESCRIPTIVE_PANEL_SCHEMA;
  productionImplementationAllowed: false;
  panelEnabled: boolean;
  symbol: OpportunityRadarSymbol;
  status: ReclaimPanelStatus;
  tierId: ReclaimFilterTierId | null;
  tierLabel: string | null;
  headline: string | null;
  bullets: string[];
  disclaimer: string;
  candidateId: string | null;
  metrics: {
    declineATR: number | null;
    distanceToMslSwingLowATR: number | null;
    distanceToStructuralLowATR: number | null;
    rangePositionInWindow: number | null;
    bodyATR: number | null;
    rHigh: number | null;
    gClose: number | null;
  };
  chartMarkers: ReclaimChartMarkerResearch | null;
  policyNotes: string[];
}

function tierLabel(tierId: ReclaimFilterTierId | null): string | null {
  if (!tierId) {
    return null;
  }
  return PHASE12_FILTER_TIERS.find((t) => t.tierId === tierId)?.label ?? tierId;
}

export function assertNoForbiddenReclaimPanelCopy(lines: readonly string[]): void {
  const blob = lines.join(" ").toUpperCase();
  for (const token of RECLAIM_PANEL_FORBIDDEN_TOKENS) {
    if (new RegExp(`\\b${token}\\b`).test(blob)) {
      throw new Error(`Forbidden reclaim panel token: ${token}`);
    }
  }
}

export function buildBullishReclaimDescriptivePanelModel(input: {
  symbol: OpportunityRadarSymbol;
  candles4h: readonly Candle[];
  panelEnabled: boolean;
}): BullishReclaimDescriptivePanelModel {
  const policyNotes = [
    "Descriptive research panel only — not an alert or trade directive.",
    "Demand proximity is not used as a positive filter (Phase 12 negative control).",
    "Filtered tiers are not validated as superior outcome filters on extended history.",
  ];
  const disclaimer =
    "DESCRIBES price action only. Manual review required. Not a trading recommendation or automated alert.";

  if (!input.candles4h.length) {
    return {
      schemaVersion: OR_BULLISH_RECLAIM_DESCRIPTIVE_PANEL_SCHEMA,
      productionImplementationAllowed: false,
      panelEnabled: input.panelEnabled,
      symbol: input.symbol,
      status: "INSUFFICIENT_DATA",
      tierId: null,
      tierLabel: null,
      headline: null,
      bullets: ["4H candles unavailable."],
      disclaimer,
      candidateId: null,
      metrics: {
        declineATR: null,
        distanceToMslSwingLowATR: null,
        distanceToStructuralLowATR: null,
        rangePositionInWindow: null,
        bodyATR: null,
        rHigh: null,
        gClose: null,
      },
      chartMarkers: null,
      policyNotes,
    };
  }

  if (!input.panelEnabled) {
    return {
      schemaVersion: OR_BULLISH_RECLAIM_DESCRIPTIVE_PANEL_SCHEMA,
      productionImplementationAllowed: false,
      panelEnabled: false,
      symbol: input.symbol,
      status: "INACTIVE",
      tierId: null,
      tierLabel: null,
      headline: null,
      bullets: ["Enable “4H Bullish Reclaim (research)” in the toolbar to view this panel."],
      disclaimer,
      candidateId: null,
      metrics: {
        declineATR: null,
        distanceToMslSwingLowATR: null,
        distanceToStructuralLowATR: null,
        rangePositionInWindow: null,
        bodyATR: null,
        rHigh: null,
        gClose: null,
      },
      chartMarkers: null,
      policyNotes,
    };
  }

  const live = detectReclaimOnEvaluationBar(input.symbol, input.candles4h);
  if (!live) {
    return {
      schemaVersion: OR_BULLISH_RECLAIM_DESCRIPTIVE_PANEL_SCHEMA,
      productionImplementationAllowed: false,
      panelEnabled: true,
      symbol: input.symbol,
      status: "INACTIVE",
      tierId: null,
      tierLabel: null,
      headline: null,
      bullets: [
        "Latest closed 4H bar is not an adjacent CLOSE_RECLAIM pattern (bearish R → bullish G, G.close > R.high).",
      ],
      disclaimer,
      candidateId: null,
      metrics: {
        declineATR: null,
        distanceToMslSwingLowATR: null,
        distanceToStructuralLowATR: null,
        rangePositionInWindow: null,
        bodyATR: null,
        rHigh: null,
        gClose: null,
      },
      chartMarkers: null,
      policyNotes,
    };
  }

  const tierId = highestMatchedTier(live);
  const bullets: string[] = [
    `Pattern: bearish candle then bullish candle; close reclaimed prior high (CLOSE_RECLAIM).`,
    `Tier stack: ${tierLabel(tierId) ?? "T0 only"}.`,
    reclaimHasDipContext(live)
      ? "Recent decline context present (8/12-bar dip model)."
      : "No 8/12-bar dip context on decline model.",
    reclaimNearMeaningfulLow(live)
      ? "Near MSL and/or D1.0_12 structural low (≤1 ATR)."
      : "Not within 1 ATR of last MSL or structural low.",
  ];
  if (live.rangePositionInWindow != null) {
    bullets.push(`Range position (80-bar window): ${(live.rangePositionInWindow * 100).toFixed(0)}%.`);
  }

  const headline = buildDescriptiveHeadline(tierId);
  assertNoForbiddenReclaimPanelCopy([headline ?? "", ...bullets, disclaimer]);

  const R = input.candles4h[live.rIndex]!;
  const G = input.candles4h[live.gIndex]!;

  return {
    schemaVersion: OR_BULLISH_RECLAIM_DESCRIPTIVE_PANEL_SCHEMA,
    productionImplementationAllowed: false,
    panelEnabled: true,
    symbol: input.symbol,
    status: "ACTIVE",
    tierId,
    tierLabel: tierLabel(tierId),
    headline,
    bullets,
    disclaimer,
    candidateId: live.candidateId,
    metrics: {
      declineATR: live.dip.declineATR,
      distanceToMslSwingLowATR: live.dip.distanceToMslSwingLowATR,
      distanceToStructuralLowATR: live.dip.distanceToStructuralLowATR,
      rangePositionInWindow: live.rangePositionInWindow,
      bodyATR: live.candleMetrics.bodyATR,
      rHigh: R.high,
      gClose: G.close,
    },
    chartMarkers: {
      rIndex: live.rIndex,
      gIndex: live.gIndex,
      rTimeSec: Math.floor(R.time / 1000),
      gTimeSec: Math.floor(G.time / 1000),
      rHigh: R.high,
      gClose: G.close,
    },
    policyNotes,
  };
}

export function buildReclaimLongReviewSupplementLine(
  model: BullishReclaimDescriptivePanelModel
): string | null {
  if (!model.panelEnabled || model.status !== "ACTIVE" || !model.headline) {
    return null;
  }
  return model.headline;
}
