# OR Bullish Reclaim — Phase 12 Validation & Separate UI Design V1

**RESEARCH ONLY** — `productionImplementationAllowed: false`

## Decision
- **Recommendation:** NOT_SUPPORTED
- **Recommended tier:** T2_CLOSE_DIP_LOW
- **Confidence:** LOW
- **Isolated UI prototype:** READY
- CLOSE_RECLAIM + dip + (MSL or structural low) is the Phase 12 primary filter stack.
- Demand proximity is excluded from positive filters (negative control only).
- Extended 4H (1000 bars): T2 +1 ATR 59.9% vs T0 59.6% (lift 0.3 pp, n=187).
- Filter stack does not materially beat close-only on extended history — do not promote as outcome filter.
- T3 underperforms T2 on full sample — do not add range gate as default.

## Filter policy
- Demand positive filter: **NO**
- Demand≤0.5 ATR remains a negative control; never promote to T1–T3.

## Tier validation (T+12 +1 ATR)
| Tier | Full n | Full +1 | In-sample | OOS +1 | OOS n |
|------|-------:|--------:|----------:|-------:|------:|
| T0_CLOSE_ONLY | 658 | 59.6% | 61.1% | 55.5% | 182 |
| T1_CLOSE_DIP | 651 | 59.6% | 61.1% | 55.8% | 181 |
| T2_CLOSE_DIP_LOW | 187 | 59.9% | 60.9% | 57.6% | 59 |
| T3_CLOSE_DIP_LOW_RANGE | 73 | 50.7% | 44.2% | 60.0% | 30 |

## Negative control (demand)
- Demand ≤0.5 ATR (negative control — do not promote): n=32, +1 ATR 43.8%
- Phase 11 live run (300-bar, demand computed): weaker +1 ATR; Phase 12 extended run omits demand recompute for performance.

## Separate UI design
- **Surface:** OR Bullish Reclaim — Descriptive Watch (4H)
- **Target:** SEPARATE_RESEARCH_PANEL
- **Eval rule:** Fire only when evaluation bar E is bullish G and E-1 is bearish R with close reclaim; causal features at E.
- **LONG REVIEW copy example:** 4H structure note: bullish candle closed above the prior bearish candle high after a decline, near the latest MSL/structural low — descriptive only, not a trade signal.
- **Chart:** Separate research overlay channel: subtle markers at R (red outline) and G (green outline) on 4H chart; does not replace MSL HH/HL/LH/LL or structural layer markers.
- **Flag (design):** orReclaimDescriptivePanelEnabled (default false; research builds only)

## Latest bar (per coin)
| Symbol | Tier on E | Headline |
|--------|-----------|----------|
| BTCUSDT | — | — |
| ETHUSDT | — | — |
| BNBUSDT | — | — |
| SOLUSDT | — | — |
| LINKUSDT | — | — |
| SUIUSDT | — | — |
| AAVEUSDT | — | — |
| ZECUSDT | — | — |
| AVAXUSDT | — | — |

## Production safety
- productionCodeChanged: NO
- productionAlertChanged: NO
- longContextChanged: NO
- longReviewChanged: NO
- chartProductionChanged: NO
- mslChanged: NO
- structuralLayerChanged: NO
- sdChanged: NO
- indexedDbChanged: NO
- historicalEvaluatorChanged: NO
- commit: NO
- push: NO