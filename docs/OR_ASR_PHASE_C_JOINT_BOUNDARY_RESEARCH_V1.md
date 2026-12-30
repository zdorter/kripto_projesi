# OR ASR Phase C — Joint Boundary & LSB Research V1

**Research only** · Phase B manual labels **frozen** · No production / MSL / UI changes

**Artifacts**

| Item | Path |
|------|------|
| Engine | `src/opportunity-radar/opportunity-radar-asr-phase-c-research.ts` |
| Tests | `src/opportunity-radar/__tests__/opportunity-radar-asr-phase-c-research.test.ts` |
| Runner | `scripts/or-asr-phase-c-research.ts` |
| Full output | `out/or-asr-phase-c-research.json` |
| Summary | `out/or-asr-phase-c-comparison.json` |

**Run:** `npx tsx scripts/or-asr-phase-c-research.ts` (live Binance Futures candles, same fetch path as Phase B proxy replay)

**Generated:** `2026-10-31T21:21:30Z` (from latest comparison JSON)

---

## 1. Executive Summary

Phase C tests whether **PAIR_ENVELOPE** (and controlled variants) can reproduce **both** manual USB and LSB jointly across 4 coins × 4 timeframes.

**Headline:** USB remains a **strong, repeatable** proxy (~**0.075 ATR** median error on H1). LSB remains **weak** (~**0.72 ATR** median on H1). Joint range width is systematically **narrower** than manual in **50%** of samples when using pair-envelope lows. **No hybrid** (H4) beats H1 on LSB or joint error.

| Decision | Value |
|----------|--------|
| **Final decision code** | `ASR_PAIR_ENVELOPE_PARTIAL` |
| **PAIR_ENVELOPE production-ready?** | **PARTIALLY** (USB yes; LSB / joint range no) |
| **Hybrid (U1 + structural LSB min)** | **HYBRID_CANDIDATE** — research label only; **not** supported by metrics vs H1 |
| **LSB bias (H1)** | **`LSB_UPWARD_BIAS`** (5 above / 3 below manual; 4 equal) |
| **Structural double-boundary match (H1)** | **25%** at **all** tested thresholds (0.10–0.50 ATR) → not threshold-fragile |
| **Tier logic (4H macro / 1H pair / LTF leg)** | **`OBSERVATIONAL_PATTERN`** on n=12 |

---

## 2. Dataset

Same frozen catalog as Phase B: **12** `REFERENCE_LABEL`, **4** `MISSING_MANUAL_LABEL` (BTC/SOL 15M & 5M).

| Symbol | Labeled TFs |
|--------|-------------|
| AVAX | 4H, 1H, 15M, 5M |
| BTC | 4H, 1H |
| ETH | 4H, 1H, 15M, 5M |
| SOL | 4H, 1H |

**Label review (unchanged labels):** `ETHUSDT:5M`, `SOLUSDT:1H` — LOW confidence flagged as `LABEL_REVIEW_CANDIDATE`.

Methodology: candidates are generated **before** comparison; “closest to manual” win counts are **diagnostic only**, not used to pick hypothesis boundaries.

---

## 3. USB Candidate Comparison

**Families (U1–U7):** Pair High, Leg High, Major HH, Structural High, Counter Pair High, Protected High, Spine SH.

**Closest-to-manual wins (12 samples, independent ranking):**

| Candidate | Wins |
|-----------|-----:|
| **U1_PAIR_HIGH** | **10** |
| U2_LEG_HIGH | 1 |
| U5_COUNTER_PAIR_HIGH | 1 |
| U3, U4, U6, U7 | 0 |

**H1 PAIR_ENVELOPE USB** median error: **0.075 ATR** (matches Phase B ~0.08).

**By timeframe (H1 USB error ATR, median):**

| TF | n | Med USB err |
|----|--:|------------:|
| 4H | 4 | 0.11 |
| **1H** | 4 | **0.00** |
| 15M | 2 | 1.18 |
| 5M | 2 | 1.73 |

