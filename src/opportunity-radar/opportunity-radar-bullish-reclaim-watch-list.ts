/**
 * Phase 19 — 4H Bullish Reclaim watch list (descriptive manual review; not alerts).
 * Reuses detectBullishReclaimCandidates + filterCloseReclaimOnly (unchanged detector).
 */
import type { Candle } from "../wave/types";
import { OPPORTUNITY_RADAR_SYMBOLS } from "./opportunity-radar-config";
import type { OpportunityRadarSymbol } from "./opportunity-radar-types";
import {
  detectBullishReclaimCandidates,
  filterCloseReclaimOnly,
  type BullishReclaimCandidate,
} from "./opportunity-radar-bullish-reclaim-research";
import {
  formatOpportunityDateLocal,
  formatOpportunityTimeLocal,
} from "./opportunity-radar-display-format";

export const OR_BULLISH_RECLAIM_WATCH_LIST_SCHEMA = "OR_BULLISH_RECLAIM_WATCH_LIST_V1" as const;

/** Active watch-list timeframes (future: add "1H"). */
export type BullishReclaimWatchTimeframeId = "4H";

export interface BullishReclaimWatchListRow {
  symbol: OpportunityRadarSymbol;
  timeframeId: BullishReclaimWatchTimeframeId;
  gIndex: number;
  reclaimTimeMs: number;
  reclaimPrice: number;
  reclaimDateLocal: string;
  reclaimTimeLocal: string;
}

export interface BullishReclaim4hWatchListModel {
  schemaVersion: typeof OR_BULLISH_RECLAIM_WATCH_LIST_SCHEMA;
  productionImplementationAllowed: false;
  panelEnabled: boolean;
  timeframeId: BullishReclaimWatchTimeframeId;
  rows: readonly BullishReclaimWatchListRow[];
  emptyMessage: string;
  disclaimer: string;
}

export function formatReclaimBarLocalParts(timeMs: number): {
  reclaimDateLocal: string;
  reclaimTimeLocal: string;
} {
  return {
    reclaimDateLocal: formatOpportunityDateLocal(timeMs),
    reclaimTimeLocal: formatOpportunityTimeLocal(timeMs),
  };
}

export function coinDisplayLabelFromSymbol(symbol: OpportunityRadarSymbol): string {
  return symbol.replace(/USDT$/, "");
}

export function selectLatestCloseReclaimCandidate(
  candidates: readonly BullishReclaimCandidate[]
): BullishReclaimCandidate | null {
  if (!candidates.length) {
    return null;
  }
  return candidates.reduce((best, c) => (c.gIndex > best.gIndex ? c : best));
}

export function buildBullishReclaim4hWatchList(
  candles4hBySymbol: Partial<Record<OpportunityRadarSymbol, readonly Candle[]>>,
  panelEnabled: boolean
): BullishReclaim4hWatchListModel {
  const emptyMessage = "No 4H Bullish Reclaim detected in the loaded data.";
  const disclaimer =
    "Manual inspection aid only — a reclaim was detected in loaded 4H history; not a trade instruction.";

  if (!panelEnabled) {
    return {
      schemaVersion: OR_BULLISH_RECLAIM_WATCH_LIST_SCHEMA,
      productionImplementationAllowed: false,
      panelEnabled: false,
      timeframeId: "4H",
      rows: [],
      emptyMessage,
      disclaimer,
    };
  }

  const rows: BullishReclaimWatchListRow[] = [];

  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const candles4h = candles4hBySymbol[symbol];
    if (!candles4h?.length) {
      continue;
    }
    const close = filterCloseReclaimOnly(
      detectBullishReclaimCandidates({
        symbol,
        candles: candles4h,
        includeDemandContext: false,
      })
    );
    const latest = selectLatestCloseReclaimCandidate(close);
    if (!latest) {
      continue;
    }
    const G = candles4h[latest.gIndex];
    if (!G) {
      continue;
    }
    const { reclaimDateLocal, reclaimTimeLocal } = formatReclaimBarLocalParts(G.time);
    rows.push({
      symbol,
      timeframeId: "4H",
      gIndex: latest.gIndex,
      reclaimTimeMs: G.time,
      reclaimPrice: G.close,
      reclaimDateLocal,
      reclaimTimeLocal,
    });
  }

  rows.sort((a, b) => b.reclaimTimeMs - a.reclaimTimeMs);

  return {
    schemaVersion: OR_BULLISH_RECLAIM_WATCH_LIST_SCHEMA,
    productionImplementationAllowed: false,
    panelEnabled: true,
    timeframeId: "4H",
    rows,
    emptyMessage,
    disclaimer,
  };
}
