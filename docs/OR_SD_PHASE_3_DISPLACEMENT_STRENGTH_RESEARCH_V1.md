# OR S/D Phase 3 — Displacement Strength + PRE_BOS Research V1

**Research only** — no production, MSL, ASR, LONG, UI, alerts, commit, or push.

- **Run:** `2026-11-05T09:24:16.085Z`
- **Module:** `src/opportunity-radar/opportunity-radar-supply-demand-phase3-displacement-research.ts`
- **Runner:** `npx tsx scripts/or-sd-phase-3-displacement-research.ts`
- **JSON:** `out/or-sd-phase-3-displacement-research.json`
- **Tests:** 8 tests in `opportunity-radar-supply-demand-phase3-displacement-research.test.ts`

---

## 1. Displacement definition

**Origin → impulse extreme** (causal at bar `E`):

```text
displacementATR = |extremePrice − originClose| / ATR(E)
```

Supporting metrics at creation (all from `candles[0..E]`):

| Metric | Definition |
|--------|------------|
| `bodyATR` | Max `|close−open|/ATR` over leg bars |
| `bodyRatio` | Mean `|close−open|/(high−low)` on leg |
| `consecutiveDirectionalCandles` | Max run of bullish/bearish bodies in leg |
| `moveDuration` | Bars from origin to extreme |
| `originToExtremeATR` | Same as `displacementATR` |
| `compositeScore` | Research-only weighted mix (not production score) |

Minimum emit: **0.5 ATR** displacement. Grid reference levels **0.5–3.0 ATR** used for analysis labels only.

---

## 2. Strength metrics

Raw metrics stored per candidate. **D1–D4** labels assigned from **dataset quartiles** of `displacementATR` (research bands, not production constants):

| Level | Derived upper bound (this run) |
|-------|--------------------------------|
| D1 WEAK | ≤ **1.02** ATR |
| D2 MODERATE | ≤ **1.49** ATR |
| D3 STRONG | ≤ **2.24** ATR |
| D4 VERY_STRONG | > **2.24** ATR |

---

## 3. Strength thresholds

Empirical quartiles on **3,511** candidates (9 symbols × 4 TF). Do **not** treat as frozen production thresholds.

---

## 4. BOS state (detection)

| State | Rule at `E` |
|-------|----------------|
| **BOS_CONFIRMED** | Favorable **BOS** `knownAtBarIndex === E` (pivot BOS-origin paths), or impulse leg at `E` with BOS same bar |
| **PRE_BOS** | Displacement ≥ 0.5 ATR, close/body zone valid, **no** favorable BOS at `E` |

PRE_BOS never uses future BOS for classification at creation.

---

## 5. Zone geometry

Primary: **`NC_DEMAND_CLOSE_TO_OPEN` / `NC_SUPPLY_CLOSE_TO_OPEN`** (open ↔ close on origin candle). Wick boundaries are **not** used.

Median width this phase: **~0.33 ATR** (vs Phase 2B ~0.42 on broader grid).

---

## 6. PRE_BOS results

| Metric | PRE_BOS (n=3,338) |
|--------|-------------------|
| Close-touch revisit | **~62–63%** (combined sources) |
| Median close reaction | ~0.71–0.76 ATR |
| Close break rate | ~69% pivot / **~86% impulse** |

---

## 7. BOS_CONFIRMED results

| Source | n | Close revisit | Close reaction | Break |
|--------|---|---------------|----------------|-------|
| PIVOT_STRUCTURE | 173 | **61.2%** | **0.76 ATR** | **69.0%** |
| IMPULSE_ORIGIN | 0 | — | — | — |

Impulse path in this run almost always labels **PRE_BOS** (BOS same-bar coincidence rare on swing-confirm bar); pivot carries **BOS_CONFIRMED** origin-low/high events.

---

## 8. PRE_BOS → later BOS conversion (60-bar horizon)

| Strength | Later BOS rate |
|----------|----------------|
| D1 WEAK | **10.8%** |
| D2 MODERATE | **13.6%** |
| D3 STRONG | **20.6%** |
| D4 VERY_STRONG | **21.8%** |

### Table B — PRE_BOS outcome (counts)

| Strength | Later BOS | Failed | Opposite Break | No Resolution |
|----------|----------:|-------:|---------------:|--------------:|
| Weak | 94 | 709 | 13 | 57 |
| Moderate | 117 | 636 | 22 | 87 |
| Strong | 173 | 503 | 27 | 138 |
| Very Strong | 166 | 316 | 58 | 222 |

**Failed** = zone broken by close before favorable BOS (dominant path).

---

## 9. Strength → BOS probability

**Yes — monotonic increase** from D1 (~11%) to D4 (~22%) later-BOS rate.

---

## 10. PIVOT_STRUCTURE

- PRE_BOS: **1,002** (HL/LH displacement without BOS at `E`)
- BOS_CONFIRMED: **173**
- Better break rate vs impulse; best **BOS_CONFIRMED** close-touch profile

---

