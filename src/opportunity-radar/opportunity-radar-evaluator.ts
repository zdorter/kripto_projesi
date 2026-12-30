import type { Candle } from "../wave/types";
import type { OhlcvProvider } from "../providers/ohlcv";
import {
  OPPORTUNITY_RADAR_BINANCE_INTERVAL,
  OPPORTUNITY_RADAR_SYMBOLS,
  opportunityRadarCandleLimitForTimeframe,
} from "./opportunity-radar-config";
import type {
  OpportunityRadarSymbol,
  OpportunityRadarTimeframeId,
  OpportunityRecord,
  OpportunityRadarScanResult,
} from "./opportunity-radar-types";
import { buildStructuralSnapshotFromCandles } from "./opportunity-radar-structure";
import { detectOpportunitiesForSymbol } from "./opportunity-radar-detector";
import {
  detectHtfStructureOpportunities,
  primaryOpportunityForDisplay,
} from "./opportunity-radar-htf-structure";
import {
  activeRecordForChain,
  opportunityChainIdForPattern,
} from "./opportunity-radar-lifecycle";
import {
  createInMemoryOpportunityHistoryStore,
  ingestOpportunityIfNew,
  type OpportunityHistoryStore,
} from "./opportunity-radar-store";
import { assertNoForbiddenOpportunityKeys } from "./opportunity-radar-forbidden";

export type OpportunityCandlesBySymbol = Record<
  OpportunityRadarSymbol,
  Record<OpportunityRadarTimeframeId, Candle[]>
>;

export async function fetchOpportunityRadarCandles(
  provider: OhlcvProvider,
  symbol: OpportunityRadarSymbol
): Promise<Record<OpportunityRadarTimeframeId, Candle[]>> {
  const out = {} as Record<OpportunityRadarTimeframeId, Candle[]>;
  for (const tf of ["4H", "1H", "15M", "5M"] as const) {
    const interval = OPPORTUNITY_RADAR_BINANCE_INTERVAL[tf];
    out[tf] = await provider.getCandles(
      symbol,
      interval,
      opportunityRadarCandleLimitForTimeframe(tf)
    );
  }
  return out;
}

export function evaluateOpportunityCandidatesFromCandles(
  symbol: OpportunityRadarSymbol,
  byTf: Record<OpportunityRadarTimeframeId, readonly Candle[]>,
  options?: {
    previousMarketContext4h?: import("../wave/types").TrendDirection | null;
    nowUtc?: string;
    htfChainRecords?: readonly OpportunityRecord[];
  }
): OpportunityRecord[] {
  const structuralSnapshot = buildStructuralSnapshotFromCandles(byTf, symbol);
  const pullback = detectOpportunitiesForSymbol({
    symbol,
    structuralSnapshot,
    previousMarketContext4h: options?.previousMarketContext4h ?? null,
    nowUtc: options?.nowUtc,
  });
  const htf = detectHtfStructureOpportunities({
    symbol,
    structuralSnapshot,
    candles4h: byTf["4H"],
    htfChainRecords: options?.htfChainRecords ?? [],
    nowUtc: options?.nowUtc,
  });
  const out = [...(pullback ? [pullback] : []), ...htf];
  for (const r of out) {
    assertNoForbiddenOpportunityKeys(r);
  }
  return out;
}

export function evaluateOpportunityFromCandles(
  symbol: OpportunityRadarSymbol,
  byTf: Record<OpportunityRadarTimeframeId, readonly Candle[]>,
  options?: {
    previousMarketContext4h?: import("../wave/types").TrendDirection | null;
    nowUtc?: string;
    htfChainRecords?: readonly OpportunityRecord[];
  }
): OpportunityRecord | null {
  return primaryOpportunityForDisplay(
    evaluateOpportunityCandidatesFromCandles(symbol, byTf, options)
  );
}

export function pickStoredRecordForOverview(
  store: OpportunityHistoryStore,
  symbol: string,
  displayLive: OpportunityRecord | null
): OpportunityRecord | null {
  if (displayLive?.chainId) {
    const chainActive = activeRecordForChain(store.list(), displayLive.chainId);
    if (chainActive) {
      return chainActive;
    }
  }
  for (const r of store.list()) {
    if (r.symbol === symbol && (r.lifecyclePhase ?? "ACTIVE") === "ACTIVE") {
      return r;
    }
  }
  return null;
}

export async function scanOpportunityRadarUniverse(
  provider: OhlcvProvider,
  store: OpportunityHistoryStore = createInMemoryOpportunityHistoryStore()
): Promise<OpportunityRadarScanResult> {
  const opportunities: OpportunityRecord[] = [];
  let skippedDuplicates = 0;

  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const byTf = await fetchOpportunityRadarCandles(provider, symbol);
    const prev = store.lastForSymbol(symbol);
    const candidates = evaluateOpportunityCandidatesFromCandles(symbol, byTf, {
      previousMarketContext4h: prev?.marketContext4h ?? null,
      htfChainRecords: store.list().filter((r) => r.symbol === symbol),
    });
    for (const record of candidates) {
      const ingested = ingestOpportunityIfNew(store, record);
      if (ingested.accepted) {
        opportunities.push(record);
      } else if (ingested.duplicate) {
        skippedDuplicates += 1;
      }
    }
  }

  return {
    opportunities,
    skippedDuplicates,
    scannedSymbols: [...OPPORTUNITY_RADAR_SYMBOLS],
  };
}
