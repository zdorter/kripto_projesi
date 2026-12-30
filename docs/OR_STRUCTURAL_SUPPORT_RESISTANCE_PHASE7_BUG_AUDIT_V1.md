# OR Structural Support / Resistance — Phase 7 Bug Audit V1

Read-only audit. No production or Phase 7 research code was modified.

## Executive Summary

- Full regression **3594/3594 PASS** and Phase 7 tests **13/13 PASS** do **not** establish semantic correctness; this audit found **1 CRITICAL** and **8 HIGH** research-logic issues.
- **Lookahead on candidate creation / swing confirmation:** **no leakage confirmed** (causal MSL slice + `formedAtBar === E` gate).
- **CRITICAL:** global price-bucket `seen` set suppresses later valid swings at similar prices (`P7-AUD-001`), distorting candidate counts and downstream metrics.
- **HIGH:** reaction MFE uses **eval-bar ATR for all historical touches** (`P7-AUD-002`); touches are **per-candle not per-visit** (`P7-AUD-003`); **breakRate ≈47** is mean break-**bars** per candidate, not break probability (`P7-AUD-004`).
- **D1:** band shows **15 wick touches / 14 reactions (0.5/12)** within the truncated window — **PARTIALLY VALID**; nearest swing sits at **upper D1 (~76444)**, not a dedicated 75.7K origin (`P7-RL-002`).
- **D2:** high IMPULSE demand IoU (**~0.83**) but still labeled **betterExplainedAsStructuralThanSd=SUPPORTED** — semantic bug (`P7-AUD-006`); conclusion **UNCERTAIN** for SSR-vs-S/D labeling.
- **S/D confluence ~86%** is overlap-only (no lifecycle/visibility) — **overstated** (`P7-AUD-007`).
- **Production contamination:** **NONE** — Phase 7 module imported only by its test and script.
- **Phase 7 overall conclusions:** **PARTIALLY VALID** — directional story (SSR distinct from S/D) is plausible, but quantitative metrics and several report labels are unreliable until bugs are fixed.
- **Next action:** separate **Phase 7 Bug Fix** pass (not this audit).

## 1. Scope

Audit Phase 7 Structural Support / Resistance **research implementation** (logic, semantics, statistics, validation). No fixes, no production changes.

## 2. Files Audited

| Role | Path |
|------|------|
| Implementation | `src/opportunity-radar/opportunity-radar-structural-level-research.ts` |
| Tests | `src/opportunity-radar/__tests__/opportunity-radar-structural-level-research.test.ts` |
| Runner | `scripts/or-structural-level-research.ts` |
| Output | `out/or-structural-support-resistance-research.json` |
| Doc | `docs/OR_STRUCTURAL_SUPPORT_RESISTANCE_RESEARCH_V1.md` |
| Reference | Phase 6A/6B/6C audit modules, `opportunity-radar-supply-demand-detector.ts` |
| Production OR | Verified no imports of Phase 7 module from app/evaluator/chart paths |

Machine-readable findings: `out/or-structural-support-resistance-phase7-bug-audit.json`

## 3. Logic Audit

- Primary pipeline: causal swing confirmation → `BAND_ATR` geometry → dedup → touch/reaction metrics → report aggregates.
- Auxiliary: manual D1/D2 bands, geometry model comparison, prior-S/D zone count (not merged into primary candidate set).
- **Not implemented** despite types/comments: `BOS_LEVEL`, `REACTION_CLUSTER` emission; `CLOSE_CLUSTER` geometry in swing path.

## 4. Lookahead Audit

| Stage | Verdict | Notes |
|-------|---------|-------|
| Candidate creation | **OK** | `candles.slice(0, E+1)`, emit only when `formedAtBar === E` |
| Swing confirmation | **OK** | Uses MSL `confirmedSwings` at bar E |
| Reaction used to create/filter candidates | **OK** | Reactions only in `computeCandidateMetrics` after formation |
| Outcome measurement | **OK (by design)** | MFE uses bars after touch index |

## 5. Indexing Audit

- Touch loop: `formedAtBar + 1 … evalBar` — origin bar excluded for candidates (**OK**).
- MFE loop: `touchBar + 1 … min(touchBar + forwardBars, end)` — touch bar excluded (**OK**).
- Manual D1/D2: `0 … evalBar` — includes full sample including pre-formation history (**intentional for manual band study**; see B19).
- **Issue:** partial windows at series end not flagged (`P7-AUD-014`).

## 6. Candidate / Dedup Audit

- **CRITICAL `P7-AUD-001`:** `seen` Set keyed by `side|round(mid/(0.25*ATR))` never resets across E; later swings at similar prices are dropped permanently.
- **Dedup `P7-AUD-013`:** merges same-side candidates within `0.35 * evalAtr` by midpoint; first-formed kept; can merge legitimately distinct levels and uses one global eval ATR.
- Side isolation: support/resistance not merged (**OK**).

