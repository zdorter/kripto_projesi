# OR — 1H SETUP CONTEXT Research V1

Evaluation UTC: 2026-10-30T16:27:25.111Z
Rule id (candidate): OR_1H_SETUP_CONTEXT_CANDIDATE_V1
Decision gate: **NOT_SUPPORTED**

## 1. Objective

Determine whether 1H MSL BULLISH/NEUTRAL/BEARISH alone is sufficient for manual LONG **SETUP** review, or whether a separate descriptive SETUP context (SUPPORTIVE / NEUTRAL / NOT_SUPPORTIVE) adds material clarity — without changing MSL.

## 2. Dataset

- Symbols requested: 9 (Opportunity Radar universe)
- Symbols with 1H data: 9
- Standard candle limit: 300 closed bars per TF fetch
- Extended 1H limit (forward): 1000
- Total 1H MSL BULLISH evaluations (299-bar context): **463**

## 3. Existing MSL assumptions

- Unchanged swing config, pivot confirmation, detectTrend, BOS/CHoCH, significance bands.
- Each evaluation uses candles `[0..E]` only (no future leak).

## 4. R1 — Is 1H MSL BULLISH frequently misleading?

- **total1hMslBullish:** 463
- **candidateNotSupportive:** 17
- **candidateNotSupportivePct:** 3.6717062634989204
- **candidateNeutral:** 401
- **candidateNeutralPct:** 86.60907127429806
- **candidateSupportive:** 45
- **candidateSupportivePct:** 9.719222462203025
- **microBothPairs:** 24
- **microBothPct:** 5.183585313174946
- **visibleBearishWhileBullish:** 269
- **belowSpine:** 54
- **legDownWhileBullish:** 0
- **medianHighPairAtr:** 1.059570610011496
- **medianLowPairAtr:** 0.6761738809508234
- **medianLegAtr:** 2.5122138942289074

## 5. R2 — MICRO structure

- **microBothPairsCount:** 24
- **microBothPairsPct:** 5.183585313174946
- **structuralBothPairsCount:** 47
- **structuralBothPairsPct:** 10.151187904967603
- **highPairBandDistribution:**
```json
{
  "count": 463,
  "microPct": 23.326133909287257,
  "localPct": 23.542116630669547,
  "structuralPct": 25.05399568034557,
  "extendedPct": 28.077753779697623,
  "unknownPct": 0
}
```
- **lowPairBandDistribution:**
```json
{
  "count": 463,
  "microPct": 34.12526997840173,
  "localPct": 34.98920086393088,
  "structuralPct": 7.775377969762419,
  "extendedPct": 23.110151187904968,
  "unknownPct": 0
}
```
- **legBandDistribution:**
```json
{
  "count": 463,
  "microPct": 0,
  "localPct": 0,
  "structuralPct": 5.831533477321814,
  "extendedPct": 94.16846652267819,
  "unknownPct": 0
}
```
- **topPairCombos:**
```json
[
  "HH_EXTENDED_HL_MICRO: 67",
  "HH_MICRO_HL_EXTENDED: 49",
  "HH_STRUCTURAL_HL_LOCAL: 45",
  "HH_EXTENDED_HL_LOCAL: 45",
  "HH_LOCAL_HL_LOCAL: 44",
  "HH_STRUCTURAL_HL_MICRO: 42",
  "HH_MICRO_HL_LOCAL: 28",
  "HH_LOCAL_HL_EXTENDED: 26",
  "HH_LOCAL_HL_MICRO: 25",
  "HH_MICRO_HL_MICRO: 24",
  "HH_STRUCTURAL_HL_EXTENDED: 21",
  "HH_LOCAL_HL_STRUCTURAL: 14"
]
```
- **microWithExtendedLeg:** 24

## 6. R3 — Pair vs leg

