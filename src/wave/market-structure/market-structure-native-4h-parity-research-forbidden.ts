const FORBIDDEN_KEYS_LOWER = new Set([
  "traderecommendation",
  "entryorder",
  "takeprofit",
  "stoploss",
  "tradeready",
  "tradetrigger",
  "probability",
  "signalstrength",
  "tradingscore",
]);

export function assertNoForbiddenNative4hParityResearchKeys(payload: unknown): void {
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
    if (FORBIDDEN_KEYS_LOWER.has(key.toLowerCase())) {
      throw new Error(`forbidden native 4h parity research key: ${path ? `${path}.` : ""}${key}`);
    }
    walk(child, path ? `${path}.${key}` : key);
  }
}

/** Avoid bare SL/HTF false positives — only explicit trade tokens. */
export function assertNoForbiddenNative4hParityResearchTokens(json: string): void {
  const forbidden = [
    '"BUY"',
    '"SELL"',
    '"LONG"',
    '"SHORT"',
    '"TRADE_SIGNAL"',
    '"TRADE_READY"',
    '"TRADE_TRIGGER"',
    '"TAKE_PROFIT"',
    '"STOP_LOSS"',
    '"PREDICTION"',
  ];
  for (const token of forbidden) {
    if (json.includes(token)) {
      throw new Error(`forbidden native 4h parity research token: ${token}`);
    }
  }
}
