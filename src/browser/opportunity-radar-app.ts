import { BinanceFuturesOhlcvProvider } from "../providers/binance-ohlcv";
import type { Candle } from "../wave/types";
import type {
  OpportunityRadarSymbol,
  OpportunityRadarTimeframeId,
} from "../opportunity-radar/opportunity-radar-types";
import {
  createInMemoryOpportunityHistoryStore,
} from "../opportunity-radar/opportunity-radar-store";
import {
  loadOpportunityHistoryFromIdb,
  saveOpportunityHistoryToIdb,
} from "../opportunity-radar/opportunity-radar-idb";
import { buildStructuralSnapshotFromCandles } from "../opportunity-radar/opportunity-radar-structure";
import {
  buildEmptyOverviewModel,
  buildSymbolOverviewRow,
} from "../opportunity-radar/opportunity-radar-mtf-overview";
import type { OpportunityOverviewFilter } from "../opportunity-radar/opportunity-radar-mtf-overview-types";
import { scanOpportunityRadarOverview } from "../opportunity-radar/opportunity-radar-scan";
import {
  renderRadarOverviewHtml,
  renderSymbolOverviewDetailHtml,
} from "./opportunity-radar-page";
import {
  renderOpportunityCandleChart,
  type OpportunityChartHandle,
  type OpportunityChartLogicalRange,
} from "./opportunity-radar-charts";
import {
  isChartPanelHiddenInFocus,
  toggleChartFocus as toggleChartFocusState,
  type OrChartFocusState,
} from "./opportunity-radar-chart-focus";
import {
  buildSupplyDemandCandidatesByTimeframe,
  selectVisibleSupplyDemandCandidates,
} from "../opportunity-radar/opportunity-radar-supply-demand";
import {
  buildMarketContextSummary,
  fetchMarketOverviewBundle,
  type MarketContextSummary,
  type MarketOverviewBundle,
} from "../market-overview";
import {
  bindMarketOverviewInteractions,
  openMarketMetricChart,
  renderMarketOverviewSection,
  renderMarketOverviewUnavailable,
} from "./market-overview-page";
import {
  OR_RECLAIM_DESCRIPTIVE_PANEL_FLAG,
  buildBullishReclaimDescriptivePanelModel,
  buildHistoricalReclaimChartMarkers,
} from "../opportunity-radar/opportunity-radar-bullish-reclaim-descriptive-panel";
import type { BullishReclaim4hWatchListModel } from "../opportunity-radar/opportunity-radar-bullish-reclaim-watch-list";
import { bindOpportunityRadarSymbolRows } from "./opportunity-radar-symbol-selection";
import {
  beginCoinSwitchWatchListSession,
  canReuseWatchListOnSecondOverviewPaint,
  recordWatchListBuiltForCoinSwitch,
  resolveOverviewReclaimWatchList,
  type CoinSwitchWatchListSession,
} from "./opportunity-radar-watch-list-overview";

const provider = new BinanceFuturesOhlcvProvider();
const store = createInMemoryOpportunityHistoryStore();
let selectedSymbol: OpportunityRadarSymbol | null = null;
let activeFilter: OpportunityOverviewFilter = "ALL";
let overviewModel = buildEmptyOverviewModel();
let marketOverviewBundle: MarketOverviewBundle | null = null;
let marketContextSummary: MarketContextSummary | null = null;
let chartHandles: OpportunityChartHandle[] = [];
let detailChartSymbol: OpportunityRadarSymbol | null = null;
let maximizedTimeframe: OrChartFocusState = null;
let focusEscapeListenerBound = false;
const savedChartLogicalRanges = new Map<
  OpportunityRadarTimeframeId,
  OpportunityChartLogicalRange
>();
const candleCache = new Map<
  OpportunityRadarSymbol,
  Record<OpportunityRadarTimeframeId, Candle[]>
>();

function readReclaimPanelEnabledFromStorage(): boolean {
  try {
    return localStorage.getItem(OR_RECLAIM_DESCRIPTIVE_PANEL_FLAG) === "true";
  } catch {
    return false;
  }
}

function writeReclaimPanelEnabledToStorage(enabled: boolean): void {
  try {
    localStorage.setItem(OR_RECLAIM_DESCRIPTIVE_PANEL_FLAG, enabled ? "true" : "false");
  } catch {
    /* ignore */
  }
}

let reclaimDescriptivePanelEnabled = readReclaimPanelEnabledFromStorage();

let coinSwitchWatchListSession: CoinSwitchWatchListSession | null = null;

function host(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`missing #${id}`);
  }
  return el;
}

function setStatus(msg: string): void {
  const el = document.getElementById("or-status");
  if (el) {
    el.textContent = msg;
  }
}

