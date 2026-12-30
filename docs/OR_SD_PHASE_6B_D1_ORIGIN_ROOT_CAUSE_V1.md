# OR S/D Phase 6B — BTC 4H D1 Origin Root Cause V1

Read-only research — production S/D logic unchanged.

Generated: 2026-11-05T14:36:13.320Z
Root cause category: **GEOMETRY_DEFINITION_MISMATCH**
Summary: Manual D1 price band (75.7–76.5K) is far below Oct-16 market (~81K+). Production close-to-open demand zones from the Oct-16 move sit near ~81–83K, so no separate D1-equivalent candidate is expected under current geometry rules.

## Manual D1 hypothesis
- Band: 75700 – 76500
- Mid: 76100.0 · width/ATR: 0.866

## Oct 14–20 candle window (close-to-open demand geometry)
| UTC | O | H | L | C | overlaps D1 | IoU if origin |
|-----|---|---|---|---|-------------|---------------|
| 2026-10-14T00:00 | 83126 | 83942 | 83126 | 83664 | false | 0.000 |
| 2026-10-14T04:00 | 83664 | 83850 | 83283 | 83541 | false | 0.000 |
| 2026-10-14T08:00 | 83541 | 84118 | 82930 | 83424 | false | 0.000 |
| 2026-10-14T12:00 | 83424 | 83930 | 81514 | 81600 | false | 0.000 |
| 2026-10-14T16:00 | 81600 | 82051 | 81452 | 81791 | false | 0.000 |
| 2026-10-14T20:00 | 81791 | 81939 | 81401 | 81642 | false | 0.000 |
| 2026-10-15T00:00 | 81642 | 81894 | 80188 | 80879 | false | 0.000 |
| 2026-10-15T04:00 | 80879 | 81721 | 80455 | 81493 | false | 0.000 |
| 2026-10-15T08:00 | 81492 | 81540 | 80800 | 80943 | false | 0.000 |
| 2026-10-15T12:00 | 80943 | 82589 | 79732 | 82374 | false | 0.000 |
| 2026-10-15T16:00 | 82374 | 82639 | 81906 | 82351 | false | 0.000 |
| 2026-10-15T20:00 | 82351 | 82551 | 81889 | 82195 | false | 0.000 |
| 2026-10-16T00:00 | 82195 | 82500 | 81638 | 82088 | false | 0.000 |
| 2026-10-16T04:00 | 82088 | 82400 | 81896 | 82260 | false | 0.000 |
| 2026-10-16T08:00 | 82260 | 82901 | 81794 | 82599 | false | 0.000 |
| 2026-10-16T12:00 | 82599 | 82617 | 81289 | 81320 | false | 0.000 |
| 2026-10-16T16:00 | 81320 | 82092 | 80780 | 81557 | false | 0.000 |
| 2026-10-16T20:00 | 81557 | 81798 | 81480 | 81578 | false | 0.000 |
| 2026-10-17T00:00 | 81578 | 81650 | 81373 | 81532 | false | 0.000 |
| 2026-10-17T04:00 | 81532 | 81733 | 81474 | 81697 | false | 0.000 |
| 2026-10-17T08:00 | 81697 | 81725 | 81509 | 81538 | false | 0.000 |
| 2026-10-17T12:00 | 81538 | 81582 | 81262 | 81316 | false | 0.000 |
| 2026-10-17T16:00 | 81316 | 81631 | 81150 | 81575 | false | 0.000 |
| 2026-10-17T20:00 | 81575 | 81686 | 80751 | 81456 | false | 0.000 |
| 2026-10-18T00:00 | 81456 | 82050 | 81366 | 81919 | false | 0.000 |
| 2026-10-18T04:00 | 81919 | 81920 | 81587 | 81645 | false | 0.000 |
| 2026-10-18T08:00 | 81645 | 82269 | 81615 | 82039 | false | 0.000 |
| 2026-10-18T12:00 | 82039 | 82100 | 80956 | 81137 | false | 0.000 |
| 2026-10-18T16:00 | 81137 | 81244 | 80753 | 80841 | false | 0.000 |
| 2026-10-18T20:00 | 80841 | 82200 | 80622 | 82078 | false | 0.000 |
| 2026-10-19T00:00 | 82078 | 82788 | 81978 | 82499 | false | 0.000 |
| 2026-10-19T04:00 | 82499 | 83158 | 82450 | 82695 | false | 0.000 |
| 2026-10-19T08:00 | 82695 | 83074 | 82058 | 82320 | false | 0.000 |
| 2026-10-19T12:00 | 82320 | 82744 | 81724 | 81916 | false | 0.000 |
| 2026-10-19T16:00 | 81916 | 82129 | 81701 | 81841 | false | 0.000 |
| 2026-10-19T20:00 | 81841 | 82240 | 81815 | 81903 | false | 0.000 |
| 2026-10-20T00:00 | 81903 | 82111 | 81146 | 82099 | false | 0.000 |
| 2026-10-20T04:00 | 82099 | 82239 | 81424 | 81520 | false | 0.000 |
| 2026-10-20T08:00 | 81520 | 81626 | 81280 | 81467 | false | 0.000 |
| 2026-10-20T12:00 | 81467 | 83420 | 81282 | 82580 | false | 0.000 |
| 2026-10-20T16:00 | 82580 | 82899 | 82308 | 82572 | false | 0.000 |
| 2026-10-20T20:00 | 82572 | 83164 | 82481 | 82985 | false | 0.000 |

