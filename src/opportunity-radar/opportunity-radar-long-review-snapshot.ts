import type { Candle } from "../wave/types";
import type {
  OpportunityRadarSymbol,
  OpportunityRadarTimeframeId,
  OpportunityStructuralSnapshot,
} from "./opportunity-radar-types";
import { buildStructuralSnapshotFromCandles } from "./opportunity-radar-structure";

export type LongReviewSnapshotSource =
  | "CURRENT"
  | "ROW"
  | "REBUILT"
  | "ALERT_FALLBACK";

export interface ResolvedLongReviewSnapshot {
  snapshot: OpportunityStructuralSnapshot;
  source: LongReviewSnapshotSource;
  longContextUnavailable: boolean;
}

export function has4hLongContext(snap: OpportunityStructuralSnapshot): boolean {
  return snap.timeframes["4H"].longContext != null;
}

/**
 * LONG REVIEW snapshot priority: current → row → rebuild(symbol) → alert (last).
 */
export function resolveLongReviewStructuralSnapshot(input: {
  symbol: OpportunityRadarSymbol;
  current?: OpportunityStructuralSnapshot | null;
  row?: OpportunityStructuralSnapshot | null;
  alert?: OpportunityStructuralSnapshot | null;
  candlesByTf?: Record<OpportunityRadarTimeframeId, readonly Candle[]> | null;
}): ResolvedLongReviewSnapshot {
  const candidates: {
    snap: OpportunityStructuralSnapshot;
    source: LongReviewSnapshotSource;
  }[] = [];

  if (input.current) {
    candidates.push({ snap: input.current, source: "CURRENT" });
  }
  if (input.row) {
    candidates.push({ snap: input.row, source: "ROW" });
  }
  if (input.candlesByTf) {
    candidates.push({
      snap: buildStructuralSnapshotFromCandles(input.candlesByTf, input.symbol),
      source: "REBUILT",
    });
  }

  for (const c of candidates) {
    if (has4hLongContext(c.snap)) {
      return {
        snapshot: c.snap,
        source: c.source,
        longContextUnavailable: false,
      };
    }
  }

  for (const c of candidates) {
    return {
      snapshot: c.snap,
      source: c.source,
      longContextUnavailable: true,
    };
  }

  if (input.alert) {
    return {
      snapshot: input.alert,
      source: "ALERT_FALLBACK",
      longContextUnavailable: !has4hLongContext(input.alert),
    };
  }

  throw new Error("resolveLongReviewStructuralSnapshot: no snapshot available");
}
