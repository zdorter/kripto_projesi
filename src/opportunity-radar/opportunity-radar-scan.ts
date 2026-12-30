import type { OhlcvProvider } from "../providers/ohlcv";
import type { Candle } from "../wave/types";
import { OPPORTUNITY_RADAR_SYMBOLS } from "./opportunity-radar-config";
import {
  evaluateOpportunityCandidatesFromCandles,
  fetchOpportunityRadarCandles,
  pickStoredRecordForOverview,
} from "./opportunity-radar-evaluator";
import { primaryOpportunityForDisplay } from "./opportunity-radar-htf-structure";
import { buildStructuralSnapshotFromCandles } from "./opportunity-radar-structure";
import {
  activeRecordForChain,
  attachChainMetadata,
  isLifecycleSeverityDowngrade,
  nextChainSequence,
  opportunityChainIdForPattern,
  shouldExpireOpportunityRecord,
} from "./opportunity-radar-lifecycle";
import { buildSymbolOverviewRow } from "./opportunity-radar-mtf-overview";
import type { OpportunityRadarOverviewModel } from "./opportunity-radar-mtf-overview-types";
import type { OpportunityRadarSymbol, OpportunityRecord } from "./opportunity-radar-types";
import type { OpportunityHistoryStore } from "./opportunity-radar-store";
import { ingestOpportunityIfNew } from "./opportunity-radar-store";

export interface UniverseScanResult {
  overview: OpportunityRadarOverviewModel;
  skippedDuplicates: number;
  candlesBySymbol: Map<OpportunityRadarSymbol, Record<"4H" | "1H" | "15M" | "5M", Candle[]>>;
}

export function ingestOpportunityWithLifecycle(
  store: OpportunityHistoryStore,
  record: OpportunityRecord
): { accepted: boolean; duplicate: boolean; downgradeSuppressed: boolean } {
  const chainId = opportunityChainIdForPattern(record.symbol, record.patternId);
  const active = activeRecordForChain(store.list(), chainId);
  if (active && isLifecycleSeverityDowngrade(active, record)) {
    return { accepted: false, duplicate: false, downgradeSuppressed: true };
  }
  const seq = nextChainSequence(store.list(), chainId);
  const withMeta = attachChainMetadata(record, seq);
  const ing = ingestOpportunityIfNew(store, withMeta);
  if (ing.accepted) {
    store.markChainExpiredExcept(chainId, withMeta.id);
  }
  return { ...ing, downgradeSuppressed: false };
}

export interface SymbolOverviewScanResult {
  row: ReturnType<typeof buildSymbolOverviewRow>;
  candles: Record<"4H" | "1H" | "15M" | "5M", Candle[]> | null;
  skippedDuplicates: number;
  fetchOk: boolean;
}

/** Fetch candles + structural snapshot; opportunity ingest is best-effort and must not drop trends. */
export async function scanSymbolOverviewRow(
  provider: OhlcvProvider,
  store: OpportunityHistoryStore,
  symbol: OpportunityRadarSymbol,
  scannedAt: string
): Promise<SymbolOverviewScanResult> {
  let byTf: Record<"4H" | "1H" | "15M" | "5M", Candle[]>;
  try {
    byTf = await fetchOpportunityRadarCandles(provider, symbol);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      candles: null,
      skippedDuplicates: 0,
      fetchOk: false,
      row: buildSymbolOverviewRow({
        symbol,
        scanStatus: "DATA_ERROR",
        scanError: msg,
        structuralSnapshot: null,
        liveDetectedRecord: null,
        latestStoredRecord: store.lastActiveForSymbol(symbol),
      }),
    };
  }

  const snap = buildStructuralSnapshotFromCandles(byTf, symbol);
  let skippedDuplicates = 0;
  let displayLive = null as ReturnType<typeof primaryOpportunityForDisplay>;

  try {
    const prev = store.lastForSymbol(symbol);
    const liveCandidates = evaluateOpportunityCandidatesFromCandles(symbol, byTf, {
      previousMarketContext4h: prev?.alertSnapshot.timeframes["4H"].trendContext ?? null,
      nowUtc: scannedAt,
      htfChainRecords: store.list().filter((r) => r.symbol === symbol),
    });

    store.expireRecordsMatching(
      (r) => r.symbol === symbol && shouldExpireOpportunityRecord(r, snap)
    );

    for (const candidate of liveCandidates) {
      const ing = ingestOpportunityWithLifecycle(store, candidate);
      if (ing.duplicate) {
        skippedDuplicates += 1;
      }
    }

    displayLive = primaryOpportunityForDisplay(liveCandidates);
  } catch {
    /* Structural overview must still reflect MSL snapshot when opportunity eval fails. */
  }

  const latestStored = pickStoredRecordForOverview(store, symbol, displayLive);
  return {
    candles: byTf,
    skippedDuplicates,
    fetchOk: true,
    row: buildSymbolOverviewRow({
      symbol,
      scanStatus: "OK",
      structuralSnapshot: snap,
      liveDetectedRecord: displayLive,
      latestStoredRecord: latestStored,
    }),
  };
}

export async function scanOpportunityRadarOverview(
  provider: OhlcvProvider,
  store: OpportunityHistoryStore,
  nowUtc?: string
): Promise<UniverseScanResult> {
  const scannedAt = nowUtc ?? new Date().toISOString();
  let skippedDuplicates = 0;
  let okCount = 0;
  let errCount = 0;
  const candlesBySymbol = new Map<
    OpportunityRadarSymbol,
    Record<"4H" | "1H" | "15M" | "5M", Candle[]>
  >();
  const rows = [];

  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const result = await scanSymbolOverviewRow(provider, store, symbol, scannedAt);
    rows.push(result.row);
    skippedDuplicates += result.skippedDuplicates;
    if (result.fetchOk && result.candles) {
      candlesBySymbol.set(symbol, result.candles);
      okCount += 1;
    } else {
      errCount += 1;
    }
  }

  const dataStatus =
    errCount === 0
      ? `OK · ${okCount}/${OPPORTUNITY_RADAR_SYMBOLS.length} symbols evaluated`
      : `Partial · ${okCount} OK, ${errCount} errors`;

  return {
    overview: {
      lastScanUtc: scannedAt,
      dataStatus,
      rows,
    },
    skippedDuplicates,
    candlesBySymbol,
  };
}
