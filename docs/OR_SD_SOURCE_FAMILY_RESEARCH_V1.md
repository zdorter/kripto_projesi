# OR S/D Source Family Research V1

**Wave Scanner — Supply/Demand Phase 2A (research only)**

- **Generated:** 2026-11-05 (UTC run `2026-11-05T08:47:16.279Z`)
- **Dataset:** Opportunity Radar closed-candle replay, 9 symbols × 4 timeframes (4H, 1H, 15M, 5M)
- **Machine output:** `out/or-sd-source-family-research.json` (127,469 zone records; full per-zone validation)
- **Code:** `src/opportunity-radar/opportunity-radar-supply-demand-research.ts`
- **Runner:** `npx tsx scripts/or-sd-source-family-research.ts`
- **Tests:** `npx tsx --test src/opportunity-radar/__tests__/opportunity-radar-supply-demand-research.test.ts`

## Scope and constraints

| Allowed inputs | Forbidden |
|----------------|-----------|
| Candle OHLCV | MSL engine changes |
| Read-only MSL snapshot at bar (`buildMarketStructureSnapshotAtBar`) | ASR / LONG Review / alerts / scores |
| Existing swing/pivot, BOS, significance bands (read-only) | Production S/D UI, lifecycle, chart rectangles |
| ATR from existing swing config | Merging overlapping candidates |

**Detection vs validation:** Zone geometry and `createdAtBar` use only candles `[0..createdAtBar]` and MSL at that bar. Post-creation metrics (`revisitCount`, `reactionAtrMax`, `penetrationDepthAtr`, `brokenByClose`) use **validation** data only.

**Look-ahead test:** For cut bars 100 / 150 / 200 (where series length permits), zones with `createdAtBar === cut` from `candles[0..cut]` must match fingerprint (family, candidate, geometry, bounds, origin) of zones with `createdAtBar <= cut` from the full series. **Result: PASS** (0 mismatches across all symbol×TF checks in this run).

**Duplicates:** PIVOT_STRUCTURE and IMPULSE_ORIGIN outputs are **not** merged; overlapping regions remain separate records.

---

## Source families (research IDs)

### PIVOT_STRUCTURE

Pivot / structure-based demand/supply. Each **candidate** is emitted separately (not merged):

| Candidate ID | Side | Idea |
|--------------|------|------|
| `PS_MEANINGFUL_SWING_LOW` / `_HIGH` | Demand / Supply | Confirmed meaningful swing pivot |
| `PS_PRE_HL_LOW` / `PS_PRE_LH_HIGH` | Demand / Supply | Bar before first HL / LH pair in MSL trend context |
| `PS_PRE_BOS_UP_LOW` / `PS_PRE_BOS_DOWN_HIGH` | Demand / Supply | Last opposite swing before bullish/bearish BOS event |
| `PS_PRE_DISPLACEMENT_LOW` / `_HIGH` | Demand / Supply | Pivot before leg meeting minimum ATR displacement (same leg scan as impulse, used as pivot trigger) |

**Geometries (per candidate):**

- `A1_WICK_RANGE` — pivot candle full range  
- `A2_BODY` — pivot candle body  
- `A3_PIVOT_TO_EXTREME` — pivot price → next confirmed swing extreme (causal: next swing known only after it confirms at `createdAtBar`)

### IMPULSE_ORIGIN

Impulse / origin-based zones: **base → strong displacement**.

**Displacement thresholds (research):**

| ID | Rule |
|----|------|
| `B1_1_0_ATR` | Leg size ≥ 1.0 × ATR at leg end |
| `B2_1_5_ATR` | ≥ 1.5 × ATR |
| `B3_2_0_ATR` | ≥ 2.0 × ATR |
| `B4_SIGNIFICANCE` | Existing `classifyStructureSignificanceBand` ∈ {LOCAL, STRUCTURAL, EXTENDED} (unchanged) |

**Origin geometries:**

- `O1_LAST_OPPOSITE_CANDLE` — last opposite-color candle before impulse  
- `O2_BASE_RANGE` — consecutive base candles (1–4 variants in `candidateId`)  
- `O3_FULL_CANDLE` / `O3_BODY` / `O3_WICK_RANGE` on O1/O2 anchors  

---

## Aggregate results (full universe)

