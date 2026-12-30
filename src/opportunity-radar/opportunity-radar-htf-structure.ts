import type { Candle, TrendDirection } from "../wave/types";
import type { OpportunityTimeframeStructureSnapshot } from "./opportunity-radar-types";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import type { BreakObservation } from "../wave/market-structure/market-structure-break-types";
import {
  OPPORTUNITY_RADAR_SWING_CONFIG,
  closedEvaluationBarIndex,
} from "./opportunity-radar-config";
import type {
  OpportunityAlertLevel,
  OpportunityHtfStructureBreakEvent,
  OpportunityPatternId,
  OpportunityRadarSymbol,
  OpportunityRecord,
  OpportunityStructuralSnapshot,
} from "./opportunity-radar-types";
import { OPPORTUNITY_RADAR_SCHEMA_VERSION } from "./opportunity-radar-types";
import {
  htfStructureChainId,
  isHtfBullishStructurePattern,
  isHtfStructurePattern,
  opportunityChainIdForPattern,
} from "./opportunity-radar-lifecycle";

function recordChainId(record: OpportunityRecord): string {
  return record.chainId ?? opportunityChainIdForPattern(record.symbol, record.patternId);
}

export function closeConfirmsBullishBreak(
  observation: BreakObservation,
  candles: readonly Candle[]
): boolean {
  const c = candles[observation.triggerBarIndex];
  if (!c) {
    return false;
  }
  return c.close > observation.referencePrice;
}

export function closeConfirmsBearishBreak(
  observation: BreakObservation,
  candles: readonly Candle[]
): boolean {
  const c = candles[observation.triggerBarIndex];
  if (!c) {
    return false;
  }
  return c.close < observation.referencePrice;
}

/** All close-confirmed break observations at or before E (both directions). */
export function closeConfirmedBreakObservationsAtE(
  observations: readonly BreakObservation[],
  candles: readonly Candle[],
  evaluationBarIndex: number
): BreakObservation[] {
  const out: BreakObservation[] = [];
  for (const obs of observations) {
    if (obs.knownAtBarIndex > evaluationBarIndex || obs.triggerBarIndex > evaluationBarIndex) {
      continue;
    }
    const bullOk =
      obs.direction === "UP" &&
      obs.referenceType === "HIGH" &&
      closeConfirmsBullishBreak(obs, candles);
    const bearOk =
      obs.direction === "DOWN" &&
      obs.referenceType === "LOW" &&
      closeConfirmsBearishBreak(obs, candles);
    if (bullOk || bearOk) {
      out.push(obs);
    }
  }
  return out;
}

/** Later opposite close-confirmed break supersedes an earlier transition candidate. */
export function isHtfBreakSupersededByLaterOppositeCloseConfirmedBreak(
  obs: BreakObservation,
  allCloseConfirmedAtE: readonly BreakObservation[]
): boolean {
  for (const other of allCloseConfirmedAtE) {
    if (other.observationId === obs.observationId) {
      continue;
    }
    if (other.direction === obs.direction) {
      continue;
    }
    if (other.triggerBarIndex > obs.triggerBarIndex) {
      return true;
    }
  }
  return false;
}

/**
 * Confirmed opposing trend absorbs counter-direction breaks (AC1 / AC2).
 * NEUTRAL uses spine progression after the break trigger.
 */
export function isBullishHtfBreakStructurallySuperseded(
  obs: BreakObservation,
  h4Trend: TrendDirection,
  h4: OpportunityTimeframeStructureSnapshot
): boolean {
  if (h4Trend === "BULLISH") {
    return true;
  }
  if (h4Trend === "BEARISH") {
    const spineLow = h4.latestSpineLow;
    const spineHigh = h4.latestSpineHigh;
    const bearConfirmBar = Math.max(
      spineLow?.kind === "LL" ? spineLow.barIndex : -1,
      spineHigh?.kind === "LH" ? spineHigh.barIndex : -1
    );
    if (bearConfirmBar >= 0 && obs.triggerBarIndex < bearConfirmBar) {
      return true;
    }
    return false;
  }
  const spineHigh = h4.latestSpineHigh;
  if (spineHigh?.kind === "HH" && spineHigh.barIndex > obs.triggerBarIndex) {
    return true;
  }
  return false;
}

