# Opportunity Radar — AVAX TradingView maroon dashed levels vs MSL SH/SL

**Status:** Research only (2026-10-31). No production changes.

**Update:** Manual maroon lines are formalized as **Active Structural Range (ASR)** in [OR_ASR_ACTIVE_STRUCTURAL_RANGE_RESEARCH_V1.md](./OR_ASR_ACTIVE_STRUCTURAL_RANGE_RESEARCH_V1.md).

## A. Origin

**The maroon/dark-red dashed horizontal levels are not implemented in this repository.**

Evidence from code search:

| Area | Dashed horizontals | Maroon / dark-red for structure |
|------|-------------------|----------------------------------|
| `opportunity-radar-charts.ts` | SH/SL only | Blue `#5b9cf5` (SH), pink `#c678dd` (SL) |
| `market-structure-ui-chart.ts` | Protected, break, liquidity, HTF | Blue protected, purple HTF — no maroon spine band |
| `market-structure-chart-overlay.ts` | `addProtectedLines`, break refs | Categories PROTECTED / HTF_CONTEXT / LIQUIDITY |
| Pine / TradingView scripts | — | **No `.pine` files in repo** |

Opportunity Radar SH/SL come from **`describeLocationForSnapshot`** → latest confirmed **MSL-9F external spine** swings (`referenceSh` / `referenceSl`), drawn via `buildChartAnnotationPlan` (`opportunity-radar-chart-annotations.ts`).

MSL also computes **Protected High / Protected Low** candidates (`snapshot.protected.protectedHighs/Lows`, MSL-9F protected registry) and renders them as **blue** dashed lines in the Market Structure UI when “Protected” visibility is on — not maroon, and **not wired to Opportunity Radar**.

**Conclusion:** Maroon dashed lines on your TradingView AVAX charts are almost certainly from an **external TradingView indicator, Pine script, or manual drawing preset** not present in `kripto-projects`. Their exact formula cannot be verified from this repo alone.

## B. Definition (hypothesis vs repo)

| Concept | In repo? | Meaning |
|---------|----------|---------|
| **MSL SH / SL (OR)** | Yes | Latest confirmed external spine high/low at evaluation bar |
| **Protected High / Low** | Yes (MSL UI) | Separate MSL-9F protected registry; may differ from spine; often empty on AVAX at E |
| **Maroon TV dashed pair** | **No** | Unknown — visually a **per-timeframe upper/lower horizontal band** |

Best descriptive label until Pine is identified: **“unverified active range / boundary pair (external TV)”** — not proven to equal SH/SL or Protected levels.

## C. Relationship to MSL SH/SL

They are **not guaranteed to be the same series**:

- **Same semantics when** latest spine SH/SL equals the TV upper/lower (within tick tolerance).
- **Different semantics when** TV upper reflects an **older/larger swing** (e.g. prior HH in a HIGH pair) while spine SH is a **later LH** on the same TF.

Live probe (`scripts/or-avax-maroon-boundary-probe.ts` → `out/or-avax-maroon-boundary-probe.json`, Binance futures AVAXUSDT at last closed bar per TF):

| TF | TV upper | OR SH | Δ upper | TV lower | OR SL | Δ lower |
|----|----------|-------|---------|----------|-------|---------|
| 4H | 9.029 | 8.641 | −0.388 | 8.283 | 8.396 | +0.113 |
| 1H | 8.630 | 8.641 | +0.011 | 8.260 | 8.396 | +0.136 |
| 15M | 8.648 | 8.586 | −0.062 | 8.413 | 8.567 | +0.154 |
| 5M | 8.631 | 8.618 | −0.013 | 8.531 | 8.567 | +0.036 |

Notes:

- **1H / 5M upper** ≈ OR SH (≈1–13 ticks) — could be **same level, different color** on TV.
- **4H upper (9.029)** ≈ **latest HIGH pair `fromPrice` 9.082** (Δ ≈ +0.053), **not** spine SH 8.641 — suggests TV band may use **range / prior structural extreme**, not current spine high.
- **Lowers** on 1H/15M/4H do **not** match OR SL tightly; protected arrays were **empty** on all four TFs at E.
- OR SH/SL and spine prices **coincide** on this probe (by design of location builder).