| Source | Zone count | Median width (ATR) | Revisit rate | Median reaction (ATR) | Break rate | Lookahead | Readiness* |
|--------|------------|--------------------|--------------|------------------------|------------|-----------|------------|
| **PIVOT_STRUCTURE** | 16,332 | 1.00 | 73.8% | 1.40 | 75.2% | **PASS** | PROMISING |
| **IMPULSE_ORIGIN** | 111,137 | 1.11 | 68.0% | 1.41 | 82.3% | **PASS** | PROMISING |

\*Readiness is **research classification only** — not production-ready (see below).

### Comparison table (spec §18)

| Source | Best Geometry† | Detection Quality | Reaction | Stability | Lookahead | Status |
|--------|----------------|-------------------|----------|-----------|-----------|--------|
| PIVOT_STRUCTURE | A1_WICK_RANGE (count) | 16,332 zones · med width 1.00 ATR | revisit 73.8% · med reaction 1.40 ATR | break 75.2% | PASS | PROMISING |
| IMPULSE_ORIGIN | O3_WICK_RANGE (count) | 111,137 zones · med width 1.11 ATR | revisit 68.0% · med reaction 1.41 ATR | break 82.3% | PASS | PROMISING |

†“Best geometry” in JSON is **mode by zone count**. Quality-oriented picks from validation (this doc):

- **PIVOT_STRUCTURE:** `A2_BODY` — highest revisit (77.0%); `A3_PIVOT_TO_EXTREME` — lowest false-reaction hint rate (~46.3% vs ~66% for A2_BODY).  
- **IMPULSE_ORIGIN:** `O1_LAST_OPPOSITE_CANDLE` / `O3_FULL_CANDLE` — highest revisit (~72.9%); `O2_BASE_RANGE` — lowest false-reaction hint (~47.9%) but lower revisit (~65.3%).

### Cross-source comparison

| Metric | PIVOT_STRUCTURE | IMPULSE_ORIGIN | Notes |
|--------|-----------------|----------------|-------|
| Zone count | Lower (~13% of total) | Much higher (~87%) | Impulse emits B×O×base permutations |
| Median width | ~1.0 ATR | ~1.1 ATR | Similar scale |
| Revisit rate | **Higher** (73.8%) | 68.0% | Pivot zones re-tested more often |
| Median reaction | ~1.40 ATR | ~1.41 ATR | Comparable bounce size when reaction occurs |
| Break rate | **Lower** (75.2%) | **Higher** (82.3%) | Impulse origins more often closed through |
| False-reaction hint | ~57–66% (geometry-dependent) | ~48–61% | Heuristic: revisit without sustained reaction |
| Lookahead | PASS | PASS | Causal geometry stable on truncated series |
| Timeframe consistency | Best reaction on **1H** (med ~1.90 ATR) | Best reaction on **1H**; weakest med reaction **5M** (~1.07 ATR) both families |

---

## Timeframe breakdown

| TF | PIVOT zones | PIVOT med width ATR | IMPULSE zones | IMPULSE med width ATR |
|----|-------------|---------------------|---------------|------------------------|
| 4H | 4,194 | 1.05 | 28,060 | 1.12 |
| 1H | 4,047 | 0.98 | 27,068 | 1.06 |
| 15M | 4,374 | 0.97 | 30,259 | 1.13 |
| 5M | 3,717 | 1.00 | 25,750 | 1.11 |

**Validation highlights by TF (median reaction ATR / revisit / break):**

| TF | PIVOT med reaction | PIVOT revisit | IMPULSE med reaction | IMPULSE revisit |
|----|--------------------|---------------|----------------------|-------------------|
| 4H | 1.46 | 68.5% | 1.48 | 65.2% |
| **1H** | **1.90** | **80.1%** | **1.91** | **74.7%** |
| 15M | 1.34 | 73.8% | 1.40 | 66.0% |
| 5M | 1.08 | 73.0% | 1.07 | 66.4% |

**1H** is the strongest shared timeframe for reaction magnitude; **5M** shows the weakest median reactions for both families.

---

## Best candidates (validation-led, not production choice)

### PIVOT_STRUCTURE

| Rank | Candidate | n | Med reaction ATR | Revisit | Caveat |
|------|-----------|---|------------------|---------|--------|
| 1 | `PS_PRE_BOS_UP_LOW` | 318 | 1.86 | 86.5% | Small sample |
| 2 | `PS_PRE_HL_LOW` | 1,800 | 1.48 | 70.9% | Balanced |
| 3 | `PS_PRE_DISPLACEMENT_*` | ~2,770 each | ~1.39–1.43 | ~67–72% | Symmetric high/low |

