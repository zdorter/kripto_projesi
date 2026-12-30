/**
 * ASR manual reference labels (RESEARCH ONLY — not ground truth).
 */
import type {
  OpportunityRadarSymbol,
  OpportunityRadarTimeframeId,
} from "./opportunity-radar-types";

export const ASR_MANUAL_DATASET_SCHEMA_VERSION = "1.0" as const;
export const ASR_MANUAL_LABEL_KIND = "REFERENCE_LABEL" as const;

export type AsrManualLabelStatus = "REFERENCE_LABEL" | "MISSING_MANUAL_LABEL";

export type AsrLabelConfidence = "HIGH" | "MEDIUM" | "LOW";

export type AsrBoundarySourceHint =
  | "MAJOR_SWING"
  | "PAIR_ENVELOPE"
  | "ACTIVE_LEG"
  | "PROTECTED_LEVEL"
  | "RANGE_BOUNDARY"
  | "OTHER";

export interface AsrManualLabelEntry {
  schemaVersion: typeof ASR_MANUAL_DATASET_SCHEMA_VERSION;
  labelKind: typeof ASR_MANUAL_LABEL_KIND;
  symbol: OpportunityRadarSymbol;
  timeframeId: OpportunityRadarTimeframeId;
  status: AsrManualLabelStatus;
  /** ISO-8601 evaluation bar open time (closed bar at replay). */
  evaluationTimestampUtc: string | null;
  evaluationBarIndex: number | null;
  referencePrice: number | null;
  usb: number | null;
  lsb: number | null;
  usbSource: AsrBoundarySourceHint | null;
  lsbSource: AsrBoundarySourceHint | null;
  confidence: AsrLabelConfidence | null;
  notes: string;
}

export const ASR_RESEARCH_SYMBOLS = [
  "AVAXUSDT",
  "BTCUSDT",
  "ETHUSDT",
  "SOLUSDT",
] as const satisfies readonly OpportunityRadarSymbol[];

export type AsrResearchSymbol = (typeof ASR_RESEARCH_SYMBOLS)[number];

export const ASR_RESEARCH_TIMEFRAMES = ["4H", "1H", "15M", "5M"] as const satisfies readonly OpportunityRadarTimeframeId[];

function missingEntry(
  symbol: AsrResearchSymbol,
  timeframeId: OpportunityRadarTimeframeId
): AsrManualLabelEntry {
  return {
    schemaVersion: ASR_MANUAL_DATASET_SCHEMA_VERSION,
    labelKind: ASR_MANUAL_LABEL_KIND,
    symbol,
    timeframeId,
    status: "MISSING_MANUAL_LABEL",
    evaluationTimestampUtc: null,
    evaluationBarIndex: null,
    referencePrice: null,
    usb: null,
    lsb: null,
    usbSource: null,
    lsbSource: null,
    confidence: null,
    notes: "Manual USB/LSB not yet recorded for this symbol/timeframe.",
  };
}

function referenceLabel(
  symbol: AsrResearchSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  fields: Omit<
    AsrManualLabelEntry,
    "schemaVersion" | "labelKind" | "symbol" | "timeframeId" | "status"
  >
): AsrManualLabelEntry {
  return {
    schemaVersion: ASR_MANUAL_DATASET_SCHEMA_VERSION,
    labelKind: ASR_MANUAL_LABEL_KIND,
    symbol,
    timeframeId,
    status: "REFERENCE_LABEL",
    ...fields,
  };
}

function missingLabel(
  symbol: AsrResearchSymbol,
  timeframeId: OpportunityRadarTimeframeId,
  notes: string
): AsrManualLabelEntry {
  return {
    ...missingEntry(symbol, timeframeId),
    notes,
  };
}

/**
 * V1 catalog: Phase A AVAX + Phase B BTC/ETH/SOL (same drawing principle as AVAX tiers).
 * Labels are REFERENCE_LABEL only — not ground truth. Prices from structural observation at evaluation bar.
 */
