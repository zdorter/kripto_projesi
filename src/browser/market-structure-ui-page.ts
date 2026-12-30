import type { MarketStructureUiEducationPanel } from "./market-structure-ui-education-types";
import { formatEducationPrice } from "./market-structure-ui-education-presenter";
import type {
  MarketStructureUiScenarioInterpretationPanel,
  MarketStructureUiTier1Presentation,
  MarketStructureUiTier2Presentation,
  MarketStructureUiTimeframeTier1Card,
  MarketStructureUiTimeframeTier2Card,
  MarketStructureUiViewModel,
} from "./market-structure-ui-presenter-types";
import type { MarketStructureUiDecisionContextPanel } from "./market-structure-ui-decision-context-types";
import type { MarketStructureUiContextTransitionPanel } from "./market-structure-ui-context-transition-types";
import type { MarketStructureUiTradePlanningContextPanel } from "./market-structure-ui-trade-planning-context-types";
import type { MarketStructureUiStructuralReviewContextPanel } from "./market-structure-ui-structural-review-context-types";
import type { MarketStructureUiStructuralAlertCandidateContextPanel } from "./market-structure-ui-structural-alert-candidate-context-types";
import type { MarketStructureUiStructuralNotificationContextPanel } from "./market-structure-ui-structural-notification-context-types";
import { renderTradeDecisionReadinessContextPanelHtml } from "./market-structure-ui-trade-decision-readiness-context";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function badge(text: string, className = "badge"): string {
  return `<span class="${className}">${escapeHtml(text)}</span>`;
}

function renderList(items: readonly string[], empty = "—"): string {
  if (!items.length) {
    return `<p class="muted">${empty}</p>`;
  }
  return `<ul>${items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`;
}

function renderCompactRows(rows: readonly { id: string; summary: string }[], limit = 8): string {
  if (!rows.length) {
    return `<p class="muted">—</p>`;
  }
  const shown = rows.slice(0, limit);
  const rest = rows.length - shown.length;
  let html = `<ul class="compact-list">${shown
    .map((r) => `<li><code>${escapeHtml(r.id)}</code> ${escapeHtml(r.summary)}</li>`)
    .join("")}</ul>`;
  if (rest > 0) {
    html += `<p class="muted">+ ${rest} more</p>`;
  }
  return html;
}

function renderProtectedCandidates(
  label: string,
  rows: MarketStructureUiTimeframeTier1Card["protectedHighs"],
  multiple: boolean
): string {
  const multiTag = multiple ? ` ${badge("MULTIPLE CANDIDATES", "badge-warn")}` : "";
  if (!rows.length) {
    return `<h4>${escapeHtml(label)}${multiTag}</h4><p class="muted">—</p>`;
  }
  const items = rows
    .map(
      (r) =>
        `#${r.index} price ${escapeHtml(r.price)} · pivot ${r.pivotIndex} · ${escapeHtml(r.type)} · ${escapeHtml(r.statusAtE)}`
    )
    .join("</li><li>");
  return `<h4>${escapeHtml(label)}${multiTag}</h4><ul><li>${items}</li></ul>`;
}

function renderNativeHtfResearchBlock(
  native: MarketStructureUiTier1Presentation["nativeHtfResearchPresentation"]
): string {
  return `
<section class="panel native-htf-research">
  <h3>Native HTF · research status</h3>
  <p class="muted">${escapeHtml(native.researchDisclaimer)}</p>
  <ul>
    <li>Field parity: <code>${escapeHtml(native.fieldParityStatus)}</code></li>
    <li>Decimal normalized volume (research tier): <code>${escapeHtml(native.decimalNormalizedVolumeParityStatus)}</code></li>
    <li>Semantic parity (sampled): <code>${escapeHtml(native.semanticParityStatus)}</code></li>
    <li>Native HTF production: <code>${escapeHtml(native.nativeHtfProductionStatus)}</code></li>
    <li>Canonical HTF path: <code>${escapeHtml(native.canonicalHtfSourceTrack)}</code></li>
  </ul>
</section>`;
}

function renderTier1TimeframeCard(card: MarketStructureUiTimeframeTier1Card): string {
  return `
<section class="tf-card panel tier1" data-tf="${escapeHtml(card.timeframeId)}">
  <h3>${escapeHtml(card.timeframeId)} · structure</h3>
  <p>Trend context: <strong>${escapeHtml(card.trendContext)}</strong></p>
  <p>HH sequence: ${escapeHtml(card.highStructure.join(", ") || "—")}</p>
  <p>HL/LH/LL (low side): ${escapeHtml(card.lowStructure.join(", ") || "—")}</p>
  <p>Structure pairs: ${card.structurePairCount}</p>
  <p>BOS: ${card.bosCount} · CHoCH: ${card.chochCount} <span class="muted">(counts only — detail in research tier)</span></p>
  <h4>Protected</h4>
  ${renderProtectedCandidates("Protected High", card.protectedHighs, card.multipleProtectedHighs)}
  ${renderProtectedCandidates("Protected Low", card.protectedLows, card.multipleProtectedLows)}
  <h4>Liquidity foundation</h4>
  <p>BSL: ${card.bslCount} · SSL: ${card.sslCount} · EQH: ${card.eqhCount} · EQL: ${card.eqlCount} · Pools: ${card.poolCount}</p>
</section>`;
}

