import type { TrendDirection } from "../wave/types";
import type {
  OpportunityAlertLevel,
  OpportunityContextLabel,
  OpportunityPatternId,
  OpportunityRecord,
  OpportunityReviewType,
  OpportunityStructuralSnapshot,
  OpportunityRadarSymbol,
} from "./opportunity-radar-types";
import { OPPORTUNITY_RADAR_SCHEMA_VERSION } from "./opportunity-radar-types";

export interface PullbackWatchDetectionInput {
  symbol: OpportunityRadarSymbol;
  structuralSnapshot: OpportunityStructuralSnapshot;
  /** Previous 4H trend from last stored alert snapshot (optional). */
  previousMarketContext4h?: TrendDirection | null;
  nowUtc?: string;
}

export interface PullbackWatchDetectionResult {
  opportunity: OpportunityRecord | null;
  candidateLevel: OpportunityAlertLevel | null;
}

function contextLabel(
  market4h: TrendDirection,
  setup1h: TrendDirection
): OpportunityContextLabel {
  if (market4h === "NEUTRAL") {
    return "ALIGNED";
  }
  if (
    (market4h === "BULLISH" && setup1h === "BEARISH") ||
    (market4h === "BEARISH" && setup1h === "BULLISH")
  ) {
    return "COUNTER_TREND";
  }
  return "ALIGNED";
}

function reviewType(context: OpportunityContextLabel): OpportunityReviewType {
  return context === "COUNTER_TREND" ? "REVIEW" : "BOTH";
}

export function longPullbackBase(snapshot: OpportunityStructuralSnapshot): boolean {
  const h1 = snapshot.timeframes["1H"].trendContext;
  const m15 = snapshot.timeframes["15M"].trendContext;
  const m5 = snapshot.timeframes["5M"].trendContext;
  return h1 === "BULLISH" && m15 === "BULLISH" && m5 === "BEARISH";
}

export function shortPullbackBase(snapshot: OpportunityStructuralSnapshot): boolean {
  const h1 = snapshot.timeframes["1H"].trendContext;
  const m15 = snapshot.timeframes["15M"].trendContext;
  const m5 = snapshot.timeframes["5M"].trendContext;
  return h1 === "BEARISH" && m15 === "BEARISH" && m5 === "BULLISH";
}

function latestLowStructureLabel(snapshot: OpportunityStructuralSnapshot): string | null {
  const labels = snapshot.timeframes["5M"].lowStructureLabels;
  return labels.length > 0 ? labels[labels.length - 1]! : null;
}

function latestHighStructureLabel(snapshot: OpportunityStructuralSnapshot): string | null {
  const labels = snapshot.timeframes["5M"].highStructureLabels;
  return labels.length > 0 ? labels[labels.length - 1]! : null;
}

/** Bullish setup: 5M counter-leg developing (confirmed structure only). */
export function longDevelopingPullbackBase(snapshot: OpportunityStructuralSnapshot): boolean {
  const h1 = snapshot.timeframes["1H"].trendContext;
  const m15 = snapshot.timeframes["15M"].trendContext;
  const m5 = snapshot.timeframes["5M"];
  if (h1 !== "BULLISH" || m15 !== "BULLISH" || m5.trendContext !== "NEUTRAL") {
    return false;
  }
  if (m5.latestConfirmedSwingType !== "LOW") {
    return false;
  }
  return latestLowStructureLabel(snapshot) === "LL";
}

/** Bearish setup: 5M counter-leg developing (confirmed structure only). */
export function shortDevelopingPullbackBase(snapshot: OpportunityStructuralSnapshot): boolean {
  const h1 = snapshot.timeframes["1H"].trendContext;
  const m15 = snapshot.timeframes["15M"].trendContext;
  const m5 = snapshot.timeframes["5M"];
  if (h1 !== "BEARISH" || m15 !== "BEARISH" || m5.trendContext !== "NEUTRAL") {
    return false;
  }
  if (m5.latestConfirmedSwingType !== "HIGH") {
    return false;
  }
  return latestHighStructureLabel(snapshot) === "LH";
}

