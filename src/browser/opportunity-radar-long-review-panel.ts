import type { OpportunityStructuralSnapshot } from "../opportunity-radar/opportunity-radar-types";
import {
  buildLongManualReviewModel,
  parseLongReviewOverallSummary,
  validateLongReviewModel,
  type LongReviewTfBlock,
} from "../opportunity-radar/opportunity-radar-long-review";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function trendClass(trend: string): string {
  return trend === "BULLISH"
    ? "or-trend-bull"
    : trend === "BEARISH"
      ? "or-trend-bear"
      : "or-trend-neut";
}

function longContextClass(label: string | null | undefined): string {
  if (label === "SUPPORTIVE") {
    return "or-long-ctx-supportive";
  }
  if (label === "NOT_SUPPORTIVE") {
    return "or-long-ctx-not-supportive";
  }
  if (label === "NEUTRAL") {
    return "or-long-ctx-neutral";
  }
  return "";
}

function tfCardTrendClass(trend: string): string {
  return trend === "BULLISH"
    ? "or-tf-card-bull"
    : trend === "BEARISH"
      ? "or-tf-card-bear"
      : "or-tf-card-neut";
}

function longReviewRoleTitle(heading: string, timeframeId: string): string {
  const prefix = `${timeframeId} `;
  return heading.startsWith(prefix) ? heading.slice(prefix.length) : heading;
}

function pairBandSnippet(pairLine: string): string | null {
  const m = pairLine.match(/\(([HHHL]+)\): ([A-Z]+)/);
  return m ? m[2]! : null;
}

function legBandSnippet(activeLegLine: string): string | null {
  const m = activeLegLine.match(/^Active leg: ([A-Z]+)/);
  return m ? m[1]! : null;
}

function compactStructuralLine(b: LongReviewTfBlock): string {
  const hiLo = [b.highLabel, b.lowLabel].filter(Boolean).join(" + ") || "—";
  const hiBand = pairBandSnippet(b.highPairLine) ?? "—";
  const loBand = pairBandSnippet(b.lowPairLine) ?? "—";
  const leg = legBandSnippet(b.activeLegLine) ?? "—";
  return `${hiLo} · ${hiBand} / ${loBand} · ${leg} leg`;
}

function compactLocationLine(b: LongReviewTfBlock): string {
  if (b.locationLine === "Location: —") {
    return "Location: —";
  }
  const raw = b.locationLine.split(" ·")[0] ?? b.locationLine;
  const simplified = raw
    .replace(/Location: /i, "")
    .replace(/_STRUCTURE_REGION/g, "")
    .replace(/_/g, " ")
    .trim();
  if (/BELOW/i.test(simplified)) {
    return "Location: LOWER";
  }
  if (/ABOVE|UPPER/i.test(simplified)) {
    return "Location: UPPER";
  }
  if (/MID|MIDDLE|INSIDE/i.test(simplified)) {
    return "Location: MIDDLE";
  }
  return `Location: ${simplified}`;
}

function compactBreakLine(b: LongReviewTfBlock): string | null {
  if (b.breakEvent === "—") {
    return null;
  }
  return b.breakEvent.replace(/\s· bar \d+/, "");
}

function cardNarrative(b: LongReviewTfBlock): string {
  if (b.timeframeId === "4H") {
    if (b.trend === "BULLISH" && b.longContextLabel === "NOT_SUPPORTIVE") {
      return "MSL is bullish, but the current LONG context is NOT_SUPPORTIVE.";
    }
    if (b.longContextLabel === "SUPPORTIVE") {
      return "MSL BULLISH with supportive LONG context for manual review.";
    }
    if (b.trend === "BULLISH" && b.longContextLabel === "NEUTRAL") {
      return "MSL is bullish; LONG context is NEUTRAL for manual review.";
    }
  }
  return b.summarySentence;
}

function renderTfLongBlock(b: LongReviewTfBlock, heading: string): string {
  const roleTitle = longReviewRoleTitle(heading, b.timeframeId);
  const is4h = b.timeframeId === "4H";
  const cardExtraClass = is4h ? " or-long-tf-card-4h" : "";
  const narrative = cardNarrative(b);
  const compactStruct = compactStructuralLine(b);
  const loc = compactLocationLine(b);
  const brk = compactBreakLine(b);

  const longCtxBlock =
    is4h && b.longContextLabel != null
      ? `<p class="or-long-tf-longctx ${longContextClass(b.longContextLabel)}"><strong>LONG context:</strong> ${escapeHtml(b.longContextLabel)}</p>`
      : is4h && b.longContextUnavailable
        ? `<p class="or-long-tf-longctx or-long-ctx-unavailable"><strong>LONG context:</strong> unavailable</p>`
        : "";

  const hiLo = [b.highLabel, b.lowLabel].filter(Boolean).join(" + ") || "—";
  const detailsBody = `<ul class="or-long-facts">
      <li>Latest structure: ${escapeHtml(hiLo)}</li>
      <li>Last confirmed swing: ${escapeHtml(b.lastSwing)}</li>
      <li>${escapeHtml(b.shSl)}</li>
      <li>${escapeHtml(b.locationLine)}</li>
      <li>Break: ${escapeHtml(b.breakEvent)}</li>
      <li>${escapeHtml(b.highPairLine)}</li>
      <li>${escapeHtml(b.lowPairLine)}</li>
      <li>${escapeHtml(b.activeLegLine)}</li>
    </ul>
    <p class="or-long-interpret"><strong>Pair vs leg:</strong> ${escapeHtml(b.pairLegInterpretation)}</p>
    <p class="or-long-muted or-muted">${escapeHtml(b.roleLabel)}</p>
    <p class="or-long-muted or-muted">${escapeHtml(b.trendRule)}</p>
    <p class="or-long-muted or-muted or-long-full-summary">${escapeHtml(b.summarySentence)}</p>`;

  return `<article class="or-tf-card or-long-tf-card ${tfCardTrendClass(b.trend)}${cardExtraClass}" aria-label="${escapeHtml(heading)}">
    <header class="or-long-tf-card-head">
      <div class="or-long-tf-card-titles">
        <span class="or-long-tf-card-tf">${escapeHtml(b.timeframeId)}</span>
        <span class="or-long-tf-card-role">${escapeHtml(roleTitle)}</span>
      </div>
      <span class="or-trend ${trendClass(b.trend)}" title="MSL ${escapeHtml(b.trend)}">MSL ${escapeHtml(b.trend)}</span>
    </header>
    ${longCtxBlock}
    <p class="or-long-tf-card-narrative">${escapeHtml(narrative)}</p>
    <p class="or-long-tf-compact-line or-muted">${escapeHtml(compactStruct)}</p>
    <p class="or-long-tf-compact-line or-muted">${escapeHtml(loc)}</p>
    ${brk ? `<p class="or-long-tf-compact-line or-muted">Break: ${escapeHtml(brk)}</p>` : ""}
    <details class="or-long-tf-details">
      <summary>Structure details</summary>
      ${detailsBody}
    </details>
  </article>`;
}

