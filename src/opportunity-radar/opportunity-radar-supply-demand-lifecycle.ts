import type { Candle } from "../wave/types";
import type {
  SupplyDemandLifecycleState,
  SupplyDemandZoneType,
} from "./opportunity-radar-supply-demand-types";
import { OPPORTUNITY_RADAR_SD_V1 } from "./opportunity-radar-supply-demand-config";

export const SUPPLY_DEMAND_LIFECYCLE_TRANSITIONS: Record<
  SupplyDemandLifecycleState,
  readonly SupplyDemandLifecycleState[]
> = {
  CREATED: ["ACTIVE", "BROKEN", "EXPIRED"],
  ACTIVE: ["TOUCHED", "BROKEN", "EXPIRED"],
  TOUCHED: ["MITIGATED", "BROKEN", "EXPIRED"],
  MITIGATED: ["TOUCHED", "BROKEN", "EXPIRED"],
  BROKEN: [],
  EXPIRED: [],
};

export function isValidSupplyDemandLifecycleTransition(
  from: SupplyDemandLifecycleState,
  to: SupplyDemandLifecycleState
): boolean {
  if (from === to) {
    return true;
  }
  return SUPPLY_DEMAND_LIFECYCLE_TRANSITIONS[from].includes(to);
}

export interface SupplyDemandLifecycleResult {
  lifecycleState: SupplyDemandLifecycleState;
  flags: {
    wickTouch: boolean;
    closeTouch: boolean;
    wickOnlyViolation: boolean;
  };
}

export function advanceSupplyDemandLifecycle(
  candles: readonly Candle[],
  zone: {
    createdAtBar: number;
    type: SupplyDemandZoneType;
    zoneUpper: number;
    zoneLower: number;
  }
): SupplyDemandLifecycleResult {
  let state: SupplyDemandLifecycleState = "CREATED";
  let wickTouch = false;
  let closeTouch = false;
  let wickOnlyViolation = false;
  let mitigated = false;
  let firstCloseBar: number | null = null;

  const push = (next: SupplyDemandLifecycleState) => {
    if (isValidSupplyDemandLifecycleTransition(state, next)) {
      state = next;
    }
  };

  push("ACTIVE");

  for (let i = zone.createdAtBar + 1; i < candles.length; i++) {
    const c = candles[i]!;
    const wickIn = c.low <= zone.zoneUpper && c.high >= zone.zoneLower;
    const closeIn = c.close <= zone.zoneUpper && c.close >= zone.zoneLower;

    if (zone.type === "DEMAND" && c.close < zone.zoneLower) {
      push("BROKEN");
      break;
    }
    if (zone.type === "SUPPLY" && c.close > zone.zoneUpper) {
      push("BROKEN");
      break;
    }

    if (wickIn) {
      wickTouch = true;
      if (!closeIn) {
        wickOnlyViolation = true;
      }
    }
    if (closeIn) {
      closeTouch = true;
      if (firstCloseBar == null) {
        firstCloseBar = i;
        push("TOUCHED");
        if (OPPORTUNITY_RADAR_SD_V1.mitigationRule === "FIRST_CLOSE_TOUCH" && !mitigated) {
          push("MITIGATED");
          mitigated = true;
        }
      }
    }

    const expireBars = OPPORTUNITY_RADAR_SD_V1.expireUntouchedBars;
    if (
      expireBars != null &&
      !closeTouch &&
      i - zone.createdAtBar >= expireBars &&
      state !== "BROKEN"
    ) {
      push("EXPIRED");
      break;
    }
  }

  return {
    lifecycleState: state,
    flags: { wickTouch, closeTouch, wickOnlyViolation },
  };
}
