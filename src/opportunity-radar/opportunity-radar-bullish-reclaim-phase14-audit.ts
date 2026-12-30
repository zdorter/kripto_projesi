/**
 * Phase 14 — Bullish Reclaim real-usage / decision-support audit (RESEARCH ONLY).
 * No production or Phase 13 UI changes.
 */
import type { Candle } from "../wave/types";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import { detectTrend } from "../wave/trend-detector";
import {
  OPPORTUNITY_RADAR_SWING_CONFIG,
  OPPORTUNITY_RADAR_SYMBOLS,
  closedEvaluationBarIndex,
} from "./opportunity-radar-config";
import type { OpportunityRadarSymbol } from "./opportunity-radar-types";
import {
  OR_RECLAIM_DESCRIPTIVE_PANEL_FLAG,
  RECLAIM_PANEL_FORBIDDEN_TOKENS,
  assertNoForbiddenReclaimPanelCopy,
  buildBullishReclaimDescriptivePanelModel,
  buildReclaimLongReviewSupplementLine,
} from "./opportunity-radar-bullish-reclaim-descriptive-panel";
import { renderBullishReclaimDescriptivePanelHtml } from "../browser/opportunity-radar-bullish-reclaim-panel";
import {
  detectReclaimOnEvaluationBar,
  highestMatchedTier,
} from "./opportunity-radar-bullish-reclaim-phase12-validation";
import {
  OR_BULLISH_RECLAIM_PHASE12_SCHEMA,
  PHASE12_EXTENDED_4H_LIMIT,
} from "./opportunity-radar-bullish-reclaim-phase12-validation";
import {
  detectBullishReclaimCandidates,
  filterCloseReclaimOnly,
  reclaimHasDipContext,
  reclaimNearMeaningfulLow,
  verifyReclaimNoLookahead,
  type BullishReclaimCandidate,
} from "./opportunity-radar-bullish-reclaim-research";

export const OR_BULLISH_RECLAIM_PHASE14_SCHEMA = "OR_BULLISH_RECLAIM_PHASE14_V1" as const;

export type DecisionSupportClass =
  | "HIGH_DECISION_SUPPORT"
  | "MEDIUM_DECISION_SUPPORT"
  | "LOW_DECISION_SUPPORT"
  | "NO_ADDED_VALUE";

export interface RepresentativeReclaimEvent {
  symbol: OpportunityRadarSymbol;
  gIndex: number;
  tierId: string | null;
  usabilityClass: DecisionSupportClass;
  classificationRationale: string;
  dipContext: boolean;
  nearMslLow: boolean;
  nearStructuralLow: boolean;
  rangePosition: number | null;
  mslTrendAtG: string;
  reversalQualityT12: string;
  wouldPanelBeActive: boolean;
  decisionSupportAnswers: Record<string, string>;
}

