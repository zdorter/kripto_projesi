# OR ASR Phase D — RANGE_BOUNDARY / LOW_PAIR_FROM LSB Research V1

**Research only** · Phase A/B labels **frozen** · Phase C results unchanged · No production wiring

| Item | Path |
|------|------|
| Engine | `src/opportunity-radar/opportunity-radar-asr-phase-d-lsb-research.ts` |
| Tests | `src/opportunity-radar/__tests__/opportunity-radar-asr-phase-d-lsb-research.test.ts` |
| Runner | `scripts/or-asr-phase-d-lsb-research.ts` |
| Output | `out/or-asr-phase-d-lsb-research.json`, `out/or-asr-phase-d-lsb-comparison.json` |

**Run:** `npx tsx scripts/or-asr-phase-d-lsb-research.ts`

**Replay:** `2026-10-31T21:25:54Z`

---

## 1. Executive Summary

Phase D tests **H-D1**: manual ASR LSB may reflect a **deeper structural range floor** than `PAIR_ENVELOPE` min low, via families **LOW_PAIR_FROM**, **RANGE_BOUNDARY**, **ACTIVE_RANGE_FLOOR**, **MAJOR_STRUCTURAL_LOW**, and **PREVIOUS_RANGE_LOW**. USB stays **PAIR_ENVELOPE** (Phase C baseline).

| Result | Value |
|--------|--------|
| **Decision** | `ASR_PHASE_D_PARTIAL_LSB_CANDIDATE` |
| **Best overall LSB family** | **LSB_B_LOW_PAIR_FROM** — med LSB err **0.63 ATR**, joint **0.85 ATR** (vs PAIR_LOW **0.72 / 1.19**) |
| **Best on 4H (n=4)** | **LSB_F_PREVIOUS_RANGE_LOW** **0.72 ATR**; **LSB_B** **0.72 ATR**; PAIR_LOW **2.16 ATR** |
| **Global min range floor (LSB_C)** | **INVALID for macro** — med **5.2 ATR**, **92%** below manual (over-deep) |
| **Double-boundary match @0.25 ATR** | **LSB_B 33%** > PAIR_LOW **25%**; LSB_F **42%** |
| **Tier hypothesis** | **`TIMEFRAME_SPECIFIC_STRUCTURE`** |
| **Production ASR LSB** | **Not supported** (Q10: NO) |

**Core answer to the research question:** PAIR_ENVELOPE fails LSB mainly because **manual semantics differ by timeframe**: 1H **pair from/to** (LOW_PAIR_FROM ≈ PAIR), 4H **named range floor** that is **not** the global minimum of all low pairs (except SOL 4H). **MSL spine SL ≠ manual ASR LSB** on all 4H slots (explicit in lifecycle fields).

---

## 2. Phase C Findings Recap

- USB ~**0.075 ATR** · LSB ~**0.72 ATR** · **LSB_UPWARD_BIAS** · **50%** range narrowing · **25%** double-boundary match.
- Hybrid H4 rejected. Phase D keeps USB fixed and varies LSB families only.

---

## 3. LSB Candidate Families (methodology)

| ID | Definition (research) |
|----|------------------------|
| **LSB_A_PAIR_LOW** | `min(latest LOW pair from, to)` — PAIR_ENVELOPE LSB baseline |
| **LSB_B_LOW_PAIR_FROM** | Latest LOW pair **`fromPrice`** (older pivot of current low pair) |
| **LSB_C_RANGE_BOUNDARY_LOW** | **Minimum** of `min(from,to)` across **all** LOW structure pairs at E |
| **LSB_D_ACTIVE_RANGE_FLOOR** | Min price among `{LOW_PAIR_FROM, HL-origin, leg origin, LSB_C}` |
| **LSB_E_MAJOR_STRUCTURAL_LOW** | Min **HL `fromPrice`**; else min floor on pairs with significance **STRUCTURAL/EXTENDED** |
| **LSB_F_PREVIOUS_RANGE_LOW** | Min(from,to) of **second-to-last** LOW structure pair |

Each candidate records swing index, significance band, wick/close at swing bar, and break/sweep scan post-E.

---

## 4. 4H Macro Results (priority)

