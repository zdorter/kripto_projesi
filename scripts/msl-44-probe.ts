import { writeFileSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { buildSymbolTrialReport } from "../src/browser/market-structure-ui-real-market-educational-trial";

async function main() {
  const provider = new BinanceFuturesOhlcvProvider();
  const out = [];
  for (const sym of ["BTCUSDT", "XRPUSDT"]) {
    const candles = await provider.getCandles(sym, "1h", 500);
    const rep = buildSymbolTrialReport(sym, candles);
    out.push(rep);
  }
  writeFileSync("out/msl-44-probe.json", JSON.stringify(out, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
