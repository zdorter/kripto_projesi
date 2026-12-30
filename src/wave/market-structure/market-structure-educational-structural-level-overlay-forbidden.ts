const FORBIDDEN_KEYS_LOWER = new Set([
  "traderecommendation",
  "entryorder",
  "takeprofit",
  "stoploss",
  "tradeready",
  "tradetrigger",
  "probability",
  "signalstrength",
]);

export function assertNoForbiddenEducationalStructuralLevelOverlayKeys(payload: unknown): void {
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
      throw new Error(`forbidden educational structural level overlay key: ${path ? `${path}.` : ""}${key}`);
    }
    walk(child, path ? `${path}.${key}` : key);
  }
}

export function assertNoForbiddenEducationalStructuralLevelOverlayTokens(json: string): void {
  const forbidden = [
    '"BUY"',
    '"SELL"',
    '"LONG"',
    '"SHORT"',
    '"TRADE_SIGNAL"',
    '"ENTRY_ORDER"',
    '"TAKE_PROFIT"',
    '"STOP_LOSS"',
    '"TRADE_READY"',
    '"TRADE_TRIGGER"',
    '"AUTOMATED_TRADE"',
    "BUY ZONE",
    "SELL ZONE",
    "long zone",
    "short zone",
  ];
  for (const token of forbidden) {
    if (json.toLowerCase().includes(token.toLowerCase())) {
      throw new Error(`forbidden educational structural level overlay token: ${token}`);
    }
  }
}
