# OR ASR Phase F — Structural Semantics & Reproducibility V1

**Research only** · Phase A–E frozen · Manual labels frozen · No production

| Item | Path |
|------|------|
| Engine | `src/opportunity-radar/opportunity-radar-asr-phase-f-research.ts` |
| Tests | `src/opportunity-radar/__tests__/opportunity-radar-asr-phase-f-research.test.ts` |
| Runner | `scripts/or-asr-phase-f-research.ts` |
| Output | `out/or-asr-phase-f-research.json`, `out/or-asr-phase-f-comparison.json` |

**Run:** `npx tsx scripts/or-asr-phase-f-research.ts`  
**Replay:** `2026-11-01T18:51:39Z`

---

## 1. Executive Summary

Phase F asks whether manual ASR can be **reproduced by explicit rules**, or whether it is **discretionary contextual annotation**.

| Result | Value |
|--------|--------|
| **Decision** | `ASR_PHASE_F_TYPE_C_CONTEXTUAL_ANNOTATION` |
| **ASR semantic type** | **TYPE C — Contextual Structural Annotation** |
| **H-F1 Deterministic replay** | **PASS** — same candles + E → identical ALGO_REPLAY_V1 USB/LSB (12/12) |
| **H-F2 Cross-coin same reasoning** | **FAIL** — LSB reproducibility categories differ by coin |
| **H-F3 Cross-timeframe same reasoning** | **FAIL** — 1H pair semantics ≠ 4H range semantics |
| **H-F4 Human discretion** | **PASS** — multiple valid interpretations on many slots |
| **Explainable (Q A)** | **YES** (75% — notes/source hints align with a story) |
| **Deterministic vs manual (Q B)** | **NO** (8.3% full exact USB+LSB vs ALGO_REPLAY_V1) |

**Direct answer:** Manual maroon ASR lines are **largely explainable** in structural language, but **not deterministically re-producible** by a single cross-coin, cross-timeframe rule stack. Do **not** force algorithmic production ASR from this dataset.

---

## 2. Phase A–E Findings Recap

- USB: PAIR_ENVELOPE strong; LSB: LOW_PAIR_FROM + PIVOT best partial (~0.63 ATR).
- No universal LSB; timeframe-specific structure; global min invalid.
- Phase E: bounded floors do not beat LOW_PAIR_FROM on n=12.

---

## 3. Reproducibility Protocol

**Blind re-label (research protocol, not human execution in repo):**

| ID | Meaning |
|----|---------|
| **REVIEW_A / ALGO_REPLAY_V1** | Fixed deterministic stack: PAIR_ENVELOPE USB + LOW_PAIR_FROM LSB (Phase C–E consensus). |
| **REVIEW_B / ALT_RULE_V1** | Independent fixed stack: MAJOR_COUNTER USB + PREVIOUS_RANGE / spine LSB. |

Running ALGO twice is **not** independent human judgment — documented explicitly.

Categories per boundary: `EXACT_REPRODUCIBLE` (≤0.1 ATR), `STRUCTURALLY_REPRODUCIBLE` (≤0.25 ATR), `MULTIPLE_VALID_INTERPRETATIONS`, `NOT_REPRODUCIBLE`.

---

## 4. USB Reproducibility

| Metric | Rate |
|--------|-----:|
| Exact vs ALGO_REPLAY | **25%** |
| Structural vs ALGO | **33%** |

USB is **deterministic given a rule** (replay PASS), but **manual USB** often uses MAJOR_SWING / macro semantics on 4H while ALGO always uses PAIR_ENVELOPE → **rule–label mismatch**, not pipeline nondeterminism.

---

## 5. LSB Reproducibility

| Metric | Rate |
|--------|-----:|
| Exact vs ALGO | **33%** (mostly 1H PAIR labels) |
| Structural vs ALGO | **33%** |
| Multiple valid interpretations | **25%** |

4H RANGE_BOUNDARY labels **NOT_REPRODUCIBLE** under ALGO for AVAX/BTC despite explainable notes.

---

## 6. Swing Selection Ambiguity

Ambiguity levels derived from count of confirmed swings / USB / LSB candidates within **0.25 ATR** of manual. Several samples show **MEDIUM/HIGH** boundary ambiguity — “relevant swing” is not unique without tier context.

