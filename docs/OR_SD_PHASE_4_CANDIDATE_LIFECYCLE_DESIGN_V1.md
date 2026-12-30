# OR S/D Phase 4 — Candidate Identity, Lifecycle & Production Design V1

**Research + production design only** — no production code, chart/UI, MSL, ASR, LONG, alerts, commit, or push.

- **Run:** `2026-11-05T09:39:32.978Z`
- **Module:** `src/opportunity-radar/opportunity-radar-supply-demand-phase4-lifecycle-design-research.ts`
- **Runner:** `npx tsx scripts/or-sd-phase-4-lifecycle-design-research.ts`
- **JSON:** `out/or-sd-phase-4-design-research.json`
- **Tests:** 8 tests in `opportunity-radar-supply-demand-phase4-lifecycle-design-research.test.ts`

> User prompt truncated at §20 (dedup). Phase 2B dedup policies are included in JSON; identity registry is applied **before** dedup.

---

## Production design summary

### Candidate identity

| Component | Rule |
|-----------|------|
| **identityKey** | `symbol \| timeframe \| sourceFamily \| type \| originIndex` |
| **stableId** | `OR_SD_{symbol}_{tf}_{source}_{type}_origin_{index}` |
| **Invariant** | Same key → **one** candidate (earliest `createdAtBar` wins) |
| **PRE_BOS** | ID tied to **origin/displacement**, never to BOS event id |
| **Cross-source** | Different `sourceFamily` → **never** same identity |

**This run:** 3,496 raw Phase 3 emits → **3,343** unique identities (**153** suppressed).

### Three separate axes (do not merge enums)

```text
lifecycle          CREATED → ACTIVE → TOUCHED → MITIGATED → BROKEN | EXPIRED
bosStateAtCreation PRE_BOS | BOS_CONFIRMED  (immutable at detection)
bosStateResolved   validation-only upgrade PRE_BOS → BOS_CONFIRMED
strengthMetrics    raw causal numbers
strengthLevel      global quartile (Phase 3 style)
strengthLevelTf    per-timeframe quartile (~90% agree with global)
```

### BOS state transition (validation)

| | Count |
|--|------:|
| PRE_BOS at creation | 3,210 |
| Later resolved BOS_CONFIRMED | **516** (~16%) |
| Remained PRE_BOS | 2,694 |

Identity unchanged when `bosStateResolved` updates.

### Lifecycle (simulated on unique candidates)

| Final state | Count | Share |
|-------------|------:|------:|
| BROKEN | 2,690 | ~80% |
| ACTIVE | 320 | ~10% |
| TOUCHED | 224 | ~7% |
| MITIGATED | 97 | ~3% |
| EXPIRED | 12 | ~0.4% |

**Break rule:** close beyond boundary only. **Wick-only** → `wickOnlyViolationBeforeBreak` flag, not BROKEN.

### Touch comparison

| Metric | Count |
|--------|------:|
| Close touch observed | 1,261 |
| Wick before close | 508 |
| Wick never close | 641 |

Primary lifecycle research should prefer **CLOSE_TOUCH** for TOUCHED/MITIGATED; wick tracked separately.

### Mitigation research (M1–M5)

| Variant | Mitigated rate | Median bars to mitigate |
|---------|---------------:|------------------------:|
| **M1** first close touch | **37.7%** | 3 |
| M2 close inside | 37.7% | 3 |
| M3 ≥50% depth | 35.0% | 4 |
| M4 ≥2 close touches | 21.8% | 6 |
| M5 retest after reaction | 12.8% | 12 |

No production rule selected; **M1/M3** are strongest simple candidates.

### EXPIRED (data-driven)

| Lifetime bars | Value |
|---------------|------:|
| Median | 4 |
| p75 | 15 |
| p95 | 63 |
| Untouched expire research (p95 of full lifetime proxy) | **233** |

Use **distribution-based** untouched expiry, not arbitrary constants.

### Cross-source relation (not merge)

| | |
|--|--|
| **CROSS_SOURCE_RELATED** | 1,024 candidates (512 pairings) |
| Rule | Same symbol/TF/type, \|ΔoriginIndex\| ≤ 3, IoU ≥ 0.25 |
| **BOTH merged** | **No** — relation tag only |

### Dedup after identity

All policies → **3,343** zones (single close-to-open geometry per identity). Identity registry is the primary dedup.

### Geometry & sources

- **Primary:** `NC_DEMAND_CLOSE_TO_OPEN` / `NC_SUPPLY_CLOSE_TO_OPEN`
- **Sources:** `PIVOT_STRUCTURE` and `IMPULSE_ORIGIN` remain separate in production design

---

## State machine (locked for design)

```text
CREATED → ACTIVE | BROKEN | EXPIRED
ACTIVE → TOUCHED | BROKEN | EXPIRED
TOUCHED → MITIGATED | BROKEN | EXPIRED
MITIGATED → TOUCHED | BROKEN | EXPIRED
BROKEN → (terminal)
EXPIRED → (terminal)
```

Invalid: `BROKEN → ACTIVE` (tested).

---

## Architecture (Phase 4 validated)

```text
Candles → Displacement (Phase 3)
    → PIVOT_STRUCTURE | IMPULSE_ORIGIN (separate)
    → Identity registry
    → Close/body narrow zone
    → lifecycle + bosState + strength (orthogonal)
    → (future) Chart display
```

Chart display: **NOT IN SCOPE** Phase 4.

---

## Final gate

| | |
|--|--|
| **finalDecision** | `READY_FOR_PRODUCTION_IMPLEMENTATION` |
| Meaning | Blueprint + invariants ready to **implement** in a new module |
| **productionImplementationAllowed** | **`false`** (this phase did not ship code) |

```text
Production changes: NO
MSL changes: NO
ASR changes: NO
LONG Review changes: NO
Alert changes: NO
UI changes: NO
Commit: NO
Push: NO
```

---

## Recommended next step (Phase 5+)

1. New production package (not wired to OR alerts): identity store + lifecycle engine + renderer hooks  
2. Use `identityKey` persistence across bars  
3. Expose `bosStateAtCreation` vs `bosStateResolved` vs `lifecycle` on API  
4. TF-relative `strengthLevelTf` for UI badges  
5. `CROSS_SOURCE_RELATED` as optional link, not dedup merge  
