import type { Candle } from "../wave/types";
import type { SupplyDemandCandidate } from "../opportunity-radar/opportunity-radar-supply-demand-types";

const COLORS = {
  demandFill: "rgba(46, 160, 67, 0.18)",
  demandBorder: "rgba(46, 160, 67, 0.85)",
  supplyFill: "rgba(229, 83, 75, 0.18)",
  supplyBorder: "rgba(229, 83, 75, 0.85)",
};

export interface SupplyDemandChartSeriesLike {
  priceToCoordinate: (price: number) => number | null;
}

export interface SupplyDemandChartLike {
  timeScale: () => {
    timeToCoordinate: (time: number) => number | null;
  };
}

function strengthBorderWidth(level: SupplyDemandCandidate["strengthLevel"]): number {
  switch (level) {
    case "D4_VERY_STRONG":
      return 2.5;
    case "D3_STRONG":
      return 2;
    case "D2_MODERATE":
      return 1.5;
    default:
      return 1;
  }
}

export function drawSupplyDemandZones(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  chart: SupplyDemandChartLike,
  series: SupplyDemandChartSeriesLike,
  candles: readonly Candle[],
  zones: readonly SupplyDemandCandidate[]
): void {
  ctx.clearRect(0, 0, width, height);
  if (!candles.length || !zones.length) {
    return;
  }
  const lastTime = Math.floor(candles[candles.length - 1]!.time / 1000);
  for (const z of zones) {
    const t0 = Math.floor(candles[z.originIndex]?.time ?? candles[z.createdAtBar]!.time) / 1000;
    const x0 = chart.timeScale().timeToCoordinate(t0);
    const x1 = chart.timeScale().timeToCoordinate(lastTime);
    const yTop = series.priceToCoordinate(z.zoneUpper);
    const yBot = series.priceToCoordinate(z.zoneLower);
    if (x0 == null || x1 == null || yTop == null || yBot == null) {
      continue;
    }
    const left = Math.min(x0, x1);
    const w = Math.abs(x1 - x0);
    const top = Math.min(yTop, yBot);
    const h = Math.abs(yBot - yTop);
    const demand = z.type === "DEMAND";
    ctx.fillStyle = demand ? COLORS.demandFill : COLORS.supplyFill;
    ctx.fillRect(left, top, w, h);
    ctx.strokeStyle = demand ? COLORS.demandBorder : COLORS.supplyBorder;
    ctx.lineWidth = strengthBorderWidth(z.strengthLevel);
    if (z.bosStateAtCreation === "PRE_BOS" && z.bosStateResolved === "PRE_BOS") {
      ctx.setLineDash([6, 4]);
    } else {
      ctx.setLineDash([]);
    }
    ctx.strokeRect(left, top, w, h);
    ctx.setLineDash([]);
  }
}

export function attachSupplyDemandCanvasOverlay(
  host: HTMLElement,
  chart: SupplyDemandChartLike,
  series: SupplyDemandChartSeriesLike,
  candles: readonly Candle[],
  getZones: () => readonly SupplyDemandCandidate[]
): { remove: () => void; redraw: () => void } {
  host.style.position = "relative";
  const canvas = document.createElement("canvas");
  canvas.className = "or-sd-overlay";
  canvas.style.position = "absolute";
  canvas.style.left = "0";
  canvas.style.top = "0";
  canvas.style.pointerEvents = "none";
  canvas.style.zIndex = "2";
  host.appendChild(canvas);

  const redraw = () => {
    const rect = host.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    drawSupplyDemandZones(ctx, canvas.width, canvas.height, chart, series, candles, getZones());
  };

  redraw();
  const ro = new ResizeObserver(() => redraw());
  ro.observe(host);
  return {
    redraw,
    remove: () => {
      ro.disconnect();
      canvas.remove();
    },
  };
}
