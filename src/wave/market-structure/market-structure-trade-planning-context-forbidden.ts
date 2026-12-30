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

export function assertNoForbiddenTradePlanningContextKeys(payload: unknown): void {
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
      throw new Error(`forbidden trade planning context key: ${path ? `${path}.` : ""}${key}`);
    }
    walk(child, path ? `${path}.${key}` : key);
  }
}

export function assertNoForbiddenTradePlanningContextTokens(json: string): void {
  const forbidden = [
    '"BUY"',
    '"SELL"',
    '"LONG"',
    '"SHORT"',
    '"TRADE_READY"',
    '"TRADE_TRIGGER"',
    '"EXECUTE"',
    '"EXECUTION"',
    '"GUARANTEED"',
    '"PROFITABLE"',
    '"PREDICTION"',
    '"PROBABILITY"',
    '"SIGNAL"',
    '"TAKE_PROFIT"',
    '"ENTRY_ORDER"',
    '"stopLoss"',
    '"takeProfit"',
    "Long opportunity",
    "Short opportunity",
    "trade trigger",
    "ready to trade",
  ];
  for (const token of forbidden) {
    if (json.includes(token)) {
      throw new Error(`forbidden token in trade planning context: ${token}`);
    }
  }
}