function selectOpportunityRadarSymbol(symbol: OpportunityRadarSymbol): void {
  coinSwitchWatchListSession = beginCoinSwitchWatchListSession();
  selectedSymbol = symbol;
  paintOverview();
  void paintDetail().finally(() => {
    coinSwitchWatchListSession = null;
  });
}

function bindOverviewInteractions(): void {
  const main = host("or-main");
  bindOpportunityRadarSymbolRows(main, selectOpportunityRadarSymbol);
  for (const btn of main.querySelectorAll<HTMLButtonElement>("[data-or-filter]")) {
    btn.addEventListener("click", () => {
      activeFilter = (btn.dataset.orFilter as OpportunityOverviewFilter) ?? "ALL";
      paintOverview();
    });
  }
}

function paintMarketOverview(): void {
  const el = document.getElementById("or-market-host");
  if (!el) {
    return;
  }
  if (!marketOverviewBundle) {
    el.innerHTML = renderMarketOverviewUnavailable(
      "Market Overview unavailable — providers failed or still loading."
    );
    return;
  }
  el.innerHTML = renderMarketOverviewSection(marketOverviewBundle);
  void bindMarketOverviewInteractions((metricId) => {
    const label =
      metricId === "stablecoin_supply"
        ? "Stablecoin supply"
        : (marketOverviewBundle!.metrics.find((m) => m.id === metricId)?.label ??
          metricId);
    void openMarketMetricChart(metricId, label);
  });
}

function collect4hCandlesFromCache(): Partial<
  Record<OpportunityRadarSymbol, readonly Candle[]>
> {
  const out: Partial<Record<OpportunityRadarSymbol, readonly Candle[]>> = {};
  for (const [sym, byTf] of candleCache) {
    const c4 = byTf["4H"];
    if (c4?.length) {
      out[sym] = c4;
    }
  }
  return out;
}

type PaintOverviewOptions = {
  reclaimWatchList?: BullishReclaim4hWatchListModel;
};

function paintOverview(options?: PaintOverviewOptions): void {
  const resolved = resolveOverviewReclaimWatchList({
    candles4hBySymbol: collect4hCandlesFromCache(),
    panelEnabled: reclaimDescriptivePanelEnabled,
    optionalReuseModel: options?.reclaimWatchList,
  });
  if (resolved.builtFresh) {
    recordWatchListBuiltForCoinSwitch(
      coinSwitchWatchListSession,
      resolved.model,
      reclaimDescriptivePanelEnabled
    );
  }
  const reclaimWatchList = resolved.model;
  host("or-main").innerHTML = renderRadarOverviewHtml(
    overviewModel,
    selectedSymbol,
    activeFilter,
    marketContextSummary,
    reclaimWatchList
  );
  bindOverviewInteractions();
}

/** Keep overview trends aligned with detail when candles/snapshot are already available. */
function syncOverviewRowFromCandles(
  symbol: OpportunityRadarSymbol,
  byTf: Record<OpportunityRadarTimeframeId, Candle[]>
): void {
  const idx = overviewModel.rows.findIndex((r) => r.symbol === symbol);
  if (idx < 0) {
    return;
  }
  const existing = overviewModel.rows[idx]!;
  if (existing.scanStatus === "OK" && existing.structuralSnapshot) {
    return;
  }
  const snap = buildStructuralSnapshotFromCandles(byTf, symbol);
  const updated = buildSymbolOverviewRow({
    symbol,
    scanStatus: "OK",
    structuralSnapshot: snap,
    liveDetectedRecord: existing.liveDetectedRecord,
    latestStoredRecord: existing.latestStoredRecord,
  });
  overviewModel = {
    ...overviewModel,
    rows: overviewModel.rows.map((r, i) => (i === idx ? updated : r)),
  };
}

const CHART_TF_ORDER = ["4H", "1H", "15M", "5M"] as const;

function chartContainerId(tf: OpportunityRadarTimeframeId): string {
  return tf === "4H"
    ? "or-chart-4h"
    : tf === "1H"
      ? "or-chart-1h"
      : tf === "15M"
        ? "or-chart-15m"
        : "or-chart-5m";
}

function captureChartLogicalRangesFromHandles(): void {
  for (let i = 0; i < CHART_TF_ORDER.length; i++) {
    const tf = CHART_TF_ORDER[i]!;
    const range = chartHandles[i]?.getVisibleLogicalRange();
    if (range) {
      savedChartLogicalRanges.set(tf, range);
    }
  }
}

