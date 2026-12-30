# OR Structural Support / Resistance — Phase 7 Bug Fix V1

Research-only corrective pass. Production Opportunity Radar unchanged.

## Executive Summary

- All **8 HIGH** and **1 CRITICAL** audit issues addressed in `opportunity-radar-structural-level-research.ts` (schema **SSR_RESEARCH_V1_1**).
- **Swing generation:** identity is **`side|origin_<index>`** per causal confirmation — removed global price-bucket `seen` suppression (**P7-AUD-001**).
- **Touches:** **CONSECUTIVE_WICK_VISIT_V1** — one visit per maximal consecutive wick-touch run (**P7-AUD-003**).
- **ATR:** geometry uses **formation ATR**; MFE uses **touch-bar ATR** (**P7-AUD-002**).
- **`breakRate` / `flipRate`:** now **0–1 fractions** of candidates broken/flipped (close-break semantics); old ~47 metric was **NOT_COMPARABLE** (**P7-AUD-004**).
- **D1:** `bestExplanation=SSR` (6 wick visits, IoU demand ~0.02). **D2:** `CONFLUENCE` (IoU ~0.83, not SSR-preferred) (**P7-AUD-006**).
- **S/D confluence:** **active** vs **non-active** lifecycle buckets; headline **activeSdConfluenceRate ≈ 27%** vs old ~86% geographic overlap (**P7-AUD-007**).
- Recomputed BTC 4H: **raw 63→70**, **dedup 22→26**; visit-normalized touch rate **24.2→5.9** per candidate.
- **SSR vs S/D:** **PARTIALLY_SUPPORTED** — SSR-only share exists; much overlap with active S/D at eval.
- **`productionImplementationAllowed: false`** (unchanged gate).

## 1. Bug Audit Baseline

Source: `docs/OR_STRUCTURAL_SUPPORT_RESISTANCE_PHASE7_BUG_AUDIT_V1.md`, `out/or-structural-support-resistance-phase7-bug-audit.json`.

## 2. CRITICAL Fix

| ID | Root cause | Fix | Test |
|----|------------|-----|------|
| P7-AUD-001 | Global `side\|priceBucket` set dropped later swings | Emit once per `side\|origin_<index>` at confirmation bar | `opportunity-radar-structural-level-research-bugfix.test.ts` (legacy key collision + origin uniqueness) |

## 3. HIGH Fixes

| ID | Fix | Test |
|----|-----|------|
| P7-AUD-002 | MFE normalized with `atrAt(touchBar)` | ATR ratio test |
| P7-AUD-003 | Visit clustering for wick/close/body counts | Consecutive bars + leave/return |
| P7-AUD-004 | `broken`/`flip` booleans; breakRate = fraction broken | Broken flag test |
| P7-AUD-005 | `repeatedReactionEvidence` uses reactionCount ≥2/≥3 | Via report builder |
| P7-AUD-006 | `classifyManualBandExplanation`; D2 → CONFLUENCE when SD+SSR | D2 classification test |
| P7-AUD-007 | `classifySdConfluenceForSsr` + symbol/TF/lifecycle | Confluence test |
| P7-AUD-008 | Geometry compare uses median MFE; CLOSE_CLUSTER at swing | compareGeometryModelsOnSeries |
| P7-AUD-009 | `buildComparisonTable({deduped, metrics, d1})` empirical rows | Report builder |

## 4. MEDIUM Fixes

| ID | Status |
|----|--------|
| P7-AUD-010 | **FIXED_BUG** — futureRelevance only counts visits with full forward window |
| P7-AUD-011 | **FIXED_BUG** — `meaningfulSdOverlap` (IoU ≥ 0.1) replaces misleading boolean |
| P7-AUD-012 | **FIXED_BUG** — single `flipped` boolean per candidate |
| P7-AUD-013 | **FIXED_BUG** — dedup uses formation ATR + symbol/TF |
| P7-AUD-014 | **FIXED_BUG** — partial forward windows excluded from reaction counts |
| P7-AUD-015 | **FIXED_BUG** — `strongReactionVisitCount` (1.0/12 only) |
| P7-AUD-016 | **RESEARCH_LIMITATION** — BOS/REACTION_CLUSTER sources still not emitted |

