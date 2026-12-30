/**
 * Active Structural Range (ASR) — read-only research definitions.
 * Manual USB/LSB boundaries (e.g. maroon dashed lines) formalized for study;
 * NOT wired to production MSL, Opportunity Radar, or UI.
 */
import type { OpportunityRadarTimeframeId } from "./opportunity-radar-types";

/** Upper Structural Boundary — active bullish structure ceiling under review. */
export type AsrUpperBoundary = {
  kind: "USB";
  price: number;
  /** Manual label time/bar if captured in a future dataset. */
  source: "MANUAL_DISCRETIONARY" | "RESEARCH_PROXY";
  timeframeId: OpportunityRadarTimeframeId;
  note?: string;
};

/** Lower Structural Boundary — active bullish structure floor / invalidation zone. */
export type AsrLowerBoundary = {
  kind: "LSB";
  price: number;
  source: "MANUAL_DISCRETIONARY" | "RESEARCH_PROXY";
  timeframeId: OpportunityRadarTimeframeId;
  note?: string;
};

export interface ActiveStructuralRange {
  timeframeId: OpportunityRadarTimeframeId;
  usb: AsrUpperBoundary;
  lsb: AsrLowerBoundary;
  /** Evaluation bar index when range was marked (optional for manual logs). */
  evaluationBarIndex?: number;
}

/** MSL / market-structure concepts ASR may relate to (research vocabulary). */
export type MslConceptId =
  | "SWING_HIGH_LOW"
  | "HH_HL_LH_LL"
  | "BOS"
  | "CHoCH"
  | "PROTECTED_HIGH_LOW"
  | "DEALING_RANGE"
  | "RANGE_HIGH_LOW"
  | "MSL_SPINE_SH_SL";

export type AsrConceptRelation =
  | "SAME_LEVEL_POSSIBLE"
  | "PARENT_ENVELOPE"
  | "CHILD_SUBSET"
  | "TRIGGER_REFERENCE"
  | "DIVERGENT_SEMANTICS"
  | "NOT_IN_REPO"
  | "DISCRETIONARY_OVERLAY";

export interface AsrConceptRelationRow {
  concept: MslConceptId;
  relation: AsrConceptRelation;
  summary: string;
  repoAnchor: string | null;
}

/**
 * Static research map: how ASR (manual active boundaries) relates to MSL-family concepts.
 * Does not compute levels — documents intended relationships for algorithm design later.
 */
export function asrConceptRelationMatrix(): readonly AsrConceptRelationRow[] {
  return [
    {
      concept: "MSL_SPINE_SH_SL",
      relation: "SAME_LEVEL_POSSIBLE",
      summary:
        "USB/LSB may coincide with latest external spine SH/SL when the active leg equals the MSL-9F spine band (common on LTF).",
      repoAnchor: "opportunity-radar-location.ts · describeLocationForSnapshot",
    },
    {
      concept: "SWING_HIGH_LOW",
      relation: "PARENT_ENVELOPE",
      summary:
        "ASR often spans two or more confirmed swings (e.g. prior HH + recent HL), not only the latest swing pivot.",
      repoAnchor: "market-structure-snapshot.ts · confirmedSwings / zigzag.externalStructure",
    },
    {
      concept: "HH_HL_LH_LL",
      relation: "PARENT_ENVELOPE",
      summary:
        "USB frequently aligns with the 'from' side of the latest HIGH pair or last major HH; LSB with HL/LL floor of the active leg — labels inform which swings bound the range.",
      repoAnchor: "market-structure-types · structurePairs",
    },
    {
      concept: "BOS",
      relation: "TRIGGER_REFERENCE",
      summary:
        "Close above USB is a discretionary bullish confirmation hypothesis; MSL BOS uses registered swing/protected reference prices, not ASR unless explicitly mapped.",
      repoAnchor: "market-structure-break.ts · break registry + BOS continuation rule",
    },
    {
      concept: "CHoCH",
      relation: "TRIGGER_REFERENCE",
      summary:
        "Break of LSB downward parallels bearish CHoCH-style narrative but CHoCH in MSL is trend-dependent classification on swing breaks, not ASR invalidation.",
      repoAnchor: "market-structure-break.ts · CHoCH classification",
    },
    {
      concept: "PROTECTED_HIGH_LOW",
      relation: "SAME_LEVEL_POSSIBLE",
      summary:
        "When a single protected candidate exists (C3/C5/C6), USB/LSB may match protected high/low — but protected is trend-gated and often empty/ambiguous.",
      repoAnchor: "market-structure-protected.ts · buildMarketStructureProtectedContext",
    },
    {
      concept: "RANGE_HIGH_LOW",
      relation: "CHILD_SUBSET",
      summary:
        "OR location already uses spine SH/SL as rangeHigh/rangeLow for UPPER/LOWER_STRUCTURE_REGION — a narrow automatic 'structure range'.",
      repoAnchor: "opportunity-radar-location.ts · classifyPriceInRange",
    },
    {
      concept: "DEALING_RANGE",
      relation: "NOT_IN_REPO",
      summary:
        "ICT-style dealing range (premium/discount of HTF range) is not implemented; ASR is the closest discretionary analogue for 'where is price trading inside the active leg'.",
      repoAnchor: null,
    },
  ] as const;
}

export type AsrAlgorithmizationReadiness =
  | "NOT_READY"
  | "PARTIAL_PROXY_CANDIDATES"
  | "READY_FOR_LABELED_REPLAY";

export interface AsrResearchStatus {
  defined: boolean;
  inProduction: false;
  algorithmization: AsrAlgorithmizationReadiness;
  blockers: readonly string[];
}

/** Current research posture — no production ASR engine. */
export function asrResearchStatus(): AsrResearchStatus {
  return {
    defined: true,
    inProduction: false,
    algorithmization: "PARTIAL_PROXY_CANDIDATES",
    blockers: [
      "No labeled manual USB/LSB dataset across symbols/timeframes.",
      "Manual rules vary by HTF context (4H envelope vs 5M micro range).",
      "Must not conflate ASR with SH/SL without explicit mapping per TF.",
      "Dealing range / premium-discount not in repo — ASR rules need separate spec.",
    ],
  };
}

/** Research-only proxy families to test against manual labels (not production picks). */
export const ASR_PROXY_CANDIDATE_FAMILIES = [
  "SPINE_SH_SL",
  "LATEST_HIGH_LOW_PAIR_ENVELOPE",
  "PROTECTED_SINGLE_REFERENCE",
  "ACTIVE_LEG_OBSERVED_EXTREMES",
  "PRIOR_MAJOR_SWING_PLUS_RECENT_COUNTER_SWING",
] as const;

export type AsrProxyCandidateFamily = (typeof ASR_PROXY_CANDIDATE_FAMILIES)[number];

export function isValidAsrRange(range: ActiveStructuralRange): boolean {
  return range.usb.price > range.lsb.price && range.usb.timeframeId === range.lsb.timeframeId;
}