- **medianMaxPairLegRatioAll:** 0.5266903914590725
- **medianMaxPairLegRatioSupportive:** 1.0313201720431149
- **medianMaxPairLegRatioNotSupportive:** 0.16151456139300246
- **pairLegProfileCounts:** {"HH_EXTENDED_HL_MICRO_LEG_EXTENDED":67,"HH_STRUCTURAL_HL_LOCAL_LEG_EXTENDED":45,"HH_EXTENDED_HL_STRUCTURAL_LEG_EXTENDED":7,"HH_MICRO_HL_STRUCTURAL_LEG_STRUCTURAL":1,"HH_LOCAL_HL_EXTENDED_LEG_EXTENDED":26,"HH_MICRO_HL_EXTENDED_LEG_EXTENDED":30,"HH_STRUCTURAL_HL_MICRO_LEG_EXTENDED":42,"HH_LOCAL_HL_LOCAL_LEG_EXTENDED":44,"HH_STRUCTURAL_HL_EXTENDED_LEG_EXTENDED":21,"HH_EXTENDED_HL_LOCAL_LEG_EXTENDED":45,"HH_MICRO_HL_LOCAL_LEG_EXTENDED":21,"HH_LOCAL_HL_STRUCTURAL_LEG_EXTENDED":14,"HH_LOCAL_HL_MICRO_LEG_EXTENDED":25,"HH_EXTENDED_HL_EXTENDED_LEG_EXTENDED":11,"HH_MICRO_HL_MICRO_LEG_EXTENDED":24,"HH_MICRO_HL_LOCAL_LEG_STRUCTURAL":7,"HH_MICRO_HL_EXTENDED_LEG_STRUCTURAL":19,"HH_MICRO_HL_STRUCTURAL_LEG_EXTENDED":6,"HH_STRUCTURAL_HL_STRUCTURAL_LEG_EXTENDED":8}

## 7. R4 — Location

- **lowerRegion:** 267
- **middleRegion:** 70
- **upperRegion:** 126
- **lowerPct:** 57.66738660907127
- **middlePct:** 15.118790496760258
- **upperPct:** 27.213822894168466
- **belowSpineCount:** 54
- **supportiveInUpper:** 14
- **notSupportiveInLower:** 17

## 8. R5 — Break context

- **breakKindCounts:** {"BOS_UP":358,"CHoCH_DOWN":105}
- **bullishWithChochDown:** 105
- **bullishWithChochDownPct:** 22.67818574514039
- **bullishWithBosUp:** 358
- **bullishWithBosUpPct:** 77.32181425485962
- **notSupportiveWithChochDown:** 3
- **supportiveWithBosUp:** 42

## 9. R6 — Last swing

- **lastSwingHigh:** 463
- **lastSwingHighPct:** 100
- **lastSwingLow:** 0
- **lastSwingLowPct:** 0
- **supportiveLastSwingHigh:** 45
- **supportiveLastSwingLow:** 0
- **notSupportiveLastSwingHigh:** 17

## 10. Candidate classifier

Counts: SUPPORTIVE **45** / NEUTRAL **401** / NOT_SUPPORTIVE **17** (of 463)

Rule chain: R1H-1 … R1H-5 + default NEUTRAL (research-only `classify1hSetupContextCandidateV1`).

## 11. Forward validation (structural persistence, not trading)

Cases attempted: 463
### T+1 (n OK = 463)
- **SUPPORTIVE** (n=45): still BULLISH 8.9% · HH+HL 31.1% · BEARISH 11.1% · median close Δ 0.05%
- **NEUTRAL** (n=401): still BULLISH 19.7% · HH+HL 42.6% · BEARISH 11.7% · median close Δ 0.03%
- **NOT_SUPPORTIVE** (n=17): still BULLISH 0.0% · HH+HL 0.0% · BEARISH 47.1% · median close Δ 0.15%
- **MSL BULLISH baseline** (n=463): still BULLISH 17.9% · HH+HL 40.0% · spread S−N -10.8 pp