function renderTier2TimeframeCard(card: MarketStructureUiTimeframeTier2Card): string {
  const se = card.structureEvents;
  return `
<section class="tf-card panel tier2" data-tf="${escapeHtml(card.timeframeId)}">
  <h4>${escapeHtml(card.timeframeId)} · structure detail</h4>
  <p>Zigzag spine: ${card.zigzagSpineCount} · Internal: ${card.internalStructureCount} · External: ${card.externalStructureCount}</p>
  <h4>BOS / CHoCH rows</h4>
  ${renderCompactRows(se.bosRows, 12)}
  ${renderCompactRows(se.chochRows, 12)}
  <h4>Liquidity events</h4>
  <p>Touch: ${card.wickTouchCount} · Sweep: ${card.sweepCount} · Taken: ${card.takenCount} · Reclaim: ${card.reclaimCount}</p>
  <h4>Lifecycle</h4>
  ${renderList(
    Object.entries(card.lifecycleCounts).map(([k, v]) => `${k}: ${v}`),
    "No lifecycle projections"
  )}
  <h4>MSS ${badge("RESEARCH ONLY", "badge-research")}</h4>
  <p class="muted">Not a signal, entry, or direction. ${escapeHtml(card.mssPresentationNote)}</p>
  <p>Events: ${card.mssCount}</p>
  ${renderCompactRows(card.mssEventRows, 12)}
  <h4>Liquidity → Structure (7D) · descriptive only</h4>
  <p class="muted">Not setup sequence or trade confirmation.</p>
  ${renderCompactRows(card.sameTfAssociationRows, 12)}
  <p class="muted eval-line">Eval bar ${card.evaluationBarIndex} · ${escapeHtml(card.evaluationTimestampUtc)}</p>
</section>`;
}

function renderScenarioTimeline(
  panel: import("./market-structure-ui-scenario-timeline-types").MarketStructureUiScenarioTimelinePanel
): string {
  if (panel.availability === "EMPTY") {
    return `
<details class="panel scenario-timeline tier2" id="msl-scenario-timeline-details">
  <summary>Scenario timeline</summary>
  <p class="disclaimer">${escapeHtml(panel.disclaimer)}</p>
  <p class="muted">${escapeHtml(panel.descriptiveObservationNote)}</p>
</details>`;
  }

  const renderSnap = (
    title: string,
    snap: NonNullable<typeof panel.current>
  ) => `
  <div class="timeline-snapshot">
    <h4>${escapeHtml(title)}</h4>
    <p><strong>${escapeHtml(snap.evaluationHeader)}</strong></p>
    <p>HTF: ${escapeHtml(snap.htfTrend)} · LTF: ${escapeHtml(snap.ltfTrend)}</p>
    <p>PRIMARY: ${escapeHtml(snap.primaryLine)}</p>
    <p>ALTERNATIVE: ${escapeHtml(snap.alternativeLine)}</p>
    <p>Required transition: ${escapeHtml(snap.requiredTransitions.join(", ") || "—")}</p>
    <p>Structural invalidation: ${escapeHtml(snap.invalidationSummary)} — ${escapeHtml(snap.invalidationNote)}</p>
    <p>Liquidity: ${escapeHtml(snap.liquiditySummary)}</p>
    <p>MTF alignment: ${escapeHtml(snap.mtfAlignmentSummary)}</p>
    ${
      snap.unresolvedItems.length
        ? `<p>Unresolved: ${escapeHtml(snap.unresolvedItems.join(" · "))}</p>`
        : ""
    }
  </div>`;

  const changesBlock =
    panel.whatChanged.length || panel.changeCodes.length
      ? `<h4>What changed?</h4>${renderList([...panel.whatChanged])}
         <h4>Why did it change?</h4>${renderList([...panel.whyChanged])}
         ${
           panel.evidenceAdded.length
             ? `<h4>Evidence added</h4>${renderList([...panel.evidenceAdded])}`
             : ""
         }
         ${
           panel.evidenceRemoved.length
             ? `<h4>Evidence removed</h4>${renderList([...panel.evidenceRemoved])}`
             : ""
         }`
      : `<p class="muted">No changes from previous snapshot in session timeline.</p>`;

  const history = panel.recentEntries.length
    ? `<h4>Recent evaluations</h4><ul>${panel.recentEntries
        .map(
          (e) =>
            `<li><code>${escapeHtml(e.evaluationHeader)}</code> — ${escapeHtml(e.changeSummary)}</li>`
        )
        .join("")}</ul>`
    : "";

  return `
<details class="panel scenario-timeline tier2" id="msl-scenario-timeline-details" open>
  <summary>Scenario timeline</summary>
  <p class="disclaimer">${escapeHtml(panel.disclaimer)}</p>
  <p class="badge-row">${badge(panel.researchBanner, "badge-research")}</p>
  ${panel.current ? renderSnap("Current snapshot", panel.current) : ""}
  ${panel.previous ? renderSnap("Previous snapshot", panel.previous) : ""}
  ${changesBlock}
  ${history}
  <p class="muted">${escapeHtml(panel.descriptiveObservationNote)}</p>
</details>`;
}

