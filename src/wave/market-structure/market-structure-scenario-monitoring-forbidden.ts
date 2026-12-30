const FORBIDDEN_KEYS_LOWER = [
  "score",
  "signal",
  "probability",
  "prediction",
  "traderecommendation",
  "entry",
  "sl",
  "tp",
  "expectancy",
  "edge",
  "stoploss",
  "takeprofit",
  "setup",
  "telegram",
  "alert",
  "rr",
  "riskreward",
  "long",
  "short",
  "win",
  "loss",
  "profit",
  "profitability",
] as const;

export function assertNoForbiddenScenarioMonitoringKeys(payload: unknown): void {
  walk(payload, "", new Set<string>());
}

function walk(value: unknown, path: string, seen: Set<string>): void {
  if (value === null || typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      walk(value[i], `${path}[${i}]`, seen);
    }
    return;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const keyLower = key.toLowerCase();
    if (FORBIDDEN_KEYS_LOWER.includes(keyLower as (typeof FORBIDDEN_KEYS_LOWER)[number])) {
      throw new Error(`forbidden scenario monitoring key: ${path ? `${path}.` : ""}${key}`);
    }
    if (!seen.has(keyLower)) {
      seen.add(keyLower);
    }
    walk(child, path ? `${path}.${key}` : key, seen);
  }
}

export function assertNoForbiddenScenarioMonitoringTokens(json: string): void {
  const forbidden = [
    '"BUY"',
    '"SELL"',
    '"LONG"',
    '"SHORT"',
    '"ENTRY_SIGNAL"',
    '"EXIT_SIGNAL"',
    '"TRADE_SIGNAL"',
    '"SETUP_DETECTED"',
    '"TELEGRAM"',
    '"probability"',
    '"confidence"',
    '"expectancy"',
    '"stopLoss"',
    '"takeProfit"',
    '"prediction"',
    '"recommendation"',
    '"score"',
  ];
  for (const token of forbidden) {
    if (json.includes(token)) {
      throw new Error(`forbidden token in scenario monitoring: ${token}`);
    }
  }
}
