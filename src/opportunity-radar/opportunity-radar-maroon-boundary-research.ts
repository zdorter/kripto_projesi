/**
 * Read-only research: TradingView maroon dashed horizontal levels vs MSL SH/SL.
 * No production wiring. Does not alter MSL, OR charts, or opportunity detection.
 */
import type { OpportunityRadarTimeframeId } from "./opportunity-radar-types";

/** User screenshot estimates (AVAXUSDT) — visual evidence only, not algorithm ground truth. */
export const TV_MAROON_DASHED_ESTIMATES_AVAX: Record<
  OpportunityRadarTimeframeId,
  { upper: number; lower: number }
> = {
  "4H": { upper: 9.029, lower: 8.283 },
  "1H": { upper: 8.63, lower: 8.26 },
  "15M": { upper: 8.648, lower: 8.413 },
  "5M": { upper: 8.631, lower: 8.531 },
};

export interface MaroonBoundaryProbeRow {
  timeframeId: OpportunityRadarTimeframeId;
  evaluationClose: number;
  opportunityRadar: {
    referenceSh: number | null;
    referenceSl: number | null;
  };
  mslSnapshotAtE: {
    spineHighPrice: number | null;
    spineLowPrice: number | null;
    protectedHighPrices: readonly number[];
    protectedLowPrices: readonly number[];
    latestHighPair: { fromPrice: number; toPrice: number; structure: string } | null;
    latestLowPair: { fromPrice: number; toPrice: number; structure: string } | null;
  };
  tvMaroonEstimate: { upper: number; lower: number };
}

export type MaroonTvMatchKind =
  | "MATCHES_OR_SH_SL"
  | "MATCHES_PAIR_EXTREME"
  | "PARTIAL_MATCH"
  | "NO_CLEAR_REPO_MATCH";

const TIGHT_ABS = 0.02;
const LOOSE_ABS = 0.15;

function near(a: number | null | undefined, b: number): boolean {
  return a != null && Math.abs(a - b) <= TIGHT_ABS;
}

function looseNear(a: number | null | undefined, b: number): boolean {
  return a != null && Math.abs(a - b) <= LOOSE_ABS;
}

/** Classify how TV maroon estimates relate to repo levels for one timeframe (descriptive). */
export function classifyTvMaroonVsRepo(row: MaroonBoundaryProbeRow): {
  upperMatch: MaroonTvMatchKind;
  lowerMatch: MaroonTvMatchKind;
  notes: string[];
} {
  const notes: string[] = [];
  const { referenceSh, referenceSl } = row.opportunityRadar;
  const { tvMaroonEstimate: tv } = row;
  const hp = row.mslSnapshotAtE.latestHighPair;
  const lp = row.mslSnapshotAtE.latestLowPair;
  const ph0 = row.mslSnapshotAtE.protectedHighPrices[0] ?? null;
  const pl0 = row.mslSnapshotAtE.protectedLowPrices[0] ?? null;

  let upperMatch: MaroonTvMatchKind = "NO_CLEAR_REPO_MATCH";
  if (near(referenceSh, tv.upper) || near(row.mslSnapshotAtE.spineHighPrice, tv.upper)) {
    upperMatch = "MATCHES_OR_SH_SL";
    notes.push("TV upper ≈ Opportunity Radar referenceSh / latest spine high.");
  } else if (
    hp &&
    (near(hp.fromPrice, tv.upper) || near(hp.toPrice, tv.upper))
  ) {
    upperMatch = "MATCHES_PAIR_EXTREME";
    notes.push("TV upper ≈ latest HIGH pair from/to price, not necessarily latest spine SH.");
  } else if (ph0 != null && near(ph0, tv.upper)) {
    upperMatch = "MATCHES_PAIR_EXTREME";
    notes.push("TV upper ≈ first protected high candidate.");
  } else if (looseNear(referenceSh, tv.upper)) {
    upperMatch = "PARTIAL_MATCH";
    notes.push("TV upper loosely near SH but outside tight tolerance.");
  }

  let lowerMatch: MaroonTvMatchKind = "NO_CLEAR_REPO_MATCH";
  if (near(referenceSl, tv.lower) || near(row.mslSnapshotAtE.spineLowPrice, tv.lower)) {
    lowerMatch = "MATCHES_OR_SH_SL";
    notes.push("TV lower ≈ Opportunity Radar referenceSl / latest spine low.");
  } else if (
    lp &&
    (near(lp.fromPrice, tv.lower) || near(lp.toPrice, tv.lower))
  ) {
    lowerMatch = "MATCHES_PAIR_EXTREME";
    notes.push("TV lower ≈ latest LOW pair from/to price.");
  } else if (pl0 != null && near(pl0, tv.lower)) {
    lowerMatch = "MATCHES_PAIR_EXTREME";
    notes.push("TV lower ≈ first protected low candidate.");
  } else if (looseNear(referenceSl, tv.lower)) {
    lowerMatch = "PARTIAL_MATCH";
    notes.push("TV lower loosely near SL but outside tight tolerance.");
  }

  if (upperMatch === "NO_CLEAR_REPO_MATCH") {
    notes.push("TV upper does not match SH, pair, or protected high in tight band.");
  }
  if (lowerMatch === "NO_CLEAR_REPO_MATCH") {
    notes.push("TV lower does not match SL, pair, or protected low in tight band.");
  }

  return { upperMatch, lowerMatch, notes };
}

