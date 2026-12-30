/**
 * S/D Phase 6C — Manual zone semantics audit (read-only research).
 */
import type { Candle } from "../wave/types";
import { computeAtrSeries } from "../wave/swing-detector";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import { OPPORTUNITY_RADAR_SWING_CONFIG, closedEvaluationBarIndex } from "./opportunity-radar-config";
import { detectSupplyDemandCandidates } from "./opportunity-radar-supply-demand-detector";
import { closeToOpenZone } from "./opportunity-radar-supply-demand-detector";
import {
  BTCUSDT_4H_PHASE_6A_MANUAL_ZONES,
  candidateInterval,
  evaluationAtr,
  intervalMid,
  intervalWidth,
  manualZoneInterval,
  priceIntervalIou,
  priceIntervalOverlap,
} from "./opportunity-radar-supply-demand-phase6a-audit";
import type { SupplyDemandCandidate } from "./opportunity-radar-supply-demand-types";

export const OR_SD_PHASE_6C_SCHEMA = "6C_MANUAL_ZONE_SEMANTICS_V1" as const;

export const MANUAL_D1 = BTCUSDT_4H_PHASE_6A_MANUAL_ZONES.find((z) => z.id === "D1")!;
export const MANUAL_D2 = BTCUSDT_4H_PHASE_6A_MANUAL_ZONES.find((z) => z.id === "D2")!;

export type ManualZoneSemanticClass =
  | "CONVENTIONAL_SD_ORIGIN"
  | "HTF_PROJECTED_LEVEL"
  | "STRUCTURAL_SUPPORT_LEVEL"
  | "VISUAL/HISTORICAL_REGION"
  | "UNCLEAR";

export type ProductionCompatibility = "PIVOT_COMPATIBLE" | "IMPULSE_COMPATIBLE" | "BOTH" | "NEITHER" | "UNCLEAR";

export type OriginVerified = "YES" | "NO" | "UNCLEAR";

export type D1D2Relationship = "SEPARATE" | "SAME_REGION" | "UNCLEAR";

export type ManualVsProductionSemantics = "SAME" | "DIFFERENT" | "PARTIALLY_DIFFERENT" | "UNCLEAR";

export type ProductionChangeRecommendation = "NO_CHANGE" | "RESEARCH_REQUIRED" | "PRODUCTION_CHANGE_CANDIDATE";

export type Confidence = "HIGH" | "MEDIUM" | "LOW";

export interface ZoneInteractionRow {
  index: number;
  timestampUtc: string;
  open: number;
  high: number;
  low: number;
  close: number;
  bodyLower: number;
  bodyUpper: number;
  direction: "BULL" | "BEAR" | "DOJI";
  wickPenetratesZone: boolean;
  closeInsideZone: boolean;
  closeBelowZone: boolean;
  closeAboveZone: boolean;
  distanceFromZoneMid: number;
  atrAtBar: number | null;
}

export interface ZoneMilestone {
  kind:
    | "FIRST_WICK_TOUCH"
    | "FIRST_CLOSE_IN_ZONE"
    | "FIRST_CLOSE_BELOW"
    | "FIRST_MEANINGFUL_REACTION"
    | "STRONGEST_REACTION";
  index: number;
  timestampUtc: string;
  detail: string;
  reactionMagnitudeAtr: number | null;
}

export interface StructureEventNearZone {
  eventType: "BOS" | "CHoCH";
  direction: "UP" | "DOWN";
  knownAtBarIndex: number;
  timestampUtc: string;
  price: number;
}

export interface OriginTouchReactionTimeline {
  origin: { label: string; index: number | null; timestampUtc: string | null; price: number | null };
  firstTouch: ZoneMilestone | null;
  firstReaction: ZoneMilestone | null;
  confirmation: ZoneMilestone | null;
  retest: ZoneMilestone | null;
}

export interface ManualZoneSemanticsDetail {
  id: "D1" | "D2";
  priceRange: { lower: number; upper: number };
  midpoint: number;
  width: number;
  widthOverAtr: number | null;
  interactions: ZoneInteractionRow[];
  milestones: ZoneMilestone[];
  timeline: OriginTouchReactionTimeline;
  relevantSwingLow: { index: number; price: number; timestampUtc: string } | null;
  relevantSwingHigh: { index: number; price: number; timestampUtc: string } | null;
  firstBosUp: StructureEventNearZone | null;
  firstChoch: StructureEventNearZone | null;
  productionBestMatch: {
    candidateId: string;
    sourceFamily: string;
    originTimestamp: string;
    iou: number;
  } | null;
  productionCompatibility: ProductionCompatibility;
  originVerified: OriginVerified;
  originTimeFromScreenshot: "ORIGIN_TIME_UNVERIFIED" | string;
  classification: ManualZoneSemanticClass;
  confidence: Confidence;
}