export function isBearishHtfBreakStructurallySuperseded(
  obs: BreakObservation,
  h4Trend: TrendDirection,
  h4: OpportunityTimeframeStructureSnapshot
): boolean {
  if (h4Trend === "BEARISH") {
    return true;
  }
  if (h4Trend === "BULLISH") {
    const spineLow = h4.latestSpineLow;
    const spineHigh = h4.latestSpineHigh;
    const bullConfirmBar = Math.max(
      spineHigh?.kind === "HH" ? spineHigh.barIndex : -1,
      spineLow?.kind === "HL" ? spineLow.barIndex : -1
    );
    if (bullConfirmBar >= 0 && obs.triggerBarIndex < bullConfirmBar) {
      return true;
    }
    return false;
  }
  const spineLow = h4.latestSpineLow;
  if (spineLow?.kind === "LL" && spineLow.barIndex > obs.triggerBarIndex) {
    return true;
  }
  return false;
}

function selectCurrentDirectionalHtfTransitionObservation(
  observations: readonly BreakObservation[],
  candles: readonly Candle[],
  evaluationBarIndex: number,
  direction: "UP" | "DOWN",
  h4Trend: TrendDirection,
  h4: OpportunityTimeframeStructureSnapshot
): BreakObservation | null {
  if (direction === "UP" && h4Trend === "BULLISH") {
    return null;
  }
  if (direction === "DOWN" && h4Trend === "BEARISH") {
    return null;
  }

  const allAtE = closeConfirmedBreakObservationsAtE(observations, candles, evaluationBarIndex);
  let best: BreakObservation | null = null;
  for (const obs of allAtE) {
    if (obs.direction !== direction) {
      continue;
    }
    if (direction === "UP" && obs.referenceType !== "HIGH") {
      continue;
    }
    if (direction === "DOWN" && obs.referenceType !== "LOW") {
      continue;
    }
    const superseded =
      direction === "UP"
        ? isBullishHtfBreakStructurallySuperseded(obs, h4Trend, h4) ||
          isHtfBreakSupersededByLaterOppositeCloseConfirmedBreak(obs, allAtE)
        : isBearishHtfBreakStructurallySuperseded(obs, h4Trend, h4) ||
          isHtfBreakSupersededByLaterOppositeCloseConfirmedBreak(obs, allAtE);
    if (superseded) {
      continue;
    }
    if (!best || obs.triggerBarIndex > best.triggerBarIndex) {
      best = obs;
    }
  }
  return best;
}

/** Latest qualifying close-confirmed UP/HIGH break at or before E (no supersession — diagnostics). */
export function selectBullishHtfTransitionObservation(
  observations: readonly BreakObservation[],
  candles: readonly Candle[],
  evaluationBarIndex: number
): BreakObservation | null {
  let best: BreakObservation | null = null;
  for (const obs of observations) {
    if (obs.direction !== "UP" || obs.referenceType !== "HIGH") {
      continue;
    }
    if (obs.knownAtBarIndex > evaluationBarIndex || obs.triggerBarIndex > evaluationBarIndex) {
      continue;
    }
    if (!closeConfirmsBullishBreak(obs, candles)) {
      continue;
    }
    if (!best || obs.triggerBarIndex > best.triggerBarIndex) {
      best = obs;
    }
  }
  return best;
}

