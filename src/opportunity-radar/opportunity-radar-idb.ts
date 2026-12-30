import type { OpportunityRecord } from "./opportunity-radar-types";

export const OPPORTUNITY_RADAR_IDB_NAME = "opportunity-radar-db";
export const OPPORTUNITY_RADAR_IDB_STORE = "history";
export const OPPORTUNITY_RADAR_IDB_KEY = "opportunity-history-v1";

let idbOpenPromise: Promise<IDBDatabase> | null = null;

function openIdb(): Promise<IDBDatabase> {
  if (idbOpenPromise) {
    return idbOpenPromise;
  }
  idbOpenPromise = new Promise((resolve, reject) => {
    if (typeof globalThis.indexedDB === "undefined") {
      reject(new Error("IndexedDB not available"));
      return;
    }
    const req = indexedDB.open(OPPORTUNITY_RADAR_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(OPPORTUNITY_RADAR_IDB_STORE)) {
        req.result.createObjectStore(OPPORTUNITY_RADAR_IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return idbOpenPromise;
}

export async function loadOpportunityHistoryFromIdb(): Promise<OpportunityRecord[]> {
  try {
    const db = await openIdb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(OPPORTUNITY_RADAR_IDB_STORE, "readonly");
      const req = tx.objectStore(OPPORTUNITY_RADAR_IDB_STORE).get(OPPORTUNITY_RADAR_IDB_KEY);
      req.onsuccess = () => {
        const val = req.result;
        resolve(Array.isArray(val) ? (val as OpportunityRecord[]) : []);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveOpportunityHistoryToIdb(
  records: readonly OpportunityRecord[]
): Promise<void> {
  const db = await openIdb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(OPPORTUNITY_RADAR_IDB_STORE, "readwrite");
    tx.objectStore(OPPORTUNITY_RADAR_IDB_STORE).put([...records], OPPORTUNITY_RADAR_IDB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
