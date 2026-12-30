import type { MarketStructureSnapshot } from "../wave/market-structure/market-structure-types";

export function summarizeLiquidityForSnapshot(snapshot: MarketStructureSnapshot): string {
  const liq = snapshot.liquidity;
  const parts = [
    `BSL candidates ${liq.bslCandidates.length}`,
    `SSL candidates ${liq.sslCandidates.length}`,
    `EQH ${liq.equalHighObservations.length}`,
    `EQL ${liq.equalLowObservations.length}`,
    `Pools ${liq.liquidityPools.length}`,
  ];
  return parts.join(" · ");
}
