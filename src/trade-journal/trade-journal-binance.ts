import type { Candle } from "../wave/types";
import {
  filterClosedKlines,
  mapBinanceKlinesResponse,
  validateOhlcvRequest,
  type FetchFn,
} from "../providers/binance-ohlcv";
import { BINANCE_FUTURES_KLINES_URL } from "../providers/binance-ohlcv";

const ONE_MINUTE_MS = 60_000;
const MAX_LIMIT = 1000;
const DEFAULT_DELAY_MS = 120;

export function buildKlinesUrlWithStart(
  symbol: string,
  interval: string,
  limit: number,
  startTimeMs: number,
  endTimeMs?: number
): string {
  const v = validateOhlcvRequest(symbol, interval, limit);
  const params = new URLSearchParams({
    symbol: v.symbol,
    interval: v.interval,
    limit: String(v.limit),
    startTime: String(Math.floor(startTimeMs)),
  });
  if (endTimeMs != null) {
    params.set("endTime", String(Math.floor(endTimeMs)));
  }
  return `${BINANCE_FUTURES_KLINES_URL}?${params.toString()}`;
}

export async function fetchBinanceFuturesKlinesFrom(
  symbol: string,
  interval: string,
  startTimeMs: number,
  endTimeMs: number,
  options?: { fetchFn?: FetchFn; nowMs?: number; delayMs?: number }
): Promise<Candle[]> {
  const fetchFn = options?.fetchFn ?? globalThis.fetch;
  if (!fetchFn) {
    throw new Error("fetch is not available");
  }
  const all: Candle[] = [];
  let cursor = startTimeMs;
  const delay = options?.delayMs ?? DEFAULT_DELAY_MS;

  while (cursor <= endTimeMs) {
    const url = buildKlinesUrlWithStart(
      symbol,
      interval,
      MAX_LIMIT,
      cursor,
      endTimeMs
    );
    const res = await fetchFn(url);
    if (!res.ok) {
      throw new Error(`Binance klines HTTP ${res.status}`);
    }
    const json = await res.json();
    const parsed = mapBinanceKlinesResponse(json);
    const closed = filterClosedKlines(parsed, options?.nowMs ?? Date.now());
    if (closed.length === 0) {
      break;
    }
    for (const c of closed) {
      if (c.time >= startTimeMs && c.time <= endTimeMs) {
        all.push(c);
      }
    }
    const last = closed[closed.length - 1]!;
    const next = last.time + ONE_MINUTE_MS;
    if (next <= cursor) {
      break;
    }
    cursor = next;
    if (closed.length < MAX_LIMIT) {
      break;
    }
    await new Promise((r) => setTimeout(r, delay));
  }

  const byTime = new Map<number, Candle>();
  for (const c of all) {
    byTime.set(c.time, c);
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}