function fiveMRecoveryChoch(
  snapshot: OpportunityStructuralSnapshot,
  direction: "UP" | "DOWN"
): boolean {
  const m5 = snapshot.timeframes["5M"];
  return m5.latestChochDirection === direction && m5.latestChochBarIndex != null;
}

function fourHHighAttention(
  snapshot: OpportunityStructuralSnapshot,
  previousMarketContext4h: TrendDirection | null | undefined,
  pattern: OpportunityPatternId
): boolean {
  const h4 = snapshot.timeframes["4H"].trendContext;
  if (previousMarketContext4h !== "NEUTRAL") {
    return false;
  }
  if (pattern === "PULLBACK_WATCH_BULLISH" && h4 === "BULLISH") {
    return true;
  }
  if (pattern === "PULLBACK_WATCH_BEARISH" && h4 === "BEARISH") {
    return true;
  }
  return false;
}

function resolveAlertLevel(
  snapshot: OpportunityStructuralSnapshot,
  pattern: OpportunityPatternId,
  previousMarketContext4h: TrendDirection | null | undefined
): OpportunityAlertLevel | null {
  const base =
    pattern === "PULLBACK_WATCH_BULLISH"
      ? longPullbackBase(snapshot)
      : shortPullbackBase(snapshot);
  if (!base) {
    return null;
  }
  if (fourHHighAttention(snapshot, previousMarketContext4h, pattern)) {
    return "HIGH_ATTENTION";
  }
  const recoveryDir = pattern === "PULLBACK_WATCH_BULLISH" ? "UP" : "DOWN";
  if (fiveMRecoveryChoch(snapshot, recoveryDir)) {
    return "IMPORTANT";
  }
  return "WATCH";
}

function buildRecord(
  input: PullbackWatchDetectionInput,
  pattern: OpportunityPatternId,
  alertLevel: OpportunityAlertLevel
): OpportunityRecord {
  const snap = input.structuralSnapshot;
  const h4 = snap.timeframes["4H"].trendContext;
  const h1 = snap.timeframes["1H"].trendContext;
  const m15 = snap.timeframes["15M"].trendContext;
  const m5 = snap.timeframes["5M"].trendContext;
  const ctx = contextLabel(h4, h1);
  const id = [
    input.symbol,
    pattern,
    alertLevel,
    snap.eventSignature,
    input.nowUtc ?? new Date().toISOString(),
  ].join(":");

  const directionWord =
    pattern === "PULLBACK_WATCH_BULLISH" ? "bullish setup" : "bearish setup";
  const pullbackWord =
    pattern === "PULLBACK_WATCH_BULLISH" ? "bearish 5M pullback" : "bullish 5M pullback";

  return {
    schemaVersion: OPPORTUNITY_RADAR_SCHEMA_VERSION,
    id,
    createdAtUtc: input.nowUtc ?? new Date().toISOString(),
    symbol: input.symbol,
    alertLevel,
    patternId: pattern,
    reviewType: reviewType(ctx),
    contextLabel: ctx,
    marketContext4h: h4,
    activeSetup1h: h1,
    activeSetup15m: m15,
    lowerTfDevelopment5m: m5,
    alertSnapshot: snap,
    reason: `${h1} + ${m15} aligned ${directionWord}; ${pullbackWord} developing; higher-TF structure not used as a trade instruction.`,
    whyGenerated:
      alertLevel === "WATCH"
        ? "5M pullback structure classified on lower timeframe — manual review."
        : alertLevel === "IMPORTANT"
          ? "5M structure recovery event (CHoCH) after pullback — closer manual review."
          : alertLevel === "HIGH_ATTENTION"
            ? "4H market context materially shifted from NEUTRAL — higher-timeframe confirmation."
            : "5M counter-leg developing under HTF setup — not a trade signal.",
    whatToCheck: [
      "4H → 1H → 15M → 5M structure sequence",
      "Location per timeframe (spine SH/SL)",
      "Liquidity context",
      "Whether pullback remains within 1H/15M structure",
      "MANUAL REVIEW — you decide",
    ].join(" "),
  };
}

