# OR Supply/Demand Production V1

Descriptive chart context for Opportunity Radar — **not** signals, alerts, scores, or trade recommendations.

## Architecture

```text
Closed candles → detectSupplyDemandCandidates (per symbol × TF)
  → identity registry → lifecycle + bosStateResolved
  → selectVisibleSupplyDemandCandidates (chart readability)
  → canvas overlay on Lightweight Charts (green/red rectangles)
```

## Candidate model

See `SupplyDemandCandidate` in `opportunity-radar-supply-demand-types.ts`.

- **candidateId / identityKey:** `symbol|timeframe|source|type|originIndex` (+ stable `OR_SD_*` id)
- **Zone:** close-to-open on origin candle (`zoneUpper`, `zoneLower`, `zoneWidthATR`)
- **bosStateAtCreation** (immutable) vs **bosStateResolved** (validation)
- **strengthMetrics** + **strengthLevel** + **strengthLevelTf** (creation-time frozen)
- **lifecycleState** + touch **flags**

## Sources

`PIVOT_STRUCTURE` and `IMPULSE_ORIGIN` — never merged.

## BOS / PRE_BOS

PRE_BOS candidates **remain** when later BOS confirms; only `bosStateResolved` updates. ID, origin, zone, and creation strength do not repaint.

## Strength

Causal TF-relative quartiles when ≥12 samples on series; else coarse fallback bands (`strengthClassifierNote` set). Not opportunity ranking.

## Lifecycle V1

- Mitigation: **FIRST_CLOSE_TOUCH** (Phase 4 M1 research)
- Break: close beyond boundary
- Wick-only: flag only
- EXPIRED: optional `expireUntouchedBars` in config (default 233, documented, overrideable)

## Rendering

- Demand: green fill/border; Supply: red
- PRE_BOS unresolved: dashed border; BOS confirmed / resolved: solid
- Strength: border width (not separate colors)
- Max **3** demand + **3** supply visible per chart; more candidates may exist in detection output

## Limitations

- Not trade signal / entry / SL / TP / RR
- Not LONG Review integration (V1)
- Not alerts or opportunity ranking
- Not liquidity / ASR / MSL SH-SL
- No HTF zones on LTF charts

## Research traceability

Phase 2A–4 modules and `docs/OR_SD_*.md` unchanged.
