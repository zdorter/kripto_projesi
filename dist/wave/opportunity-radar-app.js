var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/opportunity-radar/opportunity-radar-deduplication.ts
function opportunityAlertFingerprint(record) {
  return [
    record.symbol,
    record.patternId,
    record.alertLevel,
    record.contextLabel,
    record.alertSnapshot.eventSignature
  ].join("|");
}
function shouldEmitOpportunityAlert(record, lastFingerprintBySymbolPattern) {
  const key = `${record.symbol}|${record.patternId}`;
  const fp = opportunityAlertFingerprint(record);
  const prev = lastFingerprintBySymbolPattern.get(key);
  return prev !== fp;
}
function applyEmittedFingerprint(record, lastFingerprintBySymbolPattern) {
  const key = `${record.symbol}|${record.patternId}`;
  lastFingerprintBySymbolPattern.set(key, opportunityAlertFingerprint(record));
}
var init_opportunity_radar_deduplication = __esm({
  "src/opportunity-radar/opportunity-radar-deduplication.ts"() {
    "use strict";
  }
});

// src/opportunity-radar/opportunity-radar-store.ts
function createInMemoryOpportunityHistoryStore() {
  const records = [];
  const fingerprints = /* @__PURE__ */ new Map();
  return {
    list() {
      return [...records];
    },
    append(record) {
      const copy = structuredClone(record);
      records.push(copy);
      applyEmittedFingerprint(copy, fingerprints);
    },
    lastForSymbol(symbol) {
      for (let i = records.length - 1; i >= 0; i--) {
        if (records[i].symbol === symbol) {
          return records[i];
        }
      }
      return null;
    },
    lastActiveForSymbol(symbol) {
      for (let i = records.length - 1; i >= 0; i--) {
        const r = records[i];
        if (r.symbol === symbol && (r.lifecyclePhase ?? "ACTIVE") === "ACTIVE") {
          return r;
        }
      }
      return null;
    },
    recordsForChain(chainId) {
      return records.filter((r) => r.chainId === chainId);
    },
    markChainExpiredExcept(chainId, keepRecordId) {
      for (const r of records) {
        if (r.chainId === chainId && r.id !== keepRecordId && (r.lifecyclePhase ?? "ACTIVE") === "ACTIVE") {
          r.lifecyclePhase = "EXPIRED";
        }
      }
    },
    expireRecordsMatching(predicate) {
      let n = 0;
      for (const r of records) {
        if ((r.lifecyclePhase ?? "ACTIVE") === "ACTIVE" && predicate(r)) {
          r.lifecyclePhase = "EXPIRED";
          n += 1;
        }
      }
      return n;
    },
    lastFingerprintBySymbolPattern() {
      return new Map(fingerprints);
    }
  };
}
function ingestOpportunityIfNew(store2, record) {
  const fps = store2.lastFingerprintBySymbolPattern();
  if (!shouldEmitOpportunityAlert(record, fps)) {
    return { accepted: false, duplicate: true };
  }
  store2.append(record);
  return { accepted: true, duplicate: false };
}
var init_opportunity_radar_store = __esm({
  "src/opportunity-radar/opportunity-radar-store.ts"() {
    "use strict";
    init_opportunity_radar_deduplication();
  }
});

// src/opportunity-radar/opportunity-radar-idb.ts
function openIdb() {
  if (idbOpenPromise) {
    return idbOpenPromise;
  }
  idbOpenPromise = new Promise((resolve, reject) => {
    if (typeof globalThis.indexedDB === "undefined") {
      reject(new Error("IndexedDB not available"));
      return;
    }
    const req = indexedDB.open(OPPORTUNITY_RADAR_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(OPPORTUNITY_RADAR_IDB_STORE)) {
        req.result.createObjectStore(OPPORTUNITY_RADAR_IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return idbOpenPromise;
}
async function loadOpportunityHistoryFromIdb() {
  try {
    const db = await openIdb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(OPPORTUNITY_RADAR_IDB_STORE, "readonly");
      const req = tx.objectStore(OPPORTUNITY_RADAR_IDB_STORE).get(OPPORTUNITY_RADAR_IDB_KEY);
      req.onsuccess = () => {
        const val = req.result;
        resolve(Array.isArray(val) ? val : []);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}
async function saveOpportunityHistoryToIdb(records) {
  const db = await openIdb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(OPPORTUNITY_RADAR_IDB_STORE, "readwrite");
    tx.objectStore(OPPORTUNITY_RADAR_IDB_STORE).put([...records], OPPORTUNITY_RADAR_IDB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
var OPPORTUNITY_RADAR_IDB_NAME, OPPORTUNITY_RADAR_IDB_STORE, OPPORTUNITY_RADAR_IDB_KEY, idbOpenPromise;
var init_opportunity_radar_idb = __esm({
  "src/opportunity-radar/opportunity-radar-idb.ts"() {
    "use strict";
    OPPORTUNITY_RADAR_IDB_NAME = "opportunity-radar-db";
    OPPORTUNITY_RADAR_IDB_STORE = "history";
    OPPORTUNITY_RADAR_IDB_KEY = "opportunity-history-v1";
    idbOpenPromise = null;
  }
});

// src/wave/types.ts
var DEFAULT_SWING_CONFIG;
var init_types = __esm({
  "src/wave/types.ts"() {
    "use strict";
    DEFAULT_SWING_CONFIG = {
      leftBars: 5,
      rightBars: 5,
      atrPeriod: 14,
      minAtrMultiplier: 0.5
    };
  }
});

// src/wave/swing-detector.ts
function mergeSwingConfig(partial) {
  return { ...DEFAULT_SWING_CONFIG, ...partial };
}
function trueRange(candles, index) {
  if (index <= 0) {
    return candles[index].high - candles[index].low;
  }
  const prevClose = candles[index - 1].close;
  const c = candles[index];
  return Math.max(
    c.high - c.low,
    Math.abs(c.high - prevClose),
    Math.abs(c.low - prevClose)
  );
}
function computeAtrSeries(candles, period) {
  const atr = new Array(candles.length).fill(0);
  if (candles.length === 0 || period < 1) {
    return atr;
  }
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    const tr = trueRange(candles, i);
    if (i < period) {
      sum += tr;
      if (i === period - 1) {
        atr[i] = sum / period;
      }
    } else {
      atr[i] = (atr[i - 1] * (period - 1) + tr) / period;
    }
  }
  return atr;
}
function isPivotHigh(candles, index, leftBars, rightBars) {
  const h = candles[index].high;
  for (let j = index - leftBars; j <= index + rightBars; j++) {
    if (j === index) continue;
    if (j < 0 || j >= candles.length) return false;
    if (candles[j].high >= h) return false;
  }
  return true;
}
function isPivotLow(candles, index, leftBars, rightBars) {
  const l = candles[index].low;
  for (let j = index - leftBars; j <= index + rightBars; j++) {
    if (j === index) continue;
    if (j < 0 || j >= candles.length) return false;
    if (candles[j].low <= l) return false;
  }
  return true;
}
function pivotProminence(candles, index, type, leftBars, rightBars) {
  if (type === "HIGH") {
    let minSurrounding = Infinity;
    for (let j = index - leftBars; j <= index + rightBars; j++) {
      if (j === index) continue;
      minSurrounding = Math.min(minSurrounding, candles[j].high);
    }
    return candles[index].high - minSurrounding;
  }
  let maxSurrounding = -Infinity;
  for (let j = index - leftBars; j <= index + rightBars; j++) {
    if (j === index) continue;
    maxSurrounding = Math.max(maxSurrounding, candles[j].low);
  }
  return maxSurrounding - candles[index].low;
}
function computeSwingStrength(prominence, atrAtPivot, minAtrMultiplier) {
  if (!isFinite(prominence) || prominence <= 0) {
    return 0;
  }
  const floor = Math.max(atrAtPivot * minAtrMultiplier, 1e-12);
  const ratio = prominence / floor;
  const scaled = Math.min(1, ratio / 3) * 100;
  return Math.round(Math.max(0, Math.min(100, scaled)));
}
function detectSwings(candles, configPartial) {
  const config = mergeSwingConfig(configPartial);
  const { leftBars, rightBars, atrPeriod, minAtrMultiplier } = config;
  const swings = [];
  if (candles.length < leftBars + rightBars + 1) {
    return swings;
  }
  const atrSeries = computeAtrSeries(candles, atrPeriod);
  for (let i = leftBars; i <= candles.length - 1 - rightBars; i++) {
    const confirmed = i + rightBars < candles.length;
    const atrAt4 = atrSeries[i] > 0 ? atrSeries[i] : trueRange(candles, i);
    if (isPivotHigh(candles, i, leftBars, rightBars)) {
      const prominence = pivotProminence(
        candles,
        i,
        "HIGH",
        leftBars,
        rightBars
      );
      if (prominence < atrAt4 * minAtrMultiplier) {
        continue;
      }
      const strength = computeSwingStrength(
        prominence,
        atrAt4,
        minAtrMultiplier
      );
      swings.push({
        index: i,
        time: candles[i].time,
        price: candles[i].high,
        type: "HIGH",
        strength,
        confirmed
      });
    } else if (isPivotLow(candles, i, leftBars, rightBars)) {
      const prominence = pivotProminence(
        candles,
        i,
        "LOW",
        leftBars,
        rightBars
      );
      if (prominence < atrAt4 * minAtrMultiplier) {
        continue;
      }
      const strength = computeSwingStrength(
        prominence,
        atrAt4,
        minAtrMultiplier
      );
      swings.push({
        index: i,
        time: candles[i].time,
        price: candles[i].low,
        type: "LOW",
        strength,
        confirmed
      });
    }
  }
  return swings.sort((a, b) => a.index - b.index);
}
var init_swing_detector = __esm({
  "src/wave/swing-detector.ts"() {
    "use strict";
    init_types();
  }
});

// src/wave/trend-detector.ts
function classifyHighStructure(previous, current) {
  return current.price > previous.price ? "HH" : "LH";
}
function classifyLowStructure(previous, current) {
  return current.price > previous.price ? "HL" : "LL";
}
function detectTrend(swings) {
  const highs = swings.filter((s) => s.type === "HIGH" && s.confirmed);
  const lows = swings.filter((s) => s.type === "LOW" && s.confirmed);
  if (highs.length < 2 || lows.length < 2) {
    return "NEUTRAL";
  }
  const lastHigh = highs[highs.length - 1];
  const prevHigh = highs[highs.length - 2];
  const lastLow = lows[lows.length - 1];
  const prevLow = lows[lows.length - 2];
  const highStructure = classifyHighStructure(prevHigh, lastHigh);
  const lowStructure = classifyLowStructure(prevLow, lastLow);
  const confirmed = swings.filter((s) => s.confirmed);
  const lastSwing = confirmed[confirmed.length - 1];
  if (highStructure === "HH" && lowStructure === "HL" && lastSwing.type === "HIGH") {
    return "BULLISH";
  }
  if (highStructure === "LH" && lowStructure === "LL" && lastSwing.type === "LOW") {
    return "BEARISH";
  }
  return "NEUTRAL";
}
var init_trend_detector = __esm({
  "src/wave/trend-detector.ts"() {
    "use strict";
  }
});

// src/wave/market-structure/market-structure-break-types.ts
var MARKET_STRUCTURE_BREAK_CONTEXT_SCHEMA_VERSION, MARKET_STRUCTURE_BREAK_RESEARCH_RULE_ID, MARKET_STRUCTURE_BREAK_TRIGGER_WICK_INCLUSIVE_RULE_ID, MARKET_STRUCTURE_BREAK_REFERENCE_REGISTRY_RULE_ID, MARKET_STRUCTURE_BREAK_OBSERVATION_RULE_ID, MARKET_STRUCTURE_BOS_CONTINUATION_RULE_ID, MARKET_STRUCTURE_CHOCH_COUNTER_BREAK_RULE_ID, MARKET_STRUCTURE_PROTECTED_BREAK_CONSUME_RULE_ID, MARKET_STRUCTURE_BREAK_PRICE_EPS;
var init_market_structure_break_types = __esm({
  "src/wave/market-structure/market-structure-break-types.ts"() {
    "use strict";
    MARKET_STRUCTURE_BREAK_CONTEXT_SCHEMA_VERSION = "1.0";
    MARKET_STRUCTURE_BREAK_RESEARCH_RULE_ID = "MARKET_STRUCTURE_BREAK_RESEARCH_V1";
    MARKET_STRUCTURE_BREAK_TRIGGER_WICK_INCLUSIVE_RULE_ID = "MARKET_STRUCTURE_BREAK_TRIGGER_WICK_INCLUSIVE_V1";
    MARKET_STRUCTURE_BREAK_REFERENCE_REGISTRY_RULE_ID = "MARKET_STRUCTURE_BREAK_REFERENCE_REGISTRY_V1";
    MARKET_STRUCTURE_BREAK_OBSERVATION_RULE_ID = "MARKET_STRUCTURE_BREAK_OBSERVATION_V1";
    MARKET_STRUCTURE_BOS_CONTINUATION_RULE_ID = "MARKET_STRUCTURE_BOS_CONTINUATION_V1";
    MARKET_STRUCTURE_CHOCH_COUNTER_BREAK_RULE_ID = "MARKET_STRUCTURE_CHOCH_COUNTER_BREAK_V1";
    MARKET_STRUCTURE_PROTECTED_BREAK_CONSUME_RULE_ID = "MARKET_STRUCTURE_PROTECTED_BREAK_CONSUME_V1";
    MARKET_STRUCTURE_BREAK_PRICE_EPS = 1e-9;
  }
});

// src/wave/market-structure/market-structure-break.ts
function registryKey(type, pivotIndex) {
  return `${type}:${pivotIndex}`;
}
function allAnnotations(snapshot) {
  return [
    ...snapshot.zigzag.externalStructure,
    ...snapshot.zigzag.internalStructure
  ];
}
function annotationForPivot(snapshot, pivotIndex, type) {
  return allAnnotations(snapshot).find(
    (a) => a.pivotIndex === pivotIndex && a.type === type
  ) ?? null;
}
function metadataForPivot(snapshot, pivotIndex, type, knownAtFallback) {
  const ann = annotationForPivot(snapshot, pivotIndex, type);
  return {
    referenceScope: ann?.scope ?? "UNRESOLVED",
    referenceStructureLabel: ann?.structureLabel ?? "UNKNOWN",
    referenceKnownAtBarIndex: ann?.knownAtBarIndex ?? knownAtFallback
  };
}
function mergeRegistryEntry(map, partial) {
  const key = registryKey(partial.referenceType, partial.referencePivotIndex);
  const existing = map.get(key);
  const sources = existing ? [.../* @__PURE__ */ new Set([...existing.referenceSources, partial.addSource])].sort() : [partial.addSource];
  const protectedCodes = [
    .../* @__PURE__ */ new Set([
      ...existing?.sourceProtectedReasonCodes ?? [],
      ...partial.sourceProtectedReasonCodes ?? []
    ])
  ].sort();
  map.set(key, {
    referencePivotIndex: partial.referencePivotIndex,
    referencePrice: partial.referencePrice,
    referenceType: partial.referenceType,
    referenceKnownAtBarIndex: Math.max(
      existing?.referenceKnownAtBarIndex ?? 0,
      partial.referenceKnownAtBarIndex
    ),
    referenceScope: existing?.referenceScope === "UNRESOLVED" ? partial.referenceScope : existing?.referenceScope ?? partial.referenceScope,
    referenceStructureLabel: existing?.referenceStructureLabel === "UNKNOWN" ? partial.referenceStructureLabel : existing?.referenceStructureLabel ?? partial.referenceStructureLabel,
    referenceSources: sources,
    sourceProtectedReasonCodes: (protectedCodes?.length ?? 0) > 0 ? protectedCodes : void 0
  });
}
function addProtectedToRegistry(map, snapshot, candidate) {
  const meta = metadataForPivot(
    snapshot,
    candidate.pivotIndex,
    candidate.type,
    candidate.protectedStatusKnownAtBarIndex
  );
  mergeRegistryEntry(map, {
    ...meta,
    referencePivotIndex: candidate.pivotIndex,
    referencePrice: candidate.price,
    referenceType: candidate.type,
    referenceKnownAtBarIndex: Math.max(
      meta.referenceKnownAtBarIndex,
      candidate.protectedStatusKnownAtBarIndex
    ),
    referenceScope: candidate.scope ?? meta.referenceScope,
    referenceStructureLabel: candidate.structureLabelAtSelection ?? meta.referenceStructureLabel,
    sourceProtectedReasonCodes: [...candidate.selectionReasonCodes],
    addSource: "PROTECTED"
  });
}
function buildReferenceRegistry(snapshot) {
  const E = snapshot.evaluationBarIndex;
  const rightBars = snapshot.confirmationLagBars;
  const map = /* @__PURE__ */ new Map();
  for (const swing of snapshot.confirmedSwings) {
    if (swing.index + rightBars > E) {
      continue;
    }
    const knownAt = swing.index + rightBars;
    const meta = metadataForPivot(snapshot, swing.index, swing.type, knownAt);
    mergeRegistryEntry(map, {
      ...meta,
      referencePivotIndex: swing.index,
      referencePrice: swing.price,
      referenceType: swing.type,
      referenceKnownAtBarIndex: knownAt,
      addSource: "SWING"
    });
    const ann = annotationForPivot(snapshot, swing.index, swing.type);
    if (ann && ann.equalStructureDiagnostic !== "NONE") {
      mergeRegistryEntry(map, {
        ...meta,
        referencePivotIndex: swing.index,
        referencePrice: swing.price,
        referenceType: swing.type,
        referenceKnownAtBarIndex: knownAt,
        addSource: "EQUAL_DIAGNOSTIC"
      });
    }
  }
  for (const c of snapshot.protected.protectedHighs) {
    if (c.protectedStatusKnownAtBarIndex <= E) {
      addProtectedToRegistry(map, snapshot, c);
    }
  }
  for (const c of snapshot.protected.protectedLows) {
    if (c.protectedStatusKnownAtBarIndex <= E) {
      addProtectedToRegistry(map, snapshot, c);
    }
  }
  for (const pair of snapshot.structurePairs) {
    if (pair.knownAtBarIndex > E) {
      continue;
    }
    const kind = pair.kind;
    for (const [pivotIndex, price] of [
      [pair.fromIndex, pair.fromPrice],
      [pair.toIndex, pair.toPrice]
    ]) {
      const knownAt = pivotIndex + rightBars;
      if (knownAt > E) {
        continue;
      }
      const meta = metadataForPivot(snapshot, pivotIndex, kind, knownAt);
      mergeRegistryEntry(map, {
        ...meta,
        referencePivotIndex: pivotIndex,
        referencePrice: price,
        referenceType: kind,
        referenceKnownAtBarIndex: knownAt,
        addSource: "PAIR_ENDPOINT"
      });
    }
  }
  return [...map.values()].sort((a, b) => {
    if (a.referencePivotIndex !== b.referencePivotIndex) {
      return a.referencePivotIndex - b.referencePivotIndex;
    }
    return a.referenceType.localeCompare(b.referenceType);
  });
}
function wickTriggers(referenceType, referencePrice, candle) {
  if (referenceType === "HIGH") {
    return candle.high >= referencePrice - MARKET_STRUCTURE_BREAK_PRICE_EPS;
  }
  return candle.low <= referencePrice + MARKET_STRUCTURE_BREAK_PRICE_EPS;
}
function directionForType(referenceType) {
  return referenceType === "HIGH" ? "UP" : "DOWN";
}
function scanBreakObservations(registry, candles, E) {
  const observations = [];
  for (const ref of registry) {
    if (ref.referenceKnownAtBarIndex > E) {
      continue;
    }
    const direction = directionForType(ref.referenceType);
    let triggerBarIndex = null;
    for (let i = ref.referenceKnownAtBarIndex; i <= E && i < candles.length; i++) {
      if (wickTriggers(ref.referenceType, ref.referencePrice, candles[i])) {
        triggerBarIndex = i;
        break;
      }
    }
    if (triggerBarIndex === null) {
      continue;
    }
    const observationId = `bo:${ref.referencePivotIndex}:${ref.referenceType}:${triggerBarIndex}:${direction}`;
    observations.push({
      observationId,
      ruleId: MARKET_STRUCTURE_BREAK_OBSERVATION_RULE_ID,
      referencePivotIndex: ref.referencePivotIndex,
      referencePrice: ref.referencePrice,
      referenceType: ref.referenceType,
      referenceKnownAtBarIndex: ref.referenceKnownAtBarIndex,
      referenceScope: ref.referenceScope,
      referenceStructureLabel: ref.referenceStructureLabel,
      referenceSources: ref.referenceSources,
      sourceProtectedReasonCodes: ref.sourceProtectedReasonCodes,
      direction,
      triggerBarIndex,
      triggerKind: "WICK_INCLUSIVE_V1",
      knownAtBarIndex: triggerBarIndex,
      confirmationBarIndex: null,
      evidenceTag: "DIRECT_OBSERVATION"
    });
  }
  observations.sort((a, b) => {
    if (a.triggerBarIndex !== b.triggerBarIndex) {
      return a.triggerBarIndex - b.triggerBarIndex;
    }
    if (a.referencePivotIndex !== b.referencePivotIndex) {
      return a.referencePivotIndex - b.referencePivotIndex;
    }
    return a.referenceType.localeCompare(b.referenceType);
  });
  return observations;
}
function classifyEvents(observations, trendContext) {
  const events = [];
  for (const obs of observations) {
    let eventType = null;
    let classificationRuleId = null;
    if (trendContext === "BULLISH" && obs.direction === "UP" && obs.referenceType === "HIGH") {
      eventType = "BOS";
      classificationRuleId = MARKET_STRUCTURE_BOS_CONTINUATION_RULE_ID;
    } else if (trendContext === "BEARISH" && obs.direction === "DOWN" && obs.referenceType === "LOW") {
      eventType = "BOS";
      classificationRuleId = MARKET_STRUCTURE_BOS_CONTINUATION_RULE_ID;
    } else if (trendContext === "BULLISH" && obs.direction === "DOWN" && obs.referenceType === "LOW") {
      eventType = "CHoCH";
      classificationRuleId = MARKET_STRUCTURE_CHOCH_COUNTER_BREAK_RULE_ID;
    } else if (trendContext === "BEARISH" && obs.direction === "UP" && obs.referenceType === "HIGH") {
      eventType = "CHoCH";
      classificationRuleId = MARKET_STRUCTURE_CHOCH_COUNTER_BREAK_RULE_ID;
    }
    if (!eventType || !classificationRuleId) {
      continue;
    }
    events.push({
      eventId: `ce:${eventType}:${obs.observationId}`,
      eventType,
      classificationRuleId,
      derivedFromObservationId: obs.observationId,
      evidenceTag: "RULE_CLASSIFICATION",
      direction: obs.direction,
      referencePivotIndex: obs.referencePivotIndex,
      referencePrice: obs.referencePrice,
      referenceType: obs.referenceType,
      referenceScope: obs.referenceScope,
      triggerBarIndex: obs.triggerBarIndex,
      knownAtBarIndex: obs.knownAtBarIndex,
      trendContextAtClassification: trendContext
    });
  }
  return events;
}
function collectProtectedAmbiguity(protectedCtx, classifiedEvents, observations) {
  const unresolved = [];
  const multiLow = protectedCtx.unresolved.some(
    (u) => u.code === "MULTIPLE_PROTECTED_LOW_CANDIDATES_NO_SINGLE_SELECTION"
  );
  const multiHigh = protectedCtx.unresolved.some(
    (u) => u.code === "MULTIPLE_PROTECTED_HIGH_CANDIDATES_NO_SINGLE_SELECTION"
  );
  const protectedObsIds = new Set(
    observations.filter((o) => o.referenceSources.includes("PROTECTED")).map((o) => o.observationId)
  );
  const chochFromProtected = classifiedEvents.filter(
    (e) => e.eventType === "CHoCH" && protectedObsIds.has(e.derivedFromObservationId)
  );
  if (multiLow && trendLowChochCount(chochFromProtected, "DOWN") > 1) {
    unresolved.push({
      code: "CLASSIFICATION_PROTECTED_AMBIGUITY",
      message: "Multiple protected LOW references yield CHoCH classifications; no single selection applied."
    });
  }
  if (multiHigh && trendHighChochCount(chochFromProtected, "UP") > 1) {
    unresolved.push({
      code: "CLASSIFICATION_PROTECTED_AMBIGUITY",
      message: "Multiple protected HIGH references yield CHoCH classifications; no single selection applied."
    });
  }
  return unresolved;
}
function trendLowChochCount(events, direction) {
  return events.filter((e) => e.direction === direction).length;
}
function trendHighChochCount(events, direction) {
  return events.filter((e) => e.direction === direction).length;
}
function collectBreakLimitations(snapshot, registryCount) {
  const limitations = [...STANDARD_LIMITATIONS];
  limitations.push(
    `break_trigger_rule_id=${MARKET_STRUCTURE_BREAK_TRIGGER_WICK_INCLUSIVE_RULE_ID}`
  );
  limitations.push(
    `break_reference_rule_id=${MARKET_STRUCTURE_BREAK_REFERENCE_REGISTRY_RULE_ID}`
  );
  if (registryCount === 0 && snapshot.confirmedSwings.length === 0) {
    limitations.push("NO_REFERENCE_REGISTRY_ENTRIES");
  }
  return limitations;
}
function buildMarketStructureBreakContext(input) {
  const { snapshot, candles } = input;
  const E = snapshot.evaluationBarIndex;
  if (E < 0 || E >= candles.length) {
    throw new Error(
      `evaluationBarIndex ${E} out of bounds for candle length ${candles.length}.`
    );
  }
  const trendContext = snapshot.protected.trendContext;
  const referenceRegistry = buildReferenceRegistry(snapshot);
  const effective = candles.slice(0, E + 1);
  const breakObservations = scanBreakObservations(referenceRegistry, effective, E);
  const classifiedEvents = classifyEvents(breakObservations, trendContext);
  const unresolved = [
    ...collectProtectedAmbiguity(
      snapshot.protected,
      classifiedEvents,
      breakObservations
    )
  ];
  return {
    schemaVersion: MARKET_STRUCTURE_BREAK_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_BREAK_RESEARCH_RULE_ID,
    evaluationBarIndex: E,
    trendContext,
    ruleIds: {
      trigger: MARKET_STRUCTURE_BREAK_TRIGGER_WICK_INCLUSIVE_RULE_ID,
      reference: MARKET_STRUCTURE_BREAK_REFERENCE_REGISTRY_RULE_ID,
      bos: MARKET_STRUCTURE_BOS_CONTINUATION_RULE_ID,
      choch: MARKET_STRUCTURE_CHOCH_COUNTER_BREAK_RULE_ID,
      protectedConsume: MARKET_STRUCTURE_PROTECTED_BREAK_CONSUME_RULE_ID
    },
    referenceRegistry,
    breakObservations,
    classifiedEvents,
    unresolved,
    limitations: collectBreakLimitations(snapshot, referenceRegistry.length)
  };
}
var STANDARD_LIMITATIONS;
var init_market_structure_break = __esm({
  "src/wave/market-structure/market-structure-break.ts"() {
    "use strict";
    init_market_structure_break_types();
    init_market_structure_break_types();
    STANDARD_LIMITATIONS = [
      "break_rule_is_research_only",
      "not_production_invalidation",
      "mss_not_in_msl4_v1",
      `break_context_rule_id=${MARKET_STRUCTURE_BREAK_RESEARCH_RULE_ID}`
    ];
  }
});

// src/wave/market-structure/market-structure-liquidity-types.ts
var MARKET_STRUCTURE_LIQUIDITY_CONTEXT_SCHEMA_VERSION, MARKET_STRUCTURE_LIQUIDITY_RESEARCH_RULE_ID, MARKET_STRUCTURE_BSL_CANDIDATE_RULE_ID, MARKET_STRUCTURE_SSL_CANDIDATE_RULE_ID, MARKET_STRUCTURE_EQUALITY_HYBRID_TOLERANCE_RULE_ID, MARKET_STRUCTURE_EQH_PAIRWISE_OBSERVATION_RULE_ID, MARKET_STRUCTURE_EQL_PAIRWISE_OBSERVATION_RULE_ID, MARKET_STRUCTURE_EQH_CLUSTER_RULE_ID, MARKET_STRUCTURE_EQL_CLUSTER_RULE_ID, MARKET_STRUCTURE_CLUSTER_REPRESENTATIVE_EARLIEST_PIVOT_RULE_ID, MARKET_STRUCTURE_LIQUIDITY_POOL_CANDIDATE_RULE_ID, MARKET_STRUCTURE_EQUALITY_MIN_ABS_EPS, MARKET_STRUCTURE_EQUALITY_RELATIVE_EPS;
var init_market_structure_liquidity_types = __esm({
  "src/wave/market-structure/market-structure-liquidity-types.ts"() {
    "use strict";
    MARKET_STRUCTURE_LIQUIDITY_CONTEXT_SCHEMA_VERSION = "1.0";
    MARKET_STRUCTURE_LIQUIDITY_RESEARCH_RULE_ID = "MARKET_STRUCTURE_LIQUIDITY_RESEARCH_V1";
    MARKET_STRUCTURE_BSL_CANDIDATE_RULE_ID = "MARKET_STRUCTURE_BSL_CANDIDATE_V1";
    MARKET_STRUCTURE_SSL_CANDIDATE_RULE_ID = "MARKET_STRUCTURE_SSL_CANDIDATE_V1";
    MARKET_STRUCTURE_EQUALITY_HYBRID_TOLERANCE_RULE_ID = "MARKET_STRUCTURE_EQUALITY_HYBRID_TOLERANCE_V1";
    MARKET_STRUCTURE_EQH_PAIRWISE_OBSERVATION_RULE_ID = "MARKET_STRUCTURE_EQH_PAIRWISE_OBSERVATION_V1";
    MARKET_STRUCTURE_EQL_PAIRWISE_OBSERVATION_RULE_ID = "MARKET_STRUCTURE_EQL_PAIRWISE_OBSERVATION_V1";
    MARKET_STRUCTURE_EQH_CLUSTER_RULE_ID = "MARKET_STRUCTURE_EQH_CLUSTER_V1";
    MARKET_STRUCTURE_EQL_CLUSTER_RULE_ID = "MARKET_STRUCTURE_EQL_CLUSTER_V1";
    MARKET_STRUCTURE_CLUSTER_REPRESENTATIVE_EARLIEST_PIVOT_RULE_ID = "MARKET_STRUCTURE_CLUSTER_REPRESENTATIVE_EARLIEST_PIVOT_V1";
    MARKET_STRUCTURE_LIQUIDITY_POOL_CANDIDATE_RULE_ID = "MARKET_STRUCTURE_LIQUIDITY_POOL_CANDIDATE_V1";
    MARKET_STRUCTURE_EQUALITY_MIN_ABS_EPS = 1e-9;
    MARKET_STRUCTURE_EQUALITY_RELATIVE_EPS = 5e-4;
  }
});

// src/wave/market-structure/market-structure-liquidity.ts
function pricesEqualHybridTolerance(a, b) {
  if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || b <= 0) {
    return false;
  }
  const mid = (a + b) / 2;
  const threshold = Math.max(
    MARKET_STRUCTURE_EQUALITY_MIN_ABS_EPS,
    MARKET_STRUCTURE_EQUALITY_RELATIVE_EPS * mid
  );
  return Math.abs(a - b) <= threshold;
}
function allAnnotations2(snapshot) {
  return [
    ...snapshot.zigzag.externalStructure,
    ...snapshot.zigzag.internalStructure
  ];
}
function annotationForPivot2(snapshot, pivotIndex, type) {
  return allAnnotations2(snapshot).find(
    (a) => a.pivotIndex === pivotIndex && a.type === type
  ) ?? null;
}
function scopeForPivot(snapshot, pivotIndex, type) {
  return annotationForPivot2(snapshot, pivotIndex, type)?.scope ?? "UNRESOLVED";
}
function causalSwingsOfType(snapshot, type) {
  const E = snapshot.evaluationBarIndex;
  const rightBars = snapshot.confirmationLagBars;
  return snapshot.confirmedSwings.filter((s) => s.type === type && s.index + rightBars <= E).slice().sort((a, b) => a.index - b.index);
}
function knownAtForSwing(swing, rightBars) {
  return swing.index + rightBars;
}
function isValidSwingPrice(price) {
  return Number.isFinite(price) && price > 0;
}
function buildPairwiseObservations(swings, rightBars, side) {
  const eqHigh = [];
  const eqLow = [];
  let invalidPrices = false;
  for (let i = 0; i < swings.length; i++) {
    if (!isValidSwingPrice(swings[i].price)) {
      invalidPrices = true;
    }
    for (let j = i + 1; j < swings.length; j++) {
      const a = swings[i];
      const b = swings[j];
      if (!isValidSwingPrice(a.price) || !isValidSwingPrice(b.price)) {
        invalidPrices = true;
        continue;
      }
      if (!pricesEqualHybridTolerance(a.price, b.price)) {
        continue;
      }
      const pivotA = Math.min(a.index, b.index);
      const pivotB = Math.max(a.index, b.index);
      const knownAt = Math.max(
        knownAtForSwing(a, rightBars),
        knownAtForSwing(b, rightBars)
      );
      if (side === "HIGH") {
        eqHigh.push({
          ruleId: MARKET_STRUCTURE_EQH_PAIRWISE_OBSERVATION_RULE_ID,
          observationId: `eqh:${pivotA}:${pivotB}`,
          memberPivotIndices: [pivotA, pivotB],
          knownAtBarIndex: knownAt,
          equalityToleranceRuleId: MARKET_STRUCTURE_EQUALITY_HYBRID_TOLERANCE_RULE_ID
        });
      } else {
        eqLow.push({
          ruleId: MARKET_STRUCTURE_EQL_PAIRWISE_OBSERVATION_RULE_ID,
          observationId: `eql:${pivotA}:${pivotB}`,
          memberPivotIndices: [pivotA, pivotB],
          knownAtBarIndex: knownAt,
          equalityToleranceRuleId: MARKET_STRUCTURE_EQUALITY_HYBRID_TOLERANCE_RULE_ID
        });
      }
    }
  }
  eqHigh.sort((x, y) => {
    if (x.memberPivotIndices[0] !== y.memberPivotIndices[0]) {
      return x.memberPivotIndices[0] - y.memberPivotIndices[0];
    }
    return x.memberPivotIndices[1] - y.memberPivotIndices[1];
  });
  eqLow.sort((x, y) => {
    if (x.memberPivotIndices[0] !== y.memberPivotIndices[0]) {
      return x.memberPivotIndices[0] - y.memberPivotIndices[0];
    }
    return x.memberPivotIndices[1] - y.memberPivotIndices[1];
  });
  return { eqHigh, eqLow, invalidPrices };
}
function dedupeObservations(items) {
  const map = /* @__PURE__ */ new Map();
  for (const item of items) {
    map.set(item.observationId, item);
  }
  return [...map.values()].sort(
    (a, b) => a.observationId.localeCompare(b.observationId)
  );
}
function buildClusters(swings, rightBars, side) {
  const keys = swings.map((s) => s.index);
  const uf = new UnionFind(keys);
  let invalidPrices = false;
  for (const s of swings) {
    if (!isValidSwingPrice(s.price)) {
      invalidPrices = true;
    }
  }
  for (let i = 0; i < swings.length; i++) {
    for (let j = i + 1; j < swings.length; j++) {
      const a = swings[i];
      const b = swings[j];
      if (!isValidSwingPrice(a.price) || !isValidSwingPrice(b.price)) {
        continue;
      }
      if (pricesEqualHybridTolerance(a.price, b.price)) {
        uf.union(a.index, b.index);
      }
    }
  }
  const components = uf.components();
  const clusters = [...components.values()].filter((m) => m.length >= 2);
  clusters.sort((a, b) => a[0] - b[0]);
  return { clusters, invalidPrices };
}
function swingByPivot(swings, pivotIndex) {
  return swings.find((s) => s.index === pivotIndex) ?? null;
}
function clusterScope(snapshot, members, type) {
  const scopes = members.map((p) => scopeForPivot(snapshot, p, type));
  const unique = new Set(scopes);
  if (unique.size === 1) {
    return scopes[0];
  }
  if (scopes.every((s) => s === "UNRESOLVED")) {
    return "UNRESOLVED";
  }
  return "UNRESOLVED";
}
function buildBslCandidates(snapshot, highs) {
  const rightBars = snapshot.confirmationLagBars;
  const map = /* @__PURE__ */ new Map();
  let invalidPrices = false;
  for (const swing of highs) {
    if (!isValidSwingPrice(swing.price)) {
      invalidPrices = true;
      continue;
    }
    const confirmation = knownAtForSwing(swing, rightBars);
    const candidate = {
      ruleId: MARKET_STRUCTURE_BSL_CANDIDATE_RULE_ID,
      candidateId: `bsl:${swing.index}`,
      side: "BSL",
      sourceSwingType: "HIGH",
      price: swing.price,
      sourcePivotIndex: swing.index,
      sourceConfirmationBarIndex: confirmation,
      knownAtBarIndex: confirmation,
      scope: scopeForPivot(snapshot, swing.index, "HIGH"),
      statusAtE: "CANDIDATE",
      selectionReasonCodes: ["SWING_CONFIRMED_HIGH"],
      sharedSourcePivotIndex: swing.index
    };
    map.set(swing.index, candidate);
  }
  return {
    candidates: [...map.values()].sort(
      (a, b) => a.sourcePivotIndex - b.sourcePivotIndex
    ),
    invalidPrices
  };
}
function buildSslCandidates(snapshot, lows) {
  const rightBars = snapshot.confirmationLagBars;
  const map = /* @__PURE__ */ new Map();
  let invalidPrices = false;
  for (const swing of lows) {
    if (!isValidSwingPrice(swing.price)) {
      invalidPrices = true;
      continue;
    }
    const confirmation = knownAtForSwing(swing, rightBars);
    const candidate = {
      ruleId: MARKET_STRUCTURE_SSL_CANDIDATE_RULE_ID,
      candidateId: `ssl:${swing.index}`,
      side: "SSL",
      sourceSwingType: "LOW",
      price: swing.price,
      sourcePivotIndex: swing.index,
      sourceConfirmationBarIndex: confirmation,
      knownAtBarIndex: confirmation,
      scope: scopeForPivot(snapshot, swing.index, "LOW"),
      statusAtE: "CANDIDATE",
      selectionReasonCodes: ["SWING_CONFIRMED_LOW"],
      sharedSourcePivotIndex: swing.index
    };
    map.set(swing.index, candidate);
  }
  return {
    candidates: [...map.values()].sort(
      (a, b) => a.sourcePivotIndex - b.sourcePivotIndex
    ),
    invalidPrices
  };
}
function buildPools(snapshot, highs, lows, eqhClusters, eqlClusters) {
  const rightBars = snapshot.confirmationLagBars;
  const pools = [];
  const poolKeys = /* @__PURE__ */ new Set();
  const pushPool = (pool, key) => {
    if (poolKeys.has(key)) {
      return;
    }
    poolKeys.add(key);
    pools.push(pool);
  };
  for (const swing of highs) {
    if (!isValidSwingPrice(swing.price)) {
      continue;
    }
    const confirmation = knownAtForSwing(swing, rightBars);
    const poolId = `pool:single-high:${swing.index}`;
    pushPool(
      {
        ruleId: MARKET_STRUCTURE_LIQUIDITY_POOL_CANDIDATE_RULE_ID,
        poolId,
        poolKind: "SINGLE_HIGH",
        price: swing.price,
        priceBand: { lowerBound: swing.price, upperBound: swing.price },
        sourcePivotIndices: [swing.index],
        sourceConfirmationBarIndices: [confirmation],
        knownAtBarIndex: confirmation,
        scope: scopeForPivot(snapshot, swing.index, "HIGH"),
        memberCount: 1,
        representativePriceRuleId: MARKET_STRUCTURE_CLUSTER_REPRESENTATIVE_EARLIEST_PIVOT_RULE_ID,
        statusAtE: "CANDIDATE"
      },
      `SINGLE_HIGH:${swing.index}`
    );
  }
  for (const swing of lows) {
    if (!isValidSwingPrice(swing.price)) {
      continue;
    }
    const confirmation = knownAtForSwing(swing, rightBars);
    const poolId = `pool:single-low:${swing.index}`;
    pushPool(
      {
        ruleId: MARKET_STRUCTURE_LIQUIDITY_POOL_CANDIDATE_RULE_ID,
        poolId,
        poolKind: "SINGLE_LOW",
        price: swing.price,
        priceBand: { lowerBound: swing.price, upperBound: swing.price },
        sourcePivotIndices: [swing.index],
        sourceConfirmationBarIndices: [confirmation],
        knownAtBarIndex: confirmation,
        scope: scopeForPivot(snapshot, swing.index, "LOW"),
        memberCount: 1,
        representativePriceRuleId: MARKET_STRUCTURE_CLUSTER_REPRESENTATIVE_EARLIEST_PIVOT_RULE_ID,
        statusAtE: "CANDIDATE"
      },
      `SINGLE_LOW:${swing.index}`
    );
  }
  for (const members of eqhClusters) {
    const swings = members.map((p) => swingByPivot(highs, p)).filter((s) => s !== null);
    if (swings.length < 2) {
      continue;
    }
    const prices = swings.map((s) => s.price);
    const earliest = swings.reduce((a, b) => a.index < b.index ? a : b);
    const confirmations = swings.map((s) => knownAtForSwing(s, rightBars));
    const clusterKey = members.join(",");
    pushPool(
      {
        ruleId: MARKET_STRUCTURE_LIQUIDITY_POOL_CANDIDATE_RULE_ID,
        poolId: `pool:eqh:${clusterKey}`,
        poolKind: "EQH_CLUSTER",
        price: earliest.price,
        priceBand: {
          lowerBound: Math.min(...prices),
          upperBound: Math.max(...prices)
        },
        sourcePivotIndices: [...members],
        sourceConfirmationBarIndices: confirmations,
        knownAtBarIndex: Math.max(...confirmations),
        scope: clusterScope(snapshot, members, "HIGH"),
        memberCount: members.length,
        representativePriceRuleId: MARKET_STRUCTURE_CLUSTER_REPRESENTATIVE_EARLIEST_PIVOT_RULE_ID,
        statusAtE: "CANDIDATE",
        clusterRuleId: MARKET_STRUCTURE_EQH_CLUSTER_RULE_ID
      },
      `EQH_CLUSTER:${clusterKey}`
    );
  }
  for (const members of eqlClusters) {
    const swings = members.map((p) => swingByPivot(lows, p)).filter((s) => s !== null);
    if (swings.length < 2) {
      continue;
    }
    const prices = swings.map((s) => s.price);
    const earliest = swings.reduce((a, b) => a.index < b.index ? a : b);
    const confirmations = swings.map((s) => knownAtForSwing(s, rightBars));
    const clusterKey = members.join(",");
    pushPool(
      {
        ruleId: MARKET_STRUCTURE_LIQUIDITY_POOL_CANDIDATE_RULE_ID,
        poolId: `pool:eql:${clusterKey}`,
        poolKind: "EQL_CLUSTER",
        price: earliest.price,
        priceBand: {
          lowerBound: Math.min(...prices),
          upperBound: Math.max(...prices)
        },
        sourcePivotIndices: [...members],
        sourceConfirmationBarIndices: confirmations,
        knownAtBarIndex: Math.max(...confirmations),
        scope: clusterScope(snapshot, members, "LOW"),
        memberCount: members.length,
        representativePriceRuleId: MARKET_STRUCTURE_CLUSTER_REPRESENTATIVE_EARLIEST_PIVOT_RULE_ID,
        statusAtE: "CANDIDATE",
        clusterRuleId: MARKET_STRUCTURE_EQL_CLUSTER_RULE_ID
      },
      `EQL_CLUSTER:${clusterKey}`
    );
  }
  pools.sort((a, b) => a.poolId.localeCompare(b.poolId));
  return pools;
}
function buildMarketStructureLiquidityContext(input) {
  const snapshot = input.snapshot;
  const E = snapshot.evaluationBarIndex;
  const rightBars = snapshot.confirmationLagBars;
  const unresolved = [];
  const limitations = [...STANDARD_LIMITATIONS2];
  const highs = causalSwingsOfType(snapshot, "HIGH");
  const lows = causalSwingsOfType(snapshot, "LOW");
  if (snapshot.confirmedSwings.length === 0) {
    unresolved.push({
      code: "NO_CONFIRMED_SWINGS",
      message: "No confirmed swings at evaluation bar; liquidity lists empty."
    });
  }
  if (highs.length === 1) {
    limitations.push("single_swing_no_eq_cluster");
  }
  if (lows.length === 1) {
    limitations.push("single_swing_no_eq_cluster");
  }
  const bslResult = buildBslCandidates(snapshot, highs);
  const sslResult = buildSslCandidates(snapshot, lows);
  const highPair = buildPairwiseObservations(highs, rightBars, "HIGH");
  const lowPair = buildPairwiseObservations(lows, rightBars, "LOW");
  const highClusters = buildClusters(highs, rightBars, "HIGH");
  const lowClusters = buildClusters(lows, rightBars, "LOW");
  let invalidPrices = bslResult.invalidPrices || sslResult.invalidPrices || highPair.invalidPrices || lowPair.invalidPrices || highClusters.invalidPrices || lowClusters.invalidPrices;
  if (invalidPrices) {
    unresolved.push({
      code: "INVALID_SWING_PRICE",
      message: "One or more swing prices were non-finite or <= 0; affected equality/candidates skipped."
    });
  }
  const equalHighObservations = dedupeObservations(highPair.eqHigh);
  const equalLowObservations = dedupeObservations(lowPair.eqLow);
  const liquidityPools = buildPools(
    snapshot,
    highs,
    lows,
    highClusters.clusters,
    lowClusters.clusters
  );
  for (const c of [...bslResult.candidates, ...sslResult.candidates]) {
    if (c.scope === "UNRESOLVED") {
      limitations.push(`unknown_scope_pivot_${c.sharedSourcePivotIndex}`);
    }
  }
  return {
    schemaVersion: MARKET_STRUCTURE_LIQUIDITY_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_LIQUIDITY_RESEARCH_RULE_ID,
    evaluationBarIndex: E,
    ruleIds: {
      bsl: MARKET_STRUCTURE_BSL_CANDIDATE_RULE_ID,
      ssl: MARKET_STRUCTURE_SSL_CANDIDATE_RULE_ID,
      equality: MARKET_STRUCTURE_EQUALITY_HYBRID_TOLERANCE_RULE_ID,
      eqhCluster: MARKET_STRUCTURE_EQH_CLUSTER_RULE_ID,
      eqlCluster: MARKET_STRUCTURE_EQL_CLUSTER_RULE_ID,
      pool: MARKET_STRUCTURE_LIQUIDITY_POOL_CANDIDATE_RULE_ID
    },
    bslCandidates: bslResult.candidates,
    sslCandidates: sslResult.candidates,
    equalHighObservations,
    equalLowObservations,
    liquidityPools,
    unresolved,
    limitations
  };
}
var STANDARD_LIMITATIONS2, UnionFind;
var init_market_structure_liquidity = __esm({
  "src/wave/market-structure/market-structure-liquidity.ts"() {
    "use strict";
    init_market_structure_liquidity_types();
    init_market_structure_liquidity_types();
    STANDARD_LIMITATIONS2 = [
      "liquidity_foundation_only",
      "not_sweep_not_grab_not_reclaim",
      "not_production_signal",
      "not_mss",
      "does_not_consume_msl4_break",
      "no_ohlc_in_msl5_v1",
      "protected_not_equivalent_to_bsl_ssl",
      "scope_is_metadata_only",
      "equality_hybrid_tolerance_research_v1",
      `liquidity_context_rule_id=${MARKET_STRUCTURE_LIQUIDITY_RESEARCH_RULE_ID}`
    ];
    UnionFind = class {
      constructor(keys) {
        this.parent = /* @__PURE__ */ new Map();
        for (const k of keys) {
          this.parent.set(k, k);
        }
      }
      find(x) {
        let p = this.parent.get(x);
        while (p !== this.parent.get(p)) {
          p = this.parent.get(p);
        }
        let cur = x;
        while (cur !== p) {
          const next = this.parent.get(cur);
          this.parent.set(cur, p);
          cur = next;
        }
        return p;
      }
      union(a, b) {
        const ra = this.find(a);
        const rb = this.find(b);
        if (ra !== rb) {
          this.parent.set(rb, ra);
        }
      }
      components() {
        const groups = /* @__PURE__ */ new Map();
        for (const key of this.parent.keys()) {
          const root = this.find(key);
          const list = groups.get(root) ?? [];
          list.push(key);
          groups.set(root, list);
        }
        for (const list of groups.values()) {
          list.sort((a, b) => a - b);
        }
        return groups;
      }
    };
  }
});

// src/wave/market-structure/market-structure-types.ts
var MARKET_STRUCTURE_INTERNAL_EXTERNAL_RULE_ID, MARKET_STRUCTURE_SNAPSHOT_SCHEMA_VERSION, MARKET_STRUCTURE_PROTECTED_LEVEL_RESEARCH_RULE_ID, MarketStructureInvalidEvaluationBarIndexError;
var init_market_structure_types = __esm({
  "src/wave/market-structure/market-structure-types.ts"() {
    "use strict";
    MARKET_STRUCTURE_INTERNAL_EXTERNAL_RULE_ID = "ZIGZAG_SPINE_EXTERNAL_LEG_CONTAINMENT_V1";
    MARKET_STRUCTURE_SNAPSHOT_SCHEMA_VERSION = "1.4";
    MARKET_STRUCTURE_PROTECTED_LEVEL_RESEARCH_RULE_ID = "MARKET_STRUCTURE_PROTECTED_LEVEL_RESEARCH_V1";
    MarketStructureInvalidEvaluationBarIndexError = class extends Error {
      constructor(evaluationBarIndex, candleCount) {
        super(
          `evaluationBarIndex ${evaluationBarIndex} out of bounds [0, ${Math.max(0, candleCount - 1)}] for candle count ${candleCount}.`
        );
        this.code = "INVALID_EVALUATION_BAR_INDEX";
        this.name = "MarketStructureInvalidEvaluationBarIndexError";
      }
    };
  }
});

// src/wave/market-structure/market-structure-protected.ts
function swingByIndex(swings, index, type) {
  return swings.find((s) => s.index === index && s.type === type) ?? null;
}
function allAnnotations3(snapshot) {
  return [
    ...snapshot.zigzag.externalStructure,
    ...snapshot.zigzag.internalStructure
  ];
}
function annotationForPivot3(snapshot, pivotIndex, type) {
  return allAnnotations3(snapshot).find(
    (a) => a.pivotIndex === pivotIndex && a.type === type
  ) ?? null;
}
function candidateKey(type, pivotIndex) {
  return `${type}:${pivotIndex}`;
}
function mergeCandidate(map, next) {
  const key = candidateKey(next.type, next.pivotIndex);
  const existing = map.get(key);
  if (!existing) {
    map.set(key, next);
    return;
  }
  const codes = [
    .../* @__PURE__ */ new Set([...existing.selectionReasonCodes, ...next.selectionReasonCodes])
  ].sort();
  map.set(key, {
    ...existing,
    selectionReasonCodes: codes,
    protectedStatusKnownAtBarIndex: Math.max(
      existing.protectedStatusKnownAtBarIndex,
      next.protectedStatusKnownAtBarIndex
    ),
    scope: existing.scope === "UNRESOLVED" ? next.scope : existing.scope,
    structureLabelAtSelection: existing.structureLabelAtSelection === "UNKNOWN" ? next.structureLabelAtSelection : existing.structureLabelAtSelection
  });
}
function buildCandidateFromSwing(swing, rightBars, evaluationBarIndex, protectedStatusKnownAtBarIndex, reasonCodes, snapshot, statusAtE = "CANDIDATE") {
  const confirmation = swing.index + rightBars;
  if (confirmation > evaluationBarIndex) {
    return null;
  }
  if (protectedStatusKnownAtBarIndex > evaluationBarIndex) {
    return null;
  }
  const ann = annotationForPivot3(snapshot, swing.index, swing.type);
  const scope = ann?.scope ?? "UNRESOLVED";
  const structureLabel = ann?.structureLabel ?? "UNKNOWN";
  return {
    pivotIndex: swing.index,
    type: swing.type,
    price: swing.price,
    sourceSwingConfirmationBarIndex: confirmation,
    protectedStatusKnownAtBarIndex,
    selectionReasonCodes: [...reasonCodes].sort(),
    scope,
    structureLabelAtSelection: structureLabel,
    statusAtE
  };
}
function lastLowPair(pairs, structure) {
  let found = null;
  for (const p of pairs) {
    if (p.kind === "LOW" && p.structure === structure) {
      found = p;
    }
  }
  return found;
}
function lastHighPair(pairs, structure) {
  let found = null;
  for (const p of pairs) {
    if (p.kind === "HIGH" && p.structure === structure) {
      found = p;
    }
  }
  return found;
}
function lastExternalSpineSwing(snapshot, type) {
  const spine = snapshot.zigzag.externalStructure.filter((s) => s.type === type);
  return spine.length > 0 ? spine[spine.length - 1] : null;
}
function emitC3Candidates(map, snapshot, trend) {
  const E = snapshot.evaluationBarIndex;
  const rightBars = snapshot.confirmationLagBars;
  const swings = snapshot.confirmedSwings;
  if (trend === "BULLISH") {
    const pair = lastLowPair(snapshot.structurePairs, "HL");
    if (!pair) {
      return;
    }
    const toSwing = swingByIndex(swings, pair.toIndex, "LOW");
    if (!toSwing) {
      return;
    }
    const c = buildCandidateFromSwing(
      toSwing,
      rightBars,
      E,
      pair.knownAtBarIndex,
      ["C3_STRUCTURE_LABEL"],
      snapshot
    );
    if (c) {
      mergeCandidate(map, c);
    }
  } else if (trend === "BEARISH") {
    const pair = lastHighPair(snapshot.structurePairs, "LH");
    if (!pair) {
      return;
    }
    const toSwing = swingByIndex(swings, pair.toIndex, "HIGH");
    if (!toSwing) {
      return;
    }
    const c = buildCandidateFromSwing(
      toSwing,
      rightBars,
      E,
      pair.knownAtBarIndex,
      ["C3_STRUCTURE_LABEL"],
      snapshot
    );
    if (c) {
      mergeCandidate(map, c);
    }
  }
}
function emitC5Candidates(map, snapshot, trend) {
  const E = snapshot.evaluationBarIndex;
  const rightBars = snapshot.confirmationLagBars;
  const swings = snapshot.confirmedSwings;
  if (trend === "BULLISH") {
    const ann = lastExternalSpineSwing(snapshot, "LOW");
    if (!ann || ann.knownAtBarIndex > E) {
      return;
    }
    const swing = swingByIndex(swings, ann.pivotIndex, "LOW");
    if (!swing) {
      return;
    }
    const c = buildCandidateFromSwing(
      swing,
      rightBars,
      E,
      ann.knownAtBarIndex,
      ["C5_EXTERNAL_SPINE"],
      snapshot
    );
    if (c) {
      mergeCandidate(map, c);
    }
  } else if (trend === "BEARISH") {
    const ann = lastExternalSpineSwing(snapshot, "HIGH");
    if (!ann || ann.knownAtBarIndex > E) {
      return;
    }
    const swing = swingByIndex(swings, ann.pivotIndex, "HIGH");
    if (!swing) {
      return;
    }
    const c = buildCandidateFromSwing(
      swing,
      rightBars,
      E,
      ann.knownAtBarIndex,
      ["C5_EXTERNAL_SPINE"],
      snapshot
    );
    if (c) {
      mergeCandidate(map, c);
    }
  }
}
function emitC6Candidates(map, snapshot, trend) {
  const E = snapshot.evaluationBarIndex;
  const rightBars = snapshot.confirmationLagBars;
  const swings = snapshot.confirmedSwings;
  if (trend === "BULLISH") {
    const pair = lastLowPair(snapshot.structurePairs, "HL");
    if (!pair) {
      return;
    }
    const fromSwing = swingByIndex(swings, pair.fromIndex, "LOW");
    if (!fromSwing) {
      return;
    }
    const c = buildCandidateFromSwing(
      fromSwing,
      rightBars,
      E,
      pair.knownAtBarIndex,
      ["C6_STRUCTURE_PAIR_FROM"],
      snapshot
    );
    if (c) {
      mergeCandidate(map, c);
    }
  } else if (trend === "BEARISH") {
    const pair = lastHighPair(snapshot.structurePairs, "LH");
    if (!pair) {
      return;
    }
    const fromSwing = swingByIndex(swings, pair.fromIndex, "HIGH");
    if (!fromSwing) {
      return;
    }
    const c = buildCandidateFromSwing(
      fromSwing,
      rightBars,
      E,
      pair.knownAtBarIndex,
      ["C6_STRUCTURE_PAIR_FROM"],
      snapshot
    );
    if (c) {
      mergeCandidate(map, c);
    }
  }
}
function collectUnresolved(snapshot, trend, lowCandidates, highCandidates) {
  const unresolved = [];
  const E = snapshot.evaluationBarIndex;
  if (snapshot.confirmedSwings.length === 0) {
    unresolved.push({
      code: "NO_CONFIRMED_SWINGS",
      message: "No confirmed swings at evaluation bar; no protected candidates emitted."
    });
  } else if (snapshot.confirmedSwings.length === 1) {
    unresolved.push({
      code: "SINGLE_CONFIRMED_SWING_ONLY",
      message: "Single confirmed swing; insufficient structure for protected research candidates."
    });
  }
  if (trend === "NEUTRAL") {
    unresolved.push({
      code: "TREND_NEUTRAL",
      message: "Trend is NEUTRAL; C3/C5/C6 low/high side candidates are not emitted (read-only trend context)."
    });
  }
  if (trend === "BULLISH" && lowCandidates.length === 0 && snapshot.confirmedSwings.length >= 2) {
    unresolved.push({
      code: "INSUFFICIENT_BULLISH_LOW_CANDIDATES",
      message: "Bullish context but no causal HL low / external spine / pair-from candidates at E."
    });
  }
  if (trend === "BEARISH" && highCandidates.length === 0 && snapshot.confirmedSwings.length >= 2) {
    unresolved.push({
      code: "INSUFFICIENT_BEARISH_HIGH_CANDIDATES",
      message: "Bearish context but no causal LH high / external spine / pair-from candidates at E."
    });
  }
  if (trend === "BULLISH" && lowCandidates.length > 1) {
    unresolved.push({
      code: "MULTIPLE_PROTECTED_LOW_CANDIDATES_NO_SINGLE_SELECTION",
      message: `${lowCandidates.length} distinct protected low candidates at E=${E}; no deterministic tie-break applied.`
    });
  }
  if (trend === "BEARISH" && highCandidates.length > 1) {
    unresolved.push({
      code: "MULTIPLE_PROTECTED_HIGH_CANDIDATES_NO_SINGLE_SELECTION",
      message: `${highCandidates.length} distinct protected high candidates at E=${E}; no deterministic tie-break applied.`
    });
  }
  return unresolved;
}
function buildMarketStructureProtectedContext(input) {
  const snapshot = input.snapshot;
  const trend = detectTrend([...snapshot.confirmedSwings]);
  return buildProtectedContextInner(snapshot, trend);
}
function buildProtectedContextInner(snapshot, trend) {
  const E = snapshot.evaluationBarIndex;
  const lowMap = /* @__PURE__ */ new Map();
  const highMap = /* @__PURE__ */ new Map();
  if (trend === "BULLISH") {
    const bullishLow = /* @__PURE__ */ new Map();
    emitC3Candidates(bullishLow, snapshot, trend);
    emitC5Candidates(bullishLow, snapshot, trend);
    emitC6Candidates(bullishLow, snapshot, trend);
    for (const c of bullishLow.values()) {
      mergeCandidate(lowMap, c);
    }
  } else if (trend === "BEARISH") {
    const bearishHigh = /* @__PURE__ */ new Map();
    emitC3Candidates(bearishHigh, snapshot, trend);
    emitC5Candidates(bearishHigh, snapshot, trend);
    emitC6Candidates(bearishHigh, snapshot, trend);
    for (const c of bearishHigh.values()) {
      mergeCandidate(highMap, c);
    }
  }
  const protectedLows = [...lowMap.values()].sort((a, b) => a.pivotIndex - b.pivotIndex);
  const protectedHighs = [...highMap.values()].sort((a, b) => a.pivotIndex - b.pivotIndex);
  const limitations = [...STANDARD_PROTECTED_LIMITATIONS];
  limitations.push(`trend_context_read_only=${trend}`);
  const unresolved = collectUnresolved(snapshot, trend, protectedLows, protectedHighs);
  return {
    ruleId: MARKET_STRUCTURE_PROTECTED_LEVEL_RESEARCH_RULE_ID,
    evaluationBarIndex: E,
    trendContext: trend,
    protectedHighs,
    protectedLows,
    unresolved,
    limitations
  };
}
var STANDARD_PROTECTED_LIMITATIONS;
var init_market_structure_protected = __esm({
  "src/wave/market-structure/market-structure-protected.ts"() {
    "use strict";
    init_trend_detector();
    init_market_structure_types();
    init_market_structure_types();
    STANDARD_PROTECTED_LIMITATIONS = [
      "protected_rule_is_research_only",
      "not_bos_choch",
      "not_liquidity",
      "not_production_invalidation",
      "protected_not_equal_hh_hl",
      "no_future_data_for_status",
      "multiple_candidates_may_remain_unresolved",
      "protected_rule_id=MARKET_STRUCTURE_PROTECTED_LEVEL_RESEARCH_V1",
      `protected_rule_id=${MARKET_STRUCTURE_PROTECTED_LEVEL_RESEARCH_RULE_ID}`
    ];
  }
});

// src/wave/market-structure/market-structure-zigzag.ts
function mergeSameTypeSwingsForZigzag(swings) {
  if (swings.length === 0) {
    return [];
  }
  const out = [swings[0]];
  for (let i = 1; i < swings.length; i++) {
    const prev = out[out.length - 1];
    const cur = swings[i];
    if (prev.type !== cur.type) {
      out.push(cur);
      continue;
    }
    if (cur.type === "HIGH") {
      if (cur.price >= prev.price) {
        out[out.length - 1] = cur;
      }
    } else if (cur.price <= prev.price) {
      out[out.length - 1] = cur;
    }
  }
  return out;
}
function swingKey(s) {
  return `${s.index}:${s.type}`;
}
function structureLabelForSwing(swing, prevHigh, prevLow) {
  if (swing.type === "HIGH") {
    if (!prevHigh) {
      return "UNKNOWN";
    }
    return classifyHighStructure(prevHigh, swing);
  }
  if (!prevLow) {
    return "UNKNOWN";
  }
  return classifyLowStructure(prevLow, swing);
}
function equalDiagnostic(swing, prevSameType) {
  if (!prevSameType) {
    return "NONE";
  }
  if (Math.abs(swing.price - prevSameType.price) <= PRICE_EQUAL_EPS) {
    return swing.type === "HIGH" ? "EQUAL_HIGH" : "EQUAL_LOW";
  }
  return "NONE";
}
function annotateSwing(swing, scope, rightBars, structureLabel, equalStructureDiagnostic) {
  const confirmationBarIndex = swing.index + rightBars;
  return {
    pivotIndex: swing.index,
    time: swing.time,
    price: swing.price,
    type: swing.type,
    strength: swing.strength,
    confirmationBarIndex,
    knownAtBarIndex: confirmationBarIndex,
    structureLabel,
    scope,
    equalStructureDiagnostic,
    source: MARKET_STRUCTURE_INTERNAL_EXTERNAL_RULE_ID
  };
}
function resolveScope(swing, spineKeys, spine) {
  if (spineKeys.has(swingKey(swing))) {
    return "EXTERNAL";
  }
  for (let i = 0; i < spine.length - 1; i++) {
    const left = spine[i].index;
    const right = spine[i + 1].index;
    if (swing.index > left && swing.index < right) {
      return "INTERNAL";
    }
  }
  return "UNRESOLVED";
}
function buildMarketStructureZigzagContext(confirmedSwings, rightBars, evaluationBarIndex) {
  const ordered = [...confirmedSwings].sort((a, b) => a.index - b.index);
  const spine = mergeSameTypeSwingsForZigzag(ordered);
  const spineKeys = new Set(spine.map(swingKey));
  const internalStructure = [];
  let prevHigh = null;
  let prevLow = null;
  for (const swing of ordered) {
    if (swing.index + rightBars > evaluationBarIndex) {
      continue;
    }
    const prevSame = swing.type === "HIGH" ? prevHigh : prevLow;
    const structureLabel = structureLabelForSwing(swing, prevHigh, prevLow);
    const eq = equalDiagnostic(swing, prevSame);
    if (swing.type === "HIGH") {
      prevHigh = swing;
    } else {
      prevLow = swing;
    }
    const scope = resolveScope(swing, spineKeys, spine);
    if (scope === "INTERNAL") {
      internalStructure.push(
        annotateSwing(swing, scope, rightBars, structureLabel, eq)
      );
    }
  }
  let spinePrevHigh = null;
  let spinePrevLow = null;
  const zigzagSpine = [];
  for (const swing of spine) {
    if (swing.index + rightBars > evaluationBarIndex) {
      continue;
    }
    const prevSame = swing.type === "HIGH" ? spinePrevHigh : spinePrevLow;
    const structureLabel = structureLabelForSwing(swing, spinePrevHigh, spinePrevLow);
    const eq = equalDiagnostic(swing, prevSame);
    if (swing.type === "HIGH") {
      spinePrevHigh = swing;
    } else {
      spinePrevLow = swing;
    }
    zigzagSpine.push(annotateSwing(swing, "EXTERNAL", rightBars, structureLabel, eq));
  }
  return {
    ruleId: MARKET_STRUCTURE_INTERNAL_EXTERNAL_RULE_ID,
    zigzagSpine,
    externalStructure: zigzagSpine,
    internalStructure
  };
}
var PRICE_EQUAL_EPS;
var init_market_structure_zigzag = __esm({
  "src/wave/market-structure/market-structure-zigzag.ts"() {
    "use strict";
    init_trend_detector();
    init_market_structure_types();
    PRICE_EQUAL_EPS = 1e-9;
  }
});

// src/wave/market-structure/market-structure-liquidity-interaction-types.ts
var MARKET_STRUCTURE_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID;
var init_market_structure_liquidity_interaction_types = __esm({
  "src/wave/market-structure/market-structure-liquidity-interaction-types.ts"() {
    "use strict";
    MARKET_STRUCTURE_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID = "MARKET_STRUCTURE_LIQUIDITY_INTERACTION_RESEARCH_V1";
  }
});

// src/wave/market-structure/market-structure-liquidity-interaction.ts
var STANDARD_LIMITATIONS3;
var init_market_structure_liquidity_interaction = __esm({
  "src/wave/market-structure/market-structure-liquidity-interaction.ts"() {
    "use strict";
    init_market_structure_types();
    init_market_structure_liquidity_interaction_types();
    init_market_structure_liquidity_interaction_types();
    STANDARD_LIMITATIONS3 = [
      "liquidity_wick_touch_only",
      "not_sweep_not_taken_not_grab_not_reclaim",
      "not_production_signal",
      "not_mss",
      "no_bos_choch_correlation",
      "close_blind_wick_touch",
      "exact_price_comparison_no_epsilon",
      "cluster_price_band_metadata_only",
      "frozen_liquidity_pools_at_evaluation_only",
      "does_not_read_msl4_break",
      "does_not_rebuild_msl5",
      `interaction_rule_id=${MARKET_STRUCTURE_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID}`
    ];
  }
});

// src/wave/market-structure/market-structure-snapshot.ts
function cloneSwing(s) {
  return {
    index: s.index,
    time: s.time,
    price: s.price,
    type: s.type,
    strength: s.strength,
    confirmed: s.confirmed
  };
}
function buildStructurePairSnapshots(swings, rightBars, evaluationBarIndex) {
  const confirmed = swings.filter((s) => s.confirmed);
  const highs = confirmed.filter((s) => s.type === "HIGH");
  const lows = confirmed.filter((s) => s.type === "LOW");
  const pairs = [];
  const highStructure = [];
  const lowStructure = [];
  for (let i = 1; i < highs.length; i++) {
    const structure = classifyHighStructure(highs[i - 1], highs[i]);
    const knownAt = highs[i].index + rightBars;
    if (knownAt > evaluationBarIndex) {
      continue;
    }
    highStructure.push(structure);
    pairs.push({
      kind: "HIGH",
      fromIndex: highs[i - 1].index,
      toIndex: highs[i].index,
      fromPrice: highs[i - 1].price,
      toPrice: highs[i].price,
      structure,
      knownAtBarIndex: knownAt
    });
  }
  for (let i = 1; i < lows.length; i++) {
    const structure = classifyLowStructure(lows[i - 1], lows[i]);
    const knownAt = lows[i].index + rightBars;
    if (knownAt > evaluationBarIndex) {
      continue;
    }
    lowStructure.push(structure);
    pairs.push({
      kind: "LOW",
      fromIndex: lows[i - 1].index,
      toIndex: lows[i].index,
      fromPrice: lows[i - 1].price,
      toPrice: lows[i].price,
      structure,
      knownAtBarIndex: knownAt
    });
  }
  return { pairs, highStructure, lowStructure };
}
function collectContextLimitations(candleCountAtE, swingConfig, confirmedCount) {
  const limitations = [...STANDARD_LIMITATIONS4];
  const minLen = swingConfig.leftBars + swingConfig.rightBars + 1;
  if (candleCountAtE < minLen) {
    limitations.push("INSUFFICIENT_PIVOT_WINDOW");
  }
  if (confirmedCount === 0) {
    limitations.push("NO_CONFIRMED_SWINGS");
  } else if (confirmedCount === 1) {
    limitations.push("SINGLE_CONFIRMED_SWING_ONLY");
  }
  limitations.push(
    `swing_confirmation_lag_bars=${swingConfig.rightBars} (pivot_index + rightBars <= evaluationBarIndex)`
  );
  return limitations;
}
function buildMarketStructureSnapshotAtBar(input) {
  const { candles, evaluationBarIndex } = input;
  const candleCount = candles.length;
  if (candleCount === 0 || !Number.isInteger(evaluationBarIndex) || evaluationBarIndex < 0 || evaluationBarIndex >= candleCount) {
    throw new MarketStructureInvalidEvaluationBarIndexError(
      evaluationBarIndex,
      candleCount
    );
  }
  const swingConfig = mergeSwingConfig(input.swingConfig);
  const effectiveCandles = candles.slice(0, evaluationBarIndex + 1);
  const swings = detectSwings(effectiveCandles, swingConfig);
  const rightBars = swingConfig.rightBars;
  const confirmedSwings = swings.filter((s) => s.confirmed && s.index + rightBars <= evaluationBarIndex).map(cloneSwing);
  const { pairs, highStructure, lowStructure } = buildStructurePairSnapshots(
    confirmedSwings,
    rightBars,
    evaluationBarIndex
  );
  const zigzag = buildMarketStructureZigzagContext(
    confirmedSwings,
    rightBars,
    evaluationBarIndex
  );
  const limitations = collectContextLimitations(
    effectiveCandles.length,
    swingConfig,
    confirmedSwings.length
  );
  const core = {
    schemaVersion: MARKET_STRUCTURE_SNAPSHOT_SCHEMA_VERSION,
    evaluationBarIndex,
    evaluationTimestamp: effectiveCandles[evaluationBarIndex].time,
    swingConfig: { ...swingConfig },
    confirmationLagBars: rightBars,
    confirmedSwings,
    highStructure,
    lowStructure,
    structurePairs: pairs,
    zigzag,
    limitations
  };
  const protectedContext = buildMarketStructureProtectedContext({ snapshot: core });
  const withProtected = {
    ...core,
    protected: protectedContext
  };
  const breakContext = buildMarketStructureBreakContext({
    snapshot: withProtected,
    candles: effectiveCandles
  });
  const withBreak = {
    ...withProtected,
    break: breakContext
  };
  const liquidityContext = buildMarketStructureLiquidityContext({
    snapshot: withBreak
  });
  return {
    ...withBreak,
    liquidity: liquidityContext
  };
}
var STANDARD_LIMITATIONS4;
var init_market_structure_snapshot = __esm({
  "src/wave/market-structure/market-structure-snapshot.ts"() {
    "use strict";
    init_swing_detector();
    init_trend_detector();
    init_market_structure_break();
    init_market_structure_liquidity();
    init_market_structure_protected();
    init_market_structure_zigzag();
    init_market_structure_types();
    init_market_structure_types();
    init_market_structure_types();
    init_market_structure_break();
    init_market_structure_liquidity();
    init_market_structure_liquidity_interaction();
    init_market_structure_protected();
    init_market_structure_zigzag();
    STANDARD_LIMITATIONS4 = [
      "descriptive_structure_foundation_only",
      "not_trading_signal",
      "not_bos_choch_liquidity",
      "trend_not_equivalent_to_market_structure",
      "internal_external_scope_not_production_rule",
      `internal_external_rule_id=${MARKET_STRUCTURE_INTERNAL_EXTERNAL_RULE_ID}`
    ];
  }
});

// src/opportunity-radar/opportunity-radar-config.ts
function opportunityRadarCandleLimitForTimeframe(timeframeId) {
  return timeframeId === "4H" ? OPPORTUNITY_RADAR_4H_CANDLE_LIMIT : OPPORTUNITY_RADAR_CANDLE_LIMIT;
}
function closedEvaluationBarIndex(candleCount) {
  if (!Number.isInteger(candleCount) || candleCount <= 0) {
    throw new Error("candleCount must be a positive integer");
  }
  return candleCount - 1;
}
var OPPORTUNITY_RADAR_SYMBOLS, OPPORTUNITY_RADAR_TIMEFRAMES, OPPORTUNITY_RADAR_READING_ORDER, OPPORTUNITY_RADAR_SWING_CONFIG, OPPORTUNITY_RADAR_BINANCE_INTERVAL, OPPORTUNITY_RADAR_CANDLE_LIMIT, OPPORTUNITY_RADAR_4H_CANDLE_LIMIT;
var init_opportunity_radar_config = __esm({
  "src/opportunity-radar/opportunity-radar-config.ts"() {
    "use strict";
    OPPORTUNITY_RADAR_SYMBOLS = [
      "BTCUSDT",
      "ETHUSDT",
      "BNBUSDT",
      "SOLUSDT",
      "LINKUSDT",
      "SUIUSDT",
      "AAVEUSDT",
      "ZECUSDT",
      "AVAXUSDT"
    ];
    OPPORTUNITY_RADAR_TIMEFRAMES = [
      "4H",
      "1H",
      "15M",
      "5M"
    ];
    OPPORTUNITY_RADAR_READING_ORDER = [
      "4H",
      "1H",
      "15M",
      "5M"
    ];
    OPPORTUNITY_RADAR_SWING_CONFIG = {
      leftBars: 2,
      rightBars: 2,
      atrPeriod: 14,
      minAtrMultiplier: 0.3
    };
    OPPORTUNITY_RADAR_BINANCE_INTERVAL = {
      "4H": "4h",
      "1H": "1h",
      "15M": "15m",
      "5M": "5m"
    };
    OPPORTUNITY_RADAR_CANDLE_LIMIT = 300;
    OPPORTUNITY_RADAR_4H_CANDLE_LIMIT = 1e3;
  }
});

// src/opportunity-radar/opportunity-radar-structure-visual.ts
function classifyStructureSignificanceBand(atrNormalized) {
  if (atrNormalized == null || !isFinite(atrNormalized)) {
    return null;
  }
  if (atrNormalized < 0.5) {
    return "MICRO";
  }
  if (atrNormalized < 1) {
    return "LOCAL";
  }
  if (atrNormalized < 1.5) {
    return "STRUCTURAL";
  }
  return "EXTENDED";
}
function pctChange(from, to) {
  if (!isFinite(from) || from === 0) {
    return null;
  }
  return (to - from) / from * 100;
}
function computeStructurePairMetrics(pair, candles) {
  if (!pair) {
    return null;
  }
  const fromIdx = pair.previous.barIndex;
  const toIdx = pair.latest.barIndex;
  const fromPrice = pair.previous.price;
  const toPrice = pair.latest.price;
  if (fromIdx === null || toIdx === null || fromPrice === null || toPrice === null) {
    return null;
  }
  const barsBetween = toIdx - fromIdx;
  const abs = Math.abs(toPrice - fromPrice);
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const atrAt4 = atr[toIdx] ?? null;
  const atrNormalized = atrAt4 != null && atrAt4 > 0 && isFinite(atrAt4) ? abs / atrAt4 : null;
  return {
    pctChange: pctChange(fromPrice, toPrice),
    atrNormalized,
    barsBetween,
    significanceBand: classifyStructureSignificanceBand(atrNormalized)
  };
}
function computeActiveLegMetrics(confirmedSwings, candles) {
  if (confirmedSwings.length < 2) {
    return null;
  }
  const ordered = [...confirmedSwings].sort((a, b) => a.index - b.index);
  let prev = ordered[ordered.length - 2];
  let cur = ordered[ordered.length - 1];
  if (prev.type === cur.type) {
    for (let i = ordered.length - 2; i >= 0; i--) {
      if (ordered[i].type !== cur.type) {
        prev = ordered[i];
        break;
      }
    }
    if (prev.type === cur.type) {
      return null;
    }
  }
  const bars = cur.index - prev.index;
  const abs = Math.abs(cur.price - prev.price);
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const atrAt4 = atr[cur.index] ?? null;
  const atrNormalized = atrAt4 != null && atrAt4 > 0 && isFinite(atrAt4) ? abs / atrAt4 : null;
  return {
    atrNormalized,
    bars,
    significanceBand: classifyStructureSignificanceBand(atrNormalized)
  };
}
function structureSummaryHeadline(snap) {
  const hi = snap.highStructureLabels[snap.highStructureLabels.length - 1];
  const lo = snap.lowStructureLabels[snap.lowStructureLabels.length - 1];
  const labels = [hi, lo].filter(Boolean).join(" + ") || "\u2014";
  const last = snap.latestConfirmedSwingType === "HIGH" ? "Last swing HIGH" : snap.latestConfirmedSwingType === "LOW" ? "Last swing LOW" : "Last swing \u2014";
  return `${labels} \xB7 ${last}`;
}
function buildTrendDecisionExplanation(snap) {
  const hi = snap.highStructureLabels[snap.highStructureLabels.length - 1] ?? "\u2014";
  const lo = snap.lowStructureLabels[snap.lowStructureLabels.length - 1] ?? "\u2014";
  const structPart = `${hi} + ${lo}`;
  const last = snap.latestConfirmedSwingType;
  if (snap.trendContext === "BULLISH") {
    return `${structPart} + last swing HIGH \u2192 BULLISH`;
  }
  if (snap.trendContext === "BEARISH") {
    return `${structPart} + last swing LOW \u2192 BEARISH`;
  }
  if (hi === "HH" && lo === "HL" && last === "LOW") {
    return `${structPart} + last swing LOW \u2192 NEUTRAL`;
  }
  if (hi === "LH" && lo === "LL" && last === "HIGH") {
    return `${structPart} + last swing HIGH \u2192 NEUTRAL`;
  }
  const bullishPair = hi === "HH" && lo === "HL";
  const bearishPair = hi === "LH" && lo === "LL";
  if (!bullishPair && !bearishPair) {
    return `${structPart} \u2192 mixed structure \u2192 NEUTRAL`;
  }
  const lastLabel = last === "HIGH" ? "last swing HIGH" : last === "LOW" ? "last swing LOW" : "last swing \u2014";
  return `${structPart} + ${lastLabel} \u2192 NEUTRAL`;
}
function formatSignedPct(pct) {
  if (pct == null || !isFinite(pct)) {
    return "N/A";
  }
  const sign = pct >= 0 ? "+" : "";
  return `${sign}${pct.toFixed(2)}%`;
}
function formatAtrValue(atrNormalized) {
  if (atrNormalized == null || !isFinite(atrNormalized)) {
    return "N/A";
  }
  return `${atrNormalized.toFixed(2)} ATR`;
}
function formatPairMetricsLine(kind, label, metrics) {
  if (!metrics) {
    return `${kind}
${label} \xB7 N/A`;
  }
  const band = metrics.significanceBand ?? "N/A";
  const atr = formatAtrValue(metrics.atrNormalized);
  const pct = formatSignedPct(metrics.pctChange);
  const bars = metrics.barsBetween != null ? `${metrics.barsBetween} bars` : "N/A";
  return `${kind}
${label} \xB7 ${band} \xB7 ${atr} \xB7 ${pct} \xB7 ${bars}`;
}
function formatActiveLegLine(metrics) {
  if (!metrics) {
    return "Active leg\nN/A";
  }
  const band = metrics.significanceBand ?? "N/A";
  const atr = formatAtrValue(metrics.atrNormalized);
  const bars = metrics.bars != null ? `${metrics.bars} bars` : "N/A";
  return `Active leg
${band} \xB7 ${atr} \xB7 ${bars}`;
}
var init_opportunity_radar_structure_visual = __esm({
  "src/opportunity-radar/opportunity-radar-structure-visual.ts"() {
    "use strict";
    init_swing_detector();
    init_opportunity_radar_config();
  }
});

// src/opportunity-radar/opportunity-radar-structural-validation.ts
function pctChange2(from, to) {
  if (!isFinite(from) || from === 0) {
    return null;
  }
  return (to - from) / from * 100;
}
function resolveActiveLegSwings(confirmedSwings) {
  if (confirmedSwings.length < 2) {
    return null;
  }
  const ordered = [...confirmedSwings].sort((a, b) => a.index - b.index);
  let prev = ordered[ordered.length - 2];
  let cur = ordered[ordered.length - 1];
  if (prev.type === cur.type) {
    for (let i = ordered.length - 2; i >= 0; i--) {
      if (ordered[i].type !== cur.type) {
        prev = ordered[i];
        break;
      }
    }
    if (prev.type === cur.type) {
      return null;
    }
  }
  return { prev, cur };
}
function activeLegFromSwings(symbol, timeframeId, confirmedSwings, candles) {
  const legs = resolveActiveLegSwings(confirmedSwings);
  if (!legs) {
    return null;
  }
  const { prev, cur } = legs;
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const atrAt4 = atr[cur.index] ?? null;
  const priceMove = Math.abs(cur.price - prev.price);
  const atrNormalizedMove = atrAt4 != null && atrAt4 > 0 ? priceMove / atrAt4 : null;
  const direction = cur.price >= prev.price ? "UP" : "DOWN";
  const band = classifyStructureSignificanceBand(atrNormalizedMove);
  return {
    symbol,
    timeframeId,
    startSwingType: prev.type,
    endSwingType: cur.type,
    startBarIndex: prev.index,
    endBarIndex: cur.index,
    startPrice: prev.price,
    endPrice: cur.price,
    direction,
    priceMove,
    percentageMove: pctChange2(prev.price, cur.price),
    atrNormalizedMove,
    bars: cur.index - prev.index,
    band
  };
}
var init_opportunity_radar_structural_validation = __esm({
  "src/opportunity-radar/opportunity-radar-structural-validation.ts"() {
    "use strict";
    init_opportunity_radar_structure_visual();
    init_swing_detector();
    init_opportunity_radar_config();
    init_market_structure_snapshot();
    init_opportunity_radar_config();
    init_opportunity_radar_structure();
  }
});

// src/opportunity-radar/opportunity-radar-4h-long-context.ts
function mapProfessionalContextToLabel(professional) {
  if (professional === "SUPPORTIVE") {
    return "SUPPORTIVE";
  }
  if (professional === "NOT_SUPPORTIVE") {
    return "NOT_SUPPORTIVE";
  }
  return "NEUTRAL";
}
function classify4hLongContextV1(input) {
  const {
    mslTrend,
    highPairBand,
    lowPairBand,
    legBand,
    legDirection,
    locationClassification,
    visibleBearishStructure
  } = input;
  const bothMicro = highPairBand === "MICRO" && lowPairBand === "MICRO";
  const legExtended = legBand === "EXTENDED" || legBand === "STRUCTURAL";
  const belowSpine = locationClassification === "BELOW_STRUCTURE_RANGE";
  if (mslTrend !== "BULLISH") {
    const professional = mslTrend === "BEARISH" ? "NOT_SUPPORTIVE" : "CAUTION";
    return {
      label: mapProfessionalContextToLabel(professional),
      decisionTrend: mslTrend,
      alignedWithMsl: true,
      reason: "MSL not BULLISH \u2014 LONG context follows MSL trend (descriptive).",
      appliedRule: "R4H-PASS-THROUGH"
    };
  }
  if (bothMicro && legExtended && legDirection === "DOWN") {
    return {
      label: "NOT_SUPPORTIVE",
      decisionTrend: "BEARISH",
      alignedWithMsl: false,
      reason: "MICRO HH+HL labels while active leg is extended DOWN \u2014 larger bearish leg dominates for LONG context.",
      appliedRule: "R4H-1-MICRO-PAIRS-EXTENDED-DOWN-LEG"
    };
  }
  if (visibleBearishStructure && bothMicro) {
    return {
      label: "NOT_SUPPORTIVE",
      decisionTrend: "NEUTRAL",
      alignedWithMsl: false,
      reason: "MSL BULLISH on MICRO pairs but price sits in lower visible 4H range with material drop from window high.",
      appliedRule: "R4H-2-MICRO-BULLISH-VISIBLE-BEARISH-RANGE"
    };
  }
  if (belowSpine) {
    return {
      label: "NEUTRAL",
      decisionTrend: "NEUTRAL",
      alignedWithMsl: false,
      reason: "Price BELOW_STRUCTURE_RANGE vs spine SL \u2014 MSL BULLISH label does not imply LONG context at spine.",
      appliedRule: "R4H-3-BELOW-SPINE"
    };
  }
  if (bothMicro && legExtended && legDirection === "UP") {
    return {
      label: "NEUTRAL",
      decisionTrend: "NEUTRAL",
      alignedWithMsl: false,
      reason: "MICRO HH+HL on extended UP leg \u2014 short internal bounce, not structural HTF permission.",
      appliedRule: "R4H-4-MICRO-PAIRS-EXTENDED-UP-LEG"
    };
  }
  if ((highPairBand === "STRUCTURAL" || highPairBand === "EXTENDED") && (lowPairBand === "STRUCTURAL" || lowPairBand === "EXTENDED") && legDirection === "UP") {
    return {
      label: "SUPPORTIVE",
      decisionTrend: "BULLISH",
      alignedWithMsl: true,
      reason: "MSL BULLISH with non-micro latest pairs and UP active leg \u2014 supportive LONG context profile.",
      appliedRule: "R4H-5-STRUCTURAL-PAIRS-UP-LEG"
    };
  }
  return {
    label: "NEUTRAL",
    decisionTrend: "NEUTRAL",
    alignedWithMsl: false,
    reason: "MSL BULLISH without structural pair + leg profile that supports supportive LONG context.",
    appliedRule: "R4H-DEFAULT-CAUTION"
  };
}
function visibleRangePosition(close, low, high) {
  if (high <= low) {
    return null;
  }
  return (close - low) / (high - low);
}
function dropFromHighAtr(close, windowHigh, candles, barIndex) {
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const atrAt4 = atr[barIndex] ?? null;
  if (atrAt4 == null || atrAt4 <= 0) {
    return null;
  }
  return (windowHigh - close) / atrAt4;
}
function computeVisibleBearishStructure4h(candles4h, evaluationBarIndex) {
  if (!Array.isArray(candles4h) || evaluationBarIndex < 0 || evaluationBarIndex >= candles4h.length) {
    return false;
  }
  const windowHigh = Math.max(...candles4h.map((c) => c.high));
  const windowLow = Math.min(...candles4h.map((c) => c.low));
  const close = candles4h[evaluationBarIndex].close;
  const rangePos = visibleRangePosition(close, windowLow, windowHigh);
  const dropAtr = dropFromHighAtr(close, windowHigh, candles4h, evaluationBarIndex);
  const dropBand = classifyStructureSignificanceBand(dropAtr);
  return rangePos != null && rangePos < 0.35 && (dropBand === "STRUCTURAL" || dropBand === "EXTENDED");
}
function build4hLongContext(symbol, candles4h, tfSnap) {
  const E = tfSnap.evaluationBarIndex;
  const msl = buildMarketStructureSnapshotAtBar({
    candles: [...candles4h],
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG
  });
  const leg = activeLegFromSwings(symbol, "4H", msl.confirmedSwings, candles4h);
  const classified = classify4hLongContextV1({
    mslTrend: tfSnap.trendContext,
    highPairBand: tfSnap.latestHighPairMetrics?.significanceBand ?? null,
    lowPairBand: tfSnap.latestLowPairMetrics?.significanceBand ?? null,
    legBand: leg?.band ?? tfSnap.activeLegMetrics?.significanceBand ?? null,
    legDirection: leg?.direction ?? null,
    locationClassification: tfSnap.location?.classification ?? null,
    visibleBearishStructure: computeVisibleBearishStructure4h(candles4h, E)
  });
  return {
    ruleId: OR_4H_LONG_CONTEXT_RULE_ID,
    mslTrend: tfSnap.trendContext,
    label: classified.label,
    decisionTrend: classified.decisionTrend,
    reason: classified.reason,
    appliedRule: classified.appliedRule,
    alignedWithMsl: classified.alignedWithMsl
  };
}
function describe4hLongContextProduction(ctx, mslTrend) {
  if (!ctx) {
    return describe4hLongContextFallback(mslTrend);
  }
  if (mslTrend !== "BULLISH") {
    return `MSL ${mslTrend}. ${ctx.reason}`;
  }
  if (ctx.label === "SUPPORTIVE") {
    return `MSL BULLISH \xB7 LONG context SUPPORTIVE \u2014 ${ctx.reason}`;
  }
  if (ctx.label === "NOT_SUPPORTIVE") {
    return `MSL BULLISH \xB7 LONG context NOT SUPPORTIVE (descriptive only) \u2014 ${ctx.reason}`;
  }
  return `MSL BULLISH \xB7 LONG context NEUTRAL \u2014 ${ctx.reason}`;
}
function describe4hLongContextFallback(mslTrend) {
  if (mslTrend === "BULLISH") {
    return "Major structure supports LONG review.";
  }
  if (mslTrend === "BEARISH") {
    return "Major structure conflicts with LONG review.";
  }
  return "No confirmed bullish HTF trend. LONG review requires additional confirmation.";
}
var OR_4H_LONG_CONTEXT_RULE_ID;
var init_opportunity_radar_4h_long_context = __esm({
  "src/opportunity-radar/opportunity-radar-4h-long-context.ts"() {
    "use strict";
    init_market_structure_snapshot();
    init_opportunity_radar_config();
    init_opportunity_radar_structure_visual();
    init_swing_detector();
    init_opportunity_radar_structural_validation();
    OR_4H_LONG_CONTEXT_RULE_ID = "OR_4H_LONG_CONTEXT_V1";
  }
});

// src/opportunity-radar/opportunity-radar-location.ts
function describeLocationForSnapshot(snapshot, evaluationBarIndex, evaluationPrice, timeframeId) {
  const spineHigh = [...snapshot.zigzag.externalStructure].filter((s) => s.type === "HIGH" && s.confirmationBarIndex <= evaluationBarIndex).sort((a, b) => a.pivotIndex - b.pivotIndex).pop();
  const spineLow = [...snapshot.zigzag.externalStructure].filter((s) => s.type === "LOW" && s.confirmationBarIndex <= evaluationBarIndex).sort((a, b) => a.pivotIndex - b.pivotIndex).pop();
  if (!spineHigh || !spineLow) {
    return {
      timeframeId,
      classification: "NO_ESTABLISHED_LOCATION",
      referenceSh: null,
      referenceSl: null,
      referenceShBar: null,
      referenceSlBar: null,
      source: "MSL-9F_CHART_SPINE",
      note: "Insufficient confirmed spine swings at evaluation."
    };
  }
  const classification = classifyPriceInRange(
    evaluationPrice,
    spineLow.price,
    spineHigh.price
  );
  return {
    timeframeId,
    classification,
    referenceSh: spineHigh.price,
    referenceSl: spineLow.price,
    referenceShBar: spineHigh.pivotIndex,
    referenceSlBar: spineLow.pivotIndex,
    source: "MSL-9F_CHART_SPINE",
    note: `Location ${timeframeId} uses latest confirmed external spine SH/SL at evaluation.`
  };
}
function classifyPriceInRange(price, sl, sh) {
  const rangeLow = Math.min(sl, sh);
  const rangeHigh = Math.max(sl, sh);
  if (price > rangeHigh) {
    return "ABOVE_STRUCTURE_RANGE";
  }
  if (price < rangeLow) {
    return "BELOW_STRUCTURE_RANGE";
  }
  const mid = (rangeLow + rangeHigh) / 2;
  if (price >= mid) {
    return "UPPER_STRUCTURE_REGION";
  }
  return "LOWER_STRUCTURE_REGION";
}
var init_opportunity_radar_location = __esm({
  "src/opportunity-radar/opportunity-radar-location.ts"() {
    "use strict";
  }
});

// src/opportunity-radar/opportunity-radar-liquidity.ts
function summarizeLiquidityForSnapshot(snapshot) {
  const liq = snapshot.liquidity;
  const parts = [
    `BSL candidates ${liq.bslCandidates.length}`,
    `SSL candidates ${liq.sslCandidates.length}`,
    `EQH ${liq.equalHighObservations.length}`,
    `EQL ${liq.equalLowObservations.length}`,
    `Pools ${liq.liquidityPools.length}`
  ];
  return parts.join(" \xB7 ");
}
var init_opportunity_radar_liquidity = __esm({
  "src/opportunity-radar/opportunity-radar-liquidity.ts"() {
    "use strict";
  }
});

// src/opportunity-radar/opportunity-radar-structure.ts
function latestSpineSwing(snapshot, type) {
  const spine = snapshot.zigzag.externalStructure.filter((s) => s.type === type);
  const last = spine[spine.length - 1];
  if (!last) {
    return null;
  }
  const label = last.structureLabel;
  const kind = label === "HH" || label === "HL" || label === "LH" || label === "LL" ? label : type === "HIGH" ? "SH" : "SL";
  return {
    kind,
    barIndex: last.pivotIndex,
    price: last.price
  };
}
function comparisonPairFromSnapshot(pair) {
  const latestKind = pair.structure === "HH" || pair.structure === "HL" || pair.structure === "LH" || pair.structure === "LL" ? pair.structure : "UNKNOWN";
  const prevKind = pair.kind === "HIGH" ? "SH" : "SL";
  return {
    structureLabel: String(pair.structure),
    previous: {
      kind: prevKind,
      barIndex: pair.fromIndex,
      price: pair.fromPrice
    },
    latest: {
      kind: latestKind,
      barIndex: pair.toIndex,
      price: pair.toPrice
    }
  };
}
function latestStructurePair(pairs, kind) {
  let last = null;
  for (const p of pairs) {
    if (p.kind === kind) {
      last = p;
    }
  }
  return last ? comparisonPairFromSnapshot(last) : null;
}
function latestBos(events, evaluationBarIndex) {
  let best = null;
  for (const e of events) {
    if (e.eventType !== "BOS") {
      continue;
    }
    if (e.knownAtBarIndex > evaluationBarIndex) {
      continue;
    }
    if (!best || e.knownAtBarIndex > best.knownAtBarIndex) {
      best = e;
    }
  }
  if (!best) {
    return null;
  }
  return { direction: best.direction, barIndex: best.triggerBarIndex };
}
function latestChoch(events, evaluationBarIndex) {
  let best = null;
  for (const e of events) {
    if (e.eventType !== "CHoCH") {
      continue;
    }
    if (e.knownAtBarIndex > evaluationBarIndex) {
      continue;
    }
    if (!best || e.knownAtBarIndex > best.knownAtBarIndex) {
      best = e;
    }
  }
  if (!best) {
    return null;
  }
  return { direction: best.direction, barIndex: best.triggerBarIndex };
}
function summaryLine(tf, trend, bos, choch) {
  return `${tf} ${trend} \xB7 BOS ${bos} \xB7 CHoCH ${choch}`;
}
function buildTimeframeStructureSnapshot(timeframeId, candles, options) {
  const E = closedEvaluationBarIndex(candles.length);
  const snapshot = buildMarketStructureSnapshotAtBar({
    candles: [...candles],
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG
  });
  const bos = snapshot.break.classifiedEvents.filter((e) => e.eventType === "BOS");
  const choch = snapshot.break.classifiedEvents.filter((e) => e.eventType === "CHoCH");
  const bosLatest = latestBos(snapshot.break.classifiedEvents, E);
  const chochLatest = latestChoch(snapshot.break.classifiedEvents, E);
  const trend = snapshot.protected.trendContext;
  const lastConfirmed = snapshot.confirmedSwings[snapshot.confirmedSwings.length - 1];
  const location = describeLocationForSnapshot(
    snapshot,
    snapshot.evaluationBarIndex,
    candles[E].close,
    timeframeId
  );
  const latestHighPair = latestStructurePair(snapshot.structurePairs, "HIGH");
  const latestLowPair = latestStructurePair(snapshot.structurePairs, "LOW");
  const base = {
    timeframeId,
    trendContext: trend,
    evaluationBarIndex: E,
    evaluationTimestampUtc: new Date(snapshot.evaluationTimestamp).toISOString(),
    evaluationPrice: candles[E].close,
    highStructureLabels: [...snapshot.highStructure],
    lowStructureLabels: [...snapshot.lowStructure],
    latestConfirmedSwingType: lastConfirmed?.type ?? null,
    structurePairCount: snapshot.structurePairs.length,
    bosCount: bos.length,
    chochCount: choch.length,
    latestSpineHigh: latestSpineSwing(snapshot, "HIGH"),
    latestSpineLow: latestSpineSwing(snapshot, "LOW"),
    latestHighPair,
    latestLowPair,
    latestHighPairMetrics: computeStructurePairMetrics(latestHighPair, candles),
    latestLowPairMetrics: computeStructurePairMetrics(latestLowPair, candles),
    activeLegMetrics: computeActiveLegMetrics(snapshot.confirmedSwings, candles),
    latestBosDirection: bosLatest?.direction ?? null,
    latestBosBarIndex: bosLatest?.barIndex ?? null,
    latestChochDirection: chochLatest?.direction ?? null,
    latestChochBarIndex: chochLatest?.barIndex ?? null,
    summaryLine: summaryLine(timeframeId, trend, bos.length, choch.length),
    location,
    liquiditySummary: summarizeLiquidityForSnapshot(snapshot)
  };
  if (timeframeId === "4H" && options?.symbol) {
    return {
      ...base,
      longContext: build4hLongContext(options.symbol, candles, base)
    };
  }
  return base;
}
function buildStructuralSnapshotFromCandles(byTf, symbol) {
  const timeframes = {};
  for (const tf of ["4H", "1H", "15M", "5M"]) {
    timeframes[tf] = buildTimeframeStructureSnapshot(tf, byTf[tf], {
      symbol: tf === "4H" ? symbol : void 0
    });
  }
  const m5 = timeframes["5M"];
  const sig = [
    timeframes["4H"].trendContext,
    timeframes["1H"].trendContext,
    timeframes["15M"].trendContext,
    m5.trendContext,
    m5.latestConfirmedSwingType ?? "none",
    m5.lowStructureLabels[m5.lowStructureLabels.length - 1] ?? "none",
    m5.highStructureLabels[m5.highStructureLabels.length - 1] ?? "none",
    m5.latestChochBarIndex ?? -1,
    m5.latestChochDirection ?? "none",
    timeframes["4H"].latestChochBarIndex ?? -1
  ].join("|");
  return { eventSignature: sig, timeframes };
}
var init_opportunity_radar_structure = __esm({
  "src/opportunity-radar/opportunity-radar-structure.ts"() {
    "use strict";
    init_market_structure_snapshot();
    init_opportunity_radar_4h_long_context();
    init_opportunity_radar_config();
    init_opportunity_radar_location();
    init_opportunity_radar_liquidity();
    init_opportunity_radar_structure_visual();
  }
});

// src/opportunity-radar/opportunity-radar-mtf-overview.ts
function coinLabelForSymbol(symbol) {
  return COIN_LABEL[symbol];
}
function formatTrendCompact(trend) {
  if (trend === "BULLISH") return "BULL";
  if (trend === "BEARISH") return "BEAR";
  if (trend === "NEUTRAL") return "NEUT";
  return "\u2014";
}
function classifyMtfOverviewContext(snapshot) {
  const h4 = snapshot.timeframes["4H"].trendContext;
  const h1 = snapshot.timeframes["1H"].trendContext;
  const m15 = snapshot.timeframes["15M"].trendContext;
  const m5 = snapshot.timeframes["5M"].trendContext;
  if (h4 !== "NEUTRAL" && h1 !== "NEUTRAL" && (h4 === "BULLISH" && h1 === "BEARISH" || h4 === "BEARISH" && h1 === "BULLISH")) {
    return "COUNTER-TREND";
  }
  if (h1 !== "NEUTRAL" && m15 !== "NEUTRAL" && h1 !== m15) {
    return "CONFLICT";
  }
  const alignedCore = h1 !== "NEUTRAL" && m15 !== "NEUTRAL" && h1 === m15 && (h4 === "NEUTRAL" || h4 === h1);
  if (alignedCore && m5 === "NEUTRAL") {
    return "ALIGNED";
  }
  if (alignedCore && m5 !== "NEUTRAL" && m5 !== h1) {
    return "TRANSITION";
  }
  if (h1 === "NEUTRAL" && m15 === "NEUTRAL" && h4 === "NEUTRAL") {
    return "NO CLEAR SETUP";
  }
  if (h1 !== "NEUTRAL" && m15 !== "NEUTRAL" && h1 === m15) {
    return "ALIGNED";
  }
  return "NO CLEAR SETUP";
}
function locationRegionShort(classification) {
  if (classification === "UPPER_STRUCTURE_REGION") return "UPPER";
  if (classification === "LOWER_STRUCTURE_REGION") return "LOWER";
  if (classification === "ABOVE_STRUCTURE_RANGE") return "ABOVE";
  if (classification === "BELOW_STRUCTURE_RANGE") return "BELOW";
  if (classification === "NO_ESTABLISHED_LOCATION") return null;
  return null;
}
function formatLocationOverviewLabel(snapshot) {
  const primary = snapshot.timeframes["1H"];
  const loc = primary.location;
  if (!loc) {
    return "\u2014";
  }
  const region = locationRegionShort(loc.classification);
  if (!region) {
    return "\u2014";
  }
  return `${loc.timeframeId} ${region}`;
}
function formatLiquidityOverviewLabel(snapshot) {
  const m5 = snapshot.timeframes["5M"].liquiditySummary.trim();
  if (!m5 || m5 === "\u2014") {
    return "\u2014";
  }
  return m5.replace(/ · /g, " \xB7 ").slice(0, 48);
}
function latestLabel(labels) {
  return labels.length > 0 ? labels[labels.length - 1] : null;
}
function pickHtfStructureEventLabel(record) {
  const br = record?.alertSnapshot?.htf4hBreak;
  if (!br) {
    return null;
  }
  const dir = br.direction === "UP" ? "UP" : "DOWN";
  return `4H break ${dir} \xB7 ${br.referenceStructureLabel} @ ${br.referencePrice}`;
}
function pickOverviewEventLabel(snapshot) {
  const order = ["5M", "15M", "1H", "4H"];
  for (const tf of order) {
    const t = snapshot.timeframes[tf];
    if (t.latestChochDirection && t.latestChochBarIndex != null) {
      return `${tf} CHoCH ${t.latestChochDirection}`;
    }
  }
  for (const tf of order) {
    const t = snapshot.timeframes[tf];
    const hi = latestLabel(t.highStructureLabels);
    const lo = latestLabel(t.lowStructureLabels);
    if (tf === "5M" && lo) {
      return `5M ${lo}`;
    }
    if (hi) {
      return `${tf} ${hi}`;
    }
    if (lo) {
      return `${tf} ${lo}`;
    }
  }
  return "\u2014";
}
function formatOpportunityLevelLabel(level) {
  if (!level) return "\u2014";
  if (level === "SETUP_DEVELOPING") return "SETUP DEVELOPING";
  if (level === "HTF_STRUCTURE_TRANSITION") return "4H TRANSITION";
  if (level === "HTF_STRUCTURE_LEG_FORMING") return "4H LEG FORMING";
  return level.replace(/_/g, " ");
}
function buildSymbolOverviewRow(input) {
  const snap = input.structuralSnapshot;
  const activeStored = input.latestStoredRecord?.lifecyclePhase === "EXPIRED" ? null : input.latestStoredRecord;
  const liveLevel = input.liveDetectedRecord?.lifecyclePhase === "EXPIRED" ? null : input.liveDetectedRecord?.alertLevel ?? null;
  const currentLevel = activeStored?.alertLevel ?? liveLevel;
  const opportunityRecord = activeStored ?? input.liveDetectedRecord;
  if (input.scanStatus === "DATA_ERROR" || !snap) {
    return {
      symbol: input.symbol,
      coinLabel: coinLabelForSymbol(input.symbol),
      scanStatus: "DATA_ERROR",
      scanError: input.scanError ?? "fetch failed",
      trend4h: null,
      trend1h: null,
      trend15m: null,
      trend5m: null,
      currentOpportunityLevel: null,
      mtfContext: "NO CLEAR SETUP",
      locationLabel: "\u2014",
      liquidityLabel: "\u2014",
      eventLabel: "\u2014",
      structuralSnapshot: null,
      latestStoredRecord: activeStored,
      liveDetectedRecord: input.liveDetectedRecord
    };
  }
  return {
    symbol: input.symbol,
    coinLabel: coinLabelForSymbol(input.symbol),
    scanStatus: "OK",
    scanError: null,
    trend4h: snap.timeframes["4H"].trendContext,
    trend1h: snap.timeframes["1H"].trendContext,
    trend15m: snap.timeframes["15M"].trendContext,
    trend5m: snap.timeframes["5M"].trendContext,
    currentOpportunityLevel: currentLevel,
    mtfContext: classifyMtfOverviewContext(snap),
    locationLabel: formatLocationOverviewLabel(snap),
    liquidityLabel: formatLiquidityOverviewLabel(snap),
    eventLabel: pickHtfStructureEventLabel(opportunityRecord) ?? pickOverviewEventLabel(snap),
    structuralSnapshot: snap,
    latestStoredRecord: activeStored,
    liveDetectedRecord: input.liveDetectedRecord
  };
}
function buildEmptyOverviewModel() {
  const rows = OPPORTUNITY_RADAR_SYMBOLS.map(
    (symbol) => buildSymbolOverviewRow({
      symbol,
      scanStatus: "DATA_ERROR",
      scanError: "not scanned",
      structuralSnapshot: null,
      liveDetectedRecord: null,
      latestStoredRecord: null
    })
  );
  return {
    lastScanUtc: null,
    dataStatus: "Awaiting scan",
    rows
  };
}
function filterOverviewRows(rows, filter) {
  if (filter === "ALL") {
    return [...rows];
  }
  return rows.filter((r) => r.currentOpportunityLevel === filter);
}
function rowMatchesFilter(row, filter) {
  if (filter === "ALL") return true;
  return row.currentOpportunityLevel === filter;
}
var COIN_LABEL;
var init_opportunity_radar_mtf_overview = __esm({
  "src/opportunity-radar/opportunity-radar-mtf-overview.ts"() {
    "use strict";
    init_opportunity_radar_config();
    COIN_LABEL = {
      BTCUSDT: "BTC",
      ETHUSDT: "ETH",
      BNBUSDT: "BNB",
      SOLUSDT: "SOL",
      LINKUSDT: "LINK",
      SUIUSDT: "SUI",
      AAVEUSDT: "AAVE",
      ZECUSDT: "ZEC",
      AVAXUSDT: "AVAX"
    };
  }
});

// src/opportunity-radar/opportunity-radar-types.ts
var OPPORTUNITY_RADAR_SCHEMA_VERSION;
var init_opportunity_radar_types = __esm({
  "src/opportunity-radar/opportunity-radar-types.ts"() {
    "use strict";
    OPPORTUNITY_RADAR_SCHEMA_VERSION = "1.0";
  }
});

// src/opportunity-radar/opportunity-radar-detector.ts
function contextLabel(market4h, setup1h) {
  if (market4h === "NEUTRAL") {
    return "ALIGNED";
  }
  if (market4h === "BULLISH" && setup1h === "BEARISH" || market4h === "BEARISH" && setup1h === "BULLISH") {
    return "COUNTER_TREND";
  }
  return "ALIGNED";
}
function reviewType(context) {
  return context === "COUNTER_TREND" ? "REVIEW" : "BOTH";
}
function longPullbackBase(snapshot) {
  const h1 = snapshot.timeframes["1H"].trendContext;
  const m15 = snapshot.timeframes["15M"].trendContext;
  const m5 = snapshot.timeframes["5M"].trendContext;
  return h1 === "BULLISH" && m15 === "BULLISH" && m5 === "BEARISH";
}
function shortPullbackBase(snapshot) {
  const h1 = snapshot.timeframes["1H"].trendContext;
  const m15 = snapshot.timeframes["15M"].trendContext;
  const m5 = snapshot.timeframes["5M"].trendContext;
  return h1 === "BEARISH" && m15 === "BEARISH" && m5 === "BULLISH";
}
function latestLowStructureLabel(snapshot) {
  const labels = snapshot.timeframes["5M"].lowStructureLabels;
  return labels.length > 0 ? labels[labels.length - 1] : null;
}
function latestHighStructureLabel(snapshot) {
  const labels = snapshot.timeframes["5M"].highStructureLabels;
  return labels.length > 0 ? labels[labels.length - 1] : null;
}
function longDevelopingPullbackBase(snapshot) {
  const h1 = snapshot.timeframes["1H"].trendContext;
  const m15 = snapshot.timeframes["15M"].trendContext;
  const m5 = snapshot.timeframes["5M"];
  if (h1 !== "BULLISH" || m15 !== "BULLISH" || m5.trendContext !== "NEUTRAL") {
    return false;
  }
  if (m5.latestConfirmedSwingType !== "LOW") {
    return false;
  }
  return latestLowStructureLabel(snapshot) === "LL";
}
function shortDevelopingPullbackBase(snapshot) {
  const h1 = snapshot.timeframes["1H"].trendContext;
  const m15 = snapshot.timeframes["15M"].trendContext;
  const m5 = snapshot.timeframes["5M"];
  if (h1 !== "BEARISH" || m15 !== "BEARISH" || m5.trendContext !== "NEUTRAL") {
    return false;
  }
  if (m5.latestConfirmedSwingType !== "HIGH") {
    return false;
  }
  return latestHighStructureLabel(snapshot) === "LH";
}
function fiveMRecoveryChoch(snapshot, direction) {
  const m5 = snapshot.timeframes["5M"];
  return m5.latestChochDirection === direction && m5.latestChochBarIndex != null;
}
function fourHHighAttention(snapshot, previousMarketContext4h, pattern) {
  const h4 = snapshot.timeframes["4H"].trendContext;
  if (previousMarketContext4h !== "NEUTRAL") {
    return false;
  }
  if (pattern === "PULLBACK_WATCH_BULLISH" && h4 === "BULLISH") {
    return true;
  }
  if (pattern === "PULLBACK_WATCH_BEARISH" && h4 === "BEARISH") {
    return true;
  }
  return false;
}
function resolveAlertLevel(snapshot, pattern, previousMarketContext4h) {
  const base = pattern === "PULLBACK_WATCH_BULLISH" ? longPullbackBase(snapshot) : shortPullbackBase(snapshot);
  if (!base) {
    return null;
  }
  if (fourHHighAttention(snapshot, previousMarketContext4h, pattern)) {
    return "HIGH_ATTENTION";
  }
  const recoveryDir = pattern === "PULLBACK_WATCH_BULLISH" ? "UP" : "DOWN";
  if (fiveMRecoveryChoch(snapshot, recoveryDir)) {
    return "IMPORTANT";
  }
  return "WATCH";
}
function buildRecord(input, pattern, alertLevel) {
  const snap = input.structuralSnapshot;
  const h4 = snap.timeframes["4H"].trendContext;
  const h1 = snap.timeframes["1H"].trendContext;
  const m15 = snap.timeframes["15M"].trendContext;
  const m5 = snap.timeframes["5M"].trendContext;
  const ctx = contextLabel(h4, h1);
  const id = [
    input.symbol,
    pattern,
    alertLevel,
    snap.eventSignature,
    input.nowUtc ?? (/* @__PURE__ */ new Date()).toISOString()
  ].join(":");
  const directionWord = pattern === "PULLBACK_WATCH_BULLISH" ? "bullish setup" : "bearish setup";
  const pullbackWord = pattern === "PULLBACK_WATCH_BULLISH" ? "bearish 5M pullback" : "bullish 5M pullback";
  return {
    schemaVersion: OPPORTUNITY_RADAR_SCHEMA_VERSION,
    id,
    createdAtUtc: input.nowUtc ?? (/* @__PURE__ */ new Date()).toISOString(),
    symbol: input.symbol,
    alertLevel,
    patternId: pattern,
    reviewType: reviewType(ctx),
    contextLabel: ctx,
    marketContext4h: h4,
    activeSetup1h: h1,
    activeSetup15m: m15,
    lowerTfDevelopment5m: m5,
    alertSnapshot: snap,
    reason: `${h1} + ${m15} aligned ${directionWord}; ${pullbackWord} developing; higher-TF structure not used as a trade instruction.`,
    whyGenerated: alertLevel === "WATCH" ? "5M pullback structure classified on lower timeframe \u2014 manual review." : alertLevel === "IMPORTANT" ? "5M structure recovery event (CHoCH) after pullback \u2014 closer manual review." : alertLevel === "HIGH_ATTENTION" ? "4H market context materially shifted from NEUTRAL \u2014 higher-timeframe confirmation." : "5M counter-leg developing under HTF setup \u2014 not a trade signal.",
    whatToCheck: [
      "4H \u2192 1H \u2192 15M \u2192 5M structure sequence",
      "Location per timeframe (spine SH/SL)",
      "Liquidity context",
      "Whether pullback remains within 1H/15M structure",
      "MANUAL REVIEW \u2014 you decide"
    ].join(" ")
  };
}
function buildDevelopingRecord(input, pattern) {
  const snap = input.structuralSnapshot;
  const h4 = snap.timeframes["4H"].trendContext;
  const h1 = snap.timeframes["1H"].trendContext;
  const m15 = snap.timeframes["15M"].trendContext;
  const m5 = snap.timeframes["5M"];
  const ctx = contextLabel(h4, h1);
  const alertLevel = "SETUP_DEVELOPING";
  const id = [
    input.symbol,
    pattern,
    alertLevel,
    snap.eventSignature,
    input.nowUtc ?? (/* @__PURE__ */ new Date()).toISOString()
  ].join(":");
  const isBull = pattern === "PULLBACK_DEVELOPING_BULLISH";
  const directionWord = isBull ? "bullish setup" : "bearish setup";
  const legWord = isBull ? "confirmed 5M LL with last swing LOW while 5M trend is NEUTRAL" : "confirmed 5M LH with last swing HIGH while 5M trend is NEUTRAL";
  return {
    schemaVersion: OPPORTUNITY_RADAR_SCHEMA_VERSION,
    id,
    createdAtUtc: input.nowUtc ?? (/* @__PURE__ */ new Date()).toISOString(),
    symbol: input.symbol,
    alertLevel,
    patternId: pattern,
    reviewType: reviewType(ctx),
    contextLabel: ctx,
    marketContext4h: h4,
    activeSetup1h: h1,
    activeSetup15m: m15,
    lowerTfDevelopment5m: m5.trendContext,
    alertSnapshot: snap,
    reason: `${h1} + ${m15} aligned ${directionWord}; ${legWord}; potential pullback developing \u2014 manual review only.`,
    whyGenerated: "5M counter-leg developing under HTF setup \u2014 confirmed swings/labels only; not a trade signal.",
    whatToCheck: [
      "Stage: SETUP DEVELOPING \u2014 watch for 5M trend to classify (BEARISH/BULLISH) for WATCH tier",
      "4H \u2192 1H \u2192 15M \u2192 5M structure sequence",
      "Latest 5M structure labels and confirmed swing sequence",
      "Location per timeframe (spine SH/SL)",
      "MANUAL REVIEW \u2014 you decide"
    ].join(" ")
  };
}
function detectDevelopingPullbackOpportunity(input) {
  let pattern = null;
  if (longDevelopingPullbackBase(input.structuralSnapshot)) {
    pattern = "PULLBACK_DEVELOPING_BULLISH";
  } else if (shortDevelopingPullbackBase(input.structuralSnapshot)) {
    pattern = "PULLBACK_DEVELOPING_BEARISH";
  }
  if (!pattern) {
    return { opportunity: null, candidateLevel: null };
  }
  return {
    opportunity: buildDevelopingRecord(input, pattern),
    candidateLevel: "SETUP_DEVELOPING"
  };
}
function detectPullbackWatchOpportunity(input) {
  let pattern = null;
  if (longPullbackBase(input.structuralSnapshot)) {
    pattern = "PULLBACK_WATCH_BULLISH";
  } else if (shortPullbackBase(input.structuralSnapshot)) {
    pattern = "PULLBACK_WATCH_BEARISH";
  }
  if (!pattern) {
    return { opportunity: null, candidateLevel: null };
  }
  const level = resolveAlertLevel(
    input.structuralSnapshot,
    pattern,
    input.previousMarketContext4h
  );
  if (!level) {
    return { opportunity: null, candidateLevel: null };
  }
  return {
    opportunity: buildRecord(input, pattern, level),
    candidateLevel: level
  };
}
function detectOpportunitiesForSymbol(input) {
  const watch = detectPullbackWatchOpportunity(input).opportunity;
  if (watch) {
    return watch;
  }
  return detectDevelopingPullbackOpportunity(input).opportunity;
}
var init_opportunity_radar_detector = __esm({
  "src/opportunity-radar/opportunity-radar-detector.ts"() {
    "use strict";
    init_opportunity_radar_types();
  }
});

// src/opportunity-radar/opportunity-radar-lifecycle.ts
function isHtfStructurePattern(patternId) {
  return patternId === "HTF_STRUCTURE_TRANSITION_BULLISH" || patternId === "HTF_STRUCTURE_TRANSITION_BEARISH" || patternId === "HTF_STRUCTURE_LEG_FORMING_BULLISH" || patternId === "HTF_STRUCTURE_LEG_FORMING_BEARISH";
}
function isHtfBullishStructurePattern(patternId) {
  return patternId === "HTF_STRUCTURE_TRANSITION_BULLISH" || patternId === "HTF_STRUCTURE_LEG_FORMING_BULLISH";
}
function isPullbackPattern(patternId) {
  return !isHtfStructurePattern(patternId);
}
function htfStructureChainId(symbol, bullish) {
  return `${symbol}:${bullish ? "HTF_STRUCTURE_BULLISH" : "HTF_STRUCTURE_BEARISH"}`;
}
function opportunityChainIdForPattern(symbol, patternId) {
  if (isHtfStructurePattern(patternId)) {
    return htfStructureChainId(symbol, isHtfBullishStructurePattern(patternId));
  }
  const family = patternId === "PULLBACK_DEVELOPING_BULLISH" || patternId === "PULLBACK_WATCH_BULLISH" ? "PULLBACK_BULLISH" : "PULLBACK_BEARISH";
  return `${symbol}:${family}`;
}
function isBullishPattern(patternId) {
  return patternId === "PULLBACK_DEVELOPING_BULLISH" || patternId === "PULLBACK_WATCH_BULLISH";
}
function opportunityAlertLevelSeverity(level) {
  return OPPORTUNITY_LIFECYCLE_SEVERITY_ORDER.indexOf(level);
}
function lifecycleSeverityForRecord(record) {
  if (isHtfStructurePattern(record.patternId)) {
    return record.alertLevel === "HTF_STRUCTURE_LEG_FORMING" ? 1 : 0;
  }
  return opportunityAlertLevelSeverity(record.alertLevel);
}
function chainIdForLifecycleCompare(record) {
  return record.chainId ?? opportunityChainIdForPattern(record.symbol, record.patternId);
}
function isLifecycleSeverityDowngrade(active, incoming) {
  if (chainIdForLifecycleCompare(active) !== chainIdForLifecycleCompare(incoming)) {
    return false;
  }
  return lifecycleSeverityForRecord(incoming) < lifecycleSeverityForRecord(active);
}
function activeRecordForChain(records, chainId) {
  for (let i = records.length - 1; i >= 0; i--) {
    const r = records[i];
    if (r.chainId === chainId && (r.lifecyclePhase ?? "ACTIVE") === "ACTIVE") {
      return r;
    }
  }
  return null;
}
function shouldExpireHtfStructureRecord(record, currentSnapshot) {
  const h4 = currentSnapshot.timeframes["4H"].trendContext;
  if (isHtfBullishStructurePattern(record.patternId)) {
    if (h4 === "BULLISH") {
      return true;
    }
    if (h4 === "BEARISH") {
      return true;
    }
    return false;
  }
  if (h4 === "BEARISH") {
    return true;
  }
  if (h4 === "BULLISH") {
    return true;
  }
  return false;
}
function shouldExpireOpportunityRecord(record, currentSnapshot) {
  if (record.lifecyclePhase === "EXPIRED") {
    return false;
  }
  if (isHtfStructurePattern(record.patternId)) {
    return shouldExpireHtfStructureRecord(record, currentSnapshot);
  }
  const snap = currentSnapshot;
  if (isBullishPattern(record.patternId)) {
    const h12 = snap.timeframes["1H"].trendContext;
    const m152 = snap.timeframes["15M"].trendContext;
    if (h12 !== "BULLISH" || m152 !== "BULLISH") {
      return true;
    }
    if (longPullbackBase(snap) || longDevelopingPullbackBase(snap)) {
      return false;
    }
    return true;
  }
  const h1 = snap.timeframes["1H"].trendContext;
  const m15 = snap.timeframes["15M"].trendContext;
  if (h1 !== "BEARISH" || m15 !== "BEARISH") {
    return true;
  }
  if (shortPullbackBase(snap) || shortDevelopingPullbackBase(snap)) {
    return false;
  }
  return true;
}
function attachChainMetadata(record, chainSequence) {
  return {
    ...record,
    chainId: opportunityChainIdForPattern(record.symbol, record.patternId),
    chainSequence,
    lifecyclePhase: "ACTIVE"
  };
}
function nextChainSequence(records, chainId) {
  let max = 0;
  for (const r of records) {
    if (r.chainId === chainId && r.chainSequence > max) {
      max = r.chainSequence;
    }
  }
  return max + 1;
}
var OPPORTUNITY_LIFECYCLE_SEVERITY_ORDER;
var init_opportunity_radar_lifecycle = __esm({
  "src/opportunity-radar/opportunity-radar-lifecycle.ts"() {
    "use strict";
    init_opportunity_radar_detector();
    OPPORTUNITY_LIFECYCLE_SEVERITY_ORDER = [
      "SETUP_DEVELOPING",
      "WATCH",
      "IMPORTANT",
      "HIGH_ATTENTION"
    ];
  }
});

// src/opportunity-radar/opportunity-radar-htf-structure.ts
function recordChainId(record) {
  return record.chainId ?? opportunityChainIdForPattern(record.symbol, record.patternId);
}
function closeConfirmsBullishBreak(observation, candles) {
  const c = candles[observation.triggerBarIndex];
  if (!c) {
    return false;
  }
  return c.close > observation.referencePrice;
}
function closeConfirmsBearishBreak(observation, candles) {
  const c = candles[observation.triggerBarIndex];
  if (!c) {
    return false;
  }
  return c.close < observation.referencePrice;
}
function closeConfirmedBreakObservationsAtE(observations, candles, evaluationBarIndex) {
  const out = [];
  for (const obs of observations) {
    if (obs.knownAtBarIndex > evaluationBarIndex || obs.triggerBarIndex > evaluationBarIndex) {
      continue;
    }
    const bullOk = obs.direction === "UP" && obs.referenceType === "HIGH" && closeConfirmsBullishBreak(obs, candles);
    const bearOk = obs.direction === "DOWN" && obs.referenceType === "LOW" && closeConfirmsBearishBreak(obs, candles);
    if (bullOk || bearOk) {
      out.push(obs);
    }
  }
  return out;
}
function isHtfBreakSupersededByLaterOppositeCloseConfirmedBreak(obs, allCloseConfirmedAtE) {
  for (const other of allCloseConfirmedAtE) {
    if (other.observationId === obs.observationId) {
      continue;
    }
    if (other.direction === obs.direction) {
      continue;
    }
    if (other.triggerBarIndex > obs.triggerBarIndex) {
      return true;
    }
  }
  return false;
}
function isBullishHtfBreakStructurallySuperseded(obs, h4Trend, h4) {
  if (h4Trend === "BULLISH") {
    return true;
  }
  if (h4Trend === "BEARISH") {
    const spineLow = h4.latestSpineLow;
    const spineHigh2 = h4.latestSpineHigh;
    const bearConfirmBar = Math.max(
      spineLow?.kind === "LL" ? spineLow.barIndex : -1,
      spineHigh2?.kind === "LH" ? spineHigh2.barIndex : -1
    );
    if (bearConfirmBar >= 0 && obs.triggerBarIndex < bearConfirmBar) {
      return true;
    }
    return false;
  }
  const spineHigh = h4.latestSpineHigh;
  if (spineHigh?.kind === "HH" && spineHigh.barIndex > obs.triggerBarIndex) {
    return true;
  }
  return false;
}
function isBearishHtfBreakStructurallySuperseded(obs, h4Trend, h4) {
  if (h4Trend === "BEARISH") {
    return true;
  }
  if (h4Trend === "BULLISH") {
    const spineLow2 = h4.latestSpineLow;
    const spineHigh = h4.latestSpineHigh;
    const bullConfirmBar = Math.max(
      spineHigh?.kind === "HH" ? spineHigh.barIndex : -1,
      spineLow2?.kind === "HL" ? spineLow2.barIndex : -1
    );
    if (bullConfirmBar >= 0 && obs.triggerBarIndex < bullConfirmBar) {
      return true;
    }
    return false;
  }
  const spineLow = h4.latestSpineLow;
  if (spineLow?.kind === "LL" && spineLow.barIndex > obs.triggerBarIndex) {
    return true;
  }
  return false;
}
function selectCurrentDirectionalHtfTransitionObservation(observations, candles, evaluationBarIndex, direction, h4Trend, h4) {
  if (direction === "UP" && h4Trend === "BULLISH") {
    return null;
  }
  if (direction === "DOWN" && h4Trend === "BEARISH") {
    return null;
  }
  const allAtE = closeConfirmedBreakObservationsAtE(observations, candles, evaluationBarIndex);
  let best = null;
  for (const obs of allAtE) {
    if (obs.direction !== direction) {
      continue;
    }
    if (direction === "UP" && obs.referenceType !== "HIGH") {
      continue;
    }
    if (direction === "DOWN" && obs.referenceType !== "LOW") {
      continue;
    }
    const superseded = direction === "UP" ? isBullishHtfBreakStructurallySuperseded(obs, h4Trend, h4) || isHtfBreakSupersededByLaterOppositeCloseConfirmedBreak(obs, allAtE) : isBearishHtfBreakStructurallySuperseded(obs, h4Trend, h4) || isHtfBreakSupersededByLaterOppositeCloseConfirmedBreak(obs, allAtE);
    if (superseded) {
      continue;
    }
    if (!best || obs.triggerBarIndex > best.triggerBarIndex) {
      best = obs;
    }
  }
  return best;
}
function selectBullishHtfTransitionObservation(observations, candles, evaluationBarIndex) {
  let best = null;
  for (const obs of observations) {
    if (obs.direction !== "UP" || obs.referenceType !== "HIGH") {
      continue;
    }
    if (obs.knownAtBarIndex > evaluationBarIndex || obs.triggerBarIndex > evaluationBarIndex) {
      continue;
    }
    if (!closeConfirmsBullishBreak(obs, candles)) {
      continue;
    }
    if (!best || obs.triggerBarIndex > best.triggerBarIndex) {
      best = obs;
    }
  }
  return best;
}
function selectBearishHtfTransitionObservation(observations, candles, evaluationBarIndex) {
  let best = null;
  for (const obs of observations) {
    if (obs.direction !== "DOWN" || obs.referenceType !== "LOW") {
      continue;
    }
    if (obs.knownAtBarIndex > evaluationBarIndex || obs.triggerBarIndex > evaluationBarIndex) {
      continue;
    }
    if (!closeConfirmsBearishBreak(obs, candles)) {
      continue;
    }
    if (!best || obs.triggerBarIndex > best.triggerBarIndex) {
      best = obs;
    }
  }
  return best;
}
function selectCurrentBullishHtfTransitionObservation(observations, candles, evaluationBarIndex, h4Trend, h4) {
  return selectCurrentDirectionalHtfTransitionObservation(
    observations,
    candles,
    evaluationBarIndex,
    "UP",
    h4Trend,
    h4
  );
}
function selectCurrentBearishHtfTransitionObservation(observations, candles, evaluationBarIndex, h4Trend, h4) {
  return selectCurrentDirectionalHtfTransitionObservation(
    observations,
    candles,
    evaluationBarIndex,
    "DOWN",
    h4Trend,
    h4
  );
}
function toHtfBreakEvent(obs, candles) {
  const c = candles[obs.triggerBarIndex];
  return {
    direction: obs.direction,
    referenceType: obs.referenceType,
    referencePivotIndex: obs.referencePivotIndex,
    referencePrice: obs.referencePrice,
    referenceStructureLabel: obs.referenceStructureLabel,
    triggerBarIndex: obs.triggerBarIndex,
    triggerClose: c.close,
    observationId: obs.observationId
  };
}
function htfStructureEventSignature(patternId, breakEvent) {
  return `htf|${patternId}|${breakEvent.observationId}`;
}
function htfLegEventSignature(patternId, snap) {
  const h4 = snap.timeframes["4H"];
  const hh = h4.highStructureLabels[h4.highStructureLabels.length - 1] ?? "none";
  const ll = h4.lowStructureLabels[h4.lowStructureLabels.length - 1] ?? "none";
  return `htf|${patternId}|leg|${hh}|${ll}|${h4.latestConfirmedSwingType ?? "none"}|${h4.evaluationBarIndex}`;
}
function chainHasPriorHtfTransition(chainRecords, bullish) {
  const transitionPattern = bullish ? "HTF_STRUCTURE_TRANSITION_BULLISH" : "HTF_STRUCTURE_TRANSITION_BEARISH";
  return chainRecords.some((r) => r.patternId === transitionPattern);
}
function detectBullishLegForming(snap) {
  const h4 = snap.timeframes["4H"];
  if (h4.trendContext === "BULLISH") {
    return false;
  }
  const lastHigh = h4.highStructureLabels[h4.highStructureLabels.length - 1];
  return lastHigh === "HH";
}
function detectBearishLegForming(snap) {
  const h4 = snap.timeframes["4H"];
  if (h4.trendContext === "BEARISH") {
    return false;
  }
  const lastLow = h4.lowStructureLabels[h4.lowStructureLabels.length - 1];
  return lastLow === "LL";
}
function buildHtfRecord(input) {
  const snap = {
    ...input.structuralSnapshot,
    eventSignature: input.eventSignature,
    htf4hBreak: input.breakEvent
  };
  const h4 = snap.timeframes["4H"].trendContext;
  const h1 = snap.timeframes["1H"].trendContext;
  const isBull = isHtfBullishStructurePattern(input.patternId);
  const directionWord = isBull ? "bullish" : "bearish";
  const stageWord = input.alertLevel === "HTF_STRUCTURE_TRANSITION" ? "4H structure transition" : "4H structure leg forming";
  return {
    schemaVersion: OPPORTUNITY_RADAR_SCHEMA_VERSION,
    id: [
      input.symbol,
      input.patternId,
      input.alertLevel,
      input.eventSignature,
      input.nowUtc ?? (/* @__PURE__ */ new Date()).toISOString()
    ].join(":"),
    createdAtUtc: input.nowUtc ?? (/* @__PURE__ */ new Date()).toISOString(),
    symbol: input.symbol,
    alertLevel: input.alertLevel,
    patternId: input.patternId,
    reviewType: "REVIEW",
    contextLabel: "ALIGNED",
    marketContext4h: h4,
    activeSetup1h: h1,
    activeSetup15m: snap.timeframes["15M"].trendContext,
    lowerTfDevelopment5m: snap.timeframes["5M"].trendContext,
    alertSnapshot: snap,
    reason: `${stageWord} (${directionWord} development under review) \u2014 4H trend is ${h4}; MSL trend confirmation not redefined.`,
    whyGenerated: `${stageWord} detected on 4H using MSL structural reference with Radar close confirmation \u2014 manual review only.`,
    whatToCheck: [
      "4H structural break reference and trigger close (alert snapshot)",
      "Subsequent HH/HL or LL/LH development on 4H",
      "1H / 15M / 5M context (supporting only)",
      "Location and liquidity (descriptive)",
      "MANUAL REVIEW \u2014 you decide"
    ].join(" ")
  };
}
function detectHtfStructureOpportunities(input) {
  const E = closedEvaluationBarIndex(input.candles4h.length);
  const full = buildMarketStructureSnapshotAtBar({
    candles: [...input.candles4h],
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG
  });
  const observations = full.break.breakObservations;
  const h4Trend = input.structuralSnapshot.timeframes["4H"].trendContext;
  const h4Snap = input.structuralSnapshot.timeframes["4H"];
  const out = [];
  const bullChainId = htfStructureChainId(input.symbol, true);
  const bearChainId = htfStructureChainId(input.symbol, false);
  const bullChainRecords = input.htfChainRecords.filter((r) => recordChainId(r) === bullChainId);
  const bearChainRecords = input.htfChainRecords.filter((r) => recordChainId(r) === bearChainId);
  if (h4Trend !== "BULLISH") {
    const priorTrans = chainHasPriorHtfTransition(bullChainRecords, true);
    if (priorTrans && detectBullishLegForming(input.structuralSnapshot)) {
      const sig = htfLegEventSignature("HTF_STRUCTURE_LEG_FORMING_BULLISH", input.structuralSnapshot);
      out.push(
        buildHtfRecord({
          symbol: input.symbol,
          structuralSnapshot: input.structuralSnapshot,
          patternId: "HTF_STRUCTURE_LEG_FORMING_BULLISH",
          alertLevel: "HTF_STRUCTURE_LEG_FORMING",
          breakEvent: null,
          eventSignature: sig,
          nowUtc: input.nowUtc
        })
      );
    } else {
      const obs = selectCurrentBullishHtfTransitionObservation(
        observations,
        input.candles4h,
        E,
        h4Trend,
        h4Snap
      );
      if (obs && (h4Trend === "NEUTRAL" || h4Trend === "BEARISH")) {
        const breakEvent = toHtfBreakEvent(obs, input.candles4h);
        const sig = htfStructureEventSignature("HTF_STRUCTURE_TRANSITION_BULLISH", breakEvent);
        out.push(
          buildHtfRecord({
            symbol: input.symbol,
            structuralSnapshot: input.structuralSnapshot,
            patternId: "HTF_STRUCTURE_TRANSITION_BULLISH",
            alertLevel: "HTF_STRUCTURE_TRANSITION",
            breakEvent,
            eventSignature: sig,
            nowUtc: input.nowUtc
          })
        );
      }
    }
  }
  if (h4Trend !== "BEARISH") {
    const priorTrans = chainHasPriorHtfTransition(bearChainRecords, false);
    if (priorTrans && detectBearishLegForming(input.structuralSnapshot)) {
      const sig = htfLegEventSignature("HTF_STRUCTURE_LEG_FORMING_BEARISH", input.structuralSnapshot);
      out.push(
        buildHtfRecord({
          symbol: input.symbol,
          structuralSnapshot: input.structuralSnapshot,
          patternId: "HTF_STRUCTURE_LEG_FORMING_BEARISH",
          alertLevel: "HTF_STRUCTURE_LEG_FORMING",
          breakEvent: null,
          eventSignature: sig,
          nowUtc: input.nowUtc
        })
      );
    } else {
      const obs = selectCurrentBearishHtfTransitionObservation(
        observations,
        input.candles4h,
        E,
        h4Trend,
        h4Snap
      );
      if (obs && (h4Trend === "NEUTRAL" || h4Trend === "BULLISH")) {
        const breakEvent = toHtfBreakEvent(obs, input.candles4h);
        const sig = htfStructureEventSignature("HTF_STRUCTURE_TRANSITION_BEARISH", breakEvent);
        out.push(
          buildHtfRecord({
            symbol: input.symbol,
            structuralSnapshot: input.structuralSnapshot,
            patternId: "HTF_STRUCTURE_TRANSITION_BEARISH",
            alertLevel: "HTF_STRUCTURE_TRANSITION",
            breakEvent,
            eventSignature: sig,
            nowUtc: input.nowUtc
          })
        );
      }
    }
  }
  return out;
}
function primaryHtfStructureRecord(records) {
  const htf = records.filter((r) => isHtfStructurePattern(r.patternId));
  if (htf.length === 0) {
    return null;
  }
  return htf.sort(
    (a, b) => (a.alertLevel === "HTF_STRUCTURE_LEG_FORMING" ? 1 : 0) - (b.alertLevel === "HTF_STRUCTURE_LEG_FORMING" ? 1 : 0)
  )[htf.length - 1];
}
function primaryOpportunityForDisplay(candidates) {
  if (candidates.length === 0) {
    return null;
  }
  const htf = primaryHtfStructureRecord(candidates);
  if (htf) {
    return htf;
  }
  return candidates[0] ?? null;
}
var init_opportunity_radar_htf_structure = __esm({
  "src/opportunity-radar/opportunity-radar-htf-structure.ts"() {
    "use strict";
    init_market_structure_snapshot();
    init_opportunity_radar_config();
    init_opportunity_radar_types();
    init_opportunity_radar_lifecycle();
  }
});

// src/opportunity-radar/opportunity-radar-forbidden.ts
function assertNoForbiddenOpportunityTradingFields(payload) {
  for (const token of FORBIDDEN_TOKENS) {
    if (payload.includes(token)) {
      throw new Error(`forbidden opportunity field/token: ${token}`);
    }
  }
}
function assertNoForbiddenOpportunityKeys(obj) {
  const json = JSON.stringify(obj);
  assertNoForbiddenOpportunityTradingFields(json);
}
var FORBIDDEN_TOKENS;
var init_opportunity_radar_forbidden = __esm({
  "src/opportunity-radar/opportunity-radar-forbidden.ts"() {
    "use strict";
    FORBIDDEN_TOKENS = [
      '"ENTRY"',
      '"EXIT"',
      '"STOP_LOSS"',
      '"TAKE_PROFIT"',
      '"LONG"',
      '"SHORT"',
      '"BUY"',
      '"SELL"',
      "entryPrice",
      "stopLoss",
      "takeProfit"
    ];
  }
});

// src/opportunity-radar/opportunity-radar-evaluator.ts
async function fetchOpportunityRadarCandles(provider2, symbol) {
  const out = {};
  for (const tf of ["4H", "1H", "15M", "5M"]) {
    const interval = OPPORTUNITY_RADAR_BINANCE_INTERVAL[tf];
    out[tf] = await provider2.getCandles(
      symbol,
      interval,
      opportunityRadarCandleLimitForTimeframe(tf)
    );
  }
  return out;
}
function evaluateOpportunityCandidatesFromCandles(symbol, byTf, options) {
  const structuralSnapshot = buildStructuralSnapshotFromCandles(byTf, symbol);
  const pullback = detectOpportunitiesForSymbol({
    symbol,
    structuralSnapshot,
    previousMarketContext4h: options?.previousMarketContext4h ?? null,
    nowUtc: options?.nowUtc
  });
  const htf = detectHtfStructureOpportunities({
    symbol,
    structuralSnapshot,
    candles4h: byTf["4H"],
    htfChainRecords: options?.htfChainRecords ?? [],
    nowUtc: options?.nowUtc
  });
  const out = [...pullback ? [pullback] : [], ...htf];
  for (const r of out) {
    assertNoForbiddenOpportunityKeys(r);
  }
  return out;
}
function evaluateOpportunityFromCandles(symbol, byTf, options) {
  return primaryOpportunityForDisplay(
    evaluateOpportunityCandidatesFromCandles(symbol, byTf, options)
  );
}
function pickStoredRecordForOverview(store2, symbol, displayLive) {
  if (displayLive?.chainId) {
    const chainActive = activeRecordForChain(store2.list(), displayLive.chainId);
    if (chainActive) {
      return chainActive;
    }
  }
  for (const r of store2.list()) {
    if (r.symbol === symbol && (r.lifecyclePhase ?? "ACTIVE") === "ACTIVE") {
      return r;
    }
  }
  return null;
}
async function scanOpportunityRadarUniverse(provider2, store2 = createInMemoryOpportunityHistoryStore()) {
  const opportunities = [];
  let skippedDuplicates = 0;
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const byTf = await fetchOpportunityRadarCandles(provider2, symbol);
    const prev = store2.lastForSymbol(symbol);
    const candidates = evaluateOpportunityCandidatesFromCandles(symbol, byTf, {
      previousMarketContext4h: prev?.marketContext4h ?? null,
      htfChainRecords: store2.list().filter((r) => r.symbol === symbol)
    });
    for (const record of candidates) {
      const ingested = ingestOpportunityIfNew(store2, record);
      if (ingested.accepted) {
        opportunities.push(record);
      } else if (ingested.duplicate) {
        skippedDuplicates += 1;
      }
    }
  }
  return {
    opportunities,
    skippedDuplicates,
    scannedSymbols: [...OPPORTUNITY_RADAR_SYMBOLS]
  };
}
var init_opportunity_radar_evaluator = __esm({
  "src/opportunity-radar/opportunity-radar-evaluator.ts"() {
    "use strict";
    init_opportunity_radar_config();
    init_opportunity_radar_structure();
    init_opportunity_radar_detector();
    init_opportunity_radar_htf_structure();
    init_opportunity_radar_lifecycle();
    init_opportunity_radar_store();
    init_opportunity_radar_forbidden();
  }
});

// src/opportunity-radar/opportunity-radar-scan.ts
function ingestOpportunityWithLifecycle(store2, record) {
  const chainId = opportunityChainIdForPattern(record.symbol, record.patternId);
  const active = activeRecordForChain(store2.list(), chainId);
  if (active && isLifecycleSeverityDowngrade(active, record)) {
    return { accepted: false, duplicate: false, downgradeSuppressed: true };
  }
  const seq = nextChainSequence(store2.list(), chainId);
  const withMeta = attachChainMetadata(record, seq);
  const ing = ingestOpportunityIfNew(store2, withMeta);
  if (ing.accepted) {
    store2.markChainExpiredExcept(chainId, withMeta.id);
  }
  return { ...ing, downgradeSuppressed: false };
}
async function scanSymbolOverviewRow(provider2, store2, symbol, scannedAt) {
  let byTf;
  try {
    byTf = await fetchOpportunityRadarCandles(provider2, symbol);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      candles: null,
      skippedDuplicates: 0,
      fetchOk: false,
      row: buildSymbolOverviewRow({
        symbol,
        scanStatus: "DATA_ERROR",
        scanError: msg,
        structuralSnapshot: null,
        liveDetectedRecord: null,
        latestStoredRecord: store2.lastActiveForSymbol(symbol)
      })
    };
  }
  const snap = buildStructuralSnapshotFromCandles(byTf, symbol);
  let skippedDuplicates = 0;
  let displayLive = null;
  try {
    const prev = store2.lastForSymbol(symbol);
    const liveCandidates = evaluateOpportunityCandidatesFromCandles(symbol, byTf, {
      previousMarketContext4h: prev?.alertSnapshot.timeframes["4H"].trendContext ?? null,
      nowUtc: scannedAt,
      htfChainRecords: store2.list().filter((r) => r.symbol === symbol)
    });
    store2.expireRecordsMatching(
      (r) => r.symbol === symbol && shouldExpireOpportunityRecord(r, snap)
    );
    for (const candidate of liveCandidates) {
      const ing = ingestOpportunityWithLifecycle(store2, candidate);
      if (ing.duplicate) {
        skippedDuplicates += 1;
      }
    }
    displayLive = primaryOpportunityForDisplay(liveCandidates);
  } catch {
  }
  const latestStored = pickStoredRecordForOverview(store2, symbol, displayLive);
  return {
    candles: byTf,
    skippedDuplicates,
    fetchOk: true,
    row: buildSymbolOverviewRow({
      symbol,
      scanStatus: "OK",
      structuralSnapshot: snap,
      liveDetectedRecord: displayLive,
      latestStoredRecord: latestStored
    })
  };
}
async function scanOpportunityRadarOverview(provider2, store2, nowUtc) {
  const scannedAt = nowUtc ?? (/* @__PURE__ */ new Date()).toISOString();
  let skippedDuplicates = 0;
  let okCount = 0;
  let errCount = 0;
  const candlesBySymbol = /* @__PURE__ */ new Map();
  const rows = [];
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const result = await scanSymbolOverviewRow(provider2, store2, symbol, scannedAt);
    rows.push(result.row);
    skippedDuplicates += result.skippedDuplicates;
    if (result.fetchOk && result.candles) {
      candlesBySymbol.set(symbol, result.candles);
      okCount += 1;
    } else {
      errCount += 1;
    }
  }
  const dataStatus = errCount === 0 ? `OK \xB7 ${okCount}/${OPPORTUNITY_RADAR_SYMBOLS.length} symbols evaluated` : `Partial \xB7 ${okCount} OK, ${errCount} errors`;
  return {
    overview: {
      lastScanUtc: scannedAt,
      dataStatus,
      rows
    },
    skippedDuplicates,
    candlesBySymbol
  };
}
var init_opportunity_radar_scan = __esm({
  "src/opportunity-radar/opportunity-radar-scan.ts"() {
    "use strict";
    init_opportunity_radar_config();
    init_opportunity_radar_evaluator();
    init_opportunity_radar_htf_structure();
    init_opportunity_radar_structure();
    init_opportunity_radar_lifecycle();
    init_opportunity_radar_mtf_overview();
    init_opportunity_radar_store();
  }
});

// src/opportunity-radar/opportunity-radar-supply-demand-config.ts
var OPPORTUNITY_RADAR_SD_V1;
var init_opportunity_radar_supply_demand_config = __esm({
  "src/opportunity-radar/opportunity-radar-supply-demand-config.ts"() {
    "use strict";
    OPPORTUNITY_RADAR_SD_V1 = {
      minDisplacementAtr: 0.5,
      mitigationRule: "FIRST_CLOSE_TOUCH",
      /** Phase 4 research p95 (~233). Override here; set null to disable EXPIRED. */
      expireUntouchedBars: 233,
      maxVisibleDemandZones: 3,
      maxVisibleSupplyZones: 3,
      /** TF-relative strength uses causal quartiles on same symbol+TF series when enough samples. */
      strengthMinSamplesForTfQuartiles: 12
    };
  }
});

// src/opportunity-radar/opportunity-radar-supply-demand-types.ts
var OPPORTUNITY_RADAR_SD_SCHEMA_VERSION;
var init_opportunity_radar_supply_demand_types = __esm({
  "src/opportunity-radar/opportunity-radar-supply-demand-types.ts"() {
    "use strict";
    OPPORTUNITY_RADAR_SD_SCHEMA_VERSION = "1.0";
  }
});

// src/opportunity-radar/opportunity-radar-supply-demand-lifecycle.ts
function isValidSupplyDemandLifecycleTransition(from, to) {
  if (from === to) {
    return true;
  }
  return SUPPLY_DEMAND_LIFECYCLE_TRANSITIONS[from].includes(to);
}
function advanceSupplyDemandLifecycle(candles, zone) {
  let state = "CREATED";
  let wickTouch = false;
  let closeTouch = false;
  let wickOnlyViolation = false;
  let mitigated = false;
  let firstCloseBar = null;
  const push = (next) => {
    if (isValidSupplyDemandLifecycleTransition(state, next)) {
      state = next;
    }
  };
  push("ACTIVE");
  for (let i = zone.createdAtBar + 1; i < candles.length; i++) {
    const c = candles[i];
    const wickIn = c.low <= zone.zoneUpper && c.high >= zone.zoneLower;
    const closeIn = c.close <= zone.zoneUpper && c.close >= zone.zoneLower;
    if (zone.type === "DEMAND" && c.close < zone.zoneLower) {
      push("BROKEN");
      break;
    }
    if (zone.type === "SUPPLY" && c.close > zone.zoneUpper) {
      push("BROKEN");
      break;
    }
    if (wickIn) {
      wickTouch = true;
      if (!closeIn) {
        wickOnlyViolation = true;
      }
    }
    if (closeIn) {
      closeTouch = true;
      if (firstCloseBar == null) {
        firstCloseBar = i;
        push("TOUCHED");
        if (OPPORTUNITY_RADAR_SD_V1.mitigationRule === "FIRST_CLOSE_TOUCH" && !mitigated) {
          push("MITIGATED");
          mitigated = true;
        }
      }
    }
    const expireBars = OPPORTUNITY_RADAR_SD_V1.expireUntouchedBars;
    if (expireBars != null && !closeTouch && i - zone.createdAtBar >= expireBars && state !== "BROKEN") {
      push("EXPIRED");
      break;
    }
  }
  return {
    lifecycleState: state,
    flags: { wickTouch, closeTouch, wickOnlyViolation }
  };
}
var SUPPLY_DEMAND_LIFECYCLE_TRANSITIONS;
var init_opportunity_radar_supply_demand_lifecycle = __esm({
  "src/opportunity-radar/opportunity-radar-supply-demand-lifecycle.ts"() {
    "use strict";
    init_opportunity_radar_supply_demand_config();
    SUPPLY_DEMAND_LIFECYCLE_TRANSITIONS = {
      CREATED: ["ACTIVE", "BROKEN", "EXPIRED"],
      ACTIVE: ["TOUCHED", "BROKEN", "EXPIRED"],
      TOUCHED: ["MITIGATED", "BROKEN", "EXPIRED"],
      MITIGATED: ["TOUCHED", "BROKEN", "EXPIRED"],
      BROKEN: [],
      EXPIRED: []
    };
  }
});

// src/opportunity-radar/opportunity-radar-supply-demand-detector.ts
function atrAt(candles, bar) {
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const v = atr[bar];
  return v != null && v > 0 && isFinite(v) ? v : null;
}
function supplyDemandIdentityKey(parts) {
  return [
    parts.symbol,
    parts.timeframeId,
    parts.sourceFamily,
    parts.type,
    String(parts.originIndex)
  ].join("|");
}
function supplyDemandStableId(parts) {
  return [
    "OR_SD",
    parts.symbol,
    parts.timeframeId,
    parts.sourceFamily,
    parts.type,
    `origin_${parts.originIndex}`
  ].join("_");
}
function closeToOpenZone(type, candle) {
  const upper = Math.max(candle.open, candle.close);
  const lower = Math.min(candle.open, candle.close);
  if (upper <= lower) {
    const pin = candle.close;
    return { upper: pin + 1e-8, lower: pin - 1e-8 };
  }
  return { upper, lower };
}
function computeSupplyDemandStrengthMetrics(candles, originIndex, extremeIndex, extremePrice, direction, atr) {
  let maxBodyAtr = 0;
  let bodyRatioSum = 0;
  let n = 0;
  let consecutive = 0;
  let maxConsecutive = 0;
  const start = Math.min(originIndex, extremeIndex);
  const end = Math.max(originIndex, extremeIndex);
  for (let i = start; i <= end; i++) {
    const c = candles[i];
    const body = Math.abs(c.close - c.open);
    maxBodyAtr = Math.max(maxBodyAtr, body / atr);
    const range = c.high - c.low;
    bodyRatioSum += range > 0 ? body / range : 0;
    n++;
    const bull = c.close > c.open;
    const bear = c.close < c.open;
    if (direction === "BULLISH" && bull || direction === "BEARISH" && bear) {
      consecutive++;
      maxConsecutive = Math.max(maxConsecutive, consecutive);
    } else {
      consecutive = 0;
    }
  }
  const originClose = candles[originIndex].close;
  const originToExtremeATR = Math.abs(extremePrice - originClose) / atr;
  return {
    displacementATR: originToExtremeATR,
    bodyATR: maxBodyAtr,
    bodyRatio: n ? bodyRatioSum / n : 0,
    consecutiveCandles: maxConsecutive,
    duration: Math.max(1, end - start + 1),
    originToExtremeATR
  };
}
function assignStrengthLevel(displacementATR, history) {
  if (history.length < OPPORTUNITY_RADAR_SD_V1.strengthMinSamplesForTfQuartiles) {
    return { level: levelFromFixedBands(displacementATR), note: "GLOBAL_BANDS_INSUFFICIENT_TF_SAMPLES" };
  }
  const s = [...history].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))];
  const weakMax = q(0.25);
  const moderateMax = q(0.5);
  const strongMax = q(0.75);
  if (displacementATR <= weakMax) {
    return { level: "D1_WEAK", note: null };
  }
  if (displacementATR <= moderateMax) {
    return { level: "D2_MODERATE", note: null };
  }
  if (displacementATR <= strongMax) {
    return { level: "D3_STRONG", note: null };
  }
  return { level: "D4_VERY_STRONG", note: null };
}
function levelFromFixedBands(d) {
  if (d < 0.85) {
    return "D1_WEAK";
  }
  if (d < 1.35) {
    return "D2_MODERATE";
  }
  if (d < 2) {
    return "D3_STRONG";
  }
  return "D4_VERY_STRONG";
}
function bosAtBar(events, E, dir) {
  return events.some((e) => e.eventType === "BOS" && e.direction === dir && e.knownAtBarIndex === E);
}
function lastOppositeIndex(candles, start, type) {
  for (let i = start - 1; i >= 0; i--) {
    const c = candles[i];
    if (type === "DEMAND" && c.close < c.open) {
      return i;
    }
    if (type === "SUPPLY" && c.close > c.open) {
      return i;
    }
  }
  return null;
}
function swingBeforeIndex(swings, idx, type) {
  let best = null;
  for (const s of swings) {
    if (s.type !== type || s.index >= idx) {
      continue;
    }
    if (!best || s.index > best.index) {
      best = s;
    }
  }
  return best;
}
function detectRawAtBar(candles, E) {
  const msl = buildMarketStructureSnapshotAtBar({
    candles,
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG
  });
  const atr = atrAt(candles, E);
  if (atr == null) {
    return [];
  }
  const out = [];
  const swings = msl.confirmedSwings;
  const events = msl.break.classifiedEvents;
  if (swings.length >= 2) {
    const cur = swings[swings.length - 1];
    const prev = swings[swings.length - 2];
    if (cur.index + OPPORTUNITY_RADAR_SWING_CONFIG.rightBars === E) {
      const type = cur.type === "HIGH" ? "DEMAND" : "SUPPLY";
      const dir = type === "DEMAND" ? "UP" : "DOWN";
      const o1 = lastOppositeIndex(candles, cur.index, type);
      if (o1 != null) {
        const metrics = computeSupplyDemandStrengthMetrics(
          candles,
          o1,
          cur.index,
          cur.price,
          type === "DEMAND" ? "BULLISH" : "BEARISH",
          atr
        );
        if (metrics.displacementATR >= OPPORTUNITY_RADAR_SD_V1.minDisplacementAtr) {
          out.push({
            sourceFamily: "IMPULSE_ORIGIN",
            type,
            originIndex: o1,
            createdAtBar: E,
            bosStateAtCreation: bosAtBar(events, E, dir) ? "BOS_CONFIRMED" : "PRE_BOS",
            metrics
          });
        }
      }
    }
  }
  const bosUp = events.find((e) => e.eventType === "BOS" && e.direction === "UP" && e.knownAtBarIndex === E);
  if (bosUp) {
    const low = swingBeforeIndex(swings, bosUp.triggerBarIndex, "LOW");
    if (low) {
      const metrics = computeSupplyDemandStrengthMetrics(
        candles,
        low.index,
        bosUp.triggerBarIndex,
        candles[bosUp.triggerBarIndex].high,
        "BULLISH",
        atr
      );
      if (metrics.displacementATR >= OPPORTUNITY_RADAR_SD_V1.minDisplacementAtr) {
        out.push({
          sourceFamily: "PIVOT_STRUCTURE",
          type: "DEMAND",
          originIndex: low.index,
          createdAtBar: E,
          bosStateAtCreation: "BOS_CONFIRMED",
          metrics
        });
      }
    }
  }
  const bosDown = events.find(
    (e) => e.eventType === "BOS" && e.direction === "DOWN" && e.knownAtBarIndex === E
  );
  if (bosDown) {
    const hi = swingBeforeIndex(swings, bosDown.triggerBarIndex, "HIGH");
    if (hi) {
      const metrics = computeSupplyDemandStrengthMetrics(
        candles,
        hi.index,
        bosDown.triggerBarIndex,
        candles[bosDown.triggerBarIndex].low,
        "BEARISH",
        atr
      );
      if (metrics.displacementATR >= OPPORTUNITY_RADAR_SD_V1.minDisplacementAtr) {
        out.push({
          sourceFamily: "PIVOT_STRUCTURE",
          type: "SUPPLY",
          originIndex: hi.index,
          createdAtBar: E,
          bosStateAtCreation: "BOS_CONFIRMED",
          metrics
        });
      }
    }
  }
  for (const p of msl.structurePairs) {
    if (p.knownAtBarIndex !== E) {
      continue;
    }
    if (p.kind === "LOW" && p.structure === "HL") {
      const pivot = swings.find((s) => s.index === p.fromIndex && s.type === "LOW");
      if (pivot && p.toIndex != null) {
        const metrics = computeSupplyDemandStrengthMetrics(
          candles,
          pivot.index,
          p.toIndex,
          candles[p.toIndex].high,
          "BULLISH",
          atr
        );
        if (metrics.displacementATR >= OPPORTUNITY_RADAR_SD_V1.minDisplacementAtr && !bosAtBar(events, E, "UP")) {
          out.push({
            sourceFamily: "PIVOT_STRUCTURE",
            type: "DEMAND",
            originIndex: pivot.index,
            createdAtBar: E,
            bosStateAtCreation: "PRE_BOS",
            metrics
          });
        }
      }
    }
    if (p.kind === "HIGH" && p.structure === "LH") {
      const pivot = swings.find((s) => s.index === p.fromIndex && s.type === "HIGH");
      if (pivot && p.toIndex != null) {
        const metrics = computeSupplyDemandStrengthMetrics(
          candles,
          pivot.index,
          p.toIndex,
          candles[p.toIndex].low,
          "BEARISH",
          atr
        );
        if (metrics.displacementATR >= OPPORTUNITY_RADAR_SD_V1.minDisplacementAtr && !bosAtBar(events, E, "DOWN")) {
          out.push({
            sourceFamily: "PIVOT_STRUCTURE",
            type: "SUPPLY",
            originIndex: pivot.index,
            createdAtBar: E,
            bosStateAtCreation: "PRE_BOS",
            metrics
          });
        }
      }
    }
  }
  return out;
}
function buildBosTimeline(candles) {
  const all = [];
  for (let E = MIN_EVAL_BAR; E < candles.length; E++) {
    const slice = candles.slice(0, E + 1);
    const msl = buildMarketStructureSnapshotAtBar({
      candles: slice,
      evaluationBarIndex: E,
      swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG
    });
    for (const e of msl.break.classifiedEvents) {
      if (e.eventType === "BOS" && e.knownAtBarIndex === E) {
        all.push(e);
      }
    }
  }
  return all;
}
function resolveBosState(candles, createdAtBar, type, atCreation, bosTimeline) {
  if (atCreation === "BOS_CONFIRMED") {
    return { resolved: "BOS_CONFIRMED", bar: createdAtBar };
  }
  const dir = type === "DEMAND" ? "UP" : "DOWN";
  for (let i = createdAtBar + 1; i < candles.length; i++) {
    if (bosTimeline.some((e) => e.knownAtBarIndex === i && e.direction === dir)) {
      return { resolved: "BOS_CONFIRMED", bar: i };
    }
  }
  return { resolved: "PRE_BOS", bar: null };
}
function detectSupplyDemandCandidates(symbol, timeframeId, candles) {
  if (candles.length <= MIN_EVAL_BAR) {
    return [];
  }
  const evalEnd = closedEvaluationBarIndex(candles.length);
  const closed = candles.slice(0, evalEnd + 1);
  const registry = /* @__PURE__ */ new Map();
  const displacementsByBar = [];
  for (let E = MIN_EVAL_BAR; E <= evalEnd; E++) {
    const slice = closed.slice(0, E + 1);
    for (const raw of detectRawAtBar(slice, E)) {
      const key = supplyDemandIdentityKey({
        symbol,
        timeframeId,
        sourceFamily: raw.sourceFamily,
        type: raw.type,
        originIndex: raw.originIndex
      });
      if (!registry.has(key)) {
        registry.set(key, raw);
      }
      displacementsByBar.push({ bar: E, d: raw.metrics.displacementATR });
    }
  }
  const bosTimeline = buildBosTimeline(closed);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const candidates = [];
  for (const raw of registry.values()) {
    const anchor = closed[raw.originIndex];
    if (!anchor) {
      continue;
    }
    const atr = atrAt(closed, raw.createdAtBar);
    if (atr == null) {
      continue;
    }
    const box = closeToOpenZone(raw.type, anchor);
    if (!box || box.upper <= box.lower) {
      continue;
    }
    const causalHistory = displacementsByBar.filter((x) => x.bar <= raw.createdAtBar).map((x) => x.d);
    const { level, note } = assignStrengthLevel(raw.metrics.displacementATR, causalHistory);
    const strengthTf = assignStrengthLevel(raw.metrics.displacementATR, causalHistory);
    const bos = resolveBosState(
      closed,
      raw.createdAtBar,
      raw.type,
      raw.bosStateAtCreation,
      bosTimeline
    );
    const life = advanceSupplyDemandLifecycle(closed, {
      createdAtBar: raw.createdAtBar,
      type: raw.type,
      zoneUpper: box.upper,
      zoneLower: box.lower
    });
    const stable = supplyDemandStableId({
      symbol,
      timeframeId,
      sourceFamily: raw.sourceFamily,
      type: raw.type,
      originIndex: raw.originIndex
    });
    candidates.push({
      schemaVersion: OPPORTUNITY_RADAR_SD_SCHEMA_VERSION,
      candidateId: stable,
      identityKey: supplyDemandIdentityKey({
        symbol,
        timeframeId,
        sourceFamily: raw.sourceFamily,
        type: raw.type,
        originIndex: raw.originIndex
      }),
      symbol,
      timeframeId,
      sourceFamily: raw.sourceFamily,
      type: raw.type,
      originIndex: raw.originIndex,
      originTimestamp: new Date(anchor.time).toISOString(),
      createdAtBar: raw.createdAtBar,
      zoneUpper: box.upper,
      zoneLower: box.lower,
      zoneWidthATR: (box.upper - box.lower) / atr,
      bosStateAtCreation: raw.bosStateAtCreation,
      bosStateResolved: bos.resolved,
      bosStateResolvedBar: bos.bar,
      strengthMetrics: raw.metrics,
      strengthLevel: level,
      strengthLevelTf: strengthTf.level,
      strengthClassifierNote: note ?? strengthTf.note,
      lifecycleState: life.lifecycleState,
      flags: life.flags,
      crossSourceRelation: "NONE",
      relatedCandidateIds: [],
      createdAtUtc: nowIso,
      updatedAtUtc: nowIso
    });
  }
  markCrossSourceRelations(candidates);
  return candidates;
}
function markCrossSourceRelations(candidates) {
  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const a = candidates[i];
      const b = candidates[j];
      if (a.sourceFamily === b.sourceFamily || a.type !== b.type) {
        continue;
      }
      if (Math.abs(a.originIndex - b.originIndex) > 3) {
        continue;
      }
      const interLow = Math.max(a.zoneLower, b.zoneLower);
      const interHigh = Math.min(a.zoneUpper, b.zoneUpper);
      if (interHigh <= interLow) {
        continue;
      }
      a.crossSourceRelation = "CROSS_SOURCE_RELATED";
      b.crossSourceRelation = "CROSS_SOURCE_RELATED";
      if (!a.relatedCandidateIds.includes(b.candidateId)) {
        a.relatedCandidateIds.push(b.candidateId);
      }
      if (!b.relatedCandidateIds.includes(a.candidateId)) {
        b.relatedCandidateIds.push(a.candidateId);
      }
    }
  }
}
var MIN_EVAL_BAR;
var init_opportunity_radar_supply_demand_detector = __esm({
  "src/opportunity-radar/opportunity-radar-supply-demand-detector.ts"() {
    "use strict";
    init_swing_detector();
    init_market_structure_snapshot();
    init_opportunity_radar_config();
    init_opportunity_radar_supply_demand_config();
    init_opportunity_radar_supply_demand_types();
    init_opportunity_radar_supply_demand_lifecycle();
    MIN_EVAL_BAR = 48;
  }
});

// src/opportunity-radar/opportunity-radar-supply-demand.ts
function buildSupplyDemandCandidatesForTimeframe(symbol, timeframeId, candles) {
  return detectSupplyDemandCandidates(symbol, timeframeId, candles);
}
function buildSupplyDemandCandidatesByTimeframe(symbol, candlesByTf) {
  const out = {};
  for (const tf of ["4H", "1H", "15M", "5M"]) {
    const candles = candlesByTf[tf];
    out[tf] = candles?.length ? detectSupplyDemandCandidates(symbol, tf, candles) : [];
  }
  return out;
}
function selectVisibleSupplyDemandCandidates(candidates, referenceClose) {
  const eligible = candidates.filter(
    (c) => c.lifecycleState !== "BROKEN" && c.lifecycleState !== "EXPIRED"
  );
  const demand = eligible.filter((c) => c.type === "DEMAND");
  const supply = eligible.filter((c) => c.type === "SUPPLY");
  const sortFn = (a, b) => {
    const lp = LIFECYCLE_DISPLAY_PRIORITY[a.lifecycleState] - LIFECYCLE_DISPLAY_PRIORITY[b.lifecycleState];
    if (lp !== 0) {
      return lp;
    }
    const sp = STRENGTH_PRIORITY[a.strengthLevelTf] - STRENGTH_PRIORITY[b.strengthLevelTf];
    if (sp !== 0) {
      return sp;
    }
    if (b.createdAtBar !== a.createdAtBar) {
      return b.createdAtBar - a.createdAtBar;
    }
    if (referenceClose != null) {
      const midA = (a.zoneUpper + a.zoneLower) / 2;
      const midB = (b.zoneUpper + b.zoneLower) / 2;
      return Math.abs(midA - referenceClose) - Math.abs(midB - referenceClose);
    }
    return 0;
  };
  return [
    ...demand.sort(sortFn).slice(0, OPPORTUNITY_RADAR_SD_V1.maxVisibleDemandZones),
    ...supply.sort(sortFn).slice(0, OPPORTUNITY_RADAR_SD_V1.maxVisibleSupplyZones)
  ];
}
var LIFECYCLE_DISPLAY_PRIORITY, STRENGTH_PRIORITY;
var init_opportunity_radar_supply_demand = __esm({
  "src/opportunity-radar/opportunity-radar-supply-demand.ts"() {
    "use strict";
    init_opportunity_radar_supply_demand_config();
    init_opportunity_radar_supply_demand_detector();
    LIFECYCLE_DISPLAY_PRIORITY = {
      ACTIVE: 0,
      TOUCHED: 1,
      MITIGATED: 2,
      CREATED: 3,
      EXPIRED: 4,
      BROKEN: 5
    };
    STRENGTH_PRIORITY = {
      D4_VERY_STRONG: 0,
      D3_STRONG: 1,
      D2_MODERATE: 2,
      D1_WEAK: 3
    };
  }
});

// src/opportunity-radar/opportunity-radar-mtf-overview-types.ts
var init_opportunity_radar_mtf_overview_types = __esm({
  "src/opportunity-radar/opportunity-radar-mtf-overview-types.ts"() {
    "use strict";
  }
});

// src/opportunity-radar/index.ts
var opportunity_radar_exports = {};
__export(opportunity_radar_exports, {
  OPPORTUNITY_LIFECYCLE_SEVERITY_ORDER: () => OPPORTUNITY_LIFECYCLE_SEVERITY_ORDER,
  OPPORTUNITY_RADAR_4H_CANDLE_LIMIT: () => OPPORTUNITY_RADAR_4H_CANDLE_LIMIT,
  OPPORTUNITY_RADAR_BINANCE_INTERVAL: () => OPPORTUNITY_RADAR_BINANCE_INTERVAL,
  OPPORTUNITY_RADAR_CANDLE_LIMIT: () => OPPORTUNITY_RADAR_CANDLE_LIMIT,
  OPPORTUNITY_RADAR_IDB_KEY: () => OPPORTUNITY_RADAR_IDB_KEY,
  OPPORTUNITY_RADAR_IDB_NAME: () => OPPORTUNITY_RADAR_IDB_NAME,
  OPPORTUNITY_RADAR_IDB_STORE: () => OPPORTUNITY_RADAR_IDB_STORE,
  OPPORTUNITY_RADAR_READING_ORDER: () => OPPORTUNITY_RADAR_READING_ORDER,
  OPPORTUNITY_RADAR_SCHEMA_VERSION: () => OPPORTUNITY_RADAR_SCHEMA_VERSION,
  OPPORTUNITY_RADAR_SD_SCHEMA_VERSION: () => OPPORTUNITY_RADAR_SD_SCHEMA_VERSION,
  OPPORTUNITY_RADAR_SD_V1: () => OPPORTUNITY_RADAR_SD_V1,
  OPPORTUNITY_RADAR_SWING_CONFIG: () => OPPORTUNITY_RADAR_SWING_CONFIG,
  OPPORTUNITY_RADAR_SYMBOLS: () => OPPORTUNITY_RADAR_SYMBOLS,
  OPPORTUNITY_RADAR_TIMEFRAMES: () => OPPORTUNITY_RADAR_TIMEFRAMES,
  SUPPLY_DEMAND_LIFECYCLE_TRANSITIONS: () => SUPPLY_DEMAND_LIFECYCLE_TRANSITIONS,
  activeRecordForChain: () => activeRecordForChain,
  advanceSupplyDemandLifecycle: () => advanceSupplyDemandLifecycle,
  applyEmittedFingerprint: () => applyEmittedFingerprint,
  assertNoForbiddenOpportunityKeys: () => assertNoForbiddenOpportunityKeys,
  assertNoForbiddenOpportunityTradingFields: () => assertNoForbiddenOpportunityTradingFields,
  attachChainMetadata: () => attachChainMetadata,
  buildEmptyOverviewModel: () => buildEmptyOverviewModel,
  buildStructuralSnapshotFromCandles: () => buildStructuralSnapshotFromCandles,
  buildSupplyDemandCandidatesByTimeframe: () => buildSupplyDemandCandidatesByTimeframe,
  buildSupplyDemandCandidatesForTimeframe: () => buildSupplyDemandCandidatesForTimeframe,
  buildSymbolOverviewRow: () => buildSymbolOverviewRow,
  buildTimeframeStructureSnapshot: () => buildTimeframeStructureSnapshot,
  chainHasPriorHtfTransition: () => chainHasPriorHtfTransition,
  classifyMtfOverviewContext: () => classifyMtfOverviewContext,
  closeConfirmedBreakObservationsAtE: () => closeConfirmedBreakObservationsAtE,
  closeConfirmsBearishBreak: () => closeConfirmsBearishBreak,
  closeConfirmsBullishBreak: () => closeConfirmsBullishBreak,
  closeToOpenZone: () => closeToOpenZone,
  closedEvaluationBarIndex: () => closedEvaluationBarIndex,
  coinLabelForSymbol: () => coinLabelForSymbol,
  computeSupplyDemandStrengthMetrics: () => computeSupplyDemandStrengthMetrics,
  createInMemoryOpportunityHistoryStore: () => createInMemoryOpportunityHistoryStore,
  describeLocationForSnapshot: () => describeLocationForSnapshot,
  detectBearishLegForming: () => detectBearishLegForming,
  detectBullishLegForming: () => detectBullishLegForming,
  detectDevelopingPullbackOpportunity: () => detectDevelopingPullbackOpportunity,
  detectHtfStructureOpportunities: () => detectHtfStructureOpportunities,
  detectOpportunitiesForSymbol: () => detectOpportunitiesForSymbol,
  detectPullbackWatchOpportunity: () => detectPullbackWatchOpportunity,
  detectSupplyDemandCandidates: () => detectSupplyDemandCandidates,
  evaluateOpportunityCandidatesFromCandles: () => evaluateOpportunityCandidatesFromCandles,
  evaluateOpportunityFromCandles: () => evaluateOpportunityFromCandles,
  fetchOpportunityRadarCandles: () => fetchOpportunityRadarCandles,
  filterOverviewRows: () => filterOverviewRows,
  formatLiquidityOverviewLabel: () => formatLiquidityOverviewLabel,
  formatLocationOverviewLabel: () => formatLocationOverviewLabel,
  formatOpportunityLevelLabel: () => formatOpportunityLevelLabel,
  formatTrendCompact: () => formatTrendCompact,
  htfStructureChainId: () => htfStructureChainId,
  htfStructureEventSignature: () => htfStructureEventSignature,
  ingestOpportunityIfNew: () => ingestOpportunityIfNew,
  ingestOpportunityWithLifecycle: () => ingestOpportunityWithLifecycle,
  isBearishHtfBreakStructurallySuperseded: () => isBearishHtfBreakStructurallySuperseded,
  isBullishHtfBreakStructurallySuperseded: () => isBullishHtfBreakStructurallySuperseded,
  isBullishPattern: () => isBullishPattern,
  isHtfBreakSupersededByLaterOppositeCloseConfirmedBreak: () => isHtfBreakSupersededByLaterOppositeCloseConfirmedBreak,
  isHtfBullishStructurePattern: () => isHtfBullishStructurePattern,
  isHtfStructurePattern: () => isHtfStructurePattern,
  isLifecycleSeverityDowngrade: () => isLifecycleSeverityDowngrade,
  isPullbackPattern: () => isPullbackPattern,
  isValidSupplyDemandLifecycleTransition: () => isValidSupplyDemandLifecycleTransition,
  lifecycleSeverityForRecord: () => lifecycleSeverityForRecord,
  loadOpportunityHistoryFromIdb: () => loadOpportunityHistoryFromIdb,
  longDevelopingPullbackBase: () => longDevelopingPullbackBase,
  longPullbackBase: () => longPullbackBase,
  nextChainSequence: () => nextChainSequence,
  opportunityAlertFingerprint: () => opportunityAlertFingerprint,
  opportunityAlertLevelSeverity: () => opportunityAlertLevelSeverity,
  opportunityChainIdForPattern: () => opportunityChainIdForPattern,
  opportunityRadarCandleLimitForTimeframe: () => opportunityRadarCandleLimitForTimeframe,
  pickHtfStructureEventLabel: () => pickHtfStructureEventLabel,
  pickOverviewEventLabel: () => pickOverviewEventLabel,
  pickStoredRecordForOverview: () => pickStoredRecordForOverview,
  primaryHtfStructureRecord: () => primaryHtfStructureRecord,
  primaryOpportunityForDisplay: () => primaryOpportunityForDisplay,
  rowMatchesFilter: () => rowMatchesFilter,
  saveOpportunityHistoryToIdb: () => saveOpportunityHistoryToIdb,
  scanOpportunityRadarOverview: () => scanOpportunityRadarOverview,
  scanOpportunityRadarUniverse: () => scanOpportunityRadarUniverse,
  scanSymbolOverviewRow: () => scanSymbolOverviewRow,
  selectBearishHtfTransitionObservation: () => selectBearishHtfTransitionObservation,
  selectBullishHtfTransitionObservation: () => selectBullishHtfTransitionObservation,
  selectCurrentBearishHtfTransitionObservation: () => selectCurrentBearishHtfTransitionObservation,
  selectCurrentBullishHtfTransitionObservation: () => selectCurrentBullishHtfTransitionObservation,
  selectVisibleSupplyDemandCandidates: () => selectVisibleSupplyDemandCandidates,
  shortDevelopingPullbackBase: () => shortDevelopingPullbackBase,
  shortPullbackBase: () => shortPullbackBase,
  shouldEmitOpportunityAlert: () => shouldEmitOpportunityAlert,
  shouldExpireHtfStructureRecord: () => shouldExpireHtfStructureRecord,
  shouldExpireOpportunityRecord: () => shouldExpireOpportunityRecord,
  summarizeLiquidityForSnapshot: () => summarizeLiquidityForSnapshot,
  supplyDemandIdentityKey: () => supplyDemandIdentityKey,
  supplyDemandStableId: () => supplyDemandStableId,
  toHtfBreakEvent: () => toHtfBreakEvent
});
var init_opportunity_radar = __esm({
  "src/opportunity-radar/index.ts"() {
    "use strict";
    init_opportunity_radar_types();
    init_opportunity_radar_config();
    init_opportunity_radar_forbidden();
    init_opportunity_radar_structure();
    init_opportunity_radar_location();
    init_opportunity_radar_liquidity();
    init_opportunity_radar_detector();
    init_opportunity_radar_deduplication();
    init_opportunity_radar_store();
    init_opportunity_radar_idb();
    init_opportunity_radar_evaluator();
    init_opportunity_radar_mtf_overview_types();
    init_opportunity_radar_mtf_overview();
    init_opportunity_radar_lifecycle();
    init_opportunity_radar_scan();
    init_opportunity_radar_htf_structure();
    init_opportunity_radar_supply_demand_types();
    init_opportunity_radar_supply_demand_config();
    init_opportunity_radar_supply_demand();
    init_opportunity_radar_supply_demand_detector();
    init_opportunity_radar_supply_demand_lifecycle();
  }
});

// src/providers/binance-ohlcv.ts
var BINANCE_FUTURES_KLINES_URL = "https://fapi.binance.com/fapi/v1/klines";
var BINANCE_FUTURES_TICKER_PRICE_URL = "https://fapi.binance.com/fapi/v1/ticker/price";
var BINANCE_FUTURES_INTERVALS = /* @__PURE__ */ new Set([
  "1m",
  "3m",
  "5m",
  "15m",
  "30m",
  "1h",
  "2h",
  "4h",
  "6h",
  "8h",
  "12h",
  "1d",
  "3d",
  "1w",
  "1M"
]);
var MIN_LIMIT = 1;
var MAX_LIMIT = 1e3;
function validateOhlcvRequest(symbol, interval, limit) {
  const sym = String(symbol ?? "").trim().toUpperCase();
  if (!sym) {
    throw new Error("symbol must not be empty");
  }
  if (!/^[A-Z0-9]{2,20}$/.test(sym)) {
    throw new Error(`invalid symbol: ${symbol}`);
  }
  const intv = String(interval ?? "").trim();
  if (!BINANCE_FUTURES_INTERVALS.has(intv)) {
    throw new Error(`invalid interval: ${interval}`);
  }
  const lim = Math.floor(Number(limit));
  if (!Number.isFinite(lim) || lim < MIN_LIMIT || lim > MAX_LIMIT) {
    throw new Error(`limit must be between ${MIN_LIMIT} and ${MAX_LIMIT}`);
  }
  return { symbol: sym, interval: intv, limit: lim };
}
function parseNumber(value, field) {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) {
    throw new Error(`invalid numeric field: ${field}`);
  }
  return n;
}
function parseBinanceKlineRow(row) {
  if (!Array.isArray(row) || row.length < 7) {
    throw new Error("malformed kline row");
  }
  const openTime = parseNumber(row[0], "openTime");
  const open = parseNumber(row[1], "open");
  const high = parseNumber(row[2], "high");
  const low = parseNumber(row[3], "low");
  const close = parseNumber(row[4], "close");
  const volume = parseNumber(row[5], "volume");
  const closeTime = parseNumber(row[6], "closeTime");
  return {
    closeTime,
    candle: {
      time: openTime,
      open,
      high,
      low,
      close,
      volume
    }
  };
}
function mapBinanceKlinesResponse(data) {
  if (!Array.isArray(data)) {
    if (data && typeof data === "object" && "code" in data && "msg" in data) {
      const err = data;
      throw new Error(`Binance API error ${err.code}: ${err.msg}`);
    }
    throw new Error("expected klines array response");
  }
  if (data.length === 0) {
    throw new Error("empty klines response");
  }
  return data.map((row) => parseBinanceKlineRow(row));
}
function filterClosedKlines(rows, nowMs = Date.now()) {
  const closed = rows.filter((r) => r.closeTime <= nowMs);
  if (closed.length === 0) {
    throw new Error("no closed candles after filtering open kline");
  }
  return normalizeCandleOrder(closed.map((r) => r.candle));
}
function normalizeCandleOrder(candles) {
  const sorted = [...candles].sort((a, b) => a.time - b.time);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].time < sorted[i - 1].time) {
      throw new Error("candle ordering could not be normalized");
    }
  }
  return sorted;
}
function parseBinanceTickerPriceResponse(data) {
  if (!data || typeof data !== "object" || !("price" in data)) {
    throw new Error("expected ticker price response");
  }
  const price = parseNumber(data.price, "price");
  if (price <= 0) {
    throw new Error("invalid ticker price");
  }
  return price;
}
function buildBinanceFuturesTickerPriceUrl(symbol) {
  const v = validateOhlcvRequest(symbol, "1h", 1);
  const params = new URLSearchParams({ symbol: v.symbol });
  return `${BINANCE_FUTURES_TICKER_PRICE_URL}?${params.toString()}`;
}
async function fetchBinanceFuturesTickerPrice(symbol, options) {
  const fetchFn = options?.fetchFn ?? globalThis.fetch;
  if (!fetchFn) {
    throw new Error("fetch is not available");
  }
  const url = buildBinanceFuturesTickerPriceUrl(symbol);
  const res = await fetchFn(url);
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      if (body && typeof body === "object" && "msg" in body) {
        detail = String(body.msg);
      }
    } catch {
    }
    throw new Error(`HTTP ${res.status}: ${detail}`);
  }
  const json = await res.json();
  return parseBinanceTickerPriceResponse(json);
}
function buildBinanceFuturesKlinesUrl(symbol, interval, limit) {
  const v = validateOhlcvRequest(symbol, interval, limit);
  const params = new URLSearchParams({
    symbol: v.symbol,
    interval: v.interval,
    limit: String(v.limit)
  });
  return `${BINANCE_FUTURES_KLINES_URL}?${params.toString()}`;
}
async function fetchBinanceFuturesKlines(symbol, interval, limit, options) {
  const v = validateOhlcvRequest(symbol, interval, limit);
  const fetchFn = options?.fetchFn ?? globalThis.fetch;
  if (!fetchFn) {
    throw new Error("fetch is not available");
  }
  const url = buildBinanceFuturesKlinesUrl(v.symbol, v.interval, v.limit);
  const res = await fetchFn(url);
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      if (body && typeof body === "object" && "msg" in body) {
        detail = String(body.msg);
      }
    } catch {
    }
    throw new Error(`HTTP ${res.status}: ${detail}`);
  }
  const json = await res.json();
  const parsed = mapBinanceKlinesResponse(json);
  return filterClosedKlines(parsed, options?.nowMs ?? Date.now());
}
var BinanceFuturesOhlcvProvider = class {
  constructor(fetchFn = globalThis.fetch.bind(globalThis)) {
    this.fetchFn = fetchFn;
  }
  getCandles(symbol, interval, limit) {
    return fetchBinanceFuturesKlines(symbol, interval, limit, {
      fetchFn: this.fetchFn
    });
  }
  getTickerPrice(symbol) {
    return fetchBinanceFuturesTickerPrice(symbol, { fetchFn: this.fetchFn });
  }
};

// src/browser/opportunity-radar-app.ts
init_opportunity_radar_store();
init_opportunity_radar_idb();
init_opportunity_radar_structure();
init_opportunity_radar_mtf_overview();
init_opportunity_radar_scan();

// src/opportunity-radar/opportunity-radar-long-review-snapshot.ts
init_opportunity_radar_structure();
function has4hLongContext(snap) {
  return snap.timeframes["4H"].longContext != null;
}
function resolveLongReviewStructuralSnapshot(input) {
  const candidates = [];
  if (input.current) {
    candidates.push({ snap: input.current, source: "CURRENT" });
  }
  if (input.row) {
    candidates.push({ snap: input.row, source: "ROW" });
  }
  if (input.candlesByTf) {
    candidates.push({
      snap: buildStructuralSnapshotFromCandles(input.candlesByTf, input.symbol),
      source: "REBUILT"
    });
  }
  for (const c of candidates) {
    if (has4hLongContext(c.snap)) {
      return {
        snapshot: c.snap,
        source: c.source,
        longContextUnavailable: false
      };
    }
  }
  for (const c of candidates) {
    return {
      snapshot: c.snap,
      source: c.source,
      longContextUnavailable: true
    };
  }
  if (input.alert) {
    return {
      snapshot: input.alert,
      source: "ALERT_FALLBACK",
      longContextUnavailable: !has4hLongContext(input.alert)
    };
  }
  throw new Error("resolveLongReviewStructuralSnapshot: no snapshot available");
}

// src/browser/opportunity-radar-page.ts
init_opportunity_radar_mtf_overview();

// src/market-overview/market-overview-types.ts
var MARKET_OVERVIEW_SCHEMA_VERSION = "1.0";
var MARKET_DIRECTION_FLAT_EPSILON_PCT = 0.15;

// src/market-overview/market-overview-direction.ts
function directionFromPercentChange(changePct, epsilon = MARKET_DIRECTION_FLAT_EPSILON_PCT) {
  if (changePct === null || changePct === void 0 || Number.isNaN(changePct)) {
    return "UNKNOWN";
  }
  if (changePct > epsilon) {
    return "UP";
  }
  if (changePct < -epsilon) {
    return "DOWN";
  }
  return "FLAT";
}
function marketSizeLabelFromChange(changePct) {
  const dir = directionFromPercentChange(changePct);
  if (dir === "UP") {
    return "EXPANDING";
  }
  if (dir === "DOWN") {
    return "CONTRACTING";
  }
  if (dir === "FLAT") {
    return "FLAT";
  }
  return "UNKNOWN";
}
function altcoinBreadthFromDirections(total2Dir, total3Dir, othersDir) {
  const dirs = [total2Dir, total3Dir, othersDir].filter((d) => d !== "UNKNOWN");
  if (dirs.length === 0) {
    return "UNKNOWN";
  }
  const up = dirs.filter((d) => d === "UP").length;
  const down = dirs.filter((d) => d === "DOWN").length;
  if (up > 0 && down > 0) {
    return "MIXED";
  }
  if (up >= 2 || up === 1 && dirs.length === 1) {
    return "EXPANDING";
  }
  if (down >= 2 || down === 1 && dirs.length === 1) {
    return "CONTRACTING";
  }
  if (dirs.every((d) => d === "FLAT")) {
    return "MIXED";
  }
  return "MIXED";
}
function formatDirectionArrow(arrow) {
  switch (arrow) {
    case "UP":
      return "\u2191";
    case "DOWN":
      return "\u2193";
    case "FLAT":
      return "\u2192";
    default:
      return "\u2014";
  }
}
function directionCssClass(arrow) {
  switch (arrow) {
    case "UP":
      return "or-mkt-dir-up";
    case "DOWN":
      return "or-mkt-dir-down";
    case "FLAT":
      return "or-mkt-dir-flat";
    default:
      return "or-mkt-dir-unknown";
  }
}

// src/market-overview/market-overview-context.ts
function metricById(metrics, id) {
  return metrics.find((m) => m.id === id);
}
function buildMarketContextSummary(bundle) {
  const total = metricById(bundle.metrics, "total");
  const btcD = metricById(bundle.metrics, "btc_d");
  const usdtD = metricById(bundle.metrics, "usdt_d");
  const total2 = metricById(bundle.metrics, "total2");
  const total3 = metricById(bundle.metrics, "total3");
  const othersD = metricById(bundle.metrics, "others_d");
  const stables = bundle.stablecoinSupply;
  const marketSize = marketSizeLabelFromChange(total?.change24hPct ?? null);
  const btcArrow = directionFromPercentChange(btcD?.change24hPct ?? null);
  const stableSize = marketSizeLabelFromChange(stables.change24hPct ?? null);
  const usdtArrow = directionFromPercentChange(usdtD?.change24hPct ?? null);
  let riskPreferenceNote = "Stablecoin share context unavailable.";
  if (usdtArrow === "UP") {
    riskPreferenceNote = "USDT.D rising \u2014 higher stablecoin share; potentially more defensive positioning (observational, not confirmed outflows).";
  } else if (usdtArrow === "DOWN") {
    riskPreferenceNote = "USDT.D falling \u2014 lower stablecoin share; risk-appetite context may be improving (observational).";
  } else if (usdtArrow === "FLAT") {
    riskPreferenceNote = "USDT.D stable \u2014 mixed risk-preference context.";
  }
  const altcoinBreadth = altcoinBreadthFromDirections(
    directionFromPercentChange(total2?.change24hPct ?? null),
    directionFromPercentChange(total3?.change24hPct ?? null),
    directionFromPercentChange(othersD?.change24hPct ?? null)
  );
  const stale = bundle.metrics.some((m) => m.stale) || stables.stale || bundle.partialFailure;
  return {
    marketSize,
    marketSizeNote: marketSize === "EXPANDING" ? "Total market cap expanding vs prior observation." : marketSize === "CONTRACTING" ? "Total market cap contracting vs prior observation." : marketSize === "FLAT" ? "Total market cap roughly unchanged (within neutral band)." : "Total market cap direction unavailable.",
    riskPreferenceNote,
    btcDominanceArrow: btcArrow,
    btcDominanceNote: "BTC.D is a relative share of market cap \u2014 not direct proof of flows into or out of Bitcoin.",
    stablecoinSupply: stableSize,
    stablecoinSupplyNote: stableSize === "EXPANDING" ? "Stablecoin circulating supply is expanding." : stableSize === "CONTRACTING" ? "Stablecoin circulating supply is contracting." : stableSize === "FLAT" ? "Stablecoin supply roughly unchanged." : "Stablecoin supply trend unavailable.",
    altcoinBreadth,
    altcoinBreadthNote: altcoinBreadth === "EXPANDING" ? "Broader altcoin cap metrics mostly rising (approximate universe)." : altcoinBreadth === "CONTRACTING" ? "Broader altcoin cap metrics mostly falling (approximate universe)." : altcoinBreadth === "MIXED" ? "Altcoin metrics mixed \u2014 participation not uniform." : "Altcoin breadth unavailable.",
    asOfUtc: total?.asOfUtc ?? stables.asOfUtc,
    stale
  };
}

// src/market-overview/market-overview-derived.ts
function parseCoinGeckoGlobal(json) {
  const root = json;
  const data = root.data;
  if (!data?.total_market_cap?.usd) {
    throw new Error("CoinGecko global: missing total_market_cap.usd");
  }
  const updatedSec = data.updated_at;
  const updatedAtUtc = typeof updatedSec === "number" ? new Date(updatedSec * 1e3).toISOString() : (/* @__PURE__ */ new Date()).toISOString();
  return {
    totalUsd: data.total_market_cap.usd,
    totalChange24hPct: typeof data.market_cap_change_percentage_24h_usd === "number" ? data.market_cap_change_percentage_24h_usd : null,
    btcDominancePct: data.market_cap_percentage?.btc ?? 0,
    ethDominancePct: data.market_cap_percentage?.eth ?? 0,
    usdtDominancePct: data.market_cap_percentage?.usdt ?? 0,
    updatedAtUtc
  };
}
function buildDerivedCapMetrics(global, fetchedAtUtc, change7dLookup) {
  const btcUsd = global.totalUsd * global.btcDominancePct / 100;
  const ethUsd = global.totalUsd * global.ethDominancePct / 100;
  const total2Usd = Math.max(0, global.totalUsd - btcUsd);
  const total3Usd = Math.max(0, global.totalUsd - btcUsd - ethUsd);
  const othersDPct = Math.max(
    0,
    100 - global.btcDominancePct - global.ethDominancePct
  );
  const base = {
    fetchedAtUtc,
    stale: false,
    asOfUtc: global.updatedAtUtc
  };
  return [
    {
      id: "btc_d",
      label: "BTC.D",
      tvEquivalentNote: "\u2248 CRYPTOCAP:BTC.D (CoinGecko global, approximate)",
      sourceKind: "coingecko_global",
      sourceLabel: "CoinGecko",
      value: global.btcDominancePct,
      unit: "percent",
      change24hPct: null,
      change7dPct: change7dLookup("btc_d", global.btcDominancePct),
      ...base
    },
    {
      id: "usdt_d",
      label: "USDT.D",
      tvEquivalentNote: "\u2248 CRYPTOCAP:USDT.D (approximate denominator)",
      sourceKind: "coingecko_global",
      sourceLabel: "CoinGecko",
      value: global.usdtDominancePct,
      unit: "percent",
      change24hPct: null,
      change7dPct: change7dLookup("usdt_d", global.usdtDominancePct),
      ...base
    },
    {
      id: "others_d",
      label: "OTHERS.D",
      tvEquivalentNote: "\u2248 CRYPTOCAP:OTHERS.D (derived, not top-125 parity)",
      sourceKind: "coingecko_derived",
      sourceLabel: "Derived",
      value: othersDPct,
      unit: "percent",
      change24hPct: null,
      change7dPct: change7dLookup("others_d", othersDPct),
      ...base
    },
    {
      id: "total",
      label: "TOTAL",
      tvEquivalentNote: "\u2248 CRYPTOCAP:TOTAL (full CG universe, not TV top-125)",
      sourceKind: "coingecko_global",
      sourceLabel: "CoinGecko",
      value: global.totalUsd,
      unit: "usd",
      change24hPct: global.totalChange24hPct,
      change7dPct: change7dLookup("total", global.totalUsd),
      ...base
    },
    {
      id: "total2",
      label: "TOTAL2",
      tvEquivalentNote: "\u2248 CRYPTOCAP:TOTAL2 (total ex BTC, derived)",
      sourceKind: "coingecko_derived",
      sourceLabel: "Derived",
      value: total2Usd,
      unit: "usd",
      change24hPct: null,
      change7dPct: change7dLookup("total2", total2Usd),
      ...base
    },
    {
      id: "total3",
      label: "TOTAL3",
      tvEquivalentNote: "\u2248 CRYPTOCAP:TOTAL3 (total ex BTC & ETH, derived)",
      sourceKind: "coingecko_derived",
      sourceLabel: "Derived",
      value: total3Usd,
      unit: "usd",
      change24hPct: null,
      change7dPct: change7dLookup("total3", total3Usd),
      ...base
    }
  ];
}

// src/market-overview/market-overview-idb.ts
var MARKET_OVERVIEW_IDB_NAME = "market-overview-db";
var MARKET_OVERVIEW_IDB_STORE = "series";
var MARKET_OVERVIEW_CACHE_KEY = "market-overview-cache-v1";
var MARKET_OVERVIEW_STALE_MS = 15 * 60 * 1e3;
var idbOpenPromise2 = null;
function openMarketOverviewIdb() {
  if (idbOpenPromise2) {
    return idbOpenPromise2;
  }
  idbOpenPromise2 = new Promise((resolve, reject) => {
    if (typeof globalThis.indexedDB === "undefined") {
      reject(new Error("IndexedDB not available"));
      return;
    }
    const req = indexedDB.open(MARKET_OVERVIEW_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(MARKET_OVERVIEW_IDB_STORE)) {
        req.result.createObjectStore(MARKET_OVERVIEW_IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return idbOpenPromise2;
}
async function loadMarketOverviewCache() {
  try {
    const db = await openMarketOverviewIdb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(MARKET_OVERVIEW_IDB_STORE, "readonly");
      const req = tx.objectStore(MARKET_OVERVIEW_IDB_STORE).get(MARKET_OVERVIEW_CACHE_KEY);
      req.onsuccess = () => {
        const val = req.result;
        resolve(val && typeof val === "object" ? val : null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}
async function saveMarketOverviewCache(record) {
  const db = await openMarketOverviewIdb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(MARKET_OVERVIEW_IDB_STORE, "readwrite");
    tx.objectStore(MARKET_OVERVIEW_IDB_STORE).put(record, MARKET_OVERVIEW_CACHE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
function appendDailyPoint(history, date, value, maxPoints = 400) {
  const next = history.filter((p) => p.date !== date);
  next.push({ date, value });
  next.sort((a, b) => a.date.localeCompare(b.date));
  if (next.length > maxPoints) {
    return next.slice(next.length - maxPoints);
  }
  return next;
}
function percentChangeOverDays(history, currentValue, days) {
  if (history.length === 0) {
    return null;
  }
  const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));
  const idx = sorted.length - 1 - days;
  if (idx < 0) {
    return null;
  }
  const prior = sorted[idx].value;
  if (prior === 0) {
    return null;
  }
  return (currentValue - prior) / prior * 100;
}
function isCacheStale(fetchedAtUtc, nowMs = Date.now()) {
  const t = Date.parse(fetchedAtUtc);
  if (Number.isNaN(t)) {
    return true;
  }
  return nowMs - t > MARKET_OVERVIEW_STALE_MS;
}

// src/market-overview/market-overview-forbidden.ts
var FORBIDDEN_SCORE_TOKENS = [
  "marketScore",
  "bullishScore",
  "riskScore",
  "confidence",
  "probability",
  "LONG",
  "SHORT",
  "ENTRY",
  "STOP_LOSS",
  "TAKE_PROFIT"
];
function assertNoMarketContextTradingOrScoring(obj) {
  const json = JSON.stringify(obj).toUpperCase();
  for (const token of FORBIDDEN_SCORE_TOKENS) {
    if (json.includes(token.toUpperCase())) {
      throw new Error(`forbidden market context token: ${token}`);
    }
  }
}

// src/market-overview/market-overview-fetch.ts
var DEFAULT_COINGECKO_API_BASE = "https://api.coingecko.com/api/v3";
var DEFILLAMA_STABLECOIN_CHARTS_URL = "https://stablecoins.llama.fi/stablecoincharts/all";
function todayUtcDate(nowMs) {
  return new Date(nowMs).toISOString().slice(0, 10);
}
function buildChange7dLookup(history, currentById) {
  return (id, current) => {
    const pts = history[id];
    if (!pts?.length) {
      return null;
    }
    return percentChangeOverDays(pts, current, 7);
  };
}
function parseDefiLlamaStablecoins(json) {
  const arr = json;
  if (!Array.isArray(arr) || arr.length === 0) {
    throw new Error("DefiLlama stablecoins: empty series");
  }
  const series = [];
  for (const row of arr) {
    const pegged = row.totalCirculating?.peggedUSD;
    if (typeof pegged !== "number" || !row.date) {
      continue;
    }
    const date = row.date.length > 10 ? new Date(Number(row.date) * 1e3).toISOString().slice(0, 10) : row.date;
    series.push({ date, value: pegged });
  }
  if (series.length === 0) {
    throw new Error("DefiLlama stablecoins: no peggedUSD points");
  }
  series.sort((a, b) => a.date.localeCompare(b.date));
  const latest = series[series.length - 1];
  return { latestUsd: latest.value, series };
}
async function fetchMarketOverviewBundle(options) {
  const fetchFn = options?.fetchFn ?? globalThis.fetch;
  if (!fetchFn) {
    throw new Error("fetch is not available");
  }
  const nowMs = options?.nowMs ?? Date.now();
  const fetchedAtUtc = new Date(nowMs).toISOString();
  if (!options?.forceRefresh) {
    const cached = await loadMarketOverviewCache();
    if (cached?.bundleJson) {
      try {
        const bundle2 = JSON.parse(cached.bundleJson);
        bundle2.metrics = bundle2.metrics.map((m) => ({
          ...m,
          stale: isCacheStale(cached.fetchedAtUtc, nowMs)
        }));
        bundle2.stablecoinSupply = {
          ...bundle2.stablecoinSupply,
          stale: isCacheStale(cached.fetchedAtUtc, nowMs)
        };
        assertNoMarketContextTradingOrScoring(bundle2);
        return bundle2;
      } catch {
      }
    }
  }
  let partialFailure = false;
  const history = (await loadMarketOverviewCache())?.historyByMetric ?? {};
  let capMetrics = [];
  try {
    const cgBase = options?.coingeckoBase ?? DEFAULT_COINGECKO_API_BASE;
    const res = await fetchFn(`${cgBase}/global`);
    if (!res.ok) {
      throw new Error(`CoinGecko HTTP ${res.status}`);
    }
    const global = parseCoinGeckoGlobal(await res.json());
    const date = todayUtcDate(nowMs);
    history.btc_d = appendDailyPoint(history.btc_d ?? [], date, global.btcDominancePct);
    history.usdt_d = appendDailyPoint(history.usdt_d ?? [], date, global.usdtDominancePct);
    history.total = appendDailyPoint(history.total ?? [], date, global.totalUsd);
    const btcUsd = global.totalUsd * global.btcDominancePct / 100;
    const ethUsd = global.totalUsd * global.ethDominancePct / 100;
    history.total2 = appendDailyPoint(history.total2 ?? [], date, global.totalUsd - btcUsd);
    history.total3 = appendDailyPoint(
      history.total3 ?? [],
      date,
      global.totalUsd - btcUsd - ethUsd
    );
    const othersDPct = Math.max(0, 100 - global.btcDominancePct - global.ethDominancePct);
    history.others_d = appendDailyPoint(history.others_d ?? [], date, othersDPct);
    const lookup = buildChange7dLookup(history, {});
    capMetrics = buildDerivedCapMetrics(global, fetchedAtUtc, lookup);
    for (const m of capMetrics) {
      m.change7dPct = lookup(m.id, m.value);
      const hist = history[m.id];
      if (hist && hist.length >= 2) {
        const prior = hist[hist.length - 2].value;
        if (prior !== 0) {
          m.change24hPct = (m.value - prior) / prior * 100;
        }
      }
    }
  } catch (e) {
    partialFailure = true;
    capMetrics = [];
  }
  let stablecoinSupply = {
    id: "stablecoin_supply",
    label: "Stablecoin supply",
    sourceKind: "defillama_stablecoins",
    sourceLabel: "DefiLlama",
    value: 0,
    unit: "usd",
    change24hPct: null,
    change7dPct: null,
    asOfUtc: fetchedAtUtc,
    fetchedAtUtc,
    stale: false,
    error: "unavailable"
  };
  try {
    const res = await fetchFn(DEFILLAMA_STABLECOIN_CHARTS_URL);
    if (!res.ok) {
      throw new Error(`DefiLlama HTTP ${res.status}`);
    }
    const { latestUsd, series } = parseDefiLlamaStablecoins(await res.json());
    history.stablecoin_supply = series.slice(-400);
    const change7d = percentChangeOverDays(history.stablecoin_supply, latestUsd, 7);
    const prior = history.stablecoin_supply.length >= 2 ? history.stablecoin_supply[history.stablecoin_supply.length - 2].value : null;
    const change24h = prior && prior !== 0 ? (latestUsd - prior) / prior * 100 : null;
    stablecoinSupply = {
      id: "stablecoin_supply",
      label: "Stablecoin supply",
      sourceKind: "defillama_stablecoins",
      sourceLabel: "DefiLlama",
      value: latestUsd,
      unit: "usd",
      change24hPct: change24h,
      change7dPct: change7d,
      asOfUtc: series[series.length - 1].date,
      fetchedAtUtc,
      stale: false
    };
  } catch (e) {
    partialFailure = true;
    stablecoinSupply.error = e instanceof Error ? e.message : String(e);
  }
  if (capMetrics.length === 0 && stablecoinSupply.error) {
    throw new Error("Market Overview unavailable \u2014 all providers failed");
  }
  const bundle = {
    schemaVersion: MARKET_OVERVIEW_SCHEMA_VERSION,
    metrics: capMetrics,
    stablecoinSupply,
    partialFailure
  };
  assertNoMarketContextTradingOrScoring(bundle);
  await saveMarketOverviewCache({
    fetchedAtUtc,
    bundleJson: JSON.stringify(bundle),
    historyByMetric: history
  }).catch(() => {
  });
  return bundle;
}

// src/opportunity-radar/opportunity-radar-display-format.ts
function pad2(n) {
  return String(n).padStart(2, "0");
}
function formatOpportunityDateLocal(timeMs) {
  const d = new Date(timeMs);
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${pad2(d.getFullYear() % 100)}`;
}
function formatOpportunityTimeLocal(timeMs) {
  const d = new Date(timeMs);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function formatOpportunityDateTimeLocal(timeMs) {
  return `${formatOpportunityDateLocal(timeMs)} ${formatOpportunityTimeLocal(timeMs)}`;
}
function formatOpportunityDisplayFromUtcIso(isoUtc, withTime = true) {
  if (!isoUtc?.trim()) {
    return "\u2014";
  }
  const ms = Date.parse(isoUtc);
  if (!Number.isFinite(ms)) {
    return isoUtc;
  }
  return withTime ? formatOpportunityDateTimeLocal(ms) : formatOpportunityDateLocal(ms);
}

// src/browser/market-overview-page.ts
function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function formatUsd(n) {
  if (n >= 1e12) {
    return `$${(n / 1e12).toFixed(2)}T`;
  }
  if (n >= 1e9) {
    return `$${(n / 1e9).toFixed(2)}B`;
  }
  return `$${n.toLocaleString(void 0, { maximumFractionDigits: 0 })}`;
}
function formatMetricValue(m) {
  if (m.unit === "percent") {
    return `${m.value.toFixed(2)}%`;
  }
  return formatUsd(m.value);
}
function formatPctSigned(pct) {
  return `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`;
}
function formatChangeCompact(m) {
  const h24 = m.change24hPct;
  const d7 = m.change7dPct;
  if (h24 !== null && d7 !== null) {
    return `24h ${formatPctSigned(h24)} \xB7 7d ${formatPctSigned(d7)}`;
  }
  if (h24 !== null) {
    return formatPctSigned(h24);
  }
  if (d7 !== null) {
    return `7d ${formatPctSigned(d7)}`;
  }
  return "\u2014";
}
function formatSourceCompact(m) {
  const staleHtml = m.stale ? ` <span class="or-mkt-source-sep">\xB7</span> <span class="or-mkt-stale">stale</span>` : "";
  return `${escapeHtml(m.sourceLabel)}${staleHtml}`;
}
function renderMetricTableRows(metrics) {
  return metrics.map((m) => {
    const err = m.error ? `<span class="or-mkt-err">${escapeHtml(m.error)}</span>` : "";
    const titleAttr = escapeHtml(formatOpportunityDisplayFromUtcIso(m.asOfUtc));
    return `<tr>
    <td class="or-mkt-td-metric">
      <button type="button" class="or-mkt-row-btn" data-or-mkt-metric="${escapeHtml(m.id)}" title="As of ${titleAttr}" aria-label="${escapeHtml(m.label)} historical chart">
        <span class="or-mkt-metric-name">${escapeHtml(m.label)}</span>
      </button>
      ${err}
    </td>
    <td class="or-mkt-td-value">${escapeHtml(formatMetricValue(m))}</td>
    <td class="or-mkt-td-change">${escapeHtml(formatChangeCompact(m))}</td>
    <td class="or-mkt-td-source">${formatSourceCompact(m)}</td>
  </tr>`;
  }).join("");
}
function renderMarketOverviewUnavailable(message) {
  return `<section class="or-mkt-section" aria-label="Market Overview">
    <h2 class="or-mkt-heading">Market Overview</h2>
    <p class="or-mkt-unavail">${escapeHtml(message)}</p>
    <p class="or-muted">Nine-symbol Radar continues independently.</p>
  </section>`;
}
function renderMarketOverviewSection(bundle) {
  const order = [
    "btc_d",
    "usdt_d",
    "others_d",
    "total",
    "total2",
    "total3"
  ];
  const byId = new Map(bundle.metrics.map((m) => [m.id, m]));
  const rowCaps = order.map((id) => byId.get(id)).filter(Boolean);
  const st = bundle.stablecoinSupply;
  const tableRows = renderMetricTableRows([...rowCaps, st]);
  const partial = bundle.partialFailure ? `<p class="or-mkt-partial">Partial data \u2014 some providers failed.</p>` : "";
  return `<section class="or-mkt-section" aria-label="Market Overview">
    <h2 class="or-mkt-heading">Market Overview</h2>
    ${partial}
    <div class="or-mkt-table-wrap">
      <table class="or-mkt-table" aria-label="Market cap and dominance metrics">
        <thead>
          <tr>
            <th scope="col" class="or-mkt-th-metric">Metric</th>
            <th scope="col" class="or-mkt-th-value">Value</th>
            <th scope="col" class="or-mkt-th-change">Change</th>
            <th scope="col" class="or-mkt-th-source">Source</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows}
        </tbody>
      </table>
    </div>
    ${renderMarketContextSummaryHtml(buildMarketContextSummary(bundle))}
    <div id="or-mkt-chart-modal" class="or-mkt-modal hidden" role="dialog" aria-hidden="true">
      <div class="or-mkt-modal-inner">
        <button type="button" class="or-mkt-modal-close" data-or-mkt-close>Close</button>
        <h3 id="or-mkt-chart-title"></h3>
        <div id="or-mkt-chart-host" class="or-mkt-chart-host"></div>
      </div>
    </div>
  </section>`;
}
function renderMarketContextSummaryHtml(summary) {
  const btcCls = directionCssClass(summary.btcDominanceArrow);
  const stale = summary.stale ? `<span class="or-mkt-stale">stale snapshot</span>` : "";
  return `<section class="or-mkt-context" aria-label="Market Context">
    <h3 class="or-mkt-context-title">Market Context</h3>
    <p class="or-muted or-mkt-context-asof">As of ${escapeHtml(formatOpportunityDisplayFromUtcIso(summary.asOfUtc))} ${stale}</p>
    <ul class="or-mkt-context-list">
      <li><span>Market Size</span> <strong>${escapeHtml(summary.marketSize)}</strong> <span class="or-muted">${escapeHtml(formatDirectionArrow(summary.marketSize === "EXPANDING" ? "UP" : summary.marketSize === "CONTRACTING" ? "DOWN" : "FLAT"))}</span></li>
      <li><span>Risk Preference</span> <span class="or-muted">${escapeHtml(summary.riskPreferenceNote)}</span></li>
      <li><span>BTC Dominance</span> <strong class="${btcCls}">BTC.D ${escapeHtml(formatDirectionArrow(summary.btcDominanceArrow))}</strong></li>
      <li><span>Stablecoin Supply</span> <strong>${escapeHtml(summary.stablecoinSupply)}</strong></li>
      <li><span>Altcoin Breadth</span> <strong>${escapeHtml(summary.altcoinBreadth)}</strong></li>
    </ul>
    <p class="or-muted or-mkt-disclaimer">Descriptive context only \u2014 not entry/exit signals.</p>
  </section>`;
}
function renderCompactMarketContextLine(summary) {
  if (!summary) {
    return "";
  }
  const btc = formatDirectionArrow(summary.btcDominanceArrow);
  const size = summary.marketSize === "EXPANDING" ? "\u2191" : summary.marketSize === "CONTRACTING" ? "\u2193" : "\u2192";
  const alt = summary.altcoinBreadth === "EXPANDING" ? "\u2191" : summary.altcoinBreadth === "CONTRACTING" ? "\u2193" : "\u2192";
  return `<p class="or-mkt-compact">Market Context: TOTAL ${size} \xB7 BTC.D ${btc} \xB7 Altcoin breadth ${alt} <span class="or-muted">(informational)</span></p>`;
}
function renderMarketContextAtReviewPanel(current, atAlertAvailable) {
  const currentBlock = current ? `<div class="or-mkt-review-block">
        <h4>Current Market Context</h4>
        ${renderMarketContextAtReviewLines(current)}
        <p class="or-muted">Source timestamps may differ from Binance Futures bars.</p>
      </div>` : `<p class="or-muted">Current Market Context unavailable.</p>`;
  const alertBlock = atAlertAvailable ? `<div class="or-mkt-review-block"><h4>Market Context at Alert</h4><p class="or-muted">\u2014</p></div>` : `<div class="or-mkt-review-block"><h4>Market Context at Alert</h4><p class="or-muted">unavailable</p></div>`;
  return `<section class="or-panel or-mkt-at-review">
    <h3>Market Context at Review</h3>
    ${currentBlock}
    ${alertBlock}
  </section>`;
}
function renderMarketContextAtReviewLines(summary) {
  const st = summary.stablecoinSupply === "EXPANDING" ? "\u2191" : summary.stablecoinSupply === "CONTRACTING" ? "\u2193" : "\u2192";
  const alt = summary.altcoinBreadth === "EXPANDING" ? "\u2191" : summary.altcoinBreadth === "CONTRACTING" ? "\u2193" : "\u2192";
  const usdt = summary.riskPreferenceNote.includes("rising") ? "\u2191" : summary.riskPreferenceNote.includes("falling") ? "\u2193" : "\u2192";
  return `<ul class="or-mkt-review-lines">
    <li>TOTAL <span class="${directionCssClass(summary.marketSize === "EXPANDING" ? "UP" : summary.marketSize === "CONTRACTING" ? "DOWN" : "FLAT")}">${summary.marketSize === "EXPANDING" ? "\u2191" : summary.marketSize === "CONTRACTING" ? "\u2193" : "\u2192"}</span></li>
    <li>BTC.D <span class="${directionCssClass(summary.btcDominanceArrow)}">${formatDirectionArrow(summary.btcDominanceArrow)}</span></li>
    <li>USDT.D <span>${usdt}</span></li>
    <li>ALTCOIN <span>${alt}</span></li>
    <li>STABLECOINS <span>${st}</span></li>
  </ul>`;
}
async function bindMarketOverviewInteractions(onChartRequest) {
  const section = document.querySelector(".or-mkt-section");
  if (!section) {
    return;
  }
  for (const btn of section.querySelectorAll("button[data-or-mkt-metric]")) {
    btn.addEventListener("click", () => {
      const id = btn.dataset.orMktMetric;
      onChartRequest(id);
    });
  }
  section.querySelector("[data-or-mkt-close]")?.addEventListener("click", () => {
    document.getElementById("or-mkt-chart-modal")?.classList.add("hidden");
  });
}
async function openMarketMetricChart(metricId, label) {
  const modal = document.getElementById("or-mkt-chart-modal");
  const host2 = document.getElementById("or-mkt-chart-host");
  const title = document.getElementById("or-mkt-chart-title");
  if (!modal || !host2 || !title) {
    return;
  }
  title.textContent = `${label} \u2014 daily history`;
  host2.innerHTML = "";
  modal.classList.remove("hidden");
  const cache = await loadMarketOverviewCache();
  const points = cache?.historyByMetric?.[metricId] ?? [];
  if (points.length === 0) {
    host2.innerHTML = "<p class='or-muted'>No historical observations cached yet.</p>";
    return;
  }
  const L = globalThis.LightweightCharts;
  if (!L) {
    host2.textContent = "Chart library unavailable.";
    return;
  }
  const chart = L.createChart(host2, {
    layout: { background: { color: "#1a222d" }, textColor: "#e8edf4" },
    width: host2.clientWidth || 480,
    height: 220
  });
  const series = chart.addLineSeries({ color: "#5b9cf5" });
  series.setData(
    points.map((p) => ({
      time: p.date,
      value: p.value
    }))
  );
  chart.timeScale().fitContent();
}

// src/opportunity-radar/opportunity-radar-long-review.ts
init_opportunity_radar_4h_long_context();
init_opportunity_radar_structure_visual();
var TF_ORDER = ["4H", "1H", "15M", "5M"];
var ROLE = {
  "4H": {
    role: "permission",
    roleLabel: "Permission / major structure",
    hierarchyLabel: "Major structure"
  },
  "1H": {
    role: "setup",
    roleLabel: "Setup / structural health",
    hierarchyLabel: "Intermediate structure"
  },
  "15M": {
    role: "pullback",
    roleLabel: "Pullback / internal structure",
    hierarchyLabel: "Internal / pullback structure"
  },
  "5M": {
    role: "timing",
    roleLabel: "Recovery / timing",
    hierarchyLabel: "Micro / timing structure"
  }
};
function latestHighLabel(t) {
  const labels = t.highStructureLabels;
  return labels.length ? labels[labels.length - 1] : null;
}
function latestLowLabel(t) {
  const labels = t.lowStructureLabels;
  return labels.length ? labels[labels.length - 1] : null;
}
function lastSwingText(t) {
  if (t.latestConfirmedSwingType === "HIGH") {
    return "HIGH";
  }
  if (t.latestConfirmedSwingType === "LOW") {
    return "LOW";
  }
  return "\u2014";
}
function shSlLine(t) {
  const sh = t.location?.referenceSh ?? t.latestSpineHigh?.price ?? null;
  const sl = t.location?.referenceSl ?? t.latestSpineLow?.price ?? null;
  return `SH ${sh ?? "\u2014"} \xB7 SL ${sl ?? "\u2014"}`;
}
function locationLine(t) {
  if (!t.location) {
    return "Location: \u2014";
  }
  return `${t.location.classification.replace(/_/g, " ")} \xB7 ${t.location.source}`;
}
function breakEventLine(t) {
  if (t.latestChochDirection && t.latestChochBarIndex != null) {
    return `CHoCH ${t.latestChochDirection} \xB7 bar ${t.latestChochBarIndex}`;
  }
  if (t.latestBosDirection && t.latestBosBarIndex != null) {
    return `BOS ${t.latestBosDirection} \xB7 bar ${t.latestBosBarIndex}`;
  }
  return "\u2014";
}
function formatPairLine(kind, label, metrics) {
  if (!label || !metrics) {
    return `${kind} pair: \u2014`;
  }
  const band = metrics.significanceBand ?? "N/A";
  const atr = metrics.atrNormalized != null ? `${metrics.atrNormalized.toFixed(2)} ATR` : "N/A";
  const pct = metrics.pctChange != null ? `${metrics.pctChange >= 0 ? "+" : ""}${metrics.pctChange.toFixed(2)}%` : "N/A";
  const bars = metrics.barsBetween != null ? `${metrics.barsBetween} bars` : "N/A";
  return `${kind} pair (${label}): ${band} \xB7 ${atr} \xB7 ${pct} \xB7 ${bars}`;
}
function formatLegLine(metrics) {
  if (!metrics) {
    return "Active leg: \u2014";
  }
  const band = metrics.significanceBand ?? "N/A";
  const atr = metrics.atrNormalized != null ? `${metrics.atrNormalized.toFixed(2)} ATR` : "N/A";
  const bars = metrics.bars != null ? `${metrics.bars} bars` : "N/A";
  return `Active leg: ${band} \xB7 ${atr} \xB7 ${bars}`;
}
function interpretPairVsLeg(highMetrics, lowMetrics, legMetrics) {
  const lines = [];
  const legAtr = legMetrics?.atrNormalized ?? null;
  const legBand = legMetrics?.significanceBand ?? null;
  const describePair = (name, m) => {
    if (!m?.significanceBand || m.atrNormalized == null) {
      return;
    }
    if ((m.significanceBand === "MICRO" || m.significanceBand === "LOCAL") && legAtr != null && legAtr >= 1.5) {
      lines.push(
        `Small latest ${name} step (${m.significanceBand.toLowerCase()} \xB7 ${m.atrNormalized.toFixed(2)} ATR) inside a much larger leg (${legBand ?? "\u2014"} \xB7 ${legAtr.toFixed(2)} ATR).`
      );
    } else if (m.significanceBand === "EXTENDED" || m.significanceBand === "STRUCTURAL") {
      lines.push(
        `Latest ${name} pair shows descriptive significance ${m.significanceBand.toLowerCase()} (${m.atrNormalized.toFixed(2)} ATR) on this timeframe.`
      );
    }
  };
  describePair("high", highMetrics);
  describePair("low", lowMetrics);
  if (lines.length === 0) {
    if (legAtr != null) {
      return `Latest same-type pair steps and active leg are both visible; compare pair ATR to leg ATR manually (leg ${legAtr.toFixed(2)} ATR).`;
    }
    return "Pair and leg metrics unavailable for interpretation.";
  }
  return lines.join(" ");
}
function describe4hLongContext(trend) {
  if (trend === "BULLISH") {
    return "Major structure supports LONG review.";
  }
  if (trend === "BEARISH") {
    return "Major structure conflicts with LONG review.";
  }
  return "No confirmed bullish HTF trend. LONG review requires additional confirmation.";
}
function describe1hStructuralEvidenceNarrative(trend) {
  if (trend === "BULLISH") {
    return "1H structure is bullish, but setup quality is determined from the full structure.";
  }
  if (trend === "NEUTRAL") {
    return "1H has mixed structure; no clear setup evidence.";
  }
  return "1H structure is bearish; LONG setup evidence is currently weak.";
}
function describe1hSetupContext(trend) {
  return describe1hStructuralEvidenceNarrative(trend);
}
function describe15mPullbackStructureNarrative(highLabel, lowLabel, m15Trend) {
  if (highLabel === "LH" && lowLabel === "HL") {
    return "15M shows a potential pullback structure; resolution is not confirmed.";
  }
  if (highLabel === "LH" && lowLabel === "LL") {
    return "15M structure is weakening; pullback may be developing into structural failure.";
  }
  if (m15Trend === "BULLISH") {
    return "15M MSL is bullish; pullback resolution is not established from structure alone.";
  }
  if (m15Trend === "NEUTRAL") {
    return "15M structure is mixed; pullback state requires manual inspection.";
  }
  return "15M structure is bearish relative to higher-timeframe LONG review context.";
}
function describe15mPullbackContext(_h4, m15, highLabel, lowLabel) {
  if (highLabel != null || lowLabel != null) {
    return describe15mPullbackStructureNarrative(highLabel ?? null, lowLabel ?? null, m15);
  }
  return describe15mPullbackStructureNarrative(null, null, m15);
}
function describe5mTimingNarrative(trend, highLabel, lowLabel) {
  if (trend === "BEARISH") {
    return "5M has no clear lower-timeframe reversal structure.";
  }
  if (trend === "NEUTRAL") {
    return "5M provides no timing confirmation.";
  }
  if (highLabel === "HH" && lowLabel === "HL") {
    return "5M structure is improving, but confirmation is not established.";
  }
  return "5M MSL is bullish; timing confirmation is not established from structure alone.";
}
function buildLongReviewOverallSummary(snap) {
  const h4 = snap.timeframes["4H"];
  const h1 = snap.timeframes["1H"];
  const m15 = snap.timeframes["15M"];
  const m5 = snap.timeframes["5M"];
  const h4ctx = h4.longContext?.label ?? null;
  const m15hi = latestHighLabel(m15);
  const m15lo = latestLowLabel(m15);
  const parts = [];
  if (h4ctx === "SUPPORTIVE") {
    parts.push("4H context supports LONG review.");
  } else if (h4.trendContext === "BULLISH" && h4ctx === "NOT_SUPPORTIVE") {
    parts.push("4H MSL is bullish, but LONG context is NOT_SUPPORTIVE.");
  } else if (h4.trendContext === "BULLISH" && h4ctx === "NEUTRAL") {
    parts.push("4H MSL is bullish; LONG context is NEUTRAL.");
  } else if (h4.trendContext === "BEARISH") {
    parts.push("4H MSL is bearish.");
  } else {
    parts.push("4H has no confirmed bullish LONG context.");
  }
  if (h1.trendContext === "BULLISH") {
    parts.push(
      h4ctx === "SUPPORTIVE" ? "1H provides bullish structural evidence." : "1H structure is bullish."
    );
  } else if (h1.trendContext === "NEUTRAL") {
    parts.push("1H provides no clear setup evidence.");
  } else {
    parts.push("1H structure is bearish; LONG setup evidence is currently weak.");
  }
  parts.push(describe15mPullbackStructureNarrative(m15hi, m15lo, m15.trendContext));
  parts.push(
    describe5mTimingNarrative(m5.trendContext, latestHighLabel(m5), latestLowLabel(m5))
  );
  const m15LhHl = m15hi === "LH" && m15lo === "HL";
  const m15LhLl = m15hi === "LH" && m15lo === "LL";
  const m5Improving = m5.trendContext === "BULLISH";
  if (h4ctx === "SUPPORTIVE" && h1.trendContext === "BULLISH" && m15LhHl && m5Improving) {
    return `${parts.join(" ")} Lower-timeframe confirmation is still developing.`;
  }
  if (h4ctx === "SUPPORTIVE" && (h1.trendContext === "BEARISH" || m15LhLl || m5.trendContext === "BEARISH")) {
    return `${parts[0]} Lower timeframes currently show weakening structure.`;
  }
  if (h4.trendContext === "BULLISH" && h4ctx === "NOT_SUPPORTIVE" && h1.trendContext === "NEUTRAL" && m5.trendContext === "NEUTRAL") {
    return `${parts.join(" ")} \u2192 NO CLEAR LONG STRUCTURE.`;
  }
  if (h4ctx !== "SUPPORTIVE" && h1.trendContext !== "BULLISH" && !m5Improving) {
    return `${parts.join(" ")} \u2192 NO CLEAR LONG STRUCTURE.`;
  }
  return parts.join(" ");
}
function parseLongReviewOverallSummary(summary) {
  const noClearMarker = "\u2192 NO CLEAR LONG STRUCTURE.";
  if (summary.includes(noClearMarker)) {
    const body = summary.replace(/\s*→ NO CLEAR LONG STRUCTURE\.?\s*$/, "").trim();
    return { lines: splitSummarySentences(body), conclusion: "NO CLEAR LONG STRUCTURE." };
  }
  const developing = "Lower-timeframe confirmation is still developing.";
  if (summary.endsWith(developing)) {
    const body = summary.slice(0, -developing.length).trim();
    return { lines: splitSummarySentences(body), conclusion: developing };
  }
  const weakening = "Lower timeframes currently show weakening structure.";
  if (summary.includes(weakening)) {
    const body = summary.replace(weakening, "").trim();
    return { lines: splitSummarySentences(body), conclusion: weakening };
  }
  return { lines: splitSummarySentences(summary), conclusion: null };
}
function splitSummarySentences(text) {
  if (!text.trim()) {
    return [];
  }
  return text.split(/(?<=[.!?])\s+/).filter((s) => s.length > 0);
}
function classifyMtfLongPattern(h4, h1, m15, m5) {
  const htfBull = h4 === "BULLISH" && h1 === "BULLISH";
  const htfBear = h4 === "BEARISH";
  const ltfCounter = (m15 === "BEARISH" || m5 === "BEARISH") && (h4 === "BULLISH" || h1 === "BULLISH");
  const ltfAlignedBull = m15 === "BULLISH" && m5 === "BULLISH";
  if (h4 === "BEARISH" && (h1 === "BULLISH" || m15 === "BULLISH" || m5 === "BULLISH")) {
    return { pattern: "HTF_CONFLICT", explanation: "HTF / LTF conflict" };
  }
  if (h4 === "NEUTRAL" && (h1 === "BULLISH" || m15 === "BULLISH" || m5 === "BULLISH")) {
    return { pattern: "HTF_NOT_CONFIRMED", explanation: "HTF not confirmed" };
  }
  if (htfBull && ltfCounter) {
    return { pattern: "HTF_ALIGNED_LTF_PULLBACK", explanation: "HTF aligned \xB7 LTF counter-move" };
  }
  if (htfBull && ltfAlignedBull) {
    return { pattern: "HTF_ALIGNED_LTF_PULLBACK", explanation: "HTF aligned \xB7 LTF recovery visible" };
  }
  if (h4 === "NEUTRAL" && h1 === "NEUTRAL" && m15 === "NEUTRAL" && m5 === "NEUTRAL") {
    return { pattern: "NO_CLEAR_HIERARCHY", explanation: "No clear hierarchy" };
  }
  if (htfBear && h1 === "BEARISH") {
    return { pattern: "HTF_CONFLICT", explanation: "HTF / LTF conflict" };
  }
  return { pattern: "NO_CLEAR_HIERARCHY", explanation: "No clear hierarchy" };
}
function mtfMarkerForLongReview(tf, trend, pattern) {
  if (tf === "4H" || tf === "1H") {
    if (trend === "BULLISH") {
      return "\u2713";
    }
    if (trend === "BEARISH") {
      return "\u26A0";
    }
    return "\u2014";
  }
  if (pattern === "HTF_ALIGNED_LTF_PULLBACK" && trend === "BEARISH") {
    return "\u2198";
  }
  if (trend === "BULLISH") {
    return "\u2713";
  }
  if (trend === "BEARISH") {
    return "\u2198";
  }
  return "\u2014";
}
function longInvalidationFromTf(t) {
  const lowPair = t.latestLowPair;
  if (lowPair?.structureLabel === "HL" && lowPair.latest.price != null && lowPair.latest.barIndex != null) {
    return `Relevant confirmed HL (MSL pair) @ ${lowPair.latest.price} \xB7 bar ${lowPair.latest.barIndex}`;
  }
  const spine = t.latestSpineLow;
  if (spine?.kind === "HL" && spine.price != null && spine.barIndex != null) {
    return `MSL spine HL reference @ ${spine.price} \xB7 bar ${spine.barIndex}`;
  }
  if (t.location?.referenceSl != null) {
    return `SL context @ ${t.location.referenceSl} (${t.location.timeframeId} Location)`;
  }
  return null;
}
function selectLongInvalidationReference(snap) {
  for (const tf of ["1H", "4H"]) {
    const ref = longInvalidationFromTf(snap.timeframes[tf]);
    if (ref) {
      return `${tf}: ${ref}`;
    }
  }
  return "No clear LONG structural invalidation reference in current snapshot.";
}
function summaryForTf(tf, snap) {
  const t = snap.timeframes[tf];
  const trend = t.trendContext;
  switch (tf) {
    case "4H":
      return describe4hLongContextProduction(t.longContext, trend);
    case "1H":
      return describe1hStructuralEvidenceNarrative(trend);
    case "15M": {
      const t15 = snap.timeframes["15M"];
      return describe15mPullbackStructureNarrative(
        latestHighLabel(t15),
        latestLowLabel(t15),
        trend
      );
    }
    case "5M": {
      const t5 = snap.timeframes["5M"];
      return describe5mTimingNarrative(trend, latestHighLabel(t5), latestLowLabel(t5));
    }
    default:
      return "";
  }
}
function buildLongManualReviewModel(snap, options) {
  const h4 = snap.timeframes["4H"].trendContext;
  const h1 = snap.timeframes["1H"].trendContext;
  const m15 = snap.timeframes["15M"].trendContext;
  const m5 = snap.timeframes["5M"].trendContext;
  const { pattern, explanation } = classifyMtfLongPattern(h4, h1, m15, m5);
  const tfBlocks = TF_ORDER.map((tf) => {
    const t = snap.timeframes[tf];
    const meta = ROLE[tf];
    return {
      timeframeId: tf,
      role: meta.role,
      roleLabel: meta.roleLabel,
      hierarchyLabel: meta.hierarchyLabel,
      trend: t.trendContext,
      summarySentence: summaryForTf(tf, snap),
      highLabel: latestHighLabel(t),
      lowLabel: latestLowLabel(t),
      lastSwing: lastSwingText(t),
      shSl: shSlLine(t),
      locationLine: locationLine(t),
      breakEvent: breakEventLine(t),
      highPairLine: formatPairLine("High", latestHighLabel(t), t.latestHighPairMetrics),
      lowPairLine: formatPairLine("Low", latestLowLabel(t), t.latestLowPairMetrics),
      activeLegLine: formatLegLine(t.activeLegMetrics),
      pairLegInterpretation: interpretPairVsLeg(
        t.latestHighPairMetrics,
        t.latestLowPairMetrics,
        t.activeLegMetrics
      ),
      trendRule: buildTrendDecisionExplanation(t),
      longContextLabel: tf === "4H" ? t.longContext?.label ?? null : null,
      longContextReason: tf === "4H" ? t.longContext?.reason ?? null : null,
      longContextUnavailable: tf === "4H" ? options?.longContextUnavailable === true && t.longContext?.label == null : false
    };
  });
  const mtfRows = TF_ORDER.map((tf) => ({
    tf,
    trend: snap.timeframes[tf].trendContext,
    marker: mtfMarkerForLongReview(tf, snap.timeframes[tf].trendContext, pattern)
  }));
  const t4ForChecklist = snap.timeframes["4H"];
  const h4ChecklistLine = t4ForChecklist.trendContext === "BULLISH" && t4ForChecklist.longContext?.label === "NOT_SUPPORTIVE" ? "MSL is BULLISH, but the current LONG context is NOT_SUPPORTIVE." : describe4hLongContext(h4);
  const checklistLines = [
    `4H major structure: ${h4ChecklistLine}`,
    `1H setup: ${describe1hSetupContext(h1)}`,
    `15M pullback: ${describe15mPullbackContext(h4, m15, snap.timeframes["15M"].highStructureLabels.at(-1) ?? null, snap.timeframes["15M"].lowStructureLabels.at(-1) ?? null)}`,
    `5M timing: ${describe5mTimingNarrative(m5, snap.timeframes["5M"].highStructureLabels.at(-1) ?? null, snap.timeframes["5M"].lowStructureLabels.at(-1) ?? null)}`,
    `HTF/LTF: ${explanation}`,
    `Structural invalidation reference: ${selectLongInvalidationReference(snap)}`,
    "Location: review SH/SL and Location classification on each timeframe.",
    "Liquidity: review liquidity summary on each timeframe.",
    "BOS/CHoCH: review latest break events on each timeframe."
  ];
  return {
    tfBlocks,
    mtfRows,
    mtfPattern: pattern,
    mtfExplanation: explanation,
    invalidationReference: selectLongInvalidationReference(snap),
    checklistLines,
    overallSummary: buildLongReviewOverallSummary(snap),
    forbiddenTermsFree: true
  };
}
var FORBIDDEN_REVIEW_TERMS = /\b(LONG NOW|BUY NOW|ENTER NOW|ENTRY|TP|TARGET|SIGNAL)\b/i;
function assertLongReviewCopySafe(text) {
  if (FORBIDDEN_REVIEW_TERMS.test(text)) {
    throw new Error(`Forbidden term in LONG review copy: ${text}`);
  }
}
function longReviewPlainText(model) {
  const parts = [];
  for (const b of model.tfBlocks) {
    parts.push(b.summarySentence, b.pairLegInterpretation, b.trendRule);
  }
  parts.push(
    model.overallSummary,
    model.mtfExplanation,
    model.invalidationReference,
    ...model.checklistLines
  );
  return parts.join("\n");
}
function validateLongReviewModel(model) {
  assertLongReviewCopySafe(longReviewPlainText(model));
}

// src/browser/opportunity-radar-long-review-panel.ts
function escapeHtml2(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function trendClass(trend) {
  return trend === "BULLISH" ? "or-trend-bull" : trend === "BEARISH" ? "or-trend-bear" : "or-trend-neut";
}
function longContextClass(label) {
  if (label === "SUPPORTIVE") {
    return "or-long-ctx-supportive";
  }
  if (label === "NOT_SUPPORTIVE") {
    return "or-long-ctx-not-supportive";
  }
  if (label === "NEUTRAL") {
    return "or-long-ctx-neutral";
  }
  return "";
}
function tfCardTrendClass(trend) {
  return trend === "BULLISH" ? "or-tf-card-bull" : trend === "BEARISH" ? "or-tf-card-bear" : "or-tf-card-neut";
}
function longReviewRoleTitle(heading, timeframeId) {
  const prefix = `${timeframeId} `;
  return heading.startsWith(prefix) ? heading.slice(prefix.length) : heading;
}
function pairBandSnippet(pairLine) {
  const m = pairLine.match(/\(([HHHL]+)\): ([A-Z]+)/);
  return m ? m[2] : null;
}
function legBandSnippet(activeLegLine) {
  const m = activeLegLine.match(/^Active leg: ([A-Z]+)/);
  return m ? m[1] : null;
}
function compactStructuralLine(b) {
  const hiLo = [b.highLabel, b.lowLabel].filter(Boolean).join(" + ") || "\u2014";
  const hiBand = pairBandSnippet(b.highPairLine) ?? "\u2014";
  const loBand = pairBandSnippet(b.lowPairLine) ?? "\u2014";
  const leg = legBandSnippet(b.activeLegLine) ?? "\u2014";
  return `${hiLo} \xB7 ${hiBand} / ${loBand} \xB7 ${leg} leg`;
}
function compactLocationLine(b) {
  if (b.locationLine === "Location: \u2014") {
    return "Location: \u2014";
  }
  const raw = b.locationLine.split(" \xB7")[0] ?? b.locationLine;
  const simplified = raw.replace(/Location: /i, "").replace(/_STRUCTURE_REGION/g, "").replace(/_/g, " ").trim();
  if (/BELOW/i.test(simplified)) {
    return "Location: LOWER";
  }
  if (/ABOVE|UPPER/i.test(simplified)) {
    return "Location: UPPER";
  }
  if (/MID|MIDDLE|INSIDE/i.test(simplified)) {
    return "Location: MIDDLE";
  }
  return `Location: ${simplified}`;
}
function compactBreakLine(b) {
  if (b.breakEvent === "\u2014") {
    return null;
  }
  return b.breakEvent.replace(/\s· bar \d+/, "");
}
function cardNarrative(b) {
  if (b.timeframeId === "4H") {
    if (b.trend === "BULLISH" && b.longContextLabel === "NOT_SUPPORTIVE") {
      return "MSL is bullish, but the current LONG context is NOT_SUPPORTIVE.";
    }
    if (b.longContextLabel === "SUPPORTIVE") {
      return "MSL BULLISH with supportive LONG context for manual review.";
    }
    if (b.trend === "BULLISH" && b.longContextLabel === "NEUTRAL") {
      return "MSL is bullish; LONG context is NEUTRAL for manual review.";
    }
  }
  return b.summarySentence;
}
function renderTfLongBlock(b, heading) {
  const roleTitle = longReviewRoleTitle(heading, b.timeframeId);
  const is4h = b.timeframeId === "4H";
  const cardExtraClass = is4h ? " or-long-tf-card-4h" : "";
  const narrative = cardNarrative(b);
  const compactStruct = compactStructuralLine(b);
  const loc = compactLocationLine(b);
  const brk = compactBreakLine(b);
  const longCtxBlock = is4h && b.longContextLabel != null ? `<p class="or-long-tf-longctx ${longContextClass(b.longContextLabel)}"><strong>LONG context:</strong> ${escapeHtml2(b.longContextLabel)}</p>` : is4h && b.longContextUnavailable ? `<p class="or-long-tf-longctx or-long-ctx-unavailable"><strong>LONG context:</strong> unavailable</p>` : "";
  const hiLo = [b.highLabel, b.lowLabel].filter(Boolean).join(" + ") || "\u2014";
  const detailsBody = `<ul class="or-long-facts">
      <li>Latest structure: ${escapeHtml2(hiLo)}</li>
      <li>Last confirmed swing: ${escapeHtml2(b.lastSwing)}</li>
      <li>${escapeHtml2(b.shSl)}</li>
      <li>${escapeHtml2(b.locationLine)}</li>
      <li>Break: ${escapeHtml2(b.breakEvent)}</li>
      <li>${escapeHtml2(b.highPairLine)}</li>
      <li>${escapeHtml2(b.lowPairLine)}</li>
      <li>${escapeHtml2(b.activeLegLine)}</li>
    </ul>
    <p class="or-long-interpret"><strong>Pair vs leg:</strong> ${escapeHtml2(b.pairLegInterpretation)}</p>
    <p class="or-long-muted or-muted">${escapeHtml2(b.roleLabel)}</p>
    <p class="or-long-muted or-muted">${escapeHtml2(b.trendRule)}</p>
    <p class="or-long-muted or-muted or-long-full-summary">${escapeHtml2(b.summarySentence)}</p>`;
  return `<article class="or-tf-card or-long-tf-card ${tfCardTrendClass(b.trend)}${cardExtraClass}" aria-label="${escapeHtml2(heading)}">
    <header class="or-long-tf-card-head">
      <div class="or-long-tf-card-titles">
        <span class="or-long-tf-card-tf">${escapeHtml2(b.timeframeId)}</span>
        <span class="or-long-tf-card-role">${escapeHtml2(roleTitle)}</span>
      </div>
      <span class="or-trend ${trendClass(b.trend)}" title="MSL ${escapeHtml2(b.trend)}">MSL ${escapeHtml2(b.trend)}</span>
    </header>
    ${longCtxBlock}
    <p class="or-long-tf-card-narrative">${escapeHtml2(narrative)}</p>
    <p class="or-long-tf-compact-line or-muted">${escapeHtml2(compactStruct)}</p>
    <p class="or-long-tf-compact-line or-muted">${escapeHtml2(loc)}</p>
    ${brk ? `<p class="or-long-tf-compact-line or-muted">Break: ${escapeHtml2(brk)}</p>` : ""}
    <details class="or-long-tf-details">
      <summary>Structure details</summary>
      ${detailsBody}
    </details>
  </article>`;
}
function renderLongManualReviewHtml(snap, options) {
  const model = buildLongManualReviewModel(snap, options);
  validateLongReviewModel(model);
  const overall = parseLongReviewOverallSummary(model.overallSummary);
  const overallBody = overall.lines.map((line) => `<li>${escapeHtml2(line)}</li>`).join("");
  const overallConclusion = overall.conclusion ? `<p class="or-long-overall-conclusion">${escapeHtml2(overall.conclusion)}</p>` : "";
  const hierarchy = model.tfBlocks.map(
    (b) => `<div class="or-long-hier-row"><span class="or-long-hier-tf">${escapeHtml2(b.timeframeId)}</span><span class="or-muted">${escapeHtml2(b.hierarchyLabel)}</span></div>`
  ).join("");
  const mtfTable = model.mtfRows.map(
    (r) => `<div class="or-long-mtf-row"><span class="or-long-mtf-tf">${escapeHtml2(r.tf)}</span><span class="or-trend ${trendClass(r.trend)}">${escapeHtml2(r.trend)}</span><span class="or-long-mtf-mark">${escapeHtml2(r.marker)}</span></div>`
  ).join("");
  const checklist = model.checklistLines.map((line) => `<li>${escapeHtml2(line)}</li>`).join("");
  const b4 = model.tfBlocks.find((x) => x.timeframeId === "4H");
  const b1 = model.tfBlocks.find((x) => x.timeframeId === "1H");
  const b15 = model.tfBlocks.find((x) => x.timeframeId === "15M");
  const b5 = model.tfBlocks.find((x) => x.timeframeId === "5M");
  return `<section class="or-panel or-long-review" aria-label="LONG manual review">
    <h3>LONG REVIEW</h3>
    <p class="or-muted or-long-intro">Manual structure review only \u2014 not a trade recommendation.</p>
    <div class="or-long-overall-summary" role="note">
      <h4 class="or-long-overall-title">Overall reading</h4>
      <ul class="or-long-overall-list">${overallBody}</ul>
      ${overallConclusion}
    </div>
    <div class="or-long-mtf-cards">
      <div class="or-mtf-group or-long-mtf-group-htf" aria-label="4H and 1H LONG review">
        <div class="or-mtf-group-grid">
          ${renderTfLongBlock(b4, "4H LONG CONTEXT")}
          ${renderTfLongBlock(b1, "1H STRUCTURAL SETUP EVIDENCE")}
        </div>
      </div>
      <div class="or-mtf-group" aria-label="15M and 5M LONG review">
        <div class="or-mtf-group-grid">
          ${renderTfLongBlock(b15, "15M PULLBACK STRUCTURE")}
          ${renderTfLongBlock(b5, "5M TIMING / CONFIRMATION")}
        </div>
      </div>
    </div>
    <details class="or-long-secondary-ref">
      <summary>Reference: MTF table, hierarchy, checklist</summary>
      <div class="or-long-flow">
        <span>4H</span><span class="or-long-flow-arrow">\u2193</span>
        <span>1H</span><span class="or-long-flow-arrow">\u2193</span>
        <span>15M</span><span class="or-long-flow-arrow">\u2193</span>
        <span>5M</span>
      </div>
      <div class="or-long-hierarchy">
        <h4>Structure hierarchy</h4>
        ${hierarchy}
      </div>
      <div class="or-long-mtf-summary">
        <h4>MTF trend markers</h4>
        ${mtfTable}
        <p class="or-long-mtf-expl${model.mtfPattern === "HTF_CONFLICT" ? " or-long-conflict" : ""}">${escapeHtml2(model.mtfExplanation)}</p>
      </div>
      <div class="or-long-invalidation">
        <h4>LONG STRUCTURAL INVALIDATION REFERENCE</h4>
        <p>${escapeHtml2(model.invalidationReference)}</p>
        <p class="or-muted">Analytical reference only \u2014 not a stop order.</p>
      </div>
      <div class="or-long-checklist">
        <h4>LONG MANUAL REVIEW checklist</h4>
        <ul>${checklist}</ul>
      </div>
    </details>
  </section>`;
}

// src/opportunity-radar/opportunity-radar-bullish-reclaim-phase12-validation.ts
init_opportunity_radar_config();
init_opportunity_radar_config();

// src/opportunity-radar/opportunity-radar-bullish-reclaim-research.ts
init_swing_detector();
init_market_structure_snapshot();
init_opportunity_radar_config();
init_opportunity_radar_supply_demand_detector();

// src/opportunity-radar/opportunity-radar-4h-structural-swing-research.ts
init_market_structure_snapshot();
init_swing_detector();
init_trend_detector();
init_opportunity_radar_config();
init_opportunity_radar_structure();
init_opportunity_radar_structure_visual();
function atrAt2(candles, idx) {
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  const v = atr[idx];
  return v != null && isFinite(v) && v > 0 ? v : null;
}
function sameSideMetrics(swings, idx, candles) {
  const cur = swings[idx];
  const atrAtPivot = atrAt2(candles, cur.index);
  let prev = null;
  for (let j = idx - 1; j >= 0; j--) {
    if (swings[j].type === cur.type) {
      prev = swings[j];
      break;
    }
  }
  if (!prev) {
    return {
      barsSincePrevSameSide: null,
      priceDeltaPrevSameSide: null,
      atrMultipleSameSide: null,
      significanceBand: null,
      atrAtPivot
    };
  }
  const bars = cur.index - prev.index;
  const delta = Math.abs(cur.price - prev.price);
  const atrMult = atrAtPivot != null ? delta / atrAtPivot : null;
  return {
    barsSincePrevSameSide: bars,
    priceDeltaPrevSameSide: delta,
    atrMultipleSameSide: atrMult,
    significanceBand: classifyStructureSignificanceBand(atrMult),
    atrAtPivot
  };
}
function buildMslBaselineRowsFromSnapshot(snapshot, candles, protectedPivotIndices) {
  const byPivot = new Map(
    snapshot.zigzag.externalStructure.map((a) => [a.pivotIndex, a])
  );
  const confirmed = snapshot.confirmedSwings;
  return confirmed.map((s, i) => {
    const ann = byPivot.get(s.index);
    const m = sameSideMetrics(confirmed, i, candles);
    return {
      pivotIndex: s.index,
      timestampUtc: new Date(s.time).toISOString(),
      price: s.price,
      type: s.type,
      mslStructureLabel: ann?.structureLabel ?? "UNKNOWN",
      confirmationBarIndex: s.index + OPPORTUNITY_RADAR_SWING_CONFIG.rightBars,
      ...m,
      isProtectedAnchor: protectedPivotIndices?.has(s.index) ?? false
    };
  });
}
function swingsFromRows(rows) {
  return rows.map((r) => ({
    index: r.pivotIndex,
    time: Date.parse(r.timestampUtc),
    price: r.price,
    type: r.type,
    strength: 0,
    confirmed: true
  }));
}
function relabelStructuralSequence(filtered) {
  const swings = swingsFromRows(filtered);
  let prevHigh = null;
  let prevLow = null;
  return filtered.map((row) => {
    const s = swings.find((x) => x.index === row.pivotIndex);
    let label = row.mslStructureLabel;
    if (s.type === "HIGH") {
      label = prevHigh ? classifyHighStructure(prevHigh, s) : "UNKNOWN";
      prevHigh = s;
    } else {
      label = prevLow ? classifyLowStructure(prevLow, s) : "UNKNOWN";
      prevLow = s;
    }
    return { ...row, mslStructureLabel: label };
  });
}
function modelD(rows, minAtr, minBars) {
  return rows.filter(
    (r) => r.atrMultipleSameSide != null && r.atrMultipleSameSide >= minAtr && r.barsSincePrevSameSide != null && r.barsSincePrevSameSide >= minBars
  );
}
function filterStructuralLayerRows(rows, minAtr, minBars) {
  return relabelStructuralSequence(modelD(rows, minAtr, minBars));
}

// src/opportunity-radar/opportunity-radar-bullish-reclaim-research.ts
var STRUCTURAL_D1_0_12 = { minAtr: 1, minBars: 12 };
var RECLAIM_FORWARD_HORIZONS = [1, 2, 3, 6, 12, 24];
var RECLAIM_SUCCESS_ATR = [0.5, 1, 1.5, 2];
var DIP_LOOKBACK_BARS = [5, 8, 12, 20];
var STRONG_BODY_ATR_THRESHOLDS = [0.1, 0.2, 0.3];
var DEMAND_PROXIMITY_ATR = [0.25, 0.5, 1];
var RECLAIM_MIN_G_INDEX = 48;
function reclaimCandidateId(symbol, gIndex) {
  return `OR_RECLAIM_${symbol}_4H_origin_${gIndex}`;
}
function atrValueFromSeries(series, idx) {
  const v = series[idx];
  return v != null && isFinite(v) && v > 0 ? v : null;
}
function atrAt3(candles, idx) {
  const atr = computeAtrSeries([...candles], OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod);
  return atrValueFromSeries(atr, idx);
}
function lookupAtr(ctx, candles, idx) {
  if (ctx && candles.length === ctx.candleCount && idx < ctx.series.length) {
    return atrValueFromSeries(ctx.series, idx);
  }
  return atrAt3(candles, idx);
}
function isBearishCandle(c) {
  return c.close < c.open;
}
function isBullishCandle(c) {
  return c.close > c.open;
}
function wickReclaim(r, g) {
  return g.high > r.high;
}
function closeReclaim(r, g) {
  return g.close > r.high;
}
function candleMetrics(g, atr) {
  const body = Math.abs(g.close - g.open);
  const range = g.high - g.low;
  const bodyRatio = range > 0 ? body / range : 0;
  const closeLocation = range > 0 ? (g.close - g.low) / range : 0.5;
  return {
    bodyATR: atr > 0 ? body / atr : 0,
    rangeATR: atr > 0 ? range / atr : 0,
    bodyRatio,
    closeLocation
  };
}
function computeDeclineBeforeR(candles, rIndex, lookback, atr) {
  if (rIndex < 1 || atr <= 0) {
    return null;
  }
  const start = Math.max(0, rIndex - lookback);
  let hi = -Infinity;
  for (let i = start; i <= rIndex; i++) {
    hi = Math.max(hi, candles[i].high);
  }
  return (hi - candles[rIndex].close) / atr;
}
function demandContextAtBar(symbol, candles, gIndex, price, atr) {
  const slice = candles.slice(0, gIndex + 1);
  const zones = detectSupplyDemandCandidates(symbol, "4H", slice).filter(
    (z) => z.type === "DEMAND" && z.lifecycleState !== "BROKEN" && z.lifecycleState !== "EXPIRED"
  );
  let nearest = null;
  let nearestDist = Infinity;
  for (const z of zones) {
    const inside = price >= z.zoneLower && price <= z.zoneUpper;
    const dist = inside ? 0 : Math.min(Math.abs(price - z.zoneLower), Math.abs(price - z.zoneUpper));
    if (dist < nearestDist) {
      nearestDist = dist;
      nearest = z;
    }
  }
  const distAtr = atr > 0 ? nearestDist / atr : null;
  const proximity = {};
  for (const t of DEMAND_PROXIMITY_ATR) {
    proximity[String(t)] = distAtr != null && distAtr <= t;
  }
  return {
    demandInside: nearestDist === 0,
    demandNearestDistanceATR: distAtr,
    demandZoneId: nearest?.candidateId ?? null,
    demandProximity: proximity
  };
}
function mslAndStructuralLowAtBar(candles, gIndex, atrContext) {
  const slice = candles.slice(0, gIndex + 1);
  const E = gIndex;
  const snap = buildMarketStructureSnapshotAtBar({
    candles: [...slice],
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG
  });
  const lows = snap.confirmedSwings.filter((s) => s.type === "LOW");
  const lastMslLow = lows.length ? lows[lows.length - 1] : null;
  const atr = lookupAtr(atrContext, candles, E) ?? atrAt3(slice, E) ?? 1;
  const price = slice[E].close;
  const mslDist = lastMslLow != null ? Math.abs(price - lastMslLow.price) / atr : null;
  const rows = buildMslBaselineRowsFromSnapshot(snap, slice);
  const structural = filterStructuralLayerRows(
    rows,
    STRUCTURAL_D1_0_12.minAtr,
    STRUCTURAL_D1_0_12.minBars
  );
  const structLows = structural.filter((r) => r.type === "LOW");
  const lastStruct = structLows.length ? structLows[structLows.length - 1] : null;
  const structDist = lastStruct != null ? Math.abs(price - lastStruct.price) / atr : null;
  return {
    mslLowPrice: lastMslLow?.price ?? null,
    mslDistanceAtr: mslDist,
    structuralLowPrice: lastStruct?.price ?? null,
    structuralDistanceAtr: structDist
  };
}
function buildDipContext(symbol, candles, rIndex, gIndex, options) {
  const includeDemand = options?.includeDemand !== false;
  const atrContext = options?.atrContext;
  const atrR = lookupAtr(atrContext, candles, rIndex) ?? lookupAtr(atrContext, candles, gIndex) ?? 1;
  const dipA = {};
  let bestDecline = null;
  let bestLb = null;
  for (const lb of DIP_LOOKBACK_BARS) {
    const d = computeDeclineBeforeR(candles, rIndex, lb, atrR);
    dipA[String(lb)] = d != null && d >= 0.35;
    if (d != null && (bestDecline == null || d > bestDecline)) {
      bestDecline = d;
      bestLb = lb;
    }
  }
  const lows = mslAndStructuralLowAtBar(candles, gIndex, atrContext);
  const demand = includeDemand ? demandContextAtBar(symbol, candles, gIndex, candles[gIndex].close, atrR) : {
    demandInside: false,
    demandNearestDistanceATR: null,
    demandZoneId: null,
    demandProximity: Object.fromEntries(DEMAND_PROXIMITY_ATR.map((t) => [String(t), false]))
  };
  return {
    declineLookbackBars: bestLb,
    declineATR: bestDecline,
    dipModelA: dipA,
    distanceToMslSwingLowATR: lows.mslDistanceAtr,
    mslSwingLowPrice: lows.mslLowPrice,
    withinMslLow1Atr: lows.mslDistanceAtr != null && lows.mslDistanceAtr <= 1,
    ...demand,
    distanceToStructuralLowATR: lows.structuralDistanceAtr,
    structuralLowPrice: lows.structuralLowPrice,
    withinStructuralLow1Atr: lows.structuralDistanceAtr != null && lows.structuralDistanceAtr <= 1
  };
}
function rangePosition(candles, gIndex, window) {
  const start = Math.max(0, gIndex - window + 1);
  let hi = -Infinity;
  let lo = Infinity;
  for (let i = start; i <= gIndex; i++) {
    hi = Math.max(hi, candles[i].high);
    lo = Math.min(lo, candles[i].low);
  }
  if (hi <= lo) {
    return null;
  }
  return (candles[gIndex].close - lo) / (hi - lo);
}
function walkForwardPath(candles, gIndex, origin, atr, horizon) {
  let mfe = 0;
  let mae = 0;
  const end = Math.min(candles.length - 1, gIndex + horizon);
  for (let i = gIndex + 1; i <= end; i++) {
    mfe = Math.max(mfe, candles[i].high - origin);
    mae = Math.max(mae, origin - candles[i].low);
  }
  const last = candles[end];
  return {
    mfe,
    mae,
    closeHigher: last != null && last.close > origin
  };
}
function adverseBeforeTarget(candles, gIndex, origin, atr, horizon, targetAtr, adverseAtr) {
  const end = Math.min(candles.length - 1, gIndex + horizon);
  for (let i = gIndex + 1; i <= end; i++) {
    const lowAdverse = origin - candles[i].low >= adverseAtr * atr;
    const highFav = candles[i].high - origin >= targetAtr * atr;
    if (lowAdverse && !highFav) {
      return true;
    }
    if (highFav) {
      return false;
    }
    if (lowAdverse) {
      return true;
    }
  }
  return false;
}
function classifyReversalQualityT12(forwardT12) {
  if (!forwardT12 || forwardT12.mfeATR == null) {
    return "FAILED_REVERSAL";
  }
  const mfe = forwardT12.mfeATR;
  const mae = forwardT12.maeATR ?? 0;
  if (mfe >= 1.5 && mae < 1) {
    return "STRONG_REVERSAL";
  }
  if (mfe >= 1 && mae < 1) {
    return "VALID_REVERSAL";
  }
  if (mfe >= 0.5) {
    return "WEAK_REVERSAL";
  }
  return "FAILED_REVERSAL";
}
function measureForwardOutcomes(candles, gIndex, origin, atr) {
  return RECLAIM_FORWARD_HORIZONS.map((horizon) => {
    const { mfe, mae, closeHigher } = walkForwardPath(candles, gIndex, origin, atr, horizon);
    const successByAtr = {};
    const adverseFirstByAtr = {};
    for (const t of RECLAIM_SUCCESS_ATR) {
      successByAtr[String(t)] = atr > 0 && mfe / atr >= t;
    }
    for (const t of RECLAIM_SUCCESS_ATR) {
      adverseFirstByAtr[String(t)] = adverseBeforeTarget(
        candles,
        gIndex,
        origin,
        atr,
        horizon,
        t,
        1
      );
    }
    return {
      horizon,
      mfe,
      mfeATR: atr > 0 ? mfe / atr : null,
      mae,
      maeATR: atr > 0 ? mae / atr : null,
      closeHigher,
      successByAtr,
      adverseFirstByAtr
    };
  });
}
function detectBullishReclaimCandidates(options) {
  const { symbol, candles } = options;
  const maxG = options.maxGIndex ?? candles.length - 1 - Math.max(...RECLAIM_FORWARD_HORIZONS);
  const out = [];
  const atrContext = {
    series: computeAtrSeries(
      [...candles],
      OPPORTUNITY_RADAR_SWING_CONFIG.atrPeriod
    ),
    candleCount: candles.length
  };
  for (let r = RECLAIM_MIN_G_INDEX - 1; r < maxG; r++) {
    const R = candles[r];
    const G = candles[r + 1];
    if (!isBearishCandle(R) || !isBullishCandle(G)) {
      continue;
    }
    const gIndex = r + 1;
    const atr = lookupAtr(atrContext, candles, gIndex);
    if (atr == null) {
      continue;
    }
    const metrics = candleMetrics(G, atr);
    const dip = buildDipContext(symbol, candles, r, gIndex, {
      includeDemand: options.includeDemandContext !== false,
      atrContext
    });
    const origin = G.close;
    const forward = measureForwardOutcomes(candles, gIndex, origin, atr);
    const t12 = forward.find((f) => f.horizon === 12);
    const quality = classifyReversalQualityT12(t12);
    const rangePos = rangePosition(candles, gIndex, 80);
    const variants = [];
    if (wickReclaim(R, G)) {
      variants.push({ variant: "WICK_RECLAIM", bodyMin: null });
    }
    if (closeReclaim(R, G)) {
      variants.push({ variant: "CLOSE_RECLAIM", bodyMin: null });
      for (const thr of STRONG_BODY_ATR_THRESHOLDS) {
        if (metrics.bodyATR >= thr) {
          variants.push({ variant: "STRONG_CLOSE_BODY", bodyMin: thr });
        }
      }
    }
    for (const v of variants) {
      out.push({
        candidateId: reclaimCandidateId(symbol, gIndex) + (v.bodyMin != null ? `_b${v.bodyMin}` : `_${v.variant}`),
        symbol,
        timeframe: "4H",
        rIndex: r,
        gIndex,
        variant: v.variant,
        strongBodyMinAtr: v.bodyMin,
        rOpen: R.open,
        rHigh: R.high,
        rLow: R.low,
        rClose: R.close,
        gOpen: G.open,
        gHigh: G.high,
        gLow: G.low,
        gClose: G.close,
        atrAtG: atr,
        candleMetrics: metrics,
        rangePositionInWindow: rangePos,
        dip,
        forward,
        reversalQualityT12: quality
      });
    }
  }
  return out;
}
function reclaimHasDipContext(c) {
  return c.dip.dipModelA["8"] === true || c.dip.dipModelA["12"] === true;
}
function reclaimNearMeaningfulLow(c) {
  return c.dip.withinMslLow1Atr || c.dip.withinStructuralLow1Atr;
}
function reclaimNearRangeLow(c) {
  return c.rangePositionInWindow != null && c.rangePositionInWindow <= 0.35;
}
function filterCloseReclaimOnly(rows) {
  return rows.filter((c) => c.variant === "CLOSE_RECLAIM");
}

// src/opportunity-radar/opportunity-radar-bullish-reclaim-phase12-validation.ts
var PHASE12_FILTER_TIERS = [
  {
    tierId: "T0_CLOSE_ONLY",
    label: "Close reclaim only",
    usesDemandAsPositiveFilter: false,
    predicate: (c) => c.variant === "CLOSE_RECLAIM"
  },
  {
    tierId: "T1_CLOSE_DIP",
    label: "Close + dip (8/12 bar decline)",
    usesDemandAsPositiveFilter: false,
    predicate: (c) => c.variant === "CLOSE_RECLAIM" && reclaimHasDipContext(c)
  },
  {
    tierId: "T2_CLOSE_DIP_LOW",
    label: "Close + dip + (MSL or structural low \u22641 ATR)",
    usesDemandAsPositiveFilter: false,
    predicate: (c) => c.variant === "CLOSE_RECLAIM" && reclaimHasDipContext(c) && reclaimNearMeaningfulLow(c)
  },
  {
    tierId: "T3_CLOSE_DIP_LOW_RANGE",
    label: "T2 + range position \u22640.35",
    usesDemandAsPositiveFilter: false,
    predicate: (c) => c.variant === "CLOSE_RECLAIM" && reclaimHasDipContext(c) && reclaimNearMeaningfulLow(c) && reclaimNearRangeLow(c)
  }
];
function detectReclaimOnEvaluationBar(symbol, candles) {
  const E = closedEvaluationBarIndex(candles.length);
  if (E < 2) {
    return null;
  }
  const R = candles[E - 1];
  const G = candles[E];
  if (!isBearishCandle(R) || !isBullishCandle(G) || !closeReclaim(R, G)) {
    return null;
  }
  const atG = detectBullishReclaimCandidates({
    symbol,
    candles,
    maxGIndex: E,
    includeDemandContext: false
  }).find((c) => c.gIndex === E && c.variant === "CLOSE_RECLAIM");
  return atG ?? null;
}
function highestMatchedTier(c) {
  for (let i = PHASE12_FILTER_TIERS.length - 1; i >= 0; i--) {
    const t = PHASE12_FILTER_TIERS[i];
    if (t.predicate(c)) {
      return t.tierId;
    }
  }
  return null;
}
function buildDescriptiveHeadline(tier) {
  if (!tier) {
    return null;
  }
  const map = {
    T0_CLOSE_ONLY: "4H descriptive: adjacent close reclaimed prior bearish high (unfiltered).",
    T1_CLOSE_DIP: "4H descriptive: close reclaim after recent decline.",
    T2_CLOSE_DIP_LOW: "4H descriptive: close reclaim near MSL or structural swing low after decline.",
    T3_CLOSE_DIP_LOW_RANGE: "4H descriptive: close reclaim at range lows near structural support after decline."
  };
  return map[tier];
}

// src/opportunity-radar/opportunity-radar-bullish-reclaim-descriptive-panel.ts
var OR_BULLISH_RECLAIM_DESCRIPTIVE_PANEL_SCHEMA = "OR_BULLISH_RECLAIM_DESCRIPTIVE_PANEL_V1";
var OR_RECLAIM_DESCRIPTIVE_PANEL_FLAG = "orReclaimDescriptivePanelEnabled";
var RECLAIM_PANEL_FORBIDDEN_TOKENS = [
  "BUY",
  "LONG",
  "ENTRY",
  "SL",
  "TP",
  "RR",
  "SIGNAL",
  "WATCH",
  "IMPORTANT"
];
var RECLAIM_HISTORICAL_DOT_COLOR = "#e8b84a";
function buildHistoricalReclaimChartMarkers(symbol, candles4h, panelEnabled) {
  if (!panelEnabled || !candles4h.length) {
    return [];
  }
  return filterCloseReclaimOnly(
    detectBullishReclaimCandidates({
      symbol,
      candles: candles4h,
      includeDemandContext: false
    })
  ).map((c) => ({
    type: "RECLAIM_HISTORICAL",
    gIndex: c.gIndex,
    gTimeSec: Math.floor(candles4h[c.gIndex].time / 1e3),
    tooltip: "Bullish Reclaim \u2014 historical detection"
  }));
}
function tierLabel(tierId) {
  if (!tierId) {
    return null;
  }
  return PHASE12_FILTER_TIERS.find((t) => t.tierId === tierId)?.label ?? tierId;
}
function assertNoForbiddenReclaimPanelCopy(lines) {
  const blob = lines.join(" ").toUpperCase();
  for (const token of RECLAIM_PANEL_FORBIDDEN_TOKENS) {
    if (new RegExp(`\\b${token}\\b`).test(blob)) {
      throw new Error(`Forbidden reclaim panel token: ${token}`);
    }
  }
}
function buildBullishReclaimDescriptivePanelModel(input) {
  const policyNotes = [
    "Descriptive research panel only \u2014 not an alert or trade directive.",
    "Demand proximity is not used as a positive filter (Phase 12 negative control).",
    "Filtered tiers are not validated as superior outcome filters on extended history."
  ];
  const disclaimer = "DESCRIBES price action only. Manual review required. Not a trading recommendation or automated alert.";
  if (!input.candles4h.length) {
    return {
      schemaVersion: OR_BULLISH_RECLAIM_DESCRIPTIVE_PANEL_SCHEMA,
      productionImplementationAllowed: false,
      panelEnabled: input.panelEnabled,
      symbol: input.symbol,
      status: "INSUFFICIENT_DATA",
      tierId: null,
      tierLabel: null,
      headline: null,
      bullets: ["4H candles unavailable."],
      disclaimer,
      candidateId: null,
      metrics: {
        declineATR: null,
        distanceToMslSwingLowATR: null,
        distanceToStructuralLowATR: null,
        rangePositionInWindow: null,
        bodyATR: null,
        rHigh: null,
        gClose: null
      },
      chartMarkers: null,
      policyNotes
    };
  }
  if (!input.panelEnabled) {
    return {
      schemaVersion: OR_BULLISH_RECLAIM_DESCRIPTIVE_PANEL_SCHEMA,
      productionImplementationAllowed: false,
      panelEnabled: false,
      symbol: input.symbol,
      status: "INACTIVE",
      tierId: null,
      tierLabel: null,
      headline: null,
      bullets: ["Enable \u201C4H Bullish Reclaim (research)\u201D in the toolbar to view this panel."],
      disclaimer,
      candidateId: null,
      metrics: {
        declineATR: null,
        distanceToMslSwingLowATR: null,
        distanceToStructuralLowATR: null,
        rangePositionInWindow: null,
        bodyATR: null,
        rHigh: null,
        gClose: null
      },
      chartMarkers: null,
      policyNotes
    };
  }
  const live = detectReclaimOnEvaluationBar(input.symbol, input.candles4h);
  if (!live) {
    return {
      schemaVersion: OR_BULLISH_RECLAIM_DESCRIPTIVE_PANEL_SCHEMA,
      productionImplementationAllowed: false,
      panelEnabled: true,
      symbol: input.symbol,
      status: "INACTIVE",
      tierId: null,
      tierLabel: null,
      headline: null,
      bullets: [
        "Latest closed 4H bar is not an adjacent CLOSE_RECLAIM pattern (bearish R \u2192 bullish G, G.close > R.high)."
      ],
      disclaimer,
      candidateId: null,
      metrics: {
        declineATR: null,
        distanceToMslSwingLowATR: null,
        distanceToStructuralLowATR: null,
        rangePositionInWindow: null,
        bodyATR: null,
        rHigh: null,
        gClose: null
      },
      chartMarkers: null,
      policyNotes
    };
  }
  const tierId = highestMatchedTier(live);
  const bullets = [
    `Pattern: bearish candle then bullish candle; close reclaimed prior high (CLOSE_RECLAIM).`,
    `Tier stack: ${tierLabel(tierId) ?? "T0 only"}.`,
    reclaimHasDipContext(live) ? "Recent decline context present (8/12-bar dip model)." : "No 8/12-bar dip context on decline model.",
    reclaimNearMeaningfulLow(live) ? "Near MSL and/or D1.0_12 structural low (\u22641 ATR)." : "Not within 1 ATR of last MSL or structural low."
  ];
  if (live.rangePositionInWindow != null) {
    bullets.push(`Range position (80-bar window): ${(live.rangePositionInWindow * 100).toFixed(0)}%.`);
  }
  const headline = buildDescriptiveHeadline(tierId);
  assertNoForbiddenReclaimPanelCopy([headline ?? "", ...bullets, disclaimer]);
  const R = input.candles4h[live.rIndex];
  const G = input.candles4h[live.gIndex];
  return {
    schemaVersion: OR_BULLISH_RECLAIM_DESCRIPTIVE_PANEL_SCHEMA,
    productionImplementationAllowed: false,
    panelEnabled: true,
    symbol: input.symbol,
    status: "ACTIVE",
    tierId,
    tierLabel: tierLabel(tierId),
    headline,
    bullets,
    disclaimer,
    candidateId: live.candidateId,
    metrics: {
      declineATR: live.dip.declineATR,
      distanceToMslSwingLowATR: live.dip.distanceToMslSwingLowATR,
      distanceToStructuralLowATR: live.dip.distanceToStructuralLowATR,
      rangePositionInWindow: live.rangePositionInWindow,
      bodyATR: live.candleMetrics.bodyATR,
      rHigh: R.high,
      gClose: G.close
    },
    chartMarkers: {
      rIndex: live.rIndex,
      gIndex: live.gIndex,
      rTimeSec: Math.floor(R.time / 1e3),
      gTimeSec: Math.floor(G.time / 1e3),
      rHigh: R.high,
      gClose: G.close
    },
    policyNotes
  };
}
function buildReclaimLongReviewSupplementLine(model) {
  if (!model.panelEnabled || model.status !== "ACTIVE" || !model.headline) {
    return null;
  }
  return model.headline;
}

// src/opportunity-radar/opportunity-radar-bullish-reclaim-watch-list.ts
init_opportunity_radar_config();
var OR_BULLISH_RECLAIM_WATCH_LIST_SCHEMA = "OR_BULLISH_RECLAIM_WATCH_LIST_V1";
function formatReclaimBarLocalParts(timeMs) {
  return {
    reclaimDateLocal: formatOpportunityDateLocal(timeMs),
    reclaimTimeLocal: formatOpportunityTimeLocal(timeMs)
  };
}
function coinDisplayLabelFromSymbol(symbol) {
  return symbol.replace(/USDT$/, "");
}
function selectLatestCloseReclaimCandidate(candidates) {
  if (!candidates.length) {
    return null;
  }
  return candidates.reduce((best, c) => c.gIndex > best.gIndex ? c : best);
}
function buildBullishReclaim4hWatchList(candles4hBySymbol, panelEnabled) {
  const emptyMessage = "No 4H Bullish Reclaim detected in the loaded data.";
  const disclaimer = "Manual inspection aid only \u2014 a reclaim was detected in loaded 4H history; not a trade instruction.";
  if (!panelEnabled) {
    return {
      schemaVersion: OR_BULLISH_RECLAIM_WATCH_LIST_SCHEMA,
      productionImplementationAllowed: false,
      panelEnabled: false,
      timeframeId: "4H",
      rows: [],
      emptyMessage,
      disclaimer
    };
  }
  const rows = [];
  for (const symbol of OPPORTUNITY_RADAR_SYMBOLS) {
    const candles4h = candles4hBySymbol[symbol];
    if (!candles4h?.length) {
      continue;
    }
    const close = filterCloseReclaimOnly(
      detectBullishReclaimCandidates({
        symbol,
        candles: candles4h,
        includeDemandContext: false
      })
    );
    const latest = selectLatestCloseReclaimCandidate(close);
    if (!latest) {
      continue;
    }
    const G = candles4h[latest.gIndex];
    if (!G) {
      continue;
    }
    const { reclaimDateLocal, reclaimTimeLocal } = formatReclaimBarLocalParts(G.time);
    rows.push({
      symbol,
      timeframeId: "4H",
      gIndex: latest.gIndex,
      reclaimTimeMs: G.time,
      reclaimPrice: G.close,
      reclaimDateLocal,
      reclaimTimeLocal
    });
  }
  rows.sort((a, b) => b.reclaimTimeMs - a.reclaimTimeMs);
  return {
    schemaVersion: OR_BULLISH_RECLAIM_WATCH_LIST_SCHEMA,
    productionImplementationAllowed: false,
    panelEnabled: true,
    timeframeId: "4H",
    rows,
    emptyMessage,
    disclaimer
  };
}

// src/browser/opportunity-radar-bullish-reclaim-panel.ts
function escapeHtml3(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function renderBullishReclaimDescriptivePanelHtml(model) {
  const statusCls = model.status === "ACTIVE" ? "or-reclaim-active" : model.status === "INSUFFICIENT_DATA" ? "or-reclaim-warn" : "or-reclaim-muted";
  const tier = model.tierId != null ? `<p class="or-reclaim-tier"><span class="or-reclaim-badge">${escapeHtml3(model.tierId)}</span> ${escapeHtml3(model.tierLabel ?? "")}</p>` : "";
  const headline = model.headline ? `<p class="or-reclaim-headline">${escapeHtml3(model.headline)}</p>` : "";
  const bullets = model.bullets.map((b) => `<li>${escapeHtml3(b)}</li>`).join("");
  const policies = model.policyNotes.map((p) => `<li class="or-muted">${escapeHtml3(p)}</li>`).join("");
  const metrics = [
    model.metrics.declineATR != null ? `Decline ATR: ${model.metrics.declineATR.toFixed(2)}` : null,
    model.metrics.distanceToMslSwingLowATR != null ? `MSL low dist ATR: ${model.metrics.distanceToMslSwingLowATR.toFixed(2)}` : null,
    model.metrics.distanceToStructuralLowATR != null ? `Structural low dist ATR: ${model.metrics.distanceToStructuralLowATR.toFixed(2)}` : null,
    model.metrics.bodyATR != null ? `G body ATR: ${model.metrics.bodyATR.toFixed(2)}` : null
  ].filter(Boolean).join(" \xB7 ");
  return `<section class="or-panel or-reclaim-panel ${statusCls}" aria-label="Bullish reclaim descriptive watch 4H" data-or-reclaim-panel="true">
    <header class="or-reclaim-header">
      <h3>4H Bullish Reclaim \u2014 Descriptive Watch</h3>
      <p class="or-muted or-reclaim-research-tag">Research panel \xB7 not an alert</p>
    </header>
    ${tier}
    ${headline}
    <ul class="or-reclaim-bullets">${bullets}</ul>
    ${metrics ? `<p class="or-muted or-reclaim-metrics">${escapeHtml3(metrics)}</p>` : ""}
    ${model.candidateId ? `<p class="or-muted or-reclaim-id">${escapeHtml3(model.candidateId)}</p>` : ""}
    <p class="or-reclaim-disclaimer"><strong>${escapeHtml3(model.disclaimer)}</strong></p>
    <ul class="or-reclaim-policy">${policies}</ul>
  </section>`;
}
function renderReclaimLongReviewSupplementHtml(line) {
  return `<p class="or-muted or-reclaim-l2">${escapeHtml3(line)}</p>`;
}
function renderBullishReclaim4hWatchListHtml(model, selectedSymbol2 = null) {
  if (!model.panelEnabled) {
    return "";
  }
  const body = model.rows.length === 0 ? `<p class="or-muted">${escapeHtml3(model.emptyMessage)}</p>` : `<table class="or-reclaim-watch-table">
    <thead><tr>
      <th scope="col">Coin</th>
      <th scope="col">Reclaim Date</th>
      <th scope="col">Reclaim Time</th>
      <th scope="col">Reclaim Price</th>
    </tr></thead>
    <tbody>${model.rows.map((r) => {
    const sel = r.symbol === selectedSymbol2 ? " or-table-row-selected" : "";
    return `<tr class="or-table-row${sel}" data-or-symbol="${escapeHtml3(r.symbol)}" tabindex="0">
        <td><strong>${escapeHtml3(coinDisplayLabelFromSymbol(r.symbol))}</strong></td>
        <td>${escapeHtml3(r.reclaimDateLocal)}</td>
        <td>${escapeHtml3(r.reclaimTimeLocal)}</td>
        <td>${escapeHtml3(
      r.reclaimPrice.toLocaleString(void 0, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 6
      })
    )}</td>
      </tr>`;
  }).join("")}</tbody></table>`;
  return `<section class="or-panel or-reclaim-watch-panel" aria-label="4H Bullish Reclaim watch list" data-or-reclaim-watch-list="true">
    <header class="or-reclaim-header">
      <h3>OR Bullish Reclaim \u2014 4H Watch List</h3>
      <p class="or-muted or-reclaim-research-tag">Loaded 4H history \xB7 inspect chart manually \xB7 not an alert</p>
    </header>
    ${body}
    <p class="or-reclaim-disclaimer or-muted">${escapeHtml3(model.disclaimer)}</p>
  </section>`;
}

// src/browser/opportunity-radar-page.ts
function renderLongReviewForDetail(symbol, input) {
  const resolved = resolveLongReviewStructuralSnapshot({
    symbol,
    current: input.current,
    row: input.row,
    alert: input.alert,
    candlesByTf: input.candlesByTf
  });
  return renderLongManualReviewHtml(resolved.snapshot, {
    longContextUnavailable: resolved.longContextUnavailable
  });
}
function renderReclaimLongReviewSupplement(symbol, options) {
  if (!options?.reclaimDescriptivePanelEnabled) {
    return "";
  }
  const candles4h = options.candlesByTf?.["4H"] ?? [];
  if (!candles4h.length) {
    return "";
  }
  const model = buildBullishReclaimDescriptivePanelModel({
    symbol,
    candles4h,
    panelEnabled: true
  });
  const line = buildReclaimLongReviewSupplementLine(model);
  return line ? `<section class="or-panel or-reclaim-l2" aria-label="4H reclaim descriptive note">${renderReclaimLongReviewSupplementHtml(line)}</section>` : "";
}
function renderReclaimPanelBlock(symbol, options) {
  const candles4h = options?.candlesByTf?.["4H"] ?? [];
  const model = buildBullishReclaimDescriptivePanelModel({
    symbol,
    candles4h,
    panelEnabled: options?.reclaimDescriptivePanelEnabled === true
  });
  return renderBullishReclaimDescriptivePanelHtml(model);
}
function escapeHtml4(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function trendClass2(trend) {
  return trend === "BULLISH" ? "or-trend-bull" : trend === "BEARISH" ? "or-trend-bear" : "or-trend-neut";
}
function trendBadgeHtml(trend) {
  const cls = trendClass2(trend);
  return `<span class="or-trend ${cls}" title="${escapeHtml4(trend)}">${escapeHtml4(trend)}</span>`;
}
function trendCell(trend) {
  if (trend === null) {
    return `<span class="or-trend or-trend-err">ERR</span>`;
  }
  return `<span class="or-trend ${trendClass2(trend)}">${escapeHtml4(formatTrendCompact(trend))}</span>`;
}
function formatTfLocationLine(t, style) {
  if (!t.location) {
    return "Location: \u2014";
  }
  const classification = style === "alert" ? t.location.classification.replace(/_STRUCTURE_REGION/g, "").replace(/_/g, " ") : t.location.classification;
  return `${t.location.timeframeId} ${classification} \xB7 SH ${t.location.referenceSh ?? "\u2014"} \xB7 SL ${t.location.referenceSl ?? "\u2014"}`;
}
function renderTfStructureCard(tf, t, locationStyle) {
  const trend = t.trendContext;
  const cardTrendCls = trend === "BULLISH" ? "or-tf-card-bull" : trend === "BEARISH" ? "or-tf-card-bear" : "or-tf-card-neut";
  const loc = formatTfLocationLine(t, locationStyle);
  return `<div class="or-tf-card ${cardTrendCls}">
    <div class="or-tf-card-head">
      <h4 class="or-tf-card-label">${tf}</h4>
      ${trendBadgeHtml(trend)}
    </div>
    <p class="or-tf-card-summary">${escapeHtml4(t.summaryLine)}</p>
    <p class="or-muted or-tf-card-meta">${escapeHtml4(loc)}</p>
    <p class="or-muted or-tf-card-meta">${escapeHtml4(t.liquiditySummary)}</p>
  </div>`;
}
function renderMtfStructureGroupsHtml(snap, locationStyle) {
  const htfCards = ["4H", "1H"].map((tf) => renderTfStructureCard(tf, snap.timeframes[tf], locationStyle)).join("");
  const ltfCards = ["15M", "5M"].map((tf) => renderTfStructureCard(tf, snap.timeframes[tf], locationStyle)).join("");
  return `<div class="or-mtf-structure">
    <div class="or-mtf-group" aria-label="4H and 1H structure">
      <div class="or-mtf-group-grid">${htfCards}</div>
    </div>
    <div class="or-mtf-group" aria-label="15M and 5M structure">
      <div class="or-mtf-group-grid">${ltfCards}</div>
    </div>
  </div>`;
}
var FILTER_BUTTONS = [
  { id: "ALL", label: "ALL" },
  { id: "SETUP_DEVELOPING", label: "DEVELOPING" },
  { id: "WATCH", label: "WATCH" },
  { id: "IMPORTANT", label: "IMPORTANT" },
  { id: "HIGH_ATTENTION", label: "HIGH ATTENTION" },
  { id: "HTF_STRUCTURE_TRANSITION", label: "4H TRANSITION" },
  { id: "HTF_STRUCTURE_LEG_FORMING", label: "4H LEG FORMING" }
];
function renderRadarOverviewHtml(model, selectedSymbol2, activeFilter2, marketContext = null, reclaimWatchList = null) {
  const visible = filterOverviewRows(model.rows, activeFilter2);
  const rowsHtml = visible.map((row) => {
    const sel = row.symbol === selectedSymbol2 ? " or-table-row-selected" : "";
    const opp = formatOpportunityLevelLabel(row.currentOpportunityLevel);
    const oppCls = row.currentOpportunityLevel === "SETUP_DEVELOPING" ? "or-opp-developing" : row.currentOpportunityLevel ? "or-opp-active" : "or-opp-none";
    const errMsg = row.scanError?.trim() ?? "";
    const errHint = errMsg.length > 72 ? `${errMsg.slice(0, 72)}\u2026` : errMsg;
    const statusNote = row.scanStatus === "DATA_ERROR" ? `<span class="or-data-err" title="${escapeHtml4(errMsg || "fetch failed")}">DATA ERROR</span>${errHint ? `<br><span class="or-muted or-scan-err-hint">${escapeHtml4(errHint)}</span>` : ""}` : "";
    return `<tr class="or-table-row${sel}" data-or-symbol="${escapeHtml4(row.symbol)}" tabindex="0">
        <td><strong>${escapeHtml4(row.coinLabel)}</strong>${statusNote}</td>
        <td>${trendCell(row.trend4h)}</td>
        <td>${trendCell(row.trend1h)}</td>
        <td>${trendCell(row.trend15m)}</td>
        <td>${trendCell(row.trend5m)}</td>
        <td class="${oppCls}">${escapeHtml4(opp)}</td>
        <td>${escapeHtml4(row.mtfContext)}</td>
        <td>${escapeHtml4(row.locationLabel)}</td>
        <td class="or-liq-cell">${escapeHtml4(row.liquidityLabel)}</td>
        <td>${escapeHtml4(row.eventLabel)}</td>
      </tr>`;
  }).join("");
  const filters = FILTER_BUTTONS.map(
    (f) => `<button type="button" class="or-filter-btn${activeFilter2 === f.id ? " or-filter-active" : ""}" data-or-filter="${f.id}">${f.label}</button>`
  ).join("");
  const lastScan = escapeHtml4(formatOpportunityDisplayFromUtcIso(model.lastScanUtc));
  const watchBlock = reclaimWatchList && reclaimWatchList.panelEnabled ? renderBullishReclaim4hWatchListHtml(reclaimWatchList, selectedSymbol2) : "";
  return `
    <header class="or-header">
      <h1>Opportunity Radar</h1>
      <p class="or-sub">MTF market overview \xB7 manual review only \u2014 no orders, no entries, no signals.</p>
      <p class="or-meta">Last scan: <strong>${lastScan}</strong> \xB7 Data status: ${escapeHtml4(model.dataStatus)}</p>
      ${renderCompactMarketContextLine(marketContext)}
      <div class="or-filters">${filters}</div>
    </header>
    ${watchBlock}
    <section class="or-table-section">
      <div class="or-table-wrap">
        <table class="or-mtf-table">
          <thead>
            <tr>
              <th>COIN</th>
              <th>4H</th>
              <th>1H</th>
              <th>15M</th>
              <th>5M</th>
              <th>OPPORTUNITY</th>
              <th>CONTEXT</th>
              <th>LOCATION</th>
              <th>LIQUIDITY</th>
              <th>EVENT</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </section>`;
}
function renderOpportunityDetailHtml(record, current, marketContext = null, options) {
  const snap = record.alertSnapshot;
  const tfBlocks = renderMtfStructureGroupsHtml(snap, "alert");
  const longReview = renderLongReviewForDetail(record.symbol, {
    current: current?.structuralSnapshot,
    row: null,
    alert: snap,
    candlesByTf: options?.candlesByTf
  });
  const reclaimPanel = renderReclaimPanelBlock(record.symbol, options);
  const reclaimL2 = renderReclaimLongReviewSupplement(record.symbol, options);
  const currentBlock = current ? `<section class="or-panel or-current">
        <h3>Current market</h3>
        <p class="or-muted">Evaluated ${escapeHtml4(formatOpportunityDisplayFromUtcIso(current.evaluatedAtUtc))}</p>
        ${renderMtfStructureGroupsHtml(current.structuralSnapshot, "detail")}
      </section>` : "";
  const stageLine = record.alertLevel === "SETUP_DEVELOPING" ? `<p class="or-stage"><strong>Stage: SETUP DEVELOPING</strong> \u2014 potential pullback under HTF setup; manual review only.</p>` : record.alertLevel === "HTF_STRUCTURE_TRANSITION" ? `<p class="or-stage"><strong>Stage: 4H TRANSITION</strong> \u2014 4H structure may be changing; review break and follow-through manually.</p>` : record.alertLevel === "HTF_STRUCTURE_LEG_FORMING" ? `<p class="or-stage"><strong>Stage: 4H LEG FORMING</strong> \u2014 first new structural leg on 4H; trend not yet confirmed by MSL.</p>` : "";
  const htfBreak = snap.htf4hBreak ? `<p class="or-muted">4H break (alert): ref ${snap.htf4hBreak.referenceStructureLabel} @ ${snap.htf4hBreak.referencePrice} \xB7 trigger bar ${snap.htf4hBreak.triggerBarIndex} \xB7 close ${snap.htf4hBreak.triggerClose}</p>` : "";
  const chainLine = record.chainId ? `<p class="or-muted">Chain: ${escapeHtml4(record.chainId)} \xB7 seq ${record.chainSequence ?? 1} \xB7 ${escapeHtml4(record.lifecyclePhase ?? "ACTIVE")}</p>` : "";
  return `
    <section class="or-detail">
      <h2>${escapeHtml4(record.symbol)} \xB7 ${escapeHtml4(formatOpportunityLevelLabel(record.alertLevel))}</h2>
      ${stageLine}
      ${chainLine}
      <p>Type: ${escapeHtml4(record.reviewType)} \xB7 Pattern: ${escapeHtml4(record.patternId.replace(/_/g, " "))}</p>
      <p>${escapeHtml4(record.contextLabel === "COUNTER_TREND" ? "Context: COUNTER-TREND" : "Context: ALIGNED")}</p>
      <div class="or-charts-grid">
        <div id="or-chart-4h" class="or-chart-panel"></div>
        <div id="or-chart-1h" class="or-chart-panel"></div>
        <div id="or-chart-15m" class="or-chart-panel"></div>
        <div id="or-chart-5m" class="or-chart-panel"></div>
      </div>
      ${reclaimPanel}
      ${longReview}
      ${reclaimL2}
      <section class="or-panel">
        <h3>Alert snapshot</h3>
        <p class="or-muted">${escapeHtml4(formatOpportunityDisplayFromUtcIso(record.createdAtUtc))}</p>
        ${htfBreak}
        ${tfBlocks}
      </section>
      ${currentBlock}
      ${renderMarketContextAtReviewPanel(marketContext, false)}
      <section class="or-panel">
        <h3>Why this alert?</h3>
        <p>${escapeHtml4(record.whyGenerated)}</p>
        <p>${escapeHtml4(record.reason)}</p>
      </section>
      <section class="or-panel">
        <h3>What to check?</h3>
        <p>${escapeHtml4(record.whatToCheck)}</p>
        <p class="or-manual"><strong>MANUAL REVIEW</strong> \u2014 you make the final decision.</p>
      </section>
    </section>`;
}
function renderSymbolOverviewDetailHtml(row, current, marketContext = null, options) {
  if (row.latestStoredRecord) {
    return renderOpportunityDetailHtml(
      row.latestStoredRecord,
      current,
      marketContext,
      options
    );
  }
  const snap = row.structuralSnapshot ?? current?.structuralSnapshot;
  if (!snap) {
    return `<section class="or-detail"><h2>${escapeHtml4(row.symbol)}</h2><p class="or-data-err">DATA ERROR \u2014 ${escapeHtml4(row.scanError ?? "unavailable")}</p></section>`;
  }
  const tfBlocks = renderMtfStructureGroupsHtml(snap, "detail");
  const longReview = renderLongReviewForDetail(row.symbol, {
    current: current?.structuralSnapshot,
    row: row.structuralSnapshot,
    alert: null,
    candlesByTf: options?.candlesByTf
  });
  const reclaimPanel = renderReclaimPanelBlock(row.symbol, options);
  const reclaimL2 = renderReclaimLongReviewSupplement(row.symbol, options);
  const liveOpp = formatOpportunityLevelLabel(row.currentOpportunityLevel);
  return `
    <section class="or-detail">
      <h2>${escapeHtml4(row.symbol)} \xB7 Live overview</h2>
      <p>Opportunity: ${escapeHtml4(liveOpp)} \xB7 Context: ${escapeHtml4(row.mtfContext)}</p>
      <p class="or-muted">Location: ${escapeHtml4(row.locationLabel)} \xB7 Event: ${escapeHtml4(row.eventLabel)}</p>
      <div class="or-charts-grid">
        <div id="or-chart-4h" class="or-chart-panel"></div>
        <div id="or-chart-1h" class="or-chart-panel"></div>
        <div id="or-chart-15m" class="or-chart-panel"></div>
        <div id="or-chart-5m" class="or-chart-panel"></div>
      </div>
      ${reclaimPanel}
      ${longReview}
      ${reclaimL2}
      <section class="or-panel">
        <h3>Current structure</h3>
        ${tfBlocks}
      </section>
      ${renderMarketContextAtReviewPanel(marketContext, false)}
      <section class="or-panel">
        <h3>What to check?</h3>
        <p>4H \u2192 1H \u2192 15M \u2192 5M alignment, location per timeframe, liquidity context, and whether a pullback setup is developing.</p>
        <p class="or-manual"><strong>MANUAL REVIEW</strong> \u2014 you make the final decision.</p>
      </section>
    </section>`;
}

// src/opportunity-radar/opportunity-radar-chart-annotations.ts
init_opportunity_radar_structure_visual();
var BULL_LABELS = /* @__PURE__ */ new Set(["HH", "HL"]);
var BEAR_LABELS = /* @__PURE__ */ new Set(["LH", "LL"]);
function structureExplanationText(snap) {
  return structureSummaryHeadline(snap);
}
function barIndexToTimeSec(candles, barIndex) {
  if (barIndex === null || barIndex < 0 || barIndex >= candles.length) {
    return null;
  }
  return Math.floor(candles[barIndex].time / 1e3);
}
function markerSideForRef(ref) {
  if (ref.kind === "SL" || ref.kind === "HL" || ref.kind === "LL") {
    return "low";
  }
  return "high";
}
function pushPairMarkers(markers, connectors, candles, pair, kind) {
  if (!pair) {
    return;
  }
  const prevTime = barIndexToTimeSec(candles, pair.previous.barIndex);
  const latestTime = barIndexToTimeSec(candles, pair.latest.barIndex);
  if (prevTime !== null && pair.previous.price !== null && pair.previous.barIndex !== null) {
    markers.push({
      barIndex: pair.previous.barIndex,
      timeSec: prevTime,
      price: pair.previous.price,
      label: pair.previous.kind === "SH" ? "prev H" : "prev L",
      role: "comparison",
      side: markerSideForRef(pair.previous)
    });
  }
  if (latestTime !== null && pair.latest.price !== null && pair.latest.barIndex !== null) {
    markers.push({
      barIndex: pair.latest.barIndex,
      timeSec: latestTime,
      price: pair.latest.price,
      label: pair.structureLabel,
      role: "latest_labeled",
      side: markerSideForRef(pair.latest)
    });
  }
  if (prevTime !== null && latestTime !== null && pair.previous.price !== null && pair.latest.price !== null) {
    connectors.push({
      kind,
      fromTimeSec: prevTime,
      toTimeSec: latestTime,
      fromPrice: pair.previous.price,
      toPrice: pair.latest.price
    });
  }
}
function buildStructureFoot(snap) {
  const hiLabel = snap.latestHighPair?.structureLabel ?? "\u2014";
  const loLabel = snap.latestLowPair?.structureLabel ?? "\u2014";
  const lastSwingText2 = snap.latestConfirmedSwingType === "HIGH" ? "Last confirmed swing: HIGH" : snap.latestConfirmedSwingType === "LOW" ? "Last confirmed swing: LOW" : "Last confirmed swing: \u2014";
  return {
    structureHeadline: structureSummaryHeadline(snap),
    highPairText: formatPairMetricsLine("High pair", hiLabel, snap.latestHighPairMetrics),
    lowPairText: formatPairMetricsLine("Low pair", loLabel, snap.latestLowPairMetrics),
    activeLegText: formatActiveLegLine(snap.activeLegMetrics),
    trendRuleText: buildTrendDecisionExplanation(snap),
    lastSwingText: lastSwingText2
  };
}
function buildChartAnnotationPlan(snap, candles) {
  const markers = [];
  const connectors = [];
  pushPairMarkers(markers, connectors, candles, snap.latestHighPair, "HIGH_PAIR");
  pushPairMarkers(markers, connectors, candles, snap.latestLowPair, "LOW_PAIR");
  const chochBar = snap.latestChochBarIndex;
  const chochTime = barIndexToTimeSec(candles, chochBar);
  if (chochTime !== null && snap.latestChochDirection) {
    const price = candles[chochBar]?.close ?? candles[chochBar]?.high ?? 0;
    markers.push({
      barIndex: chochBar,
      timeSec: chochTime,
      price,
      label: snap.latestChochDirection === "UP" ? "\u2191 CHoCH" : "\u2193 CHoCH",
      role: "break_event",
      side: snap.latestChochDirection === "UP" ? "high" : "low"
    });
  } else {
    const bosBar = snap.latestBosBarIndex;
    const bosTime = barIndexToTimeSec(candles, bosBar);
    if (bosTime !== null && snap.latestBosDirection) {
      const price = candles[bosBar]?.close ?? candles[bosBar]?.high ?? 0;
      markers.push({
        barIndex: bosBar,
        timeSec: bosTime,
        price,
        label: snap.latestBosDirection === "UP" ? "\u2191 BOS" : "\u2193 BOS",
        role: "break_event",
        side: snap.latestBosDirection === "UP" ? "high" : "low"
      });
    }
  }
  const priceLines = [];
  const loc = snap.location;
  if (loc?.referenceSh != null) {
    priceLines.push({ price: loc.referenceSh, label: "SH", kind: "SH" });
  }
  if (loc?.referenceSl != null) {
    priceLines.push({ price: loc.referenceSl, label: "SL", kind: "SL" });
  }
  return {
    timeframeId: snap.timeframeId,
    trendContext: snap.trendContext,
    explanationText: structureExplanationText(snap),
    markers,
    connectors,
    priceLines,
    structureFoot: buildStructureFoot(snap)
  };
}
function labelColorForStructure(label) {
  if (BULL_LABELS.has(label)) {
    return "bull";
  }
  if (BEAR_LABELS.has(label)) {
    return "bear";
  }
  return "neutral";
}
function significanceEmphasisClass(band) {
  switch (band) {
    case "MICRO":
      return "or-sig-micro";
    case "LOCAL":
      return "or-sig-local";
    case "STRUCTURAL":
      return "or-sig-structural";
    case "EXTENDED":
      return "or-sig-extended";
    default:
      return "or-sig-na";
  }
}

// src/browser/opportunity-radar-supply-demand-renderer.ts
var COLORS = {
  demandFill: "rgba(46, 160, 67, 0.18)",
  demandBorder: "rgba(46, 160, 67, 0.85)",
  supplyFill: "rgba(229, 83, 75, 0.18)",
  supplyBorder: "rgba(229, 83, 75, 0.85)"
};
function strengthBorderWidth(level) {
  switch (level) {
    case "D4_VERY_STRONG":
      return 2.5;
    case "D3_STRONG":
      return 2;
    case "D2_MODERATE":
      return 1.5;
    default:
      return 1;
  }
}
function drawSupplyDemandZones(ctx, width, height, chart, series, candles, zones) {
  ctx.clearRect(0, 0, width, height);
  if (!candles.length || !zones.length) {
    return;
  }
  const lastTime = Math.floor(candles[candles.length - 1].time / 1e3);
  for (const z of zones) {
    const t0 = Math.floor(candles[z.originIndex]?.time ?? candles[z.createdAtBar].time) / 1e3;
    const x0 = chart.timeScale().timeToCoordinate(t0);
    const x1 = chart.timeScale().timeToCoordinate(lastTime);
    const yTop = series.priceToCoordinate(z.zoneUpper);
    const yBot = series.priceToCoordinate(z.zoneLower);
    if (x0 == null || x1 == null || yTop == null || yBot == null) {
      continue;
    }
    const left = Math.min(x0, x1);
    const w = Math.abs(x1 - x0);
    const top = Math.min(yTop, yBot);
    const h = Math.abs(yBot - yTop);
    const demand = z.type === "DEMAND";
    ctx.fillStyle = demand ? COLORS.demandFill : COLORS.supplyFill;
    ctx.fillRect(left, top, w, h);
    ctx.strokeStyle = demand ? COLORS.demandBorder : COLORS.supplyBorder;
    ctx.lineWidth = strengthBorderWidth(z.strengthLevel);
    if (z.bosStateAtCreation === "PRE_BOS" && z.bosStateResolved === "PRE_BOS") {
      ctx.setLineDash([6, 4]);
    } else {
      ctx.setLineDash([]);
    }
    ctx.strokeRect(left, top, w, h);
    ctx.setLineDash([]);
  }
}
function attachSupplyDemandCanvasOverlay(host2, chart, series, candles, getZones) {
  host2.style.position = "relative";
  const canvas = document.createElement("canvas");
  canvas.className = "or-sd-overlay";
  canvas.style.position = "absolute";
  canvas.style.left = "0";
  canvas.style.top = "0";
  canvas.style.pointerEvents = "none";
  canvas.style.zIndex = "2";
  host2.appendChild(canvas);
  const redraw = () => {
    const rect = host2.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    drawSupplyDemandZones(ctx, canvas.width, canvas.height, chart, series, candles, getZones());
  };
  redraw();
  const ro = new ResizeObserver(() => redraw());
  ro.observe(host2);
  return {
    redraw,
    remove: () => {
      ro.disconnect();
      canvas.remove();
    }
  };
}

// src/browser/opportunity-radar-chart-focus.ts
function toggleChartFocus(current, requested) {
  return current === requested ? null : requested;
}
function isChartPanelHiddenInFocus(timeframeId, focus) {
  return focus != null && focus !== timeframeId;
}
function maximizeAriaLabel(timeframeId) {
  return `${timeframeId} grafi\u011Fini b\xFCy\xFCt`;
}
function restoreAriaLabel(timeframeId) {
  return `${timeframeId} grafi\u011Fini k\xFC\xE7\xFClt`;
}

// src/browser/opportunity-radar-chart-export.ts
function buildOpportunityChartPngFileName(symbol, timeframeId, atUtc = /* @__PURE__ */ new Date()) {
  const day = atUtc.toISOString().slice(0, 10);
  const safeSymbol = String(symbol).replace(/[^\w.-]+/g, "_");
  return `opportunity-radar_${safeSymbol}_${timeframeId}_${day}.png`;
}
function compositeChartHostToCanvas(host2) {
  const canvases = host2.querySelectorAll("canvas");
  if (canvases.length === 0) {
    return null;
  }
  const rect = host2.getBoundingClientRect();
  const cssW = Math.max(1, Math.round(rect.width));
  const cssH = Math.max(1, Math.round(rect.height));
  let maxW = cssW;
  let maxH = cssH;
  for (const c of canvases) {
    maxW = Math.max(maxW, c.width);
    maxH = Math.max(maxH, c.height);
  }
  const out = document.createElement("canvas");
  out.width = maxW;
  out.height = maxH;
  const ctx = out.getContext("2d");
  if (!ctx) {
    return null;
  }
  ctx.fillStyle = "#1a222d";
  ctx.fillRect(0, 0, maxW, maxH);
  for (const c of canvases) {
    ctx.drawImage(c, 0, 0, c.width, c.height, 0, 0, maxW, maxH);
  }
  return out;
}
function downloadPngBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
async function canvasToPngBlob(canvas) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}

// src/browser/opportunity-radar-chart-time-format.ts
function opportunityChartTimeMsFromLwc(time) {
  if (typeof time === "number") {
    return time * 1e3;
  }
  return Date.UTC(time.year, time.month - 1, time.day);
}
function formatOpportunityChartLwcTime(time) {
  return formatOpportunityDateTimeLocal(opportunityChartTimeMsFromLwc(time));
}
function formatOpportunityChartLwcTickMark(time, _tickMarkType, _locale) {
  return formatOpportunityDateLocal(opportunityChartTimeMsFromLwc(time));
}

// src/browser/opportunity-radar-charts.ts
var OPPORTUNITY_CHART_HOST_HEIGHT_NORMAL = 220;
var OPPORTUNITY_CHART_DEFAULT_VISIBLE_CANDLES = 60;
function recentCandleLogicalVisibleRange(candleCount, windowSize = OPPORTUNITY_CHART_DEFAULT_VISIBLE_CANDLES) {
  if (candleCount <= 0) {
    return null;
  }
  const bars = Math.min(windowSize, candleCount);
  return {
    from: candleCount - bars,
    to: candleCount - 1
  };
}
function applyLogicalVisibleRange(chart, range) {
  if (!range) {
    chart.timeScale().fitContent();
    return;
  }
  chart.timeScale().setVisibleLogicalRange(range);
}
var COLORS2 = {
  bull: "#6ec9b8",
  bear: "#e88a8a",
  neut: "#8b98a8",
  comparison: "#6a7585",
  break: "#e8b84a",
  sh: "#5b9cf5",
  sl: "#c678dd",
  connectorHigh: "rgba(110, 201, 184, 0.45)",
  connectorLow: "rgba(232, 138, 138, 0.45)"
};
function trendTitleClass(trend) {
  return trend === "BULLISH" ? "or-chart-title-bull" : trend === "BEARISH" ? "or-chart-title-bear" : "or-chart-title-neut";
}
function appendStructureFoot(parent, foot) {
  const el = document.createElement("div");
  el.className = "or-chart-structure-foot";
  const structure = document.createElement("div");
  structure.className = "or-chart-foot-line or-chart-foot-structure";
  structure.textContent = `Structure \xB7 ${foot.structureHeadline}`;
  el.appendChild(structure);
  for (const block of [foot.highPairText, foot.lowPairText, foot.activeLegText]) {
    const lines = block.split("\n");
    const row = document.createElement("div");
    row.className = "or-chart-foot-line";
    const title = document.createElement("span");
    title.className = "or-chart-foot-k";
    title.textContent = `${lines[0]} `;
    const val = document.createElement("span");
    val.className = "or-chart-foot-v";
    val.textContent = lines[1] ?? "";
    const bandMatch = (lines[1] ?? "").match(/\b(MICRO|LOCAL|STRUCTURAL|EXTENDED)\b/);
    if (bandMatch) {
      val.classList.add(significanceEmphasisClass(bandMatch[1]));
    }
    row.appendChild(title);
    row.appendChild(val);
    el.appendChild(row);
  }
  const rule = document.createElement("div");
  rule.className = "or-chart-foot-line or-chart-foot-rule";
  rule.textContent = foot.trendRuleText;
  el.appendChild(rule);
  const last = document.createElement("div");
  last.className = "or-chart-foot-line or-chart-foot-muted";
  last.textContent = foot.lastSwingText;
  el.appendChild(last);
  parent.appendChild(el);
}
function appendReclaimResearchLwcMarkers(lwcMarkers, timeframeId, reclaim, history) {
  if (timeframeId !== "4H") {
    return lwcMarkers;
  }
  const out = [...lwcMarkers];
  if (reclaim) {
    out.push(
      {
        time: reclaim.rTimeSec,
        position: "aboveBar",
        color: "#c678dd",
        shape: "circle",
        text: "R"
      },
      {
        time: reclaim.gTimeSec,
        position: "belowBar",
        color: "#98c379",
        shape: "circle",
        text: "G"
      }
    );
  }
  if (history?.length) {
    for (const h of history) {
      out.push({
        time: h.gTimeSec,
        position: "belowBar",
        color: RECLAIM_HISTORICAL_DOT_COLOR,
        shape: "circle",
        text: ""
      });
    }
  }
  return out;
}
function renderOpportunityCandleChart(container, candles, tfSnapshot, options) {
  container.innerHTML = "";
  container.dataset.orChartTf = tfSnapshot.timeframeId;
  const plan = buildChartAnnotationPlan(tfSnapshot, candles);
  const head = document.createElement("div");
  head.className = "or-chart-head";
  const headMain = document.createElement("div");
  headMain.className = "or-chart-head-main";
  const label = document.createElement("div");
  label.className = `or-chart-title ${trendTitleClass(plan.trendContext)}`;
  label.textContent = `${tfSnapshot.timeframeId} \xB7 ${plan.trendContext}`;
  const sub = document.createElement("div");
  sub.className = "or-chart-sub";
  sub.textContent = plan.explanationText;
  const inspectTime = document.createElement("div");
  inspectTime.className = "or-chart-inspect-time";
  inspectTime.setAttribute("aria-live", "polite");
  headMain.appendChild(label);
  headMain.appendChild(sub);
  headMain.appendChild(inspectTime);
  head.appendChild(headMain);
  const headActions = document.createElement("div");
  headActions.className = "or-chart-head-actions";
  const downloadBtn = document.createElement("button");
  downloadBtn.type = "button";
  downloadBtn.className = "or-chart-download-btn";
  downloadBtn.dataset.orChartAction = "download";
  downloadBtn.textContent = "\u2B07";
  downloadBtn.title = "Grafik g\xF6rselini indir";
  downloadBtn.hidden = !(options?.isFocused ?? false);
  const focusBtn = document.createElement("button");
  focusBtn.type = "button";
  focusBtn.className = "or-chart-focus-btn";
  focusBtn.dataset.orChartAction = "focus";
  focusBtn.title = "Grafi\u011Fi b\xFCy\xFCt";
  const tfId = tfSnapshot.timeframeId;
  downloadBtn.setAttribute("aria-label", `${tfId} grafi\u011Fini indir`);
  const setFocusBtnUi = (isMaximized) => {
    focusBtn.textContent = isMaximized ? "\xD7" : "\u26F6";
    focusBtn.dataset.orChartAction = isMaximized ? "restore" : "focus";
    focusBtn.setAttribute(
      "aria-label",
      isMaximized ? restoreAriaLabel(tfId) : maximizeAriaLabel(tfId)
    );
    focusBtn.setAttribute("aria-pressed", isMaximized ? "true" : "false");
    downloadBtn.hidden = !isMaximized;
  };
  setFocusBtnUi(options?.isFocused ?? false);
  focusBtn.addEventListener("click", () => {
    options?.onToggleFocus?.();
  });
  headActions.appendChild(downloadBtn);
  headActions.appendChild(focusBtn);
  head.appendChild(headActions);
  container.appendChild(head);
  const host2 = document.createElement("div");
  host2.className = "or-chart-host";
  container.appendChild(host2);
  const measureChartSize = () => ({
    width: host2.clientWidth || 400,
    height: host2.clientHeight || OPPORTUNITY_CHART_HOST_HEIGHT_NORMAL
  });
  const chart = LightweightCharts.createChart(host2, {
    layout: { background: { color: "#1a222d" }, textColor: "#e8edf4" },
    grid: { vertLines: { color: "#2a3544" }, horzLines: { color: "#2a3544" } },
    width: measureChartSize().width,
    height: measureChartSize().height,
    localization: {
      timeFormatter: formatOpportunityChartLwcTime
    },
    timeScale: {
      rightOffset: 10,
      timeVisible: true,
      secondsVisible: false,
      tickMarkFormatter: formatOpportunityChartLwcTickMark
    }
  });
  const series = chart.addCandlestickSeries({
    upColor: "#26a69a",
    downColor: "#ef5350",
    borderVisible: false,
    wickUpColor: "#26a69a",
    wickDownColor: "#ef5350"
  });
  series.setData(
    candles.map((c) => ({
      time: Math.floor(c.time / 1e3),
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close
    }))
  );
  if (typeof chart.subscribeCrosshairMove === "function") {
    chart.subscribeCrosshairMove((param) => {
      if (param.time == null) {
        inspectTime.textContent = "";
        return;
      }
      inspectTime.textContent = formatOpportunityChartLwcTime(param.time);
    });
  }
  for (const conn of plan.connectors) {
    const line = chart.addLineSeries({
      color: conn.kind === "HIGH_PAIR" ? COLORS2.connectorHigh : COLORS2.connectorLow,
      lineWidth: 1,
      lineStyle: LightweightCharts.LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false
    });
    line.setData([
      { time: conn.fromTimeSec, value: conn.fromPrice },
      { time: conn.toTimeSec, value: conn.toPrice }
    ]);
  }
  let lwcMarkers = plan.markers.map((m) => {
    let color = COLORS2.neut;
    if (m.role === "break_event") {
      color = COLORS2.break;
    } else if (m.role === "comparison") {
      color = COLORS2.comparison;
    } else {
      const tone = labelColorForStructure(m.label);
      color = tone === "bull" ? COLORS2.bull : tone === "bear" ? COLORS2.bear : COLORS2.neut;
    }
    return {
      time: m.timeSec,
      position: m.side === "high" ? "aboveBar" : "belowBar",
      color,
      shape: m.role === "latest_labeled" ? "circle" : "square",
      text: m.label
    };
  });
  lwcMarkers = appendReclaimResearchLwcMarkers(
    lwcMarkers,
    tfSnapshot.timeframeId,
    options?.reclaimResearchMarkers,
    options?.reclaimHistoricalMarkers
  );
  series.setMarkers(lwcMarkers);
  for (const pl of plan.priceLines) {
    series.createPriceLine({
      price: pl.price,
      color: pl.kind === "SH" ? COLORS2.sh : COLORS2.sl,
      lineWidth: 1,
      lineStyle: 2,
      axisLabelVisible: true,
      title: ""
    });
  }
  const initialRange = options?.initialLogicalRange !== void 0 ? options.initialLogicalRange : recentCandleLogicalVisibleRange(candles.length);
  applyLogicalVisibleRange(chart, initialRange);
  appendStructureFoot(container, plan.structureFoot);
  const sdZones = options?.supplyDemandZones ?? [];
  let sdOverlay = null;
  if (sdZones.length > 0) {
    sdOverlay = attachSupplyDemandCanvasOverlay(host2, chart, series, candles, () => sdZones);
    const ts = chart.timeScale();
    if (typeof ts.subscribeVisibleLogicalRangeChange === "function") {
      ts.subscribeVisibleLogicalRangeChange(() => {
        sdOverlay?.redraw();
      });
    }
  }
  let resizeRaf = 0;
  const syncChartSize = () => {
    const { width, height } = measureChartSize();
    chart.applyOptions({ width, height });
    sdOverlay?.redraw();
  };
  const ro = new ResizeObserver(() => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(syncChartSize);
  });
  ro.observe(host2);
  downloadBtn.addEventListener("click", () => {
    sdOverlay?.redraw();
    const usedScreenshotApi = typeof chart.takeScreenshot === "function";
    const shot = usedScreenshotApi ? chart.takeScreenshot() : compositeChartHostToCanvas(host2);
    if (!shot) {
      return;
    }
    const overlayCanvas = host2.querySelector("canvas.or-sd-overlay");
    let exportCanvas = shot;
    if (usedScreenshotApi && overlayCanvas && overlayCanvas.width > 0 && overlayCanvas.height > 0) {
      const merged = document.createElement("canvas");
      merged.width = shot.width;
      merged.height = shot.height;
      const mctx = merged.getContext("2d");
      if (mctx) {
        mctx.drawImage(shot, 0, 0);
        mctx.drawImage(overlayCanvas, 0, 0, merged.width, merged.height);
        exportCanvas = merged;
      }
    }
    void canvasToPngBlob(exportCanvas).then((blob) => {
      if (!blob) {
        return;
      }
      const sym = options?.exportSymbol ?? "chart";
      downloadPngBlob(blob, buildOpportunityChartPngFileName(sym, tfId));
    });
  });
  return {
    getVisibleLogicalRange() {
      return chart.timeScale().getVisibleLogicalRange();
    },
    setVisibleLogicalRange(range) {
      applyLogicalVisibleRange(chart, range);
      sdOverlay?.redraw();
    },
    resize() {
      syncChartSize();
    },
    setFocusButtonState(isMaximized) {
      setFocusBtnUi(isMaximized);
    },
    remove() {
      cancelAnimationFrame(resizeRaf);
      sdOverlay?.remove();
      ro.disconnect();
      chart.remove();
      container.innerHTML = "";
    }
  };
}

// src/browser/opportunity-radar-app.ts
init_opportunity_radar_supply_demand();

// src/browser/opportunity-radar-symbol-selection.ts
function readOpportunityRadarSymbolFromRow(row) {
  const sym = row.dataset.orSymbol;
  return sym ? sym : null;
}
function bindOpportunityRadarSymbolRows(root, onSelect) {
  for (const tr of root.querySelectorAll("[data-or-symbol]")) {
    const activate = () => {
      const sym = readOpportunityRadarSymbolFromRow(tr);
      if (sym) {
        onSelect(sym);
      }
    };
    tr.addEventListener("click", activate);
    tr.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        activate();
      }
    });
  }
}

// src/browser/opportunity-radar-watch-list-overview.ts
function beginCoinSwitchWatchListSession() {
  return {
    active: true,
    model: null,
    builtWithPanelEnabled: null
  };
}
function canReuseWatchListOnSecondOverviewPaint(session, detailCacheHit, panelEnabled) {
  if (!session?.active || !detailCacheHit || session.model == null) {
    return false;
  }
  if (session.builtWithPanelEnabled !== panelEnabled) {
    return false;
  }
  return session.model.panelEnabled === panelEnabled;
}
function recordWatchListBuiltForCoinSwitch(session, model, panelEnabled) {
  if (!session?.active) {
    return;
  }
  session.model = model;
  session.builtWithPanelEnabled = panelEnabled;
}
function resolveOverviewReclaimWatchList(input) {
  const reuse = input.optionalReuseModel;
  if (reuse !== void 0 && reuse.panelEnabled === input.panelEnabled) {
    return { model: reuse, builtFresh: false };
  }
  const model = buildBullishReclaim4hWatchList(
    input.candles4hBySymbol,
    input.panelEnabled
  );
  return { model, builtFresh: true };
}

// src/browser/opportunity-radar-app.ts
var provider = new BinanceFuturesOhlcvProvider();
var store = createInMemoryOpportunityHistoryStore();
var selectedSymbol = null;
var activeFilter = "ALL";
var overviewModel = buildEmptyOverviewModel();
var marketOverviewBundle = null;
var marketContextSummary = null;
var chartHandles = [];
var detailChartSymbol = null;
var maximizedTimeframe = null;
var focusEscapeListenerBound = false;
var savedChartLogicalRanges = /* @__PURE__ */ new Map();
var candleCache = /* @__PURE__ */ new Map();
function readReclaimPanelEnabledFromStorage() {
  try {
    return localStorage.getItem(OR_RECLAIM_DESCRIPTIVE_PANEL_FLAG) === "true";
  } catch {
    return false;
  }
}
function writeReclaimPanelEnabledToStorage(enabled) {
  try {
    localStorage.setItem(OR_RECLAIM_DESCRIPTIVE_PANEL_FLAG, enabled ? "true" : "false");
  } catch {
  }
}
var reclaimDescriptivePanelEnabled = readReclaimPanelEnabledFromStorage();
var coinSwitchWatchListSession = null;
function host(id) {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`missing #${id}`);
  }
  return el;
}
function setStatus(msg) {
  const el = document.getElementById("or-status");
  if (el) {
    el.textContent = msg;
  }
}
function selectOpportunityRadarSymbol(symbol) {
  coinSwitchWatchListSession = beginCoinSwitchWatchListSession();
  selectedSymbol = symbol;
  paintOverview();
  void paintDetail().finally(() => {
    coinSwitchWatchListSession = null;
  });
}
function bindOverviewInteractions() {
  const main = host("or-main");
  bindOpportunityRadarSymbolRows(main, selectOpportunityRadarSymbol);
  for (const btn of main.querySelectorAll("[data-or-filter]")) {
    btn.addEventListener("click", () => {
      activeFilter = btn.dataset.orFilter ?? "ALL";
      paintOverview();
    });
  }
}
function paintMarketOverview() {
  const el = document.getElementById("or-market-host");
  if (!el) {
    return;
  }
  if (!marketOverviewBundle) {
    el.innerHTML = renderMarketOverviewUnavailable(
      "Market Overview unavailable \u2014 providers failed or still loading."
    );
    return;
  }
  el.innerHTML = renderMarketOverviewSection(marketOverviewBundle);
  void bindMarketOverviewInteractions((metricId) => {
    const label = metricId === "stablecoin_supply" ? "Stablecoin supply" : marketOverviewBundle.metrics.find((m) => m.id === metricId)?.label ?? metricId;
    void openMarketMetricChart(metricId, label);
  });
}
function collect4hCandlesFromCache() {
  const out = {};
  for (const [sym, byTf] of candleCache) {
    const c4 = byTf["4H"];
    if (c4?.length) {
      out[sym] = c4;
    }
  }
  return out;
}
function paintOverview(options) {
  const resolved = resolveOverviewReclaimWatchList({
    candles4hBySymbol: collect4hCandlesFromCache(),
    panelEnabled: reclaimDescriptivePanelEnabled,
    optionalReuseModel: options?.reclaimWatchList
  });
  if (resolved.builtFresh) {
    recordWatchListBuiltForCoinSwitch(
      coinSwitchWatchListSession,
      resolved.model,
      reclaimDescriptivePanelEnabled
    );
  }
  const reclaimWatchList = resolved.model;
  host("or-main").innerHTML = renderRadarOverviewHtml(
    overviewModel,
    selectedSymbol,
    activeFilter,
    marketContextSummary,
    reclaimWatchList
  );
  bindOverviewInteractions();
}
function syncOverviewRowFromCandles(symbol, byTf) {
  const idx = overviewModel.rows.findIndex((r) => r.symbol === symbol);
  if (idx < 0) {
    return;
  }
  const existing = overviewModel.rows[idx];
  if (existing.scanStatus === "OK" && existing.structuralSnapshot) {
    return;
  }
  const snap = buildStructuralSnapshotFromCandles(byTf, symbol);
  const updated = buildSymbolOverviewRow({
    symbol,
    scanStatus: "OK",
    structuralSnapshot: snap,
    liveDetectedRecord: existing.liveDetectedRecord,
    latestStoredRecord: existing.latestStoredRecord
  });
  overviewModel = {
    ...overviewModel,
    rows: overviewModel.rows.map((r, i) => i === idx ? updated : r)
  };
}
var CHART_TF_ORDER = ["4H", "1H", "15M", "5M"];
function chartContainerId(tf) {
  return tf === "4H" ? "or-chart-4h" : tf === "1H" ? "or-chart-1h" : tf === "15M" ? "or-chart-15m" : "or-chart-5m";
}
function captureChartLogicalRangesFromHandles() {
  for (let i = 0; i < CHART_TF_ORDER.length; i++) {
    const tf = CHART_TF_ORDER[i];
    const range = chartHandles[i]?.getVisibleLogicalRange();
    if (range) {
      savedChartLogicalRanges.set(tf, range);
    }
  }
}
function applyChartFocusLayout() {
  const grid = document.querySelector(".or-charts-grid");
  if (grid) {
    grid.classList.toggle("or-charts-focus", maximizedTimeframe != null);
    for (const tf of CHART_TF_ORDER) {
      const mod = `or-charts-focus-${tf.toLowerCase()}`;
      grid.classList.toggle(mod, maximizedTimeframe === tf);
    }
  }
  for (let i = 0; i < CHART_TF_ORDER.length; i++) {
    const tf = CHART_TF_ORDER[i];
    const panel = document.getElementById(chartContainerId(tf));
    if (panel) {
      panel.classList.toggle(
        "or-chart-panel--hidden",
        isChartPanelHiddenInFocus(tf, maximizedTimeframe)
      );
      panel.classList.toggle("or-chart-panel--focus", maximizedTimeframe === tf);
    }
    const handle = chartHandles[i];
    handle?.setFocusButtonState(maximizedTimeframe === tf);
    handle?.resize();
    const range = savedChartLogicalRanges.get(tf);
    if (range) {
      handle?.setVisibleLogicalRange(range);
    }
  }
}
function onChartFocusToggle(tf) {
  captureChartLogicalRangesFromHandles();
  maximizedTimeframe = toggleChartFocus(maximizedTimeframe, tf);
  applyChartFocusLayout();
}
function restoreChartFocusFromKeyboard() {
  if (!maximizedTimeframe) {
    return;
  }
  captureChartLogicalRangesFromHandles();
  maximizedTimeframe = null;
  applyChartFocusLayout();
}
function bindChartFocusEscapeOnce() {
  if (focusEscapeListenerBound) {
    return;
  }
  focusEscapeListenerBound = true;
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Escape" || !maximizedTimeframe) {
      return;
    }
    const target = ev.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) {
      return;
    }
    ev.preventDefault();
    restoreChartFocusFromKeyboard();
  });
}
async function paintDetail() {
  const detailHost = host("or-detail-host");
  const sameSymbolRefresh = selectedSymbol !== null && selectedSymbol === detailChartSymbol;
  if (sameSymbolRefresh) {
    savedChartLogicalRanges.clear();
    for (let i = 0; i < CHART_TF_ORDER.length; i++) {
      const range = chartHandles[i]?.getVisibleLogicalRange();
      if (range) {
        savedChartLogicalRanges.set(CHART_TF_ORDER[i], range);
      }
    }
  } else {
    savedChartLogicalRanges.clear();
  }
  chartHandles.forEach((h) => h.remove());
  chartHandles = [];
  if (!selectedSymbol) {
    detailChartSymbol = null;
    detailHost.innerHTML = "<p class='or-muted'>Select a coin row to open detailed review.</p>";
    return;
  }
  if (!overviewModel.rows.some((r) => r.symbol === selectedSymbol)) {
    detailHost.innerHTML = "<p class='or-muted'>Symbol not in overview.</p>";
    return;
  }
  setStatus(`Loading charts for ${selectedSymbol}\u2026`);
  let current = null;
  try {
    const cachedBefore = candleCache.get(selectedSymbol);
    const detailCacheHit = cachedBefore !== void 0;
    const byTf = cachedBefore ?? await (async () => {
      const { fetchOpportunityRadarCandles: fetchOpportunityRadarCandles2 } = await Promise.resolve().then(() => (init_opportunity_radar(), opportunity_radar_exports));
      return fetchOpportunityRadarCandles2(provider, selectedSymbol);
    })();
    candleCache.set(selectedSymbol, byTf);
    current = {
      evaluatedAtUtc: (/* @__PURE__ */ new Date()).toISOString(),
      structuralSnapshot: buildStructuralSnapshotFromCandles(byTf, selectedSymbol)
    };
    syncOverviewRowFromCandles(selectedSymbol, byTf);
    if (canReuseWatchListOnSecondOverviewPaint(
      coinSwitchWatchListSession,
      detailCacheHit,
      reclaimDescriptivePanelEnabled
    ) && coinSwitchWatchListSession?.model) {
      paintOverview({ reclaimWatchList: coinSwitchWatchListSession.model });
    } else {
      paintOverview();
    }
  } catch (e) {
    setStatus(`Current market unavailable: ${e instanceof Error ? e.message : String(e)}`);
  }
  const row = overviewModel.rows.find((r) => r.symbol === selectedSymbol);
  const chartCandles = candleCache.get(selectedSymbol);
  detailHost.innerHTML = renderSymbolOverviewDetailHtml(row, current, marketContextSummary, {
    candlesByTf: chartCandles ?? null,
    reclaimDescriptivePanelEnabled
  });
  if (chartCandles) {
    const candles4h = chartCandles["4H"] ?? [];
    const reclaimModel = buildBullishReclaimDescriptivePanelModel({
      symbol: selectedSymbol,
      candles4h,
      panelEnabled: reclaimDescriptivePanelEnabled
    });
    const reclaimHistoricalMarkers = buildHistoricalReclaimChartMarkers(
      selectedSymbol,
      candles4h,
      reclaimDescriptivePanelEnabled
    );
    const annotationSnap = current?.structuralSnapshot ?? row.structuralSnapshot ?? buildStructuralSnapshotFromCandles(chartCandles, selectedSymbol);
    const sdByTf = buildSupplyDemandCandidatesByTimeframe(selectedSymbol, chartCandles);
    for (const tf of CHART_TF_ORDER) {
      const el = document.getElementById(chartContainerId(tf));
      if (el) {
        const restoredRange = sameSymbolRefresh ? savedChartLogicalRanges.get(tf) ?? void 0 : void 0;
        const tfCandles = chartCandles[tf];
        const refClose = tfCandles[tfCandles.length - 1]?.close;
        const sdVisible = selectVisibleSupplyDemandCandidates(sdByTf[tf] ?? [], refClose);
        chartHandles.push(
          renderOpportunityCandleChart(
            el,
            tfCandles,
            annotationSnap.timeframes[tf],
            {
              ...restoredRange !== void 0 ? { initialLogicalRange: restoredRange } : {},
              supplyDemandZones: sdVisible,
              isFocused: maximizedTimeframe === tf,
              onToggleFocus: () => onChartFocusToggle(tf),
              exportSymbol: selectedSymbol,
              reclaimResearchMarkers: tf === "4H" && reclaimDescriptivePanelEnabled ? reclaimModel.chartMarkers : null,
              reclaimHistoricalMarkers: tf === "4H" && reclaimDescriptivePanelEnabled ? reclaimHistoricalMarkers : null
            }
          )
        );
      }
    }
    applyChartFocusLayout();
    bindChartFocusEscapeOnce();
  }
  detailChartSymbol = selectedSymbol;
  setStatus("Ready \u2014 manual review only.");
}
async function initMarketOverview() {
  try {
    marketOverviewBundle = await fetchMarketOverviewBundle();
    marketContextSummary = buildMarketContextSummary(marketOverviewBundle);
    paintMarketOverview();
  } catch (e) {
    marketOverviewBundle = null;
    marketContextSummary = null;
    paintMarketOverview();
    const msg = e instanceof Error ? e.message : String(e);
    const el = document.getElementById("or-market-host");
    if (el) {
      el.innerHTML = renderMarketOverviewUnavailable(msg);
    }
  }
}
async function hydrateStore() {
  const fromIdb = await loadOpportunityHistoryFromIdb();
  for (const r of fromIdb) {
    store.append(r);
  }
}
async function runScan() {
  setStatus("Scanning 9 symbols (4H/1H/15M/5M)\u2026");
  try {
    const result = await scanOpportunityRadarOverview(provider, store);
    overviewModel = result.overview;
    for (const [sym, candles] of result.candlesBySymbol) {
      candleCache.set(sym, candles);
    }
    paintOverview();
    let historyNote = "";
    try {
      await saveOpportunityHistoryToIdb(store.list());
    } catch (e) {
      historyNote = ` \xB7 History save failed: ${e instanceof Error ? e.message : String(e)}`;
    }
    const firstFetchErr = overviewModel.rows.find(
      (r) => r.scanStatus === "DATA_ERROR" && r.scanError
    )?.scanError;
    const errNote = firstFetchErr && overviewModel.dataStatus.includes("errors") ? ` \xB7 First error: ${firstFetchErr}` : "";
    setStatus(
      `Scan complete \xB7 ${overviewModel.dataStatus} \xB7 Duplicates skipped: ${result.skippedDuplicates}${errNote}${historyNote}.`
    );
    if (selectedSymbol) {
      void paintDetail();
    }
  } catch (e) {
    overviewModel = {
      ...overviewModel,
      dataStatus: `Scan failed \xB7 ${e instanceof Error ? e.message : String(e)}`
    };
    paintOverview();
    setStatus(`Scan failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}
function bindReclaimPanelToggle() {
  const input = document.getElementById("or-reclaim-panel-toggle");
  if (!input) {
    return;
  }
  input.checked = reclaimDescriptivePanelEnabled;
  input.addEventListener("change", () => {
    reclaimDescriptivePanelEnabled = input.checked;
    writeReclaimPanelEnabledToStorage(reclaimDescriptivePanelEnabled);
    paintOverview();
    if (selectedSymbol) {
      void paintDetail();
    }
  });
}
async function initOpportunityRadarApp() {
  await hydrateStore();
  overviewModel = buildEmptyOverviewModel();
  overviewModel.dataStatus = "Scanning universe\u2026";
  paintOverview();
  paintMarketOverview();
  bindReclaimPanelToggle();
  document.getElementById("or-scan-btn")?.addEventListener("click", () => {
    void runScan();
  });
  void initMarketOverview();
  await runScan();
}
void initOpportunityRadarApp().catch((e) => {
  setStatus(`Startup failed: ${e instanceof Error ? e.message : String(e)}`);
});
export {
  initOpportunityRadarApp
};
