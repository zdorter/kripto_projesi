import type {
  Opportunity4hLongContextLabel,
  OpportunityRadarTimeframeId,
  OpportunityStructuralSnapshot,
  OpportunityTimeframeStructureSnapshot,
} from "./opportunity-radar-types";
import { describe4hLongContextProduction } from "./opportunity-radar-4h-long-context";
import type { TrendDirection } from "../wave/types";
import { buildTrendDecisionExplanation } from "./opportunity-radar-structure-visual";

export type LongReviewTfRole = "permission" | "setup" | "pullback" | "timing";

export type MtfLongPattern =
  | "HTF_ALIGNED_LTF_PULLBACK"
  | "HTF_CONFLICT"
  | "HTF_NOT_CONFIRMED"
  | "NO_CLEAR_HIERARCHY";

export interface LongReviewTfBlock {
  timeframeId: OpportunityRadarTimeframeId;
  role: LongReviewTfRole;
  roleLabel: string;
  hierarchyLabel: string;
  trend: TrendDirection;
  summarySentence: string;
  highLabel: string | null;
  lowLabel: string | null;
  lastSwing: string;
  shSl: string;
  locationLine: string;
  breakEvent: string;
  highPairLine: string;
  lowPairLine: string;
  activeLegLine: string;
  pairLegInterpretation: string;
  trendRule: string;
  longContextLabel?: Opportunity4hLongContextLabel | null;
  longContextReason?: string | null;
  longContextUnavailable?: boolean;
}

export interface LongManualReviewModel {
  tfBlocks: LongReviewTfBlock[];
  mtfRows: { tf: OpportunityRadarTimeframeId; trend: TrendDirection; marker: string }[];
  mtfPattern: MtfLongPattern;
  mtfExplanation: string;
  invalidationReference: string;
  checklistLines: string[];
  /** Top-level 10-second descriptive reading (manual review only). */
  overallSummary: string;
  forbiddenTermsFree: true;
}

const TF_ORDER: OpportunityRadarTimeframeId[] = ["4H", "1H", "15M", "5M"];

const ROLE: Record<
  OpportunityRadarTimeframeId,
  { role: LongReviewTfRole; roleLabel: string; hierarchyLabel: string }
> = {
  "4H": {
    role: "permission",
    roleLabel: "Permission / major structure",
    hierarchyLabel: "Major structure",
  },
  "1H": {
    role: "setup",
    roleLabel: "Setup / structural health",
    hierarchyLabel: "Intermediate structure",
  },
  "15M": {
    role: "pullback",
    roleLabel: "Pullback / internal structure",
    hierarchyLabel: "Internal / pullback structure",
  },
  "5M": {
    role: "timing",
    roleLabel: "Recovery / timing",
    hierarchyLabel: "Micro / timing structure",
  },
};

function latestHighLabel(t: OpportunityTimeframeStructureSnapshot): string | null {
  const labels = t.highStructureLabels;
  return labels.length ? labels[labels.length - 1]! : null;
}

function latestLowLabel(t: OpportunityTimeframeStructureSnapshot): string | null {
  const labels = t.lowStructureLabels;
  return labels.length ? labels[labels.length - 1]! : null;
}

function lastSwingText(t: OpportunityTimeframeStructureSnapshot): string {
  if (t.latestConfirmedSwingType === "HIGH") {
    return "HIGH";
  }
  if (t.latestConfirmedSwingType === "LOW") {
    return "LOW";
  }
  return "—";
}

function shSlLine(t: OpportunityTimeframeStructureSnapshot): string {
  const sh = t.location?.referenceSh ?? t.latestSpineHigh?.price ?? null;
  const sl = t.location?.referenceSl ?? t.latestSpineLow?.price ?? null;
  return `SH ${sh ?? "—"} · SL ${sl ?? "—"}`;
}

function locationLine(t: OpportunityTimeframeStructureSnapshot): string {
  if (!t.location) {
    return "Location: —";
  }
  return `${t.location.classification.replace(/_/g, " ")} · ${t.location.source}`;
}

