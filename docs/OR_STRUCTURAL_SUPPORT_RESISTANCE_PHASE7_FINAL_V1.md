# OR Structural Support / Resistance — Phase 7 Final V1

Research-only final validation after bug audit and bug-fix pass.

## 1. Executive Summary

- Phase 7 SSR research is **technically valid after bug fixes** at **PARTIALLY_SUPPORTED** level for production use.
- **Full regression: 3604/3604 PASS** (post final cleanup, includes 23 SSR research tests).
- **Build: PASS** (`npm run build:wave-browser`).
- **Production contamination: NONE** — SSR module imported only by research tests and scripts.
- **Remaining open items:** 1 MEDIUM + 2 LOW classified as **RESEARCH_LIMITATION / INTENTIONAL_DESIGN** (no further code required for this phase).
- **D1:** `SSR` (structural support band, low S/D IoU). **D2:** `CONFLUENCE` (not SSR-preferred).
- **`productionImplementationAllowed: false`** — production SSR **NOT AUTHORIZED**.

## 2. Scope and Dataset

BTCUSDT 4H, **299** closed candles (2026-09-16 → 2026-11-05), same fetch path as Phase 6/7. Schema **SSR_RESEARCH_V1_1**.

## 3. Previous Bugs

See `docs/OR_STRUCTURAL_SUPPORT_RESISTANCE_PHASE7_BUG_AUDIT_V1.md` (1 CRITICAL, 8 HIGH, 7 MEDIUM, 3 LOW).

## 4. Final Bug Status

| Severity | Fixed | Deferred |
|----------|------:|---------:|
| CRITICAL | 1 | 0 |
| HIGH | 8 | 0 |
| MEDIUM | 6 | 1 (P7-AUD-016) |
| LOW | 1 | 2 (P7-AUD-018, P7-AUD-019) |

## 5. Implemented Fixes

Documented in `docs/OR_STRUCTURAL_SUPPORT_RESISTANCE_PHASE7_BUG_FIX_V1.md`. Final cleanup adjusted **D1/D2 relationship** so equal visit counts do not collapse **SSR + CONFLUENCE** into `ONE_REGION`.

## 6. Remaining Limitations

### P7-AUD-016 (MEDIUM) — RESEARCH_LIMITATION

- **What:** `BOS_LEVEL` / `REACTION_CLUSTER` source families declared but not emitted.
- **Why safe:** Primary research uses causal swing SSR; spec families marked exploratory.
- **Before production:** Implement or explicitly exclude in SSR V2 scope.

### P7-AUD-018 (LOW) — INTENTIONAL_DESIGN

- **What:** Wick, close, and body use separate visit streams.
- **Why safe:** Headline metrics use **wick visits**; close/body available for variant study.
- **Before production:** Pick one primary touch variant or document multi-stream UX.

### P7-AUD-019 (LOW) — RESEARCH_LIMITATION

- **What:** Reported eval ATR ~1206 vs Phase 6 narrative ~924.
- **Why safe:** Same `evaluationAtr()` at eval bar; candle window unchanged.
- **Before production:** Document ATR snapshot in report metadata only.

## 7. BTC 4H Final Results

| Metric | Value |
|--------|------:|
| Raw candidates | 69–70 (live fetch; ±1 bar/window) |
| Dedup candidates | 26 (12 support / 14 resistance) |
| Touch visit rate / candidate | 5.88 |
| Reaction rate @0.5 (per visit) | 0.863 |
| Median reaction ATR (MFE) | 2.75 |
| Break rate (fraction broken) | 0.808 |
| Flip rate (fraction flipped) | 0.731 |
| Active S/D confluence | 0.269 |
| Any S/D overlap | 0.846 |

## 8. Before vs After Comparison

| Metric | Pre-fix (original) | Bug-fix / Final | Notes |
|--------|-------------------:|----------------:|-------|
| Raw | 63 | 70 | +7 swings restored |
| Dedup | 22 | 26 | +4 |
| Touch metric | 24.2 (candles) | 5.88 (visits) | Definition change |
| Break rate | ~47 | 0.808 | NOT_COMPARABLE scale |
| Active confluence | N/R | 0.269 | New metric |
| D1 | SSR-preferred bug | **SSR** | Stable |
| D2 | SSR-preferred bug | **CONFLUENCE** | Stable |
| Median MFE | 1.92 | 2.75 | Touch-bar ATR |

Bug-fix vs final: **stable** (same run configuration; D1/D2 relationship label **ONE_SSR_PLUS_ONE_SD** after relationship fix).

## 9. D1 Validation

Manual band 75.7–76.5K: **6 wick visits**, **4** reactions (0.5/12, full window), IoU best demand **~0.02**, `bestExplanation=SSR`. Supports **STRUCTURAL_SUPPORT_LEVEL** semantics from Phase 6C without claiming Oct-16 origin inside band.

## 10. D2 Validation

Manual band 76.5–77.6K: IoU IMPULSE demand **~0.83**, `bestExplanation=CONFLUENCE`, `sdEvidence=YES`. Does **not** support SSR-preferred labeling; aligns with Phase 6C **CONVENTIONAL_SD_ORIGIN** plus overlapping SSR visits.

## 11. S/D vs SSR Interpretation

**PARTIALLY_SUPPORTED** — SSR-only candidates exist (~15%+ share), but active S/D overlap at eval is limited (~27%). SSR is a **descriptive research layer**, not a substitute for S/D origins.

## 12. Lookahead / Causality Validation

- Candidate creation: slice `0…E`, emit at swing confirmation only.
- Forward MFE: bars after visit only; partial windows excluded from reaction counts.
- Formation ATR for geometry; touch-bar ATR for MFE.

## 13. Forward Validation

`futureRelevance` = mean in-sample reactions per candidate (descriptive). Not a live predictive score.

## 14. Test Results

```text
Full regression: PASS
Tests: 3604/3604
Errors: 0
Failures: 0
SSR research tests: 23/23
```

## 15. Build Results

```text
BUILD PASS
```

## 16. Production Contamination Check

`opportunity-radar-structural-level-research.ts` is referenced **only** from:

- `scripts/or-structural-level-research.ts`
- `scripts/or-structural-level-bug-fix-report.ts`
- `scripts/or-structural-level-final-cleanup.ts`
- SSR `__tests__/*`

No import from `opportunity-radar-app`, S/D detector, or evaluator production path.

```text
Production code changed: NO
```

(Phase 7 research files are additive research artifacts; production S/D/MSL behavior not modified in this pass.)

## 17. Research Limitations

- Truncated history (299×4H).
- Swing-only SSR generator.
- In-sample forward descriptive metrics.
- Candidate density ~8.7 / 100 bars post-fix.

## 18. Final Verdict

**SSR research validity: PARTIALLY_SUPPORTED** — methodology is causally sound after fixes; conclusions on D1/D2 and SSR distinctness are usable for **research and architecture** only.

## 19. Production Implementation Gate

```text
Production implementation decision: NOT AUTHORIZED
productionImplementationAllowed: false
```

Evidence still required: lower false-positive density, lifecycle semantics, out-of-sample forward validation, multi-symbol review, and explicit product scope for SSR vs S/D vs ASR.
