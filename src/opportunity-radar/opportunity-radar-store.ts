import type { OpportunityRecord } from "./opportunity-radar-types";
import { applyEmittedFingerprint, shouldEmitOpportunityAlert } from "./opportunity-radar-deduplication";

export interface OpportunityHistoryStore {
  list(): readonly OpportunityRecord[];
  append(record: OpportunityRecord): void;
  lastForSymbol(symbol: string): OpportunityRecord | null;
  lastActiveForSymbol(symbol: string): OpportunityRecord | null;
  recordsForChain(chainId: string): readonly OpportunityRecord[];
  markChainExpiredExcept(chainId: string, keepRecordId: string): void;
  expireRecordsMatching(predicate: (r: OpportunityRecord) => boolean): number;
  lastFingerprintBySymbolPattern(): ReadonlyMap<string, string>;
}

export function createInMemoryOpportunityHistoryStore(): OpportunityHistoryStore {
  const records: OpportunityRecord[] = [];
  const fingerprints = new Map<string, string>();

  return {
    list() {
      return [...records];
    },
    append(record) {
      const copy = structuredClone(record) as OpportunityRecord;
      records.push(copy);
      applyEmittedFingerprint(copy, fingerprints);
    },
    lastForSymbol(symbol) {
      for (let i = records.length - 1; i >= 0; i--) {
        if (records[i]!.symbol === symbol) {
          return records[i]!;
        }
      }
      return null;
    },
    lastActiveForSymbol(symbol) {
      for (let i = records.length - 1; i >= 0; i--) {
        const r = records[i]!;
        if (r.symbol === symbol && (r.lifecyclePhase ?? "ACTIVE") === "ACTIVE") {
          return r;
        }
      }
      return null;
    },
    recordsForChain(chainId) {
      return records.filter((r) => r.chainId === chainId);
    },
    markChainExpiredExcept(chainId, keepRecordId) {
      for (const r of records) {
        if (r.chainId === chainId && r.id !== keepRecordId && (r.lifecyclePhase ?? "ACTIVE") === "ACTIVE") {
          r.lifecyclePhase = "EXPIRED";
        }
      }
    },
    expireRecordsMatching(predicate) {
      let n = 0;
      for (const r of records) {
        if ((r.lifecyclePhase ?? "ACTIVE") === "ACTIVE" && predicate(r)) {
          r.lifecyclePhase = "EXPIRED";
          n += 1;
        }
      }
      return n;
    },
    lastFingerprintBySymbolPattern() {
      return new Map(fingerprints);
    },
  };
}

export function ingestOpportunityIfNew(
  store: OpportunityHistoryStore,
  record: OpportunityRecord
): { accepted: boolean; duplicate: boolean } {
  const fps = store.lastFingerprintBySymbolPattern();
  if (!shouldEmitOpportunityAlert(record, fps)) {
    return { accepted: false, duplicate: true };
  }
  store.append(record);
  return { accepted: true, duplicate: false };
}
