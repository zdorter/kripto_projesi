# OR Bullish Reclaim / Dip Reversal Research V1 (Phase 11)

**RESEARCH ONLY** — `productionImplementationAllowed: false`

## Executive Summary
- **Recommendation:** PARTIALLY_SUPPORTED
- **Best definition:** CLOSE_RECLAIM
- **Best context:** Reclaim only (close)
- **Close reclaim sample:** 137
- **Cross-coin stable:** false
- **Confidence:** MEDIUM
- **Descriptive alarm worthy:** true
- **Next step:** Phase 12: prototype read-only LONG REVIEW bullet when close reclaim + dip + demand align (copy-only).

## Variant comparison (T+12)
| Variant | n | +0.5 ATR | +1 ATR | +1.5 ATR | +2 ATR | fail @1 | med MFE |
|---------|--:|---------:|-------:|---------:|-------:|--------:|--------:|
| Wick reclaim | 219 | 76.3% | 51.1% | 40.6% | 26.9% | 51.1% | 1.07 |
| Close reclaim | 137 | 76.6% | 51.8% | 40.9% | 24.1% | 46.7% | 1.09 |
| Strong close body≥0.20 | 134 | 76.1% | 50.7% | 40.3% | 24.6% | 47.0% | 1.05 |
| Strong close body≥0.30 | 129 | 75.2% | 49.6% | 40.3% | 24.0% | 48.1% | 1.00 |

## Context comparison
| Context | n | +1 ATR | med MFE | med MAE |
|---------|--:|-------:|--------:|--------:|
| Reclaim only (close) | 137 | 51.8% | 1.09 | 1.53 |
| + Dip (8 or 12 bar decline) | 136 | 52.2% | 1.10 | 1.53 |
| + MSL swing low ≤1 ATR | 18† | 61.1% | 1.65 | 1.23 |
| + Demand ≤0.5 ATR | 32 | 43.8% | 0.91 | 1.49 |
| + Structural low ≤1 ATR | 30 | 60.0% | 1.61 | 1.46 |
| + Dip + Demand | 32 | 43.8% | 0.91 | 1.49 |

† n < 20 → INSUFFICIENT_SAMPLE

## Research Q&A
- **Q1:** T+12 +1 ATR success 51.8% (n=137).
- **Q2:** Wick +1 ATR 51.1% vs close 51.8%.
- **Q3:** Yes, close is 0.7 pp better at +1 ATR.
- **Q4:** Demand≤0.5 ATR: +1 ATR 43.8% (n=32).
- **Q5:** MSL≤1 ATR cohort +1 ATR 61.1%.
- **Q6:** Structural≤1 ATR +1 ATR 60.0%.
- **Q7:** Q4 vs Q1 +1 ATR: 58.8% vs 51.4%.
- **Q8:** CLOSE_RECLAIM
- **Q9:** Unstable or thin (spread 42pp, n=137).
- **Q10:** Worthy of further descriptive-only research (no trade signal).

## No lookahead
- passed: true
- checks: 12, failures: 0

## Production safety
- productionCodeChanged: NO
- mslChanged: NO
- structuralLayerChanged: NO
- sdChanged: NO
- longContextChanged: NO
- longReviewChanged: NO
- chartChanged: NO
- alertsChanged: NO
- scannerChanged: NO
- indexedDbChanged: NO
- historicalEvaluatorChanged: NO
- waveEngineChanged: NO
- structuralLayerInProduction: NO
- commit: NO
- push: NO