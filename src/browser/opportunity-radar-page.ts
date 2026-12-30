import type { Candle } from "../wave/types";
import type {
  OpportunityRecord,
  OpportunityCurrentMarketView,
  OpportunityRadarSymbol,
  OpportunityRadarTimeframeId,
  OpportunityStructuralSnapshot,
  OpportunityTimeframeStructureSnapshot,
} from "../opportunity-radar/opportunity-radar-types";
import { resolveLongReviewStructuralSnapshot } from "../opportunity-radar/opportunity-radar-long-review-snapshot";
import type { TrendDirection } from "../wave/types";
import type {
  OpportunityOverviewFilter,
  OpportunityRadarOverviewModel,
  OpportunitySymbolOverviewRow,
} from "../opportunity-radar/opportunity-radar-mtf-overview-types";
import {
  filterOverviewRows,
  formatOpportunityLevelLabel,
  formatTrendCompact,
} from "../opportunity-radar/opportunity-radar-mtf-overview";
import type { MarketContextSummary } from "../market-overview";
import {
  renderCompactMarketContextLine,
  renderMarketContextAtReviewPanel,
} from "./market-overview-page";
import { renderLongManualReviewHtml } from "./opportunity-radar-long-review-panel";
import {
  buildBullishReclaimDescriptivePanelModel,
  buildReclaimLongReviewSupplementLine,
} from "../opportunity-radar/opportunity-radar-bullish-reclaim-descriptive-panel";
import {
  renderBullishReclaimDescriptivePanelHtml,
  renderReclaimLongReviewSupplementHtml,
  renderBullishReclaim4hWatchListHtml,
} from "./opportunity-radar-bullish-reclaim-panel";
import type { BullishReclaim4hWatchListModel } from "../opportunity-radar/opportunity-radar-bullish-reclaim-watch-list";
import { formatOpportunityDisplayFromUtcIso } from "../opportunity-radar/opportunity-radar-display-format";

export interface OpportunityDetailRenderOptions {
  candlesByTf?: Record<OpportunityRadarTimeframeId, readonly Candle[]> | null;
  reclaimDescriptivePanelEnabled?: boolean;
}

function renderLongReviewForDetail(
  symbol: OpportunityRadarSymbol,
  input: {
    current: OpportunityStructuralSnapshot | null | undefined;
    row: OpportunityStructuralSnapshot | null | undefined;
    alert: OpportunityStructuralSnapshot | null | undefined;
    candlesByTf?: Record<OpportunityRadarTimeframeId, readonly Candle[]> | null;
  }
): string {
  const resolved = resolveLongReviewStructuralSnapshot({
    symbol,
    current: input.current,
    row: input.row,
    alert: input.alert,
    candlesByTf: input.candlesByTf,
  });
  return renderLongManualReviewHtml(resolved.snapshot, {
    longContextUnavailable: resolved.longContextUnavailable,
  });
}

function renderReclaimLongReviewSupplement(
  symbol: OpportunityRadarSymbol,
  options?: OpportunityDetailRenderOptions
): string {
  if (!options?.reclaimDescriptivePanelEnabled) {
    return "";
  }
  const candles4h = options.candlesByTf?.["4H"] ?? [];
  if (!candles4h.length) {
    return "";
  }
  const model = buildBullishReclaimDescriptivePanelModel({
    symbol,
    candles4h,
    panelEnabled: true,
  });
  const line = buildReclaimLongReviewSupplementLine(model);
  return line
    ? `<section class="or-panel or-reclaim-l2" aria-label="4H reclaim descriptive note">${renderReclaimLongReviewSupplementHtml(line)}</section>`
    : "";
}

