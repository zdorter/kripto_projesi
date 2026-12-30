# OR Bullish Reclaim — Phase 19 (4H Watch List)

## Purpose

Descriptive **manual review** list: when a frozen CLOSE_RECLAIM Bullish Reclaim exists in loaded **closed** 4H history, show **one row per coin** (latest reclaim only), sorted newest first.

Not an alert, signal, or trade directive.

## Detector reuse

- `detectBullishReclaimCandidates` + `filterCloseReclaimOnly` in `opportunity-radar-bullish-reclaim-research.ts`
- Latest per symbol: max `gIndex` among CLOSE_RECLAIM candidates
- Sort: `reclaimTimeMs` descending (G candle `time`)

## UI

- Panel: **OR Bullish Reclaim — 4H Watch List** on overview after scan
- Feature flag: `orReclaimDescriptivePanelEnabled` (same as Phase 13/15)
- Module: `opportunity-radar-bullish-reclaim-watch-list.ts`
- Renderer: `renderBullishReclaim4hWatchListHtml` in `opportunity-radar-bullish-reclaim-panel.ts`

## Future 1H

`BullishReclaimWatchTimeframeId` is `"4H"` today; extend `buildBullishReclaim4hWatchList` pattern for 1H without duplicating detector logic.

## Safety

`productionImplementationAllowed = false` — no scanner, LONG, MSL, or IndexedDB changes.
