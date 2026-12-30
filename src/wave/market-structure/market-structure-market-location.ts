import { normalizeTimeframeId } from "./market-structure-bar-timestamp";
import type {
  ChartOverlayTimeframeSliceV1,
  MarketStructureChartOverlaySourceV1,
} from "./market-structure-chart-overlay-types";
import type { ConfluenceSurfaceTimeframeSurface } from "./market-structure-descriptive-confluence-surface-types";
import type { ProtectedLevelCandidate } from "./market-structure-types";
import type {
  BuildMarketStructureMarketLocationContextInput,
  MarketLocationClassification,
  MarketLocationComparisonRelationship,
  MarketLocationReferenceLevel,
  MarketLocationReferenceStatus,
  MarketLocationTimeframeLeg,
  MarketStructureMarketLocationContext,
} from "./market-structure-market-location-types";
import {
  MARKET_STRUCTURE_MARKET_LOCATION_RULE_ID,
  MARKET_STRUCTURE_MARKET_LOCATION_SCHEMA_VERSION,
} from "./market-structure-market-location-types";

function findTfSurface(
  surface: BuildMarketStructureMarketLocationContextInput["structureSurface"],
  timeframeId: string
): ConfluenceSurfaceTimeframeSurface | undefined {
  const want = normalizeTimeframeId(timeframeId);
  return surface.timeframeSurfaces.find((s) => normalizeTimeframeId(s.timeframeId) === want);
}

function protectedStatus(count: number): MarketLocationReferenceStatus {
  if (count === 0) {
    return "NOT_ESTABLISHED";
  }
  if (count === 1) {
    return "SINGLE_REFERENCE";
  }
  return "AMBIGUOUS";
}

function mapProtectedCandidateStatus(status: ProtectedLevelCandidate["statusAtE"]): MarketLocationReferenceStatus {
  if (status === "ACTIVE") {
    return "ACTIVE";
  }
  if (status === "CANDIDATE") {
    return "CANDIDATE";
  }
  return "UNRESOLVED";
}

function protectedLevelRows(
  timeframeId: string,
  highs: readonly ProtectedLevelCandidate[],
  lows: readonly ProtectedLevelCandidate[]
): MarketLocationReferenceLevel[] {
  const rows: MarketLocationReferenceLevel[] = [];
  for (const h of highs) {
    rows.push({
      kind: "PROTECTED_HIGH",
      timeframeId,
      price: h.price,
      pivotIndex: h.pivotIndex,
      source: "MSL-9F_PROTECTED",
      status: mapProtectedCandidateStatus(h.statusAtE),
      candidateCount: highs.length,
      structureLabel:
        h.structureLabelAtSelection && h.structureLabelAtSelection !== "UNKNOWN"
          ? h.structureLabelAtSelection
          : null,
      descriptiveNote: "Protected high candidate from MSL-9F (not a trade target).",
    });
  }
  for (const l of lows) {
    rows.push({
      kind: "PROTECTED_LOW",
      timeframeId,
      price: l.price,
      pivotIndex: l.pivotIndex,
      source: "MSL-9F_PROTECTED",
      status: mapProtectedCandidateStatus(l.statusAtE),
      candidateCount: lows.length,
      structureLabel:
        l.structureLabelAtSelection && l.structureLabelAtSelection !== "UNKNOWN"
          ? l.structureLabelAtSelection
          : null,
      descriptiveNote: "Protected low candidate from MSL-9F (not a trade stop).",
    });
  }
  return rows.sort((a, b) => {
    if (a.kind !== b.kind) {
      return a.kind.localeCompare(b.kind);
    }
    return (a.pivotIndex ?? 0) - (b.pivotIndex ?? 0);
  });
}

function latestSpinePoint(
  slice: ChartOverlayTimeframeSliceV1 | undefined,
  swingType: "HIGH" | "LOW",
  evaluationBarIndex: number
): MarketLocationReferenceLevel | null {
  if (!slice) {
    return null;
  }
  let best: (typeof slice.externalSpine)[number] | null = null;
  for (const p of slice.externalSpine) {
    if (p.swingType !== swingType) {
      continue;
    }
    if (p.confirmationBarIndex > evaluationBarIndex) {
      continue;
    }
    if (!best || p.pivotIndex > best.pivotIndex) {
      best = p;
    }
  }
  if (!best) {
    return null;
  }
  return {
    kind: swingType === "HIGH" ? "CONFIRMED_SH" : "CONFIRMED_SL",
    timeframeId: slice.timeframeId,
    price: best.price,
    pivotIndex: best.pivotIndex,
    source: "MSL-9F_CHART_SPINE",
    status: "SINGLE_REFERENCE",
    candidateCount: 1,
    structureLabel: best.structureLabel !== "UNKNOWN" ? best.structureLabel : null,
    descriptiveNote: "Latest confirmed external spine swing at or before evaluation.",
  };
}