function renderMarketLocation(
  panel: import("./market-structure-ui-market-location-types").MarketStructureUiMarketLocationPanel
): string {
  const renderLeg = (
    title: string,
    leg: NonNullable<typeof panel.ltf>
  ) => `
  <div class="location-leg">
    <h4>${escapeHtml(title)} · ${escapeHtml(leg.timeframeLabel)}</h4>
    <p>Trend: ${escapeHtml(leg.trend)}</p>
    <p>Location: <strong>${escapeHtml(leg.classification)}</strong></p>
    <p class="muted">${escapeHtml(leg.classificationNote)}</p>
    <p>Protected High: ${escapeHtml(leg.protectedHighSummary)} · Protected Low: ${escapeHtml(leg.protectedLowSummary)}</p>
    ${
      leg.referenceRows.length
        ? `<ul>${leg.referenceRows
            .map(
              (r) =>
                `<li>${escapeHtml(r.label)}: ${escapeHtml(r.price)} · ${escapeHtml(r.status)}</li>`
            )
            .join("")}</ul>`
        : ""
    }
  </div>`;

  return `
<details class="panel market-location tier2" id="msl-market-location-details" open>
  <summary>Market location</summary>
  <p class="disclaimer">${escapeHtml(panel.disclaimer)}</p>
  <p class="badge-row">${badge(panel.researchBanner, "badge-research")}</p>
  <p><strong>Evaluation price</strong> ${escapeHtml(panel.evaluationPrice)} · ${escapeHtml(panel.evaluationHeader)}</p>
  <h4>Scenario (MSL-16 passthrough)</h4>
  <p>PRIMARY: ${escapeHtml(panel.scenarioPrimary)}</p>
  <p>ALTERNATIVE: ${escapeHtml(panel.scenarioAlternative)}</p>
  ${panel.htf ? renderLeg("HTF", panel.htf) : ""}
  ${panel.ltf ? renderLeg("LTF", panel.ltf) : ""}
  <h4>Location comparison</h4>
  <p>${escapeHtml(panel.locationComparison)} — ${escapeHtml(panel.locationComparisonNote)}</p>
  <h4>Liquidity context</h4>
  <p>${escapeHtml(panel.liquiditySummary)}</p>
  <p class="muted">${escapeHtml(panel.liquidityInteractions)}</p>
  <p class="muted">${escapeHtml(panel.descriptiveNote)}</p>
</details>`;
}

export function renderScenarioInterpretation(panel: MarketStructureUiScenarioInterpretationPanel): string {
  const notEstablishedPrimary =
    "PRIMARY: NOT ESTABLISHED — scenario read-model has no primary interpretation at this evaluation.";
  const notEstablishedAlternative =
    "ALTERNATIVE: NOT ESTABLISHED — read-model has no alternative scenario at this evaluation (descriptive only, not a prediction).";
  const renderCard = (card: NonNullable<MarketStructureUiScenarioInterpretationPanel["primary"]>) => {
    const roleLabel = card.role === "PRIMARY" ? "PRIMARY SCENARIO" : "ALTERNATIVE SCENARIO";
    return `
<section class="panel scenario-card tier1" data-scenario-role="${escapeHtml(card.role)}">
  <h3>${escapeHtml(roleLabel)}</h3>
  <p class="scenario-type"><strong>${escapeHtml(card.scenarioTypeLabel)}</strong></p>
  <p class="scenario-status">${escapeHtml(card.statusLabel)}</p>
  <p>HTF: ${escapeHtml(card.htfTrend ?? "—")} · LTF: ${escapeHtml(card.ltfTrend ?? "—")}</p>
  <h4>Observed evidence</h4>
  ${renderList([...card.observedEvidence])}
  <h4>Required transition</h4>
  ${renderList([...card.requiredTransitions])}
  <h4>Structural invalidation</h4>
  <p><strong>${escapeHtml(card.structuralInvalidationLabel)}</strong></p>
  <p class="muted">${escapeHtml(card.structuralInvalidationNote)}</p>
  ${
    card.structuralReferencePivotIndex != null && card.structuralReferenceLabel
      ? `<p><button type="button" class="goto-structure-ref" data-goto-pivot="${card.structuralReferencePivotIndex}">Structural reference: ${escapeHtml(card.structuralReferenceLabel)}</button></p>`
      : ""
  }
  <h4>Liquidity context</h4>
  <p>${escapeHtml(card.liquiditySummary)}</p>
  ${
    card.liquidityInteractionFamilies.length
      ? `<p>Observed interaction: ${escapeHtml(card.liquidityInteractionFamilies.join(", "))}</p>`
      : ""
  }
</section>`;
  };

  const parts: string[] = [
    `<section class="panel scenario-interpretation tier1"><h2>Scenario interpretation</h2>`,
    `<p class="disclaimer">${escapeHtml(panel.globalDisclaimer)}</p>`,
    `<p class="badge-row">${badge(panel.researchOnlyBanner, "badge-research")}</p>`,
  ];
  if (panel.primary) {
    parts.push(renderCard(panel.primary));
  } else {
    parts.push(`<p class="scenario-not-established muted">${escapeHtml(notEstablishedPrimary)}</p>`);
  }
  parts.push("<hr />");
  if (panel.alternative) {
    parts.push(renderCard(panel.alternative));
  } else {
    parts.push(
      `<p class="scenario-not-established muted">${escapeHtml(notEstablishedAlternative)}</p>`
    );
  }
  parts.push(`<h3>What would change?</h3>`);
  if (panel.primary?.structuralInvalidationNote?.trim()) {
    parts.push(
      `<p class="muted">${escapeHtml(panel.primary.structuralInvalidationNote.trim())}</p>`
    );
  } else {
    parts.push(
      `<p class="muted">NOT ESTABLISHED — no structural invalidation note in read-model at this evaluation.</p>`
    );
  }
  parts.push(
    `<h3>Interpretation</h3><p>${escapeHtml(panel.globalInterpretation)}</p>`,
    `</section>`
  );
  return parts.join("\n");
}

