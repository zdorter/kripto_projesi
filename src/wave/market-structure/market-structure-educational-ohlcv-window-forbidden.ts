const FORBIDDEN_KEYS_LOWER = new Set([
  "signal",
  "traderecommendation",
  "entry",
  "takeprofit",
  "stoploss",
  "tradeready",
  "tradetrigger",
  "execute",
  "execution",
  "prediction",
  "probability",
]);

export function assertNoForbiddenEducationalOhlcvWindowKeys(payload: unknown): void {
  walk(payload, "");
}

function walk(value: unknown, path: string): void {
  if (value === null || typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      walk(value[i], `${path}[${i}]`);
    }
    return;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const keyLower = key.toLowerCase();
    if (FORBIDDEN_KEYS_LOWER.has(keyLower)) {
      throw new Error(`forbidden educational ohlcv window key: ${path ? `${path}.` : ""}${key}`);
    }
    walk(child, path ? `${path}.${key}` : key);
  }
}

export function assertNoForbiddenEducationalOhlcvWindowTokens(json: string): void {
  const forbidden = [
    '"BUY"',
    '"SELL"',
    '"LONG"',
    '"SHORT"',
    '"TRADE_SIGNAL"',
    '"ENTRY_SIGNAL"',
    '"TAKE_PROFIT"',
    '"STOP_LOSS"',
  ];
  for (const token of forbidden) {
    if (json.includes(token)) {
      throw new Error(`forbidden educational ohlcv window token: ${token}`);
    }
  }
}