**By coin (H1 USB, median):**

| Coin | n | Med USB err |
|------|--:|------------:|
| ETH | 4 | 0.00 |
| SOL | 2 | 0.00 |
| BTC | 2 | 0.11 |
| AVAX | 4 | 1.17 |

USB weakness concentrates on **AVAX LTF** and **15M** (leg high wins on AVAX 5M). **1H USB is exact** on several slots (BTC/ETH/SOL 1H joint error 0 on USB+LSB pair envelope equals manual for price — see structural identity).

---

## 4. LSB Candidate Comparison

**Families (L1–L7):** Pair Low, Leg Origin, Major HL, Structural Low, Counter Pair Low, Protected Low, Spine SL.

**Closest-to-manual wins:**

| Candidate | Wins |
|-----------|-----:|
| **L1_PAIR_LOW** | **11** |
| L2_LEG_ORIGIN | 1 (AVAX 4H) |
| L3–L7 | 0 |

Despite L1 “winning” proximity most often, **absolute LSB error stays large** because manual LSB is often **deeper** than pair minimum (RANGE_BOUNDARY, low-pair-**from**, macro floor) while L1 is pair **min** / envelope floor.

**H1 median LSB error:** **0.72 ATR**.

**By timeframe (H1 LSB error ATR, median):**

| TF | n | Med LSB err | Double-boundary match @0.25 |
|----|--:|------------:|:-----------------------------:|
| 4H | 4 | 2.16 | 0% |
| **1H** | 4 | **0.00** | **75%** |
| 15M | 2 | 2.16 | 0% |
| 5M | 2 | 0.47 | 0% |

**By coin (H1 LSB, median):**

| Coin | n | Med LSB err |
|------|--:|------------:|
| ETH | 4 | 0.25 |
| SOL | 2 | 0.36 |
| BTC | 2 | 1.79 |
| AVAX | 4 | 1.40 |

---

## 5. Joint Boundary Results

**Hypotheses (methodology-fixed, not fit to manual):**

| Hypothesis | Valid n | Med joint err (USB+LSB ATR) | Med USB | Med LSB | Med range err % | LSB above manual rate | Tier |
|------------|--------:|----------------------------:|--------:|--------:|----------------:|----------------------:|------|
| **H1 PAIR_ENVELOPE** | 12 | **1.19** | **0.075** | **0.72** | **30.2%** | 42% | PARTIAL |
| H2 U1+L1 | 12 | 1.19 | 0.075 | 0.72 | 30.2% | 42% | PARTIAL |
| H3 MAJOR_COUNTER | 11 | 1.67 | 0.11 | 0.99 | 43.9% | 73% | PARTIAL |
| H2 U1+L3/L5 | 12 | 1.84 | 0.075 | 1.33 | 40.1% | 75% | PARTIAL |
| H4 HYBRID (U1 + min L3/L5/L2) | 12 | 1.84 | 0.075 | 1.33 | 40.1% | 75% | PARTIAL |

**H1 vs H3:** H1 wins on joint error and LSB error; H3 is **worse** on LSB and range width (confirms Phase B: MAJOR_COUNTER is not a better joint substitute).

**H4 hybrid:** Does **not** improve LSB vs H1; often **worsens** (e.g. AVAX 15M joint 6.17 → 8.23 ATR-sum). **Do not promote to methodology.**

**Joint metric definition:** `jointErrorAtrSum = |ΔUSB|/ATR + |ΔLSB|/ATR` (unweighted sum; no arbitrary composite weights).

---

## 6. Range Width Results

On H1 PAIR_ENVELOPE:

- **Median range width error:** ~**30%** of manual range.
- **`pairEnvelopeRangeNarrowingRate`:** **50%** — proxy range **narrower** than manual in half of samples.

