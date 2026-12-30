import type { Candle } from "../wave/types";
import type {
  ChartOverlayMarkerV1,
  ChartOverlayPriceLineV1,
  ChartOverlayVisibilityV1,
  MarketStructureChartOverlayProjectionV1,
} from "../wave/market-structure/market-structure-chart-overlay-types";
import {
  buildCandleInspectorModel,
  formatCandleInspectorHtml,
} from "./market-structure-ui-education-presenter";
import type { MarketStructureUiStructurePointRow } from "./market-structure-ui-education-types";
import {
  cullStructureLabelMarkersForViewport,
  prioritizePriceLinesNearPrice,
} from "../wave/market-structure/market-structure-chart-overlay";
import type { MarketStructureEducationalStructuralLevelOverlay } from "../wave/market-structure/market-structure-educational-structural-level-overlay-types";
import type { EducationalStructuralOverlayLevel } from "../wave/market-structure/market-structure-educational-structural-level-overlay-types";
import {
  colorRoleToCss,
  augmentSwingLevelsForChartDisplay,
  filterOverlayLevelsForChart,
  formatContextBadgeText,
  formatEducationalOverlayLevelTooltip,
  formatHtfTrendBadgeText,
  formatLtfTrendBadgeText,
  readEducationalStructureOverlayVisibilityFromDom,
} from "./market-structure-ui-educational-structural-level-overlay";
import type { MarketStructureEducationalStructuralChartAnnotation } from "../wave/market-structure/market-structure-educational-structural-chart-annotation-types";
import type {
  EducationalMtfVisualizationModel,
  UiEducationalMtfVisualizationVisibility,
} from "./market-structure-ui-educational-mtf-visualization-types";
import {
  filterOverlayLevelsForEducationalMtf,
  resolveOverlayEnabledForMtf,
} from "./market-structure-ui-educational-mtf-visualization";
import type { UiEducationalStructureOverlayVisibility } from "./market-structure-ui-educational-structural-level-overlay-types";
import type { MarketStructureEducationalElliottFibonacciContext } from "../wave/market-structure/market-structure-educational-elliott-fibonacci-context-types";
import {
  EDUCATIONAL_FIB_LINE_COLOR,
  fibLevelsForChart,
  readEducationalElliottFibonacciVisibilityFromDom,
} from "./market-structure-ui-educational-elliott-fibonacci-context";
import type { UiEducationalElliottFibonacciVisibility } from "./market-structure-ui-educational-elliott-fibonacci-context-types";
import { readEducationalMasterModesFromDom } from "./market-structure-ui-educational-mode-consolidation";
import {
  filterOverlayLevelsForStructurePresentation,
  filterProjectionMarkersForStructurePresentation,
  filterProjectionPriceLinesForStructurePresentation,
  lwcMarkerPositionForStructureMarker,
  structureMarkerDisplayShape,
} from "./market-structure-ui-chart-visual-hierarchy";
import { applyEducational1hStructureMarkerFocus } from "./market-structure-ui-educational-1h-structure-focus";
import {
  resolveStructureChartPresentationPolicy,
  type StructureChartPresentationPolicy,
} from "./market-structure-ui-chart-visual-hierarchy-types";

declare global {
  interface Window {
    LightweightCharts?: {
      createChart: (
        container: HTMLElement,
        options: Record<string, unknown>
      ) => LwcChart;
      CrosshairMode: { Normal: number };
    };
  }
}

interface LwcChart {
  addCandlestickSeries: (options: Record<string, unknown>) => LwcCandleSeries;
  timeScale: () => {
    fitContent: () => void;
    timeToCoordinate: (time: LwcTime) => number | null;
    setVisibleRange: (range: { from: LwcTime; to: LwcTime }) => void;
    subscribeVisibleTimeRangeChange: (cb: () => void) => void;
  };
  subscribeCrosshairMove: (
    cb: (param: { time?: LwcTime; point?: { x: number; y: number } }) => void
  ) => void;
  subscribeClick: (cb: (param: { time?: LwcTime }) => void) => void;
  remove: () => void;
  resize: (w: number, h: number) => void;
}

interface LwcCandleSeries {
  setData: (data: LwcCandle[]) => void;
  setMarkers: (markers: LwcMarker[]) => void;
  createPriceLine: (options: Record<string, unknown>) => { applyOptions: (o: unknown) => void };
  priceToCoordinate: (price: number) => number | null;
}

type LwcTime = number;
type LwcCandle = {
  time: LwcTime;
  open: number;
  high: number;
  low: number;
  close: number;
};

type LwcMarker = {
  time: LwcTime;
  position: "aboveBar" | "belowBar" | "inBar";
  color: string;
  shape: "circle" | "square" | "arrowUp" | "arrowDown";
  text?: string;
};

