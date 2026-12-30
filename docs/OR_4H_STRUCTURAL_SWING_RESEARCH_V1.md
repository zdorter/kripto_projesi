# OR 4H Structural Swing Research V1

**RESEARCH ONLY** — `productionImplementationAllowed: false`

## Executive Conclusion
- BTC LH swings: 11/16 (69%) MICRO+LOCAL on same-side leg metric.
- BTC LL swings: 8/12 (67%) MICRO+LOCAL.
- Latest chart pairs: high=EXTENDED, low=MICRO — explains visually "small" LH/LL when band is MICRO/LOCAL.
- Model D_ATR1_BARS12: 82.1% LH+LL reduction, 8 swings, assessment PROMISING.
- MSL pivot config unchanged; structural view is an overlay filter + relabel.
- **Decision:** ADD_STRUCTURAL_LAYER
- **Best model:** D_ATR1_BARS12
- **Rule:** Separate 4H layer: same-side leg ≥1.0 ATR AND ≥12 bars, then relabel HH/HL/LH/LL on filtered sequence

## Production flow (unchanged)
- **swingDetection:** detectSwings(candles[0..E], OPPORTUNITY_RADAR_SWING_CONFIG { left:2, right:2, atr:14, minAtrMult:0.3 })
- **swingConfirmation:** pivotIndex + rightBars <= evaluationBarIndex
- **hhHlLhLl:** Same-side pairs via classifyHighStructure / classifyLowStructure; chart shows latestHighPair & latestLowPair markers
- **significance:** Opportunity Radar band on pair leg: |Δprice|/ATR at latest swing — MICRO<0.5 LOCAL<1 STRUCTURAL<1.5 else EXTENDED (structure-visual.ts)
- **chartDisplay:** buildChartAnnotationPlan — latest high/low pair only + BOS/CHoCH (not full spine)
- **protectedLevels:** buildMarketStructureProtectedContext — ESTABLISHED PH/PL pivot anchors (research rule MSL-3)
- **trend:** detectTrend(confirmedSwings) via protected context — unchanged in this research

## BTC latest pair focus
- latestHighPair: LH @ 76350.9 · 12 bars · 4.23 ATR · EXTENDED
- latestLowPair: LL @ 75158 · 11 bars · 0.44 ATR · MICRO

## Significance × label (BTC)
| Label | MICRO | LOCAL | STRUCTURAL | EXTENDED |
|-------|------:|------:|-----------:|---------:|
| HH | 3 | 2 | 2 | 5 |
| HL | 7 | 4 | 1 | 3 |
| LH | 8 | 3 | 1 | 4 |
| LL | 5 | 3 | 0 | 4 |

## Model comparison (BTC)
| Model | Swings | LH | LL | LH+LL reduc% | Assessment |
|-------|-------:|---:|---:|-------------:|------------|
| CURRENT_MSL | 80 | 16 | 12 | 0 | WEAK |
| A_SIGNIFICANCE_STRUCT_EXT | 30 | 9 | 8 | 39.3 | PROMISING |
| B_ATR_1.0 | 30 | 9 | 8 | 39.3 | PROMISING |
| C_BARS_12 | 12 | 5 | 3 | 71.4 | PROMISING |
| D_ATR1_BARS12 | 8 | 3 | 2 | 82.1 | PROMISING |
| D_ATR1.25_BARS12 | 8 | 3 | 2 | 82.1 | PROMISING |
| E_EXCURSION_1.5 | 66 | 18 | 16 | -21.4 | WEAK |
| F_HIERARCHICAL | 25 | 8 | 7 | 46.4 | PROMISING |

## 9-coin LH/LL bands (latest low pair)
| Symbol | Low label | Low band | Swings |
|--------|-----------|----------|-------:|
| BTCUSDT | LL | MICRO | 80 |
| ETHUSDT | HL | MICRO | 79 |
| BNBUSDT | HL | MICRO | 82 |
| SOLUSDT | LL | LOCAL | 85 |
| LINKUSDT | HL | LOCAL | 81 |
| SUIUSDT | LL | STRUCTURAL | 80 |
| AAVEUSDT | HL | MICRO | 82 |
| ZECUSDT | HL | STRUCTURAL | 79 |
| AVAXUSDT | HL | LOCAL | 80 |

## Look-ahead
- Model filters use confirmed swings + historical ATR only; forwardMfeAtr is validation-only.

## Production safety
- productionCodeChanged: NO
- mslDetectorChanged: NO
- detectTrendChanged: NO
- longContextChanged: NO
- supplyDemandChanged: NO
- ssrChanged: NO
- chartRendererChanged: NO
- commit: NO
- push: NO