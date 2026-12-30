import type { Candle } from "../wave/types";
import type {
  EducationalFibLevel,
  MarketStructureEducationalElliottFibonacciContext,
} from "../wave/market-structure/market-structure-educational-elliott-fibonacci-context-types";
import type { UiEducationalElliottFibonacciVisibility } from "./market-structure-ui-educational-elliott-fibonacci-context-types";
import type { EducationalFibOptionalLevelVisibility } from "./market-structure-ui-educational-fibonacci-visual-simplification-types";
import {
  capFibLevelsLegacyPriority,
  filterEducationalFibLevelsForChartPresentation,
} from "./market-structure-ui-educational-fibonacci-visual-simplification";
import { formatEducationalUtcBarTime, renderEducationalElliottDetailPanelHtml } from "./market-structure-ui-educational-elliott-detail";
import type { EducationalFibonacciSection } from "../wave/market-structure/market-structure-educational-elliott-fibonacci-context-types";

/** MSL-47 — Elliott wave lines/labels stay off the main chart canvas. */
export const EDUCATIONAL_ELLIOTT_CANVAS_ENABLED = false;

export function readEducationalElliottFibonacciVisibilityFromDom(): UiEducationalElliottFibonacciVisibility {
  if (typeof document === "undefined") {
    return {
      enabled: false,
      fibonacci: true,
      elliott: true,
      elliottLabels: true,
      fibonacciLevels: true,
      anchor: true,
      educationalNotes: true,
    };
  }
  const chk = (id: string, fallback: boolean) => {
    const el = document.getElementById(id) as HTMLInputElement | null;
    return el ? el.checked : fallback;
  };
  const enabled = chk("msl-edu-elliott-fib", false);
  return {
    enabled,
    fibonacci: chk("msl-edu-ef-fib", true),
    elliott: chk("msl-edu-ef-elliott", true),
    elliottLabels: chk("msl-edu-ef-elliott-labels", true),
    fibonacciLevels: chk("msl-edu-ef-fib-levels", true),
    anchor: chk("msl-edu-ef-anchor", true),
    educationalNotes: chk("msl-edu-ef-notes", true),
  };
}

export const EDUCATIONAL_FIB_LINE_COLOR = "#b388ff";
export const EDUCATIONAL_ELLIOTT_COLOR = "#ce93d8";

export function renderFibonacciAnchorPanelBlock(
  fib: EducationalFibonacciSection,
  candles: readonly Candle[] = []
): string {
  const a = fib.anchor;
  if (!fib.fibonacciEstablished || !a) {
    return `<div class="edu-struct-title">FIBONACCI ANCHOR</div>
<div class="edu-ann-line">NOT ESTABLISHED</div>
<div class="muted">${escapeHtml(fib.fibonacciStatusNote ?? "Meaningful completed swing not available.")}</div>`;
  }
  const startUtc =
    formatEducationalUtcBarTime(a.startTimeMs ?? candles[a.startBarIndex]?.time ?? null) ?? "—";
  const endUtc =
    formatEducationalUtcBarTime(a.endTimeMs ?? candles[a.endBarIndex]?.time ?? null) ?? "—";
  const range =
    a.priceRange != null && a.priceRangePercent != null
      ? `${a.priceRange.toFixed(4)} / ${a.priceRangePercent.toFixed(1)}%`
      : "—";
  const note = a.educationalNote ?? fib.fibonacciStatusNote;
  return `<div class="edu-struct-title">FIBONACCI ANCHOR</div>
<div><strong>Direction:</strong> ${escapeHtml(a.direction)}</div>
<div><strong>Start</strong> ${escapeHtml(a.startStructureLabel ?? "—")} · bar ${a.startBarIndex}<br/>${escapeHtml(startUtc)}<br/>${escapeHtml(String(a.startPrice))}</div>
<div><strong>End</strong> ${escapeHtml(a.endStructureLabel ?? "—")} · bar ${a.endBarIndex}<br/>${escapeHtml(endUtc)}<br/>${escapeHtml(String(a.endPrice))}</div>
<div><strong>Range</strong> ${escapeHtml(range)}</div>
<div><strong>Source</strong> ${escapeHtml(a.source)}</div>
<div><strong>Status</strong> ${escapeHtml(a.status)}</div>
${note ? `<div class="muted">${escapeHtml(note)}</div>` : ""}`;
}

