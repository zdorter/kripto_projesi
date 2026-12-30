# OR — 15M PULLBACK Research V1

Evaluation UTC: 2026-10-30T16:54:36.781Z
Research id: OR_15M_PULLBACK_RESEARCH_V1
Decision gate: **PARTIALLY_SUPPORTED**

## 1. Objective

Research 15M as a **pullback state** layer under top-down LONG review — not as a generic trend classifier. Respect 1H research outcome (NOT_SUPPORTED for separate 1H SETUP CONTEXT).

## 2. Top-down methodology

Cohorts by production **4H LONG CONTEXT** + MSL:
- **H4_NOT_BULLISH:** 1702
- **H4_BULLISH_NEUTRAL:** 394
- **H4_BULLISH_NOT_SUPPORTIVE:** 32
- **H4_SUPPORTIVE:** 32
- **4H SUPPORTIVE + 1H BULLISH (strong):** 0

## 3. Dataset

- Symbols OK: 9 / 9
- Total 15M evaluations: **2160**
- Standard limit: 300 bars; extended 15M: 1000

## 4. Timeframe synchronization

At each 15M bar T0, refTime = 15M candle open time; 4H/1H/5M use htfClosedBarIndexAtRef (last HTF bar with time <= refTime); snapshots built on candles[0..hi] only.

## 5. R15-1 Pullback anatomy

```json
{
  "m15TrendDistribution": {
    "BULLISH": 316,
    "NEUTRAL": 1474,
    "BEARISH": 370
  },
  "pairComboTop12": [
    [
      "LH+LL",
      654
    ],
    [
      "HH+HL",
      643
    ],
    [
      "LH+HL",
      579
    ],
    [
      "HH+LL",
      284
    ]
  ],
  "breakKind": {
    "BOS_UP": 288,
    "NONE": 1474,
    "BOS_DOWN": 302,
    "CHoCH_UP": 68,
    "CHoCH_DOWN": 28
  },
  "lastSwing": {
    "HIGH": 1080,
    "LOW": 1080
  },
  "topDownSubsetTrend": {
    "NEUTRAL": 304,
    "BEARISH": 82,
    "BULLISH": 72
  }
}
```

## 6. R15-2 Pullback vs reversal

```json
{
  "topDownRelevantN": 458,
  "patternA_containedWeakening": 306,
  "patternA_pct": 66.8122270742358,
  "patternB_invalidation": 159,
  "patternB_pct": 34.71615720524017,
  "patternC_recoveryBreak": 70,
  "patternC_pct": 15.283842794759824,
  "researchStateInTopDown": {
    "NO_CLEAR_STATE": 125,
    "STRUCTURAL_FAILURE": 159,
    "PULLBACK_IN_PROGRESS": 102,
    "PULLBACK_RESOLUTION": 72
  }
}
```

## 7. R15-3 LH+LL vs LH+HL

```json
{
  "lhHlCount": 162,
  "lhLlCount": 105,
  "lhHlM15Trend": {
    "NEUTRAL": 162
  },
  "lhLlM15Trend": {
    "NEUTRAL": 23,
    "BEARISH": 82
  },
  "lhHlResearchState": {
    "PULLBACK_IN_PROGRESS": 102,
    "STRUCTURAL_FAILURE": 60
  },
  "lhLlResearchState": {
    "STRUCTURAL_FAILURE": 91,
    "NO_CLEAR_STATE": 14
  },
  "lhHlBreak": {
    "NONE": 162
  },
  "lhLlBreak": {
    "NONE": 23,
    "BOS_DOWN": 60,
    "CHoCH_UP": 22
  }
}
```

## 8. R15-4 Significance analysis