function breakEventLine(t: OpportunityTimeframeStructureSnapshot): string {
  if (t.latestChochDirection && t.latestChochBarIndex != null) {
    return `CHoCH ${t.latestChochDirection} · bar ${t.latestChochBarIndex}`;
  }
  if (t.latestBosDirection && t.latestBosBarIndex != null) {
    return `BOS ${t.latestBosDirection} · bar ${t.latestBosBarIndex}`;
  }
  return "—";
}

function formatPairLine(
  kind: "High" | "Low",
  label: string | null,
  metrics: OpportunityTimeframeStructureSnapshot["latestHighPairMetrics"]
): string {
  if (!label || !metrics) {
    return `${kind} pair: —`;
  }
  const band = metrics.significanceBand ?? "N/A";
  const atr =
    metrics.atrNormalized != null ? `${metrics.atrNormalized.toFixed(2)} ATR` : "N/A";
  const pct =
    metrics.pctChange != null
      ? `${metrics.pctChange >= 0 ? "+" : ""}${metrics.pctChange.toFixed(2)}%`
      : "N/A";
  const bars = metrics.barsBetween != null ? `${metrics.barsBetween} bars` : "N/A";
  return `${kind} pair (${label}): ${band} · ${atr} · ${pct} · ${bars}`;
}

function formatLegLine(
  metrics: OpportunityTimeframeStructureSnapshot["activeLegMetrics"]
): string {
  if (!metrics) {
    return "Active leg: —";
  }
  const band = metrics.significanceBand ?? "N/A";
  const atr =
    metrics.atrNormalized != null ? `${metrics.atrNormalized.toFixed(2)} ATR` : "N/A";
  const bars = metrics.bars != null ? `${metrics.bars} bars` : "N/A";
  return `Active leg: ${band} · ${atr} · ${bars}`;
}

export function interpretPairVsLeg(
  highMetrics: OpportunityTimeframeStructureSnapshot["latestHighPairMetrics"],
  lowMetrics: OpportunityTimeframeStructureSnapshot["latestLowPairMetrics"],
  legMetrics: OpportunityTimeframeStructureSnapshot["activeLegMetrics"]
): string {
  const lines: string[] = [];
  const legAtr = legMetrics?.atrNormalized ?? null;
  const legBand = legMetrics?.significanceBand ?? null;

  const describePair = (
    name: string,
    m: OpportunityTimeframeStructureSnapshot["latestHighPairMetrics"]
  ) => {
    if (!m?.significanceBand || m.atrNormalized == null) {
      return;
    }
    if (
      (m.significanceBand === "MICRO" || m.significanceBand === "LOCAL") &&
      legAtr != null &&
      legAtr >= 1.5
    ) {
      lines.push(
        `Small latest ${name} step (${m.significanceBand.toLowerCase()} · ${m.atrNormalized.toFixed(2)} ATR) inside a much larger leg (${legBand ?? "—"} · ${legAtr.toFixed(2)} ATR).`
      );
    } else if (m.significanceBand === "EXTENDED" || m.significanceBand === "STRUCTURAL") {
      lines.push(
        `Latest ${name} pair shows descriptive significance ${m.significanceBand.toLowerCase()} (${m.atrNormalized.toFixed(2)} ATR) on this timeframe.`
      );
    }
  };

  describePair("high", highMetrics);
  describePair("low", lowMetrics);

  if (lines.length === 0) {
    if (legAtr != null) {
      return `Latest same-type pair steps and active leg are both visible; compare pair ATR to leg ATR manually (leg ${legAtr.toFixed(2)} ATR).`;
    }
    return "Pair and leg metrics unavailable for interpretation.";
  }
  return lines.join(" ");
}

export function describe4hLongContext(trend: TrendDirection): string {
  if (trend === "BULLISH") {
    return "Major structure supports LONG review.";
  }
  if (trend === "BEARISH") {
    return "Major structure conflicts with LONG review.";
  }
  return "No confirmed bullish HTF trend. LONG review requires additional confirmation.";
}

