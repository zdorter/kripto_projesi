# OR ASR Manual Dataset V1

**Kind:** `REFERENCE_LABEL` (not ground truth) · **Schema:** `1.0` · Research only

## Scope

| Symbol | 4H | 1H | 15M | 5M |
|--------|----|----|-----|-----|
| AVAXUSDT | REFERENCE_LABEL | REFERENCE_LABEL | REFERENCE_LABEL | REFERENCE_LABEL |
| BTCUSDT | REFERENCE_LABEL | REFERENCE_LABEL | MISSING | MISSING |
| ETHUSDT | REFERENCE_LABEL | REFERENCE_LABEL | REFERENCE_LABEL | REFERENCE_LABEL |
| SOLUSDT | REFERENCE_LABEL | REFERENCE_LABEL | MISSING | MISSING |

**Valid reference labels:** 12/16 (Phase B) — see [OR_ASR_MANUAL_LABELING_PHASE_B_V1.md](./OR_ASR_MANUAL_LABELING_PHASE_B_V1.md)

## Entry fields

See `AsrManualLabelEntry` in `opportunity-radar-asr-manual-dataset.ts`:

- `status`: `REFERENCE_LABEL` | `MISSING_MANUAL_LABEL`
- `evaluationTimestampUtc`, `referencePrice`, `usb`, `lsb`
- `usbSource` / `lsbSource`: `MAJOR_SWING` | `PAIR_ENVELOPE` | `ACTIVE_LEG` | `PROTECTED_LEVEL` | `RANGE_BOUNDARY` | `OTHER`
- `confidence`: HIGH | MEDIUM | LOW
- `notes`: free-text drawing rationale

## AVAX reference values (session Oct 2026)

| TF | evaluationTimestampUtc | ref price | USB | LSB | usbSource | lsbSource |
|----|------------------------|-----------|-----|-----|-----------|-----------|
| 4H | 2026-10-31T16:00:00Z | 8.61 | 9.029 | 8.283 | MAJOR_SWING | RANGE_BOUNDARY |
| 1H | 2026-10-31T19:00:00Z | 8.61 | 8.63 | 8.26 | PAIR_ENVELOPE | PAIR_ENVELOPE |
| 15M | 2026-10-31T20:00:00Z | 8.61 | 8.648 | 8.413 | ACTIVE_LEG | ACTIVE_LEG |
| 5M | 2026-10-31T20:15:00Z | 8.60 | 8.631 | 8.531 | ACTIVE_LEG | ACTIVE_LEG |

No prices invented for BTC/ETH/SOL.

## Export

- Catalog builder: `buildAsrManualLabelCatalogV1()`
- JSON: `out/or-asr-manual-labels.json`

## Regenerate

```bash
npx tsx scripts/or-asr-proxy-replay.ts
```
