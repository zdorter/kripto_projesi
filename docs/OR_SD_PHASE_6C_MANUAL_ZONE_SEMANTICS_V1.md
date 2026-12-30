# OR S/D Phase 6C — Manual Zone Semantics V1

## Executive Summary
- TradingView screenshot not in repository — manual zone left-edge time is ORIGIN_TIME_UNVERIFIED.
- Documented D1 origin ~16 Oct does not match Oct-16 candle location (~81–83K); Phase 6B confirmed zero Oct-16 body overlap with 75.7–76.5K.
- Earliest dataset wick touch for both bands: 2026-09-16T16:00:00.000Z (dataset starts 2026-09-16 with price already inside/near D1).
- D2 aligns with production IMPULSE origin_290 (IoU 0.830).
- D1/D2 relationship assessed as SAME_REGION.
- Manual zones appear to mix HTF/projected support (D1) with later structural demand (D2).
- Production close-to-open + originIndex semantics differ from manual labeling.
- Recommendation: NO_CHANGE until user confirms manual drawing semantics.

## 1. Manual Reference
- D1: 75.7K – 76.5K (documented origin ~16 Oct — **ORIGIN_TIME_UNVERIFIED** without screenshot)
- D2: 76.5K – 77.6K

## 2. D1 Timeline
- **FIRST_WICK_TOUCH** @ 2026-09-16T16:00:00.000Z — wick touch O=75753.7 H=76540 L=75025 C=76043.5
- **FIRST_CLOSE_IN_ZONE** @ 2026-09-16T16:00:00.000Z — close inside zone at 76043.5

## 3. D2 Timeline
- **FIRST_WICK_TOUCH** @ 2026-09-16T16:00:00.000Z — wick touch O=75753.7 H=76540 L=75025 C=76043.5
- **FIRST_CLOSE_IN_ZONE** @ 2026-09-17T12:00:00.000Z — close inside zone at 76751.8
- **FIRST_CLOSE_BELOW** @ 2026-09-16T16:00:00.000Z — close below zone at 76043.5

## 4. D1 vs D2 Comparison
| Attribute | D1 | D2 |
|---|---|---|
| firstTouch | 2026-09-16T16:00:00.000Z | 2026-09-16T16:00:00.000Z |
| firstCloseInZone | 2026-09-16T16:00:00.000Z | 2026-09-17T12:00:00.000Z |
| firstMeaningfulReaction | none | none |
| relevantSwingLow | 2026-10-30T16:00:00.000Z @ 76270 | 2026-11-01T20:00:00.000Z @ 77561.9 |
| productionCandidate | OR_SD_BTCUSDT_4H_IMPULSE_ORIGIN_DEMAND_origin_290 | OR_SD_BTCUSDT_4H_IMPULSE_ORIGIN_DEMAND_origin_290 |
| originTimestamp | ORIGIN_TIME_UNVERIFIED | 2026-11-04T00:00:00.000Z |

## 5. Origin vs First Touch vs First Reaction
### D1
- Origin: ORIGIN_TIME_UNVERIFIED (no TradingView screenshot in repo)
- First touch: 2026-09-16T16:00:00.000Z
- First reaction: none
- Confirmation (BOS UP): 2026-10-12T04:00:00.000Z
### D2
- Origin: ORIGIN_TIME_UNVERIFIED (no TradingView screenshot in repo)
- First touch: 2026-09-16T16:00:00.000Z
- First reaction: none
- Confirmation (BOS UP): 2026-10-12T04:00:00.000Z

## 6. HTF Projected-Level Investigation
D1 price band sits below Oct-16 trade location; consistent with forward-projected support / prior HTF level rather than Oct-16 impulse body.
- Phase 6B: IMPULSE emit origin 179 on 2026-10-16 at ~81K (not D1 band)
- Nearest eval swing low to D1 mid: 2026-10-30T16:00:00.000Z @ 76270

## 7. Manual vs Production Semantics
- Assessment: **PARTIALLY_DIFFERENT**
- D1 compatibility: NEITHER
- D2 compatibility: BOTH

## 8. Classification
- D1: **STRUCTURAL_SUPPORT_LEVEL** (MEDIUM)
- D2: **CONVENTIONAL_SD_ORIGIN** (HIGH)

## 9. Evidence
### Hypotheses
- H1 Two independent demand zones: supported=false — first touch indices D1=0 D2=0
- H2 One broad zone subdivided: supported=true — Shared 76.5K edge; first touches occur in same descent cluster
- H3 D1 older HTF level, D2 newer demand: supported=false — D1 class=STRUCTURAL_SUPPORT_LEVEL D2 prod IoU=0.830
- H4 D1 not conventional S/D origin: supported=true — D1 classification=STRUCTURAL_SUPPORT_LEVEL; Oct-16 market ~81K (Phase 6B)
### Shared 76.5K boundary
76.5K is the shared manual edge between D1 upper and D2 lower; candles show transient passes, not a unique isolated origin by itself.

## 10. Conclusion
- Q1: No — Oct-16 candles and close-to-open bodies do not occupy 75.7–76.5K; Oct-16 impulse demand in production is ~81K.
- Q2: First price interaction with D1 band at 2026-09-16T16:00:00.000Z; likely HTF/support label rather than Oct-16 origin candle.
- Q3: Visually subdivided bands; market treated as one descent/support cluster.
- Q4: Yes — manual zones allow time/price decoupling and visual subdivision; production requires originIndex + close-to-open body at origin candle.

## 11. Production Recommendation
**NO_CHANGE**