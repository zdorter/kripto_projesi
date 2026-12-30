import type { Candle } from "../wave/types";
import type { OpportunityTimeframeStructureSnapshot } from "../opportunity-radar/opportunity-radar-types";
import type { SupplyDemandCandidate } from "../opportunity-radar/opportunity-radar-supply-demand-types";
import {
  buildChartAnnotationPlan,
  labelColorForStructure,
  significanceEmphasisClass,
} from "../opportunity-radar/opportunity-radar-chart-annotations";
import { attachSupplyDemandCanvasOverlay } from "./opportunity-radar-supply-demand-renderer";
import {
  maximizeAriaLabel,
  restoreAriaLabel,
} from "./opportunity-radar-chart-focus";
import {
  buildOpportunityChartPngFileName,
  canvasToPngBlob,
  compositeChartHostToCanvas,
  downloadPngBlob,
} from "./opportunity-radar-chart-export";
import type { OpportunityRadarSymbol } from "../opportunity-radar/opportunity-radar-types";
import {
  RECLAIM_HISTORICAL_DOT_COLOR,
  type ReclaimChartMarkerResearch,
  type ReclaimHistoricalChartMarker,
} from "../opportunity-radar/opportunity-radar-bullish-reclaim-descriptive-panel";
import {
  formatOpportunityChartLwcTickMark,
  formatOpportunityChartLwcTime,
} from "./opportunity-radar-chart-time-format";

declare const LightweightCharts: {
  createChart: (
    container: HTMLElement,
    options: Record<string, unknown>
  ) => {
    addCandlestickSeries: (opts: Record<string, unknown>) => {
      setData: (data: unknown[]) => void;
      setMarkers: (markers: unknown[]) => void;
      createPriceLine: (options: Record<string, unknown>) => {
        applyOptions: (o: unknown) => void;
      };
      priceToCoordinate: (price: number) => number | null;
    };
    addLineSeries: (opts: Record<string, unknown>) => {
      setData: (data: unknown[]) => void;
    };
    timeScale: () => {
      fitContent: () => void;
      setVisibleLogicalRange: (range: { from: number; to: number }) => void;
      getVisibleLogicalRange: () => { from: number; to: number } | null;
      timeToCoordinate: (time: number) => number | null;
      subscribeVisibleLogicalRangeChange: (handler: () => void) => void;
    };
    applyOptions: (opts: Record<string, unknown>) => void;
    remove: () => void;
    takeScreenshot?: () => HTMLCanvasElement;
    subscribeCrosshairMove?: (
      handler: (param: { time?: number }) => void
    ) => void;
  };
  LineStyle: { Dashed: number; Solid: number };
};

export interface OpportunityChartLogicalRange {
  from: number;
  to: number;
}

export const OPPORTUNITY_CHART_HOST_HEIGHT_NORMAL = 220;
export const OPPORTUNITY_CHART_HOST_HEIGHT_FOCUS = 520;

export interface OpportunityChartHandle {
  remove: () => void;
  getVisibleLogicalRange: () => OpportunityChartLogicalRange | null;
  setVisibleLogicalRange: (range: OpportunityChartLogicalRange | null) => void;
  resize: () => void;
  setFocusButtonState: (isMaximized: boolean) => void;
}

/** Default number of most recent candles shown on first render (symbol/timeframe change). */
export const OPPORTUNITY_CHART_DEFAULT_VISIBLE_CANDLES = 60;

export function recentCandleLogicalVisibleRange(
  candleCount: number,
  windowSize: number = OPPORTUNITY_CHART_DEFAULT_VISIBLE_CANDLES
): OpportunityChartLogicalRange | null {
  if (candleCount <= 0) {
    return null;
  }
  const bars = Math.min(windowSize, candleCount);
  return {
    from: candleCount - bars,
    to: candleCount - 1,
  };
}

function applyLogicalVisibleRange(
  chart: ReturnType<typeof LightweightCharts.createChart>,
  range: OpportunityChartLogicalRange | null
): void {
  if (!range) {
    chart.timeScale().fitContent();
    return;
  }
  chart.timeScale().setVisibleLogicalRange(range);
}

const COLORS = {
  bull: "#6ec9b8",
  bear: "#e88a8a",
  neut: "#8b98a8",
  comparison: "#6a7585",
  break: "#e8b84a",
  sh: "#5b9cf5",
  sl: "#c678dd",
  connectorHigh: "rgba(110, 201, 184, 0.45)",
  connectorLow: "rgba(232, 138, 138, 0.45)",
};