export interface MarketStructureUiChartVisibility extends ChartOverlayVisibilityV1 {}

const COLORS = {
  structure: "#8b98a8",
  protected: "#5b9cf5",
  breakUp: "#26a69a",
  breakDown: "#ef5350",
  liquidity: "#c9a227",
  htfLiquidity: "#9b87f5",
  mss: "#7c8699",
  touch: "#8b98a8",
  sweep: "#e8b84a",
  taken: "#ef5350",
  reclaim: "#5b9cf5",
  evalLine: "#9b87f5",
};

let chart: LwcChart | null = null;
let candleSeries: LwcCandleSeries | null = null;
let evalCanvas: HTMLCanvasElement | null = null;
let priceLineHandles: ReturnType<LwcCandleSeries["createPriceLine"]>[] = [];
let eduPriceLineHandles: ReturnType<LwcCandleSeries["createPriceLine"]>[] = [];
let eduFibPriceLineHandles: ReturnType<LwcCandleSeries["createPriceLine"]>[] = [];
let lastEducationalOverlay: MarketStructureEducationalStructuralLevelOverlay | null = null;
let lastEducationalAnnotation: MarketStructureEducationalStructuralChartAnnotation | null = null;
let lastEducationalElliottFibonacci: MarketStructureEducationalElliottFibonacciContext | null = null;
let lastEfiVisibility: UiEducationalElliottFibonacciVisibility | null = null;
let lastEduOverlayVisibility: UiEducationalStructureOverlayVisibility | null = null;
let lastEduChartLevels: EducationalStructuralOverlayLevel[] = [];
let lastMtfModel: EducationalMtfVisualizationModel | null = null;
let lastMtfVisibility: UiEducationalMtfVisualizationVisibility = {
  masterEnabled: false,
  htfLevels: false,
  ltfStructure: false,
  structureLabels: false,
  bosChoch: false,
  protectedLevels: false,
  majorLevels: false,
  location: false,
  scenario: false,
  transition: false,
  review: false,
  planning: false,
  fibonacci: false,
  elliott: false,
};
let lastProjection: MarketStructureChartOverlayProjectionV1 | null = null;
let lastVisibility: MarketStructureUiChartVisibility | null = null;
let lastCandles: readonly Candle[] = [];
let lastStructurePoints: readonly MarketStructureUiStructurePointRow[] = [];
let lastChartTimeframeId = "1H";
let lastPresentationPolicy: StructureChartPresentationPolicy | null = null;
let selectedPivotIndex: number | null = null;

export function getLastStructureChartPresentationPolicy(): StructureChartPresentationPolicy | null {
  return lastPresentationPolicy;
}
let crosshairBound = false;
let clickBound = false;
const selectionListeners = new Set<(pivotIndex: number | null) => void>();

export function subscribeStructurePointSelection(
  listener: (pivotIndex: number | null) => void
): () => void {
  selectionListeners.add(listener);
  return () => selectionListeners.delete(listener);
}

function notifySelection(pivotIndex: number | null): void {
  selectedPivotIndex = pivotIndex;
  for (const fn of selectionListeners) {
    fn(pivotIndex);
  }
  highlightSelectedStructureRow();
}

function pivotIndexForTimeSec(tSec: LwcTime): number | null {
  for (let i = 0; i < lastCandles.length; i++) {
    if (lwcTimeMsToSec(lastCandles[i]!.time) === tSec) {
      return i;
    }
  }
  return null;
}

function structurePivotAtTimeSec(tSec: LwcTime): number | null {
  const direct = lastStructurePoints.find((r) => lwcTimeMsToSec(r.timeMs) === tSec);
  if (direct) {
    return direct.pivotIndex;
  }
  return pivotIndexForTimeSec(tSec);
}

export function focusStructurePoint(pivotIndex: number): void {
  const candle = lastCandles[pivotIndex];
  if (!candle || !chart) {
    return;
  }
  notifySelection(pivotIndex);
  const t = lwcTimeMsToSec(candle.time);
  const windowSec = 3600 * 48;
  chart.timeScale().setVisibleRange({ from: t - windowSec, to: t + windowSec });
  updateInspectorForPivot(pivotIndex);
  rerenderMarkersWithSelection();
}

function updateInspectorForPivot(pivotIndex: number, tooltipEl?: HTMLElement): void {
  const el = tooltipEl ?? document.getElementById("msl-candle-inspector");
  if (!el) {
    return;
  }
  const model = buildCandleInspectorModel({
    candles: lastCandles,
    pivotIndex,
    timeframeId: lastChartTimeframeId,
    structurePoints: lastStructurePoints,
    projection: lastProjection,
  });
  el.textContent = model ? formatCandleInspectorHtml(model) : "";
}

