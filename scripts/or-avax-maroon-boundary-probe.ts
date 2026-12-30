/**
 * Read-only probe: compare Opportunity Radar SH/SL and MSL protected/spine
 * against user-supplied TradingView maroon dashed level estimates (visual only).
 */
import { writeFileSync } from "node:fs";
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import { buildStructuralSnapshotFromCandles } from "../src/opportunity-radar/opportunity-radar-structure";
import { buildMarketStructureSnapshotAtBar } from "../src/wave/market-structure/market-structure-snapshot";
import {
  OPPORTUNITY_RADAR_SWING_CONFIG,
  closedEvaluationBarIndex,
} from "../src/opportunity-radar/opportunity-radar-config";
import {
  TV_MAROON_DASHED_ESTIMATES_AVAX,
  buildMaroonBoundaryResearchVerdict,
  classifyTvMaroonVsRepo,
  type MaroonBoundaryProbeRow,
} from "../src/opportunity-radar/opportunity-radar-maroon-boundary-research";

function nearestDelta(actual: number | null | undefined, target: number): number | null {
  if (actual == null || Number.isNaN(actual)) {
    return null;
  }
  return actual - target;
}

export async function probeAvaxMaroonBoundaryComparison(): Promise<Record<string, unknown>> {
  const provider = new BinanceFuturesOhlcvProvider();
  const byTf = await fetchOpportunityRadarCandles(provider, "AVAXUSDT");
  const snap = buildStructuralSnapshotFromCandles(byTf, "AVAXUSDT");
  const rows: MaroonBoundaryProbeRow[] = [];

  for (const tf of ["4H", "1H", "15M", "5M"] as const) {
    const candles = byTf[tf];
    const E = closedEvaluationBarIndex(candles.length);
    const evalPrice = candles[E]!.close;
    const t = snap.timeframes[tf];
    const msl = buildMarketStructureSnapshotAtBar({
      candles,
      evaluationBarIndex: E,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
      timeframeId: tf,
    });
    const spineH = [...msl.zigzag.externalStructure].filter((s) => s.type === "HIGH").pop();
    const spineL = [...msl.zigzag.externalStructure].filter((s) => s.type === "LOW").pop();
    const pairs = msl.structurePairs;
    const lastHighPair = [...pairs].reverse().find((p) => p.kind === "HIGH");
    const lastLowPair = [...pairs].reverse().find((p) => p.kind === "LOW");
    const tv = TV_MAROON_DASHED_ESTIMATES_AVAX[tf];
    const orSh = t.location?.referenceSh ?? null;
    const orSl = t.location?.referenceSl ?? null;

    const row: MaroonBoundaryProbeRow = {
      timeframeId: tf,
      evaluationClose: evalPrice,
      opportunityRadar: { referenceSh: orSh, referenceSl: orSl },
      mslSnapshotAtE: {
        spineHighPrice: spineH?.price ?? null,
        spineLowPrice: spineL?.price ?? null,
        protectedHighPrices: msl.protected.protectedHighs.map((p) => p.price),
        protectedLowPrices: msl.protected.protectedLows.map((p) => p.price),
        latestHighPair: lastHighPair
          ? {
              structure: String(lastHighPair.structure),
              fromPrice: lastHighPair.fromPrice,
              toPrice: lastHighPair.toPrice,
            }
          : null,
        latestLowPair: lastLowPair
          ? {
              structure: String(lastLowPair.structure),
              fromPrice: lastLowPair.fromPrice,
              toPrice: lastLowPair.toPrice,
            }
          : null,
      },
      tvMaroonEstimate: tv,
    };
    rows.push(row);
  }

  const verdict = buildMaroonBoundaryResearchVerdict(rows);
  const classified = rows.map((r) => ({
    timeframeId: r.timeframeId,
    ...classifyTvMaroonVsRepo(r),
  }));

  return {
    symbol: "AVAXUSDT",
    evaluatedAtUtc: new Date().toISOString(),
    probePurpose: "Compare repo MSL/OR levels to user TV maroon dashed estimates",
    note: "TV values are visual estimates only; maroon lines are not defined in this repository.",
    rows: rows.map((r) => ({
      ...r,
      deltasVsTvUpper: {
        orSh: nearestDelta(r.opportunityRadar.referenceSh, r.tvMaroonEstimate.upper),
        spineHigh: nearestDelta(r.mslSnapshotAtE.spineHighPrice, r.tvMaroonEstimate.upper),
        highPairFrom: nearestDelta(r.mslSnapshotAtE.latestHighPair?.fromPrice, r.tvMaroonEstimate.upper),
        highPairTo: nearestDelta(r.mslSnapshotAtE.latestHighPair?.toPrice, r.tvMaroonEstimate.upper),
      },
      deltasVsTvLower: {
        orSl: nearestDelta(r.opportunityRadar.referenceSl, r.tvMaroonEstimate.lower),
        spineLow: nearestDelta(r.mslSnapshotAtE.spineLowPrice, r.tvMaroonEstimate.lower),
        lowPairFrom: nearestDelta(r.mslSnapshotAtE.latestLowPair?.fromPrice, r.tvMaroonEstimate.lower),
        lowPairTo: nearestDelta(r.mslSnapshotAtE.latestLowPair?.toPrice, r.tvMaroonEstimate.lower),
      },
    })),
    classification: classified,
    verdict,
  };
}

void probeAvaxMaroonBoundaryComparison()
  .then((out) => {
    console.log(JSON.stringify(out, null, 2));
    writeFileSync("out/or-avax-maroon-boundary-probe.json", JSON.stringify(out, null, 2));
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