## 5. LOW Fixes

| ID | Status |
|----|--------|
| P7-AUD-017 | **FIXED_BUG** — removed unused combined interval in assessD1D2 |
| P7-AUD-018 | **RESEARCH_LIMITATION** — touch variants still counted as separate visit streams (by design) |
| P7-AUD-019 | **RESEARCH_LIMITATION** — eval ATR ~1206 vs Phase 6 doc ~924 (same formula, different label) |

## 6. Test Coverage Improvements

Added `opportunity-radar-structural-level-research-bugfix.test.ts` (8 tests). Combined with existing suite: **21** research tests. Audit gaps addressed: seen bucket, ATR timing, visits, break semantics, D2 labeling, confluence filters, dedup isolation.

## 7. Lookahead Verification

Unchanged causal gates: `candles.slice(0,E+1)`, `formedAtBar === E`, touches after `formedAtBar+1`, MFE from `touchBar+1`. Explicit test: `compute metrics causal touches only after formedAtBar`.

## 8. Before / After Metrics

| Metric | Original | Bug-fixed | Delta |
|---|---:|---:|---:|
| Raw candidates | 63 | 70 | +7 |
| Deduplicated | 22 | 26 | +4 |
| Support / Resistance | N/R | 12 / 14 | — |
| Touch rate | 24.18 (per candle) | 5.88 (per visit) | NOT_COMPARABLE (definition) |
| Reaction rate @0.5 | 0.872 | 0.863 | −0.009 |
| Median reaction ATR | 1.92 | 2.75 | +0.83 |
| P75 reaction ATR | 2.76 | 3.76 | +1.00 |
| P90 reaction ATR | 3.49 | 5.45 | +1.96 |
| Break rate | ~47 (bars/cand) | 0.808 (fraction) | NOT_COMPARABLE |
| Flip rate | ~10.6 (events/cand) | 0.731 (fraction) | NOT_COMPARABLE |
| Median touches | 20 | 5 visits | −15 |
| S/D confluence (any) | 0.864 | 0.846 | −0.017 |
| Active S/D confluence | N/R | 0.269 | — |
| T+3 … T+24 | 18.2 … 22.7 | 5.2 … 4.8 | −12 … −18 (visit + full-window) |

Machine-readable: `out/or-structural-support-resistance-phase7-bug-fix.json`

## 9. D1 Re-evaluation

| Field | Value |
|-------|-------|
| SSR | YES (MEDIUM) |
| S/D | NO |
| bestExplanation | **SSR** |
| 6 wick visits, 4 reactions ≥0.5/12 (full window), IoU demand ~0.02 |

## 10. D2 Re-evaluation

| Field | Value |
|-------|-------|
| SSR | YES (price reacts; 6 visits) |
| S/D | YES (IoU ~0.83 IMPULSE demand) |
| bestExplanation | **CONFLUENCE** (not SSR-preferred) |

## 11. D1/D2 Relationship

**ONE_SSR_PLUS_ONE_SD** (D1 SSR-primary, D2 SD+SSR confluence).

## 12. SSR vs S/D Re-evaluation

**PARTIALLY_SUPPORTED** — independent SSR-only candidates exist (~15%+), but active S/D overlap is material; D1 supports separate SSR semantics for the lower band; D2 does not justify SSR-over-S/D labeling.

## 13. Remaining Limitations

- **P7-RL-001:** 299×4H window; no pre-2026-09-16 history.
- BOS / reaction-cluster candidate families not implemented.
- `futureRelevance` remains mean in-sample reactions per candidate (descriptive, not predictive).

## 14. Production Recommendation

Keep **`productionImplementationAllowed: false`**. Next step: optional **Phase 7 Bug Fix Review** then separate SSR design phase (Option B) if gate criteria are re-evaluated on bug-fixed metrics.
