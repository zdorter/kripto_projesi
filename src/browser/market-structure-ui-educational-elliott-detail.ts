import type { Candle } from "../wave/types";
import type {
  EducationalElliottCount,
  EducationalElliottWaveLeg,
  EducationalFibonacciSection,
  MarketStructureEducationalElliottFibonacciContext,
} from "../wave/market-structure/market-structure-educational-elliott-fibonacci-context-types";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../wave/historical-frozen-ohlcv-dataset-types";
import type { UiEducationalElliottFibonacciVisibility } from "./market-structure-ui-educational-elliott-fibonacci-context-types";
import {
  EDUCATIONAL_ELLIOTT_CANVAS_ENABLED,
  fibLevelsForChart,
} from "./market-structure-ui-educational-elliott-fibonacci-context";
import type {
  EducationalElliottDetailReport,
  EducationalElliottDetailSegmentRow,
  EducationalElliottDetailTimeframeSlice,
  EducationalFibAnchorProvenance,
} from "./market-structure-ui-educational-elliott-detail-types";
import { MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_DETAIL_SCHEMA_VERSION } from "./market-structure-ui-educational-elliott-detail-types";
import { EDUCATIONAL_SCENARIO_NOT_ESTABLISHED_ALTERNATIVE } from "./market-structure-ui-educational-scenario-clarity";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