| Symbol | Manual LSB src | Best family | LSB err (ATR) | Notes |
|--------|----------------|-------------|---------------|--------|
| AVAX | RANGE_BOUNDARY | LSB_A/B | 0.72 | Manual **above** pair min (8.283 vs 8.137); spine SL 8.396 |
| BTC | RANGE_BOUNDARY | LSB_B/F | ~3.4 | Manual **above** pair min; floor not captured by pair logic |
| ETH | RANGE_BOUNDARY | **LSB_B** | **0** | LOW_PAIR_FROM = manual; spine SL = pair min |
| SOL | RANGE_BOUNDARY | **LSB_C/D/E** | **0** | Global min floor = manual 92.25; spine SL **95.15** (≠ LSB) |

**4H medians:** PAIR_LOW **2.16** → LOW_PAIR_FROM **0.72** → PREVIOUS_RANGE **0.72** → MAJOR_STRUCT **2.66** → global RANGE_BOUNDARY **4.33** ATR.

**H-D1 verdict (4H):** Partial support — **LOW_PAIR_FROM** and **previous low pair** explain **some** macro floors; **global range min** is **coin-specific** (works SOL, fails AVAX/BTC). Manual labels often pick a **specific HL story**, not an algorithmic min over full history.

---

## 5. 1H Results

All four 1H labels: **LSB_A / LSB_B median 0 ATR** (exact PAIR / from-side alignment). **PREVIOUS_RANGE** ~0.96 ATR on outliers. Confirms Phase B tier: **1H = PAIR_ENVELOPE**.

---

## 6. 15M Results

**ACTIVE_LEG** manual labels; **LSB_F** best on ETH 15M (0 ATR). PAIR_LOW ~2.16 ATR. Do **not** merge with 4H rules.

---

## 7. 5M Results

**LSB_A** ~0.47 ATR; spine SL equals manual on ETH 5M only. Micro noise; n=2.

---

## 8. Cross-Coin Results

| Family | Med LSB err (all 12) | Tier |
|--------|---------------------:|------|
| **LSB_B_LOW_PAIR_FROM** | **0.63** | PARTIAL |
| LSB_A_PAIR_LOW | 0.72 | PARTIAL |
| LSB_F_PREVIOUS_RANGE_LOW | 0.99 | WEAK |
| LSB_C/D/E | 5.24 | WEAK |

Leave-one-coin-out: **LSB_B** stable (~0.63–0.65) when any coin held out; **LSB_C** remains weak (~5–6 ATR) — not overfit to one coin.

---

## 9. LSB Depth Analysis

- Manual **deeper** than PAIR_ENVELOPE low: **5/12** samples.
- When deeper: median gap **~0.94 ATR** (pair above manual).
- **4/12** macro cases: manual LSB **shallower** than pair min (positive price vs pair) — labeling uses **range narrative**, not “deepest wick.”

---

## 10. Range Width Analysis

With PAIR_ENVELOPE USB fixed:

| Family | Med range width error % |
|--------|------------------------:|
| **LSB_B** | **19.1%** |
| LSB_A | 30.2% |
| LSB_F | 41.1% |
| LSB_C | 154% (ranges far too wide) |

LOW_PAIR_FROM improves **joint** story vs Phase C H1 primarily on **1H-exact** slots and **overall median**, not uniformly on 4H macro.

---

## 11. Structural Identity

When manual `lsbSource === RANGE_BOUNDARY` and error ≤0.25 ATR:

- **SAME_STRUCTURAL_FLOOR** for LOW_PAIR_FROM / HL-origin / range-min candidates.

When `PAIR_ENVELOPE`: **SAME_PAIR** on LSB_A.

When `ACTIVE_LEG`: **SAME_LEG_ORIGIN** if active floor sub-source is leg.

Many 4H mismatches remain **DIFFERENT_STRUCTURAL_SOURCE** despite USB within ~0.1 ATR (Phase C finding persists).

---

## 12. Boundary Lifecycle (observation)

Per sample at E:

- `lowPairCountAtEval`, latest/previous LOW pair structure (HL/LL).
- Latest BOS/CHoCH bar indices recorded; **no production invalidation rules** inferred.
- **`mslSpineSl` vs manual LSB:** never equal on 4H; **MSL SL ≠ ASR LSB** confirmed for macro semantics.

Floor change on next HL/HH: not simulated forward in this replay (single E snapshot).

---

## 13. Break / Sweep Analysis

