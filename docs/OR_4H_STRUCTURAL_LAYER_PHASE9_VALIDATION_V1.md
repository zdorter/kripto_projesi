# OR 4H Structural Layer — Phase 9 Cross-Coin Validation V1

**RESEARCH ONLY** — `productionImplementationAllowed: false`

## Executive Conclusion
- **Model D (1.0 ATR + 12 bars) generalizes:** true
- **Recommended cross-coin research rule:** D1.0_12
- D1.0_12 sparse on 0/9 coins (swingCount < 4).
- D1.0_12 promising+ on 9/9 coins.
- Cross-coin best generalization score: D0.5_8 (1).
- BTC D1.0_12: 8 swings (82.1% LH+LL reduction).
- Model D generalizes acceptably — still recommend as research default with per-coin sparsity checks.

## Cross-coin model table
| Model | Avg swings | Median | LH+LL reduc% | Sparse | Promising+ | Gen score | Assessment |
|-------|----------:|-------:|-------------:|-------:|-----------:|----------:|------------|
| D0.5_8 | 23.3 | 23 | 54.6 | 0 | 9 | 1 | STRONG |
| D0.75_10 | 13.2 | 13 | 76.1 | 0 | 9 | 1 | STRONG |
| D0.75_12 | 8.3 | 8 | 84.6 | 0 | 9 | 1 | PROMISING |
| D1.0_8 | 17.8 | 18 | 66.2 | 0 | 9 | 1 | STRONG |
| D1.0_10 | 11.8 | 12 | 79.6 | 0 | 9 | 1 | STRONG |
| A_STRUCT_EXT | 34.4 | 34 | 40.2 | 0 | 9 | 0.94 | STRONG |
| D1.0_12 | 7.4 | 7 | 86.2 | 0 | 9 | 0.94 | ACCEPTABLE |
| D1.25_12 | 6.6 | 6 | 87.9 | 0 | 9 | 0.94 | ACCEPTABLE |
| CURRENT_MSL | 80.9 | 80 | 0 | 0 | 0 | 0.44 | ACCEPTABLE |
| D1.5_16 | 1.9 | 2 | 98 | 8 | 1 | 0.184 | POOR |

## Per coin — D1.0_12
| Symbol | MSL swings | D1.0_12 swings | LH+LL reduc% | Sparse? |
|--------|----------:|---------------:|-------------:|---------|
| BTCUSDT | 80 | 8 | 82.1 | false |
| ETHUSDT | 79 | 10 | 80.6 | false |
| BNBUSDT | 82 | 7 | 90.9 | false |
| SOLUSDT | 85 | 7 | 92.3 | false |
| LINKUSDT | 81 | 9 | 75.9 | false |
| SUIUSDT | 80 | 9 | 82.4 | false |
| AAVEUSDT | 82 | 6 | 91.4 | false |
| ZECUSDT | 79 | 6 | 91.7 | false |
| AVAXUSDT | 80 | 5 | 88.2 | false |

## BTC vs median (D1.0_12)
- BTC swings: 8
- Median across 9: 7
- BTC outlier-sparse: false

## Production safety
- productionCodeChanged: NO
- mslChanged: NO
- structuralLayerInProduction: NO
- chartChanged: NO
- commit: NO
- push: NO