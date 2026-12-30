# OR Bullish Reclaim — Phase 17 Combined Context V1

**RESEARCH ONLY** — `productionImplementationAllowed: false`

## Decision: **INSUFFICIENT_SAMPLE** (LOW)
- Interpretation: Case B — T3 ≈ T1 — low context adds little beyond R-range on OOS.
- R.range = R.high − R.low; R.rangeATR = R.range / ATR at R bar (computeAtrSeries, OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod)
- MSL swing low OR D1.0_12 structural low within ≤1 ATR at G (Phase 12 reclaimNearMeaningfulLow)
- Hold-out: first 70% IS / remainder OOS.
- T0 n=659, OOS n=182.
- T3 OOS n=18 (small if <20, very small if <10).
- T3 ≈ T1 — low context adds little beyond R-range on OOS.
- T3 OOS N < 20 — interpret success rates with caution.

## Tier validation (T+12 +1 ATR)
| Tier | Definition | Events | Full +1 | OOS +1 | Adverse-first | OOS N |
|------|------------|-------:|--------:|-------:|--------------:|------:|
| T0 | Baseline | 659 | 59.5% | 54.9% | 47.6% | 182 |
| T1 | R ≥1 ATR | 137 | 65.7% | 71.7% | 44.5% | 46 |
| T2 | Low ctx | 189 | 59.3% | 56.7% | 49.7% | 60 |
| T3 | R≥1 + Low | 45 | 53.3% | 72.2% | 51.1% | 18 |

## Pairwise
- T1 vs T0: OOS lift 16.8pp, Δevents -522
- T2 vs T0: OOS lift 1.7pp, Δevents -470
- T3 vs T0: OOS lift 17.3pp, Δevents -614
- T3 vs T1: OOS lift 0.5pp, Δevents -92
- T3 vs T2: OOS lift 15.6pp, Δevents -144