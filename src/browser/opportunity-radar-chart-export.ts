import type { OpportunityRadarSymbol, OpportunityRadarTimeframeId } from "../opportunity-radar/opportunity-radar-types";

export function buildOpportunityChartPngFileName(
  symbol: OpportunityRadarSymbol | string,
  timeframeId: OpportunityRadarTimeframeId,
  atUtc: Date = new Date()
): string {
  const day = atUtc.toISOString().slice(0, 10);
  const safeSymbol = String(symbol).replace(/[^\w.-]+/g, "_");
  return `opportunity-radar_${safeSymbol}_${timeframeId}_${day}.png`;
}

/** Stack all canvases inside the chart host (LWC layers + optional S/D overlay). */
export function compositeChartHostToCanvas(host: HTMLElement): HTMLCanvasElement | null {
  const canvases = host.querySelectorAll("canvas");
  if (canvases.length === 0) {
    return null;
  }
  const rect = host.getBoundingClientRect();
  const cssW = Math.max(1, Math.round(rect.width));
  const cssH = Math.max(1, Math.round(rect.height));
  let maxW = cssW;
  let maxH = cssH;
  for (const c of canvases) {
    maxW = Math.max(maxW, c.width);
    maxH = Math.max(maxH, c.height);
  }
  const out = document.createElement("canvas");
  out.width = maxW;
  out.height = maxH;
  const ctx = out.getContext("2d");
  if (!ctx) {
    return null;
  }
  ctx.fillStyle = "#1a222d";
  ctx.fillRect(0, 0, maxW, maxH);
  for (const c of canvases) {
    ctx.drawImage(c, 0, 0, c.width, c.height, 0, 0, maxW, maxH);
  }
  return out;
}

export function downloadPngBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}
