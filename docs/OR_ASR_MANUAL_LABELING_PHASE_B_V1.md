# OR ASR Manual Labeling — Phase B V1

**Research only** · AVAX Phase A labels **unchanged** · Proxy replay run **after** labeling (no circular fitting)

## 1. Dataset coverage

| Symbol | 4H | 1H | 15M | 5M | Total |
|--------|----|----|-----|-----|------:|
| AVAX | REF | REF | REF | REF | **4/4** |
| BTC | REF | REF | MISS | MISS | **2/4** |
| ETH | REF | REF | REF | REF | **4/4** |
| SOL | REF | REF | MISS | MISS | **2/4** |
| **Total** | | | | | **12/16** |

`REFERENCE_LABEL` count: **12** · `MISSING_MANUAL_LABEL`: **4**

## 2. Missing labels

| Slot | Reason |
|------|--------|
| BTC 15M | NEUTRAL + BELOW_STRUCTURE_RANGE — no clear bullish ASR |
| BTC 5M | BEARISH MSL — no bullish active story |
| SOL 15M | BELOW_STRUCTURE_RANGE — no clear bullish ASR |
| SOL 5M | BEARISH MSL |

**Quality over completeness:** slots left empty intentionally.

## 3. Labeling consistency (AVAX tier logic)

| Tier | AVAX intent | Applied on Phase B |
|------|-------------|-------------------|
| **4H** | MAJOR_SWING USB + RANGE_BOUNDARY LSB (macro wider than spine) | BTC, ETH, SOL 4H |
| **1H** | PAIR_ENVELOPE setup (LSB often deeper than spine SL) | BTC, ETH, SOL 1H |
| **15M / 5M** | ACTIVE_LEG micro band | ETH 15M/5M; AVAX unchanged |

**Cross-coin:** Same *question* (“active bullish range USB/LSB?”) and tier *roles* reused.  
**Caveat:** BTC/SOL LTF often **not bullish** → MISSING, unlike AVAX where all four TFs were labeled. SOL 1H labeled with **LOW** confidence (NEUTRAL MSL, weak bullish story).

No `LABELING_METHOD_ISSUE` on AVAX Phase A entries.

## 4. Confidence distribution (12 reference labels)

| Confidence | Count |
|------------|------:|
| HIGH | 0 |
| MEDIUM | 10 |
| LOW | 2 (ETH 5M, SOL 1H) |

Conservative: no HIGH until methodology is validated across more sessions.

## 5. Structural sources (USB / LSB)

| Source | USB | LSB |
|--------|-----|-----|
| MAJOR_SWING | AVAX 4H, BTC/ETH/SOL 4H | — |
| RANGE_BOUNDARY | — | AVAX 4H, BTC/ETH/SOL 4H |
| PAIR_ENVELOPE | AVAX 1H, BTC/ETH/SOL 1H | same |
| ACTIVE_LEG | AVAX 15M/5M, ETH 15M/5M | same |

Protected levels not used as primary source (empty on most evaluations).

## 6. Proxy replay (Phase A + B combined)

Run: `2026-10-31T21:17:47Z` · See `out/or-asr-proxy-comparison.json`

| Proxy | Samples | Med USB err ATR | Med LSB err ATR | Struct match | Tier | Overfit |
|-------|--------:|----------------:|----------------:|-------------:|------|---------|
| SPINE_SH_SL | 12 | 1.12 | 1.33 | 0% | WEAK | no |
| **PAIR_ENVELOPE** | 12 | **0.08** | 0.72 | **25%** | **PARTIAL** | no |
| ACTIVE_LEG | 12 | 0.84 | 1.76 | 0% | WEAK | no |
| PROTECTED | 0 | — | — | — | INVALID | no |
| MAJOR_COUNTER | 11 | 0.11 | 0.99 | 0% | PARTIAL | no |

**Production decision (unchanged):** `ASR_NEEDS_MORE_RESEARCH`

## 7. Cross-coin comparison

- **PAIR_ENVELOPE** USB tracks manual labels best **cross-coin** (median ~0.08 ATR on USB).
- **LSB** errors remain large (median ~0.72–1.76 ATR) — manual LSB often **deeper/wider** than pair min/spine SL (by design, same as AVAX 1H).
- **4H macro** manual USB/LSB still poorly matched by spine; **MAJOR_COUNTER** / pair-from logic closer on HTF (consistent with Phase A AVAX 4H).

## 8. Overfit analysis

`overfitRisk: false` on all proxies after Phase B (metrics on AVAX + BTC + ETH + SOL).

Phase A AVAX-only weakness **partially generalized**: PAIR_ENVELOPE improves vs AVAX-only medians but **not** STRONG_CANDIDATE.

## 9. Methodology issues

1. **Bullish ASR prerequisite** — many LTF slots are NEUTRAL/BEARISH; MISSING is frequent (expected).
2. **LSB depth rule** is discretionary (AVAX 1H pattern); not fully encoded without arbitrary thresholds.
3. **Wick vs close** not in schema — documented in `notes` only.
4. **ETH 5M / SOL 1H** LOW confidence — borderline micro/neutral structures.

## 10. Recommendation

```text
CONTINUE_TO_PHASE_C
```

with parallel track:

```text
LABELING_METHOD_NEEDS_REFINEMENT
```

for **LSB selection rules** (not USB) before any production ASR proxy.

**Not** `INSUFFICIENT_DATA` — 12/16 labels suffice for cross-coin replay.

---

## Phase C criteria check

| Criterion | Met? |
|-----------|------|
| ≥3 coins with reference labels | Yes (4 coins, 12 labels) |
| Repeatable labeling principle | Partial — tier logic yes; LSB depth still discretionary |
| No blatant cross-coin inconsistency | Mostly — SOL 1H LOW flagged |
| Comparable proxy replay | Yes |
| Overfit control | Yes |

---

## Artifacts

- Dataset: `opportunity-radar-asr-manual-dataset.ts`
- Probe (structure only): `scripts/or-asr-phase-b-structure-probe.ts`
- JSON: `out/or-asr-manual-labels.json`, `or-asr-proxy-replay.json`, `or-asr-proxy-comparison.json`
