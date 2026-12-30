import type { BullishReclaimDescriptivePanelModel } from "../opportunity-radar/opportunity-radar-bullish-reclaim-descriptive-panel";
import type { BullishReclaim4hWatchListModel } from "../opportunity-radar/opportunity-radar-bullish-reclaim-watch-list";
import { coinDisplayLabelFromSymbol } from "../opportunity-radar/opportunity-radar-bullish-reclaim-watch-list";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderBullishReclaimDescriptivePanelHtml(
  model: BullishReclaimDescriptivePanelModel
): string {
  const statusCls =
    model.status === "ACTIVE"
      ? "or-reclaim-active"
      : model.status === "INSUFFICIENT_DATA"
        ? "or-reclaim-warn"
        : "or-reclaim-muted";
  const tier =
    model.tierId != null
      ? `<p class="or-reclaim-tier"><span class="or-reclaim-badge">${escapeHtml(model.tierId)}</span> ${escapeHtml(model.tierLabel ?? "")}</p>`
      : "";
  const headline = model.headline
    ? `<p class="or-reclaim-headline">${escapeHtml(model.headline)}</p>`
    : "";
  const bullets = model.bullets
    .map((b) => `<li>${escapeHtml(b)}</li>`)
    .join("");
  const policies = model.policyNotes
    .map((p) => `<li class="or-muted">${escapeHtml(p)}</li>`)
    .join("");
  const metrics = [
    model.metrics.declineATR != null
      ? `Decline ATR: ${model.metrics.declineATR.toFixed(2)}`
      : null,
    model.metrics.distanceToMslSwingLowATR != null
      ? `MSL low dist ATR: ${model.metrics.distanceToMslSwingLowATR.toFixed(2)}`
      : null,
    model.metrics.distanceToStructuralLowATR != null
      ? `Structural low dist ATR: ${model.metrics.distanceToStructuralLowATR.toFixed(2)}`
      : null,
    model.metrics.bodyATR != null ? `G body ATR: ${model.metrics.bodyATR.toFixed(2)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return `<section class="or-panel or-reclaim-panel ${statusCls}" aria-label="Bullish reclaim descriptive watch 4H" data-or-reclaim-panel="true">
    <header class="or-reclaim-header">
      <h3>4H Bullish Reclaim — Descriptive Watch</h3>
      <p class="or-muted or-reclaim-research-tag">Research panel · not an alert</p>
    </header>
    ${tier}
    ${headline}
    <ul class="or-reclaim-bullets">${bullets}</ul>
    ${metrics ? `<p class="or-muted or-reclaim-metrics">${escapeHtml(metrics)}</p>` : ""}
    ${model.candidateId ? `<p class="or-muted or-reclaim-id">${escapeHtml(model.candidateId)}</p>` : ""}
    <p class="or-reclaim-disclaimer"><strong>${escapeHtml(model.disclaimer)}</strong></p>
    <ul class="or-reclaim-policy">${policies}</ul>
  </section>`;
}

export function renderReclaimLongReviewSupplementHtml(line: string): string {
  return `<p class="or-muted or-reclaim-l2">${escapeHtml(line)}</p>`;
}

export function renderBullishReclaim4hWatchListHtml(
  model: BullishReclaim4hWatchListModel,
  selectedSymbol: string | null = null
): string {
  if (!model.panelEnabled) {
    return "";
  }
  const body =
    model.rows.length === 0
      ? `<p class="or-muted">${escapeHtml(model.emptyMessage)}</p>`
      : `<table class="or-reclaim-watch-table">
    <thead><tr>
      <th scope="col">Coin</th>
      <th scope="col">Reclaim Date</th>
      <th scope="col">Reclaim Time</th>
      <th scope="col">Reclaim Price</th>
    </tr></thead>
    <tbody>${model.rows
      .map((r) => {
        const sel = r.symbol === selectedSymbol ? " or-table-row-selected" : "";
        return `<tr class="or-table-row${sel}" data-or-symbol="${escapeHtml(r.symbol)}" tabindex="0">
        <td><strong>${escapeHtml(coinDisplayLabelFromSymbol(r.symbol))}</strong></td>
        <td>${escapeHtml(r.reclaimDateLocal)}</td>
        <td>${escapeHtml(r.reclaimTimeLocal)}</td>
        <td>${escapeHtml(
          r.reclaimPrice.toLocaleString(undefined, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 6,
          })
        )}</td>
      </tr>`;
      })
      .join("")}</tbody></table>`;
  return `<section class="or-panel or-reclaim-watch-panel" aria-label="4H Bullish Reclaim watch list" data-or-reclaim-watch-list="true">
    <header class="or-reclaim-header">
      <h3>OR Bullish Reclaim — 4H Watch List</h3>
      <p class="or-muted or-reclaim-research-tag">Loaded 4H history · inspect chart manually · not an alert</p>
    </header>
    ${body}
    <p class="or-reclaim-disclaimer or-muted">${escapeHtml(model.disclaimer)}</p>
  </section>`;
}
