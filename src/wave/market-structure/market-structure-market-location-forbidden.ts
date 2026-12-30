export function assertNoForbiddenMarketLocationKeys(payload: unknown): void {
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
  const forbidden = new Set([
    "score",
    "signal",
    "probability",
    "prediction",
    "strategy",
    "entry",
    "sl",
    "tp",
    "expectancy",
    "profitability",
    "traderecommendation",
    "confirmation",
  ]);
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (forbidden.has(key.toLowerCase())) {
      throw new Error(`forbidden market location key: ${path ? `${path}.` : ""}${key}`);
    }
    walk(child, path ? `${path}.${key}` : key);
  }
}

export function assertNoForbiddenMarketLocationTokens(json: string): void {
  const forbidden = [
    '"BUY"',
    '"SELL"',
    '"LONG"',
    '"SHORT"',
    '"ENTRY"',
    '"TRADE_SIGNAL"',
    '"probability"',
    '"stopLoss"',
    '"takeProfit"',
    '"prediction"',
    '"recommendation"',
    '"score"',
    "Long opportunity",
    "Short opportunity",
    "buy zone",
    "sell zone",
    "Long için",
  ];
  for (const token of forbidden) {
    if (json.includes(token)) {
      throw new Error(`forbidden token in market location: ${token}`);
    }
  }
}