function classifyPriceInRange(
  price: number,
  lowBound: number,
  highBound: number
): MarketLocationClassification {
  const rangeLow = Math.min(lowBound, highBound);
  const rangeHigh = Math.max(lowBound, highBound);
  if (price > rangeHigh) {
    return "ABOVE_STRUCTURE_RANGE";
  }
  if (price < rangeLow) {
    return "BELOW_STRUCTURE_RANGE";
  }
  if (Math.abs(price - rangeLow) < 1e-12 || Math.abs(price - rangeHigh) < 1e-12) {
    return "BETWEEN_CONFIRMED_SWINGS";
  }
  const mid = (rangeLow + rangeHigh) / 2;
  const span = rangeHigh - rangeLow;
  if (span > 0 && Math.abs(price - mid) <= span * 1e-12) {
    return "MIDDLE_STRUCTURE_REGION";
  }
  if (price >= mid) {
    return "UPPER_STRUCTURE_REGION";
  }
  return "LOWER_STRUCTURE_REGION";
}

function classifyLocation(
  price: number,
  latestSh: MarketLocationReferenceLevel | null,
  latestSl: MarketLocationReferenceLevel | null,
  protectedHighStatus: MarketLocationReferenceStatus,
  protectedLowStatus: MarketLocationReferenceStatus,
  protectedHighs: readonly ProtectedLevelCandidate[],
  protectedLows: readonly ProtectedLevelCandidate[]
): { classification: MarketLocationClassification; note: string } {
  if (protectedHighStatus === "AMBIGUOUS" || protectedLowStatus === "AMBIGUOUS") {
    return {
      classification: "NO_ESTABLISHED_LOCATION",
      note: "Protected level ambiguity; no single reference band for location classification.",
    };
  }

  if (latestSh?.price != null && latestSl?.price != null) {
    const c = classifyPriceInRange(price, latestSl.price, latestSh.price);
    return {
      classification: c,
      note: `Classification uses latest confirmed external SH (${latestSh.price}) and SL (${latestSl.price}) at evaluation.`,
    };
  }

  if (
    protectedHighStatus === "SINGLE_REFERENCE" &&
    protectedLowStatus === "SINGLE_REFERENCE" &&
    protectedHighs[0] &&
    protectedLows[0]
  ) {
    const c = classifyPriceInRange(price, protectedLows[0].price, protectedHighs[0].price);
    return {
      classification: c,
      note: "Classification uses single protected high/low references (spine unavailable).",
    };
  }

  return {
    classification: "NO_ESTABLISHED_LOCATION",
    note: "Insufficient confirmed swing or single protected references at evaluation.",
  };
}

function buildLeg(
  tfSurface: ConfluenceSurfaceTimeframeSurface | undefined,
  chartSlice: ChartOverlayTimeframeSliceV1 | undefined,
  evaluationPrice: number
): MarketLocationTimeframeLeg | null {
  if (!tfSurface) {
    return null;
  }
  const E = tfSurface.researchMetadata.evaluationBarIndex;
  const highs = tfSurface.protected.protectedHighs;
  const lows = tfSurface.protected.protectedLows;
  const phStatus = protectedStatus(highs.length);
  const plStatus = protectedStatus(lows.length);
  const latestSh = latestSpinePoint(chartSlice, "HIGH", E);
  const latestSl = latestSpinePoint(chartSlice, "LOW", E);
  const { classification, note } = classifyLocation(
    evaluationPrice,
    latestSh,
    latestSl,
    phStatus,
    plStatus,
    highs,
    lows
  );

  const unresolvedNotes: string[] = [];
  for (const u of tfSurface.protected.unresolved) {
    unresolvedNotes.push(`${u.code}: ${u.message}`);
  }

  return {
    timeframeId: tfSurface.timeframeId,
    trendContext: tfSurface.protected.trendContext,
    classification,
    classificationNote: note,
    referenceLevels: [
      ...protectedLevelRows(tfSurface.timeframeId, highs, lows),
      ...(latestSh ? [latestSh] : []),
      ...(latestSl ? [latestSl] : []),
    ],
    protectedHighStatus: phStatus,
    protectedLowStatus: plStatus,
    protectedHighCandidateCount: highs.length,
    protectedLowCandidateCount: lows.length,
    latestConfirmedSh: latestSh,
    latestConfirmedSl: latestSl,
    unresolvedNotes,
  };
}

function coarseBucket(c: MarketLocationClassification): string {
  return c;
}