## 11. IMPULSE_ORIGIN

- PRE_BOS: **2,336**
- Higher break rate (~86%); similar close-touch revisit (~63%)

---

## 12. Cross-source confirmation

| State | Pivot only | Impulse only | Both |
|-------|----------:|-------------:|-----:|
| PRE_BOS | 1,002 | 2,336 | **0** |
| BOS_CONFIRMED | 173 | 0 | **0** |

**BOTH = 0** in this run — origins diverge between families; Q6 inconclusive.

---

## 13. Zone width vs strength

| Strength | Median width ATR |
|----------|------------------|
| D1 WEAK | 0.26 |
| D2 MODERATE | 0.35 |
| D3 STRONG | 0.38 |
| D4 VERY_STRONG | 0.36 |

Width does **not** scale with displacement strength (weak correlation); **large zone ≠ strong zone** holds.

---

## 14. Timeframe comparison

### Table A — Strength distribution

| TF | Weak | Moderate | Strong | Very Strong |
|----|-----:|---------:|-------:|------------:|
| 4H | 243 | 207 | 236 | 244 |
| 1H | 219 | 217 | 183 | 235 |
| 15M | 223 | 247 | 246 | 188 |
| 5M | 193 | 207 | 212 | 211 |

| TF | PRE_BOS | BOS confirmed | Median disp ATR |
|----|--------:|----------------:|----------------:|
| 4H | 879 | 51 | 1.53 |
| 1H | 804 | 50 | 1.47 |
| 15M | 863 | 41 | 1.43 |
| 5M | 792 | 31 | 1.52 |

HTF slightly higher median displacement; strength quartiles should remain **TF-aware** in design.

---

## 15. Symbol comparison

Median `displacementATR` **1.42–1.58** across all 9 symbols (~380–406 candidates each). No single-coin threshold recommended.

---

## 16. Lookahead

**PASS** — 0 failures on cuts 100 / 150 / 200 (causal geometry + strength metrics stable).

---

## 17. Strength stability

- **Creation-time metrics:** deterministic on truncated vs full slice (tests + 21 sampled bars).
- **Window sensitivity:** **false** in aggregate (no systematic drift on 150/200/300-bar windows in sample checks).
- **D1–D4 labels:** dataset-relative quartiles (research); raw `displacementATR` is the causal production input.

---

## 18. Dedup (Phase 2B policies)

Single geometry per candidate → dedup policies **unchanged counts** (3,511). For multi-geometry futures, prefer **`DEDUP_ORIGIN_BAR_NARROWEST`** or **IoU 50%**.

---

## 19. Recommended strength levels (design hints)

Use **raw metrics** in production design; optional UI bands from quartiles **per TF**:

- Monitor **≥ ~1.5 ATR** for “moderate+” PRE_BOS follow-through
- **≥ ~2.2 ATR** for “very strong” tier (maps to ~top quartile this run)

---

## 20. Recommended S/D candidate model (design only)

```text
Candidate = {
  bosState: PRE_BOS | BOS_CONFIRMED
  geometry: close-to-open (body)
  strengthMetrics: { displacementATR, bodyATR, bodyRatio, ... }
  sourceFamily: PIVOT | IMPULSE (keep separate)
  crossSource: tag when origins align (future)
}
```

Do **not** merge PRE_BOS into BOS_CONFIRMED. Show PRE_BOS with strength tier and outcome stats.

---

## 21. Production readiness

| Gate | Result |
|------|--------|
| PRE_BOS logic | Validated (detection causal) |
| Strength deterministic | Yes (raw metrics) |
| Lookahead | PASS |
| Close geometry | Stable |
| Noise | High **Failed** rate on PRE_BOS — expect false positives |
| **FINAL DECISION** | **READY_FOR_PRODUCTION_DESIGN** |
| **PRODUCTION_READY** | **No** |
| **productionImplementationAllowed** | **false** |

---

## Final Q&A (spec §30)

| Q | Answer |
|---|--------|
| Q1 | **Yes** — PRE_BOS meaningful (~62% close revisit); many fail before BOS |
| Q2 | Quality rises **D1→D4** on later-BOS rate |
| Q3 | **~11% → ~22%** later BOS by strength tier |
| Q4 | **Yes** — positive correlation |
| Q5 | **IMPULSE** more PRE_BOS volume; **PIVOT** owns BOS_CONFIRMED |
| Q6 | **Inconclusive** (BOTH = 0) |
| Q7 | **No** single global threshold — use TF-relative bands |
| Q8 | **Yes** — width independent of strength |
| Q9 | **Yes** — close/body only |
| Q10 | Enough for **design**; not for live S/D UI |

---

```text
S/D PHASE 3 — DISPLACEMENT STRENGTH RESEARCH

FINAL DECISION: READY_FOR_PRODUCTION_DESIGN

Production changes: NO
MSL changes: NO
ASR changes: NO
LONG Review changes: NO
Alert changes: NO
UI changes: NO
Commit: NO
Push: NO
```