**Interpretation:** PAIR_ENVELOPE often nails USB while LSB sits **above** the manual floor → **systematic narrowing** of ASR width (consistent with Phase B “LSB depth” issue). Not universal downward bias: 3 samples show proxy LSB **below** manual (HTF macro floors).

Per-sample illustrations (H1):

| Sample | Range err % | LSB bias |
|--------|------------:|----------|
| BTC 1H | 0 | EQUAL |
| ETH 1H | 0 | EQUAL |
| SOL 1H | 0 | EQUAL |
| AVAX 1H | high | ABOVE |
| AVAX 15M | high | ABOVE |
| BTC/ETH 4H | high | BELOW |

---

## 7. LSB Bias Analysis

**H1 PAIR_ENVELOPE:**

| Direction | Count (of 12) |
|-----------|--------------:|
| Proxy LSB **above** manual | 5 |
| Proxy LSB **below** manual | 3 |
| Equal | 4 |

**Summary label:** **`LSB_UPWARD_BIAS`** (upward count > 1.5× downward).

**USB bias:** Mostly equal or small magnitude; no strong systematic USB overshoot.

---

## 8. Structural Identity

Identity classes: `SAME_PIVOT`, `SAME_PAIR`, `SAME_LEG`, `PRICE_CLOSE`, `STRUCTURALLY_DIFFERENT`.

**Pattern:** Many **1H** slots show **PRICE_CLOSE / SAME_PAIR** on both boundaries (exact PAIR_ENVELOPE alignment). **4H macro** labels (MAJOR_SWING + RANGE_BOUNDARY) frequently **STRUCTURALLY_DIFFERENT** from pair envelope even when USB is within ~0.1 ATR — different pivot semantics.

**Important:** Tight USB error does **not** imply same swing as manual when manual source is `MAJOR_SWING` or `RANGE_BOUNDARY`.

---

## 9. Break / Retest Behavior

Phase C JSON does not duplicate full break matrices; the **same post-evaluation break scan** as Phase B proxy replay applies (`wickBreakBarIndex` / `closeBreakBarIndex` from evaluation bar forward).

On the current candle tails, **most samples show `NO_BREAK`** for both manual and PAIR_ENVELOPE boundaries (insufficient post-label breakout in-window). Where breaks exist (see `out/or-asr-proxy-replay.json`), timing match is **research-only** — production BOS/CHoCH semantics unchanged.

**False break / sweep:** Not auto-classified as sweep vs true break; any wick-through-then-close-back pattern should be correlated with confirmed break flags in a future Phase D with longer forward windows.

---

## 10. Coin Comparison

| Coin | H1 med joint err sum | Notes |
|------|---------------------:|-------|
| ETH | Lowest dispersion | 1H exact match; 4H macro LSB deep miss |
| SOL | Strong 1H | 4H LSB above manual |
| BTC | Only 2 labels | 4H joint err high |
| AVAX | Worst LTF joint err | 15M/5M ACTIVE_LEG vs pair proxy mismatch |

No proxy is uniformly strong on **one coin only** for USB; LSB pain is **shared** but worst on **HTF macro** and **AVAX LTF**.

---

## 11. Timeframe Comparison

| Tier (Phase B intent) | Phase C USB | Phase C LSB |
|------------------------|-------------|-------------|
| **4H macro** | Moderate USB | **Poor LSB** (range boundary not pair min) |
| **1H PAIR_ENVELOPE** | **Excellent** | **Good when label source is PAIR_ENVELOPE** |
| **15M / 5M ACTIVE_LEG** | Weak | Weak–moderate |

Supports **OBSERVATIONAL_PATTERN**, not a validated cross-coin rule.

---

## 12. Cross-Validation

**Leave-one-coin-out** (discovery set = other 3 coins; metric = median H1 joint error sum on remaining samples):