### T+3 (n OK = 463)
- **SUPPORTIVE** (n=45): still BULLISH 8.9% · HH+HL 33.3% · BEARISH 15.6% · median close Δ 0.04%
- **NEUTRAL** (n=401): still BULLISH 16.5% · HH+HL 37.4% · BEARISH 13.7% · median close Δ 0.08%
- **NOT_SUPPORTIVE** (n=17): still BULLISH 0.0% · HH+HL 0.0% · BEARISH 29.4% · median close Δ -0.42%
- **MSL BULLISH baseline** (n=463): still BULLISH 15.1% · HH+HL 35.6% · spread S−N -7.6 pp

### T+6 (n OK = 463)
- **SUPPORTIVE** (n=45): still BULLISH 6.7% · HH+HL 24.4% · BEARISH 22.2% · median close Δ -0.11%
- **NEUTRAL** (n=401): still BULLISH 18.7% · HH+HL 34.2% · BEARISH 14.7% · median close Δ 0.13%
- **NOT_SUPPORTIVE** (n=17): still BULLISH 0.0% · HH+HL 0.0% · BEARISH 29.4% · median close Δ 0.35%
- **MSL BULLISH baseline** (n=463): still BULLISH 16.8% · HH+HL 32.0% · spread S−N -12.0 pp

### T+12 (n OK = 463)
- **SUPPORTIVE** (n=45): still BULLISH 2.2% · HH+HL 17.8% · BEARISH 13.3% · median close Δ 0.57%
- **NEUTRAL** (n=401): still BULLISH 17.0% · HH+HL 31.4% · BEARISH 15.5% · median close Δ -0.02%
- **NOT_SUPPORTIVE** (n=17): still BULLISH 17.6% · HH+HL 47.1% · BEARISH 0.0% · median close Δ 1.12%
- **MSL BULLISH baseline** (n=463): still BULLISH 15.6% · HH+HL 30.7% · spread S−N -14.7 pp

### T+24 (n OK = 463)
- **SUPPORTIVE** (n=45): still BULLISH 24.4% · HH+HL 31.1% · BEARISH 17.8% · median close Δ 0.24%
- **NEUTRAL** (n=401): still BULLISH 11.0% · HH+HL 27.2% · BEARISH 20.7% · median close Δ 0.03%
- **NOT_SUPPORTIVE** (n=17): still BULLISH 47.1% · HH+HL 76.5% · BEARISH 0.0% · median close Δ 10.92%
- **MSL BULLISH baseline** (n=463): still BULLISH 13.6% · HH+HL 29.4% · spread S−N 13.5 pp

- **R6 note:** At T0, 1H MSL BULLISH implies last confirmed swing HIGH by MSL definition — last-swing LOW splits are empty in this cohort.
- **R1 note:** `pctWhereMslAloneMisleading` counts evaluations where candidate ≠ SUPPORTIVE; most are NEUTRAL default, not proof that MSL trend label is wrong.

## 12. MSL BULLISH vs candidate SETUP context

- **mslBullishOnlyWouldShow:** 463
- **addsNotSupportiveLabel:** 17
- **addsNeutralLabel:** 401
- **relabelsToSupportiveSubset:** 45
- **pctWhereMslAloneMisleading:** 90.28077753779698
- **h4AlsoBullish:** 51
- **h4NotBullishWhile1hBullish:** 412

## 13. Limitations

- Research uses Binance Futures closed 1H candles; window ends at each evaluation bar.
- Candidate V1 mirrors frozen 4H LONG CONTEXT rule shape — validated separately for 1H SETUP.
- Forward metrics describe structural persistence, not trade expectancy.
- Standard fetch limit caps historical depth unless extended series supplied.

## 14. Final conclusion

**NOT_SUPPORTED** — Do not productionize separate 1H SETUP CONTEXT until stronger separation or more history. Continue showing 1H MSL trend with expanded manual-review copy only.

---
MSL IMPACT = NONE · PRODUCTION SETUP CONTEXT = NOT IMPLEMENTED · COMMIT = NONE