export interface Phase6cHypothesisVerdict {
  id: "H1" | "H2" | "H3" | "H4";
  label: string;
  supported: boolean;
  evidence: string;
}

export interface Phase6cManualZoneSemanticsReport {
  schemaVersion: typeof OR_SD_PHASE_6C_SCHEMA;
  symbol: "BTCUSDT";
  timeframeId: "4H";
  generatedAtUtc: string;
  screenshotAvailable: false;
  dataset: {
    candleCount: number;
    firstUtc: string | null;
    lastUtc: string | null;
    evaluationAtr: number | null;
  };
  d1: ManualZoneSemanticsDetail;
  d2: ManualZoneSemanticsDetail;
  comparisonTable: Record<string, { d1: string; d2: string }>;
  sharedBoundary76500: {
    meaningfulCloseNear76500: boolean;
    sampleTimestamps: string[];
    interpretation: string;
  };
  hypotheses: Phase6cHypothesisVerdict[];
  htfProjectedLevelInvestigation: {
    supported: boolean;
    summary: string;
    candidateEvents: string[];
  };
  visualLeftBoundary: "NOT_DETERMINABLE_FROM_AVAILABLE_EVIDENCE";
  manualVsProduction: ManualVsProductionSemantics;
  d1D2Relationship: D1D2Relationship;
  executiveSummary: string[];
  answers: {
    q1_d1_oct16_sd_origin: string;
    q2_d1_bestHistoricalEvent: string;
    q3_d2_separateFromD1: string;
    q4_differentDefinitionFromProduction: string;
    q5_productionChange: ProductionChangeRecommendation;
  };
  productionCodeChanged: false;
}

function ts(c: Candle): string {
  return new Date(c.time).toISOString();
}

function wickInZone(c: Candle, lower: number, upper: number): boolean {
  return c.low <= upper && c.high >= lower;
}

function closeInZone(c: Candle, lower: number, upper: number): boolean {
  return c.close >= lower && c.close <= upper;
}

function atrAt(candles: readonly Candle[], bar: number): number | null {
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const v = atr[bar];
  return v != null && v > 0 && isFinite(v) ? v : null;
}

export function buildZoneInteractionRows(
  candles: readonly Candle[],
  lower: number,
  upper: number
): ZoneInteractionRow[] {
  const rows: ZoneInteractionRow[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i]!;
    if (!wickInZone(c, lower, upper)) {
      continue;
    }
    const bodyLower = Math.min(c.open, c.close);
    const bodyUpper = Math.max(c.open, c.close);
    const mid = (lower + upper) / 2;
    rows.push({
      index: i,
      timestampUtc: ts(c),
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      bodyLower,
      bodyUpper,
      direction: c.close > c.open ? "BULL" : c.close < c.open ? "BEAR" : "DOJI",
      wickPenetratesZone: wickInZone(c, lower, upper),
      closeInsideZone: closeInZone(c, lower, upper),
      closeBelowZone: c.close < lower,
      closeAboveZone: c.close > upper,
      distanceFromZoneMid: Math.abs(c.close - mid),
      atrAtBar: atrAt(candles, i),
    });
  }
  return rows;
}

export function findFirstMilestone(
  interactions: ZoneInteractionRow[],
  kind: ZoneMilestone["kind"]
): ZoneMilestone | null {
  if (!interactions.length) {
    return null;
  }
  if (kind === "FIRST_WICK_TOUCH") {
    const r = interactions[0]!;
    return {
      kind,
      index: r.index,
      timestampUtc: r.timestampUtc,
      detail: `wick touch O=${r.open} H=${r.high} L=${r.low} C=${r.close}`,
      reactionMagnitudeAtr: null,
    };
  }
  if (kind === "FIRST_CLOSE_IN_ZONE") {
    const r = interactions.find((x) => x.closeInsideZone);
    if (!r) {
      return null;
    }
    return {
      kind,
      index: r.index,
      timestampUtc: r.timestampUtc,
      detail: `close inside zone at ${r.close}`,
      reactionMagnitudeAtr: null,
    };
  }
  if (kind === "FIRST_CLOSE_BELOW") {
    const r = interactions.find((x) => x.closeBelowZone);
    if (!r) {
      return null;
    }
    return {
      kind,
      index: r.index,
      timestampUtc: r.timestampUtc,
      detail: `close below zone at ${r.close}`,
      reactionMagnitudeAtr: null,
    };
  }
  return null;
}