**Suggested research focus:** `PS_PRE_HL_LOW` / `PS_PRE_LH_HIGH` + geometry `A2_BODY` or `A1_WICK_RANGE` (revisit vs false-reaction tradeoff).

### IMPULSE_ORIGIN

| Rank | Candidate pattern | Med reaction ATR | Caveat |
|------|-------------------|------------------|--------|
| Top | `B4_SIGNIFICANCE` + base-2 + `O3_BODY` | ~1.45 | Break rate ~88% |
| Alt | `B2_1_5_ATR` + `O2_BASE_RANGE` (base 1) | ~1.44 | Fewer zones than B4 grid |
| Revisit | `O1_LAST_OPPOSITE_CANDLE` (any B) | ~1.41 | Matches classic “last opposite candle” story |

**B1 vs B2 vs B3:** Stricter ATR thresholds reduce count but do not clearly improve median reaction in aggregate; **B2 (1.5 ATR)** is a reasonable middle research default. **B4** aligns with existing significance taxonomy but still produces very high break rates.

---

## Candidate quality metrics (per zone in JSON)

Each zone includes `validation`:

- **structuralRelevance** — tied to MSL swing/BOS/displacement context at detection  
- **displacementAfterOriginAtr** — post-origin move before first revisit (validation)  
- **revisitCount** — touches after price leaves zone  
- **reactionAtrMax** — ATR-normalized reaction from zone boundary on revisit  
- **penetrationDepthAtr** — how deep price entered the zone  
- **brokenByClose** — close beyond far boundary  
- **falseReactionHint** — revisit with weak follow-through (research heuristic)

`confidence` is **candidate quality** at detection (0–1), not trading confidence.

---

## Production readiness (research labels)

| Source | Label | Rationale |
|--------|-------|-----------|
| PIVOT_STRUCTURE | **PROMISING** | Causal PASS, strong revisit, moderate reactions; high break rate and false-reaction hints remain |
| IMPULSE_ORIGIN | **PROMISING** | Causal PASS, similar reactions, useful origin stories; very high zone cardinality and break rate |

**PROMISING ≠ production-ready.** No enum wiring, UI, lifecycle, or LONG integration in Phase 2A.

---

## S/D SOURCE FAMILY RESEARCH V1 (executive summary)

```
S/D SOURCE FAMILY RESEARCH V1

PIVOT_STRUCTURE
- Best candidate: PS_PRE_HL_LOW / PS_PRE_LH_HIGH (balance); PS_PRE_BOS_* for max reaction (low n)
- Best geometry: A2_BODY (revisit) or A1_WICK_RANGE (width vs break tradeoff)
- Best timeframe: 1H (med reaction ~1.90 ATR, revisit ~80%)
- Weakness: ~75% break by close; false-reaction hints ~52–66% on top candidates
- Lookahead: PASS
- Status: PROMISING (research only)

IMPULSE_ORIGIN
- Best candidate: B2_1_5_ATR or B4_SIGNIFICANCE with O1 or O2_BASE (1–2 candles)
- Best geometry: O1_LAST_OPPOSITE_CANDLE (revisit) / O3_BODY (density)
- Best timeframe: 1H; avoid over-interpreting 5M (weak med reaction)
- Weakness: ~87% of all zones — noisy; ~82% break rate; combinatorial explosion
- Lookahead: PASS
- Status: PROMISING (research only)

Cross-source comparison:
PIVOT_STRUCTURE is sparser, revisited more often, and breaks slightly less often than IMPULSE_ORIGIN.
Reaction magnitudes are similar (~1.4 ATR median). Impulse family needs dedup/threshold tuning before any UI.

Recommendation:
Proceed to Phase 2B with narrowed research grids (PIVOT: HL/LH + A1/A2; IMPULSE: B2 + O1/O2 base 1–2 only).
Re-run lookahead on longer history and add per-symbol stability tables before production enum design.

Production implementation allowed?
NO
```

---

## Next steps (not done in 2A)

- Chart rectangles / green-red S/D UI  
- Production source enum and lifecycle  
- Overlap merge policy  
- LONG Review / alert integration  

**No commit/push** per phase charter unless explicitly requested.
