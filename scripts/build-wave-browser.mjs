import * as esbuild from "esbuild";
import { mkdir } from "node:fs/promises";

await mkdir("dist/wave", { recursive: true });

await esbuild.build({
  entryPoints: {
    "wave-engine": "src/wave/index.ts",
    "demo-ohlcv": "src/browser/demo-ohlcv.ts",
    "wave-analysis-page": "src/browser/wave-analysis-page.ts",
    "wave-analysis-app": "src/browser/wave-analysis-app.ts",
    "wave-scanner-app": "src/browser/wave-scanner-app.ts",
    "wave-scanner-page": "src/browser/wave-scanner-page.ts",
    "market-structure-ui-app": "src/browser/market-structure-ui-app.ts",
    "market-structure-ui-page": "src/browser/market-structure-ui-page.ts",
    "opportunity-radar-app": "src/browser/opportunity-radar-app.ts",
    "trade-journal-app": "src/browser/trade-journal-app.ts",
  },
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2020",
  outdir: "dist/wave",
  logLevel: "info",
});