export function formatEducationalUtcBarTime(epochMs: number | null | undefined): string | null {
  if (epochMs == null || !Number.isFinite(epochMs)) {
    return null;
  }
  const d = new Date(epochMs);
  const day = d.getUTCDate();
  const mon = MONTHS[d.getUTCMonth()]!;
  const year = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${String(day).padStart(2, "0")} ${mon} ${year} · ${hh}:${mm} UTC`;
}

export function formatEducationalPrice(price: number): string {
  if (Math.abs(price) >= 1000) {
    return price.toLocaleString("en-US", { maximumFractionDigits: 1 });
  }
  return price.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

function waveShortLabel(label: string): string {
  return label.replace(/^Possible Wave /i, "").replace(/^Possible /i, "").trim();
}

function barTime(candles: readonly Candle[], barIndex: number): number | null {
  const c = candles[barIndex];
  return c?.time ?? null;
}

function buildSegmentRows(
  count: EducationalElliottCount | undefined,
  scenario: "PRIMARY" | "ALTERNATIVE",
  timeframeId: string,
  candles: readonly Candle[]
): EducationalElliottDetailSegmentRow[] {
  if (!count?.waves.length) {
    return [];
  }
  return count.waves.map((w: EducationalElliottWaveLeg) => {
    const change = w.endPrice - w.startPrice;
    const pct =
      w.startPrice !== 0 ? (change / w.startPrice) * 100 : null;
    return {
      wave: waveShortLabel(w.label),
      waveType: w.waveType,
      scenario,
      timeframeId,
      startBarIndex: w.startBarIndex,
      endBarIndex: w.endBarIndex,
      startTimeUtc: formatEducationalUtcBarTime(barTime(candles, w.startBarIndex)),
      endTimeUtc: formatEducationalUtcBarTime(barTime(candles, w.endBarIndex)),
      startPrice: w.startPrice,
      endPrice: w.endPrice,
      priceChange: change,
      priceChangePct: pct,
      status: w.status,
      confidenceStatus: w.confidenceStatus,
    };
  });
}

export function classifyFibAnchorProvenance(source: string): EducationalFibAnchorProvenance["provenanceCategory"] {
  const s = source.toUpperCase();
  if (s === "MAJOR_OVERLAY_REFERENCE" || (source.toLowerCase().includes("major") && source.toLowerCase().includes("overlay"))) {
    return "MAJOR_OVERLAY";
  }
  if (s === "STRUCTURE_SPINE" || source.toLowerCase().includes("spine")) {
    return "CHART_OVERLAY_SPINE";
  }
  if (s === "CONFIRMED_SWING") {
    return "CHART_OVERLAY_SPINE";
  }
  return "OTHER";
}

export function buildFibAnchorProvenance(
  fib: EducationalFibonacciSection
): EducationalFibAnchorProvenance | null {
  const a = fib.anchor;
  if (!a) {
    return null;
  }
  return {
    source: a.source,
    direction: a.direction,
    startBarIndex: a.startBarIndex,
    endBarIndex: a.endBarIndex,
    startPrice: a.startPrice,
    endPrice: a.endPrice,
    provenanceCategory: classifyFibAnchorProvenance(a.source),
  };
}

/** Validates retracement ordering matches MSL-28 anchor direction (display audit only). */
export function validateFibRetracementDirection(fib: EducationalFibonacciSection): boolean | null {
  const a = fib.anchor;
  if (!a || fib.retracementLevels.length < 2) {
    return null;
  }
  const sorted = [...fib.retracementLevels].sort((x, y) => x.ratio - y.ratio);
  const prices = sorted.map((l) => l.price);
  const increasing = prices.every((p, i) => i === 0 || p >= prices[i - 1]!);
  const decreasing = prices.every((p, i) => i === 0 || p <= prices[i - 1]!);
  if (a.direction === "UP") {
    return decreasing;
  }
  if (a.direction === "DOWN") {
    return increasing;
  }
  return null;
}

export function buildElliottDetailTimeframeSlice(input: {
  timeframeId: string;
  tfContext: { fibonacci: EducationalFibonacciSection; elliott: { counts: readonly EducationalElliottCount[] } } | null;
  candles: readonly Candle[];
}): EducationalElliottDetailTimeframeSlice {
  if (!input.tfContext) {
    return {
      chartTimeframeId: input.timeframeId,
      availability: "NOT_AVAILABLE",
      primarySegments: [],
      alternativeSegments: [],
      alternativeEstablished: false,
      fibAnchor: null,
      fibRetracementRatios: [],
      fibExtensionRatios: [],
      fibDirectionValid: null,
    };
  }
  const primary = input.tfContext.elliott.counts.find((c) => c.countKind === "PRIMARY_POSSIBLE");
  const alt = input.tfContext.elliott.counts.find((c) => c.countKind === "ALTERNATIVE_POSSIBLE");
  const altRows = buildSegmentRows(alt, "ALTERNATIVE", input.timeframeId, input.candles);
  return {
    chartTimeframeId: input.timeframeId,
    availability: "ANSWERABLE",
    primarySegments: buildSegmentRows(primary, "PRIMARY", input.timeframeId, input.candles),
    alternativeSegments: altRows,
    alternativeEstablished: altRows.length > 0,
    fibAnchor: buildFibAnchorProvenance(input.tfContext.fibonacci),
    fibRetracementRatios: input.tfContext.fibonacci.retracementLevels.map((l) => l.ratio),
    fibExtensionRatios: input.tfContext.fibonacci.extensionLevels.map((l) => l.ratio),
    fibDirectionValid: validateFibRetracementDirection(input.tfContext.fibonacci),
  };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderSegmentTable(rows: readonly EducationalElliottDetailSegmentRow[]): string {
  if (!rows.length) {
    return `<p class="muted">—</p>`;
  }
  const head = `<tr><th>Wave</th><th>Type</th><th>Start</th><th>Start Price</th><th>End</th><th>End Price</th><th>Change</th><th>Status</th></tr>`;
  const body = rows
    .map((r) => {
      const pct =
        r.priceChangePct != null
          ? `${r.priceChange >= 0 ? "+" : ""}${r.priceChangePct.toFixed(2)}%`
          : "—";
      return `<tr>
        <td>${escapeHtml(r.wave)}</td>
        <td>${escapeHtml(r.waveType)}</td>
        <td>Bar ${r.startBarIndex}<br/><span class="muted">${escapeHtml(r.startTimeUtc ?? "—")}</span></td>
        <td>${escapeHtml(formatEducationalPrice(r.startPrice))}</td>
        <td>Bar ${r.endBarIndex}<br/><span class="muted">${escapeHtml(r.endTimeUtc ?? "—")}</span></td>
        <td>${escapeHtml(formatEducationalPrice(r.endPrice))}</td>
        <td>${escapeHtml(pct)}</td>
        <td>${escapeHtml(r.confidenceStatus)}</td>
      </tr>`;
    })
    .join("");
  return `<table class="edu-elliott-table"><thead>${head}</thead><tbody>${body}</tbody></table>`;
}

function renderWaveTrackingBlock(rows: readonly EducationalElliottDetailSegmentRow[]): string {
  return rows
    .map((r) => {
      return `<div class="edu-elliott-wave-block">
        <div class="edu-struct-title">Wave ${escapeHtml(r.wave)} · ${escapeHtml(r.scenario)} · ${escapeHtml(r.confidenceStatus)}</div>
        <div><strong>Start</strong><br/>Bar ${r.startBarIndex}<br/>${escapeHtml(r.startTimeUtc ?? "—")}<br/>${escapeHtml(formatEducationalPrice(r.startPrice))}</div>
        <div><strong>End</strong><br/>Bar ${r.endBarIndex}<br/>${escapeHtml(r.endTimeUtc ?? "—")}<br/>${escapeHtml(formatEducationalPrice(r.endPrice))}</div>
      </div>`;
    })
    .join("");
}

export function renderEducationalElliottDetailPanelHtml(input: {
  ctx: MarketStructureEducationalElliottFibonacciContext;
  candles: readonly Candle[];
  visibility: UiEducationalElliottFibonacciVisibility;
}): string {
  if (!input.visibility.enabled || !input.visibility.elliott) {
    return "";
  }
  const ltfSlice = buildElliottDetailTimeframeSlice({
    timeframeId: input.ctx.timeframe.ltfTimeframe,
    tfContext: input.ctx.ltf,
    candles: input.candles,
  });
  const htfSlice = buildElliottDetailTimeframeSlice({
    timeframeId: input.ctx.timeframe.htfTimeframe,
    tfContext: input.ctx.htf,
    candles: input.candles,
  });
  const altLine = ltfSlice.alternativeEstablished
    ? "ALTERNATIVE (read-model)"
    : EDUCATIONAL_SCENARIO_NOT_ESTABLISHED_ALTERNATIVE;
  const parts = [
    `<div class="edu-elliott-detail" data-msl="edu-elliott-detail">`,
    `<div class="edu-struct-title">ELLIOTT — EDUCATIONAL · POSSIBLE</div>`,
    `<p class="muted">Descriptive only — not a prediction, signal, or trade instruction.</p>`,
    `<div class="edu-struct-title">### ${escapeHtml(ltfSlice.chartTimeframeId)} ELLIOTT</div>`,
    `<div><strong>PRIMARY</strong></div>`,
    renderSegmentTable(ltfSlice.primarySegments),
    renderWaveTrackingBlock(ltfSlice.primarySegments),
    `<div><strong>ALTERNATIVE</strong><br/>${escapeHtml(altLine)}</div>`,
    ltfSlice.alternativeEstablished
      ? renderSegmentTable(ltfSlice.alternativeSegments)
      : "",
    `<div class="edu-struct-title">### ${escapeHtml(htfSlice.chartTimeframeId)} ELLIOTT</div>`,
    htfSlice.availability === "NOT_AVAILABLE"
      ? `<p>NOT AVAILABLE</p>`
      : [
          `<div><strong>PRIMARY</strong></div>`,
          renderSegmentTable(htfSlice.primarySegments),
          htfSlice.alternativeEstablished
            ? `<div><strong>ALTERNATIVE</strong></div>${renderSegmentTable(htfSlice.alternativeSegments)}`
            : `<div><strong>ALTERNATIVE</strong><br/>${escapeHtml(EDUCATIONAL_SCENARIO_NOT_ESTABLISHED_ALTERNATIVE)}</div>`,
        ].join(""),
    `<div class="edu-struct-title">Fibonacci anchor (read-model)</div>`,
    ltfSlice.fibAnchor
      ? `<div>Source: ${escapeHtml(ltfSlice.fibAnchor.source)} (${escapeHtml(ltfSlice.fibAnchor.provenanceCategory)})<br/>
Direction: ${escapeHtml(ltfSlice.fibAnchor.direction)} · Bars ${ltfSlice.fibAnchor.startBarIndex}→${ltfSlice.fibAnchor.endBarIndex}<br/>
${escapeHtml(formatEducationalPrice(ltfSlice.fibAnchor.startPrice))} → ${escapeHtml(formatEducationalPrice(ltfSlice.fibAnchor.endPrice))}</div>`
      : `<div>—</div>`,
    `</div>`,
  ];
  return parts.join("");
}

