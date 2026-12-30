/**
 * Phase 7 SSR research methodology (bug-fix pass) — documented rules only.
 */
export const SSR_TOUCH_VISIT_RULE = {
  id: "CONSECUTIVE_WICK_VISIT_V1",
  summary:
    "A wick touch visit is a maximal run of consecutive bars where TOUCH_WICK is true. Each visit counts once; reactions/MFE use the first bar of the visit.",
} as const;

export const SSR_ATR_USAGE = {
  candidateGeometry: "ATR at swing confirmation bar (formedAtBar)",
  mfeNormalization: "ATR at the visit representative bar (first bar of wick visit)",
  dedupeMergeDistance: "0.35 × formation ATR of the kept candidate",
} as const;

export const SSR_BREAK_DEFINITION = {
  support: "Close strictly below range.lower (wick-only violations are not breaks)",
  resistance: "Close strictly above range.upper",
  breakRate:
    "Fraction of candidates with at least one close break after formation, among candidates with full break-evaluation eligibility",
} as const;