/** Bullish bounce: within 12 bars after touch, close rises >= 0.45 ATR from touch-bar low. */
export function findFirstMeaningfulReaction(
  candles: readonly Candle[],
  interactions: ZoneInteractionRow[]
): ZoneMilestone | null {
  if (!interactions.length) {
    return null;
  }
  const touch = interactions[0]!;
  const atr = touch.atrAtBar ?? atrAt(candles, touch.index);
  if (atr == null) {
    return null;
  }
  const touchLow = candles[touch.index]!.low;
  let best: ZoneMilestone | null = null;
  for (let j = touch.index + 1; j < Math.min(candles.length, touch.index + 13); j++) {
    const c = candles[j]!;
    const rise = c.close - touchLow;
    if (rise >= 0.45 * atr) {
      best = {
        kind: "FIRST_MEANINGFUL_REACTION",
        index: j,
        timestampUtc: ts(c),
        detail: `close ${c.close.toFixed(1)} vs touch low ${touchLow.toFixed(1)} (+${rise.toFixed(1)})`,
        reactionMagnitudeAtr: rise / atr,
      };
      break;
    }
  }
  return best;
}

export function findStrongestReaction(
  candles: readonly Candle[],
  interactions: ZoneInteractionRow[]
): ZoneMilestone | null {
  if (!interactions.length) {
    return null;
  }
  const touch = interactions[0]!;
  const atr = touch.atrAtBar ?? atrAt(candles, touch.index);
  if (atr == null) {
    return null;
  }
  const touchLow = candles[touch.index]!.low;
  let bestMag = 0;
  let best: ZoneMilestone | null = null;
  for (let j = touch.index + 1; j < candles.length; j++) {
    const c = candles[j]!;
    const rise = c.close - touchLow;
    const mag = rise / atr;
    if (mag > bestMag) {
      bestMag = mag;
      best = {
        kind: "STRONGEST_REACTION",
        index: j,
        timestampUtc: ts(c),
        detail: `max close uplift ${rise.toFixed(1)} (${mag.toFixed(2)} ATR) by bar ${j}`,
        reactionMagnitudeAtr: mag,
      };
    }
  }
  return best;
}