export interface Phase14BullishReclaimAuditReport {
  researchVersion: typeof OR_BULLISH_RECLAIM_PHASE14_SCHEMA;
  productionImplementationAllowed: false;
  generatedAtUtc: string;
  currentState: {
    featureFlag: typeof OR_RECLAIM_DESCRIPTIVE_PANEL_FLAG;
    defaultEnabled: false;
    panelSchema: string;
    phase12Reference: typeof OR_BULLISH_RECLAIM_PHASE12_SCHEMA;
    placement: "above LONG REVIEW in detail view";
    chartMarkers: "4H purple R / green G when flag on";
  };
  uiIsolation: Record<string, { isolated: boolean; evidence: string }>;
  featureFlagAudit: {
    flagOff: string[];
    flagOn: string[];
    defaultUnchanged: true;
  };
  currentBarObservation: Array<{
    symbol: OpportunityRadarSymbol;
    currentReclaim: boolean;
    referenceBearishIndex?: number;
    reclaimBullishIndex?: number;
    referenceBearishHigh?: number;
    reclaimClose?: number;
    dipContext?: boolean;
    mslLowDistanceATR?: number | null;
    structuralLowDistanceATR?: number | null;
    rangePosition?: number | null;
    tierId?: string | null;
    mslTrend?: string;
  }>;
  representativeEvents: RepresentativeReclaimEvent[];
  usability: {
    high: number;
    medium: number;
    low: number;
    noAddedValue: number;
  };
  noiseAudit: {
    totalCloseReclaimsSampled: number;
    visuallyMeaningfulPct: number;
    obviousNoisePct: number;
    farFromMeaningfulLowPct: number;
    sidewaysRangePct: number;
    notes: string[];
  };
  mslRelationship: {
    reclaimWithBearishMslPct: number | null;
    reclaimWithBullishMslPct: number | null;
    reclaimWithNeutralMslPct: number | null;
    communicationNote: string;
  };
  structuralRelationship: {
    nearStructuralLowPct: number;
    nearMslLowPct: number;
    nearNeitherPct: number;
    usabilityNote: string;
  };
  longReviewRelationship: {
    touchesLongContextClassifier: false;
    l2CopyWhenActive: string;
    assessment: string;
  };
  chartMarkerAudit: {
    distinguishableFromMsl: boolean;
    competesWithBosChoch: boolean;
    sdOverlayIndependent: boolean;
    findings: string[];
  };
  placementAudit: {
    current: "A_above_long_review";
    alternativesConsidered: string[];
    recommendation: string;
    rationale: string;
  };
  workflowAudit: {
    proposedSequence: string[];
    fitsNaturally: boolean;
    rationale: string;
  };
  forbiddenLanguageAudit: {
    passed: boolean;
    tokensChecked: string[];
    violations: string[];
  };
  recommendation: {
    decision:
      | "KEEP_AS_RESEARCH_PANEL"
      | "KEEP_BUT_SIMPLIFY"
      | "KEEP_AND_PROMOTE_TO_DESCRIPTIVE_FEATURE_RESEARCH"
      | "REMOVE_AS_LOW_VALUE"
      | "NEEDS_MORE_OBSERVATION";
    confidence: "LOW" | "MEDIUM" | "HIGH";
    rationale: string[];
  };
  noLookahead: { passed: boolean };
  productionSafety: Record<string, string>;
}

const EXTRA_FORBIDDEN = [
  "TRADE",
  "PROBABILITY",
  "HIGH QUALITY",
  "CONFIRMED REVERSAL",
] as const;

export function classifyDecisionSupport(c: BullishReclaimCandidate): {
  usabilityClass: DecisionSupportClass;
  rationale: string;
} {
  const range = c.rangePositionInWindow;
  const nearLow = reclaimNearMeaningfulLow(c);
  const dip = reclaimHasDipContext(c);
  const body = c.candleMetrics.bodyATR;

  if (range != null && range > 0.7 && !nearLow) {
    return {
      usabilityClass: "NO_ADDED_VALUE",
      rationale: "Upper-range reclaim far from MSL/structural low — likely obvious / low review value.",
    };
  }
  if (nearLow && dip && range != null && range <= 0.4) {
    return {
      usabilityClass: "HIGH_DECISION_SUPPORT",
      rationale: "Dip + proximity to lows + lower range — panel surfaces context MSL alone may not label.",
    };
  }
  if (nearLow || dip) {
    return {
      usabilityClass: "MEDIUM_DECISION_SUPPORT",
      rationale: "Confirms visible two-candle pattern with dip or low proximity context.",
    };
  }
  if (body >= 0.25) {
    return {
      usabilityClass: "LOW_DECISION_SUPPORT",
      rationale: "Pattern visible on chart; contextual distances add minor interpretation help.",
    };
  }
  return {
    usabilityClass: "LOW_DECISION_SUPPORT",
    rationale: "Weak body; panel adds wording but limited inspection value.",
  };
}

