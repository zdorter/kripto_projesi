/**
 * Overview paint helpers — reuse Bullish Reclaim 4H Watch List within one coin switch when inputs unchanged.
 */
import type { Candle } from "../wave/types";
import type { OpportunityRadarSymbol } from "../opportunity-radar/opportunity-radar-types";
import {
  buildBullishReclaim4hWatchList,
  type BullishReclaim4hWatchListModel,
} from "../opportunity-radar/opportunity-radar-bullish-reclaim-watch-list";

export type CoinSwitchWatchListSession = {
  active: boolean;
  model: BullishReclaim4hWatchListModel | null;
  builtWithPanelEnabled: boolean | null;
};

export function beginCoinSwitchWatchListSession(): CoinSwitchWatchListSession {
  return {
    active: true,
    model: null,
    builtWithPanelEnabled: null,
  };
}

/** After paintDetail candle resolve: reuse only on cache hit with an existing session model. */
export function canReuseWatchListOnSecondOverviewPaint(
  session: CoinSwitchWatchListSession | null,
  detailCacheHit: boolean,
  panelEnabled: boolean
): boolean {
  if (!session?.active || !detailCacheHit || session.model == null) {
    return false;
  }
  if (session.builtWithPanelEnabled !== panelEnabled) {
    return false;
  }
  return session.model.panelEnabled === panelEnabled;
}

export function recordWatchListBuiltForCoinSwitch(
  session: CoinSwitchWatchListSession | null,
  model: BullishReclaim4hWatchListModel,
  panelEnabled: boolean
): void {
  if (!session?.active) {
    return;
  }
  session.model = model;
  session.builtWithPanelEnabled = panelEnabled;
}

export type ResolveOverviewReclaimWatchListInput = {
  candles4hBySymbol: Partial<Record<OpportunityRadarSymbol, readonly Candle[]>>;
  panelEnabled: boolean;
  optionalReuseModel?: BullishReclaim4hWatchListModel;
};

export type ResolvedOverviewReclaimWatchList = {
  model: BullishReclaim4hWatchListModel;
  builtFresh: boolean;
};

export function resolveOverviewReclaimWatchList(
  input: ResolveOverviewReclaimWatchListInput
): ResolvedOverviewReclaimWatchList {
  const reuse = input.optionalReuseModel;
  if (
    reuse !== undefined &&
    reuse.panelEnabled === input.panelEnabled
  ) {
    return { model: reuse, builtFresh: false };
  }
  const model = buildBullishReclaim4hWatchList(
    input.candles4hBySymbol,
    input.panelEnabled
  );
  return { model, builtFresh: true };
}