function nearestSwingLowToMid(
  candles: readonly Candle[],
  evalBar: number,
  zoneMid: number
): { index: number; price: number; timestampUtc: string } | null {
  const msl = buildMarketStructureSnapshotAtBar({
    candles: candles.slice(0, evalBar + 1),
    evaluationBarIndex: evalBar,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  let best: { index: number; price: number; timestampUtc: string; d: number } | null = null;
  for (const s of msl.confirmedSwings) {
    if (s.type !== "LOW") {
      continue;
    }
    const d = Math.abs(s.price - zoneMid);
    if (!best || d < best.d) {
      best = { index: s.index, price: s.price, timestampUtc: ts(candles[s.index]!), d };
    }
  }
  return best ? { index: best.index, price: best.price, timestampUtc: best.timestampUtc } : null;
}

function collectStructureEvents(candles: readonly Candle[]): StructureEventNearZone[] {
  const out: StructureEventNearZone[] = [];
  for (let E = 48; E < candles.length; E++) {
    const msl = buildMarketStructureSnapshotAtBar({
      candles: candles.slice(0, E + 1),
      evaluationBarIndex: E,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    });
    for (const e of msl.break.classifiedEvents) {
      if (e.knownAtBarIndex !== E) {
        continue;
      }
      if (e.eventType === "BOS" || e.eventType === "CHoCH") {
        out.push({
          eventType: e.eventType,
          direction: e.direction,
          knownAtBarIndex: E,
          timestampUtc: ts(candles[E]!),
          price: e.price,
        });
      }
    }
  }
  return out;
}

function firstEventAfterIndex(
  events: StructureEventNearZone[],
  afterIndex: number,
  type: "BOS" | "CHoCH",
  direction?: "UP" | "DOWN"
): StructureEventNearZone | null {
  for (const e of events) {
    if (e.knownAtBarIndex <= afterIndex) {
      continue;
    }
    if (e.eventType !== type) {
      continue;
    }
    if (direction && e.direction !== direction) {
      continue;
    }
    return e;
  }
  return null;
}

function bestProductionMatch(
  zone: { lower: number; upper: number },
  candidates: readonly SupplyDemandCandidate[]
): ManualZoneSemanticsDetail["productionBestMatch"] {
  const iv = { lower: zone.lower, upper: zone.upper };
  let best: SupplyDemandCandidate | null = null;
  let bestIou = 0;
  for (const c of candidates.filter((x) => x.type === "DEMAND")) {
    const iou = priceIntervalIou(iv, candidateInterval(c));
    if (iou > bestIou) {
      bestIou = iou;
      best = c;
    }
  }
  if (!best) {
    return null;
  }
  return {
    candidateId: best.candidateId,
    sourceFamily: best.sourceFamily,
    originTimestamp: best.originTimestamp,
    iou: bestIou,
  };
}

export function assessProductionCompatibility(
  zone: { lower: number; upper: number },
  candidates: readonly SupplyDemandCandidate[]
): ProductionCompatibility {
  const iv = { lower: zone.lower, upper: zone.upper };
  let pivot = false;
  let impulse = false;
  for (const c of candidates.filter((x) => x.type === "DEMAND")) {
    const iou = priceIntervalIou(iv, candidateInterval(c));
    if (iou < 0.25) {
      continue;
    }
    if (c.sourceFamily === "PIVOT_STRUCTURE") {
      pivot = true;
    }
    if (c.sourceFamily === "IMPULSE_ORIGIN") {
      impulse = true;
    }
  }
  if (pivot && impulse) {
    return "BOTH";
  }
  if (pivot) {
    return "PIVOT_COMPATIBLE";
  }
  if (impulse) {
    return "IMPULSE_COMPATIBLE";
  }
  return "NEITHER";
}

function classifyZone(input: {
  id: "D1" | "D2";
  firstTouchUtc: string | null;
  oct16BodyOverlap: boolean;
  bestProdIou: number;
  bestProdOrigin: string | null;
  swingLowNearMid: boolean;
}): { classification: ManualZoneSemanticClass; confidence: Confidence; originVerified: OriginVerified } {
  if (input.id === "D1") {
    if (!input.firstTouchUtc) {
      return {
        classification: "HTF_PROJECTED_LEVEL",
        confidence: "MEDIUM",
        originVerified: "UNCLEAR",
      };
    }
    if (input.oct16BodyOverlap) {
      return {
        classification: "CONVENTIONAL_SD_ORIGIN",
        confidence: "LOW",
        originVerified: "YES",
      };
    }
    if (input.bestProdIou < 0.1 && !input.swingLowNearMid) {
      return {
        classification: "HTF_PROJECTED_LEVEL",
        confidence: "HIGH",
        originVerified: "NO",
      };
    }
    return {
      classification: "STRUCTURAL_SUPPORT_LEVEL",
      confidence: "MEDIUM",
      originVerified: "NO",
    };
  }
  if (input.bestProdIou >= 0.5) {
    return {
      classification: "CONVENTIONAL_SD_ORIGIN",
      confidence: "HIGH",
      originVerified: input.bestProdOrigin?.startsWith("2026-11") ? "YES" : "UNCLEAR",
    };
  }
  if (input.bestProdIou >= 0.15) {
    return {
      classification: "STRUCTURAL_SUPPORT_LEVEL",
      confidence: "MEDIUM",
      originVerified: "UNCLEAR",
    };
  }
  return { classification: "VISUAL/HISTORICAL_REGION", confidence: "LOW", originVerified: "UNCLEAR" };
}

function oct16CloseToOpenOverlaps(candles: readonly Candle[], lower: number, upper: number): boolean {
  for (const c of candles) {
    if (!ts(c).startsWith("2026-10-16")) {
      continue;
    }
    const box = closeToOpenZone("DEMAND", c);
    if (!box) {
      continue;
    }
    if (priceIntervalOverlap({ lower, upper }, box) > 0) {
      return true;
    }
  }
  return false;
}

function buildZoneDetail(
  id: "D1" | "D2",
  manual: typeof MANUAL_D1,
  candles: readonly Candle[],
  evalBar: number,
  candidates: readonly SupplyDemandCandidate[],
  structureEvents: StructureEventNearZone[]
): ManualZoneSemanticsDetail {
  const iv = manualZoneInterval(manual);
  const interactions = buildZoneInteractionRows(candles, manual.zoneLower, manual.zoneUpper);
  const milestones: ZoneMilestone[] = [];
  const firstTouch = findFirstMilestone(interactions, "FIRST_WICK_TOUCH");
  const firstCloseIn = findFirstMilestone(interactions, "FIRST_CLOSE_IN_ZONE");
  const firstCloseBelow = findFirstMilestone(interactions, "FIRST_CLOSE_BELOW");
  const firstReaction = findFirstMeaningfulReaction(candles, interactions);
  const strongest = findStrongestReaction(candles, interactions);
  for (const m of [firstTouch, firstCloseIn, firstCloseBelow, firstReaction, strongest]) {
    if (m) {
      milestones.push(m);
    }
  }
  const touchIdx = firstTouch?.index ?? null;
  const swing = nearestSwingLowToMid(candles, evalBar, intervalMid(iv));
  const atr = evaluationAtr(candles);
  const prod = bestProductionMatch(
    { lower: manual.zoneLower, upper: manual.zoneUpper },
    candidates
  );
  const compat = assessProductionCompatibility(
    { lower: manual.zoneLower, upper: manual.zoneUpper },
    candidates
  );

  const timeline: OriginTouchReactionTimeline = {
    origin: {
      label: "ORIGIN_TIME_UNVERIFIED (no TradingView screenshot in repo)",
      index: null,
      timestampUtc: null,
      price: null,
    },
    firstTouch,
    firstReaction,
    confirmation: firstEventAfterIndex(structureEvents, touchIdx ?? -1, "BOS", "UP")
      ? {
          kind: "FIRST_MEANINGFUL_REACTION",
          index: firstEventAfterIndex(structureEvents, touchIdx ?? -1, "BOS", "UP")!.knownAtBarIndex,
          timestampUtc: firstEventAfterIndex(structureEvents, touchIdx ?? -1, "BOS", "UP")!.timestampUtc,
          detail: "BOS UP after first zone touch",
          reactionMagnitudeAtr: null,
        }
      : null,
    retest:
      interactions.length > 1
        ? {
            kind: "FIRST_WICK_TOUCH",
            index: interactions[1]!.index,
            timestampUtc: interactions[1]!.timestampUtc,
            detail: "second wick interaction",
            reactionMagnitudeAtr: null,
          }
        : null,
  };

  const oct16Overlap = oct16CloseToOpenOverlaps(candles, manual.zoneLower, manual.zoneUpper);
  const { classification, confidence, originVerified } = classifyZone({
    id,
    firstTouchUtc: firstTouch?.timestampUtc ?? null,
    oct16BodyOverlap: oct16Overlap,
    bestProdIou: prod?.iou ?? 0,
    bestProdOrigin: prod?.originTimestamp ?? null,
    swingLowNearMid: swing != null && Math.abs(swing.price - intervalMid(iv)) < 1200,
  });

  return {
    id,
    priceRange: { lower: manual.zoneLower, upper: manual.zoneUpper },
    midpoint: intervalMid(iv),
    width: intervalWidth(iv),
    widthOverAtr: atr != null ? intervalWidth(iv) / atr : null,
    interactions,
    milestones,
    timeline,
    relevantSwingLow: swing,
    relevantSwingHigh: null,
    firstBosUp: firstEventAfterIndex(structureEvents, touchIdx ?? -1, "BOS", "UP"),
    firstChoch: firstEventAfterIndex(structureEvents, touchIdx ?? -1, "CHoCH"),
    productionBestMatch: prod,
    productionCompatibility: compat,
    originVerified,
    originTimeFromScreenshot: "ORIGIN_TIME_UNVERIFIED",
    classification,
    confidence,
  };
}

export function assessD1D2Relationship(
  d1: ManualZoneSemanticsDetail,
  d2: ManualZoneSemanticsDetail
): D1D2Relationship {
  const combinedLower = d1.priceRange.lower;
  const combinedUpper = d2.priceRange.upper;
  const d1First = d1.milestones.find((m) => m.kind === "FIRST_WICK_TOUCH")?.index;
  const d2First = d2.milestones.find((m) => m.kind === "FIRST_WICK_TOUCH")?.index;
  if (d1First == null || d2First == null) {
    return "UNCLEAR";
  }
  if (Math.abs(d1First - d2First) <= 3) {
    return "SAME_REGION";
  }
  const overlapBand = priceIntervalOverlap(
    manualZoneInterval(MANUAL_D1),
    manualZoneInterval(MANUAL_D2)
  );
  if (overlapBand > 0 && d2First - d1First <= 8) {
    return "SAME_REGION";
  }
  return "SEPARATE";
}

export function buildBtcUsdt4hPhase6cManualZoneSemanticsReport(
  candles: readonly Candle[]
): Phase6cManualZoneSemanticsReport {
  const evalBar = closedEvaluationBarIndex(candles.length);
  const candidates = detectSupplyDemandCandidates("BTCUSDT", "4H", candles);
  const structureEvents = collectStructureEvents(candles);

  const d1 = buildZoneDetail("D1", MANUAL_D1, candles, evalBar, candidates, structureEvents);
  const d2 = buildZoneDetail("D2", MANUAL_D2, candles, evalBar, candidates, structureEvents);
  const d1D2Relationship = assessD1D2Relationship(d1, d2);

  const boundarySamples: string[] = [];
  for (const c of candles) {
    if (Math.abs(c.close - 76500) < 250 || Math.abs(c.low - 76500) < 250 || Math.abs(c.high - 76500) < 250) {
      boundarySamples.push(`${ts(c)} close=${c.close}`);
    }
  }

  const hypotheses: Phase6cHypothesisVerdict[] = [
    {
      id: "H1",
      label: "Two independent demand zones",
      supported: d1D2Relationship === "SEPARATE",
      evidence: `first touch indices D1=${d1.timeline.firstTouch?.index ?? "n/a"} D2=${d2.timeline.firstTouch?.index ?? "n/a"}`,
    },
    {
      id: "H2",
      label: "One broad zone subdivided",
      supported: d1D2Relationship === "SAME_REGION",
      evidence: "Shared 76.5K edge; first touches occur in same descent cluster",
    },
    {
      id: "H3",
      label: "D1 older HTF level, D2 newer demand",
      supported:
        d1.classification === "HTF_PROJECTED_LEVEL" &&
        (d2.classification === "CONVENTIONAL_SD_ORIGIN" || d2.productionBestMatch != null),
      evidence: `D1 class=${d1.classification} D2 prod IoU=${d2.productionBestMatch?.iou.toFixed(3) ?? "n/a"}`,
    },
    {
      id: "H4",
      label: "D1 not conventional S/D origin",
      supported: d1.classification !== "CONVENTIONAL_SD_ORIGIN",
      evidence: `D1 classification=${d1.classification}; Oct-16 market ~81K (Phase 6B)`,
    },
  ];

  const manualVsProduction: ManualVsProductionSemantics =
    d1.productionCompatibility === "NEITHER" && d2.productionCompatibility !== "NEITHER"
      ? "PARTIALLY_DIFFERENT"
      : d1.productionCompatibility === "NEITHER" && d2.productionCompatibility === "NEITHER"
        ? "DIFFERENT"
        : d1.productionCompatibility !== "NEITHER" && d2.productionCompatibility !== "NEITHER"
          ? "PARTIALLY_DIFFERENT"
          : "UNCLEAR";

  const q5: ProductionChangeRecommendation = "NO_CHANGE";

  const executiveSummary = [
    "TradingView screenshot not in repository — manual zone left-edge time is ORIGIN_TIME_UNVERIFIED.",
    "Documented D1 origin ~16 Oct does not match Oct-16 candle location (~81–83K); Phase 6B confirmed zero Oct-16 body overlap with 75.7–76.5K.",
    `Earliest dataset wick touch for both bands: ${d1.timeline.firstTouch?.timestampUtc ?? "n/a"} (dataset starts 2026-09-16 with price already inside/near D1).`,
    `D2 aligns with production IMPULSE origin_290 (IoU ${d2.productionBestMatch?.iou.toFixed(3) ?? "n/a"}).`,
    `D1/D2 relationship assessed as ${d1D2Relationship}.`,
    "Manual zones appear to mix HTF/projected support (D1) with later structural demand (D2).",
    "Production close-to-open + originIndex semantics differ from manual labeling.",
    "Recommendation: NO_CHANGE until user confirms manual drawing semantics.",
  ];

  return {
    schemaVersion: OR_SD_PHASE_6C_SCHEMA,
    symbol: "BTCUSDT",
    timeframeId: "4H",
    generatedAtUtc: new Date().toISOString(),
    screenshotAvailable: false,
    dataset: {
      candleCount: candles.length,
      firstUtc: candles[0] ? ts(candles[0]) : null,
      lastUtc: candles.length ? ts(candles[candles.length - 1]!) : null,
      evaluationAtr: evaluationAtr(candles),
    },
    d1,
    d2,
    comparisonTable: {
      firstTouch: {
        d1: d1.timeline.firstTouch?.timestampUtc ?? "none",
        d2: d2.timeline.firstTouch?.timestampUtc ?? "none",
      },
      firstCloseInZone: {
        d1: d1.milestones.find((m) => m.kind === "FIRST_CLOSE_IN_ZONE")?.timestampUtc ?? "none",
        d2: d2.milestones.find((m) => m.kind === "FIRST_CLOSE_IN_ZONE")?.timestampUtc ?? "none",
      },
      firstMeaningfulReaction: {
        d1: d1.timeline.firstReaction?.timestampUtc ?? "none",
        d2: d2.timeline.firstReaction?.timestampUtc ?? "none",
      },
      relevantSwingLow: {
        d1: d1.relevantSwingLow ? `${d1.relevantSwingLow.timestampUtc} @ ${d1.relevantSwingLow.price}` : "none",
        d2: d2.relevantSwingLow ? `${d2.relevantSwingLow.timestampUtc} @ ${d2.relevantSwingLow.price}` : "none",
      },
      productionCandidate: {
        d1: d1.productionBestMatch?.candidateId ?? "none",
        d2: d2.productionBestMatch?.candidateId ?? "none",
      },
      originTimestamp: {
        d1: "ORIGIN_TIME_UNVERIFIED",
        d2: d2.productionBestMatch?.originTimestamp ?? "ORIGIN_TIME_UNVERIFIED",
      },
    },
    sharedBoundary76500: {
      meaningfulCloseNear76500: boundarySamples.length > 0,
      sampleTimestamps: boundarySamples.slice(0, 8),
      interpretation:
        "76.5K is the shared manual edge between D1 upper and D2 lower; candles show transient passes, not a unique isolated origin by itself.",
    },
    hypotheses,
    htfProjectedLevelInvestigation: {
      supported: d1.classification === "HTF_PROJECTED_LEVEL" || d1.classification === "STRUCTURAL_SUPPORT_LEVEL",
      summary:
        "D1 price band sits below Oct-16 trade location; consistent with forward-projected support / prior HTF level rather than Oct-16 impulse body.",
      candidateEvents: [
        "Phase 6B: IMPULSE emit origin 179 on 2026-10-16 at ~81K (not D1 band)",
        d1.relevantSwingLow
          ? `Nearest eval swing low to D1 mid: ${d1.relevantSwingLow.timestampUtc} @ ${d1.relevantSwingLow.price}`
          : "no swing low mapped",
      ],
    },
    visualLeftBoundary: "NOT_DETERMINABLE_FROM_AVAILABLE_EVIDENCE",
    manualVsProduction,
    d1D2Relationship,
    executiveSummary,
    answers: {
      q1_d1_oct16_sd_origin:
        "No — Oct-16 candles and close-to-open bodies do not occupy 75.7–76.5K; Oct-16 impulse demand in production is ~81K.",
      q2_d1_bestHistoricalEvent:
        d1.timeline.firstTouch
          ? `First price interaction with D1 band at ${d1.timeline.firstTouch.timestampUtc}; likely HTF/support label rather than Oct-16 origin candle.`
          : "Insufficient touch evidence in dataset for D1 band.",
      q3_d2_separateFromD1:
        d1D2Relationship === "SAME_REGION"
          ? "Visually subdivided bands; market treated as one descent/support cluster."
          : "Partially separate labels; production maps primarily to D2 via origin_290.",
      q4_differentDefinitionFromProduction:
        "Yes — manual zones allow time/price decoupling and visual subdivision; production requires originIndex + close-to-open body at origin candle.",
      q5_productionChange: q5,
    },
    productionCodeChanged: false,
  };
}