function renderReclaimPanelBlock(
  symbol: OpportunityRadarSymbol,
  options?: OpportunityDetailRenderOptions
): string {
  const candles4h = options?.candlesByTf?.["4H"] ?? [];
  const model = buildBullishReclaimDescriptivePanelModel({
    symbol,
    candles4h,
    panelEnabled: options?.reclaimDescriptivePanelEnabled === true,
  });
  return renderBullishReclaimDescriptivePanelHtml(model);
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function trendClass(trend: TrendDirection): string {
  return trend === "BULLISH"
    ? "or-trend-bull"
    : trend === "BEARISH"
      ? "or-trend-bear"
      : "or-trend-neut";
}

function trendBadgeHtml(trend: TrendDirection): string {
  const cls = trendClass(trend);
  return `<span class="or-trend ${cls}" title="${escapeHtml(trend)}">${escapeHtml(trend)}</span>`;
}

function trendCell(trend: OpportunitySymbolOverviewRow["trend4h"]): string {
  if (trend === null) {
    return `<span class="or-trend or-trend-err">ERR</span>`;
  }
  return `<span class="or-trend ${trendClass(trend)}">${escapeHtml(formatTrendCompact(trend))}</span>`;
}

function formatTfLocationLine(
  t: OpportunityTimeframeStructureSnapshot,
  style: "detail" | "alert"
): string {
  if (!t.location) {
    return "Location: —";
  }
  const classification =
    style === "alert"
      ? t.location.classification.replace(/_STRUCTURE_REGION/g, "").replace(/_/g, " ")
      : t.location.classification;
  return `${t.location.timeframeId} ${classification} · SH ${t.location.referenceSh ?? "—"} · SL ${t.location.referenceSl ?? "—"}`;
}

function renderTfStructureCard(
  tf: OpportunityRadarTimeframeId,
  t: OpportunityTimeframeStructureSnapshot,
  locationStyle: "detail" | "alert"
): string {
  const trend = t.trendContext;
  const cardTrendCls =
    trend === "BULLISH"
      ? "or-tf-card-bull"
      : trend === "BEARISH"
        ? "or-tf-card-bear"
        : "or-tf-card-neut";
  const loc = formatTfLocationLine(t, locationStyle);
  return `<div class="or-tf-card ${cardTrendCls}">
    <div class="or-tf-card-head">
      <h4 class="or-tf-card-label">${tf}</h4>
      ${trendBadgeHtml(trend)}
    </div>
    <p class="or-tf-card-summary">${escapeHtml(t.summaryLine)}</p>
    <p class="or-muted or-tf-card-meta">${escapeHtml(loc)}</p>
    <p class="or-muted or-tf-card-meta">${escapeHtml(t.liquiditySummary)}</p>
  </div>`;
}

function renderMtfStructureGroupsHtml(
  snap: OpportunityStructuralSnapshot,
  locationStyle: "detail" | "alert"
): string {
  const htfCards = (["4H", "1H"] as const)
    .map((tf) => renderTfStructureCard(tf, snap.timeframes[tf], locationStyle))
    .join("");
  const ltfCards = (["15M", "5M"] as const)
    .map((tf) => renderTfStructureCard(tf, snap.timeframes[tf], locationStyle))
    .join("");
  return `<div class="or-mtf-structure">
    <div class="or-mtf-group" aria-label="4H and 1H structure">
      <div class="or-mtf-group-grid">${htfCards}</div>
    </div>
    <div class="or-mtf-group" aria-label="15M and 5M structure">
      <div class="or-mtf-group-grid">${ltfCards}</div>
    </div>
  </div>`;
}

const FILTER_BUTTONS: { id: OpportunityOverviewFilter; label: string }[] = [
  { id: "ALL", label: "ALL" },
  { id: "SETUP_DEVELOPING", label: "DEVELOPING" },
  { id: "WATCH", label: "WATCH" },
  { id: "IMPORTANT", label: "IMPORTANT" },
  { id: "HIGH_ATTENTION", label: "HIGH ATTENTION" },
  { id: "HTF_STRUCTURE_TRANSITION", label: "4H TRANSITION" },
  { id: "HTF_STRUCTURE_LEG_FORMING", label: "4H LEG FORMING" },
];

export function renderRadarOverviewHtml(
  model: OpportunityRadarOverviewModel,
  selectedSymbol: string | null,
  activeFilter: OpportunityOverviewFilter,
  marketContext: MarketContextSummary | null = null,
  reclaimWatchList: BullishReclaim4hWatchListModel | null = null
): string {
  const visible = filterOverviewRows(model.rows, activeFilter);
  const rowsHtml = visible
    .map((row) => {
      const sel = row.symbol === selectedSymbol ? " or-table-row-selected" : "";
      const opp = formatOpportunityLevelLabel(row.currentOpportunityLevel);
      const oppCls =
        row.currentOpportunityLevel === "SETUP_DEVELOPING"
          ? "or-opp-developing"
          : row.currentOpportunityLevel
            ? "or-opp-active"
            : "or-opp-none";
      const errMsg = row.scanError?.trim() ?? "";
      const errHint =
        errMsg.length > 72 ? `${errMsg.slice(0, 72)}…` : errMsg;
      const statusNote =
        row.scanStatus === "DATA_ERROR"
          ? `<span class="or-data-err" title="${escapeHtml(errMsg || "fetch failed")}">DATA ERROR</span>${
              errHint
                ? `<br><span class="or-muted or-scan-err-hint">${escapeHtml(errHint)}</span>`
                : ""
            }`
          : "";
      return `<tr class="or-table-row${sel}" data-or-symbol="${escapeHtml(row.symbol)}" tabindex="0">
        <td><strong>${escapeHtml(row.coinLabel)}</strong>${statusNote}</td>
        <td>${trendCell(row.trend4h)}</td>
        <td>${trendCell(row.trend1h)}</td>
        <td>${trendCell(row.trend15m)}</td>
        <td>${trendCell(row.trend5m)}</td>
        <td class="${oppCls}">${escapeHtml(opp)}</td>
        <td>${escapeHtml(row.mtfContext)}</td>
        <td>${escapeHtml(row.locationLabel)}</td>
        <td class="or-liq-cell">${escapeHtml(row.liquidityLabel)}</td>
        <td>${escapeHtml(row.eventLabel)}</td>
      </tr>`;
    })
    .join("");

  const filters = FILTER_BUTTONS.map(
    (f) =>
      `<button type="button" class="or-filter-btn${activeFilter === f.id ? " or-filter-active" : ""}" data-or-filter="${f.id}">${f.label}</button>`
  ).join("");

  const lastScan = escapeHtml(formatOpportunityDisplayFromUtcIso(model.lastScanUtc));

  const watchBlock =
    reclaimWatchList && reclaimWatchList.panelEnabled
      ? renderBullishReclaim4hWatchListHtml(reclaimWatchList, selectedSymbol)
      : "";

  return `
    <header class="or-header">
      <h1>Opportunity Radar</h1>
      <p class="or-sub">MTF market overview · manual review only — no orders, no entries, no signals.</p>
      <p class="or-meta">Last scan: <strong>${lastScan}</strong> · Data status: ${escapeHtml(model.dataStatus)}</p>
      ${renderCompactMarketContextLine(marketContext)}
      <div class="or-filters">${filters}</div>
    </header>
    ${watchBlock}
    <section class="or-table-section">
      <div class="or-table-wrap">
        <table class="or-mtf-table">
          <thead>
            <tr>
              <th>COIN</th>
              <th>4H</th>
              <th>1H</th>
              <th>15M</th>
              <th>5M</th>
              <th>OPPORTUNITY</th>
              <th>CONTEXT</th>
              <th>LOCATION</th>
              <th>LIQUIDITY</th>
              <th>EVENT</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </section>`;
}

export function renderOpportunityDetailHtml(
  record: OpportunityRecord,
  current: OpportunityCurrentMarketView | null,
  marketContext: MarketContextSummary | null = null,
  options?: OpportunityDetailRenderOptions
): string {
  const snap = record.alertSnapshot;
  const tfBlocks = renderMtfStructureGroupsHtml(snap, "alert");
  const longReview = renderLongReviewForDetail(record.symbol, {
    current: current?.structuralSnapshot,
    row: null,
    alert: snap,
    candlesByTf: options?.candlesByTf,
  });
  const reclaimPanel = renderReclaimPanelBlock(record.symbol, options);
  const reclaimL2 = renderReclaimLongReviewSupplement(record.symbol, options);

  const currentBlock = current
    ? `<section class="or-panel or-current">
        <h3>Current market</h3>
        <p class="or-muted">Evaluated ${escapeHtml(formatOpportunityDisplayFromUtcIso(current.evaluatedAtUtc))}</p>
        ${renderMtfStructureGroupsHtml(current.structuralSnapshot, "detail")}
      </section>`
    : "";

  const stageLine =
    record.alertLevel === "SETUP_DEVELOPING"
      ? `<p class="or-stage"><strong>Stage: SETUP DEVELOPING</strong> — potential pullback under HTF setup; manual review only.</p>`
      : record.alertLevel === "HTF_STRUCTURE_TRANSITION"
        ? `<p class="or-stage"><strong>Stage: 4H TRANSITION</strong> — 4H structure may be changing; review break and follow-through manually.</p>`
        : record.alertLevel === "HTF_STRUCTURE_LEG_FORMING"
          ? `<p class="or-stage"><strong>Stage: 4H LEG FORMING</strong> — first new structural leg on 4H; trend not yet confirmed by MSL.</p>`
          : "";

  const htfBreak = snap.htf4hBreak
    ? `<p class="or-muted">4H break (alert): ref ${snap.htf4hBreak.referenceStructureLabel} @ ${snap.htf4hBreak.referencePrice} · trigger bar ${snap.htf4hBreak.triggerBarIndex} · close ${snap.htf4hBreak.triggerClose}</p>`
    : "";

  const chainLine = record.chainId
    ? `<p class="or-muted">Chain: ${escapeHtml(record.chainId)} · seq ${record.chainSequence ?? 1} · ${escapeHtml(record.lifecyclePhase ?? "ACTIVE")}</p>`
    : "";

  return `
    <section class="or-detail">
      <h2>${escapeHtml(record.symbol)} · ${escapeHtml(formatOpportunityLevelLabel(record.alertLevel))}</h2>
      ${stageLine}
      ${chainLine}
      <p>Type: ${escapeHtml(record.reviewType)} · Pattern: ${escapeHtml(record.patternId.replace(/_/g, " "))}</p>
      <p>${escapeHtml(record.contextLabel === "COUNTER_TREND" ? "Context: COUNTER-TREND" : "Context: ALIGNED")}</p>
      <div class="or-charts-grid">
        <div id="or-chart-4h" class="or-chart-panel"></div>
        <div id="or-chart-1h" class="or-chart-panel"></div>
        <div id="or-chart-15m" class="or-chart-panel"></div>
        <div id="or-chart-5m" class="or-chart-panel"></div>
      </div>
      ${reclaimPanel}
      ${longReview}
      ${reclaimL2}
      <section class="or-panel">
        <h3>Alert snapshot</h3>
        <p class="or-muted">${escapeHtml(formatOpportunityDisplayFromUtcIso(record.createdAtUtc))}</p>
        ${htfBreak}
        ${tfBlocks}
      </section>
      ${currentBlock}
      ${renderMarketContextAtReviewPanel(marketContext, false)}
      <section class="or-panel">
        <h3>Why this alert?</h3>
        <p>${escapeHtml(record.whyGenerated)}</p>
        <p>${escapeHtml(record.reason)}</p>
      </section>
      <section class="or-panel">
        <h3>What to check?</h3>
        <p>${escapeHtml(record.whatToCheck)}</p>
        <p class="or-manual"><strong>MANUAL REVIEW</strong> — you make the final decision.</p>
      </section>
    </section>`;
}

export function renderSymbolOverviewDetailHtml(
  row: OpportunitySymbolOverviewRow,
  current: OpportunityCurrentMarketView | null,
  marketContext: MarketContextSummary | null = null,
  options?: OpportunityDetailRenderOptions
): string {
  if (row.latestStoredRecord) {
    return renderOpportunityDetailHtml(
      row.latestStoredRecord,
      current,
      marketContext,
      options
    );
  }
  const snap = row.structuralSnapshot ?? current?.structuralSnapshot;
  if (!snap) {
    return `<section class="or-detail"><h2>${escapeHtml(row.symbol)}</h2><p class="or-data-err">DATA ERROR — ${escapeHtml(row.scanError ?? "unavailable")}</p></section>`;
  }

  const tfBlocks = renderMtfStructureGroupsHtml(snap, "detail");
  const longReview = renderLongReviewForDetail(row.symbol, {
    current: current?.structuralSnapshot,
    row: row.structuralSnapshot,
    alert: null,
    candlesByTf: options?.candlesByTf,
  });
  const reclaimPanel = renderReclaimPanelBlock(row.symbol, options);
  const reclaimL2 = renderReclaimLongReviewSupplement(row.symbol, options);

  const liveOpp = formatOpportunityLevelLabel(row.currentOpportunityLevel);

  return `
    <section class="or-detail">
      <h2>${escapeHtml(row.symbol)} · Live overview</h2>
      <p>Opportunity: ${escapeHtml(liveOpp)} · Context: ${escapeHtml(row.mtfContext)}</p>
      <p class="or-muted">Location: ${escapeHtml(row.locationLabel)} · Event: ${escapeHtml(row.eventLabel)}</p>
      <div class="or-charts-grid">
        <div id="or-chart-4h" class="or-chart-panel"></div>
        <div id="or-chart-1h" class="or-chart-panel"></div>
        <div id="or-chart-15m" class="or-chart-panel"></div>
        <div id="or-chart-5m" class="or-chart-panel"></div>
      </div>
      ${reclaimPanel}
      ${longReview}
      ${reclaimL2}
      <section class="or-panel">
        <h3>Current structure</h3>
        ${tfBlocks}
      </section>
      ${renderMarketContextAtReviewPanel(marketContext, false)}
      <section class="or-panel">
        <h3>What to check?</h3>
        <p>4H → 1H → 15M → 5M alignment, location per timeframe, liquidity context, and whether a pullback setup is developing.</p>
        <p class="or-manual"><strong>MANUAL REVIEW</strong> — you make the final decision.</p>
      </section>
    </section>`;
}