function buildDevelopingRecord(
  input: PullbackWatchDetectionInput,
  pattern: "PULLBACK_DEVELOPING_BULLISH" | "PULLBACK_DEVELOPING_BEARISH"
): OpportunityRecord {
  const snap = input.structuralSnapshot;
  const h4 = snap.timeframes["4H"].trendContext;
  const h1 = snap.timeframes["1H"].trendContext;
  const m15 = snap.timeframes["15M"].trendContext;
  const m5 = snap.timeframes["5M"];
  const ctx = contextLabel(h4, h1);
  const alertLevel: OpportunityAlertLevel = "SETUP_DEVELOPING";
  const id = [
    input.symbol,
    pattern,
    alertLevel,
    snap.eventSignature,
    input.nowUtc ?? new Date().toISOString(),
  ].join(":");

  const isBull = pattern === "PULLBACK_DEVELOPING_BULLISH";
  const directionWord = isBull ? "bullish setup" : "bearish setup";
  const legWord = isBull
    ? "confirmed 5M LL with last swing LOW while 5M trend is NEUTRAL"
    : "confirmed 5M LH with last swing HIGH while 5M trend is NEUTRAL";

  return {
    schemaVersion: OPPORTUNITY_RADAR_SCHEMA_VERSION,
    id,
    createdAtUtc: input.nowUtc ?? new Date().toISOString(),
    symbol: input.symbol,
    alertLevel,
    patternId: pattern,
    reviewType: reviewType(ctx),
    contextLabel: ctx,
    marketContext4h: h4,
    activeSetup1h: h1,
    activeSetup15m: m15,
    lowerTfDevelopment5m: m5.trendContext,
    alertSnapshot: snap,
    reason: `${h1} + ${m15} aligned ${directionWord}; ${legWord}; potential pullback developing — manual review only.`,
    whyGenerated:
      "5M counter-leg developing under HTF setup — confirmed swings/labels only; not a trade signal.",
    whatToCheck: [
      "Stage: SETUP DEVELOPING — watch for 5M trend to classify (BEARISH/BULLISH) for WATCH tier",
      "4H → 1H → 15M → 5M structure sequence",
      "Latest 5M structure labels and confirmed swing sequence",
      "Location per timeframe (spine SH/SL)",
      "MANUAL REVIEW — you decide",
    ].join(" "),
  };
}

export function detectDevelopingPullbackOpportunity(
  input: PullbackWatchDetectionInput
): PullbackWatchDetectionResult {
  let pattern: "PULLBACK_DEVELOPING_BULLISH" | "PULLBACK_DEVELOPING_BEARISH" | null = null;
  if (longDevelopingPullbackBase(input.structuralSnapshot)) {
    pattern = "PULLBACK_DEVELOPING_BULLISH";
  } else if (shortDevelopingPullbackBase(input.structuralSnapshot)) {
    pattern = "PULLBACK_DEVELOPING_BEARISH";
  }
  if (!pattern) {
    return { opportunity: null, candidateLevel: null };
  }
  return {
    opportunity: buildDevelopingRecord(input, pattern),
    candidateLevel: "SETUP_DEVELOPING",
  };
}

export function detectPullbackWatchOpportunity(
  input: PullbackWatchDetectionInput
): PullbackWatchDetectionResult {
  let pattern: OpportunityPatternId | null = null;
  if (longPullbackBase(input.structuralSnapshot)) {
    pattern = "PULLBACK_WATCH_BULLISH";
  } else if (shortPullbackBase(input.structuralSnapshot)) {
    pattern = "PULLBACK_WATCH_BEARISH";
  }
  if (!pattern) {
    return { opportunity: null, candidateLevel: null };
  }
  const level = resolveAlertLevel(
    input.structuralSnapshot,
    pattern,
    input.previousMarketContext4h
  );
  if (!level) {
    return { opportunity: null, candidateLevel: null };
  }
  return {
    opportunity: buildRecord(input, pattern, level),
    candidateLevel: level,
  };
}

export function detectOpportunitiesForSymbol(
  input: PullbackWatchDetectionInput
): OpportunityRecord | null {
  const watch = detectPullbackWatchOpportunity(input).opportunity;
  if (watch) {
    return watch;
  }
  return detectDevelopingPullbackOpportunity(input).opportunity;
}
