const FORBIDDEN_SUBSTRINGS = [
  '"BUY"',
  '"SELL"',
  '"LONG"',
  '"SHORT"',
  '"SIGNAL"',
  '"ENTRY"',
  '"EXIT"',
  "TAKE_PROFIT",
  "STOP_LOSS",
  "TRADE_READY",
  "TRADE_TRIGGER",
  '"EXECUTE"',
  '"ORDER"',
  "PROFIT_TARGET",
  "WIN_RATE",
  "PROBABILITY",
  "işleme gir",
];

export function assertNoForbiddenTradeDecisionReadinessContextTokens(json: string): void {
  for (const token of FORBIDDEN_SUBSTRINGS) {
    if (json.includes(token)) {
      throw new Error(`forbidden trade decision readiness token: ${token}`);
    }
  }
}

export function assertNoForbiddenTradeDecisionReadinessContextKeys(obj: unknown): void {
  const walk = (v: unknown, path: string): void => {
    if (v == null || typeof v !== "object") {
      return;
    }
    if (Array.isArray(v)) {
      v.forEach((item, i) => walk(item, `${path}[${i}]`));
      return;
    }
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      const lower = k.toLowerCase();
      if (
        lower === "tradereadiness" ||
        lower === "tradesignal" ||
        lower === "winrate" ||
        lower === "probabilityscore"
      ) {
        throw new Error(`forbidden trade decision readiness key: ${path}.${k}`);
      }
      walk(val, `${path}.${k}`);
    }
  };
  walk(obj, "root");
}