export function selectBearishHtfTransitionObservation(
  observations: readonly BreakObservation[],
  candles: readonly Candle[],
  evaluationBarIndex: number
): BreakObservation | null {
  let best: BreakObservation | null = null;
  for (const obs of observations) {
    if (obs.direction !== "DOWN" || obs.referenceType !== "LOW") {
      continue;
    }
    if (obs.knownAtBarIndex > evaluationBarIndex || obs.triggerBarIndex > evaluationBarIndex) {
      continue;
    }
    if (!closeConfirmsBearishBreak(obs, candles)) {
      continue;
    }
    if (!best || obs.triggerBarIndex > best.triggerBarIndex) {
      best = obs;
    }
  }
  return best;
}

/** Current bullish transition break (structural supersession applied). */
export function selectCurrentBullishHtfTransitionObservation(
  observations: readonly BreakObservation[],
  candles: readonly Candle[],
  evaluationBarIndex: number,
  h4Trend: TrendDirection,
  h4: OpportunityTimeframeStructureSnapshot
): BreakObservation | null {
  return selectCurrentDirectionalHtfTransitionObservation(
    observations,
    candles,
    evaluationBarIndex,
    "UP",
    h4Trend,
    h4
  );
}

/** Current bearish transition break (structural supersession applied). */
export function selectCurrentBearishHtfTransitionObservation(
  observations: readonly BreakObservation[],
  candles: readonly Candle[],
  evaluationBarIndex: number,
  h4Trend: TrendDirection,
  h4: OpportunityTimeframeStructureSnapshot
): BreakObservation | null {
  return selectCurrentDirectionalHtfTransitionObservation(
    observations,
    candles,
    evaluationBarIndex,
    "DOWN",
    h4Trend,
    h4
  );
}

export function toHtfBreakEvent(
  obs: BreakObservation,
  candles: readonly Candle[]
): OpportunityHtfStructureBreakEvent {
  const c = candles[obs.triggerBarIndex]!;
  return {
    direction: obs.direction,
    referenceType: obs.referenceType,
    referencePivotIndex: obs.referencePivotIndex,
    referencePrice: obs.referencePrice,
    referenceStructureLabel: obs.referenceStructureLabel,
    triggerBarIndex: obs.triggerBarIndex,
    triggerClose: c.close,
    observationId: obs.observationId,
  };
}

export function htfStructureEventSignature(
  patternId: OpportunityPatternId,
  breakEvent: OpportunityHtfStructureBreakEvent
): string {
  return `htf|${patternId}|${breakEvent.observationId}`;
}

function htfLegEventSignature(
  patternId: OpportunityPatternId,
  snap: OpportunityStructuralSnapshot
): string {
  const h4 = snap.timeframes["4H"];
  const hh = h4.highStructureLabels[h4.highStructureLabels.length - 1] ?? "none";
  const ll = h4.lowStructureLabels[h4.lowStructureLabels.length - 1] ?? "none";
  return `htf|${patternId}|leg|${hh}|${ll}|${h4.latestConfirmedSwingType ?? "none"}|${h4.evaluationBarIndex}`;
}

export function chainHasPriorHtfTransition(
  chainRecords: readonly OpportunityRecord[],
  bullish: boolean
): boolean {
  const transitionPattern: OpportunityPatternId = bullish
    ? "HTF_STRUCTURE_TRANSITION_BULLISH"
    : "HTF_STRUCTURE_TRANSITION_BEARISH";
  return chainRecords.some((r) => r.patternId === transitionPattern);
}

export function detectBullishLegForming(snap: OpportunityStructuralSnapshot): boolean {
  const h4 = snap.timeframes["4H"];
  if (h4.trendContext === "BULLISH") {
    return false;
  }
  const lastHigh = h4.highStructureLabels[h4.highStructureLabels.length - 1];
  return lastHigh === "HH";
}

export function detectBearishLegForming(snap: OpportunityStructuralSnapshot): boolean {
  const h4 = snap.timeframes["4H"];
  if (h4.trendContext === "BEARISH") {
    return false;
  }
  const lastLow = h4.lowStructureLabels[h4.lowStructureLabels.length - 1];
  return lastLow === "LL";
}