function renderEducationalOhlcvWindowPanel(
  education: MarketStructureUiEducationPanel
): string {
  const w = education.educationalOhlcvWindow;
  if (!w) {
    return "";
  }
  const head = `<tr><th>Idx</th><th>Time (UTC)</th><th>Open</th><th>High</th><th>Low</th><th>Close</th><th>Vol</th><th>Wick H</th><th>Wick L</th><th>SP</th></tr>`;
  const body = w.candles
    .map((c) => {
      const evalMark = c.candleIndex === w.evaluationBarIndex ? " · eval" : "";
      return `<tr class="edu-ohlcv-row" data-candle-index="${c.candleIndex}"><td>${c.candleIndex}${evalMark}</td><td>${escapeHtml(c.timeUtc.replace(" UTC", ""))}</td><td>${escapeHtml(c.open)}</td><td>${escapeHtml(c.high)}</td><td>${escapeHtml(c.low)}</td><td>${escapeHtml(c.close)}</td><td>${escapeHtml(c.volume)}</td><td>${escapeHtml(c.wickHigh)}</td><td>${escapeHtml(c.wickLow)}</td><td>${c.structurePointType ?? "—"}</td></tr>`;
    })
    .join("");
  return `
<details class="panel educational-ohlcv-window">
  <summary>1H Educational Candle Data (${w.windowSizeReturned})</summary>
  <p class="disclaimer">${escapeHtml(w.disclaimer)}</p>
  <p class="muted">Educational data only · Sort: ${w.sortOrder.replace(/_/g, " ").toLowerCase()}</p>
  <dl class="kv">
    <dt>Symbol</dt><dd>${escapeHtml(w.symbol ?? "—")}</dd>
    <dt>Timeframe</dt><dd>${escapeHtml(w.timeframeId)}</dd>
    <dt>Evaluation</dt><dd>E=${w.evaluationBarIndex} · ${escapeHtml(w.evaluationTimeUtc)}</dd>
    <dt>Candles</dt><dd>${w.windowSizeReturned} / ${w.windowSizeRequested} requested</dd>
    <dt>Range</dt><dd>${escapeHtml(w.firstCandleTimeUtc)} → ${escapeHtml(w.lastCandleTimeUtc)}</dd>
  </dl>
  <div class="structure-table-wrap">
    <table class="structure-table"><thead>${head}</thead><tbody>${body}</tbody></table>
  </div>
</details>`;
}

function renderStructurePointsPanel(
  education: MarketStructureUiEducationPanel,
  filter: "ALL" | "SH" | "SL",
  open: boolean
): string {
  const openAttr = open ? " open" : "";
  if (education.availability !== "ACTIVE") {
    return `<details class="panel structure-points" id="msl-structure-points-details"${openAttr}><summary>Structure Points</summary><p class="muted">${escapeHtml(education.statusMessage ?? "NOT ESTABLISHED")}</p></details>`;
  }
  const rows = education.structurePoints.filter((r) => {
    if (filter === "ALL") {
      return true;
    }
    return r.type === filter;
  });
  const head = `<tr><th>Time</th><th>Type</th><th>Wick</th><th>Open</th><th>High</th><th>Low</th><th>Close</th><th>Vol</th><th>Relation</th></tr>`;
  const body = rows
    .map((r) => {
      const rel =
        r.relationLabel && r.deltaFromPreviousSameSide != null
          ? `${r.relationLabel} (${r.deltaFromPreviousSameSide >= 0 ? "+" : ""}${formatEducationPrice(r.deltaFromPreviousSameSide)})`
          : r.relationLabel ?? "—";
      return `<tr class="structure-point-row" data-structure-pivot="${r.pivotIndex}" tabindex="0"><td>${escapeHtml(r.timeUtc.replace(" UTC", ""))}</td><td>${r.type}</td><td>${formatEducationPrice(r.wickPrice)}</td><td>${formatEducationPrice(r.open)}</td><td>${formatEducationPrice(r.high)}</td><td>${formatEducationPrice(r.low)}</td><td>${formatEducationPrice(r.close)}</td><td>${formatEducationPrice(r.volume)}</td><td>${escapeHtml(rel)}</td></tr>`;
    })
    .join("");
  return `
<details class="panel structure-points" id="msl-structure-points-details"${openAttr}>
  <summary>Structure Points (${rows.length})</summary>
  <p class="muted">Wick = SH High / SL Low · Close = candle close at pivot bar (educational read-only).</p>
  <div class="structure-filter-bar">
    <button type="button" class="structure-filter${filter === "ALL" ? " active" : ""}" data-structure-filter="ALL">All</button>
    <button type="button" class="structure-filter${filter === "SH" ? " active" : ""}" data-structure-filter="SH">SH</button>
    <button type="button" class="structure-filter${filter === "SL" ? " active" : ""}" data-structure-filter="SL">SL</button>
    <span class="muted">TF ${escapeHtml(education.chartTimeframeId)} · 15M NOT ESTABLISHED</span>
  </div>
  <div class="structure-table-wrap">
    <table class="structure-table"><thead>${head}</thead><tbody>${body || `<tr><td colspan="9">—</td></tr>`}</tbody></table>
  </div>
</details>`;
}

function renderStructureDecisionContext(panel: MarketStructureUiDecisionContextPanel): string {
  return `
<details class="panel structure-decision-context tier1" open>
  <summary>${escapeHtml(panel.researchBanner)}</summary>
  <p class="disclaimer">${escapeHtml(panel.disclaimer)}</p>
  <div class="decision-grid">
    <div><strong>HTF ${escapeHtml(panel.htfTimeframeLabel)}</strong><br/>${escapeHtml(panel.htfTrend)}</div>
    <div><strong>LTF ${escapeHtml(panel.ltfTimeframeLabel)}</strong><br/>${escapeHtml(panel.ltfTrend)}</div>
    <div><strong>STRUCTURE</strong><br/>${escapeHtml(panel.structureAlignment)}</div>
  </div>
  <h4>PRIMARY</h4>
  <p><strong>${escapeHtml(panel.primaryFamily)}</strong> · ${escapeHtml(panel.primaryStatus)}</p>
  <h4>ALTERNATIVE</h4>
  <p><strong>${escapeHtml(panel.alternativeFamily)}</strong>${panel.alternativePresent ? ` · ${escapeHtml(panel.alternativeStatus)}` : ""}</p>
  <h4>MARKET LOCATION</h4>
  <p>HTF: ${escapeHtml(panel.marketLocationHtf)} · LTF: ${escapeHtml(panel.marketLocationLtf)}</p>
  <p>Comparison: ${escapeHtml(panel.locationComparison)} — ${escapeHtml(panel.locationComparisonNote)}</p>
  <h4>CURRENT STRUCTURAL CONTEXT</h4>
  ${renderList([...panel.currentStructuralContext])}
  <h4>WATCH / CONTEXT CHANGE</h4>
  ${renderList([...panel.watchLines, ...panel.contextChangeLines, ...panel.primaryRequiredLines, ...panel.alternativeRequiredLines])}
  <p class="muted">Invalidation: ${escapeHtml(panel.invalidationSummary)}</p>
  <h4>LATEST CHANGE</h4>
  ${renderList([...panel.latestChangeSummary], panel.timelineAvailability === "NOT AVAILABLE" ? "NOT AVAILABLE" : "—")}
  <h4>LIQUIDITY CONTEXT</h4>
  <p>${escapeHtml(panel.liquiditySummary)}</p>
  <p class="muted">${escapeHtml(panel.liquidityNote)}</p>
  <h4>Structure snapshot (counts)</h4>
  <p class="muted">${escapeHtml(panel.structureCountsSummary)}</p>
  ${renderList([...panel.headlineLines], "—")}
</details>`;
}

