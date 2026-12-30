# OR 4H Structural Layer — Production Readiness V1 (Phase 10)

**AUDIT ONLY** — `productionImplementationAllowed: false`

## Final Decision: **READY_FOR_ISOLATED_VISUAL_IMPLEMENTATION**

## Executive Conclusion
- Phase 9 validated D1.0_12 on 9/9 coins with no sparse sequences.
- MSL output invariant holds when deriving structural layer (research simulation).
- BOS/CHoCH and protected levels consume raw snapshot.confirmedSwings / structurePairs.
- Structural trend may diverge from MSL (observed on at least one coin) — production trend must stay MSL.
- First safe ship: chart-only structural HH/HL/LH/LL (Option B), LONG CONTEXT L1.
- IndexedDB / OpportunityRecord schema needs explicit version plan before persistence (C10).

## Architecture
- **mslEntry:** buildMarketStructureSnapshotAtBar ← detectSwings (OPPORTUNITY_RADAR_SWING_CONFIG 2/2/14/0.3)
- **hhHlPath:** buildStructurePairSnapshots + classifyHigh/LowStructure → OpportunityTimeframeStructureSnapshot.latestHigh/LowPair
- **trendPath:** buildMarketStructureProtectedContext → detectTrend(confirmedSwings)
- **longContextPath:** build4hLongContext(symbol, 4H candles, tfSnap) — reads tfSnap MSL fields + rebuilds MSL for leg bands
- **longReviewPath:** resolveLongReviewStructuralSnapshot → buildStructuralSnapshotFromCandles → 4H.longContext
- **chartPath:** buildChartAnnotationPlan(tfSnapshot, candles) — latest high/low pair markers + BOS/CHoCH bars
- **bosChochPath:** buildMarketStructureBreakContext(snapshot.confirmedSwings, structurePairs, protected) — raw MSL
- **protectedPath:** buildMarketStructureProtectedContext(snapshot core) — raw confirmed swings

## Chart options
- **A** (v1=false): Show raw MSL + structural overlays — Cluttered — repeats user complaint on small LH/LL
- **B** (v1=true): Hide raw 4H HH/HL/LH/LL markers; show structural only — Best match to user goal; MSL internal
- **C** (v1=false): Structural primary, raw secondary/dashed — Good for debugging

## LONG CONTEXT options
- **L1** recommend=true: Zero regression on classify4hLongContextV1 / risk: Minimal
- **L2** recommend=false: LONG REVIEW text can mention structural LH/LL without decisions / risk: Copy-only drift
- **L3** recommend=false: Would tie LONG gates to structural trend / risk: High — diverges from MSL when structuralTrend ≠ mslTrend

## Readiness criteria
| ID | Status | Evidence |
|----|--------|----------|
| C1 | PASS | Phase 9: 9/9 coins validated D1.0_12. |
| C2 | PASS | Phase 9: coinsTooSparse=0 for D1.0_12. |
| C3 | PASS | verifyMslOutputInvariant on all 9 coins (structural derive does not mutate MSL). |
| C4 | PASS | D1.0_12 uses confirmed swings + historical ATR/bars only. |
| C5 | PASS | BOS/CHoCH from buildMarketStructureBreakContext on raw snapshot — unchanged if layer is visual-only. |
| C6 | PASS | detectTrend unchanged; structural trend may diverge (observed) but production trend stays MSL. |
| C7 | PASS | LONG CONTEXT reads tfSnap MSL fields; L1 keeps layer out of build4hLongContext. |
| C8 | PASS | LONG REVIEW uses OpportunityStructuralSnapshot — no structural layer field today. |
| C9 | PASS | Wave historical evaluator has no opportunity-radar structural imports (audit by design). |
| C10 | NEEDS_RESEARCH | OpportunityRecord / IDB stores evaluation rows; adding optional structuralLayer requires schema version bump (not done). |
| C11 | PASS | BTC LH+LL 28 → 3; latest low band MICRO on raw chart pairs (Phase 8). |
| C12 | PASS | Layer role is interpretation/visual only — no signals in research module. |

## 9-coin examples
| Symbol | Raw | Struct | LH+LL raw | LH+LL str | MSL≠Struct trend |
|--------|-----|--------|-----------|-----------|------------------|
| BTCUSDT | 79 | 6 | 28 | 3 | false |
| ETHUSDT | 79 | 8 | 36 | 5 | false |
| BNBUSDT | 81 | 6 | 33 | 2 | true |
| SOLUSDT | 84 | 6 | 39 | 3 | false |
| LINKUSDT | 82 | 8 | 31 | 6 | true |
| SUIUSDT | 80 | 9 | 34 | 6 | false |
| AAVEUSDT | 83 | 6 | 35 | 3 | false |
| ZECUSDT | 79 | 6 | 23 | 2 | false |
| AVAXUSDT | 80 | 5 | 34 | 4 | true |

## Implementation plan (design only)
- Step 1: Production-safe derived module (pure fn on MSL snapshot output)
- Step 2: Extend 4H evaluation snapshot with optional structuralLayer (schema bump)
- Step 3: Chart — Option B markers from structural latest pairs; keep BOS/CHoCH from MSL
- Step 4: Visual QA on 9 coins
- Step 5: LONG REVIEW L2 descriptive lines (optional, separate PR)
- Step 6: Full regression including historical-evaluator (known live-data parity caveat)

## Production safety
- productionCodeChanged: NO
- mslChanged: NO
- detectTrendChanged: NO
- longContextChanged: NO
- longReviewChanged: NO
- bosChanged: NO
- chochChanged: NO
- protectedHighLowChanged: NO
- supplyDemandChanged: NO
- ssrChanged: NO
- chartChanged: NO
- snapshotChanged: NO
- historicalEvaluatorChanged: NO
- structuralLayerInProduction: NO
- commit: NO
- push: NO