/** 1H evidence layer — no SETUP CONTEXT classifier (research: NOT_SUPPORTED). */
export function describe1hStructuralEvidenceNarrative(trend: TrendDirection): string {
  if (trend === "BULLISH") {
    return "1H structure is bullish, but setup quality is determined from the full structure.";
  }
  if (trend === "NEUTRAL") {
    return "1H has mixed structure; no clear setup evidence.";
  }
  return "1H structure is bearish; LONG setup evidence is currently weak.";
}

/** @deprecated checklist alias — use describe1hStructuralEvidenceNarrative */
export function describe1hSetupContext(trend: TrendDirection): string {
  return describe1hStructuralEvidenceNarrative(trend);
}

/** 15M pullback wording from structure labels — not a production classifier. */
export function describe15mPullbackStructureNarrative(
  highLabel: string | null,
  lowLabel: string | null,
  m15Trend: TrendDirection
): string {
  if (highLabel === "LH" && lowLabel === "HL") {
    return "15M shows a potential pullback structure; resolution is not confirmed.";
  }
  if (highLabel === "LH" && lowLabel === "LL") {
    return "15M structure is weakening; pullback may be developing into structural failure.";
  }
  if (m15Trend === "BULLISH") {
    return "15M MSL is bullish; pullback resolution is not established from structure alone.";
  }
  if (m15Trend === "NEUTRAL") {
    return "15M structure is mixed; pullback state requires manual inspection.";
  }
  return "15M structure is bearish relative to higher-timeframe LONG review context.";
}

export function describe15mPullbackContext(
  _h4: TrendDirection,
  m15: TrendDirection,
  highLabel?: string | null,
  lowLabel?: string | null
): string {
  if (highLabel != null || lowLabel != null) {
    return describe15mPullbackStructureNarrative(highLabel ?? null, lowLabel ?? null, m15);
  }
  return describe15mPullbackStructureNarrative(null, null, m15);
}

export function describe5mTimingNarrative(
  trend: TrendDirection,
  highLabel: string | null,
  lowLabel: string | null
): string {
  if (trend === "BEARISH") {
    return "5M has no clear lower-timeframe reversal structure.";
  }
  if (trend === "NEUTRAL") {
    return "5M provides no timing confirmation.";
  }
  if (highLabel === "HH" && lowLabel === "HL") {
    return "5M structure is improving, but confirmation is not established.";
  }
  return "5M MSL is bullish; timing confirmation is not established from structure alone.";
}

export function describe5mTimingContext(trend: TrendDirection): string {
  return describe5mTimingNarrative(trend, null, null);
}

