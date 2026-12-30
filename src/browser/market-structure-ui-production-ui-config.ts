import type { Candle } from "../wave/types";

/** Matches `market-structure-ui-app.ts` production path. */
export const PRODUCTION_BINANCE_1H_LIMIT = 500;

export const PRODUCTION_UI_SWING_CONFIG = {
  leftBars: 2,
  rightBars: 2,
  atrPeriod: 14,
  minAtrMultiplier: 0.3,
} as const;

export function assertProductionCandleWindowLength(len: number): void {
  if (len < PRODUCTION_BINANCE_1H_LIMIT - 1 || len > PRODUCTION_BINANCE_1H_LIMIT) {
    throw new Error(
      `Expected ~${PRODUCTION_BINANCE_1H_LIMIT}×1H candles (499–500 closed window), got ${len}`
    );
  }
}

/** Diagnostic dataset id (browser + Node safe — not the frozen research checksum). */
export function fingerprintCandles(candles: readonly Candle[]): string {
  if (!candles.length) {
    return "empty";
  }
  const first = candles[0]!;
  const last = candles[candles.length - 1]!;
  const payload = `${candles.length}|${first.time}|${first.close}|${last.time}|${last.close}`;
  let h = 0xcbf29ce484222325n;
  for (let i = 0; i < payload.length; i++) {
    h ^= BigInt(payload.charCodeAt(i));
    h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, "0");
}
