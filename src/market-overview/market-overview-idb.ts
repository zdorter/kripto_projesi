import type { DailyMetricPoint, MarketMetricId } from "./market-overview-types";

export const MARKET_OVERVIEW_IDB_NAME = "market-overview-db";
export const MARKET_OVERVIEW_IDB_STORE = "series";
export const MARKET_OVERVIEW_CACHE_KEY = "market-overview-cache-v1";
export const MARKET_OVERVIEW_STALE_MS = 15 * 60 * 1000;

export interface MarketOverviewCacheRecord {
  fetchedAtUtc: string;
  bundleJson: string;
  historyByMetric: Partial<Record<MarketMetricId | "stablecoin_supply", DailyMetricPoint[]>>;
}

let idbOpenPromise: Promise<IDBDatabase> | null = null;

function openMarketOverviewIdb(): Promise<IDBDatabase> {
  if (idbOpenPromise) {
    return idbOpenPromise;
  }
  idbOpenPromise = new Promise((resolve, reject) => {
    if (typeof globalThis.indexedDB === "undefined") {
      reject(new Error("IndexedDB not available"));
      return;
    }
    const req = indexedDB.open(MARKET_OVERVIEW_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(MARKET_OVERVIEW_IDB_STORE)) {
        req.result.createObjectStore(MARKET_OVERVIEW_IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return idbOpenPromise;
}

export async function loadMarketOverviewCache(): Promise<MarketOverviewCacheRecord | null> {
  try {
    const db = await openMarketOverviewIdb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(MARKET_OVERVIEW_IDB_STORE, "readonly");
      const req = tx.objectStore(MARKET_OVERVIEW_IDB_STORE).get(MARKET_OVERVIEW_CACHE_KEY);
      req.onsuccess = () => {
        const val = req.result;
        resolve(val && typeof val === "object" ? (val as MarketOverviewCacheRecord) : null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveMarketOverviewCache(record: MarketOverviewCacheRecord): Promise<void> {
  const db = await openMarketOverviewIdb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MARKET_OVERVIEW_IDB_STORE, "readwrite");
    tx.objectStore(MARKET_OVERVIEW_IDB_STORE).put(record, MARKET_OVERVIEW_CACHE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function appendDailyPoint(
  history: DailyMetricPoint[],
  date: string,
  value: number,
  maxPoints = 400
): DailyMetricPoint[] {
  const next = history.filter((p) => p.date !== date);
  next.push({ date, value });
  next.sort((a, b) => a.date.localeCompare(b.date));
  if (next.length > maxPoints) {
    return next.slice(next.length - maxPoints);
  }
  return next;
}

export function percentChangeOverDays(
  history: DailyMetricPoint[],
  currentValue: number,
  days: number
): number | null {
  if (history.length === 0) {
    return null;
  }
  const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));
  const idx = sorted.length - 1 - days;
  if (idx < 0) {
    return null;
  }
  const prior = sorted[idx]!.value;
  if (prior === 0) {
    return null;
  }
  return ((currentValue - prior) / prior) * 100;
}

export function isCacheStale(fetchedAtUtc: string, nowMs = Date.now()): boolean {
  const t = Date.parse(fetchedAtUtc);
  if (Number.isNaN(t)) {
    return true;
  }
  return nowMs - t > MARKET_OVERVIEW_STALE_MS;
}