function renderContextTransition(panel: MarketStructureUiContextTransitionPanel): string {
  return `
<details class="panel context-transition tier1">
  <summary>${escapeHtml(panel.researchBanner)}</summary>
  <p class="disclaimer">${escapeHtml(panel.disclaimer)}</p>
  <p><strong>CURRENT STATE</strong><br/>${escapeHtml(panel.state)}</p>
  <h4>PREVIOUS STATE</h4>
  <p>Primary: ${escapeHtml(panel.previousPrimary)} · HTF ${escapeHtml(panel.previousHtfTrend)} · LTF ${escapeHtml(panel.previousLtfTrend)}</p>
  <h4>CURRENT</h4>
  <p>Primary: ${escapeHtml(panel.currentPrimary)} · HTF ${escapeHtml(panel.currentHtfTrend)} · LTF ${escapeHtml(panel.currentLtfTrend)}</p>
  <h4>TRANSITION</h4>
  <p>Detected: ${panel.transitionDetected ? "yes" : "no"} · ${escapeHtml(panel.transitionCategory)}</p>
  <h4>WHAT CHANGED</h4>
  ${renderList([...panel.whatChanged])}
  <h4>WHY</h4>
  ${renderList([...panel.whyChanged])}
  <h4>PRIMARY CONTEXT</h4>
  <p>${escapeHtml(panel.primaryFamily)} · ${escapeHtml(panel.primaryStatus)}</p>
  <h4>ALTERNATIVE CONTEXT</h4>
  <p>${escapeHtml(panel.alternativeFamily)} · ${escapeHtml(panel.alternativeStatus)}${panel.alternativeObserved ? " · observed" : ""}</p>
  <h4>STRUCTURAL OBSERVATION</h4>
  ${renderList([...panel.observations])}
  <h4>REASSESSMENT</h4>
  <p>${panel.reassessmentRequired ? "Required" : "Not required"} — ${escapeHtml(panel.reassessmentReason)}</p>
  <h4>MARKET LOCATION CHANGE</h4>
  <p>${escapeHtml(panel.marketLocationPrevious)} → ${escapeHtml(panel.marketLocationCurrent)}${panel.locationChanged ? " (changed)" : ""}</p>
  <h4>TIMELINE</h4>
  <p>${panel.timelineAvailable ? "Available" : "NOT AVAILABLE"}</p>
  ${renderList(panel.timelineChangeCodes.map((c) => c), "—")}
</details>`;
}

function renderStructuralReviewContext(panel: MarketStructureUiStructuralReviewContextPanel): string {
  const comparison =
    panel.comparisonRows.length > 0
      ? `<h4>PREVIOUS vs CURRENT</h4><ul>${panel.comparisonRows
          .map(
            (r) =>
              `<li><strong>${escapeHtml(r.field)}</strong>: ${escapeHtml(r.previous)} → ${escapeHtml(r.current)}</li>`
          )
          .join("")}</ul>`
      : `<h4>PREVIOUS vs CURRENT</h4><p>HTF: ${escapeHtml(panel.previousHtf)} → ${escapeHtml(panel.currentHtf)}</p>
  <p>LTF: ${escapeHtml(panel.previousLtf)} → ${escapeHtml(panel.currentLtf)}</p>
  <p>Primary: ${escapeHtml(panel.previousPrimary)} → ${escapeHtml(panel.currentPrimary)}</p>
  <p>Location: ${escapeHtml(panel.previousLocation)} → ${escapeHtml(panel.currentLocation)}</p>
  <p>Structural condition: ${escapeHtml(panel.previousCondition)} → ${escapeHtml(panel.currentCondition)}</p>`;
  return `
<details class="panel structural-review-context tier1">
  <summary>${escapeHtml(panel.researchBanner)}</summary>
  <p class="disclaimer">${escapeHtml(panel.disclaimer)}</p>
  <p class="muted">${escapeHtml(panel.importantNote)}</p>
  <h4>STATE</h4>
  <p><strong>${escapeHtml(panel.state)}</strong> · Review required: ${panel.reviewRequired ? "yes" : "no"} · Priority: ${escapeHtml(panel.reviewPriority)}</p>
  <h4>CURRENT CONTEXT</h4>
  <p>HTF ${escapeHtml(panel.htfTrend)} · LTF ${escapeHtml(panel.ltfTrend)}</p>
  <p>Primary: ${escapeHtml(panel.primaryScenario)} (${escapeHtml(panel.primaryStatus)})</p>
  <p>Alternative: ${escapeHtml(panel.alternativeScenario)} (${escapeHtml(panel.alternativeStatus)})</p>
  <h4>WHY REVIEW?</h4>
  ${renderList([...panel.whyReview])}
  <h4>WHAT CHANGED?</h4>
  ${renderList([...panel.whatChanged])}
  <h4>REVIEW TARGETS</h4>
  ${renderList([...panel.reviewTargets])}
  ${comparison}
  <h4>REASONS</h4>
  ${renderList(panel.reasons.map((r) => `${r.label}: ${r.description}`))}
  <h4>REASSESSMENT</h4>
  <p>${panel.reassessmentRequired ? "Required" : "Not required"} — ${escapeHtml(panel.reassessmentReason)}</p>
  <h4>TIMELINE</h4>
  <p>${panel.timelineAvailable ? "Available" : "NOT AVAILABLE"}</p>
</details>`;
}

