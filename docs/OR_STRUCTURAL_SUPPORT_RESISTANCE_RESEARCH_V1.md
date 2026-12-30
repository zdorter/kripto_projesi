# OR Structural Support / Resistance Research V1 (Phase 7)

Read-only research — no production changes.

## Executive Summary
- BTC 4H raw SSR swing candidates: **63** → dedup **22** (7.4 / 100 bars).
- Forward validation (0.5 ATR, 12 bars): **SUPPORTED**
- Repeated reaction evidence: **STRONG**
- S/D confluence: **MODERATE** (rate 86.4%)
- D1 structural level: **SUPPORTED** (15 wick touches)
- D1/D2: **ONE_STRUCTURAL_LEVEL_PLUS_ONE_SD_ZONE**
- Separate SSR concept: **YES**
- Recommended architecture: **Option B**
- Production gate: **productionImplementationAllowed=false**
- False-positive risk: **MEDIUM**

## 1. Research Objective
Determine if Structural Support/Resistance is objectively measurable and distinct from Supply/Demand.

## 2. Candidate Definitions
- Primary source: confirmed swing highs/lows (causal at swing confirmation bar)
- Geometry model default: BAND_ATR (midpoint ± 0.45 ATR)

## 3. Touch Definitions
- TOUCH_WICK / TOUCH_CLOSE / TOUCH_BODY (research variants)

## 4. Reaction Definitions
- MFE thresholds 0.5 / 1.0 / 1.5 ATR; forward windows 3/6/12/24 bars

## 5. BTC 4H Results
- Touch rate (median per candidate): 20
- Reaction rate @0.5 ATR: 87.2%
- Median / p75 / p90 reaction ATR: 1.92 / 2.76 / 3.49
- Break rate: 47.00 · Flip rate: 10.64

## 6. D1 Analysis
{
  "bandId": "D1",
  "range": {
    "lower": 75700,
    "upper": 76500
  },
  "structuralCandidateExists": true,
  "nearestSwingSupport": {
    "index": 259,
    "price": 76444,
    "timestampUtc": "2026-10-30T00:00:00.000Z"
  },
  "wickTouchCount": 15,
  "closeTouchCount": 7,
  "closesInsideBand": 7,
  "reactionCount05AtrWindow12": 14,
  "reactionsAfterFirstWickTouch": 13,
  "medianReactionMfeAtr": 4.570130765662059,
  "bestProductionDemandId": "OR_SD_BTCUSDT_4H_IMPULSE_ORIGIN_DEMAND_origin_289",
  "overlapsOrigin290": true,
  "iouWithOrigin290": 0.01969453376205948,
  "betterExplainedAsStructuralThanSd": "SUPPORTED"
}

## 7. D1/D2 Analysis
{
  "bandId": "D2",
  "range": {
    "lower": 76500,
    "upper": 77600
  },
  "structuralCandidateExists": true,
  "nearestSwingSupport": {
    "index": 276,
    "price": 77561.9,
    "timestampUtc": "2026-11-01T20:00:00.000Z"
  },
  "wickTouchCount": 34,
  "closeTouchCount": 21,
  "closesInsideBand": 21,
  "reactionCount05AtrWindow12": 33,
  "reactionsAfterFirstWickTouch": 32,
  "medianReactionMfeAtr": 3.1865093897746073,
  "bestProductionDemandId": "OR_SD_BTCUSDT_4H_IMPULSE_ORIGIN_DEMAND_origin_289",
  "overlapsOrigin290": true,
  "iouWithOrigin290": 0.8301154897293515,
  "betterExplainedAsStructuralThanSd": "SUPPORTED"
}
- Relationship: **ONE_STRUCTURAL_LEVEL_PLUS_ONE_SD_ZONE**
- Phase 6C link: D1 was **STRUCTURAL_SUPPORT_LEVEL**; D2 **CONVENTIONAL_SD_ORIGIN** with IMPULSE demand IoU D2=0.830 (id OR_SD_BTCUSDT_4H_IMPULSE_ORIGIN_DEMAND_origin_289).
- Phase 6C **SAME_REGION** (semantic overlap) vs Phase 7 **ONE_STRUCTURAL_LEVEL_PLUS_ONE_SD_ZONE**: quantitative split uses distinct wick-touch/reaction stats per band and swing geometry; shared edge at 76.5K does not force a single SSR object when D2 carries production S/D IoU > 0.5 and D1 does not.