export function buildLongReviewOverallSummary(snap: OpportunityStructuralSnapshot): string {
  const h4 = snap.timeframes["4H"];
  const h1 = snap.timeframes["1H"];
  const m15 = snap.timeframes["15M"];
  const m5 = snap.timeframes["5M"];
  const h4ctx = h4.longContext?.label ?? null;
  const m15hi = latestHighLabel(m15);
  const m15lo = latestLowLabel(m15);

  const parts: string[] = [];

  if (h4ctx === "SUPPORTIVE") {
    parts.push("4H context supports LONG review.");
  } else if (h4.trendContext === "BULLISH" && h4ctx === "NOT_SUPPORTIVE") {
    parts.push("4H MSL is bullish, but LONG context is NOT_SUPPORTIVE.");
  } else if (h4.trendContext === "BULLISH" && h4ctx === "NEUTRAL") {
    parts.push("4H MSL is bullish; LONG context is NEUTRAL.");
  } else if (h4.trendContext === "BEARISH") {
    parts.push("4H MSL is bearish.");
  } else {
    parts.push("4H has no confirmed bullish LONG context.");
  }

  if (h1.trendContext === "BULLISH") {
    parts.push(
      h4ctx === "SUPPORTIVE"
        ? "1H provides bullish structural evidence."
        : "1H structure is bullish."
    );
  } else if (h1.trendContext === "NEUTRAL") {
    parts.push("1H provides no clear setup evidence.");
  } else {
    parts.push("1H structure is bearish; LONG setup evidence is currently weak.");
  }

  parts.push(describe15mPullbackStructureNarrative(m15hi, m15lo, m15.trendContext));

  parts.push(
    describe5mTimingNarrative(m5.trendContext, latestHighLabel(m5), latestLowLabel(m5))
  );

  const m15LhHl = m15hi === "LH" && m15lo === "HL";
  const m15LhLl = m15hi === "LH" && m15lo === "LL";
  const m5Improving = m5.trendContext === "BULLISH";

  if (h4ctx === "SUPPORTIVE" && h1.trendContext === "BULLISH" && m15LhHl && m5Improving) {
    return `${parts.join(" ")} Lower-timeframe confirmation is still developing.`;
  }

  if (
    h4ctx === "SUPPORTIVE" &&
    (h1.trendContext === "BEARISH" || m15LhLl || m5.trendContext === "BEARISH")
  ) {
    return `${parts[0]} Lower timeframes currently show weakening structure.`;
  }

  if (
    h4.trendContext === "BULLISH" &&
    h4ctx === "NOT_SUPPORTIVE" &&
    h1.trendContext === "NEUTRAL" &&
    m5.trendContext === "NEUTRAL"
  ) {
    return `${parts.join(" ")} → NO CLEAR LONG STRUCTURE.`;
  }

  if (h4ctx !== "SUPPORTIVE" && h1.trendContext !== "BULLISH" && !m5Improving) {
    return `${parts.join(" ")} → NO CLEAR LONG STRUCTURE.`;
  }

  return parts.join(" ");
}

export function parseLongReviewOverallSummary(summary: string): {
  lines: string[];
  conclusion: string | null;
} {
  const noClearMarker = "→ NO CLEAR LONG STRUCTURE.";
  if (summary.includes(noClearMarker)) {
    const body = summary.replace(/\s*→ NO CLEAR LONG STRUCTURE\.?\s*$/, "").trim();
    return { lines: splitSummarySentences(body), conclusion: "NO CLEAR LONG STRUCTURE." };
  }
  const developing = "Lower-timeframe confirmation is still developing.";
  if (summary.endsWith(developing)) {
    const body = summary.slice(0, -developing.length).trim();
    return { lines: splitSummarySentences(body), conclusion: developing };
  }
  const weakening = "Lower timeframes currently show weakening structure.";
  if (summary.includes(weakening)) {
    const body = summary.replace(weakening, "").trim();
    return { lines: splitSummarySentences(body), conclusion: weakening };
  }
  return { lines: splitSummarySentences(summary), conclusion: null };
}

function splitSummarySentences(text: string): string[] {
  if (!text.trim()) {
    return [];
  }
  return text.split(/(?<=[.!?])\s+/).filter((s) => s.length > 0);
}

export function classifyMtfLongPattern(
  h4: TrendDirection,
  h1: TrendDirection,
  m15: TrendDirection,
  m5: TrendDirection
): { pattern: MtfLongPattern; explanation: string } {
  const htfBull = h4 === "BULLISH" && h1 === "BULLISH";
  const htfBear = h4 === "BEARISH";
  const ltfCounter =
    (m15 === "BEARISH" || m5 === "BEARISH") && (h4 === "BULLISH" || h1 === "BULLISH");
  const ltfAlignedBull = m15 === "BULLISH" && m5 === "BULLISH";

  if (h4 === "BEARISH" && (h1 === "BULLISH" || m15 === "BULLISH" || m5 === "BULLISH")) {
    return { pattern: "HTF_CONFLICT", explanation: "HTF / LTF conflict" };
  }
  if (h4 === "NEUTRAL" && (h1 === "BULLISH" || m15 === "BULLISH" || m5 === "BULLISH")) {
    return { pattern: "HTF_NOT_CONFIRMED", explanation: "HTF not confirmed" };
  }
  if (htfBull && ltfCounter) {
    return { pattern: "HTF_ALIGNED_LTF_PULLBACK", explanation: "HTF aligned · LTF counter-move" };
  }
  if (htfBull && ltfAlignedBull) {
    return { pattern: "HTF_ALIGNED_LTF_PULLBACK", explanation: "HTF aligned · LTF recovery visible" };
  }
  if (h4 === "NEUTRAL" && h1 === "NEUTRAL" && m15 === "NEUTRAL" && m5 === "NEUTRAL") {
    return { pattern: "NO_CLEAR_HIERARCHY", explanation: "No clear hierarchy" };
  }
  if (htfBear && h1 === "BEARISH") {
    return { pattern: "HTF_CONFLICT", explanation: "HTF / LTF conflict" };
  }
  return { pattern: "NO_CLEAR_HIERARCHY", explanation: "No clear hierarchy" };
}

