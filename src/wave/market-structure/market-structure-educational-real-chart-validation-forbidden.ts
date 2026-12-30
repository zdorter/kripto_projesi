export function assertNoForbiddenEducationalRealChartValidationTokens(json: string): void {
  const forbidden = [
    '"LONG"',
    '"SHORT"',
    '"ENTRY"',
    '"STOP LOSS"',
    '"TAKE PROFIT"',
    "alignment = trade",
    "OPEN LONG",
    "OPEN SHORT",
  ];
  for (const token of forbidden) {
    if (json.includes(token)) {
      throw new Error(`forbidden educational real-chart validation token: ${token}`);
    }
  }
}