function highlightSelectedStructureRow(): void {
  const rows = document.querySelectorAll("[data-structure-pivot]");
  for (const row of rows) {
    const el = row as HTMLElement;
    const pi = Number(el.dataset.structurePivot);
    el.classList.toggle("structure-row-selected", selectedPivotIndex === pi);
  }
}

function currentPresentationPolicy(): StructureChartPresentationPolicy {
  const policy = resolveStructureChartPresentationPolicy({
    masterModes: readEducationalMasterModesFromDom(),
    chartTimeframeId: lastChartTimeframeId,
  });
  lastPresentationPolicy = policy;
  return policy;
}

function rerenderMarkersWithSelection(): void {
  if (!candleSeries || !lastProjection || !lastVisibility) {
    return;
  }
  const policy = currentPresentationPolicy();
  const { markers, priceLines } = applyVisibilityFilter(
    lastProjection,
    lastVisibility,
    policy
  );
  const structurePeersByTime = new Map<number, ChartOverlayMarkerV1[]>();
  for (const m of markers) {
    if (m.category !== "STRUCTURE") {
      continue;
    }
    const list = structurePeersByTime.get(m.time) ?? [];
    list.push(m);
    structurePeersByTime.set(m.time, list);
  }
  const lwcMarkers: LwcMarker[] = markers.map((m) => ({
    time: lwcTimeMsToSec(m.time),
    position: lwcMarkerPositionForStructureMarker(m, structurePeersByTime.get(m.time) ?? []),
    color: markerColor(m),
    shape: markerShape(m),
    text: m.label.length <= 6 ? m.label : undefined,
  }));
  if (selectedPivotIndex != null) {
    const c = lastCandles[selectedPivotIndex];
    if (c) {
      lwcMarkers.push({
        time: lwcTimeMsToSec(c.time),
        position: "inBar",
        color: "#ffffff",
        shape: "square",
        text: "•",
      });
    }
  }
  candleSeries.setMarkers(lwcMarkers);
  clearPriceLines();
  for (const pl of priceLines) {
    const color =
      pl.category === "PROTECTED"
        ? COLORS.protected
        : pl.category === "HTF_CONTEXT"
          ? COLORS.htfLiquidity
          : pl.category === "BREAK"
            ? COLORS.structure
            : COLORS.liquidity;
    const handle = candleSeries.createPriceLine({
      price: pl.price,
      color,
      lineWidth: pl.kind === "BREAK_REFERENCE" ? 1 : 2,
      lineStyle: pl.kind === "BREAK_REFERENCE" ? 2 : 0,
      axisLabelVisible: pl.kind !== "BREAK_REFERENCE",
      title: pl.label,
    });
    priceLineHandles.push(handle);
  }
}

function lwcTimeMsToSec(timeMs: number): LwcTime {
  return Math.floor(timeMs / 1000);
}

function candleToLwc(c: Candle): LwcCandle {
  return {
    time: lwcTimeMsToSec(c.time),
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
  };
}

function ensureChart(container: HTMLElement, overlayCanvasHost: HTMLElement): void {
  if (chart && candleSeries) {
    return;
  }
  const LWC = window.LightweightCharts;
  if (!LWC) {
    throw new Error("LightweightCharts not loaded");
  }
  chart = LWC.createChart(container, {
    layout: {
      background: { color: "#1a222d" },
      textColor: "#8b98a8",
    },
    grid: {
      vertLines: { color: "#2a3544" },
      horzLines: { color: "#2a3544" },
    },
    crosshair: { mode: LWC.CrosshairMode.Normal },
    rightPriceScale: { borderColor: "#2a3544" },
    timeScale: {
      borderColor: "#2a3544",
      timeVisible: true,
      secondsVisible: false,
    },
  });
  candleSeries = chart.addCandlestickSeries({
    upColor: "#26a69a",
    downColor: "#ef5350",
    borderVisible: false,
    wickUpColor: "#26a69a",
    wickDownColor: "#ef5350",
  });

  evalCanvas = document.createElement("canvas");
  evalCanvas.style.position = "absolute";
  evalCanvas.style.left = "0";
  evalCanvas.style.top = "0";
  evalCanvas.style.pointerEvents = "none";
  evalCanvas.style.width = "100%";
  evalCanvas.style.height = "100%";
  overlayCanvasHost.style.position = "relative";
  overlayCanvasHost.appendChild(evalCanvas);

  chart.timeScale().subscribeVisibleTimeRangeChange(() => {
    drawEvalVerticalLine();
  });
}