## 7. Reaction / Touch Audit

- Touch variants implemented correctly at candle level (`TOUCH_WICK` / `TOUCH_CLOSE` / `TOUCH_BODY`).
- **HIGH `P7-AUD-003`:** no visit clustering — N consecutive candles ⇒ N touches/reactions.
- **HIGH `P7-AUD-002`:** single `evalAtr` for all MFE normalization.
- **HIGH `P7-AUD-005`:** `repeatedReactionEvidence` keyed on touch count, not reaction count.
- Direction: support MFE uses touch **low** vs forward **highs** (**OK**); resistance uses touch **high** vs forward **lows** (**OK**).

## 8. Lifecycle / Break / Flip Audit

- Break: **close** beyond boundary (not wick-only) — internally consistent, differs from S/D wick-vs-close nuance (documented, not auto-wrong).
- **HIGH `P7-AUD-004`:** each break **bar** increments `breakCount`; `breakRate` in JSON is **not** a 0–1 probability.
- **MEDIUM `P7-AUD-012`:** flips can increment multiple times; heuristic only.

## 9. D1 Audit

Independent check against `75.7–76.5K` (hypothesis, not ground truth):

| Question | Finding |
|----------|---------|
| Structural level in area? | **Partial** — overlapping swing **BAND_ATR** support exists; nearest swing **76444** (upper band) |
| Reactions / touches | **15** wick touches, **14** reactions ≥0.5 ATR / 12 bars (within 299-bar window) |
| Magnitude | Median MFE **~4.57 ATR** (eval-bar normalized — see ATR bug) |
| Swing / close cluster | **7** closes inside band |
| After first touch | **13** subsequent wick touches with ≥0.5 reaction |
| Overlap IMPULSE demand | IoU **~0.02** with `origin_289`; field `overlapsOrigin290=true` is misleading (`P7-AUD-011`) |
| Better as SSR than S/D? | **Partially supported** for **low** S/D overlap; heuristic forces SUPPORTED when IoU<0.1 |

**Verdict: PARTIALLY VALID** — activity in the band is real in-sample; “structural level at D1 origin” is **not** proven as a single swing origin at 75.7K.

## 10. D2 Audit

- **34** wick touches, strong IMPULSE demand overlap (**IoU ~0.83**, same `origin_289` as Phase 6 `origin_290` lineage).
- Phase 7 still sets **`betterExplainedAsStructuralThanSd: SUPPORTED`** (`P7-AUD-006`) — conflates “price reacted here” with “SSR label preferred over S/D”.
- **`LEVEL_PLUS_SD`** relationship remains **directionally** aligned with Phase 6C, but D2 SSR labeling is **not** independently justified.

**Verdict: UNCERTAIN** (overlap with S/D dominates; SSR duplicate risk).

## 11. S/D Confluence Audit

- Overlap: interval intersection + type pairing (support↔demand, resistance↔supply).
- **No** lifecycle, visibility, BOS, or broken-state filter (`P7-AUD-007`).
- **86%** confluence rate likely **geographic**, not semantic “SSR+S/D agreement”.
- Confluence **lift** negative in JSON — descriptive only; cohorts biased by ATR/touch bugs.

## 12. Historical Data Sufficiency

- Window: **299 × 4H**, **2026-09-16 → 2026-11-05** (`P7-RL-001`).
- Claims cannot extend to **pre-window** history (Oct-16 user origin at 81–83K vs manual D1 band is **Phase 6B**, not re-proven here).
- Classify absent older history as **INSUFFICIENT_HISTORY**, not “no level”.

## 13. Forward Validation Audit

- **`futureRelevance.T+k`** = mean in-sample `reactionCount` (0.5 ATR, window k) per candidate — **not** forward validation from eval time (`P7-AUD-010`).
- Label **`forwardValidation: SUPPORTED`** inherits inflated touch/reaction metrics.

## 14. Statistical Audit

| Metric | Numerator | Denominator | Issue |
|--------|-----------|-------------|-------|
| `touchRate` | sum wick touches | #candidates | Per-candle inflation |
| `reactionRate05` | reactions 0.5/12 | sum wick touches | Same |
| `breakRate` | sum break **bars** | #candidates | Misnamed (~47) |
| `flipRate` | sum flip events | #candidates | Multi-flip |
| `sdConfluenceRate` | confluence candidates | #candidates | No SD state filter |
| `futureRelevance` | mean reaction counts | #candidates | Not predictive forward test |

## 15. Test Coverage Audit

| Area | Coverage |
|------|----------|
| Lookahead (formedAtBar) | **PARTIAL** — bar ordering only |
| Swing confirmation timing | **PARTIAL** |
| Reaction indexing | **PARTIAL** — one MFE smoke test |
| Dedup | **GOOD** — single merge case |
| Repeated touches / visits | **MISSING** |
| Forward validation semantics | **MISSING** |
| D1/D2 live JSON | **MISSING** |
| breakRate semantics | **MISSING** |
| global `seen` bucket | **MISSING** |
| ATR-at-touch | **MISSING** |
| Insufficient history | **MISSING** |

