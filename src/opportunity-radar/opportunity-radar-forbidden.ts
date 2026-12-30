const FORBIDDEN_TOKENS = [
  '"ENTRY"',
  '"EXIT"',
  '"STOP_LOSS"',
  '"TAKE_PROFIT"',
  '"LONG"',
  '"SHORT"',
  '"BUY"',
  '"SELL"',
  "entryPrice",
  "stopLoss",
  "takeProfit",
] as const;

export function assertNoForbiddenOpportunityTradingFields(payload: string): void {
  for (const token of FORBIDDEN_TOKENS) {
    if (payload.includes(token)) {
      throw new Error(`forbidden opportunity field/token: ${token}`);
    }
  }
}

export function assertNoForbiddenOpportunityKeys(obj: unknown): void {
  const json = JSON.stringify(obj);
  assertNoForbiddenOpportunityTradingFields(json);
}
