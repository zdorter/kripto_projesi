# OR ASR Phase E — Bounded Range Floor & Wick/Pivot Research V1

**Research only** · Labels frozen · No production changes

| Item | Path |
|------|------|
| Engine | `src/opportunity-radar/opportunity-radar-asr-phase-e-research.ts` |
| Tests | `src/opportunity-radar/__tests__/opportunity-radar-asr-phase-e-research.test.ts` |
| Runner | `scripts/or-asr-phase-e-research.ts` |
| Output | `out/or-asr-phase-e-research.json`, `out/or-asr-phase-e-comparison.json` |

**Run:** `npx tsx scripts/or-asr-phase-e-research.ts`  
**Replay:** `2026-10-31T21:33:20Z`

---

## 1. Executive Summary

Phase E tests **causally bounded** 4H range-floor definitions (no global historical min) and **PIVOT vs WICK vs CLOSE** price bases. USB fixed at **PAIR_ENVELOPE**.

| Result | Value |
|--------|--------|
| **Decision** | `ASR_PHASE_E_PARTIAL_BOUNDED_FLOOR_CANDIDATE` |
| **Best full-coverage candidate (n≥8)** | **BF01_LAST1_PAIR_FROM__PIVOT** — same as Phase D LOW_PAIR_FROM (med LSB **0.63 ATR**, joint **0.85**, double @0.25 **33%**) |
| **Shallow bounded floor** | **BF10_LAST2_SHALLOW_MAX** ties BF01 on all-12 metrics; on **4H only** med **0.77 ATR** vs BF01 **0.72 ATR** |
| **Wick vs pivot** | **PIVOT wins** on this dataset: med LSB **0.74** vs WICK **1.13** vs CLOSE **1.46** ATR |
| **Nearest-swing probe** | **12/12** manual LSB closest to **PIVOT** vs wick/close on nearest confirmed low (labels drawn at pivot semantics, not candle wick) |
| **Since BOS floor** | **BF06** perfect on **2/12** samples only — **not** a general rule (4H: unavailable on all four coins) |
| **Production** | **Still NO** |

**Answer to Phase E question:** Bounded floors **do not beat** LOW_PAIR_FROM when required to apply to **all** labeled slots. **Pair TO** and **last-2 shallow max** are the right *direction* for 4H cases where manual LSB is **above** pair min (AVAX/BTC), but they do not close the gap. Manual 4H floors are **pivot/swing-aligned**, not wick-extreme on this replay.

---

## 2. Phase D Recap

- Global min invalid (~5.2 ATR).
- LOW_PAIR_FROM best overall; PREVIOUS_RANGE strong on double-boundary %.
- Need bounded causal windows + wick/pivot explicit comparison.

---

## 3. Bounded Floor Definitions

| ID | Definition |
|----|------------|
| BF01 | Latest LOW pair **from** pivot |
| BF02 | Latest LOW pair **to** pivot (shallower endpoint) |
| BF03 | Latest LOW pair **min**(from,to) |
| BF04 | Min over **last 2** LOW pairs |
| BF05 | Min over **last 3** LOW pairs |
| BF06 | Min among LOW pairs **since last BOS** bar |
| BF07 | Min among LOW pairs **since last CHoCH** bar |
| BF08 | Min **HL fromPrice** in last 2 LOW pairs |
| BF09 | **Previous** LOW pair min |
| BF10 | **Max** of mins of last 2 pairs (shallowest bounded floor) |

Each floor × **PIVOT | WICK | CLOSE** at the defining bar.

---

## 4. 4H Macro Results

| Floor | Med LSB err (4H, all bases pooled) |
|-------|-----------------------------------:|
| BF01 LOW_PAIR_FROM | **0.72** |
| BF10 shallow max | **0.77** |
| BF09 prev pair | 1.12 |
| BF08 HL from | 1.12 |
| BF03 pair min | 1.56 |
| BF04/05 multi-pair min | 2.28 |
| BF02 pair TO | 1.89 |
| BF06/07 since BOS/CHoCH | n/a on 4H (no qualifying pairs at E) |

**Per coin (high level):**

- **ETH 4H:** BF01 exact (Phase D repeat).
- **SOL 4H:** BF03/BF04/BF05 global-in-window still match (single active range).
- **AVAX/BTC 4H:** manual LSB **above** pair min — BF02/BF10 closer in price direction but **>0.7 ATR** error remains.

---

## 5. 1H / LTF

BF01/BF03 **0 ATR** on 1H (unchanged). LTF mixed; **TIMEFRAME_SPECIFIC_STRUCTURE** reinforced.

---

## 6. Wick / Pivot Analysis

| Basis | Med LSB err (all floors, 12 samples) |
|-------|-------------------------------------:|
| **PIVOT** | **0.74** |
| WICK | 1.13 |
| CLOSE | 1.46 |

For BF01, pivot/wick **coincide** when the floor bar’s wick equals swing pivot (common on 1H); on 4H macro, wick adjustment **does not** move candidate toward manual when manual is **shallower** than pair min.

**Probe:** distance from manual LSB to nearest confirmed low — **PIVOT** always wins vs wick/close at that bar. Label notes referencing “wick” are **not** reproduced by using candle.low at nearest swing on this MSL snapshot.

---

## 7. Range Width (PAIR USB + bounded LSB)

BF01/BF10: **~19%** median range error (matches Phase D LOW_PAIR_FROM). Deeper bounded mins (BF04/05) widen range error.

---

## 8. Cross-Validation

Leave-one-coin-out on **eligible** candidates (n≥6 discovery): best remains **BF01-class** (~0.25–0.65 ATR), not BF06.

---

## 9. Limitations

- **n=12**, 4H **n=4**.
- BF06/07 sparse when BOS/CHoCH window excludes pairs.
- Bounded defs still use MSL pair geometry only — manual may reference **non-pair** wicks (label notes).
- Single evaluation bar.

---

## 10. Final Decision

**Code:** `ASR_PHASE_E_PARTIAL_BOUNDED_FLOOR_CANDIDATE`

| Question | Answer |
|----------|--------|
| Bounded floor beats LOW_PAIR_FROM on all slots? | **No** (BF01 still best at n=12). |
| 4H needs shallow floor (BF10/BF02)? | **Directionally yes** for AVAX/BTC; **insufficient accuracy**. |
| Wick or pivot? | **Pivot** for replayed labels; wick does not help medians. |
| Production ASR LSB? | **No**. |

**Next research (not production):** causal **active range** object (e.g. range since last macro CHoCH with **upper** bound on lookback), explicit **off-pair** swing selection from label notes, more 4H sessions.