export function mtfMarkerForLongReview(
  tf: OpportunityRadarTimeframeId,
  trend: TrendDirection,
  pattern: MtfLongPattern
): string {
  if (tf === "4H" || tf === "1H") {
    if (trend === "BULLISH") {
      return "✓";
    }
    if (trend === "BEARISH") {
      return "⚠";
    }
    return "—";
  }
  if (pattern === "HTF_ALIGNED_LTF_PULLBACK" && trend === "BEARISH") {
    return "↘";
  }
  if (trend === "BULLISH") {
    return "✓";
  }
  if (trend === "BEARISH") {
    return "↘";
  }
  return "—";
}

export function longInvalidationFromTf(
  t: OpportunityTimeframeStructureSnapshot
): string | null {
  const lowPair = t.latestLowPair;
  if (
    lowPair?.structureLabel === "HL" &&
    lowPair.latest.price != null &&
    lowPair.latest.barIndex != null
  ) {
    return `Relevant confirmed HL (MSL pair) @ ${lowPair.latest.price} · bar ${lowPair.latest.barIndex}`;
  }
  const spine = t.latestSpineLow;
  if (spine?.kind === "HL" && spine.price != null && spine.barIndex != null) {
    return `MSL spine HL reference @ ${spine.price} · bar ${spine.barIndex}`;
  }
  if (t.location?.referenceSl != null) {
    return `SL context @ ${t.location.referenceSl} (${t.location.timeframeId} Location)`;
  }
  return null;
}

export function selectLongInvalidationReference(
  snap: OpportunityStructuralSnapshot
): string {
  for (const tf of ["1H", "4H"] as const) {
    const ref = longInvalidationFromTf(snap.timeframes[tf]);
    if (ref) {
      return `${tf}: ${ref}`;
    }
  }
  return "No clear LONG structural invalidation reference in current snapshot.";
}

function summaryForTf(
  tf: OpportunityRadarTimeframeId,
  snap: OpportunityStructuralSnapshot
): string {
  const t = snap.timeframes[tf];
  const trend = t.trendContext;
  switch (tf) {
    case "4H":
      return describe4hLongContextProduction(t.longContext, trend);
    case "1H":
      return describe1hStructuralEvidenceNarrative(trend);
    case "15M": {
      const t15 = snap.timeframes["15M"];
      return describe15mPullbackStructureNarrative(
        latestHighLabel(t15),
        latestLowLabel(t15),
        trend
      );
    }
    case "5M": {
      const t5 = snap.timeframes["5M"];
      return describe5mTimingNarrative(trend, latestHighLabel(t5), latestLowLabel(t5));
    }
    default:
      return "";
  }
}

