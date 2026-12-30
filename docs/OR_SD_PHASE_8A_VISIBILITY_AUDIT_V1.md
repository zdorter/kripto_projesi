# OR S/D Phase 8A — Historical Visibility Audit V1

**RESEARCH ONLY** — productionImplementationAllowed: **false**

Generated: 2026-11-07T17:32:26.949Z
Dataset: BTCUSDT 4H · 299 candles · eval bar 298
Reference close: 75728

## Summary
- Detected: 93 (SUPPLY 44, DEMAND 49)
- Visible (Model A production): 4
- Detected but not visible: 89
- Hidden by max-visible cap only: 9
- Model B (all eligible, no cap simulation): 13 would show

## Lifecycle → chart visibility
| Lifecycle | Count | Visible | Rate |
|-----------|------:|--------:|-----:|
| CREATED | 0 | 0 | 0.0% |
| ACTIVE | 8 | 3 | 37.5% |
| TOUCHED | 0 | 0 | 0.0% |
| MITIGATED | 5 | 1 | 20.0% |
| BROKEN | 80 | 0 | 0.0% |
| EXPIRED | 0 | 0 | 0.0% |

## Age buckets (evalBar − originIndex)
| Bucket | Total | Visible | Not visible | Rate |
|--------|------:|--------:|------------:|-----:|
| 0-20 | 3 | 2 | 1 | 66.7% |
| 21-50 | 8 | 0 | 8 | 0.0% |
| 51-100 | 21 | 1 | 20 | 4.8% |
| 101-150 | 18 | 1 | 17 | 5.6% |
| 151-200 | 17 | 0 | 17 | 0.0% |
| 201+ | 26 | 0 | 26 | 0.0% |

## Strength (strengthLevelTf)
| Level | Count | Visible | Rate |
|-------|------:|--------:|-----:|
| D1_WEAK | 20 | 1 | 5.0% |
| D2_MODERATE | 26 | 0 | 0.0% |
| D3_STRONG | 26 | 0 | 0.0% |
| D4_VERY_STRONG | 21 | 3 | 14.3% |

## Manual reference (Phase 6A zones)
| ID | Best match | Visible | Classification | Reason |
|----|------------|---------|----------------|--------|
| S1 | OR_SD_BTCUSDT_4H_PIVOT_STRUCTURE_SUPPLY_origin_106 | false | DETECTED_BUT_NOT_VISIBLE | max_visible_rank_cap |
| S2 | OR_SD_BTCUSDT_4H_IMPULSE_ORIGIN_SUPPLY_origin_63 | false | PARTIAL_MATCH | lifecycle_broken |
| S3 | OR_SD_BTCUSDT_4H_IMPULSE_ORIGIN_SUPPLY_origin_158 | false | PARTIAL_MATCH | lifecycle_broken |
| D1 | OR_SD_BTCUSDT_4H_IMPULSE_ORIGIN_DEMAND_origin_290 | true | PARTIAL_MATCH | visible |
| D2 | OR_SD_BTCUSDT_4H_IMPULSE_ORIGIN_DEMAND_origin_277 | false | DETECTED_BUT_NOT_VISIBLE | lifecycle_broken |

## Why zones may not appear (code map)

1. **Not detected** — `detectSupplyDemandCandidates` never emitted (detector).
2. **BROKEN / EXPIRED** — excluded in `selectVisibleSupplyDemandCandidates` before ranking (visibility/lifecycle).
3. **maxVisibleSupply/Demand (3+3)** — eligible zones ranked by lifecycle → strengthLevelTf → createdAtBar → distance to ref close; slice(0,3) (design).
4. **Chart** — only `sdVisible` from step 3 is passed to overlay (`opportunity-radar-app.ts`); renderer draws all passed zones.
5. **Viewport** — zones off-screen still counted visible if in overlay list; coordinate null skips draw only.
6. **Wick-only** — does not set BROKEN; may affect lifecycle TOUCHED/MITIGATED but not auto-hide unless BROKEN/EXPIRED or cap.