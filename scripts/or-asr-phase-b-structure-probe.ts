/**
 * Read-only structure probe for Phase B manual labeling (no proxy, no label invention).
 */
import { BinanceFuturesOhlcvProvider } from "../src/providers/binance-ohlcv";
import { fetchOpportunityRadarCandles } from "../src/opportunity-radar/opportunity-radar-evaluator";
import { buildStructuralSnapshotFromCandles } from "../src/opportunity-radar/opportunity-radar-structure";
import { buildMarketStructureSnapshotAtBar } from "../src/wave/market-structure/market-structure-snapshot";
import {
  OPPORTUNITY_RADAR_SWING_CONFIG,
  closedEvaluationBarIndex,
} from "../src/opportunity-radar/opportunity-radar-config";
import type { OpportunityRadarSymbol, OpportunityRadarTimeframeId } from "../src/opportunity-radar/opportunity-radar-types";

const SYMBOLS: OpportunityRadarSymbol[] = ["BTCUSDT", "ETHUSDT", "SOLUSDT"];
const TFS: OpportunityRadarTimeframeId[] = ["4H", "1H", "15M", "5M"];

async function main(): Promise<void> {
  const provider = new BinanceFuturesOhlcvProvider();
  for (const symbol of SYMBOLS) {
    const byTf = await fetchOpportunityRadarCandles(provider, symbol);
    const snap = buildStructuralSnapshotFromCandles(byTf, symbol);
    console.log(`\n======== ${symbol} ========`);
    for (const tf of TFS) {
      const candles = byTf[tf];
      const E = closedEvaluationBarIndex(candles.length);
      const c = candles[E]!;
      const t = snap.timeframes[tf];
      const msl = buildMarketStructureSnapshotAtBar({
        candles,
        evaluationBarIndex: E,
        swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
        timeframeId: tf,
      });
      const hi = t.latestHighPair;
      const lo = t.latestLowPair;
      const spine = [...msl.zigzag.externalStructure];
      const last3High = spine.filter((s) => s.type === "HIGH").slice(-3);
      const last3Low = spine.filter((s) => s.type === "LOW").slice(-3);
      console.log(
        JSON.stringify(
          {
            tf,
            evalUtc: new Date(c.time).toISOString(),
            close: c.close,
            trend: t.trendContext,
            spineSh: t.location?.referenceSh,
            spineSl: t.location?.referenceSl,
            spineHighLabel: t.latestSpineHigh?.kind,
            spineLowLabel: t.latestSpineLow?.kind,
            highPair: hi
              ? {
                  structure: hi.structureLabel,
                  from: hi.previous.price,
                  to: hi.latest.price,
                  band: t.latestHighPairMetrics?.significanceBand,
                }
              : null,
            lowPair: lo
              ? {
                  structure: lo.structureLabel,
                  from: lo.previous.price,
                  to: lo.latest.price,
                  band: t.latestLowPairMetrics?.significanceBand,
                }
              : null,
            activeLegBand: t.activeLegMetrics?.significanceBand,
            activeLegAtr: t.activeLegMetrics?.atrNormalized,
            lastHighs: last3High.map((s) => ({
              bar: s.pivotIndex,
              price: s.price,
              label: s.structureLabel,
            })),
            lastLows: last3Low.map((s) => ({
              bar: s.pivotIndex,
              price: s.price,
              label: s.structureLabel,
            })),
            protectedH: msl.protected.protectedHighs.map((p) => p.price),
            protectedL: msl.protected.protectedLows.map((p) => p.price),
            location: t.location?.classification,
          },
          null,
          0
        )
      );
    }
  }
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
