import type { MarketStructureTradeDecisionReadinessContext } from "../wave/market-structure/market-structure-trade-decision-readiness-context-types";
import type {
  MarketStructureUiTradeDecisionReadinessChecklistRow,
  MarketStructureUiTradeDecisionReadinessPanel,
} from "./market-structure-ui-trade-decision-readiness-context-types";

const DISCLAIMER =
  "TRADE DECISION READINESS · DESCRIPTIVE / EDUCATIONAL ONLY · NO SIGNAL · NO EXECUTION · NO PREDICTION";

const STRUCTURE_NOTE =
  "Yapı okunabilir (STRUCTURE READABLE) ≠ işlem yapılmalı (trade ready). Bu panel karar vermez.";

function markForStatus(status: string): string {
  switch (status) {
    case "OBSERVED":
      return "✓";
    case "AMBIGUOUS":
      return "?";
    case "NOT_AVAILABLE":
      return "—";
    default:
      return "○";
  }
}

export function presentTradeDecisionReadinessContextPanel(
  ctx: MarketStructureTradeDecisionReadinessContext | null
): MarketStructureUiTradeDecisionReadinessPanel {
  if (!ctx) {
    return {
      disclaimer: DISCLAIMER,
      researchBanner: "TRADE DECISION READINESS",
      readinessState: "—",
      structureReadableNote: STRUCTURE_NOTE,
      chartBadgeLabel: null,
      headline: "—",
      currentContext: "—",
      htf: "—",
      ltf: "—",
      alignment: "—",
      location: "—",
      primary: "—",
      alternative: "—",
      checklist: [],
      confirmed: [],
      notConfirmed: [],
      whatWouldClarify: [],
      warnings: [],
      supplementaryFib: "—",
      supplementaryElliott: "—",
      supplementaryLiquidity: "—",
      educationalConclusion: STRUCTURE_NOTE,
    };
  }

  const htf = ctx.checklist.find((c) => c.id === "htf_trend");
  const ltf = ctx.checklist.find((c) => c.id === "ltf_trend");
  const align = ctx.checklist.find((c) => c.id === "alignment");
  const loc = ctx.checklist.find((c) => c.id === "location");
  const primary = ctx.checklist.find((c) => c.id === "primary");
  const alt = ctx.checklist.find((c) => c.id === "alternative");

  const checklist: MarketStructureUiTradeDecisionReadinessChecklistRow[] = ctx.checklist.map(
    (c) => ({
      mark: markForStatus(c.status),
      label: c.label,
      status: c.status.replace(/_/g, " "),
      description: c.description,
    })
  );

  return {
    disclaimer: DISCLAIMER,
    researchBanner: "TRADE DECISION READINESS",
    readinessState: ctx.readinessState.replace(/_/g, " "),
    structureReadableNote: STRUCTURE_NOTE,
    chartBadgeLabel: ctx.chartBadgeLabel,
    headline: ctx.summary.headline,
    currentContext: ctx.summary.currentContext,
    htf: htf?.description ?? "—",
    ltf: ltf?.description ?? "—",
    alignment: align?.description ?? "—",
    location: loc?.description ?? "—",
    primary: primary?.description ?? "—",
    alternative: alt?.description ?? "—",
    checklist,
    confirmed: [...ctx.confirmedObservations],
    notConfirmed: [...ctx.notConfirmedObservations],
    whatWouldClarify: ctx.whatWouldClarify.map(
      (w) => `${w.condition}: ${w.requiredObservation} (${w.source})`
    ),
    warnings: ctx.decisionContextWarnings.map((w) => w.message),
    supplementaryFib: ctx.supplementary.fibonacci,
    supplementaryElliott: ctx.supplementary.elliott,
    supplementaryLiquidity: ctx.supplementary.liquidity,
    educationalConclusion: ctx.summary.educationalConclusion,
  };
}

export function renderTradeDecisionReadinessContextPanelHtml(
  panel: MarketStructureUiTradeDecisionReadinessPanel
): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  const rows = panel.checklist
    .map(
      (r) =>
        `<tr><td>${esc(r.mark)}</td><td>${esc(r.label)}</td><td>${esc(r.status)}</td><td>${esc(r.description)}</td></tr>`
    )
    .join("");
  const warn =
    panel.warnings.length > 0
      ? `<h4>Review warnings</h4><ul>${panel.warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>`
      : "";
  return `<section class="panel msl-trade-decision-readiness">
<h3>${esc(panel.researchBanner)}</h3>
<p class="disclaimer">${esc(panel.disclaimer)}</p>
<p class="muted">${esc(panel.structureReadableNote)}</p>
<h4>A. CURRENT READING</h4>
<p><strong>State:</strong> ${esc(panel.readinessState)}</p>
<p>${esc(panel.headline)}</p>
<p>HTF: ${esc(panel.htf)} · LTF: ${esc(panel.ltf)} · Alignment: ${esc(panel.alignment)}</p>
<p>Location: ${esc(panel.location)} · Primary: ${esc(panel.primary)} · Alternative: ${esc(panel.alternative)}</p>
<h4>B. STRUCTURE CHECKLIST</h4>
<table class="msl-checklist"><tbody>${rows}</tbody></table>
<h4>C. WHAT IS CONFIRMED?</h4>
<ul>${panel.confirmed.slice(0, 8).map((c) => `<li>${esc(c)}</li>`).join("") || "<li>—</li>"}</ul>
<h4>D. WHAT IS NOT CONFIRMED?</h4>
<ul>${panel.notConfirmed.slice(0, 8).map((c) => `<li>${esc(c)}</li>`).join("") || "<li>—</li>"}</ul>
<h4>E. WHAT WOULD CLARIFY THE CONTEXT?</h4>
<ul>${panel.whatWouldClarify.map((c) => `<li>${esc(c)}</li>`).join("") || "<li>—</li>"}</ul>
${warn}
<h4>G. SUPPLEMENTARY</h4>
<p>${esc(panel.supplementaryFib)}</p>
<p>${esc(panel.supplementaryElliott)}</p>
<p>${esc(panel.supplementaryLiquidity)}</p>
<h4>H. EDUCATIONAL CONCLUSION</h4>
<p>${esc(panel.educationalConclusion)}</p>
</section>`;
}