function renderStructuralAlertCandidate(panel: MarketStructureUiStructuralAlertCandidateContextPanel): string {
  const what =
    panel.whatChanged.length > 0
      ? `<ul>${panel.whatChanged
          .map(
            (r) =>
              `<li><strong>${escapeHtml(r.field)}</strong>: ${escapeHtml(r.previous)} → ${escapeHtml(r.current)}</li>`
          )
          .join("")}</ul>`
      : renderList([]);
  return `
<details class="panel structural-alert-candidate tier1">
  <summary>${escapeHtml(panel.researchBanner)}</summary>
  <p class="disclaimer">${escapeHtml(panel.disclaimer)}</p>
  <p class="muted">${escapeHtml(panel.importantNote)}</p>
  <h4>STATE</h4>
  <p><strong>${escapeHtml(panel.state)}</strong> · Candidate: ${panel.isCandidate ? "yes" : "no"} · Priority: ${escapeHtml(panel.priority)}</p>
  <h4>TYPE</h4>
  <p>${escapeHtml(panel.alertType)}</p>
  <h4>WHY</h4>
  ${renderList([...panel.whyLines])}
  <h4>WHAT CHANGED</h4>
  ${what}
  <h4>REVIEW</h4>
  ${renderList([...panel.reviewTargets])}
  <h4>CURRENT CONTEXT</h4>
  <p>${escapeHtml(panel.currentHtf)} · ${escapeHtml(panel.currentLtf)}</p>
  <p>Primary ${escapeHtml(panel.currentPrimary)} · Alternative ${escapeHtml(panel.currentAlternative)}</p>
  <h4>PLANNING CONTEXT</h4>
  <p>${escapeHtml(panel.planningSide)} · ${escapeHtml(panel.structuralCondition)} · ${escapeHtml(panel.planningStatus)}</p>
  <h4>SUMMARY</h4>
  <p>${escapeHtml(panel.summary)}</p>
  <h4>DEDUPLICATION</h4>
  <p>Fingerprint: <code>${escapeHtml(panel.fingerprint)}</code></p>
  <p>${panel.suppressed ? "Suppressed" : "Not suppressed"} — ${escapeHtml(panel.suppressionReason)}</p>
</details>`;
}

function renderStructuralNotification(panel: MarketStructureUiStructuralNotificationContextPanel): string {
  return `
<details class="panel structural-notification tier1">
  <summary>${escapeHtml(panel.researchBanner)}</summary>
  <p class="disclaimer">${escapeHtml(panel.disclaimer)}</p>
  <p class="muted">${escapeHtml(panel.importantNote)}</p>
  <h4>STATE</h4>
  <p><strong>${escapeHtml(panel.state)}</strong></p>
  <h4>CHANNEL</h4>
  <p>${escapeHtml(panel.channel)} · Telegram: ${escapeHtml(panel.telegramConfigured)}</p>
  <h4>TYPE</h4>
  <p>${escapeHtml(panel.notificationType)}</p>
  <h4>PRIORITY</h4>
  <p>${escapeHtml(panel.priority)}</p>
  <h4>SUMMARY</h4>
  <p>${escapeHtml(panel.summary)}</p>
  <h4>REASON</h4>
  <p>${escapeHtml(panel.primaryReason)}</p>
  <h4>MESSAGE PREVIEW</h4>
  <pre class="muted">${escapeHtml(panel.messagePreview)}</pre>
  <h4>FINGERPRINT</h4>
  <p><code>${escapeHtml(panel.fingerprint)}</code></p>
  <h4>DELIVERY</h4>
  <p>${escapeHtml(panel.deliveryStatus)}${panel.suppressed ? " · Suppressed" : ""}</p>
  <p class="muted">${escapeHtml(panel.suppressionReason)}</p>
</details>`;
}

function renderTradePlanningContext(panel: MarketStructureUiTradePlanningContextPanel): string {
  return `
<details class="panel trade-planning-context tier1">
  <summary>${escapeHtml(panel.researchBanner)}</summary>
  <p class="disclaimer">${escapeHtml(panel.disclaimer)}</p>
  <p class="muted">${escapeHtml(panel.importantNote)}</p>
  <h4>CURRENT MARKET CONTEXT</h4>
  <p>HTF ${escapeHtml(panel.htfTrend)} · LTF ${escapeHtml(panel.ltfTrend)}</p>
  <p>PRIMARY · ${escapeHtml(panel.primaryScenario)} · ALTERNATIVE · ${escapeHtml(panel.alternativeScenario)}</p>
  <h4>PLANNING CONTEXT</h4>
  <p><strong>${escapeHtml(panel.planningSide)}</strong></p>
  <h4>STRUCTURAL CONDITION</h4>
  <p>${escapeHtml(panel.structuralCondition)} · Status: ${escapeHtml(panel.structuralConditionStatus)}</p>
  <h4>STRUCTURAL INVALIDATION REFERENCE</h4>
  <p>${escapeHtml(panel.invalidationStatus)} · ${escapeHtml(panel.invalidationSummary)}</p>
  ${renderList([...panel.invalidationCandidates])}
  <h4>CURRENT PRICE</h4>
  <p>${escapeHtml(panel.currentPrice)} · ${escapeHtml(panel.planningReferenceKind)}</p>
  <h4>STRUCTURAL PRICE REFERENCES</h4>
  ${renderList([...panel.structuralReferences])}
  <h4>POTENTIAL REACTION REFERENCES</h4>
  ${renderList([...panel.potentialReactions])}
  <h4>RISK / REWARD</h4>
  <p>Risk distance: ${escapeHtml(panel.riskDistance)}</p>
  ${renderList([...panel.riskRewardRows])}
  <h4>PLANNING STATUS</h4>
  <p>${escapeHtml(panel.planningStatus)}</p>
  <h4>REASSESSMENT</h4>
  <p>${panel.reassessmentRequired ? "Required" : "Not required"} — ${escapeHtml(panel.reassessmentReason)}</p>
  <h4>ALTERNATIVE PLANNING CONTEXT</h4>
  <p>${escapeHtml(panel.alternativePlanningSide)} · ${escapeHtml(panel.alternativeCondition)}</p>
</details>`;
}

