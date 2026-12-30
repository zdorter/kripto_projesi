import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  buildBullishReclaim4hWatchList,
} from "../../opportunity-radar/opportunity-radar-bullish-reclaim-watch-list";
import { renderBullishReclaim4hWatchListHtml } from "../opportunity-radar-bullish-reclaim-panel";
import {
  bindOpportunityRadarSymbolRows,
  readOpportunityRadarSymbolFromRow,
} from "../opportunity-radar-symbol-selection";
import {
  buildHistoricalReclaimChartMarkers,
} from "../../opportunity-radar/opportunity-radar-bullish-reclaim-descriptive-panel";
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

class MockRow implements HTMLElement {
  dataset: DOMStringMap & { orSymbol?: string };
  private handlers = new Map<string, Set<(ev?: unknown) => void>>();

  constructor(symbol: string) {
    this.dataset = { orSymbol: symbol };
  }

  addEventListener(type: string, listener: (ev?: unknown) => void): void {
    if (!this.handlers.has(type)) {
      this.handlers.set(type, new Set());
    }
    this.handlers.get(type)!.add(listener);
  }

  dispatch(type: string, ev?: unknown): void {
    for (const fn of this.handlers.get(type) ?? []) {
      fn(ev);
    }
  }
}

class MockRoot implements ParentNode {
  childNodes = [] as never;
  rows: MockRow[];

  constructor(symbols: string[]) {
    this.rows = symbols.map((s) => new MockRow(s));
  }

  querySelectorAll<T extends Element>(): NodeListOf<T> {
    return this.rows as unknown as NodeListOf<T>;
  }
}

describe("phase-19b reclaim watch list row selection", () => {
  it("watch list row HTML carries data-or-symbol for each coin", () => {
    const candles = withCloseReclaimAt(baseSeries(90), 52);
    const model = buildBullishReclaim4hWatchList(
      { BTCUSDT: candles, ETHUSDT: candles },
      true
    );
    const html = renderBullishReclaim4hWatchListHtml(model);
    assert.match(html, /data-or-symbol="BTCUSDT"/);
    assert.match(html, /data-or-symbol="ETHUSDT"/);
    assert.match(html, /class="or-table-row/);
    assert.match(html, /tabindex="0"/);
    assert.ok(!html.includes("data-or-watch-symbol"));
  });

  it("selected symbol row gets or-table-row-selected", () => {
    const candles = withCloseReclaimAt(baseSeries(90), 52);
    const model = buildBullishReclaim4hWatchList({ BTCUSDT: candles }, true);
    const html = renderBullishReclaim4hWatchListHtml(model, "BTCUSDT");
    assert.match(html, /class="or-table-row or-table-row-selected" data-or-symbol="BTCUSDT"/);
  });

  it("bindOpportunityRadarSymbolRows invokes onSelect with clicked symbol", () => {
    const root = new MockRoot(["BTCUSDT", "ETHUSDT"]);
    const selected: string[] = [];
    bindOpportunityRadarSymbolRows(root, (sym) => selected.push(sym));
    root.rows[1]!.dispatch("click");
    assert.deepEqual(selected, ["ETHUSDT"]);
  });

  it("Enter key activates symbol row selection", () => {
    const root = new MockRoot(["SOLUSDT"]);
    const selected: string[] = [];
    bindOpportunityRadarSymbolRows(root, (sym) => selected.push(sym));
    root.rows[0]!.dispatch("keydown", { key: "Enter", preventDefault: () => {} });
    assert.deepEqual(selected, ["SOLUSDT"]);
  });

  it("readOpportunityRadarSymbolFromRow parses dataset", () => {
    const row = new MockRow("LINKUSDT");
    assert.equal(readOpportunityRadarSymbolFromRow(row), "LINKUSDT");
  });

  it("watch list model sorting unchanged after HTML render", () => {
    const older = withCloseReclaimAt(baseSeries(90), 52);
    const newer = withCloseReclaimAt(baseSeries(90), 55);
    const model = buildBullishReclaim4hWatchList(
      { BTCUSDT: older, ETHUSDT: newer },
      true
    );
    renderBullishReclaim4hWatchListHtml(model);
    assert.equal(model.rows[0]!.symbol, "ETHUSDT");
    assert.ok(model.rows[0]!.reclaimTimeMs > model.rows[1]!.reclaimTimeMs);
  });

  it("latest reclaim indices unchanged after render", () => {
    const candles = withCloseReclaimAt(baseSeries(90), 52);
    candles.splice(0);
    const c90 = withCloseReclaimAt(baseSeries(90), 60);
    const model = buildBullishReclaim4hWatchList({ BTCUSDT: c90 }, true);
    renderBullishReclaim4hWatchListHtml(model, "BTCUSDT");
    assert.equal(model.rows[0]!.gIndex, 60);
  });

  it("detector output unchanged after watch HTML render", () => {
    const candles = withCloseReclaimAt(baseSeries(90), 52);
    const before = filterCloseReclaimOnly(
      detectBullishReclaimCandidates({
        symbol: "BTCUSDT",
        candles,
        includeDemandContext: false,
      })
    );
    const model = buildBullishReclaim4hWatchList({ BTCUSDT: candles }, true);
    renderBullishReclaim4hWatchListHtml(model);
    const after = filterCloseReclaimOnly(
      detectBullishReclaimCandidates({
        symbol: "BTCUSDT",
        candles,
        includeDemandContext: false,
      })
    );
    assert.deepEqual(after, before);
  });

  it("phase 15 historical markers unchanged", () => {
    const candles = withCloseReclaimAt(baseSeries(90), 52);
    const before = buildHistoricalReclaimChartMarkers("BTCUSDT", candles, true);
    const model = buildBullishReclaim4hWatchList({ BTCUSDT: candles }, true);
    renderBullishReclaim4hWatchListHtml(model);
    const after = buildHistoricalReclaimChartMarkers("BTCUSDT", candles, true);
    assert.deepEqual(after, before);
  });

  it("watch list HTML has no RSI terms", () => {
    const candles = withCloseReclaimAt(baseSeries(90), 52);
    const model = buildBullishReclaim4hWatchList({ BTCUSDT: candles }, true);
    const html = renderBullishReclaim4hWatchListHtml(model);
    assert.ok(!/\bRSI\b/i.test(html));
    assert.ok(!/\bSRSI\b/i.test(html));
    assert.ok(!/divergence/i.test(html));
  });
});