function trendTitleClass(trend: string): string {
  return trend === "BULLISH"
    ? "or-chart-title-bull"
    : trend === "BEARISH"
      ? "or-chart-title-bear"
      : "or-chart-title-neut";
}

function appendStructureFoot(parent: HTMLElement, foot: ReturnType<typeof buildChartAnnotationPlan>["structureFoot"]): void {
  const el = document.createElement("div");
  el.className = "or-chart-structure-foot";

  const structure = document.createElement("div");
  structure.className = "or-chart-foot-line or-chart-foot-structure";
  structure.textContent = `Structure · ${foot.structureHeadline}`;
  el.appendChild(structure);

  for (const block of [foot.highPairText, foot.lowPairText, foot.activeLegText]) {
    const lines = block.split("\n");
    const row = document.createElement("div");
    row.className = "or-chart-foot-line";
    const title = document.createElement("span");
    title.className = "or-chart-foot-k";
    title.textContent = `${lines[0]} `;
    const val = document.createElement("span");
    val.className = "or-chart-foot-v";
    val.textContent = lines[1] ?? "";
    const bandMatch = (lines[1] ?? "").match(/\b(MICRO|LOCAL|STRUCTURAL|EXTENDED)\b/);
    if (bandMatch) {
      val.classList.add(significanceEmphasisClass(bandMatch[1]));
    }
    row.appendChild(title);
    row.appendChild(val);
    el.appendChild(row);
  }

  const rule = document.createElement("div");
  rule.className = "or-chart-foot-line or-chart-foot-rule";
  rule.textContent = foot.trendRuleText;
  el.appendChild(rule);

  const last = document.createElement("div");
  last.className = "or-chart-foot-line or-chart-foot-muted";
  last.textContent = foot.lastSwingText;
  el.appendChild(last);

  parent.appendChild(el);
}

export type OpportunityChartLwcMarker = {
  time: number;
  position: "aboveBar" | "belowBar";
  color: string;
  shape: "circle" | "square";
  text: string;
};

/** Research-only reclaim overlay markers (4H); does not modify MSL annotation plan. */
export function appendReclaimResearchLwcMarkers(
  lwcMarkers: OpportunityChartLwcMarker[],
  timeframeId: string,
  reclaim: ReclaimChartMarkerResearch | null | undefined,
  history: readonly ReclaimHistoricalChartMarker[] | null | undefined
): OpportunityChartLwcMarker[] {
  if (timeframeId !== "4H") {
    return lwcMarkers;
  }
  const out = [...lwcMarkers];
  if (reclaim) {
    out.push(
      {
        time: reclaim.rTimeSec,
        position: "aboveBar",
        color: "#c678dd",
        shape: "circle",
        text: "R",
      },
      {
        time: reclaim.gTimeSec,
        position: "belowBar",
        color: "#98c379",
        shape: "circle",
        text: "G",
      }
    );
  }
  if (history?.length) {
    // LWC renders shape + text separately; empty text avoids a second small glyph (Phase 16).
    for (const h of history) {
      out.push({
        time: h.gTimeSec,
        position: "belowBar",
        color: RECLAIM_HISTORICAL_DOT_COLOR,
        shape: "circle",
        text: "",
      });
    }
  }
  return out;
}