```json
{
  "highPairBands": {
    "count": 458,
    "microPct": 23.580786026200872,
    "localPct": 14.847161572052403,
    "structuralPct": 12.882096069868995,
    "extendedPct": 48.68995633187773,
    "unknownPct": 0
  },
  "lowPairBands": {
    "count": 458,
    "microPct": 38.209606986899566,
    "localPct": 24.890829694323145,
    "structuralPct": 15.72052401746725,
    "extendedPct": 21.17903930131004,
    "unknownPct": 0
  },
  "legBands": {
    "count": 458,
    "microPct": 0,
    "localPct": 3.4934497816593884,
    "structuralPct": 24.45414847161572,
    "extendedPct": 72.0524017467249,
    "unknownPct": 0
  },
  "lhHlBandCombosTop10": [
    [
      "LH_EXTENDED_HL_MICRO",
      96
    ],
    [
      "LH_EXTENDED_HL_LOCAL",
      67
    ],
    [
      "LH_EXTENDED_HL_EXTENDED",
      50
    ],
    [
      "LH_MICRO_HL_MICRO",
      47
    ],
    [
      "LH_MICRO_HL_STRUCTURAL",
      23
    ],
    [
      "LH_MICRO_HL_EXTENDED",
      22
    ],
    [
      "LH_STRUCTURAL_HL_STRUCTURAL",
      20
    ],
    [
      "LH_LOCAL_HL_STRUCTURAL",
      19
    ],
    [
      "LH_LOCAL_HL_LOCAL",
      18
    ],
    [
      "LH_LOCAL_HL_MICRO",
      16
    ]
  ],
  "lhExtendedHlLocal": 22
}
```

## 9. R15-5 Active-leg analysis

```json
{
  "extendedDownLegCount": 173,
  "extendedDownLegPct": 37.77292576419214,
  "extendedDownWithBearishM15": 69,
  "extendedDownWithFailureState": 79,
  "upRecoveryLegBreakCount": 14,
  "upRecoverySampleFlag": "SMALL_SAMPLE"
}
```

## 10. R15-6 Location analysis

```json
{
  "strongTopDownN": 0,
  "strongTopDownSampleFlag": "SMALL_SAMPLE",
  "regionAllTopDown": {
    "UPPER": 126,
    "MIDDLE": 168,
    "LOWER": 164
  },
  "regionStrongTopDown": {},
  "regionStrongByState": {}
}
```

## 11. R15-7 Break-context analysis

```json
{
  "breakInTopDown": {
    "NONE": 304,
    "BOS_DOWN": 60,
    "CHoCH_UP": 22,
    "BOS_UP": 70,
    "CHoCH_DOWN": 2
  },
  "chochUpCount": 22,
  "bosUpCount": 70,
  "chochDownCount": 2,
  "bosDownCount": 60,
  "resolutionWithChochUp": 0,
  "resolutionWithBosUp": 70,
  "bullishM15NotResolution": 0,
  "bullishM15Total": 72
}
```

## 12. R15-8 5M relationship

```json
{
  "m5TrendByResearchState": {
    "PULLBACK_IN_PROGRESS": {
      "UNKNOWN": 80,
      "BULLISH": 10,
      "NEUTRAL": 11,
      "BEARISH": 1
    },
    "PULLBACK_RESOLUTION": {
      "UNKNOWN": 66,
      "BULLISH": 1,
      "NEUTRAL": 4,
      "BEARISH": 1
    },
    "STRUCTURAL_FAILURE": {
      "UNKNOWN": 126,
      "BEARISH": 9,
      "NEUTRAL": 21,
      "BULLISH": 3
    },
    "NO_CLEAR_STATE": {
      "UNKNOWN": 122,
      "BEARISH": 1,
      "NEUTRAL": 2
    }
  },
  "m5BullishRateByState": {
    "PULLBACK_IN_PROGRESS": {
      "n": 102,
      "m5BullishPct": 9.803921568627452
    },
    "PULLBACK_RESOLUTION": {
      "n": 72,
      "m5BullishPct": 1.3888888888888888
    },
    "STRUCTURAL_FAILURE": {
      "n": 159,
      "m5BullishPct": 1.8867924528301887
    },
    "NO_CLEAR_STATE": {
      "n": 125,
      "m5BullishPct": 0
    }
  }
}
```

