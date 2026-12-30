import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  buildBullishReclaim4hWatchList,
} from "../../opportunity-radar/opportunity-radar-bullish-reclaim-watch-list";
import { renderBullishReclaim4hWatchListHtml } from "../opportunity-radar-bullish-reclaim-panel";
import {
  beginCoinSwitchWatchListSession,
  canReuseWatchListOnSecondOverviewPaint,
  recordWatchListBuiltForCoinSwitch,
  resolveOverviewReclaimWatchList,
} from "../opportunity-radar-watch-list-overview";
import {
  detectBullishReclaimCandidates,
  filterCloseReclaimOnly,
} from "../../opportunity-radar/opportunity-radar-bullish-reclaim-research";

function c(i: number, open: number, high: number, low: number, close: number): Candle {
  return {
    time: 1_700_000_000_000 + i * 14_400_000,
    open,
    high,
    low,
    close,
    volume: 1,
  };
}

function baseSeries(n: number): Candle[] {
  const out: Candle[] = [];
  let px = 100;
  for (let i = 0; i < n; i++) {
    px += 0.1;
    const open = px;
    const close = open + 0.2;
    out.push(c(i, open, Math.max(open, close) + 0.1, Math.min(open, close) - 0.1, close));
  }
  return out;
}

function withCloseReclaimAt(candles: Candle[], gIndex: number): Candle[] {
  const out = candles.slice();
  const rIndex = gIndex - 1;
  const rHigh = out[rIndex]!.high;
  out[rIndex] = c(rIndex, rHigh, rHigh, rHigh - 1, rHigh - 0.8);
  out[gIndex] = c(gIndex, rHigh - 0.5, rHigh + 2, rHigh - 1, rHigh + 0.5);
  return out;
}

function watchListRowKey(
  model: ReturnType<typeof buildBullishReclaim4hWatchList>
): string {
  return JSON.stringify(
    model.rows.map((r) => [
      r.symbol,
      r.gIndex,
      r.reclaimTimeMs,
      r.reclaimPrice,
      r.reclaimDateLocal,
      r.reclaimTimeLocal,
    ])
  );
}

function simulateWarmCoinSwitchBuildCount(
  candles4hBySymbol: Parameters<typeof buildBullishReclaim4hWatchList>[0],
  panelEnabled: boolean,
  detailCacheHit: boolean
): number {
  let buildCount = 0;
  const session = beginCoinSwitchWatchListSession();
  const first = resolveOverviewReclaimWatchList({
    candles4hBySymbol,
    panelEnabled,
  });
  if (first.builtFresh) {
    buildCount++;
    recordWatchListBuiltForCoinSwitch(session, first.model, panelEnabled);
  }
  if (
    canReuseWatchListOnSecondOverviewPaint(session, detailCacheHit, panelEnabled) &&
    session.model
  ) {
    const second = resolveOverviewReclaimWatchList({
      candles4hBySymbol,
      panelEnabled,
      optionalReuseModel: session.model,
    });
    if (second.builtFresh) {
      buildCount++;
    }
  } else {
    const second = resolveOverviewReclaimWatchList({
      candles4hBySymbol,
      panelEnabled,
    });
    if (second.builtFresh) {
      buildCount++;
    }
  }
  return buildCount;
}

describe("opportunity-radar watch list reuse on coin switch", () => {
  const candles = withCloseReclaimAt(baseSeries(120), 80);
  const bySym = { BTCUSDT: candles, ETHUSDT: candles } as const;

  it("warm coin switch: buildBullishReclaim4hWatchList runs once", () => {
    assert.equal(simulateWarmCoinSwitchBuildCount(bySym, true, true), 1);
  });

  it("cache miss: second overview must rebuild watch list", () => {
    assert.equal(simulateWarmCoinSwitchBuildCount(bySym, true, false), 2);
  });

  it("reclaim flag mismatch invalidates reuse", () => {
    const session = beginCoinSwitchWatchListSession();
    const built = buildBullishReclaim4hWatchList(bySym, true);
    recordWatchListBuiltForCoinSwitch(session, built, true);
    assert.equal(canReuseWatchListOnSecondOverviewPaint(session, true, false), false);
    const second = resolveOverviewReclaimWatchList({
      candles4hBySymbol: bySym,
      panelEnabled: false,
      optionalReuseModel: built,
    });
    assert.equal(second.builtFresh, true);
    assert.equal(second.model.panelEnabled, false);
  });

  it("selected symbol highlight uses current symbol, not cached HTML", () => {
    const model = buildBullishReclaim4hWatchList(bySym, true);
    const ethHtml = renderBullishReclaim4hWatchListHtml(model, "ETHUSDT");
    const btcHtml = renderBullishReclaim4hWatchListHtml(model, "BTCUSDT");
    assert.match(ethHtml, /class="or-table-row or-table-row-selected" data-or-symbol="ETHUSDT"/);
    assert.match(btcHtml, /class="or-table-row or-table-row-selected" data-or-symbol="BTCUSDT"/);
    assert.doesNotMatch(ethHtml, /or-table-row-selected[^>]*data-or-symbol="BTCUSDT"/);
    assert.doesNotMatch(btcHtml, /or-table-row-selected[^>]*data-or-symbol="ETHUSDT"/);
  });

  it("reused model matches fresh build output", () => {
    const fresh = buildBullishReclaim4hWatchList(bySym, true);
    const reused = resolveOverviewReclaimWatchList({
      candles4hBySymbol: bySym,
      panelEnabled: true,
      optionalReuseModel: fresh,
    });
    assert.equal(reused.builtFresh, false);
    assert.equal(watchListRowKey(fresh), watchListRowKey(reused.model));
    assert.deepEqual(reused.model.rows, fresh.rows);
  });

  it("detector unchanged: reuse path still uses frozen CLOSE_RECLAIM rows", () => {
    const candlesOnly = withCloseReclaimAt(baseSeries(90), 52);
    const direct = filterCloseReclaimOnly(
      detectBullishReclaimCandidates({
        symbol: "BTCUSDT",
        candles: candlesOnly,
        includeDemandContext: false,
      })
    );
    const model = buildBullishReclaim4hWatchList({ BTCUSDT: candlesOnly }, true);
    assert.equal(model.rows.length, 1);
    assert.equal(model.rows[0]!.gIndex, direct[direct.length - 1]!.gIndex);
  });
});