function buildHtfRecord(
  input: {
    symbol: OpportunityRadarSymbol;
    structuralSnapshot: OpportunityStructuralSnapshot;
    patternId: OpportunityPatternId;
    alertLevel: OpportunityAlertLevel;
    breakEvent: OpportunityHtfStructureBreakEvent | null;
    eventSignature: string;
    nowUtc?: string;
  }
): OpportunityRecord {
  const snap: OpportunityStructuralSnapshot = {
    ...input.structuralSnapshot,
    eventSignature: input.eventSignature,
    htf4hBreak: input.breakEvent,
  };
  const h4 = snap.timeframes["4H"].trendContext;
  const h1 = snap.timeframes["1H"].trendContext;
  const isBull = isHtfBullishStructurePattern(input.patternId);
  const directionWord = isBull ? "bullish" : "bearish";
  const stageWord =
    input.alertLevel === "HTF_STRUCTURE_TRANSITION"
      ? "4H structure transition"
      : "4H structure leg forming";

  return {
    schemaVersion: OPPORTUNITY_RADAR_SCHEMA_VERSION,
    id: [
      input.symbol,
      input.patternId,
      input.alertLevel,
      input.eventSignature,
      input.nowUtc ?? new Date().toISOString(),
    ].join(":"),
    createdAtUtc: input.nowUtc ?? new Date().toISOString(),
    symbol: input.symbol,
    alertLevel: input.alertLevel,
    patternId: input.patternId,
    reviewType: "REVIEW",
    contextLabel: "ALIGNED",
    marketContext4h: h4,
    activeSetup1h: h1,
    activeSetup15m: snap.timeframes["15M"].trendContext,
    lowerTfDevelopment5m: snap.timeframes["5M"].trendContext,
    alertSnapshot: snap,
    reason: `${stageWord} (${directionWord} development under review) — 4H trend is ${h4}; MSL trend confirmation not redefined.`,
    whyGenerated: `${stageWord} detected on 4H using MSL structural reference with Radar close confirmation — manual review only.`,
    whatToCheck: [
      "4H structural break reference and trigger close (alert snapshot)",
      "Subsequent HH/HL or LL/LH development on 4H",
      "1H / 15M / 5M context (supporting only)",
      "Location and liquidity (descriptive)",
      "MANUAL REVIEW — you decide",
    ].join(" "),
  };
}

export interface DetectHtfStructureInput {
  symbol: OpportunityRadarSymbol;
  structuralSnapshot: OpportunityStructuralSnapshot;
  candles4h: readonly Candle[];
  /** Prior records on HTF chains for this symbol (any phase). */
  htfChainRecords: readonly OpportunityRecord[];
  nowUtc?: string;
}

/**
 * At most one HTF opportunity per direction per evaluation (leg preferred over transition).
 */