export type MaroonBoundaryResearchRecommendation =
  | "KEEP_SH_SL_ONLY"
  | "KEEP_SH_SL_ADD_STRUCTURAL_BOUNDARIES"
  | "REPLACE_SH_SL_FOR_LONG"
  | "INSUFFICIENT_EVIDENCE_RESEARCH_MORE";

export interface MaroonBoundaryResearchVerdict {
  originInRepo: "NOT_FOUND" | "PARTIAL_MSL_CONCEPTS_ONLY";
  recommendation: MaroonBoundaryResearchRecommendation;
  confidence: "HIGH" | "MEDIUM" | "LOW";
  summary: string;
}

export function buildMaroonBoundaryResearchVerdict(
  rows: readonly MaroonBoundaryProbeRow[]
): MaroonBoundaryResearchVerdict {
  const classifications = rows.map((r) => ({
    tf: r.timeframeId,
    ...classifyTvMaroonVsRepo(r),
  }));

  const allShSl =
    classifications.every(
      (c) => c.upperMatch === "MATCHES_OR_SH_SL" && c.lowerMatch === "MATCHES_OR_SH_SL"
    );
  const anyPairExtreme = classifications.some(
    (c) =>
      c.upperMatch === "MATCHES_PAIR_EXTREME" || c.lowerMatch === "MATCHES_PAIR_EXTREME"
  );
  const anyNoMatch = classifications.some(
    (c) =>
      c.upperMatch === "NO_CLEAR_REPO_MATCH" || c.lowerMatch === "NO_CLEAR_REPO_MATCH"
  );

  if (allShSl) {
    return {
      originInRepo: "PARTIAL_MSL_CONCEPTS_ONLY",
      recommendation: "KEEP_SH_SL_ONLY",
      confidence: "MEDIUM",
      summary:
        "TV maroon estimates align with MSL-9F spine SH/SL at evaluation; likely same semantics, different chart styling (external TV).",
    };
  }

  if (anyNoMatch || anyPairExtreme) {
    return {
      originInRepo: "NOT_FOUND",
      recommendation: "INSUFFICIENT_EVIDENCE_RESEARCH_MORE",
      confidence: "LOW",
      summary:
        "Maroon dashed levels are not defined or rendered in this repository; live AVAX probe shows mixed fit vs SH/SL (some TFs close, 4H upper fits prior pair high better). Identify TradingView Pine/source before adding a boundary concept.",
    };
  }

  return {
    originInRepo: "PARTIAL_MSL_CONCEPTS_ONLY",
    recommendation: "KEEP_SH_SL_ADD_STRUCTURAL_BOUNDARIES",
    confidence: "MEDIUM",
    summary:
      "Partial overlap with SH/SL; MSL protected high/low and pair extremes exist separately and may map to a boundary envelope after formal definition.",
  };
}