## 8. Repeated Reaction Analysis
- Evidence strength: **STRONG**
- 1_reaction: count=1 median future 0.5ATR/24=1.00
- 2_reactions: count=2 median future 0.5ATR/24=2.00
- 3plus_reactions: count=19 median future 0.5ATR/24=22.00

## 9. Age / Freshness Analysis
- Median candidate age (bars since origin): 161
- fresh_0_24: count=9 median 0.5ATR/12=10.00
- mid_25_72: count=1 median 0.5ATR/12=6.00
- stale_73_plus: count=12 median 0.5ATR/12=21.00

## 10. Broken / Flip Analysis
- breakRate=47.00 flipRate=10.64

## 11. Supply/Demand Confluence
- sdConfluenceRate=86.4%
- Reaction lift (median MFE 0.5/12): SSR-only=2.64 confluence=1.92 Δ=-0.72 ATR
- Prior S/D zone SSR source count (research): 95

## Geometry model comparison (BTC 4H)
- Best fit by reaction/density tradeoff: **BAND_ATR**
- POINT: dedup=22 per100=7.4 medianRx=9.0 D1 wick=5
- BAND_FIXED: dedup=22 per100=7.4 medianRx=16.0 D1 wick=15
- BAND_ATR: dedup=22 per100=7.4 medianRx=20.0 D1 wick=18
- CLOSE_CLUSTER: dedup=22 per100=7.4 medianRx=9.0 D1 wick=5

## 12. Cross-Timeframe Results
- 4H: raw=63 dedup=22 per100=7.4 confluence=86%
- 1H: raw=71 dedup=19 per100=6.4 confluence=95%
- 15M: raw=70 dedup=29 per100=9.7 confluence=90%
- 5M: raw=53 dedup=22 per100=7.4 confluence=95%

## 13. False Positive Analysis
- Risk: **MEDIUM** (7.4 dedup candidates / 100 bars on 4H)

## 14. Supply/Demand vs Structural S/R Comparison
| Property | Supply/Demand | Structural S/R |
|---|---|---|
| primaryObject | Origin base + displacement zone | Historical level / reaction region |
| originRequired | SUPPORTED | PARTIALLY_SUPPORTED |
| displacementRequired | SUPPORTED | NOT_SUPPORTED |
| priceLevel | PARTIALLY_SUPPORTED | SUPPORTED |
| zone | SUPPORTED | PARTIALLY_SUPPORTED |
| multipleReactions | PARTIALLY_SUPPORTED | SUPPORTED |
| bosRelevance | SUPPORTED | PARTIALLY_SUPPORTED |
| retest | SUPPORTED | SUPPORTED |
| lifecycle | SUPPORTED | UNCLEAR |
| brokenBehavior | SUPPORTED | PARTIALLY_SUPPORTED |
| flip | NOT_SUPPORTED | PARTIALLY_SUPPORTED |
| timeDecay | PARTIALLY_SUPPORTED | UNCLEAR |
| typicalWidth | Close-to-open body (narrow) | Variable; band/cluster models fit better |
| manualD1Compatibility | NOT_SUPPORTED | PARTIALLY_SUPPORTED |

## 15. Architecture Recommendation
- Option **B**: Separate SSR module

## 16. Production Implementation Gate
`productionImplementationAllowed: false`

## 17. Conclusion
Evidence supports exploring a separate descriptive SSR layer; gate still requires stricter forward validation and noise controls before production.