---

## 7. Range Scope Ambiguity

**RANGE_SCOPE_AMBIGUITY** flag: **8.3%** (1/12) — multiple bounded scope prices within 0.5 ATR of manual LSB. Broader candidate overlap still suggests scope choice matters on 4H macro.

---

## 8. Wick vs Pivot Determinism

Phase E finding retained: **pivot** aligns with nearest-swing probe vs manual. Pivot **selection** remains ambiguous when many lows compete within tolerance — “use pivot” is not a complete algorithm.

---

## 9. Counterfactual Stability

**HIGH_SENSITIVITY** (algo USB/LSB shift **>0.5 ATR** on E+1, E+2, or tiny wick perturb): **66.7%** of samples.

Boundaries are **not stable** under small evaluation or micro-perturbation — problematic for production triggers.

---

## 10. Historical Window Sensitivity

Tested windows **100 / 150 / 200 / 300** bars ending at E (research-only slice). Shifts recorded per sample in full JSON; algo boundaries can change when history length changes — **path-dependent** structure.

---

## 11. Evaluation Timestamp Sensitivity

**T+1 / T+2** candle shifts: frequent **>0.5 ATR** boundary moves on ALGO stack → **lifecycle sensitivity** for active range.

---

## 12. Cross-Coin Reproducibility

Same ALGO rules apply to all coins (**deterministic**), but **match rates to manual** differ — AVAX/BTC 4H vs ETH/SOL 1H. **Cross-coin stable interpretation: NO.**

---

## 13. Cross-Timeframe Reproducibility

**H-F3 FAIL:** 1H PAIR_ENVELOPE labels often exact; 4H RANGE_BOUNDARY not. Tier pattern is **contextual**, not one rule.

**Top-down:** All four coins show **1H LSB below 4H LSB** — nested HTF/LTF interpretation, not independent range detector.

---

## 14. Human-vs-Algorithm Gap

| Question | Answer |
|----------|--------|
| **A — Explainable?** | **YES** — source hints + notes map to structural narratives. |
| **B — Deterministic?** | **NO** — 8.3% exact dual-boundary match to ALGO_REPLAY_V1. |

Valid state: **EXPLAINABLE = YES, DETERMINISTIC = NO**.

---

## 15. ASR Semantic Classification

**TYPE C — Contextual Structural Annotation**

Evidence: deterministic **engine** (H-F1), non-deterministic **agreement with manual** (B), timeframe/coin specificity, high sensitivity, discretion (H-F4).

Not TYPE A (no stable full reproduction). Not TYPE D (labels are coherent and explainable).

---

## 16. Production Feasibility

| Criterion | Result |
|-----------|--------|
| Deterministic (same input → same algo output) | **YES** |
| Reproducible (same as manual) | **NO** |
| Explainable | **PARTIAL / YES** |
| Cross-coin stable | **NO** |
| Cross-timeframe stable | **NO** |
| Boundary stable | **NO** |
| Range scope deterministic | **PARTIAL** |
| Pivot selection deterministic | **PARTIAL** |
| USB deterministic vs manual | **PARTIAL** |
| LSB deterministic vs manual | **NO** |

Production requires tolerances; **full YES on all criteria is not met**. Prefer **not** shipping auto-ASR equal to manual maroon lines.

Alternative: **`ASR_IS_CONTEXTUAL_ANNOTATION`** — display/research layer, not MSL replacement.

---

## 17. Limitations

- n=12; no live human re-label session in repo.
- ALGO_REPLAY_V1 is a **fixed** stack, not exhaustive of human reasoning.
- Counterfactuals are research perturbations only (MSL unchanged).
- LOW confidence: ETH 5M, SOL 1H flagged.

---

## 18. Final Decision

**Code:** `ASR_PHASE_F_TYPE_C_CONTEXTUAL_ANNOTATION`

**Recommended direction:** Keep ASR as **documented contextual annotation** tied to tiered manual methodology; continue research with **out-of-sample** labels before any classifier. If pursuing automation, scope **USB-only** or **1H PAIR band** first — not full cross-TF ASR.

**Do not** retro-edit Phase B–E results or manual labels.