export function renderLongManualReviewHtml(
  snap: OpportunityStructuralSnapshot,
  options?: { longContextUnavailable?: boolean }
): string {
  const model = buildLongManualReviewModel(snap, options);
  validateLongReviewModel(model);

  const overall = parseLongReviewOverallSummary(model.overallSummary);
  const overallBody = overall.lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("");
  const overallConclusion = overall.conclusion
    ? `<p class="or-long-overall-conclusion">${escapeHtml(overall.conclusion)}</p>`
    : "";

  const hierarchy = model.tfBlocks
    .map(
      (b) =>
        `<div class="or-long-hier-row"><span class="or-long-hier-tf">${escapeHtml(b.timeframeId)}</span><span class="or-muted">${escapeHtml(b.hierarchyLabel)}</span></div>`
    )
    .join("");

  const mtfTable = model.mtfRows
    .map(
      (r) =>
        `<div class="or-long-mtf-row"><span class="or-long-mtf-tf">${escapeHtml(r.tf)}</span><span class="or-trend ${trendClass(r.trend)}">${escapeHtml(r.trend)}</span><span class="or-long-mtf-mark">${escapeHtml(r.marker)}</span></div>`
    )
    .join("");

  const checklist = model.checklistLines
    .map((line) => `<li>${escapeHtml(line)}</li>`)
    .join("");

  const b4 = model.tfBlocks.find((x) => x.timeframeId === "4H")!;
  const b1 = model.tfBlocks.find((x) => x.timeframeId === "1H")!;
  const b15 = model.tfBlocks.find((x) => x.timeframeId === "15M")!;
  const b5 = model.tfBlocks.find((x) => x.timeframeId === "5M")!;

  return `<section class="or-panel or-long-review" aria-label="LONG manual review">
    <h3>LONG REVIEW</h3>
    <p class="or-muted or-long-intro">Manual structure review only — not a trade recommendation.</p>
    <div class="or-long-overall-summary" role="note">
      <h4 class="or-long-overall-title">Overall reading</h4>
      <ul class="or-long-overall-list">${overallBody}</ul>
      ${overallConclusion}
    </div>
    <div class="or-long-mtf-cards">
      <div class="or-mtf-group or-long-mtf-group-htf" aria-label="4H and 1H LONG review">
        <div class="or-mtf-group-grid">
          ${renderTfLongBlock(b4, "4H LONG CONTEXT")}
          ${renderTfLongBlock(b1, "1H STRUCTURAL SETUP EVIDENCE")}
        </div>
      </div>
      <div class="or-mtf-group" aria-label="15M and 5M LONG review">
        <div class="or-mtf-group-grid">
          ${renderTfLongBlock(b15, "15M PULLBACK STRUCTURE")}
          ${renderTfLongBlock(b5, "5M TIMING / CONFIRMATION")}
        </div>
      </div>
    </div>
    <details class="or-long-secondary-ref">
      <summary>Reference: MTF table, hierarchy, checklist</summary>
      <div class="or-long-flow">
        <span>4H</span><span class="or-long-flow-arrow">↓</span>
        <span>1H</span><span class="or-long-flow-arrow">↓</span>
        <span>15M</span><span class="or-long-flow-arrow">↓</span>
        <span>5M</span>
      </div>
      <div class="or-long-hierarchy">
        <h4>Structure hierarchy</h4>
        ${hierarchy}
      </div>
      <div class="or-long-mtf-summary">
        <h4>MTF trend markers</h4>
        ${mtfTable}
        <p class="or-long-mtf-expl${model.mtfPattern === "HTF_CONFLICT" ? " or-long-conflict" : ""}">${escapeHtml(model.mtfExplanation)}</p>
      </div>
      <div class="or-long-invalidation">
        <h4>LONG STRUCTURAL INVALIDATION REFERENCE</h4>
        <p>${escapeHtml(model.invalidationReference)}</p>
        <p class="or-muted">Analytical reference only — not a stop order.</p>
      </div>
      <div class="or-long-checklist">
        <h4>LONG MANUAL REVIEW checklist</h4>
        <ul>${checklist}</ul>
      </div>
    </details>
  </section>`;
}

