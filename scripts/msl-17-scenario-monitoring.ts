import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../src/wave/historical-frozen-ohlcv-dataset";
import { buildMslScenarioMonitoringResearchBatch } from "../src/wave/msl-scenario-monitoring/msl-scenario-monitoring-research-batch";

const SWING = { leftBars: 2, rightBars: 2, atrPeriod: 5, minAtrMultiplier: 0.05 };

function parseArgs(argv: string[]): { outPath: string; startE: number; endE: number; step: number } {
  let outPath = join(process.cwd(), "out", "msl-17-scenario-monitoring-btc.json");
  let startE = 380;
  let endE = 420;
  let step = 5;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--out" && argv[i + 1]) {
      outPath = argv[++i]!;
    } else if (a === "--startE" && argv[i + 1]) {
      startE = Number(argv[++i]);
    } else if (a === "--endE" && argv[i + 1]) {
      endE = Number(argv[++i]);
    } else if (a === "--step" && argv[i + 1]) {
      step = Number(argv[++i]);
    }
  }
  return { outPath, startE, endE, step };
}

function main(): void {
  const { outPath, startE, endE, step } = parseArgs(process.argv.slice(2));
  const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
  const report = buildMslScenarioMonitoringResearchBatch({
    symbol: loaded.document.metadata.symbol,
    candles: loaded.candles,
    startE,
    endE,
    step,
    swingConfig: SWING,
  });
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.log(
    `MSL-17 scenario monitoring batch: ${report.snapshotCount} snapshots, ${report.transitionCount} transitions → ${outPath}`
  );
}

main();