export function buildEducationalElliottDetailReport(input: {
  fetchedAt: string;
  symbol: string;
  ctx: MarketStructureEducationalElliottFibonacciContext;
  candles: readonly Candle[];
  efiVisibility: UiEducationalElliottFibonacciVisibility;
  structureLevelsVisible: boolean;
}): EducationalElliottDetailReport {
  const ltf = buildElliottDetailTimeframeSlice({
    timeframeId: input.ctx.timeframe.ltfTimeframe,
    tfContext: input.ctx.ltf,
    candles: input.candles,
  });
  const htf = buildElliottDetailTimeframeSlice({
    timeframeId: input.ctx.timeframe.htfTimeframe,
    tfContext: input.ctx.htf,
    candles: input.candles,
  });
  let finalDecision: EducationalElliottDetailReport["finalDecision"] = "EDUCATIONAL_ELLIOTT_DETAIL_READY";
  if (ltf.fibDirectionValid === false) {
    finalDecision = "NEEDS_DATA_INVESTIGATION";
  }
  if (input.efiVisibility.enabled && ltf.primarySegments.length === 0 && ltf.availability === "ANSWERABLE") {
    finalDecision = "NEEDS_PRESENTATION_TUNING";
  }
  return {
    schemaVersion: MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_DETAIL_SCHEMA_VERSION,
    fetchedAt: input.fetchedAt,
    symbol: input.symbol,
    evaluationBarIndex: input.ctx.evaluation.evaluationBarIndex,
    canvasElliottVisible: false,
    canvasFibVisible:
      input.efiVisibility.enabled &&
      input.efiVisibility.fibonacci &&
      fibLevelsForChart(input.ctx, input.efiVisibility).length > 0,
    slices: [ltf, htf],
    sameBarCollisionPairsResolved: ["SH+HH", "SL+HL"],
    structureLevelsVisible: input.structureLevelsVisible,
    frozenBtcResearchChecksum: BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM,
    finalDecision,
    newMslLayerRequired: false,
  };
}

export function projectEducationalElliottDetailSnapshot(
  report: EducationalElliottDetailReport
): Record<string, unknown> {
  return {
    ...report,
    checksum: report.frozenBtcResearchChecksum,
  };
}