## Oct-window raw demand emits (production rule mirror)
- E=172 2026-10-15T08:00:00.000Z IMPULSE_ORIGIN origin=169 (2026-10-14T20:00:00.000Z) disp=1.535 IMPULSE.swing_low_confirm
- E=175 2026-10-15T20:00:00.000Z IMPULSE_ORIGIN origin=172 (2026-10-15T08:00:00.000Z) disp=1.175 IMPULSE.swing_low_confirm
- E=182 2026-10-17T00:00:00.000Z IMPULSE_ORIGIN origin=179 (2026-10-16T12:00:00.000Z) disp=0.578 IMPULSE.swing_low_confirm
- E=189 2026-10-18T04:00:00.000Z IMPULSE_ORIGIN origin=185 (2026-10-17T12:00:00.000Z) disp=0.753 IMPULSE.swing_low_confirm
- E=202 2026-10-20T08:00:00.000Z IMPULSE_ORIGIN origin=198 (2026-10-19T16:00:00.000Z) disp=0.913 IMPULSE.swing_low_confirm

## Oct-window rejections (sample)
- 2026-10-17T00:00:00.000Z PIVOT.hl_pre_bos: DISPLACEMENT_BELOW_MIN_0.5 d=0.302
- 2026-10-19T04:00:00.000Z IMPULSE.swing_low_confirm: DISPLACEMENT_BELOW_MIN_0.5 d=0.273
- 2026-10-20T08:00:00.000Z PIVOT.hl_pre_bos: DISPLACEMENT_BELOW_MIN_0.5 d=0.043

## Production demand candidates overlapping manual D1
- OR_SD_BTCUSDT_4H_IMPULSE_ORIGIN_DEMAND_origin_290 origin=2026-11-04T00:00:00.000Z zone=76465.7–77441.6 IoU=0.020 lifecycle=ACTIVE

## origin_290 vs D1/D2
- D1 overlap=34.3 IoU=0.020
- D2 overlap=941.6 IoU=0.830

## Supported evidence
- OR_SD_BTCUSDT_4H_IMPULSE_ORIGIN_DEMAND_origin_290 IoU=0.020 zone=76465.7-77441.6
- oct14-20_window:zero_close_to_open_overlap_with_manual_D1
- raw_emit_origin_179:2026-10-16T12:00:00.000Z

## Key findings
- Oct 14–20 BTCUSDT 4H candles traded ~81–83K; manual D1 band 75.7–76.5K does not intersect any close-to-open body in that window.
- Production rules DID emit IMPULSE demand for originIndex 179 (2026-10-16T12:00:00.000Z) with displacement 0.578 ATR — zone geometry anchored on that candle body (~81.3–82.6K), not 75.7–76.5K.
- Oct-16-origin candidate OR_SD_BTCUSDT_4H_IMPULSE_ORIGIN_DEMAND_origin_176 zone 82088.0–82195.3 IoU vs manual D1 = 0.000 lifecycle=BROKEN
- Later origin_290 (2026-11-04) dominates D2 alignment (IoU 0.830) and only minimally touches D1 (IoU 0.020).