**Mathematical relation:** Partial correlation on some TFs; **not a single identity transform** across the MTF stack.

## D. LONG usefulness (conceptual comparison)

| Use case | MSL SH/SL | Dashed boundary (TV, unverified) | Better (evidence today) |
|----------|-----------|----------------------------------|-------------------------|
| Structure detection | Authoritative MSL spine + HH/HL/LH/LL pairs | Unknown rule | **SH/SL (repo)** |
| Location | `ABOVE/BELOW/UPPER/LOWER_STRUCTURE_REGION` vs spine band | Wider on 4H in screenshot (~8.28–9.03 vs ~8.40–8.64) | **Depends on definition** — wider 4H band ≠ current OR location |
| Breakout reference | BOS/CHoCH vs confirmed structure; 4H HTF break uses MSL refs | Hypothesis: “close above upper boundary” | **SH/SL + BOS** in production; boundary **unverified** |
| Invalidation | Spine SL + research copy on `BELOW_STRUCTURE_RANGE` | Lower dashed level | **SH/SL** until boundary source is defined |
| Entry timing | 5M/15M spine + LONG REVIEW narratives | LTF upper/lower near price (~8.53–8.63 on 5M) | **Plausible supplement** if boundaries = local range — **needs proof** |
| Top-down LONG review | 4H long context, 1H/15M/5M descriptive | Story: “inside 4H range, test 1H upper” | **Dual framing interesting** only if boundaries are **formally defined** |

Both can coexist **if** boundaries are labeled separately and never silently aliased to SH/SL (avoids contradictory location vs break rules).

## E. AVAX screenshots (dashed levels only)

Assuming price ≈ **8.60–8.61**:

| TF | TV upper | TV lower | Reading (dashed only) |
|----|----------|----------|------------------------|
| 4H | ~9.03 | ~8.28 | Price **inside** a wide macro band; **below** upper by ~4–5%; **above** lower — “mid/upper half of larger range” |
| 1H | ~8.63 | ~8.26 | Price **just under** upper boundary (~2 ticks in probe data) — “upper-band test / resistance zone” |
| 15M | ~8.65 | ~8.41 | Price **between** bounds, closer to upper — short-term range with bullish press toward ceiling |
| 5M | ~8.63 | ~8.53 | Narrow envelope; price **mid-upper** — micro range, approaching upper |

MTF narrative (hypothesis only): **4H range containment** + **1H/15M/5M upper-boundary approach** aligns with a **top-down “test resistance then confirm”** story — but this is **not validated** against a known algorithm here.

## F. Recommended research sequence (hypothesis)

```text
Price below upper boundary → test → break/close above → hold/retest → LTF bullish → entry review
```

**Supported in repo today:** Only as **manual discretionary** flow in LONG REVIEW copy — **not** as boundary-driven rules.

**Requires:** Identification of TV maroon source + replay study (similar to 1H SETUP / 15M PULLBACK research modules).

## G. Recommendation

**4. INSUFFICIENT EVIDENCE — RESEARCH MORE**

Do **not** replace SH/SL. Do **not** add production “structural boundaries” until:

1. TradingView indicator/Pine name and logic are documented (inputs, swing lookback, protected vs spine).
2. Replay compares boundary vs SH/SL for LONG location / break / invalidation outcomes on AVAX + universe.

If TV source is confirmed as **MSL-9F spine only**, outcome collapses to **KEEP SH/SL ONLY** (styling difference). If confirmed as **protected or pair-envelope**, reconsider **KEEP SH/SL + ADD STRUCTURAL BOUNDARIES** as a **separate, labeled** research layer.

## H. Confidence

**LOW** on origin and exact definition (external TV).

**MEDIUM** that maroon levels are **not identical** to OR SH/SL on all TFs (4H counterexample).

**HIGH** that this repository **does not currently render** maroon dashed structural bands on Opportunity Radar.

---

## Artifacts

- Probe: `scripts/or-avax-maroon-boundary-probe.ts`
- Output: `out/or-avax-maroon-boundary-probe.json`
- Classifiers: `src/opportunity-radar/opportunity-radar-maroon-boundary-research.ts`
- Tests: `src/opportunity-radar/__tests__/opportunity-radar-maroon-boundary-research.test.ts`