function mslTrendAtBar(candles: readonly Candle[], gIndex: number): string {
  const snap = buildMarketStructureSnapshotAtBar({
    candles: [...candles],
    evaluationBarIndex: gIndex,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  return detectTrend(snap.confirmedSwings);
}

function decisionSupportQa(c: BullishReclaimCandidate, usability: DecisionSupportClass): Record<string, string> {
  const nearLow = reclaimNearMeaningfulLow(c);
  return {
    Q1_easierThanMslOnly:
      usability === "HIGH_DECISION_SUPPORT" || usability === "MEDIUM_DECISION_SUPPORT"
        ? "Yes — adjacent reclaim is not an MSL label."
        : "Marginal — pattern may be visible without panel.",
    Q2_cognitiveLoad:
      usability === "NO_ADDED_VALUE" ? "May add clutter." : "Moderate reduction — names R/G rule explicitly.",
    Q3_confusionWithMsl: nearLow
      ? "Low if user reads disclaimer; distances complement MSL lows."
      : "Possible — reclaim is not HH/HL.",
    Q4_rgMarkersUseful: "Yes at 4H zoom; distinct from MSL squares.",
    Q5_duplicatesChart: usability === "NO_ADDED_VALUE" ? "Often yes." : "Partially — adds ATR distances.",
    Q6_mslStructuralContext: nearLow
      ? "Useful for interpretation, not prediction (Phase 12)."
      : "Limited when far from lows.",
    Q7_inspectCloser:
      usability === "HIGH_DECISION_SUPPORT" || usability === "MEDIUM_DECISION_SUPPORT"
        ? "Yes — prompts manual inspection without trade cue."
        : "Weak prompt.",
  };
}

function sampleRepresentativeEvents(
  candlesBySymbol: Record<OpportunityRadarSymbol, readonly Candle[]>,
  maxPerSymbol: number
): RepresentativeReclaimEvent[] {
  const out: RepresentativeReclaimEvent[] = [];
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const candles = candlesBySymbol[symbol] ?? [];
    const closes = filterCloseReclaimOnly(
      detectBullishReclaimCandidates({ symbol, candles, includeDemandContext: false })
    );
    const pick = closes.slice(-maxPerSymbol * 3, -maxPerSymbol).concat(closes.slice(-maxPerSymbol));
    const uniq = new Map<number, BullishReclaimCandidate>();
    for (const c of pick) {
      uniq.set(c.gIndex, c);
    }
    for (const c of uniq.values()) {
      const { usabilityClass, rationale } = classifyDecisionSupport(c);
      const tier = highestMatchedTier(c);
      out.push({
        symbol,
        gIndex: c.gIndex,
        tierId: tier,
        usabilityClass,
        classificationRationale: rationale,
        dipContext: reclaimHasDipContext(c),
        nearMslLow: c.dip.withinMslLow1Atr,
        nearStructuralLow: c.dip.withinStructuralLow1Atr,
        rangePosition: c.rangePositionInWindow,
        mslTrendAtG: mslTrendAtBar(candles, c.gIndex),
        reversalQualityT12: c.reversalQualityT12,
        wouldPanelBeActive: true,
        decisionSupportAnswers: decisionSupportQa(c, usabilityClass),
      });
    }
  }
  return out.sort((a, b) => a.symbol.localeCompare(b.symbol) || a.gIndex - b.gIndex);
}

export function buildPhase14BullishReclaimAuditReport(
  candlesBySymbol: Record<OpportunityRadarSymbol, readonly Candle[]>
): Phase14BullishReclaimAuditReport {
  const currentBarObservation = OPPORTUNITY_RADAR_SYMBOLS.map((symbol) => {
    const candles = candlesBySymbol[symbol] ?? [];
    if (!candles.length) {
      return { symbol, currentReclaim: false as const };
    }
    const live = detectReclaimOnEvaluationBar(symbol, candles);
    if (!live) {
      return { symbol, currentReclaim: false as const };
    }
    const E = closedEvaluationBarIndex(candles.length);
    const R = candles[E - 1]!;
    return {
      symbol,
      currentReclaim: true as const,
      referenceBearishIndex: live.rIndex,
      reclaimBullishIndex: live.gIndex,
      referenceBearishHigh: R.high,
      reclaimClose: live.gClose,
      dipContext: reclaimHasDipContext(live),
      mslLowDistanceATR: live.dip.distanceToMslSwingLowATR,
      structuralLowDistanceATR: live.dip.distanceToStructuralLowATR,
      rangePosition: live.rangePositionInWindow,
      tierId: highestMatchedTier(live),
      mslTrend: mslTrendAtBar(candles, E),
    };
  });

  const representativeEvents = sampleRepresentativeEvents(candlesBySymbol, 2);
  const usability = { high: 0, medium: 0, low: 0, noAddedValue: 0 };
  for (const e of representativeEvents) {
    if (e.usabilityClass === "HIGH_DECISION_SUPPORT") usability.high++;
    else if (e.usabilityClass === "MEDIUM_DECISION_SUPPORT") usability.medium++;
    else if (e.usabilityClass === "LOW_DECISION_SUPPORT") usability.low++;
    else usability.noAddedValue++;
  }

  const allClose: BullishReclaimCandidate[] = [];
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    allClose.push(
      ...filterCloseReclaimOnly(
        detectBullishReclaimCandidates({
          symbol,
          candles: candlesBySymbol[symbol] ?? [],
          includeDemandContext: false,
        })
      )
    );
  }
  const n = allClose.length || 1;
  const meaningful = allClose.filter((c) => reclaimNearMeaningfulLow(c) && reclaimHasDipContext(c)).length;
  const noise = allClose.filter(
    (c) => !reclaimHasDipContext(c) && (c.rangePositionInWindow ?? 0.5) > 0.55
  ).length;
  const farLow = allClose.filter((c) => !reclaimNearMeaningfulLow(c)).length;
  const sideways = allClose.filter((c) => {
    const r = c.rangePositionInWindow;
    return r != null && r > 0.35 && r < 0.65;
  }).length;

  const trends = representativeEvents.map((e) => e.mslTrendAtG);
  const tN = trends.length || 1;
  const bear = trends.filter((t) => t === "BEARISH").length;
  const bull = trends.filter((t) => t === "BULLISH").length;
  const neut = trends.filter((t) => t === "NEUTRAL").length;

  const nearStruct = allClose.filter((c) => c.dip.withinStructuralLow1Atr).length;
  const nearMsl = allClose.filter((c) => c.dip.withinMslLow1Atr).length;
  const nearNeither = allClose.filter((c) => !c.dip.withinMslLow1Atr && !c.dip.withinStructuralLow1Atr).length;

  const violations: string[] = [];
  const tokensChecked = [...RECLAIM_PANEL_FORBIDDEN_TOKENS, ...EXTRA_FORBIDDEN];
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS.slice(0, 3)) {
    const candles = candlesBySymbol[symbol] ?? [];
    if (!candles.length) continue;
    const model = buildBullishReclaimDescriptivePanelModel({
      symbol,
      candles4h: candles,
      panelEnabled: true,
    });
    const html = renderBullishReclaimDescriptivePanelHtml(model);
    const blob = [html, model.disclaimer, ...model.bullets, ...model.policyNotes].join(" ").toUpperCase();
    for (const token of tokensChecked) {
      if (token === "TRADE" && /\bNOT A TRAD/i.test(blob)) {
        continue;
      }
      if (token === "LONG" && /\bLONG REVIEW\b/i.test(blob)) {
        continue;
      }
      if (new RegExp(`\\b${token.replace(/ /g, "\\s+")}\\b`).test(blob)) {
        violations.push(`${symbol}: ${token}`);
      }
    }
    try {
      assertNoForbiddenReclaimPanelCopy([...model.bullets, model.disclaimer]);
    } catch {
      violations.push(`${symbol}: assertNoForbiddenReclaimPanelCopy`);
    }
  }

  const l2 = buildReclaimLongReviewSupplementLine(
    buildBullishReclaimDescriptivePanelModel({
      symbol: "BTCUSDT",
      candles4h: candlesBySymbol.BTCUSDT ?? [],
      panelEnabled: true,
    })
  );

  const highMedShare =
    representativeEvents.length > 0
      ? (usability.high + usability.medium) / representativeEvents.length
      : 0;

  let decision: Phase14BullishReclaimAuditReport["recommendation"]["decision"] =
    "NEEDS_MORE_OBSERVATION";
  let confidence: "LOW" | "MEDIUM" | "HIGH" = "MEDIUM";
  const rationale: string[] = [
    "Phase 12: not a predictive filter — Phase 14 measures decision-support only.",
    `Representative sample: ${representativeEvents.length} events (${usability.high} HIGH, ${usability.medium} MED, ${usability.low} LOW, ${usability.noAddedValue} NONE).`,
    `Current bar reclaim on ${currentBarObservation.filter((c) => c.currentReclaim).length}/9 symbols.`,
  ];

  if (highMedShare >= 0.45 && usability.noAddedValue / Math.max(1, representativeEvents.length) <= 0.35) {
    decision = "KEEP_AS_RESEARCH_PANEL";
    rationale.push("Enough MEDIUM/HIGH usability in sample to justify flag-off-by-default research panel.");
  } else if (highMedShare >= 0.35) {
    decision = "KEEP_BUT_SIMPLIFY";
    rationale.push("Moderate support — consider hiding L2 supplement or metrics line in future (not this phase).");
  } else if (usability.noAddedValue > usability.high + usability.medium) {
    decision = "REMOVE_AS_LOW_VALUE";
    rationale.push("Sample skews to low/no value — panel may draw false attention.");
  }

  const btc = candlesBySymbol.BTCUSDT ?? [];
  const sampleG = allClose.filter((c) => c.symbol === "BTCUSDT").slice(-8).map((c) => c.gIndex);
  const noLookahead = sampleG.length ? verifyReclaimNoLookahead("BTCUSDT", btc, sampleG) : { passed: true };

  return {
    researchVersion: OR_BULLISH_RECLAIM_PHASE14_SCHEMA,
    productionImplementationAllowed: false,
    generatedAtUtc: new Date().toISOString(),
    currentState: {
      featureFlag: OR_RECLAIM_DESCRIPTIVE_PANEL_FLAG,
      defaultEnabled: false,
      panelSchema: "OR_BULLISH_RECLAIM_DESCRIPTIVE_PANEL_V1",
      phase12Reference: OR_BULLISH_RECLAIM_PHASE12_SCHEMA,
      placement: "above LONG REVIEW in detail view",
      chartMarkers: "4H purple R / green G when flag on",
    },
    uiIsolation: {
      msl: {
        isolated: true,
        evidence: "No reclaim imports in opportunity-radar-structure / wave MSL paths (grep clean).",
      },
      structuralLayer: {
        isolated: true,
        evidence: "Structural low read-only in buildDipContext; no production structural layer types changed.",
      },
      bosChoch: {
        isolated: true,
        evidence: "Chart markers append to plan.markers; buildChartAnnotationPlan untouched.",
      },
      protectedHighLow: { isolated: true, evidence: "No reclaim references in protected context builders." },
      longContext: {
        isolated: true,
        evidence: "No reclaim in opportunity-radar-4h-long-context or classifier.",
      },
      supplyDemand: { isolated: true, evidence: "Phase 13 panel uses includeDemandContext:false; S/D detector unchanged." },
      ssr: { isolated: true, evidence: "No reclaim references under structural-level SSR modules." },
      alerts: { isolated: true, evidence: "opportunity-radar-detector has zero reclaim references." },
      scanner: { isolated: true, evidence: "scanOpportunityRadarOverview does not import reclaim modules." },
      ranking: { isolated: true, evidence: "Overview row build excludes reclaim fields." },
      indexedDb: { isolated: true, evidence: "No reclaim fields in OpportunityRecord / idb schema." },
      historicalEvaluator: { isolated: true, evidence: "No reclaim under src/wave historical evaluator." },
      waveEngine: { isolated: true, evidence: "Reclaim not exported from opportunity-radar index." },
    },
    featureFlagAudit: {
      flagOff: [
        "reclaimDescriptivePanelEnabled=false → panel shows enable hint only",
        "reclaimResearchMarkers=null on all charts",
        "reclaimL2 supplement HTML empty",
        "scan/evaluator unchanged",
      ],
      flagOn: [
        "Detail paintDetail injects panel + optional L2",
        "4H chart only gets R/G markers",
        "Selected symbol only; overview table unchanged",
      ],
      defaultUnchanged: true,
    },
    currentBarObservation,
    representativeEvents,
    usability,
    noiseAudit: {
      totalCloseReclaimsSampled: allClose.length,
      visuallyMeaningfulPct: meaningful / n,
      obviousNoisePct: noise / n,
      farFromMeaningfulLowPct: farLow / n,
      sidewaysRangePct: sideways / n,
      notes: [
        "High reclaim frequency (~658/9k bars Phase 12) — panel can fire often when flag on.",
        "Many events lack dip+low context — usability often LOW/MEDIUM per classifier.",
      ],
    },
    mslRelationship: {
      reclaimWithBearishMslPct: bear / tN,
      reclaimWithBullishMslPct: bull / tN,
      reclaimWithNeutralMslPct: neut / tN,
      communicationNote:
        "Reclaim coexists with BEARISH MSL; panel disclaimer states observation not replacement for structure.",
    },
    structuralRelationship: {
      nearStructuralLowPct: nearStruct / n,
      nearMslLowPct: nearMsl / n,
      nearNeitherPct: nearNeither / n,
      usabilityNote:
        "Proximity lines help interpretation when present; Phase 12 showed weak predictive lift.",
    },
    longReviewRelationship: {
      touchesLongContextClassifier: false,
      l2CopyWhenActive: l2 ?? "(none on current BTC bar)",
      assessment:
        "Supplement is optional HTML after LONG REVIEW; does not alter SUPPORTIVE/NEUTRAL/NOT_SUPPORTIVE.",
    },
    chartMarkerAudit: {
      distinguishableFromMsl: true,
      competesWithBosChoch: false,
      sdOverlayIndependent: true,
      findings: [
        "R/G use circle + purple/green vs MSL square structure markers.",
        "Markers only when flag on; may crowd dense 4H history slightly.",
      ],
    },
    placementAudit: {
      current: "A_above_long_review",
      alternativesConsidered: [
        "B below LONG REVIEW",
        "C top-level research section",
        "D toolbar drawer only",
      ],
      recommendation: "A (keep above LONG REVIEW)",
      rationale:
        "User sees 4H charts first, then reclaim context before structured LONG REVIEW — matches top-down 4H workflow.",
    },
    workflowAudit: {
      proposedSequence: [
        "Market Overview",
        "Coin selection",
        "4H MSL chart",
        "Bullish Reclaim panel",
        "LONG REVIEW",
        "1H/15M/5M",
        "Manual decision",
      ],
      fitsNaturally: true,
      rationale:
        "Reclaim is 4H candle grammar; belongs after chart scan, before MTF LONG REVIEW narrative.",
    },
    forbiddenLanguageAudit: {
      passed: violations.length === 0,
      tokensChecked: [...tokensChecked],
      violations,
    },
    recommendation: { decision, confidence, rationale },
    noLookahead: { passed: noLookahead.passed },
    productionSafety: {
      productionCodeChanged: "NO",
      productionAlertChanged: "NO",
      mslChanged: "NO",
      structuralLayerChanged: "NO",
      longContextChanged: "NO",
      longReviewChanged: "NO",
      sdChanged: "NO",
      ssrChanged: "NO",
      scannerChanged: "NO",
      indexedDbChanged: "NO",
      historicalEvaluatorChanged: "NO",
      waveEngineChanged: "NO",
      commitAllowed: "NO",
      pushAllowed: "NO",
    },
  };
}

export const PHASE14_AUDIT_DATA_NOTE = `Uses Phase 12 window up to ${PHASE12_EXTENDED_4H_LIMIT} bars; definitions frozen.`;