Post-evaluation scan per candidate LSB:

- `wickBelowBarIndex`, `closeBelowBarIndex`, `recoveryCloseAboveBarIndex`.
- Included in full JSON per sample/family.
- No sweep/reversal classification (research metric only).

---

## 14. Cross-Validation

Discovery-set medians (hold one coin out): **LSB_B** best among new families; **LSB_F** strong when AVAX held out (0.11 ATR) but weaker on ETH holdout. **LSB_C** fails all holdouts.

---

## 15. Tier Hypothesis

Phase B pattern:

```text
4H = macro RANGE_BOUNDARY
1H = PAIR_ENVELOPE
LTF = ACTIVE_LEG
```

Phase D: **`TIMEFRAME_SPECIFIC_STRUCTURE`** — metrics differ sharply (1H 0 ATR vs 4H 0.7–2+ ATR on same families). Upgrade from Phase C **`OBSERVATIONAL_PATTERN`** to **`TIMEFRAME_SPECIFIC_STRUCTURE`**, not yet **`REPEATED_OBSERVATION`** as a single rule.

---

## 16. Candidate Ranking (raw metrics)

| Candidate | LSB (med) | Range err % | Double @0.25 | Structural | Break | Consistency |
|-----------|----------:|------------:|-------------:|------------|-------|-------------|
| PAIR_LOW | 0.72 | 30 | 25% | pair | in JSON | cross-coin OK USB tier |
| **LOW_PAIR_FROM** | **0.63** | **19** | **33%** | floor/pair | in JSON | best overall |
| RANGE_BOUNDARY (global min) | 5.24 | 154 | 8% | often wrong floor | in JSON | SOL-only 4H win |
| ACTIVE_RANGE_FLOOR | 5.24 | 154 | 8% | collapses to C | in JSON | weak |
| MAJOR_STRUCT_LOW | 5.24 | 154 | 8–17% | HL path rare | in JSON | weak |
| PREVIOUS_RANGE | 0.99 | 41 | **42%** | prior pair | in JSON | strong 4H tie |

---

## 17. Limitations

- **n=12**; 4H **n=4** per coin.
- **RANGE_BOUNDARY_LOW** operationalized as **global min** — may not match labeler intent (AVAX/BTC).
- Manual 4H floors may use **off-pair** wicks (label notes) not fully encoded in MSL pairs.
- Single evaluation bar; lifecycle incomplete.
- **LABEL_REVIEW_CANDIDATE:** ETH 5M, SOL 1H (unchanged).

---

## 18. Final Decision

**Code:** `ASR_PHASE_D_PARTIAL_LSB_CANDIDATE`

### Required questions (Q1–Q10)

| Q | Answer |
|---|--------|
| **Q1** | **Mixed** — manual deeper than pair in 5/12; others manual floor **above** pair min on 4H. |
| **Q2** | **4H** largest miss vs PAIR_LOW; **1H** exact. |
| **Q3** | **Partial** — LOW_PAIR_FROM improves 4H median **2.16→0.72** ATR; **ETH 4H exact**. |
| **Q4** | **No** as global min — over-deep except **SOL 4H**; need **selective** range floor, not min history. |
| **Q5** | **Weak** — ACTIVE_RANGE_FLOOR = global min; **PREVIOUS_RANGE** competes on 4H. |
| **Q6** | **SAME_STRUCTURAL_FLOOR** when LOW_PAIR_FROM/HL aligns; else **DIFFERENT_STRUCTURAL_SOURCE**. |
| **Q7** | **4H RANGE_BOUNDARY** label intent repeats; **fit quality does not** (coin-specific). |
| **Q8** | **Yes** — separate 4H LSB semantics from PAIR min. |
| **Q9** | **No** — one LSB rule cannot cover 1H/4H/LTF. |
| **Q10** | **No** production-ready LSB evidence. |

### Next research (not production)

1. Define **RANGE_BOUNDARY** as **causally bounded** active range (e.g. last N pairs or HL-after-last-BOS), not global min.
2. Encode **low-pair-from wick** vs swing pivot explicitly (wick vs close section).
3. More 4H labels + LOW-confidence review.
4. Keep **USB = PAIR_ENVELOPE**; treat **LOW_PAIR_FROM** as **1H + partial 4H** research lead only.

**Do not** ship ASR to production based on Phase D.
