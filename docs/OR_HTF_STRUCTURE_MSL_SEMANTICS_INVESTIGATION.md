# HTF_STRUCTURE_BULLISH vs MSL NEUTRAL — Investigation (read-only)

Date: 2026-10-30  
Scope: Terminology / semantic consistency (BTCUSDT LEG FORMING case).  
**No production logic changed.**

## Verdict

**A — Correct and intentional** (with naming that is easy to misread).

`BTCUSDT:HTF_STRUCTURE_BULLISH` is a **lifecycle chain id** for the bullish HTF structure *family* (transition + leg forming). It is **not** the MSL 4H trend label.

`HTF STRUCTURE LEG FORMING BULLISH` is a **separate Radar detector** that may fire while 4H MSL is **NEUTRAL** or **BEARISH**. That is explicit in record copy and UI stage text.

## Data flow (production)

```
4H candles
  → buildMarketStructureSnapshotAtBar (MSL swings, breaks, trendContext via detectTrend)
  → buildStructuralSnapshotFromCandles (OR timeframe snapshots + 4H longContext)
  → detectOpportunitiesForSymbol (pullback detector)
  → detectHtfStructureOpportunities (HTF transition / leg forming)
  → lifecycle ingest → stored alertSnapshot (frozen)
  → detail UI: alertSnapshot vs current re-fetch for "Current market"
  → LONG REVIEW: current structural snapshot (not alert snapshot unless fallback)
```

## A. Source of `HTF_STRUCTURE_BULLISH`

`opportunity-radar-lifecycle.ts` — `htfStructureChainId(symbol, bullish)`:

```text
${symbol}:HTF_STRUCTURE_BULLISH   // bullish HTF structure patterns
${symbol}:HTF_STRUCTURE_BEARISH   // bearish HTF structure patterns
```

Assigned via `opportunityChainIdForPattern` for:

- `HTF_STRUCTURE_TRANSITION_BULLISH` / `_BEARISH`
- `HTF_STRUCTURE_LEG_FORMING_BULLISH` / `_BEARISH`

## B. Condition for `HTF STRUCTURE LEG FORMING BULLISH`

`opportunity-radar-htf-structure.ts` — `detectHtfStructureOpportunities`:

1. `h4Trend !== "BULLISH"` (NEUTRAL or BEARISH allowed).
2. `chainHasPriorHtfTransition(bullChainRecords, true)` — prior `HTF_STRUCTURE_TRANSITION_BULLISH` on same chain.
3. `detectBullishLegForming(structuralSnapshot)`:
   - `h4.trendContext !== "BULLISH"`
   - **latest high structure label === `"HH"`** (only this; low label not checked).

If (1–3), emit `patternId: HTF_STRUCTURE_LEG_FORMING_BULLISH`, `alertLevel: HTF_STRUCTURE_LEG_FORMING`, `breakEvent: null`.

**Does not call `detectTrend()`.** Uses OR snapshot labels already produced by MSL pipeline.

## C. Source of pattern name / copy

`buildHtfRecord` in `opportunity-radar-htf-structure.ts`:

- `patternId` as above
- `reason`: `"4H structure leg forming (bullish development under review) — 4H trend is ${h4}; MSL trend confirmation not redefined."`
- `whyGenerated`: close-confirmed break path for *transition*; leg forming uses MSL structural reference without attaching a new break to the record (`htf4hBreak: null` for leg forming).

UI stage (`opportunity-radar-page.ts`):

> "4H LEG FORMING — first new structural leg on 4H; **trend not yet confirmed by MSL**."

## D. How this differs from MSL trend

| | MSL 4H trend | HTF LEG FORMING BULLISH |
|---|----------------|-------------------------|
| Function | `detectTrend()` on confirmed spine/pairs | `detectBullishLegForming()` |
| Bullish confirmation | Requires HH+HL (and last swing HIGH for BULLISH) | Requires **HH on latest high label only** |
| Mixed HH+LL | **NEUTRAL** | Can still satisfy leg forming if HH is latest high label |
| Purpose | Confirmed structural trend state | Post-transition **development** on bullish HTF chain |

MSL answers: "Is confirmed trend BULLISH / BEARISH / NEUTRAL?"  
HTF leg forming answers: "After a prior bullish 4H transition on this chain, did we print a new **HH** while trend is not yet BULLISH?"

## E. HTF_STRUCTURE_BULLISH + MSL NEUTRAL — intentional?

**Yes.** Leg forming **requires** `h4Trend !== "BULLISH"`. NEUTRAL (including HH+LL mixed) is an expected combination.

Tests: `opportunity-radar-htf-structure.test.ts` — "leg forming requires prior transition on chain" uses `trendContext: "NEUTRAL"` and `highStructureLabels: ["HH"]`.

## F. BTC case (HH + LL, MSL NEUTRAL, LEG FORMING)

Given user-reported structure:

- Latest high label **HH** → `detectBullishLegForming` **true** (if trend ≠ BULLISH).
- Latest low label **LL** → MSL **NEUTRAL** (mixed HH+LL).
- Active chain **BTCUSDT:HTF_STRUCTURE_BULLISH** seq 4 → prior **HTF_STRUCTURE_TRANSITION_BULLISH** on chain (required for leg forming path).
- **Not** a contradiction in code: Radar is tracking **bullish leg development after transition**, not "MSL is BULLISH".

Micro HH + EXTENDED LL + EXTENDED leg are descriptive metrics on the same snapshot; they do not gate leg forming.

## G. Alert snapshot vs current market

Expected:

- **Alert** `alertSnapshot` is **immutable** at ingest (`alertSnapshot` on `OpportunityRecord`).
- **Current market** block re-evaluates live candles at `evaluatedAtUtc` (later time).
- SH/SL, location refs, and sub-TF structure **will differ** across ~3h+ (alert 14:10 UTC vs current 17:59 UTC) as new swings confirm.

Test: "historical HTF alert snapshot immutable after re-ingest" in `opportunity-radar-htf-structure.test.ts`.

## H. Real bug?

**No logic bug identified** against implemented rules.

**Semantic / UX risk:** Chain suffix `HTF_STRUCTURE_BULLISH` reads like "structure is bullish" but means **bullish HTF structure event chain**, compatible with MSL NEUTRAL.

`contextLabel: "ALIGNED"` on HTF records is pattern-family alignment, not "all TFs bullish".

## I. Terminology (proposal only — not implemented)

| Current | Issue | Proposed (example) |
|---------|--------|---------------------|
| Chain `HTF_STRUCTURE_BULLISH` | Implies MSL bullish | `HTF_BULLISH_STRUCTURE_CHAIN` or `HTF_BULLISH_DEVELOPMENT_CHAIN` |
| Pattern `HTF_STRUCTURE_LEG_FORMING_BULLISH` | "Bullish" reads as trend | Keep pattern id for compatibility; UI already says "leg forming" |

Rename would touch: `htfStructureChainId`, stored `chainId` on records, filters, tests, UI labels — **lifecycle / migration** consideration if historical chains must remain addressable.

## Cohort note (logic-derived, not historical replay)

At **leg forming emit time**, 4H MSL is **never BULLISH** by code.  
At **transition emit time**, 4H MSL is **NEUTRAL or BEARISH**.  
An **ACTIVE** chain labeled `HTF_STRUCTURE_BULLISH` can coexist with **current** MSL BULLISH/NEUTRAL/BEARISH as market evolves after the alert.

---

MSL / detectTrend / HTF detector: **unchanged** in this investigation.
