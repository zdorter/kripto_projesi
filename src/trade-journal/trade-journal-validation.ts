import type { TradeSide } from "./trade-journal-types";

export function normalizeSymbol(symbol: string): string {
  return symbol.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function validateSymbol(symbol: string): string {
  const s = normalizeSymbol(symbol);
  if (!/^[A-Z0-9]{2,20}$/.test(s)) {
    throw new Error("Geçersiz sembol (ör. BTCUSDT)");
  }
  return s;
}

export function validateTpSlOrder(
  side: TradeSide,
  entry: number,
  tp: number | null,
  sl: number | null,
  allowDraft: boolean
): void {
  if (tp == null || sl == null) {
    if (allowDraft) {
      return;
    }
    throw new Error("TP ve SL tam kayıt için zorunludur");
  }
  if (entry <= 0 || tp <= 0 || sl <= 0) {
    throw new Error("Fiyatlar pozitif olmalıdır");
  }
  if (side === "LONG") {
    if (!(sl < entry && entry < tp)) {
      throw new Error("LONG için SL < Entry < TP olmalıdır");
    }
  } else {
    if (!(tp < entry && entry < sl)) {
      throw new Error("SHORT için TP < Entry < SL olmalıdır");
    }
  }
}

export function parseDatetimeLocal(dateStr: string, timeStr: string): string {
  const d = dateStr.trim();
  const t = timeStr.trim();
  if (!d || !t) {
    throw new Error("Tarih ve saat zorunludur");
  }
  const isoLocal = `${d}T${t.length === 5 ? `${t}:00` : t}`;
  const ms = Date.parse(isoLocal);
  if (!Number.isFinite(ms)) {
    throw new Error("Geçersiz tarih/saat");
  }
  return new Date(ms).toISOString();
}

export function combineOptionalExit(
  dateStr: string | null,
  timeStr: string | null
): string | null {
  if (!dateStr?.trim()) {
    return null;
  }
  const t = timeStr?.trim() || "00:00";
  return parseDatetimeLocal(dateStr, t);
}