function clearPriceLines(): void {
  for (const h of priceLineHandles) {
    h.applyOptions({ lineVisible: false, axisLabelVisible: false });
  }
  priceLineHandles = [];
}

function clearEducationalPriceLines(): void {
  for (const h of eduPriceLineHandles) {
    h.applyOptions({ lineVisible: false, axisLabelVisible: false });
  }
  eduPriceLineHandles = [];
}

function clearEducationalFibPriceLines(): void {
  for (const h of eduFibPriceLineHandles) {
    h.applyOptions({ lineVisible: false, axisLabelVisible: false });
  }
  eduFibPriceLineHandles = [];
}

function applyEducationalStructuralOverlay(): void {
  clearEducationalPriceLines();
  lastEduChartLevels = [];
  const legacyVis = lastEduOverlayVisibility ?? {
    overlayEnabled: false,
    majorStructureLevels: true,
  };
  const resolvedVis = resolveOverlayEnabledForMtf(legacyVis, lastMtfVisibility);
  if (!candleSeries || !lastEducationalOverlay || !resolvedVis.overlayEnabled) {
    drawOverlayCanvas();
    return;
  }
  const policy = currentPresentationPolicy();
  const wrap = evalCanvas?.parentElement;
  const narrow = (wrap?.clientWidth ?? 800) < 640;
  const baseLevels = lastMtfVisibility.masterEnabled
    ? filterOverlayLevelsForEducationalMtf(
        lastEducationalOverlay,
        lastMtfVisibility,
        legacyVis,
        { narrowLabels: narrow }
      )
    : filterOverlayLevelsForChart(lastEducationalOverlay, resolvedVis, {
        narrowLabels: narrow,
      });
  const augmented = augmentSwingLevelsForChartDisplay(
    baseLevels,
    lastEducationalAnnotation,
    legacyVis,
    lastChartTimeframeId,
    { narrowLabels: narrow, overlay: lastEducationalOverlay }
  );
  const { visible: hierarchyLevels } = filterOverlayLevelsForStructurePresentation(
    augmented,
    policy,
    {
      liquidityOverlayEnabled: lastVisibility?.liquidity === true,
      protectedOverlayEnabled: lastVisibility?.protected === true,
    }
  );
  lastEduChartLevels = hierarchyLevels;
  for (const level of lastEduChartLevels) {
    const handle = candleSeries.createPriceLine({
      price: level.price!,
      color: colorRoleToCss(level.colorRole),
      lineWidth: level.kind === "CURRENT" ? 2 : 1,
      lineStyle: level.kind === "CURRENT" ? 0 : 2,
      axisLabelVisible: true,
      title: level.shortLabel,
    });
    eduPriceLineHandles.push(handle);
  }
  drawOverlayCanvas();
}

function applyEducationalElliottFibonacciOverlay(): void {
  clearEducationalFibPriceLines();
  if (!candleSeries || !lastEducationalElliottFibonacci || !lastEfiVisibility?.enabled) {
    drawOverlayCanvas();
    return;
  }
  const policy = lastPresentationPolicy ?? currentPresentationPolicy();
  const maxFib = policy.minimalStructureView ? 8 : 12;
  const levels = fibLevelsForChart(lastEducationalElliottFibonacci, lastEfiVisibility, {
    maxLevels: maxFib,
    chartTimeframeId: lastChartTimeframeId as "1H" | "4H" | "15M",
  });
  for (const level of levels) {
    const handle = candleSeries.createPriceLine({
      price: level.price,
      color: EDUCATIONAL_FIB_LINE_COLOR,
      lineWidth: 1,
      lineStyle: 2,
      axisLabelVisible: true,
      title: `Fib ${level.ratio}`,
    });
    eduFibPriceLineHandles.push(handle);
  }
  drawOverlayCanvas();
}

function markerColor(m: ChartOverlayMarkerV1): string {
  if (m.category === "BREAK") {
    return m.metadata.direction === "UP" ? COLORS.breakUp : COLORS.breakDown;
  }
  if (m.category === "MSS") {
    return COLORS.mss;
  }
  if (m.category === "LIQUIDITY_EVENT") {
    if (m.kind === "Sweep") return COLORS.sweep;
    if (m.kind === "Taken") return COLORS.taken;
    if (m.kind === "Reclaim") return COLORS.reclaim;
    return COLORS.touch;
  }
  return COLORS.structure;
}

function markerShape(m: ChartOverlayMarkerV1): LwcMarker["shape"] {
  return structureMarkerDisplayShape(m);
}