export function detectHtfStructureOpportunities(
  input: DetectHtfStructureInput
): OpportunityRecord[] {
  const E = closedEvaluationBarIndex(input.candles4h.length);
  const full = buildMarketStructureSnapshotAtBar({
    candles: [...input.candles4h],
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  const observations = full.break.breakObservations;
  const h4Trend = input.structuralSnapshot.timeframes["4H"].trendContext;
  const h4Snap = input.structuralSnapshot.timeframes["4H"];
  const out: OpportunityRecord[] = [];

  const bullChainId = htfStructureChainId(input.symbol, true);
  const bearChainId = htfStructureChainId(input.symbol, false);
  const bullChainRecords = input.htfChainRecords.filter((r) => recordChainId(r) === bullChainId);
  const bearChainRecords = input.htfChainRecords.filter((r) => recordChainId(r) === bearChainId);

  if (h4Trend !== "BULLISH") {
    const priorTrans = chainHasPriorHtfTransition(bullChainRecords, true);
    if (priorTrans && detectBullishLegForming(input.structuralSnapshot)) {
      const sig = htfLegEventSignature("HTF_STRUCTURE_LEG_FORMING_BULLISH", input.structuralSnapshot);
      out.push(
        buildHtfRecord({
          symbol: input.symbol,
          structuralSnapshot: input.structuralSnapshot,
          patternId: "HTF_STRUCTURE_LEG_FORMING_BULLISH",
          alertLevel: "HTF_STRUCTURE_LEG_FORMING",
          breakEvent: null,
          eventSignature: sig,
          nowUtc: input.nowUtc,
        })
      );
    } else {
      const obs = selectCurrentBullishHtfTransitionObservation(
        observations,
        input.candles4h,
        E,
        h4Trend,
        h4Snap
      );
      if (obs && (h4Trend === "NEUTRAL" || h4Trend === "BEARISH")) {
        const breakEvent = toHtfBreakEvent(obs, input.candles4h);
        const sig = htfStructureEventSignature("HTF_STRUCTURE_TRANSITION_BULLISH", breakEvent);
        out.push(
          buildHtfRecord({
            symbol: input.symbol,
            structuralSnapshot: input.structuralSnapshot,
            patternId: "HTF_STRUCTURE_TRANSITION_BULLISH",
            alertLevel: "HTF_STRUCTURE_TRANSITION",
            breakEvent,
            eventSignature: sig,
            nowUtc: input.nowUtc,
          })
        );
      }
    }
  }

  if (h4Trend !== "BEARISH") {
    const priorTrans = chainHasPriorHtfTransition(bearChainRecords, false);
    if (priorTrans && detectBearishLegForming(input.structuralSnapshot)) {
      const sig = htfLegEventSignature("HTF_STRUCTURE_LEG_FORMING_BEARISH", input.structuralSnapshot);
      out.push(
        buildHtfRecord({
          symbol: input.symbol,
          structuralSnapshot: input.structuralSnapshot,
          patternId: "HTF_STRUCTURE_LEG_FORMING_BEARISH",
          alertLevel: "HTF_STRUCTURE_LEG_FORMING",
          breakEvent: null,
          eventSignature: sig,
          nowUtc: input.nowUtc,
        })
      );
    } else {
      const obs = selectCurrentBearishHtfTransitionObservation(
        observations,
        input.candles4h,
        E,
        h4Trend,
        h4Snap
      );
      if (obs && (h4Trend === "NEUTRAL" || h4Trend === "BULLISH")) {
        const breakEvent = toHtfBreakEvent(obs, input.candles4h);
        const sig = htfStructureEventSignature("HTF_STRUCTURE_TRANSITION_BEARISH", breakEvent);
        out.push(
          buildHtfRecord({
            symbol: input.symbol,
            structuralSnapshot: input.structuralSnapshot,
            patternId: "HTF_STRUCTURE_TRANSITION_BEARISH",
            alertLevel: "HTF_STRUCTURE_TRANSITION",
            breakEvent,
            eventSignature: sig,
            nowUtc: input.nowUtc,
          })
        );
      }
    }
  }

  return out;
}

export function primaryHtfStructureRecord(
  records: readonly OpportunityRecord[]
): OpportunityRecord | null {
  const htf = records.filter((r) => isHtfStructurePattern(r.patternId));
  if (htf.length === 0) {
    return null;
  }
  return htf.sort(
    (a, b) =>
      (a.alertLevel === "HTF_STRUCTURE_LEG_FORMING" ? 1 : 0) -
      (b.alertLevel === "HTF_STRUCTURE_LEG_FORMING" ? 1 : 0)
  )[htf.length - 1]!;
}

export function primaryOpportunityForDisplay(
  candidates: readonly OpportunityRecord[]
): OpportunityRecord | null {
  if (candidates.length === 0) {
    return null;
  }
  const htf = primaryHtfStructureRecord(candidates);
  if (htf) {
    return htf;
  }
  return candidates[0] ?? null;
}
