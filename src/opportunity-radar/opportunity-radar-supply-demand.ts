import type { Candle } from "../wave/types";
import type { OpportunityRadarSymbol, OpportunityRadarTimeframeId } from "./opportunity-radar-types";
import { OPPORTUNITY_RADAR_SD_V1 } from "./opportunity-radar-supply-demand-config";
import { detectSupplyDemandCandidates } from "./opportunity-radar-supply-demand-detector";
import type { SupplyDemandCandidate, SupplyDemandLifecycleState } from "./opportunity-radar-supply-demand-types";

const LIFECYCLE_DISPLAY_PRIORITY: Record<SupplyDemandLifecycleState, number> = {
  ACTIVE: 0,
  TOUCHED: 1,
  MITIGATED: 2,
  CREATED: 3,
  EXPIRED: 4,
  BROKEN: 5,
};

const STRENGTH_PRIORITY: Record<SupplyDemandCandidate["strengthLevel"], number> = {
  D4_VERY_STRONG: 0,
  D3_STRONG: 1,
  D2_MODERATE: 2,
  D1_WEAK: 3,
};

export function buildSupplyDemandCandidatesForTimeframe(
  symbol: OpportunityRadarSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  candles: readonly Candle[]
): SupplyDemandCandidate[] {
  return detectSupplyDemandCandidates(symbol, timeframeId, candles);
}

export function buildSupplyDemandCandidatesByTimeframe(
  symbol: OpportunityRadarSymbol,
  candlesByTf: Record<OpportunityRadarTimeframeId, Candle[]>
): Record<OpportunityRadarTimeframeId, SupplyDemandCandidate[]> {
  const out = {} as Record<OpportunityRadarTimeframeId, SupplyDemandCandidate[]>;
  for (const tf of ["4H", "1H", "15M", "5M"] as const) {
    const candles = candlesByTf[tf];
    out[tf] = candles?.length ? detectSupplyDemandCandidates(symbol, tf, candles) : [];
  }
  return out;
}

/** Chart visibility only — not opportunity ranking. */
export function selectVisibleSupplyDemandCandidates(
  candidates: readonly SupplyDemandCandidate[],
  referenceClose?: number
): SupplyDemandCandidate[] {
  const eligible = candidates.filter(
    (c) => c.lifecycleState !== "BROKEN" && c.lifecycleState !== "EXPIRED"
  );

  const demand = eligible.filter((c) => c.type === "DEMAND");
  const supply = eligible.filter((c) => c.type === "SUPPLY");

  const sortFn = (a: SupplyDemandCandidate, b: SupplyDemandCandidate) => {
    const lp = LIFECYCLE_DISPLAY_PRIORITY[a.lifecycleState] - LIFECYCLE_DISPLAY_PRIORITY[b.lifecycleState];
    if (lp !== 0) {
      return lp;
    }
    const sp =
      STRENGTH_PRIORITY[a.strengthLevelTf] - STRENGTH_PRIORITY[b.strengthLevelTf];
    if (sp !== 0) {
      return sp;
    }
    if (b.createdAtBar !== a.createdAtBar) {
      return b.createdAtBar - a.createdAtBar;
    }
    if (referenceClose != null) {
      const midA = (a.zoneUpper + a.zoneLower) / 2;
      const midB = (b.zoneUpper + b.zoneLower) / 2;
      return Math.abs(midA - referenceClose) - Math.abs(midB - referenceClose);
    }
    return 0;
  };

  return [
    ...demand.sort(sortFn).slice(0, OPPORTUNITY_RADAR_SD_V1.maxVisibleDemandZones),
    ...supply.sort(sortFn).slice(0, OPPORTUNITY_RADAR_SD_V1.maxVisibleSupplyZones),
  ];
}
