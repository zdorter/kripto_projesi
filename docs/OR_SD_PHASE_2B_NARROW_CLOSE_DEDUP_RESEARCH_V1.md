# OR S/D Phase 2B — Close-Based Narrow Zone + Dedup Research V1

**Wave Scanner — research only (no production S/D, MSL, ASR, LONG, UI, commit/push)**

- **Run:** `2026-11-05T08:58:12.721Z`
- **Code:** `src/opportunity-radar/opportunity-radar-supply-demand-phase2b-research.ts`
- **Runner:** `npx tsx scripts/or-sd-phase-2b-research.ts`
- **Output:** `out/or-sd-phase-2b-research.json`
- **Tests:** `npx tsx --test src/opportunity-radar/__tests__/opportunity-radar-supply-demand-phase2b-research.test.ts`

> **Note:** Phase 2B user prompt arrived truncated at “# 1. ÇOK ÖNEMLİ”. This pass implements the stated goal (close-based **narrow** zones + dedup on the **Phase 2A–recommended narrowed grid**), with the same causal/validation split and no production wiring.

---

## Problem (from Phase 2A)

| Source | Median width (2A) | User design target |
|--------|-------------------|--------------------|
| PIVOT_STRUCTURE | ~1.00 ATR | Close-based, **narrow** S/D |
| IMPULSE_ORIGIN | ~1.11 ATR | Same |

Phase 2B asks: **minimum width that still preserves structural linkage and reaction behavior.**

---

## Narrowed detection grid (Phase 2A → 2B)

| Family | Triggers kept |
|--------|----------------|
| **PIVOT_STRUCTURE** | `PS_PRE_HL_LOW`, `PS_PRE_LH_HIGH` only |
| **IMPULSE_ORIGIN** | `B2_1_5_ATR` only; `O1` last opposite + `O2` base length **1–2** |

Inputs unchanged: candles, read-only MSL @ `E`, ATR from OR swing config.

---

## Close-based narrow geometries (research IDs)

| ID | Definition (detection-time, causal) |
|----|-------------------------------------|
| `NC_DEMAND_CLOSE_TO_OPEN` | Demand: `[close, open]` on anchor (bearish preferred) |
| `NC_SUPPLY_CLOSE_TO_OPEN` | Supply: `[close, open]` on anchor (bullish preferred) |
| `NC_CLOSE_BAND_002_ATR` | Asymmetric band: 0.02 ATR below/above **close** (demand/supply) |
| `NC_CLOSE_BAND_005_ATR` | 0.05 ATR |
| `NC_CLOSE_BAND_010_ATR` | 0.10 ATR |
| `NC_BODY_CLOSE_HALF` | Half-body toward **close** (demand: body low→close; supply: close→body high) |
| `NC_BASE_CLOSES_ENVELOPE` | Min/max **close** over base window |
| `NC_BASE_CLOSES_BAND_005` | Close envelope ± 0.05 ATR |
| `REF_A2_BODY` | Full body on same anchor (2A-style reference on **2B grid**) |

**Validation metrics:**

- **Wick** — same as Phase 2A (`validateZone`)
- **Close-touch** — revisit when **close** re-enters zone (`validateZoneCloseTouch`)

---

## Dedup policies (research)

| Policy | Rule |
|--------|------|
| `DEDUP_NONE` | Raw multi-geometry emission |
| `DEDUP_ORIGIN_BAR_NARROWEST` | One zone per (symbol, TF, family, type, origin, created bar); keep **smallest width** (causal) |
| `DEDUP_OVERLAP_IOU_50_SAME_TYPE` | Same bar + IoU ≥ 0.5 → keep narrowest |
| `DEDUP_OVERLAP_IOU_80_SAME_TYPE` | IoU ≥ 0.8 → keep narrowest |

Cross-family merge **not** applied (PIVOT vs IMPULSE stay separate).

---

## Results vs Phase 2A baseline

| Metric | Phase 2A (full grid) | Phase 2B (raw, all geometries) | Phase 2B + origin narrowest dedup |
|--------|----------------------|--------------------------------|-----------------------------------|
| Zone count | 127,469 | **63,124** | **5,361** |
| Median width | ~1.0–1.1 ATR | **0.19 ATR** | **0.04 ATR** |
| Revisit (wick) | ~69–74% | ~70% (similar triggers) | — |
| Revisit (close-touch) | n/a | **52.6%** | **29.2%** |
| Med reaction (wick) | ~1.40 ATR | ~1.42 ATR | — |
| Med reaction (close-touch) | n/a | **0.64 ATR** | **0.44 ATR** |
| Break (close) | ~75–82% | **86.9%** | **85.5%** |
| Lookahead | PASS | **PASS** (0 fail) | **PASS** |

**Width goal:** Close-based boxes cut median width by **~5×** (raw) vs 2A; **~25×** with per-origin narrowest dedup.