function renderMtfTier1(t1: MarketStructureUiTier1Presentation): string {
  const m = t1.mtfSummary;
  if (!m) {
    return `<section class="panel"><h3>MTF summary</h3><p class="muted">Unavailable.</p></section>`;
  }
  return `
<section class="panel mtf-summary tier1">
  <h3>MTF summary</h3>
  <p>HTF <strong>${escapeHtml(m.htfTimeframeId)}</strong> · LTF <strong>${escapeHtml(m.ltfTimeframeId)}</strong></p>
  <p>Source <code>${escapeHtml(m.htfSourceTrack)}</code> <span class="muted">(canonical research path)</span></p>
  <p>Structure ${m.structureAlignment ? badge(m.structureAlignment) : "—"}</p>
  <p>Liquidity side ${m.liquiditySideAlignment ? badge(m.liquiditySideAlignment) : "—"} · lifecycle ${m.liquidityLifecycleAlignment ? badge(m.liquidityLifecycleAlignment) : "—"}</p>
</section>`;
}

function renderMtfTier2(t2: MarketStructureUiTier2Presentation): string {
  const m = t2.mtfSummary;
  if (!m) {
    return "";
  }
  const replay =
    m.replayRelationRows && m.replayRelationRows.length
      ? `<details><summary>Replay relations (${m.replayRelationRows.length})</summary>${renderCompactRows(m.replayRelationRows, 32)}</details>`
      : "";
  return `
<section class="panel mtf-summary tier2">
  <h4>9C event ordering · temporal only</h4>
  <p class="muted">${escapeHtml(m.orderingPresentationNote)} — before/after/same-time are not causality or trade confirmation.</p>
  <p>${m.evaluationRelationCount} evaluation / ${m.relationCount} total relations</p>
  ${renderCompactRows(m.representativeRelationRows, 16)}
  ${replay}
  <h4>9D HTF Liquidity → LTF Structure · ${m.liquidityToStructureCount}</h4>
  <p class="muted">${escapeHtml(m.associationPresentationNote)}</p>
  ${renderCompactRows(m.liquidityToStructureRows, 12)}
  <h4>9E Structure → LTF MSS · ${m.structureToMssCount}</h4>
  <p class="muted">${escapeHtml(m.associationPresentationNote)}</p>
  ${renderCompactRows(m.structureToMssRows, 12)}
</section>`;
}