function applyVisibilityFilter(
  projection: MarketStructureChartOverlayProjectionV1,
  visibility: MarketStructureUiChartVisibility,
  policy: StructureChartPresentationPolicy = resolveStructureChartPresentationPolicy({
    masterModes: readEducationalMasterModesFromDom(),
    chartTimeframeId: lastChartTimeframeId,
  })
): {
  markers: ChartOverlayMarkerV1[];
  priceLines: ChartOverlayPriceLineV1[];
} {
  let markers = [...projection.markers];
  let priceLines = [...projection.priceLines];

  if (!visibility.structure) {
    markers = markers.filter((m) => m.category !== "STRUCTURE");
  }
  if (!visibility.protected) {
    priceLines = priceLines.filter((p) => p.category !== "PROTECTED");
  }
  if (!visibility.breakEvents) {
    markers = markers.filter((m) => m.category !== "BREAK");
    priceLines = priceLines.filter(
      (p) => p.category !== "BREAK" && p.kind !== "BREAK_REFERENCE"
    );
  }
  if (!visibility.liquidity) {
    priceLines = priceLines.filter((p) => p.category !== "LIQUIDITY");
  }
  if (!visibility.liquidityEvents) {
    markers = markers.filter((m) => m.category !== "LIQUIDITY_EVENT");
  }
  if (!visibility.mss) {
    markers = markers.filter((m) => m.category !== "MSS");
  }
  if (!visibility.htfContext) {
    priceLines = priceLines.filter((p) => p.category !== "HTF_CONTEXT");
  }

  markers = filterProjectionMarkersForStructurePresentation(markers, policy);
  if (policy.minimalStructureView && policy.chartTimeframeId === "1H") {
    markers = applyEducational1hStructureMarkerFocus(markers);
  }
  priceLines = filterProjectionPriceLinesForStructurePresentation(priceLines, policy, {
    liquidityEnabled: visibility.liquidity,
    protectedEnabled: visibility.protected,
    htfContextEnabled: visibility.htfContext,
  });

  const last = lastCandles[lastCandles.length - 1];
  const mid =
    last !== undefined ? (last.high + last.low) / 2 : markers[0]?.price ?? 0;
  priceLines = prioritizePriceLinesNearPrice(priceLines, mid, 120);

  const from = lastCandles[0]?.time ?? 0;
  const to = last?.time ?? from;
  const labelCap = policy.minimalStructureView
    ? policy.maxStructureLabelMarkers
    : 80;
  markers = cullStructureLabelMarkersForViewport(markers, from, to, labelCap);

  return { markers, priceLines };
}