export function renderOpportunityCandleChart(
  container: HTMLElement,
  candles: readonly Candle[],
  tfSnapshot: OpportunityTimeframeStructureSnapshot,
  options?: {
    initialLogicalRange?: OpportunityChartLogicalRange | null;
    supplyDemandZones?: readonly SupplyDemandCandidate[];
    onToggleFocus?: () => void;
    isFocused?: boolean;
    exportSymbol?: OpportunityRadarSymbol | null;
    /** Research-only R/G reclaim markers on 4H (does not alter MSL annotations). */
    reclaimResearchMarkers?: ReclaimChartMarkerResearch | null;
    /** Historical CLOSE_RECLAIM dots below G candles (4H, research flag). */
    reclaimHistoricalMarkers?: readonly ReclaimHistoricalChartMarker[] | null;
  }
): OpportunityChartHandle {
  container.innerHTML = "";
  container.dataset.orChartTf = tfSnapshot.timeframeId;
  const plan = buildChartAnnotationPlan(tfSnapshot, candles);

  const head = document.createElement("div");
  head.className = "or-chart-head";
  const headMain = document.createElement("div");
  headMain.className = "or-chart-head-main";
  const label = document.createElement("div");
  label.className = `or-chart-title ${trendTitleClass(plan.trendContext)}`;
  label.textContent = `${tfSnapshot.timeframeId} · ${plan.trendContext}`;
  const sub = document.createElement("div");
  sub.className = "or-chart-sub";
  sub.textContent = plan.explanationText;
  const inspectTime = document.createElement("div");
  inspectTime.className = "or-chart-inspect-time";
  inspectTime.setAttribute("aria-live", "polite");
  headMain.appendChild(label);
  headMain.appendChild(sub);
  headMain.appendChild(inspectTime);
  head.appendChild(headMain);

  const headActions = document.createElement("div");
  headActions.className = "or-chart-head-actions";

  const downloadBtn = document.createElement("button");
  downloadBtn.type = "button";
  downloadBtn.className = "or-chart-download-btn";
  downloadBtn.dataset.orChartAction = "download";
  downloadBtn.textContent = "⬇";
  downloadBtn.title = "Grafik görselini indir";
  downloadBtn.hidden = !(options?.isFocused ?? false);

  const focusBtn = document.createElement("button");
  focusBtn.type = "button";
  focusBtn.className = "or-chart-focus-btn";
  focusBtn.dataset.orChartAction = "focus";
  focusBtn.title = "Grafiği büyüt";
  const tfId = tfSnapshot.timeframeId;
  downloadBtn.setAttribute("aria-label", `${tfId} grafiğini indir`);

  const setFocusBtnUi = (isMaximized: boolean) => {
    focusBtn.textContent = isMaximized ? "×" : "⛶";
    focusBtn.dataset.orChartAction = isMaximized ? "restore" : "focus";
    focusBtn.setAttribute(
      "aria-label",
      isMaximized ? restoreAriaLabel(tfId) : maximizeAriaLabel(tfId)
    );
    focusBtn.setAttribute("aria-pressed", isMaximized ? "true" : "false");
    downloadBtn.hidden = !isMaximized;
  };
  setFocusBtnUi(options?.isFocused ?? false);
  focusBtn.addEventListener("click", () => {
    options?.onToggleFocus?.();
  });
  headActions.appendChild(downloadBtn);
  headActions.appendChild(focusBtn);
  head.appendChild(headActions);
  container.appendChild(head);

  const host = document.createElement("div");
  host.className = "or-chart-host";
  container.appendChild(host);

  const measureChartSize = (): { width: number; height: number } => ({
    width: host.clientWidth || 400,
    height: host.clientHeight || OPPORTUNITY_CHART_HOST_HEIGHT_NORMAL,
  });

  const chart = LightweightCharts.createChart(host, {
    layout: { background: { color: "#1a222d" }, textColor: "#e8edf4" },
    grid: { vertLines: { color: "#2a3544" }, horzLines: { color: "#2a3544" } },
    width: measureChartSize().width,
    height: measureChartSize().height,
    localization: {
      timeFormatter: formatOpportunityChartLwcTime,
    },
    timeScale: {
      rightOffset: 10,
      timeVisible: true,
      secondsVisible: false,
      tickMarkFormatter: formatOpportunityChartLwcTickMark,
    },
  });
  const series = chart.addCandlestickSeries({
    upColor: "#26a69a",
    downColor: "#ef5350",
    borderVisible: false,
    wickUpColor: "#26a69a",
    wickDownColor: "#ef5350",
  });
  series.setData(
    candles.map((c) => ({
      time: Math.floor(c.time / 1000),
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }))
  );

  if (typeof chart.subscribeCrosshairMove === "function") {
    chart.subscribeCrosshairMove((param) => {
      if (param.time == null) {
        inspectTime.textContent = "";
        return;
      }
      inspectTime.textContent = formatOpportunityChartLwcTime(param.time);
    });
  }

  for (const conn of plan.connectors) {
    const line = chart.addLineSeries({
      color: conn.kind === "HIGH_PAIR" ? COLORS.connectorHigh : COLORS.connectorLow,
      lineWidth: 1,
      lineStyle: LightweightCharts.LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    line.setData([
      { time: conn.fromTimeSec, value: conn.fromPrice },
      { time: conn.toTimeSec, value: conn.toPrice },
    ]);
  }

  let lwcMarkers = plan.markers.map((m) => {
    let color = COLORS.neut;
    if (m.role === "break_event") {
      color = COLORS.break;
    } else if (m.role === "comparison") {
      color = COLORS.comparison;
    } else {
      const tone = labelColorForStructure(m.label);
      color = tone === "bull" ? COLORS.bull : tone === "bear" ? COLORS.bear : COLORS.neut;
    }
    return {
      time: m.timeSec,
      position: m.side === "high" ? "aboveBar" : "belowBar",
      color,
      shape: m.role === "latest_labeled" ? "circle" : "square",
      text: m.label,
    };
  });
  lwcMarkers = appendReclaimResearchLwcMarkers(
    lwcMarkers,
    tfSnapshot.timeframeId,
    options?.reclaimResearchMarkers,
    options?.reclaimHistoricalMarkers
  );
  series.setMarkers(lwcMarkers);

  for (const pl of plan.priceLines) {
    series.createPriceLine({
      price: pl.price,
      color: pl.kind === "SH" ? COLORS.sh : COLORS.sl,
      lineWidth: 1,
      lineStyle: 2,
      axisLabelVisible: true,
      title: "",
    });
  }

  const initialRange =
    options?.initialLogicalRange !== undefined
      ? options.initialLogicalRange
      : recentCandleLogicalVisibleRange(candles.length);
  applyLogicalVisibleRange(chart, initialRange);

  appendStructureFoot(container, plan.structureFoot);

  const sdZones = options?.supplyDemandZones ?? [];
  let sdOverlay: { remove: () => void; redraw: () => void } | null = null;
  if (sdZones.length > 0) {
    sdOverlay = attachSupplyDemandCanvasOverlay(host, chart, series, candles, () => sdZones);
    const ts = chart.timeScale();
    if (typeof ts.subscribeVisibleLogicalRangeChange === "function") {
      ts.subscribeVisibleLogicalRangeChange(() => {
        sdOverlay?.redraw();
      });
    }
  }

  let resizeRaf = 0;
  const syncChartSize = () => {
    const { width, height } = measureChartSize();
    chart.applyOptions({ width, height });
    sdOverlay?.redraw();
  };
  const ro = new ResizeObserver(() => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(syncChartSize);
  });
  ro.observe(host);

  downloadBtn.addEventListener("click", () => {
    sdOverlay?.redraw();
    const usedScreenshotApi = typeof chart.takeScreenshot === "function";
    const shot = usedScreenshotApi
      ? chart.takeScreenshot!()
      : compositeChartHostToCanvas(host);
    if (!shot) {
      return;
    }
    const overlayCanvas = host.querySelector<HTMLCanvasElement>("canvas.or-sd-overlay");
    let exportCanvas = shot;
    if (
      usedScreenshotApi &&
      overlayCanvas &&
      overlayCanvas.width > 0 &&
      overlayCanvas.height > 0
    ) {
      const merged = document.createElement("canvas");
      merged.width = shot.width;
      merged.height = shot.height;
      const mctx = merged.getContext("2d");
      if (mctx) {
        mctx.drawImage(shot, 0, 0);
        mctx.drawImage(overlayCanvas, 0, 0, merged.width, merged.height);
        exportCanvas = merged;
      }
    }
    void canvasToPngBlob(exportCanvas).then((blob) => {
      if (!blob) {
        return;
      }
      const sym = options?.exportSymbol ?? "chart";
      downloadPngBlob(blob, buildOpportunityChartPngFileName(sym, tfId));
    });
  });

  return {
    getVisibleLogicalRange() {
      return chart.timeScale().getVisibleLogicalRange();
    },
    setVisibleLogicalRange(range: OpportunityChartLogicalRange | null) {
      applyLogicalVisibleRange(chart, range);
      sdOverlay?.redraw();
    },
    resize() {
      syncChartSize();
    },
    setFocusButtonState(isMaximized: boolean) {
      setFocusBtnUi(isMaximized);
    },
    remove() {
      cancelAnimationFrame(resizeRaf);
      sdOverlay?.remove();
      ro.disconnect();
      chart.remove();
      container.innerHTML = "";
    },
  };
}