function compareLocations(
  htf: MarketLocationTimeframeLeg | null,
  ltf: MarketLocationTimeframeLeg | null
): { relationship: MarketLocationComparisonRelationship; note: string } {
  if (!htf || !ltf) {
    return {
      relationship: "UNRESOLVED",
      note: "HTF or LTF leg missing; comparison not established.",
    };
  }
  if (
    htf.classification === "NO_ESTABLISHED_LOCATION" ||
    ltf.classification === "NO_ESTABLISHED_LOCATION"
  ) {
    return {
      relationship: "UNRESOLVED",
      note: "One or both legs lack established location classification.",
    };
  }
  const same = coarseBucket(htf.classification) === coarseBucket(ltf.classification);
  return {
    relationship: same ? "ALIGNED" : "DIFFERENT",
    note: same
      ? "HTF and LTF location classifications match at this evaluation."
      : "HTF and LTF location classifications differ at this evaluation (descriptive only).",
  };
}

function chartSliceForTf(
  source: MarketStructureChartOverlaySourceV1 | null | undefined,
  timeframeId: string
): ChartOverlayTimeframeSliceV1 | undefined {
  if (!source) {
    return undefined;
  }
  const want = normalizeTimeframeId(timeframeId);
  for (const [key, slice] of Object.entries(source.timeframes)) {
    if (normalizeTimeframeId(key) === want) {
      return slice;
    }
  }
  return undefined;
}

export function buildMarketStructureMarketLocationContext(
  input: BuildMarketStructureMarketLocationContextInput
): MarketStructureMarketLocationContext {
  const { scenarioInterpretation, structureSurface, evaluationPrice, chartOverlaySource } = input;
  if (!Number.isFinite(evaluationPrice)) {
    throw new Error("market location requires finite evaluationPrice");
  }

  const htfId = scenarioInterpretation.htfTimeframeId;
  const ltfId = scenarioInterpretation.ltfTimeframeId;
  const ltfSurface = findTfSurface(structureSurface, ltfId);
  const htfSurface = findTfSurface(structureSurface, htfId);
  const E = ltfSurface?.researchMetadata.evaluationBarIndex ?? 0;
  const ts =
    scenarioInterpretation.evaluationTimestamp ??
    ltfSurface?.researchMetadata.evaluationTimestamp ??
    null;

  const htfLeg = buildLeg(htfSurface, chartSliceForTf(chartOverlaySource, htfId), evaluationPrice);
  const ltfLeg = buildLeg(ltfSurface, chartSliceForTf(chartOverlaySource, ltfId), evaluationPrice);
  const cmp = compareLocations(htfLeg, ltfLeg);

  const primary = scenarioInterpretation.primaryScenario;
  const alternative = scenarioInterpretation.alternativeScenario;
  const liq = primary?.liquidityContext;

  return {
    schemaVersion: MARKET_STRUCTURE_MARKET_LOCATION_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_MARKET_LOCATION_RULE_ID,
    evaluationBarIndex: E,
    evaluationTimestamp: ts,
    evaluationPrice,
    htfTimeframeId: htfId,
    ltfTimeframeId: ltfId,
    scenario: {
      primaryFamily: primary?.scenarioType ?? null,
      primaryStatus: primary?.status ?? null,
      alternativeFamily: alternative?.scenarioType ?? null,
      alternativeStatus: alternative?.status ?? null,
      descriptiveNote:
        "Scenario summary passthrough from MSL-16; not a trade recommendation.",
    },
    htfLeg,
    ltfLeg,
    locationComparison: cmp.relationship,
    locationComparisonNote: cmp.note,
    liquidityContext: liq
      ? {
          bslCandidateCount: liq.bslCandidateCount,
          sslCandidateCount: liq.sslCandidateCount,
          eqhObservationCount: liq.eqhObservationCount,
          eqlObservationCount: liq.eqlObservationCount,
          sweepCount: liq.sweepCount,
          takenCount: liq.takenCount,
          reclaimCount: liq.reclaimCount,
          observedInteractionFamilies: [...liq.observedInteractionFamilies].sort(),
          descriptiveNote: liq.descriptiveNote,
        }
      : null,
    limitations: [
      "Descriptive market location only; not entry/exit/stop/target guidance.",
      "No proximity thresholds; NEAR_* labels are not used in MSL-18 v1.",
      "Location vs trend may diverge; descriptive observation only.",
    ],
    researchFlags: ["market_location_v1", "no_trade_signal", "manual_review_only"],
    unresolved: [...scenarioInterpretation.unresolved],
  };
}

export {
  MARKET_STRUCTURE_MARKET_LOCATION_RULE_ID,
  MARKET_STRUCTURE_MARKET_LOCATION_SCHEMA_VERSION,
} from "./market-structure-market-location-types";