export function buildLongManualReviewModel(
  snap: OpportunityStructuralSnapshot,
  options?: { longContextUnavailable?: boolean }
): LongManualReviewModel {
  const h4 = snap.timeframes["4H"].trendContext;
  const h1 = snap.timeframes["1H"].trendContext;
  const m15 = snap.timeframes["15M"].trendContext;
  const m5 = snap.timeframes["5M"].trendContext;
  const { pattern, explanation } = classifyMtfLongPattern(h4, h1, m15, m5);

  const tfBlocks: LongReviewTfBlock[] = TF_ORDER.map((tf) => {
    const t = snap.timeframes[tf];
    const meta = ROLE[tf];
    return {
      timeframeId: tf,
      role: meta.role,
      roleLabel: meta.roleLabel,
      hierarchyLabel: meta.hierarchyLabel,
      trend: t.trendContext,
      summarySentence: summaryForTf(tf, snap),
      highLabel: latestHighLabel(t),
      lowLabel: latestLowLabel(t),
      lastSwing: lastSwingText(t),
      shSl: shSlLine(t),
      locationLine: locationLine(t),
      breakEvent: breakEventLine(t),
      highPairLine: formatPairLine("High", latestHighLabel(t), t.latestHighPairMetrics),
      lowPairLine: formatPairLine("Low", latestLowLabel(t), t.latestLowPairMetrics),
      activeLegLine: formatLegLine(t.activeLegMetrics),
      pairLegInterpretation: interpretPairVsLeg(
        t.latestHighPairMetrics,
        t.latestLowPairMetrics,
        t.activeLegMetrics
      ),
      trendRule: buildTrendDecisionExplanation(t),
      longContextLabel: tf === "4H" ? (t.longContext?.label ?? null) : null,
      longContextReason: tf === "4H" ? (t.longContext?.reason ?? null) : null,
      longContextUnavailable:
        tf === "4H"
          ? options?.longContextUnavailable === true && t.longContext?.label == null
          : false,
    };
  });

  const mtfRows = TF_ORDER.map((tf) => ({
    tf,
    trend: snap.timeframes[tf].trendContext,
    marker: mtfMarkerForLongReview(tf, snap.timeframes[tf].trendContext, pattern),
  }));

  const t4ForChecklist = snap.timeframes["4H"];
  const h4ChecklistLine =
    t4ForChecklist.trendContext === "BULLISH" &&
    t4ForChecklist.longContext?.label === "NOT_SUPPORTIVE"
      ? "MSL is BULLISH, but the current LONG context is NOT_SUPPORTIVE."
      : describe4hLongContext(h4);

  const checklistLines = [
    `4H major structure: ${h4ChecklistLine}`,
    `1H setup: ${describe1hSetupContext(h1)}`,
    `15M pullback: ${describe15mPullbackContext(h4, m15, snap.timeframes["15M"].highStructureLabels.at(-1) ?? null, snap.timeframes["15M"].lowStructureLabels.at(-1) ?? null)}`,
    `5M timing: ${describe5mTimingNarrative(m5, snap.timeframes["5M"].highStructureLabels.at(-1) ?? null, snap.timeframes["5M"].lowStructureLabels.at(-1) ?? null)}`,
    `HTF/LTF: ${explanation}`,
    `Structural invalidation reference: ${selectLongInvalidationReference(snap)}`,
    "Location: review SH/SL and Location classification on each timeframe.",
    "Liquidity: review liquidity summary on each timeframe.",
    "BOS/CHoCH: review latest break events on each timeframe.",
  ];

  return {
    tfBlocks,
    mtfRows,
    mtfPattern: pattern,
    mtfExplanation: explanation,
    invalidationReference: selectLongInvalidationReference(snap),
    checklistLines,
    overallSummary: buildLongReviewOverallSummary(snap),
    forbiddenTermsFree: true,
  };
}

const FORBIDDEN_REVIEW_TERMS =
  /\b(LONG NOW|BUY NOW|ENTER NOW|ENTRY|TP|TARGET|SIGNAL)\b/i;

export function assertLongReviewCopySafe(text: string): void {
  if (FORBIDDEN_REVIEW_TERMS.test(text)) {
    throw new Error(`Forbidden term in LONG review copy: ${text}`);
  }
}

export function longReviewPlainText(model: LongManualReviewModel): string {
  const parts: string[] = [];
  for (const b of model.tfBlocks) {
    parts.push(b.summarySentence, b.pairLegInterpretation, b.trendRule);
  }
  parts.push(
    model.overallSummary,
    model.mtfExplanation,
    model.invalidationReference,
    ...model.checklistLines
  );
  return parts.join("\n");
}

export function validateLongReviewModel(model: LongManualReviewModel): void {
  assertLongReviewCopySafe(longReviewPlainText(model));
}