export function buildAsrManualLabelCatalogV1(): AsrManualLabelEntry[] {
  const out: AsrManualLabelEntry[] = [];

  out.push(
    referenceLabel("AVAXUSDT", "4H", {
      evaluationTimestampUtc: "2026-10-31T16:00:00.000Z",
      evaluationBarIndex: null,
      referencePrice: 8.61,
      usb: 9.029,
      lsb: 8.283,
      usbSource: "MAJOR_SWING",
      lsbSource: "RANGE_BOUNDARY",
      confidence: "MEDIUM",
      notes:
        "Manual maroon dashed levels from AVAX 4H chart (~9.029 / ~8.283); wider macro envelope vs spine SH/SL at same session.",
    }),
    referenceLabel("AVAXUSDT", "1H", {
      evaluationTimestampUtc: "2026-10-31T19:00:00.000Z",
      evaluationBarIndex: null,
      referencePrice: 8.61,
      usb: 8.63,
      lsb: 8.26,
      usbSource: "PAIR_ENVELOPE",
      lsbSource: "PAIR_ENVELOPE",
      confidence: "MEDIUM",
      notes: "Manual dashed boundaries ~8.630 / ~8.260; price near upper boundary at evaluation.",
    }),
    referenceLabel("AVAXUSDT", "15M", {
      evaluationTimestampUtc: "2026-10-31T20:00:00.000Z",
      evaluationBarIndex: null,
      referencePrice: 8.61,
      usb: 8.648,
      lsb: 8.413,
      usbSource: "ACTIVE_LEG",
      lsbSource: "ACTIVE_LEG",
      confidence: "MEDIUM",
      notes: "Manual dashed boundaries ~8.648 / ~8.413 on 15M pullback/resolution view.",
    }),
    referenceLabel("AVAXUSDT", "5M", {
      evaluationTimestampUtc: "2026-10-31T20:15:00.000Z",
      evaluationBarIndex: null,
      referencePrice: 8.6,
      usb: 8.631,
      lsb: 8.531,
      usbSource: "ACTIVE_LEG",
      lsbSource: "ACTIVE_LEG",
      confidence: "MEDIUM",
      notes: "Manual dashed boundaries ~8.631 / ~8.531; micro ASR for entry-timing layer.",
    })
  );

  // Phase B — BTC (same tier logic as AVAX: 4H macro, 1H setup; LTF only if bullish leg clear)
  out.push(
    referenceLabel("BTCUSDT", "4H", {
      evaluationTimestampUtc: "2026-10-31T16:00:00.000Z",
      evaluationBarIndex: null,
      referencePrice: 77540,
      usb: 81759,
      lsb: 79468.3,
      usbSource: "MAJOR_SWING",
      lsbSource: "RANGE_BOUNDARY",
      confidence: "MEDIUM",
      notes:
        "Price INSIDE_RANGE between HL floor and prior HH-origin (high-pair from wick). USB = major structural high before latest HH extension; LSB = last HL defining macro range floor (not latest LL crash low). NEUTRAL 4H — range for observation, not confirmed BULLISH MSL.",
    }),
    referenceLabel("BTCUSDT", "1H", {
      evaluationTimestampUtc: "2026-10-31T20:00:00.000Z",
      evaluationBarIndex: null,
      referencePrice: 77521.6,
      usb: 77753.3,
      lsb: 77060,
      usbSource: "PAIR_ENVELOPE",
      lsbSource: "PAIR_ENVELOPE",
      confidence: "MEDIUM",
      notes:
        "BULLISH 1H setup band: USB at latest HH (wick extreme); LSB at prior HL (low-pair from) below spine SL — mirrors AVAX 1H deeper floor vs spine. Price LOWER_STRUCTURE_REGION / mid-band.",
    }),
    missingLabel(
      "BTCUSDT",
      "15M",
      "No sufficiently clear active bullish structural range — NEUTRAL trend, BELOW_STRUCTURE_RANGE vs spine; price below micro SH/SL band."
    ),
    missingLabel(
      "BTCUSDT",
      "5M",
      "No sufficiently clear active bullish structural range — BEARISH MSL trend at evaluation; bearish active leg dominates."
    )
  );

  out.push(
    referenceLabel("ETHUSDT", "4H", {
      evaluationTimestampUtc: "2026-10-31T16:00:00.000Z",
      evaluationBarIndex: null,
      referencePrice: 2252.85,
      usb: 2378.69,
      lsb: 2292.2,
      usbSource: "MAJOR_SWING",
      lsbSource: "RANGE_BOUNDARY",
      confidence: "MEDIUM",
      notes:
        "NEUTRAL 4H macro ASR: USB = extended LH pair origin (major high before down leg); LSB = LL pair origin wick. Price INSIDE_RANGE / UPPER_STRUCTURE_REGION vs spine.",
    }),
    referenceLabel("ETHUSDT", "1H", {
      evaluationTimestampUtc: "2026-10-31T20:00:00.000Z",
      evaluationBarIndex: null,
      referencePrice: 2252.44,
      usb: 2257.6,
      lsb: 2236.85,
      usbSource: "PAIR_ENVELOPE",
      lsbSource: "PAIR_ENVELOPE",
      confidence: "MEDIUM",
      notes:
        "BULLISH 1H: USB latest HH wick; LSB HL origin (low-pair from) under spine SL — AVAX-style setup envelope. Price UPPER_STRUCTURE_REGION.",
    }),
    referenceLabel("ETHUSDT", "15M", {
      evaluationTimestampUtc: "2026-10-31T21:00:00.000Z",
      evaluationBarIndex: null,
      referencePrice: 2251.37,
      usb: 2257.6,
      lsb: 2242.81,
      usbSource: "ACTIVE_LEG",
      lsbSource: "ACTIVE_LEG",
      confidence: "MEDIUM",
      notes:
        "NEUTRAL 15M resolution band: USB prior 1H HH transfer; LSB last LL/HL origin — active leg envelope for pullback view (not full HTF bullish permission). Price LOWER_STRUCTURE_REGION.",
    }),
    referenceLabel("ETHUSDT", "5M", {
      evaluationTimestampUtc: "2026-10-31T21:10:00.000Z",
      evaluationBarIndex: null,
      referencePrice: 2251.37,
      usb: 2255.16,
      lsb: 2250.26,
      usbSource: "ACTIVE_LEG",
      lsbSource: "ACTIVE_LEG",
      confidence: "LOW",
      notes:
        "NEUTRAL 5M micro ASR: envelope of latest alternating swings (LH/LL leg); LOCAL/MICRO significance — timing layer only. Same AVAX 5M tier intent; label uncertainty HIGH→LOW confidence.",
    })
  );

  out.push(
    referenceLabel("SOLUSDT", "4H", {
      evaluationTimestampUtc: "2026-10-31T16:00:00.000Z",
      evaluationBarIndex: null,
      referencePrice: 95.78,
      usb: 103.16,
      lsb: 92.25,
      usbSource: "MAJOR_SWING",
      lsbSource: "RANGE_BOUNDARY",
      confidence: "MEDIUM",
      notes:
        "NEUTRAL 4H macro: USB = extended LH pair origin (major HH/LH zone); LSB = prior LL wick low (92.25) as macro floor — wider than spine HL 95.15. Price INSIDE_RANGE.",
    }),
    referenceLabel("SOLUSDT", "1H", {
      evaluationTimestampUtc: "2026-10-31T20:00:00.000Z",
      evaluationBarIndex: null,
      referencePrice: 95.63,
      usb: 96.38,
      lsb: 95.15,
      usbSource: "PAIR_ENVELOPE",
      lsbSource: "PAIR_ENVELOPE",
      confidence: "LOW",
      notes:
        "NEUTRAL 1H (not BULLISH MSL): setup-style envelope only — USB LH pair origin; LSB HL spine. Applied AVAX 1H tier for comparability; bullish active story weak — confidence LOW.",
    }),
    missingLabel(
      "SOLUSDT",
      "15M",
      "No sufficiently clear active bullish structural range — BELOW_STRUCTURE_RANGE; NEUTRAL trend."
    ),
    missingLabel(
      "SOLUSDT",
      "5M",
      "No sufficiently clear active bullish structural range — BEARISH MSL at evaluation."
    )
  );

  return out;
}

export function assertValidReferenceLabel(entry: AsrManualLabelEntry): boolean {
  if (entry.status === "MISSING_MANUAL_LABEL") {
    return entry.usb === null && entry.lsb === null;
  }
  if (entry.usb == null || entry.lsb == null) {
    return false;
  }
  return entry.usb > entry.lsb;
}

export function buildFullAsrManualLabelCatalogForExport(
  catalog: AsrManualLabelEntry[]
): { entries: AsrManualLabelEntry[]; validReferenceCount: number } {
  let validReferenceCount = 0;
  for (const e of catalog) {
    if (e.status === "REFERENCE_LABEL" && assertValidReferenceLabel(e)) {
      validReferenceCount++;
    }
  }
  return { entries: catalog, validReferenceCount };
}
