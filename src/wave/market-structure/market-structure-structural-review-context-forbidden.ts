const FORBIDDEN_KEYS_LOWER = new Set([
  "score",
  "signal",
  "probability",
  "prediction",
  "traderecommendation",
  "entry",
  "takeprofit",
  "stoploss",
  "expectancy",
  "profitability",
  "strategy",
  "edge",
  "confidence",
  "tradeready",
  "tradetrigger",
  "execute",
  "execution",
  "guaranteed",
  "profit",
  "profitable",
  "win",
  "entryorder",
]);

export function assertNoForbiddenStructuralReviewContextKeys(payload: unknown): void {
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
      throw new Error(`forbidden structural review context key: ${path ? `${path}.` : ""}${key}`);
    }
    walk(child, path ? `${path}.${key}` : key);
  }
}

export function assertNoForbiddenStructuralReviewContextTokens(json: string): void {
  const forbidden = [
    '"BUY"',
    '"SELL"',
    '"LONG"',
    '"SHORT"',
    '"SIGNAL"',
    '"TRADE_READY"',
    '"TRADE_TRIGGER"',
    '"EXECUTE"',
    '"EXECUTION"',
    '"ENTRY"',
    '"ENTRY_ORDER"',
    '"TAKE_PROFIT"',
    '"STOP_LOSS"',
    '"GUARANTEED"',
    '"PROFITABLE"',
    '"PREDICTION"',
    '"PROBABILITY"',
    "Long aç",
    "Short aç",
    "işleme gir",
  ];
  for (const token of forbidden) {
    if (json.includes(token)) {
      throw new Error(`forbidden token in structural review context: ${token}`);
    }
  }
}
