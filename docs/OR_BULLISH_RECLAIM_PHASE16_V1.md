# OR Bullish Reclaim — Phase 16 R-Range Research V1

**RESEARCH ONLY** — `productionImplementationAllowed: false`

## Decision: **NOT_SUPPORTED** (LOW)
- **≥1.00 ATR R-range hypothesis supported:** true
- R.range = R.high − R.low; R.rangeATR = R.range / ATR at R bar (computeAtrSeries, OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod)
- Hold-out split: first 70% in-sample / remainder OOS (Phase 12 frozen).
- T0 CLOSE_RECLAIM n=659, full +1 ATR 59.5%, OOS 54.9%.
- No tier shows meaningful OOS improvement over T0 with adequate sample.
- T3 (≥1.00 ATR R-range): full +1 ATR 65.7%, OOS 71.7% (n=137, OOS n=46).

## ATR convention
- R.range = R.high − R.low; R.rangeATR = R.range / ATR at R bar (computeAtrSeries, OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod)

## Tier validation (T+12 +1 ATR)
| Tier | R range | Events | Full +1 | OOS +1 | Adverse-first | OOS N |
|------|---------|-------:|--------:|-------:|--------------:|------:|
| T0 | none | 659 | 59.5% | 54.9% | 47.6% | 182 |
| T1 | ≥0.50 ATR | 524 | 59.9% | 56.1% | 48.3% | 139 |
| T2 | ≥0.75 ATR | 275 | 61.1% | 65.7% | 45.5% | 70 |
| T3 | ≥1.00 ATR | 137 | 65.7% | 71.7% | 44.5% | 46 |
| T4 | ≥1.50 ATR | 28 | 67.9% | 72.7% | 50.0% | 11 |

## vs T0
- T1: Δevents -135, full lift 0.4pp, OOS lift 1.2pp
- T2: Δevents -384, full lift 1.6pp, OOS lift 10.8pp
- T3: Δevents -522, full lift 6.2pp, OOS lift 16.8pp
- T4: Δevents -631, full lift 8.4pp, OOS lift 17.8pp