function drawOverlayCanvas(): void {
  if (!chart || !evalCanvas) {
    return;
  }
  const wrap = evalCanvas.parentElement;
  if (!wrap) {
    return;
  }
  const rect = wrap.getBoundingClientRect();
  evalCanvas.width = rect.width * devicePixelRatio;
  evalCanvas.height = rect.height * devicePixelRatio;
  const ctx = evalCanvas.getContext("2d");
  if (!ctx) {
    return;
  }
  ctx.clearRect(0, 0, evalCanvas.width, evalCanvas.height);

  const line = lastProjection?.verticalLines[0];
  if (line) {
    const x = chart.timeScale().timeToCoordinate(lwcTimeMsToSec(line.time));
    if (x !== null) {
      ctx.strokeStyle = COLORS.evalLine;
      ctx.setLineDash([4 * devicePixelRatio, 4 * devicePixelRatio]);
      ctx.lineWidth = 1 * devicePixelRatio;
      ctx.beginPath();
      ctx.moveTo(x * devicePixelRatio, 0);
      ctx.lineTo(x * devicePixelRatio, evalCanvas.height);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  const legacyVis = lastEduOverlayVisibility ?? {
    overlayEnabled: false,
    majorStructureLevels: true,
  };
  const eduOverlayActive =
    resolveOverlayEnabledForMtf(legacyVis, lastMtfVisibility).overlayEnabled;

  if (candleSeries && lastEducationalOverlay && eduOverlayActive) {
    for (const zone of lastEducationalOverlay.zones) {
      const yTop = candleSeries.priceToCoordinate(zone.topPrice);
      const yBottom = candleSeries.priceToCoordinate(zone.bottomPrice);
      if (yTop === null || yBottom === null) {
        continue;
      }
      const top = Math.min(yTop, yBottom) * devicePixelRatio;
      const height = Math.abs(yBottom - yTop) * devicePixelRatio;
      ctx.fillStyle = "rgba(91, 156, 245, 0.08)";
      ctx.fillRect(0, top, evalCanvas.width, height);
      ctx.font = `${11 * devicePixelRatio}px sans-serif`;
      ctx.fillStyle = "rgba(91, 156, 245, 0.75)";
      ctx.fillText(zone.shortLabel, 8 * devicePixelRatio, top + 14 * devicePixelRatio);
    }

    if (lastMtfVisibility.masterEnabled && lastMtfModel?.chartBadges.length) {
      drawEducationalMtfBadges(ctx, lastMtfModel);
      if (lastMtfModel.structureLabelMarkers.length) {
        const policy = lastPresentationPolicy ?? currentPresentationPolicy();
        const mtfLabels = policy.minimalStructureView
          ? lastMtfModel.structureLabelMarkers.slice(-policy.maxStructureLabelMarkers)
          : lastMtfModel.structureLabelMarkers;
        drawEducationalMtfStructureLabels(ctx, mtfLabels);
      }
    } else {
      const pad = 8 * devicePixelRatio;
      const lineH = 14 * devicePixelRatio;
      const htf = formatHtfTrendBadgeText(lastEducationalOverlay);
      const ltf = formatLtfTrendBadgeText(lastEducationalOverlay);
      ctx.font = `${11 * devicePixelRatio}px sans-serif`;
      ctx.fillStyle = "rgba(200, 210, 220, 0.9)";
      for (const [i, line] of [htf, ltf].entries()) {
        const tw = ctx.measureText(line).width;
        ctx.fillText(line, evalCanvas.width - tw - pad, pad + lineH * (i + 1));
      }
      ctx.font = `${10 * devicePixelRatio}px sans-serif`;
      ctx.fillStyle = "rgba(155, 135, 245, 0.85)";
      const disc = lastEducationalOverlay.contextBadge.disclaimer;
      const dw = ctx.measureText(disc).width;
      ctx.fillText(disc, evalCanvas.width - dw - pad, pad + lineH * 3);
    }
  }

  if (
    candleSeries &&
    chart &&
    lastEducationalElliottFibonacci &&
    lastEfiVisibility?.enabled
  ) {
    const fib = lastEducationalElliottFibonacci.ltf.fibonacci;
    if (lastEfiVisibility.anchor && fib.anchor) {
      const a = fib.anchor;
      const t0 = lastCandles[a.startBarIndex]?.time;
      const t1 = lastCandles[a.endBarIndex]?.time;
      const x0 = t0 != null ? chart.timeScale().timeToCoordinate(lwcTimeMsToSec(t0)) : null;
      const x1 = t1 != null ? chart.timeScale().timeToCoordinate(lwcTimeMsToSec(t1)) : null;
      const y0 = candleSeries.priceToCoordinate(a.startPrice);
      const y1 = candleSeries.priceToCoordinate(a.endPrice);
      if (x0 != null && x1 != null && y0 != null && y1 != null) {
        ctx.strokeStyle = "rgba(179, 136, 255, 0.55)";
        ctx.lineWidth = 1.5 * devicePixelRatio;
        ctx.beginPath();
        ctx.moveTo(x0 * devicePixelRatio, y0 * devicePixelRatio);
        ctx.lineTo(x1 * devicePixelRatio, y1 * devicePixelRatio);
        ctx.stroke();
      }
    }
  }
}

function drawEducationalMtfBadges(
  ctx: CanvasRenderingContext2D,
  model: EducationalMtfVisualizationModel
): void {
  const pad = 8 * devicePixelRatio;
  const lineH = 14 * devicePixelRatio;
  const byAnchor = new Map<EducationalMtfVisualizationModel["chartBadges"][number]["anchor"], typeof model.chartBadges>();
  for (const b of model.chartBadges) {
    const list = byAnchor.get(b.anchor) ?? [];
    list.push(b);
    byAnchor.set(b.anchor, list);
  }
  for (const [anchor, badges] of byAnchor) {
    const sorted = [...badges].sort((a, b) => a.lineIndex - b.lineIndex);
    for (let i = 0; i < sorted.length; i++) {
      const text = sorted[i]!.text;
      ctx.font = `${10 * devicePixelRatio}px sans-serif`;
      ctx.fillStyle =
        sorted[i]!.id === "review"
          ? "rgba(232, 184, 74, 0.95)"
          : "rgba(200, 210, 220, 0.92)";
      const tw = ctx.measureText(text).width;
      let x = pad;
      let y = pad + lineH * (i + 1);
      if (anchor === "top-right") {
        x = evalCanvas!.width - tw - pad;
        y = pad + lineH * (i + 1);
      } else if (anchor === "bottom-left") {
        y = evalCanvas!.height - pad - lineH * (sorted.length - i);
      }
      ctx.fillText(text, x, y);
    }
  }
  if (lastEducationalOverlay?.contextBadge.disclaimer) {
    ctx.font = `${9 * devicePixelRatio}px sans-serif`;
    ctx.fillStyle = "rgba(155, 135, 245, 0.8)";
    const disc = lastEducationalOverlay.contextBadge.disclaimer;
    const dw = ctx.measureText(disc).width;
    ctx.fillText(disc, evalCanvas!.width - dw - pad, evalCanvas!.height - pad);
  }
}

function drawEducationalMtfStructureLabels(
  ctx: CanvasRenderingContext2D,
  markers: EducationalMtfVisualizationModel["structureLabelMarkers"]
): void {
  if (!candleSeries || !chart) {
    return;
  }
  const placedY: number[] = [];
  for (const m of markers) {
    const t = lastCandles[m.barIndex]?.time;
    if (t == null) {
      continue;
    }
    const x = chart.timeScale().timeToCoordinate(lwcTimeMsToSec(t));
    const y = candleSeries.priceToCoordinate(m.price);
    if (x == null || y == null) {
      continue;
    }
    const yPx = y * devicePixelRatio;
    if (placedY.some((py) => Math.abs(py - yPx) < 12 * devicePixelRatio)) {
      continue;
    }
    placedY.push(yPx);
    ctx.font = `${9 * devicePixelRatio}px sans-serif`;
    ctx.fillStyle = "rgba(200, 210, 220, 0.85)";
    ctx.fillText(m.label, x * devicePixelRatio + 4, yPx - 4);
  }
}

function drawEvalVerticalLine(): void {
  drawOverlayCanvas();
}

export function clearChartOverlay(): void {
  clearPriceLines();
  clearEducationalPriceLines();
  clearEducationalFibPriceLines();
  candleSeries?.setMarkers([]);
  lastProjection = null;
  lastEducationalOverlay = null;
  lastEducationalAnnotation = null;
  lastEducationalElliottFibonacci = null;
  lastEduChartLevels = [];
  lastMtfModel = null;
  if (evalCanvas) {
    const ctx = evalCanvas.getContext("2d");
    ctx?.clearRect(0, 0, evalCanvas.width, evalCanvas.height);
  }
}

export function renderChartOverlay(options: {
  container: HTMLElement;
  overlayCanvasHost: HTMLElement;
  statusEl: HTMLElement;
  tooltipEl: HTMLElement;
  inspectorEl?: HTMLElement;
  candles: readonly Candle[];
  projection: MarketStructureChartOverlayProjectionV1;
  visibility: MarketStructureUiChartVisibility;
  structurePoints?: readonly MarketStructureUiStructurePointRow[];
  chartTimeframeId?: string;
  educationalStructuralLevelOverlay?: MarketStructureEducationalStructuralLevelOverlay | null;
  educationalStructuralChartAnnotation?: MarketStructureEducationalStructuralChartAnnotation | null;
  educationalOverlayVisibility?: UiEducationalStructureOverlayVisibility;
  educationalElliottFibonacciContext?: MarketStructureEducationalElliottFibonacciContext | null;
  educationalElliottFibonacciVisibility?: UiEducationalElliottFibonacciVisibility;
  educationalMtfVisualizationModel?: EducationalMtfVisualizationModel | null;
  educationalMtfVisibility?: UiEducationalMtfVisualizationVisibility;
}): void {
  const {
    container,
    overlayCanvasHost,
    statusEl,
    tooltipEl,
    inspectorEl,
    candles,
    projection,
    visibility,
    structurePoints = [],
    chartTimeframeId = "1H",
    educationalStructuralLevelOverlay = null,
    educationalStructuralChartAnnotation = null,
    educationalOverlayVisibility = readEducationalStructureOverlayVisibilityFromDom(),
    educationalElliottFibonacciContext = null,
    educationalElliottFibonacciVisibility = readEducationalElliottFibonacciVisibilityFromDom(),
    educationalMtfVisualizationModel = null,
    educationalMtfVisibility = lastMtfVisibility,
  } = options;
  lastCandles = candles;
  lastProjection = projection;
  lastVisibility = visibility;
  lastStructurePoints = structurePoints;
  lastChartTimeframeId = chartTimeframeId;
  lastPresentationPolicy = resolveStructureChartPresentationPolicy({
    masterModes: readEducationalMasterModesFromDom(),
    chartTimeframeId,
  });
  lastEducationalOverlay = educationalStructuralLevelOverlay;
  lastEducationalAnnotation = educationalStructuralChartAnnotation;
  lastEduOverlayVisibility = educationalOverlayVisibility;
  lastEducationalElliottFibonacci = educationalElliottFibonacciContext;
  lastEfiVisibility = educationalElliottFibonacciVisibility;
  lastMtfModel = educationalMtfVisualizationModel;
  lastMtfVisibility = educationalMtfVisibility;

  if (projection.availability !== "ACTIVE") {
    clearChartOverlay();
    ensureChart(container, overlayCanvasHost);
    candleSeries?.setData(candles.map(candleToLwc));
    chart?.timeScale().fitContent();
    statusEl.textContent = projection.statusMessage ?? projection.availability;
    tooltipEl.textContent = "";
    drawEvalVerticalLine();
    applyEducationalStructuralOverlay();
    applyEducationalElliottFibonacciOverlay();
    return;
  }

  ensureChart(container, overlayCanvasHost);
  candleSeries!.setData(candles.map(candleToLwc));
  clearPriceLines();

  statusEl.textContent = projection.verticalLines[0]?.label ?? "";
  chart!.timeScale().fitContent();
  drawEvalVerticalLine();
  rerenderMarkersWithSelection();
  applyEducationalStructuralOverlay();
  applyEducationalElliottFibonacciOverlay();

  if (!crosshairBound) {
    crosshairBound = true;
    chart!.subscribeCrosshairMove((param) => {
      if (!param.time) {
        if (selectedPivotIndex == null) {
          tooltipEl.textContent = "";
          if (inspectorEl) {
            inspectorEl.textContent = "";
          }
        }
        return;
      }
      const tSec = param.time;
      const pivotIndex = pivotIndexForTimeSec(tSec);
      if (pivotIndex != null) {
        const model = buildCandleInspectorModel({
          candles: lastCandles,
          pivotIndex,
          timeframeId: lastChartTimeframeId,
          structurePoints: lastStructurePoints,
          projection: lastProjection,
        });
        const text = model ? formatCandleInspectorHtml(model) : "";
        tooltipEl.textContent = text;
        if (inspectorEl && selectedPivotIndex == null) {
          inspectorEl.textContent = text;
        }
        return;
      }
      const match = projection.tooltipItems.find(
        (item) => lwcTimeMsToSec(item.time) === tSec
      );
      if (match) {
        tooltipEl.textContent = `${match.label} · ${match.sourceTimeframe} · ${match.price ?? ""}`;
        return;
      }
      const legacyVis = lastEduOverlayVisibility ?? {
        overlayEnabled: false,
        majorStructureLevels: true,
      };
      const eduActive =
        resolveOverlayEnabledForMtf(legacyVis, lastMtfVisibility).overlayEnabled;
      if (eduActive && lastEduChartLevels.length && param.point && candleSeries) {
        let best: EducationalStructuralOverlayLevel | null = null;
        let bestDist = Infinity;
        for (const level of lastEduChartLevels) {
          if (level.price == null) {
            continue;
          }
          const y = candleSeries.priceToCoordinate(level.price);
          if (y === null) {
            continue;
          }
          const dist = Math.abs(y - param.point.y);
          if (dist < bestDist && dist < 14) {
            bestDist = dist;
            best = level;
          }
        }
        if (best) {
          tooltipEl.textContent = formatEducationalOverlayLevelTooltip(best);
          return;
        }
      }
      tooltipEl.textContent = "";
    });
  }

  if (!clickBound) {
    clickBound = true;
    chart!.subscribeClick((param) => {
      if (!param.time) {
        return;
      }
      const sp = structurePivotAtTimeSec(param.time);
      if (sp != null) {
        focusStructurePoint(sp);
      }
    });
  }

  if (selectedPivotIndex != null) {
    updateInspectorForPivot(selectedPivotIndex, inspectorEl ?? tooltipEl);
    highlightSelectedStructureRow();
  }
}

export function readChartVisibilityFromDom(): MarketStructureUiChartVisibility {
  const chk = (id: string, fallback: boolean) => {
    const el = document.getElementById(id) as HTMLInputElement | null;
    return el ? el.checked : fallback;
  };
  const educationMode = chk("msl-education-mode", true);
  if (educationMode) {
    return {
      structure: true,
      internalStructureLabels: false,
      protected: chk("msl-vis-protected", false),
      breakEvents: true,
      liquidity: chk("msl-vis-liquidity", false),
      liquidityEvents: chk("msl-vis-events", false),
      mss: chk("msl-vis-mss", false),
      htfContext: chk("msl-vis-htf", false),
    };
  }
  return {
    structure: chk("msl-vis-structure", true),
    internalStructureLabels: chk("msl-vis-internal", false),
    protected: chk("msl-vis-protected", true),
    breakEvents: chk("msl-vis-break", true),
    liquidity: chk("msl-vis-liquidity", false),
    liquidityEvents: chk("msl-vis-events", false),
    mss: chk("msl-vis-mss", false),
    htfContext: chk("msl-vis-htf", false),
  };
}

export function getChartTimeframeFromDom(): string {
  const sel = document.getElementById("chart-timeframe") as HTMLSelectElement | null;
  return sel?.value ?? "1H";
}
