# OR ASR Proxy Replay V1

Research-only replay: manual **REFERENCE_LABEL** vs five deterministic proxies on live Binance futures candles.

## Proxies

| ID | Definition |
|----|------------|
| **SPINE_SH_SL** | OR `referenceSh` / `referenceSl` (MSL-9F spine) |
| **PAIR_ENVELOPE** | `max(latest HIGH pair)` / `min(latest LOW pair)` |
| **ACTIVE_LEG_EXTREMES** | Envelope of last two alternating confirmed swings |
| **PROTECTED_SINGLE** | Single PH + single PL only; else `UNAVAILABLE` |
| **MAJOR_COUNTER_PAIR** | HIGH pair `fromPrice` (USB) + LOW pair `toPrice` (LSB) |

Each result records pivot indices, source notes, and pair `significanceBand` when available.

## Break semantics (post-evaluation bars only)

- **Upper:** wick = `high > USB`; close = `close > USB`
- **Lower:** wick = `low < LSB`; close = `close < LSB`
- Break match compares **close break bar index** (manual vs proxy)

No automatic “true breakout” labels.

## Phase plan

| Phase | Coins | Purpose |
|-------|-------|---------|
| A | AVAX | Hypothesis generation |
| B | BTC, ETH | Validation (labels missing in V1) |
| C | SOL | Out-of-sample (labels missing in V1) |

All proxies flagged **`overfitRisk: true`** until Phase B/C labels exist.

## Code & output

- `opportunity-radar-asr-proxy-replay.ts`
- `scripts/or-asr-proxy-replay.ts`
- Full rows: `out/or-asr-proxy-replay.json`

## V1 run snapshot

- Generated: see `out/or-asr-proxy-comparison.json` → `generatedAtUtc`
- AVAX metric rows: **15** (PROTECTED unavailable on all 4 TFs; 5M MAJOR_COUNTER once invalid)
- BTC/ETH/SOL: fetched for future labels; **0** comparison metrics
