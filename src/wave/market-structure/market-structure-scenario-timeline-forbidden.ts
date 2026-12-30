export function assertNoForbiddenScenarioTimelineKeys(payload: unknown): void {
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
    const keyLower = key.toLowerCase();
    if (forbidden.has(keyLower)) {
      throw new Error(`forbidden scenario timeline key: ${path ? `${path}.` : ""}${key}`);
    }
    walk(child, path ? `${path}.${key}` : key);
  }
}

export function assertNoForbiddenScenarioTimelineTokens(json: string): void {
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
    '"signal"',
    "Long opportunity",
    "Short opportunity",
    "price will rise",
  ];
  for (const token of forbidden) {
    if (json.includes(token)) {
      throw new Error(`forbidden token in scenario timeline: ${token}`);
    }
  }
}
