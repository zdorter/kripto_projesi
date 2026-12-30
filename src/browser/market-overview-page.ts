import {
  buildMarketContextSummary,
  directionCssClass,
  formatDirectionArrow,
  loadMarketOverviewCache,
  type MarketContextSummary,
  type MarketMetricId,
  type MarketMetricSnapshot,
  type MarketOverviewBundle,
} from "../market-overview";
import { formatOpportunityDisplayFromUtcIso } from "../opportunity-radar/opportunity-radar-display-format";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatUsd(n: number): string {
  if (n >= 1e12) {
    return `$${(n / 1e12).toFixed(2)}T`;
  }
  if (n >= 1e9) {
    return `$${(n / 1e9).toFixed(2)}B`;
  }
  return `$${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

function formatMetricValue(m: MarketMetricSnapshot): string {
  if (m.unit === "percent") {
    return `${m.value.toFixed(2)}%`;
  }
  return formatUsd(m.value);
}

function formatPctSigned(pct: number): string {
  return `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`;
}

/** Compact change cell: 24h-only and 7d-only omit redundant prefix; both use "24h … · 7d …". */
function formatChangeCompact(m: MarketMetricSnapshot): string {
  const h24 = m.change24hPct;
  const d7 = m.change7dPct;
  if (h24 !== null && d7 !== null) {
    return `24h ${formatPctSigned(h24)} · 7d ${formatPctSigned(d7)}`;
  }
  if (h24 !== null) {
    return formatPctSigned(h24);
  }
  if (d7 !== null) {
    return `7d ${formatPctSigned(d7)}`;
  }
  return "—";
}

function formatSourceCompact(m: MarketMetricSnapshot): string {
  const staleHtml = m.stale
    ? ` <span class="or-mkt-source-sep">·</span> <span class="or-mkt-stale">stale</span>`
    : "";
  return `${escapeHtml(m.sourceLabel)}${staleHtml}`;
}

function renderMetricTableRows(metrics: MarketMetricSnapshot[]): string {
  return metrics
    .map((m) => {
      const err = m.error ? `<span class="or-mkt-err">${escapeHtml(m.error)}</span>` : "";
      const titleAttr = escapeHtml(formatOpportunityDisplayFromUtcIso(m.asOfUtc));
      return `<tr>
    <td class="or-mkt-td-metric">
      <button type="button" class="or-mkt-row-btn" data-or-mkt-metric="${escapeHtml(m.id)}" title="As of ${titleAttr}" aria-label="${escapeHtml(m.label)} historical chart">
        <span class="or-mkt-metric-name">${escapeHtml(m.label)}</span>
      </button>
      ${err}
    </td>
    <td class="or-mkt-td-value">${escapeHtml(formatMetricValue(m))}</td>
    <td class="or-mkt-td-change">${escapeHtml(formatChangeCompact(m))}</td>
    <td class="or-mkt-td-source">${formatSourceCompact(m)}</td>
  </tr>`;
    })
    .join("");
}

export function renderMarketOverviewUnavailable(message: string): string {
  return `<section class="or-mkt-section" aria-label="Market Overview">
    <h2 class="or-mkt-heading">Market Overview</h2>
    <p class="or-mkt-unavail">${escapeHtml(message)}</p>
    <p class="or-muted">Nine-symbol Radar continues independently.</p>
  </section>`;
}

export function renderMarketOverviewSection(bundle: MarketOverviewBundle): string {
  const order: MarketMetricId[] = [
    "btc_d",
    "usdt_d",
    "others_d",
    "total",
    "total2",
    "total3",
  ];
  const byId = new Map(bundle.metrics.map((m) => [m.id, m]));
  const rowCaps = order.map((id) => byId.get(id)).filter(Boolean) as MarketMetricSnapshot[];
  const st = bundle.stablecoinSupply;
  const tableRows = renderMetricTableRows([...rowCaps, st]);

  const partial = bundle.partialFailure
    ? `<p class="or-mkt-partial">Partial data — some providers failed.</p>`
    : "";

  return `<section class="or-mkt-section" aria-label="Market Overview">
    <h2 class="or-mkt-heading">Market Overview</h2>
    ${partial}
    <div class="or-mkt-table-wrap">
      <table class="or-mkt-table" aria-label="Market cap and dominance metrics">
        <thead>
          <tr>
            <th scope="col" class="or-mkt-th-metric">Metric</th>
            <th scope="col" class="or-mkt-th-value">Value</th>
            <th scope="col" class="or-mkt-th-change">Change</th>
            <th scope="col" class="or-mkt-th-source">Source</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows}
        </tbody>
      </table>
    </div>
    ${renderMarketContextSummaryHtml(buildMarketContextSummary(bundle))}
    <div id="or-mkt-chart-modal" class="or-mkt-modal hidden" role="dialog" aria-hidden="true">
      <div class="or-mkt-modal-inner">
        <button type="button" class="or-mkt-modal-close" data-or-mkt-close>Close</button>
        <h3 id="or-mkt-chart-title"></h3>
        <div id="or-mkt-chart-host" class="or-mkt-chart-host"></div>
      </div>
    </div>
  </section>`;
}

export function renderMarketContextSummaryHtml(summary: MarketContextSummary): string {
  const btcCls = directionCssClass(summary.btcDominanceArrow);
  const stale = summary.stale ? `<span class="or-mkt-stale">stale snapshot</span>` : "";
  return `<section class="or-mkt-context" aria-label="Market Context">
    <h3 class="or-mkt-context-title">Market Context</h3>
    <p class="or-muted or-mkt-context-asof">As of ${escapeHtml(formatOpportunityDisplayFromUtcIso(summary.asOfUtc))} ${stale}</p>
    <ul class="or-mkt-context-list">
      <li><span>Market Size</span> <strong>${escapeHtml(summary.marketSize)}</strong> <span class="or-muted">${escapeHtml(formatDirectionArrow(summary.marketSize === "EXPANDING" ? "UP" : summary.marketSize === "CONTRACTING" ? "DOWN" : "FLAT"))}</span></li>
      <li><span>Risk Preference</span> <span class="or-muted">${escapeHtml(summary.riskPreferenceNote)}</span></li>
      <li><span>BTC Dominance</span> <strong class="${btcCls}">BTC.D ${escapeHtml(formatDirectionArrow(summary.btcDominanceArrow))}</strong></li>
      <li><span>Stablecoin Supply</span> <strong>${escapeHtml(summary.stablecoinSupply)}</strong></li>
      <li><span>Altcoin Breadth</span> <strong>${escapeHtml(summary.altcoinBreadth)}</strong></li>
    </ul>
    <p class="or-muted or-mkt-disclaimer">Descriptive context only — not entry/exit signals.</p>
  </section>`;
}

export function renderCompactMarketContextLine(summary: MarketContextSummary | null): string {
  if (!summary) {
    return "";
  }
  const btc = formatDirectionArrow(summary.btcDominanceArrow);
  const size =
    summary.marketSize === "EXPANDING" ? "↑" : summary.marketSize === "CONTRACTING" ? "↓" : "→";
  const alt =
    summary.altcoinBreadth === "EXPANDING"
      ? "↑"
      : summary.altcoinBreadth === "CONTRACTING"
        ? "↓"
        : "→";
  return `<p class="or-mkt-compact">Market Context: TOTAL ${size} · BTC.D ${btc} · Altcoin breadth ${alt} <span class="or-muted">(informational)</span></p>`;
}

export function renderMarketContextAtReviewPanel(
  current: MarketContextSummary | null,
  atAlertAvailable: boolean
): string {
  const currentBlock = current
    ? `<div class="or-mkt-review-block">
        <h4>Current Market Context</h4>
        ${renderMarketContextAtReviewLines(current)}
        <p class="or-muted">Source timestamps may differ from Binance Futures bars.</p>
      </div>`
    : `<p class="or-muted">Current Market Context unavailable.</p>`;

  const alertBlock = atAlertAvailable
    ? `<div class="or-mkt-review-block"><h4>Market Context at Alert</h4><p class="or-muted">—</p></div>`
    : `<div class="or-mkt-review-block"><h4>Market Context at Alert</h4><p class="or-muted">unavailable</p></div>`;

  return `<section class="or-panel or-mkt-at-review">
    <h3>Market Context at Review</h3>
    ${currentBlock}
    ${alertBlock}
  </section>`;
}

function renderMarketContextAtReviewLines(summary: MarketContextSummary): string {
  const st =
    summary.stablecoinSupply === "EXPANDING"
      ? "↑"
      : summary.stablecoinSupply === "CONTRACTING"
        ? "↓"
        : "→";
  const alt =
    summary.altcoinBreadth === "EXPANDING"
      ? "↑"
      : summary.altcoinBreadth === "CONTRACTING"
        ? "↓"
        : "→";
  const usdt =
    summary.riskPreferenceNote.includes("rising")
      ? "↑"
      : summary.riskPreferenceNote.includes("falling")
        ? "↓"
        : "→";
  return `<ul class="or-mkt-review-lines">
    <li>TOTAL <span class="${directionCssClass(summary.marketSize === "EXPANDING" ? "UP" : summary.marketSize === "CONTRACTING" ? "DOWN" : "FLAT")}">${summary.marketSize === "EXPANDING" ? "↑" : summary.marketSize === "CONTRACTING" ? "↓" : "→"}</span></li>
    <li>BTC.D <span class="${directionCssClass(summary.btcDominanceArrow)}">${formatDirectionArrow(summary.btcDominanceArrow)}</span></li>
    <li>USDT.D <span>${usdt}</span></li>
    <li>ALTCOIN <span>${alt}</span></li>
    <li>STABLECOINS <span>${st}</span></li>
  </ul>`;
}

export async function bindMarketOverviewInteractions(
  onChartRequest: (metricId: MarketMetricId | "stablecoin_supply") => void
): Promise<void> {
  const section = document.querySelector(".or-mkt-section");
  if (!section) {
    return;
  }
  for (const btn of section.querySelectorAll<HTMLButtonElement>("button[data-or-mkt-metric]")) {
    btn.addEventListener("click", () => {
      const id = btn.dataset.orMktMetric as MarketMetricId | "stablecoin_supply";
      onChartRequest(id);
    });
  }
  section.querySelector("[data-or-mkt-close]")?.addEventListener("click", () => {
    document.getElementById("or-mkt-chart-modal")?.classList.add("hidden");
  });
}

export async function openMarketMetricChart(
  metricId: MarketMetricId | "stablecoin_supply",
  label: string
): Promise<void> {
  const modal = document.getElementById("or-mkt-chart-modal");
  const host = document.getElementById("or-mkt-chart-host");
  const title = document.getElementById("or-mkt-chart-title");
  if (!modal || !host || !title) {
    return;
  }
  title.textContent = `${label} — daily history`;
  host.innerHTML = "";
  modal.classList.remove("hidden");

  const cache = await loadMarketOverviewCache();
  const points = cache?.historyByMetric?.[metricId] ?? [];
  if (points.length === 0) {
    host.innerHTML = "<p class='or-muted'>No historical observations cached yet.</p>";
    return;
  }

  const L = (globalThis as { LightweightCharts?: unknown }).LightweightCharts as
    | {
        createChart: (
          el: HTMLElement,
          opts: Record<string, unknown>
        ) => {
          addLineSeries: (opts: Record<string, unknown>) => {
            setData: (d: { time: string; value: number }[]) => void;
          };
          timeScale: () => { fitContent: () => void };
          remove: () => void;
        };
      }
    | undefined;
  if (!L) {
    host.textContent = "Chart library unavailable.";
    return;
  }
  const chart = L.createChart(host, {
    layout: { background: { color: "#1a222d" }, textColor: "#e8edf4" },
    width: host.clientWidth || 480,
    height: 220,
  });
  const series = chart.addLineSeries({ color: "#5b9cf5" });
  series.setData(
    points.map((p) => ({
      time: p.date,
      value: p.value,
    }))
  );
  chart.timeScale().fitContent();
}