function renderTier2ResearchPanel(vm: MarketStructureUiViewModel): string {
  const t2 = vm.tier2;
  if (!t2) {
    return "";
  }
  const tf2Parts: string[] = [];
  if (t2.timeframeCards.fourH) {
    tf2Parts.push(renderTier2TimeframeCard(t2.timeframeCards.fourH));
  }
  if (t2.timeframeCards.oneH) {
    tf2Parts.push(renderTier2TimeframeCard(t2.timeframeCards.oneH));
  }
  return `
<details class="panel" id="research-tier2-panel">
  <summary>Research / debug detail (tier 2)</summary>
  <div class="subsection">
    <h4>Research presentation flags</h4>
    ${renderList([...t2.researchPresentationFlags])}
    <h4>Technical limitations</h4>
    ${renderList([...t2.technicalLimitations])}
    <details>
      <summary>Full flat limitations (${t2.limitations.length})</summary>
      ${renderList([...t2.limitations])}
    </details>
    ${renderMtfTier2(t2)}
    ${tf2Parts.join("")}
    <h4>Known-at / diagnostics</h4>
    <div id="debug-detail">${t2.debugDetailLines.length ? `<ul>${t2.debugDetailLines.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>` : "<p class=\"muted\">No debug lines.</p>"}</div>
  </div>
</details>`;
}

export function renderMarketStructureUiPage(vm: MarketStructureUiViewModel): void {
  const banner = document.getElementById("research-banner");
  const status = document.getElementById("load-status");
  const evalEl = document.getElementById("evaluation-line");
  const left = document.getElementById("msl-left-column");
  const right = document.getElementById("msl-right-column");
  const debugSection = document.getElementById("debug-section");

  if (!banner || !status || !evalEl || !left || !right) {
    throw new Error("market-structure-ui.html: missing layout elements");
  }

  if (vm.loadStatus === "loading") {
    status.textContent = "Loading…";
    return;
  }

  if (vm.loadStatus === "demo_unavailable") {
    status.textContent = vm.demoUnavailableMessage ?? "DEMO unavailable";
    banner.innerHTML = vm.researchFlags.length
      ? vm.researchFlags.map((f) => badge(f.toUpperCase().replace(/_/g, " "), "badge-research")).join(" ")
      : badge("RESEARCH ONLY", "badge-research");
    left.innerHTML = `<section class="panel"><p>${escapeHtml(vm.demoUnavailableMessage ?? "")}</p></section>`;
    right.innerHTML = `
<section class="panel fifteen-m">
  <h3>15M</h3>
  ${badge("NOT ESTABLISHED")}
  <p class="muted">MSL data is not validated for this timeframe yet.</p>
</section>`;
    evalEl.textContent = "Evaluation: —";
    if (debugSection) {
      debugSection.innerHTML = "";
    }
    return;
  }

  if (vm.loadStatus === "error") {
    status.textContent = vm.errorMessage ?? "Error loading data";
    return;
  }

  const t1 = vm.tier1;
  if (!t1) {
    status.textContent = "Missing tier-1 presentation";
    return;
  }

  status.textContent = `${vm.symbol} · ${vm.dataMode} · schema ready`;

  const flagBadges = vm.researchFlags.map((f) =>
    badge(f.toUpperCase().replace(/_/g, " "), "badge-research")
  );
  banner.innerHTML = flagBadges.join(" ");

  const evalParts = [];
  if (vm.evaluationLtfUtc) {
    evalParts.push(`LTF ${vm.evaluationLtfUtc}`);
  }
  if (vm.evaluationHtfUtc) {
    evalParts.push(`HTF ${vm.evaluationHtfUtc}`);
  }
  evalEl.textContent = evalParts.length
    ? `Evaluation: ${evalParts.join(" · ")}`
    : "Evaluation: —";

  const unresolvedHtml = t1.unresolved.length
    ? `<section class="panel"><h3>Unresolved</h3><ul>${t1.unresolved
        .map(
          (u) =>
            `<li><code>${escapeHtml(u.sourceContext)}</code> ${escapeHtml(u.code)}: ${escapeHtml(u.message)}</li>`
        )
        .join("")}</ul></section>`
    : "";

  const coreLimitationsHtml = t1.coreLimitations.length
    ? `<section class="panel"><h3>Core limitations</h3>${renderList([...t1.coreLimitations])}</section>`
    : "";

  const scenarioHtml = t1.scenarioInterpretation
    ? renderScenarioInterpretation(t1.scenarioInterpretation)
    : "";
  const timelineHtml = t1.scenarioTimeline ? renderScenarioTimeline(t1.scenarioTimeline) : "";
  const locationHtml = t1.marketLocation ? renderMarketLocation(t1.marketLocation) : "";
  const decisionHtml = t1.structureDecisionContext
    ? renderStructureDecisionContext(t1.structureDecisionContext)
    : "";
  const transitionHtml = t1.contextTransition ? renderContextTransition(t1.contextTransition) : "";
  const planningHtml = t1.tradePlanningContext
    ? renderTradePlanningContext(t1.tradePlanningContext)
    : "";
  const reviewHtml = t1.structuralReviewContext
    ? renderStructuralReviewContext(t1.structuralReviewContext)
    : "";
  const alertHtml = t1.structuralAlertCandidateContext
    ? renderStructuralAlertCandidate(t1.structuralAlertCandidateContext)
    : "";
  const notificationHtml = t1.structuralNotificationContext
    ? renderStructuralNotification(t1.structuralNotificationContext)
    : "";
  const readinessHtml = t1.tradeDecisionReadinessContext
    ? renderTradeDecisionReadinessContextPanelHtml(t1.tradeDecisionReadinessContext)
    : "";

  left.innerHTML =
    `<p class="disclaimer">${escapeHtml(t1.coreResearchDisclaimer)}</p>` +
    scenarioHtml +
    timelineHtml +
    locationHtml +
    decisionHtml +
    transitionHtml +
    planningHtml +
    reviewHtml +
    alertHtml +
    notificationHtml +
    readinessHtml +
    renderMtfTier1(t1) +
    renderNativeHtfResearchBlock(t1.nativeHtfResearchPresentation) +
    coreLimitationsHtml +
    unresolvedHtml;

  const cards: string[] = [];
  if (t1.timeframeCards.fourH) {
    cards.push(renderTier1TimeframeCard(t1.timeframeCards.fourH));
  }
  if (t1.timeframeCards.oneH) {
    cards.push(renderTier1TimeframeCard(t1.timeframeCards.oneH));
  }
  cards.push(`
<section class="panel fifteen-m">
  <h3>15M</h3>
  ${badge("NOT ESTABLISHED")}
  <p class="muted">MSL data is not validated for this timeframe yet.</p>
</section>`);
  right.innerHTML = cards.join("");

  const tier2Html = renderTier2ResearchPanel(vm);
  if (debugSection) {
    debugSection.outerHTML = tier2Html || "";
  } else {
    right.innerHTML += tier2Html;
  }

  renderStructurePointsHost(vm);
}

let structurePointsFilter: "ALL" | "SH" | "SL" = "ALL";
let structurePointsOpen = true;

export function setStructurePointsFilter(filter: "ALL" | "SH" | "SL"): void {
  structurePointsFilter = filter;
}

export function getStructurePointsFilter(): "ALL" | "SH" | "SL" {
  return structurePointsFilter;
}

export function renderStructurePointsHost(vm: MarketStructureUiViewModel): void {
  const host = document.getElementById("msl-structure-points-host");
  if (!host) {
    return;
  }
  if (!vm.education) {
    host.innerHTML = "";
    return;
  }
  const existing = document.getElementById("msl-structure-points-details");
  if (existing instanceof HTMLDetailsElement) {
    structurePointsOpen = existing.open;
  }
  host.innerHTML =
    renderStructurePointsPanel(vm.education, structurePointsFilter, structurePointsOpen) +
    renderEducationalOhlcvWindowPanel(vm.education);
}

export function setMarketStructureUiLoading(message: string): void {
  const status = document.getElementById("load-status");
  if (status) {
    status.textContent = message;
  }
}
