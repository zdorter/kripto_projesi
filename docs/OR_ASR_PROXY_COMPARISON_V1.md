# OR ASR Proxy Comparison V1

**Decision:** `ASR_NEEDS_MORE_RESEARCH`  
**Ground truth status:** Manual entries remain **`REFERENCE_LABEL`** only.

## Proxy aggregate (AVAX-only metrics, 2026-10-31 run)

| Proxy | Samples | Median USB err ATR | Median LSB err ATR | Structural match | Tier | Overfit risk |
|-------|--------:|-------------------:|-------------------:|-----------------:|------|:------------:|
| SPINE_SH_SL | 4 | 2.14 | 1.62 | 0% | WEAK_CANDIDATE | yes |
| PAIR_ENVELOPE | 4 | 1.17 | 1.62 | 0% | WEAK_CANDIDATE | yes |
| ACTIVE_LEG_EXTREMES | 4 | 1.37 | 2.31 | 0% | WEAK_CANDIDATE | yes |
| PROTECTED_SINGLE | 0 | — | — | — | INVALID | no |
| MAJOR_COUNTER_PAIR | 3 | 2.08 | 1.38 | 0% | WEAK_CANDIDATE | yes |

**Structural match** = both boundaries within **0.25 ATR** of manual (deterministic rule).

## AVAX detail (selected)

| TF | Proxy | USB ATR | LSB ATR | Range err % | Structural | Break (up/down) |
|----|-------|--------:|--------:|------------:|------------|-------------------|
| 4H | SPINE | 1.91 | 0.56 | 67% | MISMATCH | NO_BREAK / NO_BREAK |
| 4H | PAIR | **0.26** | 0.72 | 27% | MISMATCH | NO_BREAK / NO_BREAK |
| 4H | MAJOR_COUNTER | **0.26** | **0.56** | **8%** | MISMATCH | NO_BREAK / NO_BREAK |
| 1H | SPINE | **0.15** | 1.86 | 34% | **PARTIAL** | NO_BREAK / NO_BREAK |
| 1H | PAIR | **0.15** | 1.86 | 34% | **PARTIAL** | NO_BREAK / NO_BREAK |
| 5M | ACTIVE_LEG | 0.82 | 2.77 | 57% | MISMATCH | NO_BREAK / MISMATCH |

### Interpretation

1. **4H manual ASR is wider than spine** — best USB proxy error: PAIR / MAJOR_COUNTER (~0.26 ATR); spine fails USB (~1.9 ATR). Supports ASR ≠ SH/SL on HTF.
2. **1H USB ≈ spine** (~0.15 ATR) but **LSB manual (8.26) << spine SL (8.396)** → partial match only.
3. **PROTECTED_SINGLE** unusable on AVAX at E (no single PH+PL).
4. **Break timing:** mostly NO_BREAK before horizon end; few MISMATCH on lower breaks — insufficient for break-proxy validation.

## Timeframe roles (replay observation, not assumed)

| TF | Observation |
|----|-------------|
| 4H | Largest range error vs spine; manual band much wider |
| 1H | USB aligns with spine; LSB manual deeper |
| 15M | Large LSB error (manual band wider below spine) |
| 5M | Moderate errors; micro band vs tight spine |

## Manual label consistency

Cross-coin consistency **not scored** (12/16 slots `MISSING_MANUAL_LABEL`). Cannot distinguish proxy failure vs inconsistent manual method until BTC/ETH/SOL labels use the **same drawing principle**.

## Production research decision

| Option | Result |
|--------|--------|
| ASR_PRODUCTION_READY | **No** |
| ASR_NEEDS_MORE_RESEARCH | **Yes** |
| ASR_MANUAL_METHOD_INCONSISTENT | Not proven (insufficient labels) |
| ASR_NO_RELIABLE_PROXY_FOUND | Deferred until BTC/ETH labeled |

## Next steps

1. Fill `MISSING_MANUAL_LABEL` for BTC, ETH, SOL (same ASR drawing rules).
2. Re-run `npx tsx scripts/or-asr-proxy-replay.ts`.
3. Re-evaluate tiers without `overfitRisk`.
4. Consider hybrid proxy (e.g. TF-specific: MAJOR_COUNTER on 4H, spine USB + manual-LSB research on 1H) — **research only**.

## Artifacts

- `out/or-asr-proxy-comparison.json`
- Tests: `opportunity-radar-asr-proxy-replay.test.ts` (**6/6 pass**)