13 tests **PASS** but **9 TEST_COVERAGE_GAP** entries recorded in JSON.

## 16. Production Contamination Audit

```
PRODUCTION_CONTAMINATION = NONE
```

Grep: `opportunity-radar-structural-level-research` imported only by `scripts/or-structural-level-research.ts` and its `__tests__` file. Unrelated MSL “educational structural level overlay” is a separate subsystem.

## 17. Bugs Found

| ID | Severity | Area | Finding | Evidence | Production Impact |
|----|----------|------|---------|----------|-------------------|
| P7-AUD-001 | CRITICAL | Dedup/generation | Global bucket `seen` drops later swings | `generateSwingStructuralCandidates` L194-217 | NONE |
| P7-AUD-002 | HIGH | ATR | Eval-bar ATR for all MFE | `computeCandidateMetrics` L272,295 | NONE |
| P7-AUD-003 | HIGH | Touch | Per-candle not per-visit | L274-286, manual band L449-465 | NONE |
| P7-AUD-004 | HIGH | Break stats | breakRate is break-bar count | L322-343, report L952 | NONE |
| P7-AUD-005 | HIGH | Repeated evidence | Uses touches not reactions | L857-861 | NONE |
| P7-AUD-006 | HIGH | D1/D2 semantics | D2 labeled SSR-preferred | `analyzeManualBandStructural` L491-500 | NONE |
| P7-AUD-007 | HIGH | Confluence | No SD lifecycle filter | L345-352 | NONE |
| P7-AUD-008 | HIGH | Geometry compare | Biased to wider bands; CLOSE_CLUSTER stub | L534-566, L125-129 | NONE |
| P7-AUD-009 | HIGH | Comparison table | Hard-coded cells | `buildComparisonTable` L765-781 | NONE |
| P7-AUD-010 | MEDIUM | Forward label | futureRelevance misnamed | L903-909 | NONE |
| P7-AUD-011 | MEDIUM | D1 overlap flag | overlapsOrigin290 at tiny IoU | L516, JSON d1Analysis | NONE |
| P7-AUD-012 | MEDIUM | Flip | Multiple flip counts | L326-341 | NONE |
| P7-AUD-013 | MEDIUM | Dedup | Global eval ATR merge | L237-256 | NONE |
| P7-AUD-014 | MEDIUM | MFE | Partial windows silent | L163-168 | NONE |
| P7-AUD-015 | MEDIUM | strongReactionCount | Multi-window double count | L307-309 | NONE |
| P7-AUD-016 | MEDIUM | Spec coverage | Missing BOS/reaction sources | types vs generator | NONE |
| P7-AUD-017 | LOW | Manual bands | SUPPORT-only MFE on D1/D2 | L461 | NONE |
| P7-AUD-018 | LOW | Touch variants | Triple events per bar | L276-279 | NONE |
| P7-AUD-019 | LOW | Docs | 924 vs 1206 ATR label | evaluationAtr | NONE |

## 18. Research Limitations

See JSON `researchLimitations` (`P7-RL-001` … `P7-RL-005`): truncated history, D1 swing placement, candidate density LOGIC_RISK, confluence dominance, gate vs inflated forwardValidation.

## 19. Recommended Next Action

1. **Phase 7 Bug Fix** research pass (not production): fix `P7-AUD-001` first, then ATR-at-touch, visit-aware touches, break episode semantics, confluence filters, D2 labeling.
2. Add regression tests for each fixed bug (live BTC 4H fixture optional, snapshot tolerances).
3. Re-run `scripts/or-structural-level-research.ts` and **revise conclusions**; keep `productionImplementationAllowed=false` until metrics stabilize.
4. Do **not** wire SSR into Opportunity Radar until audit fixes are merged and re-audited.

---

## Fix hints (for later phase only)

| ID | Fix direction |
|----|----------------|
| P7-AUD-001 | Scope `seen` per bar E or remove; dedupe only in `dedupeStructuralCandidates` |
| P7-AUD-002 | `atrAt(candles, touchBar)` or formation bar for MFE |
| P7-AUD-003 | Collapse consecutive touch bars into visits before reaction stats |
| P7-AUD-004 | Episode-based break flag; report `brokenFraction` 0–1 |
| P7-AUD-006 | Separate D2 rule: if IoU>0.5 demand, `betterExplainedAsStructuralThanSd` ≠ SUPPORTED |
| P7-AUD-007 | Filter SD by lifecycle/visibility at eval bar |
| P7-AUD-009 | Derive comparison table from measured metrics or mark as `METHODOLOGY_NOTE` |