## 13. Candidate state model (research labels only)

All evaluations:
- **PULLBACK_RESOLUTION:** 295 (13.7%)
- **NO_CLEAR_STATE:** 1289 (59.7%)
- **STRUCTURAL_FAILURE:** 474 (21.9%)
- **PULLBACK_IN_PROGRESS:** 102 (4.7%)

Top-down relevant (4H BULLISH cohorts):
- **NO_CLEAR_STATE:** 125 (27.3%)
- **STRUCTURAL_FAILURE:** 159 (34.7%)
- **PULLBACK_IN_PROGRESS:** 102 (22.3%)
- **PULLBACK_RESOLUTION:** 72 (15.7%)

## 14. Forward validation

```json
{
  "T+1": {
    "clockTimeApprox": "~15 minutes",
    "byState": {
      "PULLBACK_IN_PROGRESS": {
        "n": 102,
        "stillBullishPct": 12.745098039215685,
        "stillHHHLPct": 33.33333333333333,
        "bearishPct": 8.823529411764707,
        "sampleFlag": "OK"
      },
      "PULLBACK_RESOLUTION": {
        "n": 72,
        "stillBullishPct": 22.22222222222222,
        "stillHHHLPct": 37.5,
        "bearishPct": 12.5,
        "sampleFlag": "OK"
      },
      "STRUCTURAL_FAILURE": {
        "n": 159,
        "stillBullishPct": 13.836477987421384,
        "stillHHHLPct": 37.10691823899371,
        "bearishPct": 11.320754716981133,
        "sampleFlag": "OK"
      },
      "NO_CLEAR_STATE": {
        "n": 125,
        "stillBullishPct": 17.599999999999998,
        "stillHHHLPct": 36,
        "bearishPct": 18.4,
        "sampleFlag": "OK"
      }
    }
  },
  "T+3": {
    "clockTimeApprox": "~45 minutes",
    "byState": {
      "PULLBACK_IN_PROGRESS": {
        "n": 102,
        "stillBullishPct": 17.647058823529413,
        "stillHHHLPct": 40.19607843137255,
        "bearishPct": 8.823529411764707,
        "sampleFlag": "OK"
      },
      "PULLBACK_RESOLUTION": {
        "n": 72,
        "stillBullishPct": 13.88888888888889,
        "stillHHHLPct": 31.944444444444443,
        "bearishPct": 13.88888888888889,
        "sampleFlag": "OK"
      },
      "STRUCTURAL_FAILURE": {
        "n": 159,
        "stillBullishPct": 16.352201257861633,
        "stillHHHLPct": 32.70440251572327,
        "bearishPct": 10.69182389937107,
        "sampleFlag": "OK"
      },
      "NO_CLEAR_STATE": {
        "n": 125,
        "stillBullishPct": 14.399999999999999,
        "stillHHHLPct": 35.199999999999996,
        "bearishPct": 18.4,
        "sampleFlag": "OK"
      }
    }
  },
  "T+6": {
    "clockTimeApprox": "~90 minutes",
    "byState": {
      "PULLBACK_IN_PROGRESS": {
        "n": 102,
        "stillBullishPct": 22.54901960784314,
        "stillHHHLPct": 43.13725490196079,
        "bearishPct": 6.862745098039216,
        "sampleFlag": "OK"
      },
      "PULLBACK_RESOLUTION": {
        "n": 72,
        "stillBullishPct": 8.333333333333332,
        "stillHHHLPct": 27.77777777777778,
        "bearishPct": 15.277777777777779,
        "sampleFlag": "OK"
      },
      "STRUCTURAL_FAILURE": {
        "n": 159,
        "stillBullishPct": 13.836477987421384,
        "stillHHHLPct": 30.18867924528302,
        "bearishPct": 16.352201257861633,
        "sampleFlag": "OK"
      },
      "NO_CLEAR_STATE": {
        "n": 125,
        "stillBullishPct": 11.200000000000001,
        "stillHHHLPct": 34.4,
        "bearishPct": 15.2,
        "sampleFlag": "OK"
      }
    }
  },
  "T+12": {
    "clockTimeApprox": "~180 minutes",
    "byState": {
      "PULLBACK_IN_PROGRESS": {
        "n": 102,
        "stillBullishPct": 10.784313725490197,
        "stillHHHLPct": 39.21568627450981,
        "bearishPct": 11.76470588235294,
        "sampleFlag": "OK"
      },
      "PULLBACK_RESOLUTION": {
        "n": 72,
        "stillBullishPct": 8.333333333333332,
        "stillHHHLPct": 22.22222222222222,
        "bearishPct": 18.055555555555554,
        "sampleFlag": "OK"
      },
      "STRUCTURAL_FAILURE": {
        "n": 159,
        "stillBullishPct": 15.09433962264151,
        "stillHHHLPct": 30.18867924528302,
        "bearishPct": 14.465408805031446,
        "sampleFlag": "OK"
      },
      "NO_CLEAR_STATE": {
        "n": 125,
        "stillBullishPct": 8,
        "stillHHHLPct": 28.799999999999997,
        "bearishPct": 15.2,
        "sampleFlag": "OK"
      }
    }
  },
  "T+24": {
    "clockTimeApprox": "~360 minutes",
    "byState": {
      "PULLBACK_IN_PROGRESS": {
        "n": 102,
        "stillBullishPct": 9.803921568627452,
        "stillHHHLPct": 26.47058823529412,
        "bearishPct": 12.745098039215685,
        "sampleFlag": "OK"
      },
      "PULLBACK_RESOLUTION": {
        "n": 72,
        "stillBullishPct": 9.722222222222223,
        "stillHHHLPct": 20.833333333333336,
        "bearishPct": 16.666666666666664,
        "sampleFlag": "OK"
      },
      "STRUCTURAL_FAILURE": {
        "n": 159,
        "stillBullishPct": 8.80503144654088,
        "stillHHHLPct": 35.22012578616352,
        "bearishPct": 15.09433962264151,
        "sampleFlag": "OK"
      },
      "NO_CLEAR_STATE": {
        "n": 125,
        "stillBullishPct": 7.199999999999999,
        "stillHHHLPct": 21.6,
        "bearishPct": 15.2,
        "sampleFlag": "OK"
      }
    }
  }
}
```

## 15. Comparison with current manual-review fields

```json
{
  "totalTopDown": 458,
  "researchStateAssigned": 333,
  "noClearStatePct": 27.292576419213976,
  "m15BullishCount": 72,
  "overlapBullishAndResolution": 72,
  "overlapPctOfBullish": 100,
  "m15BearishCount": 82,
  "bearishLabeledInProgress": 0,
  "bearishLabeledFailure": 82,
  "conclusionHint": "If NO_CLEAR_STATE dominates or state ≈ MSL trend, raw manual fields likely sufficient."
}
```

## 16. Limitations
- 300-bar fetch limits historical depth; extended 15M used for forward paths.
- Research states are hypothesis rules — not threshold-optimized on forward outcomes.
- Strong top-down cohort (4H SUPPORTIVE + 1H BULLISH) may be small-sample.
- 1H has no production SETUP classifier — 1H MSL + structure only.

## 17. Final decision

**PARTIALLY_SUPPORTED**

## 18. Recommended next step

- Further research may refine pullback states; do not productionize without larger strong-top-down samples.
- Keep distinguishing MSL trend from pullback state in UI copy.

---
MSL = unchanged · 4H LONG CONTEXT = unchanged · 15M production classifier = NOT IMPLEMENTED