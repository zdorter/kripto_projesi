const FORBIDDEN_SCORE_TOKENS = [
  "marketScore",
  "bullishScore",
  "riskScore",
  "confidence",
  "probability",
  "LONG",
  "SHORT",
  "ENTRY",
  "STOP_LOSS",
  "TAKE_PROFIT",
] as const;

export function assertNoMarketContextTradingOrScoring(obj: unknown): void {
  const json = JSON.stringify(obj).toUpperCase();
  for (const token of FORBIDDEN_SCORE_TOKENS) {
    if (json.includes(token.toUpperCase())) {
      throw new Error(`forbidden market context token: ${token}`);
    }
  }
}
