# OR S/D Phase 8B — Historical Retention Research V1

**RESEARCH ONLY** — `productionImplementationAllowed: false`

## Executive Conclusion
- **Recommendation:** RETAIN_AGE_LIMITED
- Model A manual coverage 0/5; 80 BROKEN invisible.
- Model C adds 80 historical zones (total 84) — manual S1/S2/S3 mostly BROKEN.
- Model D (BROKEN only historical) total 84 vs crowding 84.
- Age≤50 historical BROKEN: 8 zones.
- Age cap reduces clutter vs full BROKEN layer.

### Three questions
1. **Historical S/D zones on chart?** Selective yes — BROKEN (not full MITIGATED fade stack) with a separate layer or age cap.
2. **Which lifecycles?** Research favors **BROKEN** (and optionally EXPIRED in two-layer Model C); keep production **ACTIVE/MITIGATED/TOUCHED** as current.
3. **How without clutter?** **3+3 current** + capped historical (age ≤ 50–100) or **D3/D4 BROKEN only**, rendered at low opacity — not Model B (93 zones).

## Dataset
- Source: Phase 8A schema `8A_VISIBILITY_AUDIT_V1`
- BTCUSDT 4H · 299 candles · ref close 75728

## Baseline Model A
| current | historical | total | manual | assessment |
|4|0|4|0/5|WEAK|

## Model comparison
| Model | Current | Historical | Total | Manual | Hist cov | Assessment |
|-------|--------:|-----------:|------:|-------:|---------:|------------|
| A_CURRENT_PRODUCTION | 4 | 0 | 4 | 0/5 | 0 | WEAK |
| B_HISTORICAL_RETENTION | 13 | 80 | 93 | 5/5 | 7 | POOR |
| C_CURRENT_PLUS_HISTORICAL | 4 | 80 | 84 | 4/5 | 7 | POOR |
| D_BROKEN_ONLY | 4 | 80 | 84 | 4/5 | 7 | POOR |
| E_AGE_LIMITED_50 | 4 | 8 | 12 | 2/5 | 2 | ACCEPTABLE |
| F2_D34_AGE_200 | 4 | 28 | 32 | 3/5 | 4 | ACCEPTABLE |

## Manual BTC 4H
| Zone | A | B | C | D | E≤50 | F2 |
|------|---|---|---|---|------|-----|
| S1 | NOT_COVERED | COVERED | NOT_COVERED | NOT_COVERED | NOT_COVERED | NOT_COVERED |
| S2 | NOT_COVERED | COVERED | COVERED | COVERED | NOT_COVERED | NOT_COVERED |
| S3 | NOT_COVERED | COVERED | COVERED | COVERED | NOT_COVERED | COVERED |
| D1 | NOT_COVERED | COVERED | COVERED | COVERED | COVERED | COVERED |
| D2 | NOT_COVERED | COVERED | COVERED | COVERED | COVERED | COVERED |

## BROKEN zone analysis
- Total: 80 (all hidden in Model A)
- Strength: D1 18 · D2 24 · D3 24 · D4 14
- Age: 21–50: 8 · 51–100: 19 · 101–150: 16 · 151–200: 12 · 201+: 25
- D4 BROKEN: 14 — distance from ref close: **13** at >3 ATR, **1** at 1–2 ATR (mostly far “context”, not near-price)
- Manual overlap (IoU≥0.25): **7** BROKEN zones
- Historical value (BROKEN only, research bands): HIGH **7** · MEDIUM **19** · LOW **54**

## Historical crowding
| Scenario | Total | Supply | Demand |
|----------|------:|-------:|-------:|
| A 3+3 current only | 4 | 3 | 1 |
| C prod + all BROKEN/EXPIRED | 84 | 35 | 49 |
| B all detected | 93 | 44 | 49 |
| E age≤50 BROKEN | 12 | — | — |

## Manual note (Phase 6C)
- Matrix uses **geometric best production candidate** vs manual band. **D1** in Model A shows `NOT_COVERED` while Phase 8A `manualZoneVisibility` may flag a **visible** demand at eval — Phase 6B/6C **SEMANTIC_MISMATCH** unchanged (SSR/D1 ≠ single S/D box).
- Retention models **B/C/D** recover **S2/S3/D1/D2** when BROKEN boxes are drawn; **S1 (85.8–86.3K)** stays uncovered until cap/ranking picks a near supply (rank cap in Model A).

## Look-ahead
- RESEARCH_RETROSPECTIVE
- Lifecycle (incl. BROKEN) is computed with full 299-bar series at eval bar — not knowable at zone creation.
- Models E/F use terminal lifecycle + age; point-in-time trader only knew state up to each bar.

## Visual semantics (proposal only)
- ACTIVE: full fill opacity; MITIGATED: ~65%; BROKEN: ~30% fill + dashed border; EXPIRED: ~15% + dotted border
- Keep SSR and liquidity layers separate from S/D historical overlay

## Production safety
- productionCodeChanged: NO
- productionSdDetectorChanged: NO
- productionLifecycleChanged: NO
- selectVisibleChanged: NO
- productionRendererChanged: NO
- chartUiChanged: NO
- mslChanged: NO
- longReviewChanged: NO
- ssrProductionChanged: NO
- productionConfigChanged: NO
- commit: NO
- push: NO