| Held-out coin | Discovery n | Median joint err (H1) |
|---------------|------------:|----------------------:|
| AVAXUSDT | 8 | 0.62 |
| BTCUSDT | 10 | 1.19 |
| ETHUSDT | 8 | 1.50 |
| SOLUSDT | 10 | 1.70 |

Removing **AVAX** improves aggregate joint error (AVAX LTF pulls metrics up). Removing **SOL/ETH** worsens LSB median — consistent with **small-n** and **label source mix**, not overfit to a single coin.

Phase B `overfitRisk: false` **still holds** at catalog level; Phase C adds **LSB methodology** as the bottleneck, not coin-specific USB tuning.

---

## 13. PAIR_ENVELOPE Assessment

> **Is PAIR_ENVELOPE strong enough to be the base for production ASR?**

**Answer: PARTIALLY**

| Boundary | Verdict |
|----------|---------|
| USB | **Strong** cross-coin (~0.075 ATR median) |
| LSB | **Weak** (~0.72 ATR median; upward bias) |
| Joint / range | **Weak** (~30% range error; 50% narrowing) |
| Timeframes | **1H best**; 4H/15M poor for joint |
| Coins | USB broad; LSB mixed |

**Not YES** for full ASR. **Not NO** for USB component.

---

## 14. Hybrid Candidate Assessment

**Definition (research-only):**

```text
HYBRID_CANDIDATE = USB from U1_PAIR_HIGH (same as PAIR_ENVELOPE USB)
                 + LSB = min available among {L3_MAJOR_HL, L5_COUNTER_PAIR_LOW, L2_LEG_ORIGIN}
```

**Result:** Median LSB error **1.33 ATR** vs H1 **0.72 ATR**; joint error **higher**; LSB above-manual rate **75%**.

**Status:** Record as **`HYBRID_CANDIDATE`** for traceability only. **Decision code remains `ASR_PAIR_ENVELOPE_PARTIAL`**, not `ASR_HYBRID_CANDIDATE_FOUND`.

---

## 15. Manual Methodology Consistency

Phase B **AVAX tier logic** (4H macro, 1H pair, LTF leg) **explains label sources** but Phase C metrics show:

- **1H PAIR_ENVELOPE** labels align with H1 proxy when source is PAIR_ENVELOPE.
- **4H** manual LSB uses **RANGE_BOUNDARY / macro floor** → not reproduced by pair envelope.
- **LTF ACTIVE_LEG** manual bands ≠ PAIR_ENVELOPE on AVAX 15M/5M.

**Classification:** **`OBSERVATIONAL_PATTERN`** — do **not** encode as production rules yet.

If LSB is intentionally “deeper than pair min”, proxy family must include **explicit RANGE_BOUNDARY / low-pair-from** candidates in a future phase (not retrofitted to manual prices).

---

## 16. Limitations

- **n = 12** labeled samples; 4 missing LTF slots on BTC/SOL.
- **Single evaluation timestamp** per label; break/sweep needs longer forward data.
- Closest-candidate wins are **descriptive**; hypotheses are **fixed**.
- Live candle fetch → replay timestamps drift slightly vs Phase B run.
- Protected levels often **UNAVAILABLE** (L6/U6).
- No ML; LOOC is **aggregate stability**, not training.

---

## 17. Final Decision

| Code | `ASR_PAIR_ENVELOPE_PARTIAL` |
|------|-----------------------------|

**Recommended next research (not production):**

1. **LSB candidate family** for macro: explicit **range boundary / low-pair-from** (manual semantics), not pair min alone.
2. **Expand labels** (more coins, sessions, LOW-confidence review).
3. **Phase D:** forward-window break/sweep vs manual invalidation narrative.
4. Keep **USB = PAIR_ENVELOPE (U1)** as the leading partial candidate.

**Explicitly not chosen:** `ASR_HYBRID_CANDIDATE_FOUND`, `ASR_NO_RELIABLE_CANDIDATE`, production-ready ASR.