function applyChartFocusLayout(): void {
  const grid = document.querySelector(".or-charts-grid");
  if (grid) {
    grid.classList.toggle("or-charts-focus", maximizedTimeframe != null);
    for (const tf of CHART_TF_ORDER) {
      const mod = `or-charts-focus-${tf.toLowerCase()}`;
      grid.classList.toggle(mod, maximizedTimeframe === tf);
    }
  }
  for (let i = 0; i < CHART_TF_ORDER.length; i++) {
    const tf = CHART_TF_ORDER[i]!;
    const panel = document.getElementById(chartContainerId(tf));
    if (panel) {
      panel.classList.toggle(
        "or-chart-panel--hidden",
        isChartPanelHiddenInFocus(tf, maximizedTimeframe)
      );
      panel.classList.toggle("or-chart-panel--focus", maximizedTimeframe === tf);
    }
    const handle = chartHandles[i];
    handle?.setFocusButtonState(maximizedTimeframe === tf);
    handle?.resize();
    const range = savedChartLogicalRanges.get(tf);
    if (range) {
      handle?.setVisibleLogicalRange(range);
    }
  }
}

function onChartFocusToggle(tf: OpportunityRadarTimeframeId): void {
  captureChartLogicalRangesFromHandles();
  maximizedTimeframe = toggleChartFocusState(maximizedTimeframe, tf);
  applyChartFocusLayout();
}

function restoreChartFocusFromKeyboard(): void {
  if (!maximizedTimeframe) {
    return;
  }
  captureChartLogicalRangesFromHandles();
  maximizedTimeframe = null;
  applyChartFocusLayout();
}

function bindChartFocusEscapeOnce(): void {
  if (focusEscapeListenerBound) {
    return;
  }
  focusEscapeListenerBound = true;
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Escape" || !maximizedTimeframe) {
      return;
    }
    const target = ev.target;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement
    ) {
      return;
    }
    ev.preventDefault();
    restoreChartFocusFromKeyboard();
  });
}

async function paintDetail(): Promise<void> {
  const detailHost = host("or-detail-host");
  const sameSymbolRefresh =
    selectedSymbol !== null && selectedSymbol === detailChartSymbol;
  if (sameSymbolRefresh) {
    savedChartLogicalRanges.clear();
    for (let i = 0; i < CHART_TF_ORDER.length; i++) {
      const range = chartHandles[i]?.getVisibleLogicalRange();
      if (range) {
        savedChartLogicalRanges.set(CHART_TF_ORDER[i]!, range);
      }
    }
  } else {
    savedChartLogicalRanges.clear();
  }
  chartHandles.forEach((h) => h.remove());
  chartHandles = [];
  if (!selectedSymbol) {
    detailChartSymbol = null;
    detailHost.innerHTML =
      "<p class='or-muted'>Select a coin row to open detailed review.</p>";
    return;
  }
  if (!overviewModel.rows.some((r) => r.symbol === selectedSymbol)) {
    detailHost.innerHTML = "<p class='or-muted'>Symbol not in overview.</p>";
    return;
  }

  setStatus(`Loading charts for ${selectedSymbol}…`);
  let current = null;
  try {
    const cachedBefore = candleCache.get(selectedSymbol);
    const detailCacheHit = cachedBefore !== undefined;
    const byTf =
      cachedBefore ??
      (await (async () => {
        const { fetchOpportunityRadarCandles } = await import("../opportunity-radar");
        return fetchOpportunityRadarCandles(provider, selectedSymbol);
      })());
    candleCache.set(selectedSymbol, byTf);
    current = {
      evaluatedAtUtc: new Date().toISOString(),
      structuralSnapshot: buildStructuralSnapshotFromCandles(byTf, selectedSymbol),
    };
    syncOverviewRowFromCandles(selectedSymbol, byTf);
    if (
      canReuseWatchListOnSecondOverviewPaint(
        coinSwitchWatchListSession,
        detailCacheHit,
        reclaimDescriptivePanelEnabled
      ) &&
      coinSwitchWatchListSession?.model
    ) {
      paintOverview({ reclaimWatchList: coinSwitchWatchListSession.model });
    } else {
      paintOverview();
    }
  } catch (e) {
    setStatus(`Current market unavailable: ${e instanceof Error ? e.message : String(e)}`);
  }

  const row = overviewModel.rows.find((r) => r.symbol === selectedSymbol)!;
  const chartCandles = candleCache.get(selectedSymbol);
  detailHost.innerHTML = renderSymbolOverviewDetailHtml(row, current, marketContextSummary, {
    candlesByTf: chartCandles ?? null,
    reclaimDescriptivePanelEnabled,
  });
  if (chartCandles) {
    const candles4h = chartCandles["4H"] ?? [];
    const reclaimModel = buildBullishReclaimDescriptivePanelModel({
      symbol: selectedSymbol,
      candles4h,
      panelEnabled: reclaimDescriptivePanelEnabled,
    });
    const reclaimHistoricalMarkers = buildHistoricalReclaimChartMarkers(
      selectedSymbol,
      candles4h,
      reclaimDescriptivePanelEnabled
    );
    const annotationSnap =
      current?.structuralSnapshot ??
      row.structuralSnapshot ??
      buildStructuralSnapshotFromCandles(chartCandles, selectedSymbol);
    const sdByTf = buildSupplyDemandCandidatesByTimeframe(selectedSymbol, chartCandles);
    for (const tf of CHART_TF_ORDER) {
      const el = document.getElementById(chartContainerId(tf));
      if (el) {
        const restoredRange = sameSymbolRefresh
          ? (savedChartLogicalRanges.get(tf) ?? undefined)
          : undefined;
        const tfCandles = chartCandles[tf];
        const refClose = tfCandles[tfCandles.length - 1]?.close;
        const sdVisible = selectVisibleSupplyDemandCandidates(sdByTf[tf] ?? [], refClose);
        chartHandles.push(
          renderOpportunityCandleChart(
            el,
            tfCandles,
            annotationSnap.timeframes[tf],
            {
              ...(restoredRange !== undefined ? { initialLogicalRange: restoredRange } : {}),
              supplyDemandZones: sdVisible,
              isFocused: maximizedTimeframe === tf,
              onToggleFocus: () => onChartFocusToggle(tf),
              exportSymbol: selectedSymbol,
              reclaimResearchMarkers:
                tf === "4H" && reclaimDescriptivePanelEnabled
                  ? reclaimModel.chartMarkers
                  : null,
              reclaimHistoricalMarkers:
                tf === "4H" && reclaimDescriptivePanelEnabled
                  ? reclaimHistoricalMarkers
                  : null,
            }
          )
        );
      }
    }
    applyChartFocusLayout();
    bindChartFocusEscapeOnce();
  }
  detailChartSymbol = selectedSymbol;
  setStatus("Ready — manual review only.");
}