**Tradeoff:** Close-touch revisit drops (narrow zones + close-only touch). Wick-based revisit stays in the 2A ballpark — zones are still **visited**, but close-based interaction is stricter.

---

## Best geometry by family (close-touch + width)

### PIVOT_STRUCTURE

| Geometry | Med width ATR | Revisit close | Med reaction close | Break |
|----------|---------------|---------------|--------------------|-------|
| `NC_SUPPLY_CLOSE_TO_OPEN` | 0.42 | 62.3% | 0.75 | 72.4% |
| `NC_DEMAND_CLOSE_TO_OPEN` | 0.43 | 60.8% | 0.75 | 70.8% |
| `REF_A2_BODY` | 0.43 | 61.6% | 0.75 | 71.6% |
| `NC_CLOSE_BAND_010_ATR` | 0.20 | 55.4% | 0.70 | 71.4% |
| `NC_CLOSE_BAND_002_ATR` | 0.04 | 30.2% | 0.46 | 74.1% |

**Pivot takeaway:** **Close-to-open** (~0.42 ATR) matches **REF_A2_BODY** width on this grid but is explicitly **close-anchored**; pin bands (0.02 ATR) are too thin for close-touch revisit.

### IMPULSE_ORIGIN

| Geometry | Med width ATR | Revisit close | Med reaction close | Break |
|----------|---------------|---------------|--------------------|-------|
| `NC_SUPPLY_CLOSE_TO_OPEN` | 0.42 | 63.2% | 0.75 | 87.2% |
| `NC_DEMAND_CLOSE_TO_OPEN` | 0.48 | 63.7% | 0.71 | 87.1% |
| `REF_A2_BODY` | 0.45 | 63.5% | 0.73 | 87.1% |
| `NC_BASE_CLOSES_BAND_005` | 0.10 | 57.2% | 0.65 | 90.5% |
| `NC_CLOSE_BAND_002_ATR` | 0.04 | 31.5% | 0.45 | 91.0% |

**Impulse takeaway:** Same **close-to-open** story; break rate remains **high (~87%)** vs pivot (~72%).

---

## Dedup comparison

| Policy | Zones | Med width ATR | Revisit close | Reaction close | Break |
|--------|-------|---------------|---------------|----------------|-------|
| NONE | 63,124 | 0.19 | 52.6% | 0.64 | 86.9% |
| **ORIGIN_NARROWEST** | **5,361** | **0.04** | 29.2% | 0.44 | 85.5% |
| IOU 50% | 18,729 | 0.10 | 43.4% | 0.57 | 83.8% |
| IOU 80% | 22,671 | 0.10 | 45.9% | 0.59 | 83.4% |

**Recommendation:** Use **`DEDUP_ORIGIN_BAR_NARROWEST`** for cardinality when exploring lifecycle; use **IOU 50%** if slightly higher close-touch revisit is needed without exploding zone count.

---

## Timeframe (all families, raw)

| TF | Zones | Med width ATR | Revisit close |
|----|-------|---------------|---------------|
| 4H | 15,626 | 0.19 | 49.2% |
| **1H** | 15,316 | 0.17 | **56.2%** |
| 15M | 17,260 | 0.20 | 51.5% |
| 5M | 14,922 | 0.17 | 53.7% |

**1H** remains strongest for close-touch revisit (consistent with Phase 2A reaction story).

---

## Lookahead

Truncated series `candles[0..cut]` vs full series for zones with `createdAtBar === cut`: **PASS**, 0 mismatches (cuts 100 / 150 / 200 across universe).

---

## Phase 2B executive summary

```
S/D PHASE 2B — NARROW CLOSE + DEDUP

Design alignment:
- Median width: 2A ~1.0 ATR → 2B ~0.19 ATR (raw) / ~0.04 ATR (origin narrowest dedup)
- Close-based: NC_* geometries anchor on close / close-to-open / close envelopes

Best geometry (research score, close-touch):
- NC_SUPPLY_CLOSE_TO_OPEN / NC_DEMAND_CLOSE_TO_OPEN (~0.42 ATR, ~61–63% close revisit on pivot/impulse)

Best dedup (causal):
- DEDUP_ORIGIN_BAR_NARROWEST (5,361 zones) or DEDUP_OVERLAP_IOU_50 for balance

Weakness:
- Close-touch metrics lower than wick; ultra-narrow 0.02 ATR bands weak for close revisit
- Impulse break rate still ~87%

Lookahead: PASS

Production implementation allowed? NO
```

---

## Next (Phase 2C suggestion — not implemented)

- Pick **one** production candidate: e.g. `NC_*_CLOSE_TO_OPEN` + `DEDUP_OVERLAP_IOU_50` on 1H
- Lifecycle (fresh → tested → broken) research
- Still **no chart rectangles** until lifecycle validated