export function fibLevelsForChart(
  ctx: MarketStructureEducationalElliottFibonacciContext,
  visibility: UiEducationalElliottFibonacciVisibility,
  options?: {
    maxLevels?: number;
    chartTimeframeId?: "1H" | "4H" | "15M";
    optionalFibLevels?: EducationalFibOptionalLevelVisibility;
    /** MSL-52 / regression — skip MSL-53 1H core thinning. */
    useLegacyFibPresentation?: boolean;
  }
): EducationalFibLevel[] {
  if (!visibility.enabled || !visibility.fibonacci || !visibility.fibonacciLevels) {
    return [];
  }
  const tf = options?.chartTimeframeId ?? ctx.timeframe.chartTimeframe;
  const fib =
    tf === ctx.timeframe.htfTimeframe && ctx.htf ? ctx.htf.fibonacci : ctx.ltf.fibonacci;
  if (!fib.fibonacciEstablished || !fib.anchor) {
    return [];
  }
  let levels = [...fib.retracementLevels, ...fib.extensionLevels];
  const max = options?.maxLevels ?? 12;
  levels = capFibLevelsLegacyPriority(levels, max);
  return filterEducationalFibLevelsForChartPresentation(levels, {
    chartTimeframeId: tf,
    optional: options?.optionalFibLevels,
    useLegacyPresentation: options?.useLegacyFibPresentation,
  });
}

export function elliottWavesForChart(
  _ctx: MarketStructureEducationalElliottFibonacciContext,
  visibility: UiEducationalElliottFibonacciVisibility
): readonly never[] {
  if (!EDUCATIONAL_ELLIOTT_CANVAS_ENABLED || !visibility.enabled || !visibility.elliott) {
    return [];
  }
  return [];
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderEducationalElliottFibonacciPanelHtml(
  ctx: MarketStructureEducationalElliottFibonacciContext,
  visibility: UiEducationalElliottFibonacciVisibility,
  candles: readonly Candle[] = []
): string {
  if (!visibility.enabled) {
    return "";
  }
  const fib = ctx.ltf.fibonacci;
  const anchorBlock = renderFibonacciAnchorPanelBlock(fib, candles);
  const levels = fib.fibonacciEstablished
    ? fib.retracementLevels
        .map((l) => `<div>${l.ratio} · ${l.price.toFixed(2)} · ${l.status}</div>`)
        .join("")
    : `<div class="edu-ann-line">NOT ESTABLISHED</div><div class="muted">${escapeHtml(fib.fibonacciStatusNote ?? "Meaningful completed swing not available.")}</div>`;
  const primary = ctx.ltf.elliott.counts.find((c) => c.countKind === "PRIMARY_POSSIBLE");
  const alt = ctx.ltf.elliott.counts.find((c) => c.countKind === "ALTERNATIVE_POSSIBLE");
  const primaryLine = primary?.waves.map((w) => w.label.replace("Possible Wave ", "")).join(" → ") ?? "—";
  const altLine = alt?.waves.map((w) => w.label.replace("Possible ", "")).join(" → ") ?? "—";
  const overlaps = fib.structureOverlaps
    .map((o) => `<li>${escapeHtml(o.note)}</li>`)
    .join("");
  const whatIf = ctx.summaryPanel.whatIfNotes.map((n) => `<li>${escapeHtml(n)}</li>`).join("");
  const summary = `
<div><strong>CURRENT STRUCTURE</strong> ${ctx.summaryPanel.currentStructureLines.map(escapeHtml).join(" · ")}</div>
<div><strong>MARKET LOCATION</strong> ${escapeHtml(ctx.summaryPanel.marketLocationLine ?? "—")}</div>
<div><strong>FIBONACCI</strong> ${escapeHtml(ctx.summaryPanel.fibonacciSummary ?? "—")}</div>
<div><strong>POSSIBLE ELLIOTT</strong> Primary: ${escapeHtml(primaryLine)} · Alt: ${escapeHtml(altLine)}</div>
`;
  return `
<div class="edu-struct-panel">
  <div class="edu-struct-title">EDUCATIONAL ELLIOTT / FIBONACCI</div>
  <div class="edu-struct-body">${summary}</div>
  <div class="edu-struct-title">Fibonacci</div>
  ${anchorBlock}
  <div class="edu-fib-levels">${levels || "—"}</div>
  <div class="edu-struct-title">Elliott</div>
  <div><strong>PRIMARY POSSIBLE COUNT</strong><br/>${escapeHtml(primaryLine)}</div>
  <div><strong>ALTERNATIVE COUNT</strong><br/>${escapeHtml(altLine)}</div>
  ${overlaps ? `<div class="edu-struct-title">Structure overlap</div><ul>${overlaps}</ul>` : ""}
  <div class="edu-struct-title">What this means</div>
  <ul><li>Descriptive only</li><li>Possible count — not a prediction</li><li>Not a trade signal</li></ul>
  ${visibility.educationalNotes && whatIf ? `<div class="edu-struct-title">HANGİ DURUMDA NE OLUR?</div><ol>${whatIf}</ol>` : ""}
  ${renderEducationalElliottDetailPanelHtml({ ctx, candles, visibility })}
  <p class="muted edu-disclaimer">${escapeHtml(ctx.summaryPanel.disclaimer)}</p>
</div>`;
}