async function initMarketOverview(): Promise<void> {
  try {
    marketOverviewBundle = await fetchMarketOverviewBundle();
    marketContextSummary = buildMarketContextSummary(marketOverviewBundle);
    paintMarketOverview();
  } catch (e) {
    marketOverviewBundle = null;
    marketContextSummary = null;
    paintMarketOverview();
    const msg = e instanceof Error ? e.message : String(e);
    const el = document.getElementById("or-market-host");
    if (el) {
      el.innerHTML = renderMarketOverviewUnavailable(msg);
    }
  }
}

async function hydrateStore(): Promise<void> {
  const fromIdb = await loadOpportunityHistoryFromIdb();
  for (const r of fromIdb) {
    store.append(r);
  }
}

async function runScan(): Promise<void> {
  setStatus("Scanning 9 symbols (4H/1H/15M/5M)…");
  try {
    const result = await scanOpportunityRadarOverview(provider, store);
    overviewModel = result.overview;
    for (const [sym, candles] of result.candlesBySymbol) {
      candleCache.set(sym, candles);
    }
    paintOverview();
    let historyNote = "";
    try {
      await saveOpportunityHistoryToIdb(store.list());
    } catch (e) {
      historyNote = ` · History save failed: ${e instanceof Error ? e.message : String(e)}`;
    }
    const firstFetchErr = overviewModel.rows.find(
      (r) => r.scanStatus === "DATA_ERROR" && r.scanError
    )?.scanError;
    const errNote =
      firstFetchErr && overviewModel.dataStatus.includes("errors")
        ? ` · First error: ${firstFetchErr}`
        : "";
    setStatus(
      `Scan complete · ${overviewModel.dataStatus} · Duplicates skipped: ${result.skippedDuplicates}${errNote}${historyNote}.`
    );
    if (selectedSymbol) {
      void paintDetail();
    }
  } catch (e) {
    overviewModel = {
      ...overviewModel,
      dataStatus: `Scan failed · ${e instanceof Error ? e.message : String(e)}`,
    };
    paintOverview();
    setStatus(`Scan failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}

function bindReclaimPanelToggle(): void {
  const input = document.getElementById("or-reclaim-panel-toggle") as HTMLInputElement | null;
  if (!input) {
    return;
  }
  input.checked = reclaimDescriptivePanelEnabled;
  input.addEventListener("change", () => {
    reclaimDescriptivePanelEnabled = input.checked;
    writeReclaimPanelEnabledToStorage(reclaimDescriptivePanelEnabled);
    paintOverview();
    if (selectedSymbol) {
      void paintDetail();
    }
  });
}

export async function initOpportunityRadarApp(): Promise<void> {
  await hydrateStore();
  overviewModel = buildEmptyOverviewModel();
  overviewModel.dataStatus = "Scanning universe…";
  paintOverview();
  paintMarketOverview();
  bindReclaimPanelToggle();
  document.getElementById("or-scan-btn")?.addEventListener("click", () => {
    void runScan();
  });
  void initMarketOverview();
  await runScan();
}

void initOpportunityRadarApp().catch((e) => {
  setStatus(`Startup failed: ${e instanceof Error ? e.message : String(e)}`);
});
