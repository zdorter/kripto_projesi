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

// src/wave/historical-ohlcv-dataset-validation-types.ts
var HISTORICAL_OHLCV_DATASET_VALIDATION_SCHEMA_VERSION = "1.0";

// src/wave/historical-ohlcv-dataset-validation.ts
var HistoricalOhlcvDatasetValidationError = class extends Error {
  constructor(issues) {
    super(
      issues.length ? `OHLCV dataset validation failed: ${issues[0].code}` : "OHLCV dataset validation failed"
    );
    this.name = "HistoricalOhlcvDatasetValidationError";
    this.issues = issues;
  }
};
function finiteField(value, field, index) {
  if (!Number.isFinite(value)) {
    return {
      code: "NON_FINITE_FIELD",
      message: `${field} is not finite`,
      candleIndex: index
    };
  }
  return null;
}
function validateCandleRow(candle, index, requirePositiveVolume) {
  const issues = [];
  for (const [field, value] of [
    ["time", candle.time],
    ["open", candle.open],
    ["high", candle.high],
    ["low", candle.low],
    ["close", candle.close],
    ["volume", candle.volume]
  ]) {
    const issue = finiteField(value, field, index);
    if (issue) {
      issues.push(issue);
    }
  }
  if (issues.length) {
    return issues;
  }
  if (requirePositiveVolume && candle.volume <= 0) {
    issues.push({
      code: "NEGATIVE_VOLUME",
      message: "volume must be positive",
      candleIndex: index
    });
  }
  const maxBody = Math.max(candle.open, candle.close);
  const minBody = Math.min(candle.open, candle.close);
  if (candle.high < maxBody) {
    issues.push({
      code: "INVALID_OHLC_RELATION",
      message: "high < max(open, close)",
      candleIndex: index
    });
  }
  if (candle.low > minBody) {
    issues.push({
      code: "INVALID_OHLC_RELATION",
      message: "low > min(open, close)",
      candleIndex: index
    });
  }
  if (candle.high < candle.low) {
    issues.push({
      code: "INVALID_OHLC_RELATION",
      message: "high < low",
      candleIndex: index
    });
  }
  return issues;
}
function validateHistoricalOhlcvDataset(input) {
  const candles = input.candles;
  const requirePositiveVolume = input.requirePositiveVolume ?? false;
  const issues = [];
  if (!candles.length) {
    issues.push({
      code: "EMPTY_DATASET",
      message: "dataset is empty",
      candleIndex: null
    });
    return {
      schemaVersion: HISTORICAL_OHLCV_DATASET_VALIDATION_SCHEMA_VERSION,
      candleCount: 0,
      firstTime: null,
      lastTime: null,
      ok: false,
      issues
    };
  }
  const seen = /* @__PURE__ */ new Set();
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (i > 0 && c.time < candles[i - 1].time) {
      issues.push({
        code: "NON_CHRONOLOGICAL_ORDER",
        message: "candle time regressed",
        candleIndex: i
      });
    }
    if (seen.has(c.time)) {
      issues.push({
        code: "DUPLICATE_TIMESTAMP",
        message: `duplicate time ${c.time}`,
        candleIndex: i
      });
    }
    seen.add(c.time);
    issues.push(...validateCandleRow(c, i, requirePositiveVolume));
  }
  const expected = input.expectedBarDurationMs;
  if (expected !== void 0 && Number.isFinite(expected) && expected > 0) {
    for (let i = 1; i < candles.length; i++) {
      const delta = candles[i].time - candles[i - 1].time;
      if (delta !== expected) {
        issues.push({
          code: delta % expected === 0 && delta > expected ? "TIMEFRAME_GAP" : "TIMEFRAME_MISMATCH",
          message: `bar delta ${delta}ms expected ${expected}ms`,
          candleIndex: i
        });
      }
    }
  }
  return {
    schemaVersion: HISTORICAL_OHLCV_DATASET_VALIDATION_SCHEMA_VERSION,
    candleCount: candles.length,
    firstTime: candles[0].time,
    lastTime: candles[candles.length - 1].time,
    ok: issues.length === 0,
    issues
  };
}

// src/wave/market-structure/market-structure-bar-timestamp.ts
var ONE_MINUTE_MS = 6e4;
var TIMEFRAME_DURATION_MS = {
  "1M": ONE_MINUTE_MS,
  "3M": 3 * ONE_MINUTE_MS,
  "5M": 5 * ONE_MINUTE_MS,
  "15M": 15 * ONE_MINUTE_MS,
  "30M": 30 * ONE_MINUTE_MS,
  "1H": 60 * ONE_MINUTE_MS,
  "2H": 2 * 60 * ONE_MINUTE_MS,
  "4H": 4 * 60 * ONE_MINUTE_MS,
  "6H": 6 * 60 * ONE_MINUTE_MS,
  "8H": 8 * 60 * ONE_MINUTE_MS,
  "12H": 12 * 60 * ONE_MINUTE_MS,
  "1D": 24 * 60 * ONE_MINUTE_MS,
  "3D": 3 * 24 * 60 * ONE_MINUTE_MS,
  "1W": 7 * 24 * 60 * ONE_MINUTE_MS
};
function normalizeTimeframeId(timeframeId) {
  return String(timeframeId ?? "").trim().toUpperCase();
}
function getTimeframeDurationMs(timeframeId) {
  const key = normalizeTimeframeId(timeframeId);
  const duration = TIMEFRAME_DURATION_MS[key];
  return duration ?? null;
}
function barCloseTimestamp(candle, timeframeId) {
  const durationMs = getTimeframeDurationMs(timeframeId);
  if (durationMs === null) {
    return null;
  }
  return candle.time + durationMs - 1;
}
function knownAtTimestampFromBarIndex(candles, barIndex, timeframeId) {
  if (!Number.isInteger(barIndex) || barIndex < 0 || barIndex >= candles.length) {
    return null;
  }
  return barCloseTimestamp(candles[barIndex], timeframeId);
}
function isKnownAtOrBefore(entityKnownAtTimestamp, ltfEvaluationTimestamp) {
  return entityKnownAtTimestamp <= ltfEvaluationTimestamp;
}

// src/wave/market-structure/market-structure-htf-derivation-types.ts
var MARKET_STRUCTURE_HTF_DERIVATION_RESULT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_HTF_DERIVATION_RESEARCH_RULE_ID = "MARKET_STRUCTURE_HTF_DERIVATION_RESEARCH_V1";
var MARKET_STRUCTURE_OHLC_BUCKET_AGGREGATION_RULE_ID = "MARKET_STRUCTURE_OHLC_BUCKET_AGGREGATION_V1";
var MARKET_STRUCTURE_HTF_BUCKET_BINANCE_UTC_RULE_ID = "MARKET_STRUCTURE_HTF_BUCKET_BINANCE_UTC_V1";
var NATIVE_HTF_RESEARCH_TRACK_LIMITATION = "NATIVE_HTF_RESEARCH_TRACK";

// src/wave/market-structure/market-structure-htf-derivation.ts
var HtfDerivationError = class extends Error {
  constructor(code, message) {
    super(message);
    this.name = "HtfDerivationError";
    this.code = code;
  }
};
var STANDARD_LIMITATIONS = [
  "derived_htf_research_only",
  "binance_utc_bucket_alignment",
  "no_partial_htf_bars",
  "no_silent_gap_fill",
  NATIVE_HTF_RESEARCH_TRACK_LIMITATION,
  "native_htf_not_frozen",
  "native_binance_parity_not_established",
  "msl7c_cross_tf_liquidity_not_implemented",
  "not_production_trading_rule",
  `derivation_rule_id=${MARKET_STRUCTURE_HTF_DERIVATION_RESEARCH_RULE_ID}`
];
function bucketOpenTimestamp(ltfOpen, htfDurationMs) {
  return Math.floor(ltfOpen / htfDurationMs) * htfDurationMs;
}
function validateLtfInput(candles, ltfDurationMs, mode) {
  const validation = validateHistoricalOhlcvDataset({
    candles,
    expectedBarDurationMs: ltfDurationMs
  });
  if (!validation.ok) {
    if (mode === "strict") {
      throw new HistoricalOhlcvDatasetValidationError(validation.issues);
    }
    throw new HtfDerivationError(
      validation.issues[0]?.code ?? "INVALID_LTF_INPUT",
      validation.issues[0]?.message ?? "LTF validation failed."
    );
  }
}
function aggregateBucket(bucketOpen, members) {
  const sorted = [...members].sort((a, b) => a.time - b.time);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  let high = -Infinity;
  let low = Infinity;
  let volume = 0;
  for (const c of sorted) {
    high = Math.max(high, c.high);
    low = Math.min(low, c.low);
    volume += c.volume;
  }
  return {
    time: bucketOpen,
    open: first.open,
    high,
    low,
    close: last.close,
    volume
  };
}
function deriveHtfCandlesFromLtf(input) {
  const ltfTf = normalizeTimeframeId(input.ltfTimeframeId);
  const htfTf = normalizeTimeframeId(input.htfTimeframeId);
  const mode = input.validationMode ?? "strict";
  const limitations = [...STANDARD_LIMITATIONS];
  const unresolved = [];
  const ltfDurationMs = getTimeframeDurationMs(ltfTf);
  const htfDurationMs = getTimeframeDurationMs(htfTf);
  if (ltfDurationMs === null || htfDurationMs === null) {
    throw new HtfDerivationError(
      "UNSUPPORTED_TIMEFRAME",
      `Unsupported timeframe pair: ${input.ltfTimeframeId} \u2192 ${input.htfTimeframeId}.`
    );
  }
  if (htfDurationMs <= ltfDurationMs || htfDurationMs % ltfDurationMs !== 0) {
    throw new HtfDerivationError(
      "UNSUPPORTED_TIMEFRAME_RATIO",
      `HTF duration must be an integer multiple of LTF duration.`
    );
  }
  const ratio = htfDurationMs / ltfDurationMs;
  const ltfCandles = input.ltfCandles;
  if (!ltfCandles.length) {
    throw new HtfDerivationError("EMPTY_LTF_INPUT", "LTF candle series is empty.");
  }
  validateLtfInput(ltfCandles, ltfDurationMs, mode);
  const byTime = /* @__PURE__ */ new Map();
  for (const c of ltfCandles) {
    byTime.set(c.time, c);
  }
  const bucketOpens = /* @__PURE__ */ new Set();
  for (const c of ltfCandles) {
    bucketOpens.add(bucketOpenTimestamp(c.time, htfDurationMs));
  }
  const sortedBuckets = [...bucketOpens].sort((a, b) => a - b);
  const derived = [];
  for (const bucketOpen of sortedBuckets) {
    const expectedTimes = [];
    const members = [];
    let complete = true;
    for (let j = 0; j < ratio; j++) {
      const t = bucketOpen + j * ltfDurationMs;
      expectedTimes.push(t);
      const row = byTime.get(t);
      if (!row) {
        complete = false;
        break;
      }
      members.push(row);
    }
    if (!complete) {
      unresolved.push({
        code: "AGGREGATION_INCOMPLETE_BUCKET",
        message: `Incomplete LTF constituents for HTF bucket open ${bucketOpen}.`,
        bucketOpen
      });
      continue;
    }
    derived.push(aggregateBucket(bucketOpen, members));
  }
  derived.sort((a, b) => a.time - b.time);
  if (ltfTf === "1H" && htfTf === "4H") {
    limitations.push("v1_primary_pair_1h_to_4h");
  }
  return {
    schemaVersion: MARKET_STRUCTURE_HTF_DERIVATION_RESULT_SCHEMA_VERSION,
    ltfTimeframeId: ltfTf,
    htfTimeframeId: htfTf,
    ratio,
    ruleIds: {
      derivation: MARKET_STRUCTURE_HTF_DERIVATION_RESEARCH_RULE_ID,
      aggregation: MARKET_STRUCTURE_OHLC_BUCKET_AGGREGATION_RULE_ID,
      bucket: MARKET_STRUCTURE_HTF_BUCKET_BINANCE_UTC_RULE_ID
    },
    candles: derived,
    unresolved,
    limitations
  };
}

// src/wave/market-structure/market-structure-types.ts
var MARKET_STRUCTURE_INTERNAL_EXTERNAL_RULE_ID = "ZIGZAG_SPINE_EXTERNAL_LEG_CONTAINMENT_V1";
var MARKET_STRUCTURE_SNAPSHOT_SCHEMA_VERSION = "1.4";
var MARKET_STRUCTURE_PROTECTED_LEVEL_RESEARCH_RULE_ID = "MARKET_STRUCTURE_PROTECTED_LEVEL_RESEARCH_V1";
var MarketStructureInvalidEvaluationBarIndexError = class extends Error {
  constructor(evaluationBarIndex, candleCount) {
    super(
      `evaluationBarIndex ${evaluationBarIndex} out of bounds [0, ${Math.max(0, candleCount - 1)}] for candle count ${candleCount}.`
    );
    this.code = "INVALID_EVALUATION_BAR_INDEX";
    this.name = "MarketStructureInvalidEvaluationBarIndexError";
  }
};

// src/wave/market-structure/market-structure-liquidity-interaction-types.ts
var MARKET_STRUCTURE_LIQUIDITY_INTERACTION_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID = "MARKET_STRUCTURE_LIQUIDITY_INTERACTION_RESEARCH_V1";
var MARKET_STRUCTURE_LIQUIDITY_WICK_TOUCH_RULE_ID = "MARKET_STRUCTURE_LIQUIDITY_WICK_TOUCH_V1";
var FROZEN_LIQUIDITY_FOUNDATION_RULE_ID = "FROZEN_LIQUIDITY_FOUNDATION_V1";
var DEFAULT_LIQUIDITY_INTERACTION_HORIZON_BARS = 24;

// src/wave/market-structure/market-structure-liquidity-lifecycle-derivation.ts
var MARKET_STRUCTURE_LIQUIDITY_LIFECYCLE_DERIVATION_RULE_ID = "MARKET_STRUCTURE_LIQUIDITY_LIFECYCLE_DERIVATION_V1";
function compareEvents(a, b) {
  if (a.triggerBarIndex !== b.triggerBarIndex) {
    return a.triggerBarIndex - b.triggerBarIndex;
  }
  if (a.poolId !== b.poolId) {
    return a.poolId.localeCompare(b.poolId);
  }
  return a.eventType.localeCompare(b.eventType);
}
function phaseForEvent(eventType) {
  switch (eventType) {
    case "LIQUIDITY_SWEEP":
      return "SWEPT";
    case "LIQUIDITY_TAKEN":
      return "TAKEN";
    case "LIQUIDITY_RECLAIM":
      return "RECLAIMED";
    default:
      return "UNTOUCHED";
  }
}
function deriveMarketStructureLiquidityLifecycle(input) {
  const phaseByPool = /* @__PURE__ */ new Map();
  for (const pool of input.pools) {
    phaseByPool.set(pool.poolId, {
      poolId: pool.poolId,
      phase: "UNTOUCHED",
      lastEventId: null,
      lastTriggerBarIndex: null
    });
  }
  const sorted = [...input.events].sort(compareEvents);
  for (const event of sorted) {
    const entry = phaseByPool.get(event.poolId);
    if (!entry) {
      continue;
    }
    entry.phase = phaseForEvent(event.eventType);
    entry.lastEventId = event.eventId;
    entry.lastTriggerBarIndex = event.triggerBarIndex;
  }
  return [...phaseByPool.values()].sort((a, b) => a.poolId.localeCompare(b.poolId));
}

// src/wave/market-structure/market-structure-liquidity-advanced-interaction-types.ts
var MARKET_STRUCTURE_LIQUIDITY_ADVANCED_INTERACTION_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_LIQUIDITY_ADVANCED_INTERACTION_RESEARCH_RULE_ID = "MARKET_STRUCTURE_LIQUIDITY_ADVANCED_INTERACTION_RESEARCH_V1";
var MARKET_STRUCTURE_LIQUIDITY_SWEEP_RULE_ID = "MARKET_STRUCTURE_LIQUIDITY_SWEEP_V1";
var MARKET_STRUCTURE_LIQUIDITY_TAKEN_RULE_ID = "MARKET_STRUCTURE_LIQUIDITY_TAKEN_V1";
var MARKET_STRUCTURE_LIQUIDITY_RECLAIM_RULE_ID = "MARKET_STRUCTURE_LIQUIDITY_RECLAIM_V1";

// src/wave/market-structure/market-structure-liquidity-advanced-interaction.ts
var STANDARD_LIMITATIONS2 = [
  "liquidity_advanced_interaction_research_only",
  "sweep_is_not_taken",
  "taken_is_not_consumed",
  "reclaim_requires_prior_sweep",
  "taken_breaks_reclaim_chain",
  "pool_foundation_frozen_at_E",
  "no_future_pool_rebuild",
  "no_price_band_trigger",
  "no_minimum_penetration",
  "no_grab",
  "no_mss",
  "no_production_signal",
  "immutable_events_derived_lifecycle",
  "consumed_not_established_v1",
  "msl6_touch_unchanged",
  "msl7c_advanced_not_implemented",
  "msl7d_association_unchanged",
  `advanced_interaction_rule_id=${MARKET_STRUCTURE_LIQUIDITY_ADVANCED_INTERACTION_RESEARCH_RULE_ID}`
];
var HIGH_SIDE_POOL_KINDS = /* @__PURE__ */ new Set([
  "SINGLE_HIGH",
  "EQH_CLUSTER"
]);
var LOW_SIDE_POOL_KINDS = /* @__PURE__ */ new Set([
  "SINGLE_LOW",
  "EQL_CLUSTER"
]);
function isPositiveFinitePrice(price) {
  return Number.isFinite(price) && price > 0;
}
function isValidPriceBand(band) {
  return isPositiveFinitePrice(band.lowerBound) && isPositiveFinitePrice(band.upperBound) && band.lowerBound <= band.upperBound;
}
function sideForPoolKind(poolKind) {
  if (HIGH_SIDE_POOL_KINDS.has(poolKind)) return "HIGH_SIDE";
  if (LOW_SIDE_POOL_KINDS.has(poolKind)) return "LOW_SIDE";
  return null;
}
function isSweep(side, candle, P) {
  if (side === "HIGH_SIDE") {
    return candle.high > P && candle.close <= P;
  }
  return candle.low < P && candle.close >= P;
}
function isTaken(side, candle, P) {
  if (side === "HIGH_SIDE") {
    return candle.high > P && candle.close > P;
  }
  return candle.low < P && candle.close < P;
}
function isReclaimClose(side, candle, P) {
  if (side === "HIGH_SIDE") {
    return candle.close <= P;
  }
  return candle.close >= P;
}
function buildSweepEventId(poolId, triggerBarIndex) {
  return `li:${poolId}:LIQUIDITY_SWEEP:${triggerBarIndex}`;
}
function buildTakenEventId(poolId, triggerBarIndex) {
  return `li:${poolId}:LIQUIDITY_TAKEN:${triggerBarIndex}`;
}
function buildReclaimEventId(poolId, triggerBarIndex) {
  return `li:${poolId}:LIQUIDITY_RECLAIM:${triggerBarIndex}`;
}
function resolveHorizonBars(horizonBars) {
  const raw = horizonBars ?? DEFAULT_LIQUIDITY_INTERACTION_HORIZON_BARS;
  if (!Number.isInteger(raw) || raw <= 0) {
    return { horizon: raw, invalid: true };
  }
  return { horizon: raw, invalid: false };
}
function eventBaseFields(pool, side, barIndex, candle) {
  return {
    poolId: pool.poolId,
    poolKind: pool.poolKind,
    side,
    referencePrice: pool.price,
    referenceScope: pool.scope,
    sourcePivotIndices: [...pool.sourcePivotIndices],
    triggerBarIndex: barIndex,
    triggerTimestamp: candle.time,
    knownAtBarIndex: barIndex,
    evidenceTag: "DIRECT_OBSERVATION",
    priceBand: { ...pool.priceBand }
  };
}
function compareEvents2(a, b) {
  if (a.triggerBarIndex !== b.triggerBarIndex) {
    return a.triggerBarIndex - b.triggerBarIndex;
  }
  if (a.poolId !== b.poolId) {
    return a.poolId.localeCompare(b.poolId);
  }
  return a.eventType.localeCompare(b.eventType);
}
function emptyContext(E, horizon, limitations, unresolved) {
  return {
    schemaVersion: MARKET_STRUCTURE_LIQUIDITY_ADVANCED_INTERACTION_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_LIQUIDITY_ADVANCED_INTERACTION_RESEARCH_RULE_ID,
    evaluationBarIndex: E,
    horizonBars: horizon,
    foundationRuleId: FROZEN_LIQUIDITY_FOUNDATION_RULE_ID,
    ruleIds: {
      research: MARKET_STRUCTURE_LIQUIDITY_ADVANCED_INTERACTION_RESEARCH_RULE_ID,
      sweep: MARKET_STRUCTURE_LIQUIDITY_SWEEP_RULE_ID,
      taken: MARKET_STRUCTURE_LIQUIDITY_TAKEN_RULE_ID,
      reclaim: MARKET_STRUCTURE_LIQUIDITY_RECLAIM_RULE_ID,
      lifecycle: MARKET_STRUCTURE_LIQUIDITY_LIFECYCLE_DERIVATION_RULE_ID
    },
    events: [],
    lifecycle: [],
    limitations,
    unresolved
  };
}
function buildMarketStructureLiquidityAdvancedInteractionContext(input) {
  const { snapshot, candles } = input;
  const E = snapshot.evaluationBarIndex;
  const candleCount = candles.length;
  if (candleCount === 0 || !Number.isInteger(E) || E < 0 || E >= candleCount) {
    throw new MarketStructureInvalidEvaluationBarIndexError(E, candleCount);
  }
  const { horizon, invalid: invalidHorizon } = resolveHorizonBars(input.horizonBars);
  const unresolved = [];
  const limitations = [...STANDARD_LIMITATIONS2];
  if (invalidHorizon) {
    unresolved.push({
      code: "INVALID_HORIZON_BARS",
      message: `horizonBars must be a positive integer; received ${String(input.horizonBars)}.`
    });
    return emptyContext(E, horizon, limitations, unresolved);
  }
  const liquidity = snapshot.liquidity;
  if (!liquidity?.liquidityPools) {
    unresolved.push({
      code: "MISSING_LIQUIDITY_FOUNDATION",
      message: "snapshot.liquidity.liquidityPools is required for MSL-7E advanced interaction."
    });
    return emptyContext(E, horizon, limitations, unresolved);
  }
  const start = E + 1;
  const lastIndex = candleCount - 1;
  const end = Math.min(E + horizon, lastIndex);
  if (start > lastIndex) {
    unresolved.push({
      code: "NO_FUTURE_DATA",
      message: "No bars after evaluation index; interaction window empty."
    });
    limitations.push("INSUFFICIENT_FUTURE_BARS");
    return emptyContext(E, horizon, limitations, unresolved);
  }
  const scannable = [];
  for (const pool of liquidity.liquidityPools) {
    const side = sideForPoolKind(pool.poolKind);
    if (!side) {
      continue;
    }
    const priceInvalid = !isPositiveFinitePrice(pool.price);
    const bandInvalid = !isValidPriceBand(pool.priceBand);
    if (priceInvalid || bandInvalid) {
      unresolved.push({
        code: "INVALID_LIQUIDITY_PRICE",
        message: `poolId=${pool.poolId}; non-finite, non-positive, or invalid price band.`
      });
      continue;
    }
    scannable.push({ pool, side });
  }
  const seen = /* @__PURE__ */ new Set();
  const events = [];
  const sweeps = [];
  const takens = [];
  for (let barIndex = start; barIndex <= end; barIndex++) {
    const candle = candles[barIndex];
    for (const { pool, side } of scannable) {
      const P = pool.price;
      const base = eventBaseFields(pool, side, barIndex, candle);
      if (isSweep(side, candle, P)) {
        const dedupeKey = `${pool.poolId}:LIQUIDITY_SWEEP:${barIndex}`;
        if (!seen.has(dedupeKey)) {
          seen.add(dedupeKey);
          const ev = {
            ...base,
            eventId: buildSweepEventId(pool.poolId, barIndex),
            eventType: "LIQUIDITY_SWEEP",
            ruleId: MARKET_STRUCTURE_LIQUIDITY_SWEEP_RULE_ID
          };
          sweeps.push(ev);
          events.push(ev);
        }
      }
      if (isTaken(side, candle, P)) {
        const dedupeKey = `${pool.poolId}:LIQUIDITY_TAKEN:${barIndex}`;
        if (!seen.has(dedupeKey)) {
          seen.add(dedupeKey);
          const ev = {
            ...base,
            eventId: buildTakenEventId(pool.poolId, barIndex),
            eventType: "LIQUIDITY_TAKEN",
            ruleId: MARKET_STRUCTURE_LIQUIDITY_TAKEN_RULE_ID
          };
          takens.push(ev);
          events.push(ev);
        }
      }
    }
  }
  const reclaimedSweepIds = /* @__PURE__ */ new Set();
  for (const preceding of sweeps) {
    if (reclaimedSweepIds.has(preceding.eventId)) {
      continue;
    }
    const poolEntry = scannable.find((s) => s.pool.poolId === preceding.poolId);
    if (!poolEntry) {
      continue;
    }
    const { pool, side } = poolEntry;
    const P = pool.price;
    const S = preceding.triggerBarIndex;
    for (let barIndex = S + 1; barIndex <= end; barIndex++) {
      const blocked = takens.some(
        (t) => t.poolId === pool.poolId && t.triggerBarIndex > S && t.triggerBarIndex < barIndex
      );
      if (blocked) {
        break;
      }
      const candle = candles[barIndex];
      if (!isReclaimClose(side, candle, P)) {
        continue;
      }
      const dedupeKey = `${pool.poolId}:LIQUIDITY_RECLAIM:${barIndex}`;
      if (seen.has(dedupeKey)) {
        break;
      }
      seen.add(dedupeKey);
      reclaimedSweepIds.add(preceding.eventId);
      const base = eventBaseFields(pool, side, barIndex, candle);
      const ev = {
        ...base,
        eventId: buildReclaimEventId(pool.poolId, barIndex),
        eventType: "LIQUIDITY_RECLAIM",
        ruleId: MARKET_STRUCTURE_LIQUIDITY_RECLAIM_RULE_ID,
        precedingSweepEventId: preceding.eventId,
        precedingSweepTriggerBarIndex: preceding.triggerBarIndex
      };
      events.push(ev);
      break;
    }
  }
  events.sort(compareEvents2);
  const lifecycle = deriveMarketStructureLiquidityLifecycle({
    pools: liquidity.liquidityPools,
    events
  });
  return {
    schemaVersion: MARKET_STRUCTURE_LIQUIDITY_ADVANCED_INTERACTION_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_LIQUIDITY_ADVANCED_INTERACTION_RESEARCH_RULE_ID,
    evaluationBarIndex: E,
    horizonBars: horizon,
    foundationRuleId: FROZEN_LIQUIDITY_FOUNDATION_RULE_ID,
    ruleIds: {
      research: MARKET_STRUCTURE_LIQUIDITY_ADVANCED_INTERACTION_RESEARCH_RULE_ID,
      sweep: MARKET_STRUCTURE_LIQUIDITY_SWEEP_RULE_ID,
      taken: MARKET_STRUCTURE_LIQUIDITY_TAKEN_RULE_ID,
      reclaim: MARKET_STRUCTURE_LIQUIDITY_RECLAIM_RULE_ID,
      lifecycle: MARKET_STRUCTURE_LIQUIDITY_LIFECYCLE_DERIVATION_RULE_ID
    },
    events,
    lifecycle,
    limitations,
    unresolved
  };
}

// src/wave/market-structure/market-structure-liquidity-interaction.ts
var STANDARD_LIMITATIONS3 = [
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
var HIGH_SIDE_POOL_KINDS2 = /* @__PURE__ */ new Set([
  "SINGLE_HIGH",
  "EQH_CLUSTER"
]);
var LOW_SIDE_POOL_KINDS2 = /* @__PURE__ */ new Set([
  "SINGLE_LOW",
  "EQL_CLUSTER"
]);
function isPositiveFinitePrice2(price) {
  return Number.isFinite(price) && price > 0;
}
function isValidPriceBand2(band) {
  return isPositiveFinitePrice2(band.lowerBound) && isPositiveFinitePrice2(band.upperBound) && band.lowerBound <= band.upperBound;
}
function sideForPoolKind2(poolKind) {
  if (HIGH_SIDE_POOL_KINDS2.has(poolKind)) return "HIGH_SIDE";
  if (LOW_SIDE_POOL_KINDS2.has(poolKind)) return "LOW_SIDE";
  return null;
}
function wickTouchesPool(side, candle, referencePrice) {
  if (side === "HIGH_SIDE") {
    return candle.high >= referencePrice;
  }
  return candle.low <= referencePrice;
}
function buildEventId(poolId, triggerBarIndex) {
  return `li:${poolId}:LIQUIDITY_WICK_TOUCH:${triggerBarIndex}`;
}
function resolveHorizonBars2(horizonBars) {
  const raw = horizonBars ?? DEFAULT_LIQUIDITY_INTERACTION_HORIZON_BARS;
  if (!Number.isInteger(raw) || raw <= 0) {
    return { horizon: raw, invalid: true };
  }
  return { horizon: raw, invalid: false };
}
function buildMarketStructureLiquidityInteractionContext(input) {
  const { snapshot, candles } = input;
  const E = snapshot.evaluationBarIndex;
  const candleCount = candles.length;
  if (candleCount === 0 || !Number.isInteger(E) || E < 0 || E >= candleCount) {
    throw new MarketStructureInvalidEvaluationBarIndexError(E, candleCount);
  }
  const { horizon, invalid: invalidHorizon } = resolveHorizonBars2(input.horizonBars);
  const unresolved = [];
  const limitations = [...STANDARD_LIMITATIONS3];
  if (invalidHorizon) {
    unresolved.push({
      code: "INVALID_HORIZON_BARS",
      message: `horizonBars must be a positive integer; received ${String(input.horizonBars)}.`
    });
    return {
      schemaVersion: MARKET_STRUCTURE_LIQUIDITY_INTERACTION_CONTEXT_SCHEMA_VERSION,
      ruleId: MARKET_STRUCTURE_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID,
      evaluationBarIndex: E,
      horizonBars: horizon,
      foundationRuleId: FROZEN_LIQUIDITY_FOUNDATION_RULE_ID,
      ruleIds: { touch: MARKET_STRUCTURE_LIQUIDITY_WICK_TOUCH_RULE_ID },
      events: [],
      limitations,
      unresolved
    };
  }
  const liquidity = snapshot.liquidity;
  if (!liquidity?.liquidityPools) {
    unresolved.push({
      code: "MISSING_LIQUIDITY_FOUNDATION",
      message: "snapshot.liquidity.liquidityPools is required for MSL-6 interaction."
    });
    return {
      schemaVersion: MARKET_STRUCTURE_LIQUIDITY_INTERACTION_CONTEXT_SCHEMA_VERSION,
      ruleId: MARKET_STRUCTURE_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID,
      evaluationBarIndex: E,
      horizonBars: horizon,
      foundationRuleId: FROZEN_LIQUIDITY_FOUNDATION_RULE_ID,
      ruleIds: { touch: MARKET_STRUCTURE_LIQUIDITY_WICK_TOUCH_RULE_ID },
      events: [],
      limitations,
      unresolved
    };
  }
  const start = E + 1;
  const lastIndex = candleCount - 1;
  const end = Math.min(E + horizon, lastIndex);
  if (start > lastIndex) {
    unresolved.push({
      code: "NO_FUTURE_DATA",
      message: "No bars after evaluation index; interaction window empty."
    });
    limitations.push("INSUFFICIENT_FUTURE_BARS");
    return {
      schemaVersion: MARKET_STRUCTURE_LIQUIDITY_INTERACTION_CONTEXT_SCHEMA_VERSION,
      ruleId: MARKET_STRUCTURE_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID,
      evaluationBarIndex: E,
      horizonBars: horizon,
      foundationRuleId: FROZEN_LIQUIDITY_FOUNDATION_RULE_ID,
      ruleIds: { touch: MARKET_STRUCTURE_LIQUIDITY_WICK_TOUCH_RULE_ID },
      events: [],
      limitations,
      unresolved
    };
  }
  const scannable = [];
  for (const pool of liquidity.liquidityPools) {
    const side = sideForPoolKind2(pool.poolKind);
    if (!side) {
      continue;
    }
    const priceInvalid = !isPositiveFinitePrice2(pool.price);
    const bandInvalid = !isValidPriceBand2(pool.priceBand);
    if (priceInvalid || bandInvalid) {
      unresolved.push({
        code: "INVALID_LIQUIDITY_PRICE",
        message: `poolId=${pool.poolId}; non-finite, non-positive, or invalid price band.`
      });
      continue;
    }
    scannable.push({ pool, side });
  }
  const seen = /* @__PURE__ */ new Set();
  const events = [];
  for (let barIndex = start; barIndex <= end; barIndex++) {
    const candle = candles[barIndex];
    for (const { pool, side } of scannable) {
      const ref = pool.price;
      if (!wickTouchesPool(side, candle, ref)) {
        continue;
      }
      const dedupeKey = `${pool.poolId}:${barIndex}`;
      if (seen.has(dedupeKey)) {
        continue;
      }
      seen.add(dedupeKey);
      events.push({
        eventId: buildEventId(pool.poolId, barIndex),
        eventType: "LIQUIDITY_WICK_TOUCH",
        ruleId: MARKET_STRUCTURE_LIQUIDITY_WICK_TOUCH_RULE_ID,
        poolId: pool.poolId,
        poolKind: pool.poolKind,
        side,
        referencePrice: ref,
        referenceScope: pool.scope,
        sourcePivotIndices: [...pool.sourcePivotIndices],
        triggerBarIndex: barIndex,
        triggerTimestamp: candle.time,
        knownAtBarIndex: barIndex,
        evidenceTag: "DIRECT_OBSERVATION",
        priceBand: { ...pool.priceBand }
      });
    }
  }
  events.sort((a, b) => {
    if (a.triggerBarIndex !== b.triggerBarIndex) {
      return a.triggerBarIndex - b.triggerBarIndex;
    }
    return a.poolId.localeCompare(b.poolId);
  });
  return {
    schemaVersion: MARKET_STRUCTURE_LIQUIDITY_INTERACTION_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID,
    evaluationBarIndex: E,
    horizonBars: horizon,
    foundationRuleId: FROZEN_LIQUIDITY_FOUNDATION_RULE_ID,
    ruleIds: { touch: MARKET_STRUCTURE_LIQUIDITY_WICK_TOUCH_RULE_ID },
    events,
    limitations,
    unresolved
  };
}

// src/wave/market-structure/market-structure-break-types.ts
var MARKET_STRUCTURE_BREAK_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_BREAK_RESEARCH_RULE_ID = "MARKET_STRUCTURE_BREAK_RESEARCH_V1";
var MARKET_STRUCTURE_BREAK_TRIGGER_WICK_INCLUSIVE_RULE_ID = "MARKET_STRUCTURE_BREAK_TRIGGER_WICK_INCLUSIVE_V1";
var MARKET_STRUCTURE_BREAK_REFERENCE_REGISTRY_RULE_ID = "MARKET_STRUCTURE_BREAK_REFERENCE_REGISTRY_V1";
var MARKET_STRUCTURE_BREAK_OBSERVATION_RULE_ID = "MARKET_STRUCTURE_BREAK_OBSERVATION_V1";
var MARKET_STRUCTURE_BOS_CONTINUATION_RULE_ID = "MARKET_STRUCTURE_BOS_CONTINUATION_V1";
var MARKET_STRUCTURE_CHOCH_COUNTER_BREAK_RULE_ID = "MARKET_STRUCTURE_CHOCH_COUNTER_BREAK_V1";
var MARKET_STRUCTURE_PROTECTED_BREAK_CONSUME_RULE_ID = "MARKET_STRUCTURE_PROTECTED_BREAK_CONSUME_V1";
var MARKET_STRUCTURE_BREAK_PRICE_EPS = 1e-9;

// src/wave/market-structure/market-structure-break.ts
var STANDARD_LIMITATIONS4 = [
  "break_rule_is_research_only",
  "not_production_invalidation",
  "mss_not_in_msl4_v1",
  `break_context_rule_id=${MARKET_STRUCTURE_BREAK_RESEARCH_RULE_ID}`
];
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
  const meta2 = metadataForPivot(
    snapshot,
    candidate.pivotIndex,
    candidate.type,
    candidate.protectedStatusKnownAtBarIndex
  );
  mergeRegistryEntry(map, {
    ...meta2,
    referencePivotIndex: candidate.pivotIndex,
    referencePrice: candidate.price,
    referenceType: candidate.type,
    referenceKnownAtBarIndex: Math.max(
      meta2.referenceKnownAtBarIndex,
      candidate.protectedStatusKnownAtBarIndex
    ),
    referenceScope: candidate.scope ?? meta2.referenceScope,
    referenceStructureLabel: candidate.structureLabelAtSelection ?? meta2.referenceStructureLabel,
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
    const meta2 = metadataForPivot(snapshot, swing.index, swing.type, knownAt);
    mergeRegistryEntry(map, {
      ...meta2,
      referencePivotIndex: swing.index,
      referencePrice: swing.price,
      referenceType: swing.type,
      referenceKnownAtBarIndex: knownAt,
      addSource: "SWING"
    });
    const ann = annotationForPivot(snapshot, swing.index, swing.type);
    if (ann && ann.equalStructureDiagnostic !== "NONE") {
      mergeRegistryEntry(map, {
        ...meta2,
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
      const meta2 = metadataForPivot(snapshot, pivotIndex, kind, knownAt);
      mergeRegistryEntry(map, {
        ...meta2,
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
  const limitations = [...STANDARD_LIMITATIONS4];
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

// src/wave/types.ts
var DEFAULT_SWING_CONFIG = {
  leftBars: 5,
  rightBars: 5,
  atrPeriod: 14,
  minAtrMultiplier: 0.5
};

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
    const atrAt = atrSeries[i] > 0 ? atrSeries[i] : trueRange(candles, i);
    if (isPivotHigh(candles, i, leftBars, rightBars)) {
      const prominence = pivotProminence(
        candles,
        i,
        "HIGH",
        leftBars,
        rightBars
      );
      if (prominence < atrAt * minAtrMultiplier) {
        continue;
      }
      const strength = computeSwingStrength(
        prominence,
        atrAt,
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
      if (prominence < atrAt * minAtrMultiplier) {
        continue;
      }
      const strength = computeSwingStrength(
        prominence,
        atrAt,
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

// src/wave/market-structure/market-structure-liquidity-types.ts
var MARKET_STRUCTURE_LIQUIDITY_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_LIQUIDITY_RESEARCH_RULE_ID = "MARKET_STRUCTURE_LIQUIDITY_RESEARCH_V1";
var MARKET_STRUCTURE_BSL_CANDIDATE_RULE_ID = "MARKET_STRUCTURE_BSL_CANDIDATE_V1";
var MARKET_STRUCTURE_SSL_CANDIDATE_RULE_ID = "MARKET_STRUCTURE_SSL_CANDIDATE_V1";
var MARKET_STRUCTURE_EQUALITY_HYBRID_TOLERANCE_RULE_ID = "MARKET_STRUCTURE_EQUALITY_HYBRID_TOLERANCE_V1";
var MARKET_STRUCTURE_EQH_PAIRWISE_OBSERVATION_RULE_ID = "MARKET_STRUCTURE_EQH_PAIRWISE_OBSERVATION_V1";
var MARKET_STRUCTURE_EQL_PAIRWISE_OBSERVATION_RULE_ID = "MARKET_STRUCTURE_EQL_PAIRWISE_OBSERVATION_V1";
var MARKET_STRUCTURE_EQH_CLUSTER_RULE_ID = "MARKET_STRUCTURE_EQH_CLUSTER_V1";
var MARKET_STRUCTURE_EQL_CLUSTER_RULE_ID = "MARKET_STRUCTURE_EQL_CLUSTER_V1";
var MARKET_STRUCTURE_CLUSTER_REPRESENTATIVE_EARLIEST_PIVOT_RULE_ID = "MARKET_STRUCTURE_CLUSTER_REPRESENTATIVE_EARLIEST_PIVOT_V1";
var MARKET_STRUCTURE_LIQUIDITY_POOL_CANDIDATE_RULE_ID = "MARKET_STRUCTURE_LIQUIDITY_POOL_CANDIDATE_V1";
var MARKET_STRUCTURE_EQUALITY_MIN_ABS_EPS = 1e-9;
var MARKET_STRUCTURE_EQUALITY_RELATIVE_EPS = 5e-4;

// src/wave/market-structure/market-structure-liquidity.ts
var STANDARD_LIMITATIONS5 = [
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
var UnionFind = class {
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
  const limitations = [...STANDARD_LIMITATIONS5];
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

// src/wave/market-structure/market-structure-protected.ts
var STANDARD_PROTECTED_LIMITATIONS = [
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
function emitC3Candidates(map, snapshot, trend2) {
  const E = snapshot.evaluationBarIndex;
  const rightBars = snapshot.confirmationLagBars;
  const swings = snapshot.confirmedSwings;
  if (trend2 === "BULLISH") {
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
  } else if (trend2 === "BEARISH") {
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
function emitC5Candidates(map, snapshot, trend2) {
  const E = snapshot.evaluationBarIndex;
  const rightBars = snapshot.confirmationLagBars;
  const swings = snapshot.confirmedSwings;
  if (trend2 === "BULLISH") {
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
  } else if (trend2 === "BEARISH") {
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
function emitC6Candidates(map, snapshot, trend2) {
  const E = snapshot.evaluationBarIndex;
  const rightBars = snapshot.confirmationLagBars;
  const swings = snapshot.confirmedSwings;
  if (trend2 === "BULLISH") {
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
  } else if (trend2 === "BEARISH") {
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
function collectUnresolved(snapshot, trend2, lowCandidates, highCandidates) {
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
  if (trend2 === "NEUTRAL") {
    unresolved.push({
      code: "TREND_NEUTRAL",
      message: "Trend is NEUTRAL; C3/C5/C6 low/high side candidates are not emitted (read-only trend context)."
    });
  }
  if (trend2 === "BULLISH" && lowCandidates.length === 0 && snapshot.confirmedSwings.length >= 2) {
    unresolved.push({
      code: "INSUFFICIENT_BULLISH_LOW_CANDIDATES",
      message: "Bullish context but no causal HL low / external spine / pair-from candidates at E."
    });
  }
  if (trend2 === "BEARISH" && highCandidates.length === 0 && snapshot.confirmedSwings.length >= 2) {
    unresolved.push({
      code: "INSUFFICIENT_BEARISH_HIGH_CANDIDATES",
      message: "Bearish context but no causal LH high / external spine / pair-from candidates at E."
    });
  }
  if (trend2 === "BULLISH" && lowCandidates.length > 1) {
    unresolved.push({
      code: "MULTIPLE_PROTECTED_LOW_CANDIDATES_NO_SINGLE_SELECTION",
      message: `${lowCandidates.length} distinct protected low candidates at E=${E}; no deterministic tie-break applied.`
    });
  }
  if (trend2 === "BEARISH" && highCandidates.length > 1) {
    unresolved.push({
      code: "MULTIPLE_PROTECTED_HIGH_CANDIDATES_NO_SINGLE_SELECTION",
      message: `${highCandidates.length} distinct protected high candidates at E=${E}; no deterministic tie-break applied.`
    });
  }
  return unresolved;
}
function buildMarketStructureProtectedContext(input) {
  const snapshot = input.snapshot;
  const trend2 = detectTrend([...snapshot.confirmedSwings]);
  return buildProtectedContextInner(snapshot, trend2);
}
function buildProtectedContextInner(snapshot, trend2) {
  const E = snapshot.evaluationBarIndex;
  const lowMap = /* @__PURE__ */ new Map();
  const highMap = /* @__PURE__ */ new Map();
  if (trend2 === "BULLISH") {
    const bullishLow = /* @__PURE__ */ new Map();
    emitC3Candidates(bullishLow, snapshot, trend2);
    emitC5Candidates(bullishLow, snapshot, trend2);
    emitC6Candidates(bullishLow, snapshot, trend2);
    for (const c of bullishLow.values()) {
      mergeCandidate(lowMap, c);
    }
  } else if (trend2 === "BEARISH") {
    const bearishHigh = /* @__PURE__ */ new Map();
    emitC3Candidates(bearishHigh, snapshot, trend2);
    emitC5Candidates(bearishHigh, snapshot, trend2);
    emitC6Candidates(bearishHigh, snapshot, trend2);
    for (const c of bearishHigh.values()) {
      mergeCandidate(highMap, c);
    }
  }
  const protectedLows = [...lowMap.values()].sort((a, b) => a.pivotIndex - b.pivotIndex);
  const protectedHighs = [...highMap.values()].sort((a, b) => a.pivotIndex - b.pivotIndex);
  const limitations = [...STANDARD_PROTECTED_LIMITATIONS];
  limitations.push(`trend_context_read_only=${trend2}`);
  const unresolved = collectUnresolved(snapshot, trend2, protectedLows, protectedHighs);
  return {
    ruleId: MARKET_STRUCTURE_PROTECTED_LEVEL_RESEARCH_RULE_ID,
    evaluationBarIndex: E,
    trendContext: trend2,
    protectedHighs,
    protectedLows,
    unresolved,
    limitations
  };
}

// src/wave/market-structure/market-structure-zigzag.ts
var PRICE_EQUAL_EPS = 1e-9;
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

// src/wave/market-structure/market-structure-snapshot.ts
var STANDARD_LIMITATIONS6 = [
  "descriptive_structure_foundation_only",
  "not_trading_signal",
  "not_bos_choch_liquidity",
  "trend_not_equivalent_to_market_structure",
  "internal_external_scope_not_production_rule",
  `internal_external_rule_id=${MARKET_STRUCTURE_INTERNAL_EXTERNAL_RULE_ID}`
];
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
  const limitations = [...STANDARD_LIMITATIONS6];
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

// src/wave/market-structure/market-structure-mtf-alignment-types.ts
var MARKET_STRUCTURE_MTF_ALIGNMENT_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_MTF_ALIGNMENT_RESEARCH_RULE_ID = "MARKET_STRUCTURE_MTF_ALIGNMENT_RESEARCH_V1";
var MARKET_STRUCTURE_HTF_CLOSED_BAR_SELECTION_RULE_ID = "MARKET_STRUCTURE_HTF_CLOSED_BAR_SELECTION_V1";
var MARKET_STRUCTURE_CROSS_TF_KNOWN_AT_VISIBILITY_RULE_ID = "MARKET_STRUCTURE_CROSS_TF_KNOWN_AT_VISIBILITY_V1";

// src/wave/market-structure/market-structure-mtf-alignment.ts
var STANDARD_LIMITATIONS7 = [
  "mtf_causal_alignment_only",
  "htf_closed_bar_prefix_only",
  "cross_tf_timestamp_visibility",
  "not_production_signal",
  "not_wave_multi_timeframe_module",
  "no_cross_tf_liquidity_interaction",
  "no_aggregation_in_msl7a",
  `mtf_alignment_rule_id=${MARKET_STRUCTURE_MTF_ALIGNMENT_RESEARCH_RULE_ID}`
];
function resolveHtfEvaluationBarIndex(input) {
  const timeframeId = normalizeTimeframeId(input.timeframeId);
  const durationMs = getTimeframeDurationMs(timeframeId);
  const candles = input.candles;
  if (!candles || candles.length === 0) {
    return {
      ok: false,
      code: "MISSING_TIMEFRAME_DATA",
      message: "HTF candle series is empty."
    };
  }
  if (durationMs === null) {
    return {
      ok: false,
      code: "MISSING_TIMEFRAME_DATA",
      message: `Unsupported HTF timeframeId for duration: ${input.timeframeId}.`
    };
  }
  if (!Number.isFinite(input.ltfEvaluationTimestamp)) {
    return {
      ok: false,
      code: "MISSING_TIMEFRAME_DATA",
      message: "ltfEvaluationTimestamp must be finite."
    };
  }
  const T_LTF = input.ltfEvaluationTimestamp;
  let selected = null;
  let selectedClose = null;
  for (let i = 0; i < candles.length; i++) {
    const closeTs = barCloseTimestamp(candles[i], timeframeId);
    if (closeTs === null) {
      continue;
    }
    if (closeTs <= T_LTF) {
      selected = i;
      selectedClose = closeTs;
    }
  }
  if (selected === null || selectedClose === null) {
    return {
      ok: false,
      code: "INSUFFICIENT_HTF_CONTEXT",
      message: "No HTF bar with barCloseTimestamp <= ltfEvaluationTimestamp."
    };
  }
  return {
    ok: true,
    evaluationBarIndex: selected,
    evaluationTimestamp: candles[selected].time,
    closeTimestamp: selectedClose,
    closed: true,
    causal: true
  };
}
function buildHtfVisibilityView(input) {
  const { snapshot, htfCandles, htfTimeframeId, ltfEvaluationTimestamp } = input;
  const tf = normalizeTimeframeId(htfTimeframeId);
  const lag = snapshot.confirmationLagBars;
  const visibleAt = (barIndex) => {
    const ts = knownAtTimestampFromBarIndex(htfCandles, barIndex, tf);
    return ts !== null && isKnownAtOrBefore(ts, ltfEvaluationTimestamp);
  };
  const confirmedSwingIndices = snapshot.confirmedSwings.filter((s) => visibleAt(s.index + lag)).map((s) => s.index);
  const structurePairIndices = snapshot.structurePairs.filter((p) => visibleAt(p.knownAtBarIndex)).map((p) => p.fromIndex);
  const zigzagSpinePivotIndices = snapshot.zigzag.zigzagSpine.filter((a) => visibleAt(a.knownAtBarIndex)).map((a) => a.pivotIndex);
  const internalStructurePivotIndices = snapshot.zigzag.internalStructure.filter((a) => visibleAt(a.knownAtBarIndex)).map((a) => a.pivotIndex);
  const protectedHighPivotIndices = snapshot.protected.protectedHighs.filter((c) => visibleAt(c.protectedStatusKnownAtBarIndex)).map((c) => c.pivotIndex);
  const protectedLowPivotIndices = snapshot.protected.protectedLows.filter((c) => visibleAt(c.protectedStatusKnownAtBarIndex)).map((c) => c.pivotIndex);
  const breakClassifiedEventIds = snapshot.break.classifiedEvents.filter((e) => visibleAt(e.knownAtBarIndex)).map((e) => e.eventId);
  const breakObservationIds = snapshot.break.breakObservations.filter((o) => visibleAt(o.knownAtBarIndex)).map((o) => o.observationId);
  const bslCandidateIds = snapshot.liquidity.bslCandidates.filter((c) => visibleAt(c.knownAtBarIndex)).map((c) => c.candidateId);
  const sslCandidateIds = snapshot.liquidity.sslCandidates.filter((c) => visibleAt(c.knownAtBarIndex)).map((c) => c.candidateId);
  const equalHighObservationIds = snapshot.liquidity.equalHighObservations.filter((o) => visibleAt(o.knownAtBarIndex)).map((o) => o.observationId);
  const equalLowObservationIds = snapshot.liquidity.equalLowObservations.filter((o) => visibleAt(o.knownAtBarIndex)).map((o) => o.observationId);
  const liquidityPoolIds = snapshot.liquidity.liquidityPools.filter((p) => visibleAt(p.knownAtBarIndex)).map((p) => p.poolId);
  return {
    ruleId: MARKET_STRUCTURE_CROSS_TF_KNOWN_AT_VISIBILITY_RULE_ID,
    ltfEvaluationTimestamp,
    confirmedSwingIndices,
    structurePairIndices,
    zigzagSpinePivotIndices,
    internalStructurePivotIndices,
    protectedHighPivotIndices,
    protectedLowPivotIndices,
    breakClassifiedEventIds,
    breakObservationIds,
    bslCandidateIds,
    sslCandidateIds,
    equalHighObservationIds,
    equalLowObservationIds,
    liquidityPoolIds
  };
}
function buildMarketStructureMtfAlignmentContext(input) {
  const ltfTf = normalizeTimeframeId(input.ltfTimeframeId);
  const htfTf = normalizeTimeframeId(input.htfTimeframeId);
  const unresolved = [];
  const limitations = [...STANDARD_LIMITATIONS7];
  const ltfCount = input.ltfCandles.length;
  const E_LTF = input.ltfEvaluationBarIndex;
  if (ltfCount === 0 || !Number.isInteger(E_LTF) || E_LTF < 0 || E_LTF >= ltfCount) {
    throw new MarketStructureInvalidEvaluationBarIndexError(E_LTF, ltfCount);
  }
  if (getTimeframeDurationMs(ltfTf) === null) {
    unresolved.push({
      code: "MISSING_TIMEFRAME_DATA",
      message: `Unsupported LTF timeframeId: ${input.ltfTimeframeId}.`
    });
  }
  const T_LTF = input.ltfCandles[E_LTF].time;
  const ltfSnapshot = buildMarketStructureSnapshotAtBar({
    candles: input.ltfCandles,
    evaluationBarIndex: E_LTF,
    swingConfig: input.swingConfig
  });
  const htfResolution = resolveHtfEvaluationBarIndex({
    candles: input.htfCandles,
    timeframeId: htfTf,
    ltfEvaluationTimestamp: T_LTF
  });
  if (!htfResolution.ok) {
    unresolved.push({
      code: htfResolution.code,
      message: htfResolution.message
    });
    return {
      schemaVersion: MARKET_STRUCTURE_MTF_ALIGNMENT_CONTEXT_SCHEMA_VERSION,
      ruleId: MARKET_STRUCTURE_MTF_ALIGNMENT_RESEARCH_RULE_ID,
      ruleIds: {
        htfSelection: MARKET_STRUCTURE_HTF_CLOSED_BAR_SELECTION_RULE_ID,
        visibility: MARKET_STRUCTURE_CROSS_TF_KNOWN_AT_VISIBILITY_RULE_ID
      },
      ltf: {
        timeframeId: ltfTf,
        evaluationBarIndex: E_LTF,
        evaluationTimestamp: T_LTF,
        snapshot: ltfSnapshot
      },
      htf: null,
      alignment: {
        ltfEvaluationTimestamp: T_LTF,
        htfEvaluationBarIndex: null,
        htfEvaluationTimestamp: null,
        htfBarCloseTimestamp: null,
        htfBarClosedAtLtfEvaluation: false,
        causal: false
      },
      visibility: null,
      unresolved,
      limitations
    };
  }
  const E_HTF = htfResolution.evaluationBarIndex;
  const htfPrefix = input.htfCandles.slice(0, E_HTF + 1);
  const htfSnapshot = buildMarketStructureSnapshotAtBar({
    candles: htfPrefix,
    evaluationBarIndex: E_HTF,
    swingConfig: input.swingConfig
  });
  const visibility = buildHtfVisibilityView({
    snapshot: htfSnapshot,
    htfCandles: htfPrefix,
    htfTimeframeId: htfTf,
    ltfEvaluationTimestamp: T_LTF
  });
  return {
    schemaVersion: MARKET_STRUCTURE_MTF_ALIGNMENT_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_MTF_ALIGNMENT_RESEARCH_RULE_ID,
    ruleIds: {
      htfSelection: MARKET_STRUCTURE_HTF_CLOSED_BAR_SELECTION_RULE_ID,
      visibility: MARKET_STRUCTURE_CROSS_TF_KNOWN_AT_VISIBILITY_RULE_ID
    },
    ltf: {
      timeframeId: ltfTf,
      evaluationBarIndex: E_LTF,
      evaluationTimestamp: T_LTF,
      snapshot: ltfSnapshot
    },
    htf: {
      timeframeId: htfTf,
      evaluationBarIndex: E_HTF,
      evaluationTimestamp: htfSnapshot.evaluationTimestamp,
      htfBarCloseTimestamp: htfResolution.closeTimestamp,
      snapshot: htfSnapshot
    },
    alignment: {
      ltfEvaluationTimestamp: T_LTF,
      htfEvaluationBarIndex: E_HTF,
      htfEvaluationTimestamp: htfSnapshot.evaluationTimestamp,
      htfBarCloseTimestamp: htfResolution.closeTimestamp,
      htfBarClosedAtLtfEvaluation: htfResolution.closeTimestamp <= T_LTF,
      causal: true
    },
    visibility,
    unresolved,
    limitations
  };
}

// src/wave/market-structure/market-structure-liquidity-structure-association-types.ts
var MARKET_STRUCTURE_LIQUIDITY_STRUCTURE_ASSOCIATION_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_LIQUIDITY_STRUCTURE_ASSOCIATION_RESEARCH_RULE_ID = "MARKET_STRUCTURE_LIQUIDITY_STRUCTURE_ASSOCIATION_RESEARCH_V1";
var MARKET_STRUCTURE_LIQUIDITY_TO_STRUCTURE_ORDERING_RULE_ID = "MARKET_STRUCTURE_LIQUIDITY_TO_STRUCTURE_ORDERING_V1";

// src/wave/market-structure/market-structure-liquidity-structure-association.ts
var STANDARD_LIMITATIONS8 = [
  "research_only",
  "descriptive_association_only",
  "no_predictive_claim",
  "no_sweep",
  "no_taken",
  "no_grab",
  "no_reclaim",
  "no_mss",
  "no_production_signal",
  "liquidity_frozen_at_E",
  "structure_observation_extends_past_liquidity_evaluation",
  "bos_choch_classification_unchanged",
  `association_rule_id=${MARKET_STRUCTURE_LIQUIDITY_STRUCTURE_ASSOCIATION_RESEARCH_RULE_ID}`
];
function resolveHorizonBars3(horizonBars) {
  const raw = horizonBars ?? DEFAULT_LIQUIDITY_INTERACTION_HORIZON_BARS;
  if (!Number.isInteger(raw) || raw <= 0) {
    return { horizon: raw, invalid: true };
  }
  return { horizon: raw, invalid: false };
}
function associationTypeForStructure(eventType) {
  if (eventType === "BOS") return "LIQUIDITY_TO_BOS";
  if (eventType === "CHoCH") return "LIQUIDITY_TO_CHOCH";
  return null;
}
function buildAssociationId(liquidityEventId, structureEventId) {
  return `lsa:${liquidityEventId}:${structureEventId}`;
}
function orderingValid(touchBar, touchTs, structureBar, structureTs) {
  if (structureBar < touchBar) {
    return false;
  }
  if (structureBar === touchBar) {
    return structureTs >= touchTs;
  }
  return structureTs >= touchTs;
}
function buildMarketStructureLiquidityStructureAssociationContext(input) {
  const tf = normalizeTimeframeId(input.timeframeId ?? "1H");
  const candles = input.candles;
  const E = input.evaluationBarIndex;
  const count = candles.length;
  const { horizon, invalid: invalidHorizon } = resolveHorizonBars3(input.horizonBars);
  const unresolved = [];
  const limitations = [...STANDARD_LIMITATIONS8];
  if (count === 0 || !Number.isInteger(E) || E < 0 || E >= count) {
    throw new MarketStructureInvalidEvaluationBarIndexError(E, count);
  }
  const T_E = candles[E].time;
  const lastIndex = count - 1;
  const E_struct = Math.min(E + horizon, lastIndex);
  const T_struct = candles[E_struct].time;
  if (invalidHorizon) {
    unresolved.push({
      code: "INVALID_HORIZON_BARS",
      message: `horizonBars must be a positive integer; received ${String(input.horizonBars)}.`
    });
    return {
      schemaVersion: MARKET_STRUCTURE_LIQUIDITY_STRUCTURE_ASSOCIATION_CONTEXT_SCHEMA_VERSION,
      ruleId: MARKET_STRUCTURE_LIQUIDITY_STRUCTURE_ASSOCIATION_RESEARCH_RULE_ID,
      ruleIds: {
        association: MARKET_STRUCTURE_LIQUIDITY_STRUCTURE_ASSOCIATION_RESEARCH_RULE_ID,
        ordering: MARKET_STRUCTURE_LIQUIDITY_TO_STRUCTURE_ORDERING_RULE_ID
      },
      evaluationBarIndex: E,
      evaluationTimestamp: T_E,
      horizonBars: horizon,
      structureEvaluationBarIndex: E_struct,
      structureEvaluationTimestamp: T_struct,
      associations: [],
      unresolved,
      limitations
    };
  }
  const snapshotAtE = buildMarketStructureSnapshotAtBar({
    candles,
    evaluationBarIndex: E,
    swingConfig: input.swingConfig
  });
  const liquidityCtx = buildMarketStructureLiquidityInteractionContext({
    snapshot: snapshotAtE,
    candles,
    horizonBars: horizon
  });
  for (const u of liquidityCtx.unresolved) {
    unresolved.push({ code: u.code, message: u.message });
  }
  const snapshotAtEStruct = buildMarketStructureSnapshotAtBar({
    candles,
    evaluationBarIndex: E_struct,
    swingConfig: input.swingConfig
  });
  const breakCtx = buildMarketStructureBreakContext({
    snapshot: snapshotAtEStruct,
    candles
  });
  for (const u of breakCtx.unresolved) {
    unresolved.push({ code: u.code, message: u.message });
  }
  const liquidityEvents = liquidityCtx.events.filter(
    (ev) => ev.eventType === "LIQUIDITY_WICK_TOUCH"
  );
  const structureEvents = breakCtx.classifiedEvents;
  const seen = /* @__PURE__ */ new Set();
  const associations = [];
  for (const liq of liquidityEvents) {
    for (const structure of structureEvents) {
      const assocType = associationTypeForStructure(structure.eventType);
      if (!assocType) {
        continue;
      }
      const touchBar = liq.triggerBarIndex;
      const structureBar = structure.triggerBarIndex;
      const structureTs = candles[structureBar]?.time;
      if (structureTs === void 0) {
        continue;
      }
      if (!orderingValid(
        touchBar,
        liq.triggerTimestamp,
        structureBar,
        structureTs
      )) {
        continue;
      }
      const associationId = buildAssociationId(liq.eventId, structure.eventId);
      if (seen.has(associationId)) {
        continue;
      }
      seen.add(associationId);
      const knownAtTs = knownAtTimestampFromBarIndex(candles, structureBar, tf) ?? structureTs;
      associations.push({
        associationId,
        associationType: assocType,
        ruleId: MARKET_STRUCTURE_LIQUIDITY_STRUCTURE_ASSOCIATION_RESEARCH_RULE_ID,
        orderingRuleId: MARKET_STRUCTURE_LIQUIDITY_TO_STRUCTURE_ORDERING_RULE_ID,
        sourceLiquidityEventId: liq.eventId,
        targetStructureEventId: structure.eventId,
        structureEventType: structure.eventType,
        timeframeId: tf,
        liquidityTriggerBarIndex: touchBar,
        structureTriggerBarIndex: structureBar,
        barsBetween: structureBar - touchBar,
        liquidityTriggerTimestamp: liq.triggerTimestamp,
        structureTriggerTimestamp: structureTs,
        knownAtTimestamp: knownAtTs,
        evidenceTag: "DIRECT_OBSERVATION"
      });
    }
  }
  associations.sort((a, b) => {
    if (a.liquidityTriggerBarIndex !== b.liquidityTriggerBarIndex) {
      return a.liquidityTriggerBarIndex - b.liquidityTriggerBarIndex;
    }
    if (a.structureTriggerBarIndex !== b.structureTriggerBarIndex) {
      return a.structureTriggerBarIndex - b.structureTriggerBarIndex;
    }
    return a.associationId.localeCompare(b.associationId);
  });
  return {
    schemaVersion: MARKET_STRUCTURE_LIQUIDITY_STRUCTURE_ASSOCIATION_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_LIQUIDITY_STRUCTURE_ASSOCIATION_RESEARCH_RULE_ID,
    ruleIds: {
      association: MARKET_STRUCTURE_LIQUIDITY_STRUCTURE_ASSOCIATION_RESEARCH_RULE_ID,
      ordering: MARKET_STRUCTURE_LIQUIDITY_TO_STRUCTURE_ORDERING_RULE_ID
    },
    evaluationBarIndex: E,
    evaluationTimestamp: T_E,
    horizonBars: horizon,
    structureEvaluationBarIndex: E_struct,
    structureEvaluationTimestamp: T_struct,
    associations,
    unresolved,
    limitations
  };
}

// src/wave/market-structure/market-structure-cross-tf-liquidity-interaction-types.ts
var MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_INTERACTION_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID = "MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_INTERACTION_RESEARCH_V1";
var MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_WICK_TOUCH_RULE_ID = "MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_WICK_TOUCH_V1";

// src/wave/market-structure/market-structure-cross-tf-liquidity-interaction.ts
var STANDARD_LIMITATIONS9 = [
  "cross_tf_liquidity_interaction_research_only",
  "no_sweep",
  "no_taken",
  "no_grab",
  "no_reclaim",
  "no_mss",
  "no_bos_choch_coupling",
  "protected_not_liquidity",
  "no_production_signal",
  "causal_htf_visibility",
  "derived_or_native_htf_input",
  "observation_window_e_plus_1_to_horizon",
  "no_future_pool_rebuild",
  "no_silent_timeframe_fallback",
  `cross_tf_rule_id=${MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID}`
];
var HIGH_SIDE_POOL_KINDS3 = /* @__PURE__ */ new Set([
  "SINGLE_HIGH",
  "EQH_CLUSTER"
]);
var LOW_SIDE_POOL_KINDS3 = /* @__PURE__ */ new Set([
  "SINGLE_LOW",
  "EQL_CLUSTER"
]);
function sideForPoolKind3(poolKind) {
  if (HIGH_SIDE_POOL_KINDS3.has(poolKind)) return "HIGH_SIDE";
  if (LOW_SIDE_POOL_KINDS3.has(poolKind)) return "LOW_SIDE";
  return null;
}
function wickTouchesPool2(side, candle, referencePrice) {
  if (side === "HIGH_SIDE") {
    return candle.high >= referencePrice;
  }
  return candle.low <= referencePrice;
}
function isPositiveFinitePrice3(price) {
  return Number.isFinite(price) && price > 0;
}
function buildCrossTfEventId(htfTimeframeId, poolId, ltfTriggerBarIndex) {
  return `ctf:${htfTimeframeId}:${poolId}:LIQUIDITY_WICK_TOUCH:${ltfTriggerBarIndex}`;
}
function resolveHorizonBars4(horizonBars) {
  const raw = horizonBars ?? DEFAULT_LIQUIDITY_INTERACTION_HORIZON_BARS;
  if (!Number.isInteger(raw) || raw <= 0) {
    return { horizon: raw, invalid: true };
  }
  return { horizon: raw, invalid: false };
}
function emptyResult(input, horizon, unresolved, extraLimitations = []) {
  const E = input.ltfEvaluationBarIndex;
  const T_LTF = input.ltfCandles.length > 0 && E >= 0 && E < input.ltfCandles.length ? input.ltfCandles[E].time : NaN;
  return {
    schemaVersion: MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_INTERACTION_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID,
    ruleIds: {
      interaction: MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID,
      touch: MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_WICK_TOUCH_RULE_ID
    },
    ltfEvaluationBarIndex: E,
    ltfEvaluationTimestamp: T_LTF,
    htfEvaluationBarIndex: null,
    htfEvaluationTimestamp: null,
    horizonBars: horizon,
    events: [],
    unresolved,
    limitations: [...STANDARD_LIMITATIONS9, ...extraLimitations]
  };
}
function buildMarketStructureCrossTfLiquidityInteractionContext(input) {
  const ltfTf = normalizeTimeframeId(input.ltfTimeframeId);
  const htfTf = normalizeTimeframeId(input.htfTimeframeId);
  const { horizon, invalid: invalidHorizon } = resolveHorizonBars4(input.horizonBars);
  const unresolved = [];
  const limitations = [...STANDARD_LIMITATIONS9];
  const ltfCandles = input.ltfCandles;
  const E_LTF = input.ltfEvaluationBarIndex;
  const ltfCount = ltfCandles.length;
  if (ltfCount === 0 || !Number.isInteger(E_LTF) || E_LTF < 0 || E_LTF >= ltfCount) {
    throw new MarketStructureInvalidEvaluationBarIndexError(E_LTF, ltfCount);
  }
  const T_LTF = ltfCandles[E_LTF].time;
  if (invalidHorizon) {
    unresolved.push({
      code: "INVALID_HORIZON_BARS",
      message: `horizonBars must be a positive integer; received ${String(input.horizonBars)}.`
    });
    return emptyResult(input, horizon, unresolved);
  }
  if (getTimeframeDurationMs(ltfTf) === null || getTimeframeDurationMs(htfTf) === null) {
    unresolved.push({
      code: "MISSING_TIMEFRAME_DATA",
      message: `Unsupported timeframe id: ${input.ltfTimeframeId} / ${input.htfTimeframeId}.`
    });
    return emptyResult(input, horizon, unresolved);
  }
  const mtf = buildMarketStructureMtfAlignmentContext({
    ltfCandles: input.ltfCandles,
    ltfEvaluationBarIndex: E_LTF,
    ltfTimeframeId: ltfTf,
    htfCandles: input.htfCandles,
    htfTimeframeId: htfTf,
    swingConfig: input.swingConfig
  });
  for (const u of mtf.unresolved) {
    unresolved.push(u);
  }
  if (!mtf.htf || !mtf.visibility) {
    return {
      schemaVersion: MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_INTERACTION_CONTEXT_SCHEMA_VERSION,
      ruleId: MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID,
      ruleIds: {
        interaction: MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID,
        touch: MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_WICK_TOUCH_RULE_ID
      },
      ltfEvaluationBarIndex: E_LTF,
      ltfEvaluationTimestamp: T_LTF,
      htfEvaluationBarIndex: null,
      htfEvaluationTimestamp: null,
      horizonBars: horizon,
      events: [],
      unresolved,
      limitations
    };
  }
  const E_HTF = mtf.htf.evaluationBarIndex;
  const htfPrefix = input.htfCandles.slice(0, E_HTF + 1);
  const visiblePoolIds = new Set(mtf.visibility.liquidityPoolIds);
  const pools = mtf.htf.snapshot.liquidity.liquidityPools.filter(
    (p) => visiblePoolIds.has(p.poolId)
  );
  const start = E_LTF + 1;
  const lastIndex = ltfCount - 1;
  const end = Math.min(E_LTF + horizon, lastIndex);
  if (start > lastIndex) {
    unresolved.push({
      code: "NO_FUTURE_DATA",
      message: "No bars after evaluation index; LTF observation window empty."
    });
    limitations.push("INSUFFICIENT_FUTURE_BARS");
    return {
      schemaVersion: MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_INTERACTION_CONTEXT_SCHEMA_VERSION,
      ruleId: MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID,
      ruleIds: {
        interaction: MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID,
        touch: MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_WICK_TOUCH_RULE_ID
      },
      ltfEvaluationBarIndex: E_LTF,
      ltfEvaluationTimestamp: T_LTF,
      htfEvaluationBarIndex: E_HTF,
      htfEvaluationTimestamp: mtf.htf.evaluationTimestamp,
      horizonBars: horizon,
      events: [],
      unresolved,
      limitations
    };
  }
  const seen = /* @__PURE__ */ new Set();
  const events = [];
  for (const pool of pools) {
    const side = sideForPoolKind3(pool.poolKind);
    if (!side || !isPositiveFinitePrice3(pool.price)) {
      continue;
    }
    const poolKnownAt = knownAtTimestampFromBarIndex(
      htfPrefix,
      pool.knownAtBarIndex,
      htfTf
    );
    if (poolKnownAt === null || !isKnownAtOrBefore(poolKnownAt, T_LTF)) {
      continue;
    }
    for (let barIndex = start; barIndex <= end; barIndex++) {
      const candle = ltfCandles[barIndex];
      if (candle.time < poolKnownAt) {
        continue;
      }
      if (!wickTouchesPool2(side, candle, pool.price)) {
        continue;
      }
      const dedupeKey = `${pool.poolId}:${barIndex}`;
      if (seen.has(dedupeKey)) {
        continue;
      }
      seen.add(dedupeKey);
      const knownAtTs = knownAtTimestampFromBarIndex(ltfCandles, barIndex, ltfTf) ?? candle.time;
      events.push({
        eventId: buildCrossTfEventId(htfTf, pool.poolId, barIndex),
        eventType: "LIQUIDITY_WICK_TOUCH",
        ruleId: MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_WICK_TOUCH_RULE_ID,
        sourceRuleId: MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID,
        htfTimeframeId: htfTf,
        ltfTimeframeId: ltfTf,
        htfPoolId: pool.poolId,
        htfPoolKind: pool.poolKind,
        htfPoolPrice: pool.price,
        htfPoolKnownAtTimestamp: poolKnownAt,
        ltfTriggerBarIndex: barIndex,
        ltfTriggerTimestamp: candle.time,
        knownAtTimestamp: knownAtTs,
        side,
        referenceScope: pool.scope,
        evidenceTag: "DIRECT_OBSERVATION",
        priceBand: { ...pool.priceBand }
      });
    }
  }
  events.sort((a, b) => {
    if (a.ltfTriggerBarIndex !== b.ltfTriggerBarIndex) {
      return a.ltfTriggerBarIndex - b.ltfTriggerBarIndex;
    }
    return a.htfPoolId.localeCompare(b.htfPoolId);
  });
  return {
    schemaVersion: MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_INTERACTION_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID,
    ruleIds: {
      interaction: MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID,
      touch: MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_WICK_TOUCH_RULE_ID
    },
    ltfEvaluationBarIndex: E_LTF,
    ltfEvaluationTimestamp: T_LTF,
    htfEvaluationBarIndex: E_HTF,
    htfEvaluationTimestamp: mtf.htf.evaluationTimestamp,
    horizonBars: horizon,
    events,
    unresolved,
    limitations
  };
}

// src/wave/market-structure/market-structure-mss-types.ts
var MARKET_STRUCTURE_MSS_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_MSS_RESEARCH_RULE_ID = "MARKET_STRUCTURE_MSS_RESEARCH_V1";
var MARKET_STRUCTURE_MSS_CLASSIFICATION_RULE_ID = "MARKET_STRUCTURE_MSS_CLASSIFICATION_V1";
var MARKET_STRUCTURE_MSS_REFERENCE_PROTECTED_RULE_ID = "MARKET_STRUCTURE_MSS_REFERENCE_PROTECTED_V1";

// src/wave/market-structure/market-structure-mss.ts
var STANDARD_LIMITATIONS10 = [
  "research_only",
  "not_production_signal",
  "not_changing_msl4",
  "not_bos",
  "not_choch",
  "no_liquidity_causality",
  "no_mtf_mss",
  "no_mss_invalidation",
  "no_grab",
  "no_consumed",
  "no_future_data",
  "protected_ambiguity_can_remain_unresolved",
  "choch_does_not_imply_mss",
  `mss_rule_id=${MARKET_STRUCTURE_MSS_RESEARCH_RULE_ID}`
];
function referenceId(pivotIndex, referenceType) {
  return `${pivotIndex}:${referenceType}`;
}
function buildMssEventId(mssDirection, pivotIndex, referenceType, triggerBarIndex) {
  return `mss:${mssDirection}:${referenceId(pivotIndex, referenceType)}:${triggerBarIndex}`;
}
function protectedCandidateForObservation(snapshot, obs) {
  const list = obs.referenceType === "HIGH" ? snapshot.protected.protectedHighs : snapshot.protected.protectedLows;
  return list.find(
    (c) => c.pivotIndex === obs.referencePivotIndex && c.type === obs.referenceType
  ) ?? null;
}
function structureTransitionConsistent(preTransition, mssDirection, candidate) {
  const label9 = candidate.structureLabelAtSelection ?? "UNKNOWN";
  if (label9 === "UNKNOWN") {
    return false;
  }
  if (preTransition === "BULLISH" && mssDirection === "BEARISH") {
    return candidate.type === "LOW" && (label9 === "HL" || label9 === "LL");
  }
  if (preTransition === "BEARISH" && mssDirection === "BULLISH") {
    return candidate.type === "HIGH" && (label9 === "LH" || label9 === "HH");
  }
  return false;
}
function classifyMssFromObservation(trendContext, obs, candidate, E) {
  if (trendContext === "NEUTRAL") {
    return null;
  }
  if (!obs.referenceSources.includes("PROTECTED")) {
    return null;
  }
  if (obs.referenceKnownAtBarIndex > E || obs.triggerBarIndex > E) {
    return null;
  }
  if (candidate.protectedStatusKnownAtBarIndex > E) {
    return null;
  }
  let mssDirection = null;
  if (trendContext === "BULLISH" && obs.direction === "DOWN" && obs.referenceType === "LOW") {
    mssDirection = "BEARISH";
  } else if (trendContext === "BEARISH" && obs.direction === "UP" && obs.referenceType === "HIGH") {
    mssDirection = "BULLISH";
  } else {
    return null;
  }
  if (!structureTransitionConsistent(trendContext, mssDirection, candidate)) {
    return null;
  }
  return mssDirection;
}
function primaryReferenceKind(referenceType) {
  return referenceType === "HIGH" ? "PROTECTED_HIGH" : "PROTECTED_LOW";
}
function collectProtectedAmbiguityBlocks(snapshot) {
  const unresolved = snapshot.protected.unresolved;
  return {
    blockBearishMss: unresolved.some(
      (u) => u.code === "MULTIPLE_PROTECTED_LOW_CANDIDATES_NO_SINGLE_SELECTION"
    ),
    blockBullishMss: unresolved.some(
      (u) => u.code === "MULTIPLE_PROTECTED_HIGH_CANDIDATES_NO_SINGLE_SELECTION"
    )
  };
}
function toMssEvent(obs, mssDirection, preTransition) {
  return {
    eventId: buildMssEventId(
      mssDirection,
      obs.referencePivotIndex,
      obs.referenceType,
      obs.triggerBarIndex
    ),
    ruleId: MARKET_STRUCTURE_MSS_RESEARCH_RULE_ID,
    classificationRuleId: MARKET_STRUCTURE_MSS_CLASSIFICATION_RULE_ID,
    referenceRuleId: MARKET_STRUCTURE_MSS_REFERENCE_PROTECTED_RULE_ID,
    mssDirection,
    preTransitionDirectionalState: preTransition,
    primaryReferenceKind: primaryReferenceKind(obs.referenceType),
    derivedFromObservationId: obs.observationId,
    referencePivotIndex: obs.referencePivotIndex,
    referencePrice: obs.referencePrice,
    referenceType: obs.referenceType,
    referenceKnownAtBarIndex: obs.referenceKnownAtBarIndex,
    referenceScope: obs.referenceScope,
    breakDirection: obs.direction,
    triggerBarIndex: obs.triggerBarIndex,
    knownAtBarIndex: obs.triggerBarIndex,
    confirmationBarIndex: null,
    evidenceTag: "DERIVED_STRUCTURE_TRANSITION"
  };
}
function buildMarketStructureMssContext(input) {
  const { snapshot } = input;
  const E = snapshot.evaluationBarIndex;
  const trendContext = snapshot.protected.trendContext;
  const unresolved = [];
  const events = [];
  const seenEventIds = /* @__PURE__ */ new Set();
  if (trendContext === "NEUTRAL") {
    unresolved.push({
      code: "TREND_CONTEXT_NEUTRAL_NO_MSS",
      message: "trendContext is NEUTRAL; canonical MSL-8 V1 does not emit MSS for neutral directional state."
    });
    return {
      schemaVersion: MARKET_STRUCTURE_MSS_CONTEXT_SCHEMA_VERSION,
      ruleId: MARKET_STRUCTURE_MSS_RESEARCH_RULE_ID,
      evaluationBarIndex: E,
      trendContext,
      events: [],
      unresolved,
      limitations: [...STANDARD_LIMITATIONS10]
    };
  }
  const preTransition = trendContext;
  const { blockBearishMss, blockBullishMss } = collectProtectedAmbiguityBlocks(snapshot);
  const bearishCandidates = [];
  const bullishCandidates = [];
  for (const obs of snapshot.break.breakObservations) {
    const candidate = protectedCandidateForObservation(snapshot, obs);
    if (!candidate) {
      continue;
    }
    const mssDirection = classifyMssFromObservation(
      trendContext,
      obs,
      candidate,
      E
    );
    if (!mssDirection) {
      continue;
    }
    const event = toMssEvent(obs, mssDirection, preTransition);
    if (mssDirection === "BEARISH") {
      bearishCandidates.push(event);
    } else {
      bullishCandidates.push(event);
    }
  }
  if (blockBearishMss && bearishCandidates.length > 0) {
    unresolved.push({
      code: "MULTIPLE_PROTECTED_LOW_CANDIDATES_NO_SINGLE_SELECTION",
      message: "Multiple protected LOW candidates; MSS classification on protected LOW breaks remains UNRESOLVED."
    });
  } else {
    for (const event of bearishCandidates) {
      if (seenEventIds.has(event.eventId)) {
        continue;
      }
      seenEventIds.add(event.eventId);
      events.push(event);
    }
  }
  if (blockBullishMss && bullishCandidates.length > 0) {
    unresolved.push({
      code: "MULTIPLE_PROTECTED_HIGH_CANDIDATES_NO_SINGLE_SELECTION",
      message: "Multiple protected HIGH candidates; MSS classification on protected HIGH breaks remains UNRESOLVED."
    });
  } else {
    for (const event of bullishCandidates) {
      if (seenEventIds.has(event.eventId)) {
        continue;
      }
      seenEventIds.add(event.eventId);
      events.push(event);
    }
  }
  events.sort((a, b) => {
    if (a.triggerBarIndex !== b.triggerBarIndex) {
      return a.triggerBarIndex - b.triggerBarIndex;
    }
    return a.eventId.localeCompare(b.eventId);
  });
  return {
    schemaVersion: MARKET_STRUCTURE_MSS_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_MSS_RESEARCH_RULE_ID,
    evaluationBarIndex: E,
    trendContext,
    events,
    unresolved,
    limitations: [...STANDARD_LIMITATIONS10]
  };
}

// src/wave/market-structure/market-structure-mtf-event-ordering-types.ts
var MARKET_STRUCTURE_MTF_EVENT_ORDERING_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_MTF_EVENT_ORDERING_RESEARCH_RULE_ID = "MARKET_STRUCTURE_MTF_EVENT_ORDERING_RESEARCH_V1";
var MARKET_STRUCTURE_CROSS_TF_EVENT_ORDERING_COMPARISON_RULE_ID = "MARKET_STRUCTURE_CROSS_TF_EVENT_ORDERING_COMPARISON_V1";

// src/wave/market-structure/market-structure-mtf-event-ordering.ts
var STANDARD_LIMITATIONS11 = [
  "research_only",
  "temporal_order_only",
  "no_causal_inference",
  "no_prediction",
  "no_signal",
  "no_confluence_score",
  "no_mtf_mss",
  "no_production_rule",
  "no_liquidity_structure_association_rebuild",
  "no_msl9a_state_as_event",
  "no_msl9b_state_as_event",
  "directed_htf_to_ltf_relation",
  "ordering_timestamp_bar_open",
  "knowability_bar_close",
  "cross_tf_timestamp_only",
  "derived_htf_research_track",
  "native_htf_parity_not_established",
  `event_ordering_rule_id=${MARKET_STRUCTURE_MTF_EVENT_ORDERING_RESEARCH_RULE_ID}`
];
function buildCrossTfRelationId(htfEventId, ltfEventId) {
  return `ctfo:${htfEventId}:${ltfEventId}`;
}
function resolveHtfToLtfOrderingRelation(htfOrderingTimestamp, ltfOrderingTimestamp) {
  if (htfOrderingTimestamp === null || ltfOrderingTimestamp === null || !Number.isFinite(htfOrderingTimestamp) || !Number.isFinite(ltfOrderingTimestamp)) {
    return "NOT_COMPARABLE";
  }
  if (htfOrderingTimestamp < ltfOrderingTimestamp) {
    return "BEFORE";
  }
  if (htfOrderingTimestamp > ltfOrderingTimestamp) {
    return "AFTER";
  }
  return "SAME_TIME";
}
function resolveHorizonBars5(horizonBars) {
  const raw = horizonBars ?? DEFAULT_LIQUIDITY_INTERACTION_HORIZON_BARS;
  if (!Number.isInteger(raw) || raw <= 0) {
    return DEFAULT_LIQUIDITY_INTERACTION_HORIZON_BARS;
  }
  return raw;
}
function resolveHtfSourceTrack(input) {
  if (input.htfSourceTrack) {
    return input.htfSourceTrack;
  }
  const ltf = normalizeTimeframeId(input.ltfTimeframeId);
  const htf = normalizeTimeframeId(input.htfTimeframeId);
  if (ltf === "1H" && htf === "4H") {
    return "DERIVED_1H_4H";
  }
  return "UNSPECIFIED";
}
function orderingTimestampFromBar(candles, triggerBarIndex) {
  if (!Number.isInteger(triggerBarIndex) || triggerBarIndex < 0 || triggerBarIndex >= candles.length) {
    return null;
  }
  return candles[triggerBarIndex].time;
}
function knowabilityTimestampFromBar(candles, knownAtBarIndex, timeframeId) {
  return knownAtTimestampFromBarIndex(candles, knownAtBarIndex, timeframeId);
}
function inReplayWindow(triggerBarIndex, E, horizon, lastIndex) {
  const start = E + 1;
  const end = Math.min(E + horizon, lastIndex);
  if (start > lastIndex) {
    return false;
  }
  return triggerBarIndex >= start && triggerBarIndex <= end;
}
function visibleAtEvaluation(knowabilityTimestamp, T_LTF) {
  if (knowabilityTimestamp === null || !Number.isFinite(knowabilityTimestamp)) {
    return false;
  }
  return isKnownAtOrBefore(knowabilityTimestamp, T_LTF);
}
function pushNormalized(out, event) {
  out.push(event);
}
function normalizeStructureEvent(ev, candles, timeframeId, leg, E, horizon, T_LTF, visibleBreakIds) {
  const orderingTimestamp = orderingTimestampFromBar(candles, ev.triggerBarIndex);
  const knowabilityTimestamp = knowabilityTimestampFromBar(
    candles,
    ev.knownAtBarIndex,
    timeframeId
  );
  if (orderingTimestamp === null || knowabilityTimestamp === null) {
    return null;
  }
  const last = candles.length - 1;
  const inWindow = inReplayWindow(ev.triggerBarIndex, E, horizon, last);
  if (!inWindow) {
    return null;
  }
  const evalVisible = leg === "LTF" ? visibleAtEvaluation(knowabilityTimestamp, T_LTF) : visibleBreakIds ? visibleBreakIds.has(ev.eventId) && visibleAtEvaluation(knowabilityTimestamp, T_LTF) : visibleAtEvaluation(knowabilityTimestamp, T_LTF);
  return {
    eventId: ev.eventId,
    eventFamily: ev.eventType,
    timeframeId,
    orderingTimestamp,
    knowabilityTimestamp,
    triggerBarIndex: ev.triggerBarIndex,
    sourceContext: "MSL-4",
    leg,
    inReplayWindow: inWindow,
    visibleAtEvaluation: evalVisible
  };
}
function normalizeMssEvent(ev, candles, timeframeId, leg, E, horizon, T_LTF) {
  const orderingTimestamp = orderingTimestampFromBar(candles, ev.triggerBarIndex);
  const knowabilityTimestamp = knowabilityTimestampFromBar(
    candles,
    ev.knownAtBarIndex,
    timeframeId
  );
  if (orderingTimestamp === null || knowabilityTimestamp === null) {
    return null;
  }
  const last = candles.length - 1;
  const inWindow = inReplayWindow(ev.triggerBarIndex, E, horizon, last);
  if (!inWindow) {
    return null;
  }
  return {
    eventId: ev.eventId,
    eventFamily: "MSS",
    timeframeId,
    orderingTimestamp,
    knowabilityTimestamp,
    triggerBarIndex: ev.triggerBarIndex,
    sourceContext: "MSL-8",
    leg,
    inReplayWindow: inWindow,
    visibleAtEvaluation: visibleAtEvaluation(knowabilityTimestamp, T_LTF)
  };
}
function normalizeLiquidityInteraction(ev, candles, timeframeId, leg, E, horizon, T_LTF) {
  const orderingTimestamp = ev.triggerTimestamp;
  const knowabilityTimestamp = knowabilityTimestampFromBar(
    candles,
    ev.knownAtBarIndex,
    timeframeId
  );
  if (knowabilityTimestamp === null) {
    return null;
  }
  const last = candles.length - 1;
  const inWindow = inReplayWindow(ev.triggerBarIndex, E, horizon, last);
  if (!inWindow) {
    return null;
  }
  return {
    eventId: ev.eventId,
    eventFamily: "LIQUIDITY_WICK_TOUCH",
    timeframeId,
    orderingTimestamp,
    knowabilityTimestamp,
    triggerBarIndex: ev.triggerBarIndex,
    sourceContext: "MSL-6",
    leg,
    inReplayWindow: inWindow,
    visibleAtEvaluation: visibleAtEvaluation(knowabilityTimestamp, T_LTF)
  };
}
function normalizeAdvancedLiquidity(ev, candles, timeframeId, leg, E, horizon, T_LTF) {
  const knowabilityTimestamp = knowabilityTimestampFromBar(
    candles,
    ev.knownAtBarIndex,
    timeframeId
  );
  if (knowabilityTimestamp === null) {
    return null;
  }
  const last = candles.length - 1;
  const inWindow = inReplayWindow(ev.triggerBarIndex, E, horizon, last);
  if (!inWindow) {
    return null;
  }
  return {
    eventId: ev.eventId,
    eventFamily: ev.eventType,
    timeframeId,
    orderingTimestamp: ev.triggerTimestamp,
    knowabilityTimestamp,
    triggerBarIndex: ev.triggerBarIndex,
    sourceContext: "MSL-7E",
    leg,
    inReplayWindow: inWindow,
    visibleAtEvaluation: visibleAtEvaluation(knowabilityTimestamp, T_LTF)
  };
}
function normalizeCrossTfTouch(ev, ltfTf, E_LTF, horizon, ltfLast, T_LTF) {
  const inWindow = inReplayWindow(
    ev.ltfTriggerBarIndex,
    E_LTF,
    horizon,
    ltfLast
  );
  if (!inWindow) {
    return null;
  }
  return {
    eventId: ev.eventId,
    eventFamily: "CROSS_TF_LIQUIDITY_WICK_TOUCH",
    timeframeId: ltfTf,
    orderingTimestamp: ev.ltfTriggerTimestamp,
    knowabilityTimestamp: ev.knownAtTimestamp,
    triggerBarIndex: ev.ltfTriggerBarIndex,
    sourceContext: "MSL-7C",
    leg: "LTF",
    inReplayWindow: inWindow,
    visibleAtEvaluation: visibleAtEvaluation(ev.knownAtTimestamp, T_LTF)
  };
}
function crossTfTouchDedupeKey(ev) {
  return `${ev.htfPoolId}:${ev.ltfTriggerBarIndex}`;
}
function wickTouchDedupeKey(poolId, triggerBarIndex) {
  return `${poolId}:${triggerBarIndex}`;
}
function collectLegEvents(input) {
  const {
    candles,
    timeframeId,
    leg,
    E,
    horizon,
    T_LTF,
    swingConfig,
    visibleBreakIds,
    skipWickTouchKeys
  } = input;
  const events = [];
  const E_struct = Math.min(E + horizon, candles.length - 1);
  const snapshotAtE = buildMarketStructureSnapshotAtBar({
    candles,
    evaluationBarIndex: E,
    swingConfig
  });
  const liquidityCtx = buildMarketStructureLiquidityInteractionContext({
    snapshot: snapshotAtE,
    candles,
    horizonBars: horizon
  });
  for (const ev of liquidityCtx.events) {
    const key = wickTouchDedupeKey(ev.poolId, ev.triggerBarIndex);
    if (skipWickTouchKeys.has(key)) {
      continue;
    }
    const norm = normalizeLiquidityInteraction(
      ev,
      candles,
      timeframeId,
      leg,
      E,
      horizon,
      T_LTF
    );
    if (norm) {
      pushNormalized(events, norm);
    }
  }
  const advancedCtx = buildMarketStructureLiquidityAdvancedInteractionContext({
    snapshot: snapshotAtE,
    candles,
    horizonBars: horizon
  });
  for (const ev of advancedCtx.events) {
    const norm = normalizeAdvancedLiquidity(
      ev,
      candles,
      timeframeId,
      leg,
      E,
      horizon,
      T_LTF
    );
    if (norm) {
      pushNormalized(events, norm);
    }
  }
  const snapshotExtended = buildMarketStructureSnapshotAtBar({
    candles,
    evaluationBarIndex: E_struct,
    swingConfig
  });
  const breakCtx = buildMarketStructureBreakContext({
    snapshot: snapshotExtended,
    candles
  });
  for (const ev of breakCtx.classifiedEvents) {
    const norm = normalizeStructureEvent(
      ev,
      candles,
      timeframeId,
      leg,
      E,
      horizon,
      T_LTF,
      visibleBreakIds
    );
    if (norm) {
      pushNormalized(events, norm);
    }
  }
  const mssCtx = buildMarketStructureMssContext({
    snapshot: snapshotExtended
  });
  for (const ev of mssCtx.events) {
    const norm = normalizeMssEvent(
      ev,
      candles,
      timeframeId,
      leg,
      E,
      horizon,
      T_LTF
    );
    if (norm) {
      pushNormalized(events, norm);
    }
  }
  events.sort(compareNormalizedEvents);
  return events;
}
function compareNormalizedEvents(a, b) {
  if (a.orderingTimestamp !== b.orderingTimestamp) {
    return a.orderingTimestamp - b.orderingTimestamp;
  }
  if (a.eventFamily !== b.eventFamily) {
    return a.eventFamily.localeCompare(b.eventFamily);
  }
  return a.eventId.localeCompare(b.eventId);
}
function compareRelations(a, b) {
  const htfTsA = a.htfOrderingTimestamp ?? 0;
  const htfTsB = b.htfOrderingTimestamp ?? 0;
  if (htfTsA !== htfTsB) {
    return htfTsA - htfTsB;
  }
  const ltfTsA = a.ltfOrderingTimestamp ?? 0;
  const ltfTsB = b.ltfOrderingTimestamp ?? 0;
  if (ltfTsA !== ltfTsB) {
    return ltfTsA - ltfTsB;
  }
  return a.relationId.localeCompare(b.relationId);
}
function buildRelations(htfEvents, ltfEvents) {
  const seen = /* @__PURE__ */ new Set();
  const relations = [];
  for (const htf of htfEvents) {
    for (const ltf of ltfEvents) {
      const relationId = buildCrossTfRelationId(htf.eventId, ltf.eventId);
      if (seen.has(relationId)) {
        continue;
      }
      seen.add(relationId);
      const ordering = resolveHtfToLtfOrderingRelation(
        htf.orderingTimestamp,
        ltf.orderingTimestamp
      );
      relations.push({
        relationId,
        ruleId: MARKET_STRUCTURE_MTF_EVENT_ORDERING_RESEARCH_RULE_ID,
        comparisonRuleId: MARKET_STRUCTURE_CROSS_TF_EVENT_ORDERING_COMPARISON_RULE_ID,
        htfEventId: htf.eventId,
        ltfEventId: ltf.eventId,
        htfEventFamily: htf.eventFamily,
        ltfEventFamily: ltf.eventFamily,
        ordering,
        htfOrderingTimestamp: htf.orderingTimestamp,
        ltfOrderingTimestamp: ltf.orderingTimestamp,
        visibleAtEvaluation: htf.visibleAtEvaluation && ltf.visibleAtEvaluation,
        evidenceTag: "DESCRIPTIVE_TEMPORAL_ORDER"
      });
    }
  }
  relations.sort(compareRelations);
  return relations;
}
function emptyContext2(input, horizon, unresolved, T_LTF, E_LTF) {
  const ltfTf = normalizeTimeframeId(input.ltfTimeframeId);
  const htfTf = normalizeTimeframeId(input.htfTimeframeId);
  return {
    schemaVersion: MARKET_STRUCTURE_MTF_EVENT_ORDERING_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_MTF_EVENT_ORDERING_RESEARCH_RULE_ID,
    ruleIds: {
      ordering: MARKET_STRUCTURE_MTF_EVENT_ORDERING_RESEARCH_RULE_ID,
      comparison: MARKET_STRUCTURE_CROSS_TF_EVENT_ORDERING_COMPARISON_RULE_ID
    },
    ltfTimeframeId: ltfTf,
    htfTimeframeId: htfTf,
    ltfEvaluationBarIndex: E_LTF,
    ltfEvaluationTimestamp: T_LTF,
    htfEvaluationBarIndex: null,
    htfEvaluationTimestamp: null,
    horizonBars: horizon,
    htfSourceTrack: resolveHtfSourceTrack(input),
    htfEvents: [],
    ltfEvents: [],
    relations: [],
    evaluationRelations: [],
    unresolved,
    limitations: [...STANDARD_LIMITATIONS11]
  };
}
function buildMarketStructureMtfEventOrderingContext(input) {
  const horizon = resolveHorizonBars5(input.horizonBars);
  const mtf = buildMarketStructureMtfAlignmentContext(input);
  const E_LTF = mtf.ltf.evaluationBarIndex;
  const T_LTF = mtf.ltf.evaluationTimestamp;
  const ltfTf = mtf.ltf.timeframeId;
  const unresolved = [];
  for (const u of mtf.unresolved) {
    unresolved.push({ code: u.code, message: u.message });
  }
  if (!mtf.htf || !mtf.visibility || !mtf.alignment.causal) {
    unresolved.push({
      code: "HTF_EVENT_ORDERING_CONTEXT_UNAVAILABLE",
      message: "HTF causal context unavailable; cross-TF event ordering incomplete."
    });
    return emptyContext2(input, horizon, unresolved, T_LTF, E_LTF);
  }
  const E_HTF = mtf.htf.evaluationBarIndex;
  const htfTf = mtf.htf.timeframeId;
  const htfPrefix = input.htfCandles.slice(0, E_HTF + 1);
  const visibleBreakIds = new Set(mtf.visibility.breakClassifiedEventIds);
  const crossTfCtx = buildMarketStructureCrossTfLiquidityInteractionContext({
    ltfCandles: input.ltfCandles,
    htfCandles: input.htfCandles,
    ltfTimeframeId: input.ltfTimeframeId,
    htfTimeframeId: input.htfTimeframeId,
    ltfEvaluationBarIndex: E_LTF,
    horizonBars: horizon,
    swingConfig: input.swingConfig
  });
  const skipWickTouchKeys = /* @__PURE__ */ new Set();
  for (const ctf of crossTfCtx.events) {
    skipWickTouchKeys.add(crossTfTouchDedupeKey(ctf));
  }
  const ltfEvents = collectLegEvents({
    candles: input.ltfCandles,
    timeframeId: ltfTf,
    leg: "LTF",
    E: E_LTF,
    horizon,
    T_LTF,
    swingConfig: input.swingConfig,
    visibleBreakIds: null,
    skipWickTouchKeys
  });
  for (const ctf of crossTfCtx.events) {
    const norm = normalizeCrossTfTouch(
      ctf,
      ltfTf,
      E_LTF,
      horizon,
      input.ltfCandles.length - 1,
      T_LTF
    );
    if (norm) {
      ltfEvents.push(norm);
    }
  }
  ltfEvents.sort(compareNormalizedEvents);
  const htfEvents = collectLegEvents({
    candles: htfPrefix,
    timeframeId: htfTf,
    leg: "HTF",
    E: E_HTF,
    horizon,
    T_LTF,
    swingConfig: input.swingConfig,
    visibleBreakIds,
    skipWickTouchKeys: /* @__PURE__ */ new Set()
  });
  const relations = buildRelations(htfEvents, ltfEvents);
  const evaluationRelations = relations.filter((r) => r.visibleAtEvaluation);
  const limitations = [...STANDARD_LIMITATIONS11];
  if (resolveHtfSourceTrack(input) === "NATIVE_HTF") {
    limitations.push("native_htf_input_declared_not_parity_validated");
  }
  return {
    schemaVersion: MARKET_STRUCTURE_MTF_EVENT_ORDERING_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_MTF_EVENT_ORDERING_RESEARCH_RULE_ID,
    ruleIds: {
      ordering: MARKET_STRUCTURE_MTF_EVENT_ORDERING_RESEARCH_RULE_ID,
      comparison: MARKET_STRUCTURE_CROSS_TF_EVENT_ORDERING_COMPARISON_RULE_ID
    },
    ltfTimeframeId: ltfTf,
    htfTimeframeId: htfTf,
    ltfEvaluationBarIndex: E_LTF,
    ltfEvaluationTimestamp: T_LTF,
    htfEvaluationBarIndex: E_HTF,
    htfEvaluationTimestamp: mtf.htf.evaluationTimestamp,
    horizonBars: horizon,
    htfSourceTrack: resolveHtfSourceTrack(input),
    htfEvents,
    ltfEvents,
    relations,
    evaluationRelations,
    unresolved,
    limitations
  };
}

// src/wave/market-structure/market-structure-htf-liquidity-ltf-structure-association-types.ts
var MARKET_STRUCTURE_HTF_LIQUIDITY_LTF_STRUCTURE_ASSOCIATION_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_HTF_LIQUIDITY_LTF_STRUCTURE_ASSOCIATION_RESEARCH_RULE_ID = "MARKET_STRUCTURE_HTF_LIQUIDITY_LTF_STRUCTURE_ASSOCIATION_RESEARCH_V1";
var MARKET_STRUCTURE_HTF_LIQUIDITY_LTF_STRUCTURE_ORDERING_RULE_ID = "MARKET_STRUCTURE_HTF_LIQUIDITY_LTF_STRUCTURE_ORDERING_V1";

// src/wave/market-structure/market-structure-htf-liquidity-ltf-structure-association.ts
var HTF_LIQUIDITY_EVENT_FAMILIES = /* @__PURE__ */ new Set([
  "LIQUIDITY_WICK_TOUCH",
  "LIQUIDITY_SWEEP",
  "LIQUIDITY_TAKEN",
  "LIQUIDITY_RECLAIM"
]);
var LTF_STRUCTURE_EVENT_FAMILIES = /* @__PURE__ */ new Set(["BOS", "CHoCH", "MSS"]);
var ELIGIBLE_ORDERING_RELATIONS = /* @__PURE__ */ new Set(["BEFORE", "SAME_TIME"]);
var LIQUIDITY_EVENT_ID_MARKERS = [
  "LIQUIDITY_WICK_TOUCH",
  "LIQUIDITY_SWEEP",
  "LIQUIDITY_TAKEN",
  "LIQUIDITY_RECLAIM"
];
var STANDARD_LIMITATIONS12 = [
  "research_only",
  "descriptive_association_only",
  "temporal_association_only",
  "no_causal_inference",
  "no_prediction",
  "no_signal",
  "no_confluence_score",
  "no_production_rule",
  "no_msl7d_rebuild",
  "no_msl9c_ordering_duplicate",
  "consumes_msl9c_ordering_context_only",
  "directed_htf_liquidity_to_ltf_structure",
  "ordering_eligibility_before_and_same_time_only",
  "cross_tf_timestamp_only",
  "no_cross_tf_index_ordering",
  "no_msl9a_state_as_eligibility",
  "no_msl9b_state_as_eligibility",
  "derived_htf_research_track",
  "native_htf_parity_not_established",
  `association_rule_id=${MARKET_STRUCTURE_HTF_LIQUIDITY_LTF_STRUCTURE_ASSOCIATION_RESEARCH_RULE_ID}`
];
function buildHtfLiquidityLtfStructureAssociationId(htfLiquidityEventId, ltfStructureEventId) {
  return `ctlsa:${htfLiquidityEventId}:${ltfStructureEventId}`;
}
function parsePoolIdFromLiquidityEventId(liquidityEventId) {
  if (!liquidityEventId.startsWith("li:")) {
    return null;
  }
  for (const marker of LIQUIDITY_EVENT_ID_MARKERS) {
    const needle = `:${marker}:`;
    const idx = liquidityEventId.indexOf(needle);
    if (idx >= 0) {
      return liquidityEventId.slice(3, idx);
    }
  }
  return null;
}
function associationTypeForStructureFamily(family) {
  if (family === "BOS") return "LIQUIDITY_TO_BOS";
  if (family === "CHoCH") return "LIQUIDITY_TO_CHoCH";
  if (family === "MSS") return "LIQUIDITY_TO_MSS";
  return null;
}
function isHtfLiquidityRelation(relation) {
  return HTF_LIQUIDITY_EVENT_FAMILIES.has(relation.htfEventFamily);
}
function isLtfStructureRelation(relation) {
  return LTF_STRUCTURE_EVENT_FAMILIES.has(relation.ltfEventFamily);
}
function isEligibleOrderingRelation(relation) {
  return ELIGIBLE_ORDERING_RELATIONS.has(
    relation.ordering
  );
}
function indexEventsById(events) {
  const map = /* @__PURE__ */ new Map();
  for (const ev of events) {
    map.set(ev.eventId, ev);
  }
  return map;
}
function compareAssociations(a, b) {
  if (a.htfOrderingTimestamp !== b.htfOrderingTimestamp) {
    return a.htfOrderingTimestamp - b.htfOrderingTimestamp;
  }
  if (a.ltfOrderingTimestamp !== b.ltfOrderingTimestamp) {
    return a.ltfOrderingTimestamp - b.ltfOrderingTimestamp;
  }
  const liq = a.sourceLiquidityEventId.localeCompare(b.sourceLiquidityEventId);
  if (liq !== 0) {
    return liq;
  }
  return a.targetStructureEventId.localeCompare(b.targetStructureEventId);
}
function buildAssociationFromRelation(relation, htf, ltf, htfTimeframeId, ltfTimeframeId) {
  const associationType = associationTypeForStructureFamily(ltf.eventFamily);
  if (!associationType) {
    return null;
  }
  const associationId = buildHtfLiquidityLtfStructureAssociationId(
    htf.eventId,
    ltf.eventId
  );
  return {
    associationId,
    associationType,
    ruleId: MARKET_STRUCTURE_HTF_LIQUIDITY_LTF_STRUCTURE_ASSOCIATION_RESEARCH_RULE_ID,
    orderingRuleId: MARKET_STRUCTURE_HTF_LIQUIDITY_LTF_STRUCTURE_ORDERING_RULE_ID,
    comparisonRuleId: MARKET_STRUCTURE_CROSS_TF_EVENT_ORDERING_COMPARISON_RULE_ID,
    sourceLiquidityEventId: htf.eventId,
    targetStructureEventId: ltf.eventId,
    htfLiquidityEventFamily: htf.eventFamily,
    ltfStructureEventFamily: ltf.eventFamily,
    htfTimeframeId,
    ltfTimeframeId,
    htfOrderingTimestamp: htf.orderingTimestamp,
    ltfOrderingTimestamp: ltf.orderingTimestamp,
    htfKnowabilityTimestamp: htf.knowabilityTimestamp,
    ltfKnowabilityTimestamp: ltf.knowabilityTimestamp,
    knownAtTimestamp: ltf.knowabilityTimestamp,
    orderingRelation: relation.ordering,
    htfPoolId: parsePoolIdFromLiquidityEventId(htf.eventId),
    crossTfRelationId: relation.relationId,
    visibleAtEvaluation: relation.visibleAtEvaluation,
    evidenceTag: "DIRECT_OBSERVATION"
  };
}
function associationsFromRelations(relations, htfById, ltfById, htfTimeframeId, ltfTimeframeId) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const relation of relations) {
    if (!isHtfLiquidityRelation(relation)) {
      continue;
    }
    if (!isLtfStructureRelation(relation)) {
      continue;
    }
    if (!isEligibleOrderingRelation(relation)) {
      continue;
    }
    const htf = htfById.get(relation.htfEventId);
    const ltf = ltfById.get(relation.ltfEventId);
    if (!htf || !ltf) {
      continue;
    }
    if (htf.leg !== "HTF" || ltf.leg !== "LTF") {
      continue;
    }
    const associationId = buildHtfLiquidityLtfStructureAssociationId(
      htf.eventId,
      ltf.eventId
    );
    if (seen.has(associationId)) {
      continue;
    }
    const row = buildAssociationFromRelation(
      relation,
      htf,
      ltf,
      htfTimeframeId,
      ltfTimeframeId
    );
    if (!row) {
      continue;
    }
    seen.add(associationId);
    out.push(row);
  }
  out.sort(compareAssociations);
  return out;
}
function emptyAssociationContext(input, horizonBars, unresolved, ltfEvaluationBarIndex2, ltfEvaluationTimestamp) {
  const ltfTf = input.ltfTimeframeId ?? "1H";
  const htfTf = input.htfTimeframeId ?? "4H";
  return {
    schemaVersion: MARKET_STRUCTURE_HTF_LIQUIDITY_LTF_STRUCTURE_ASSOCIATION_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_HTF_LIQUIDITY_LTF_STRUCTURE_ASSOCIATION_RESEARCH_RULE_ID,
    ruleIds: {
      association: MARKET_STRUCTURE_HTF_LIQUIDITY_LTF_STRUCTURE_ASSOCIATION_RESEARCH_RULE_ID,
      ordering: MARKET_STRUCTURE_HTF_LIQUIDITY_LTF_STRUCTURE_ORDERING_RULE_ID
    },
    ltfTimeframeId: ltfTf,
    htfTimeframeId: htfTf,
    ltfEvaluationBarIndex: ltfEvaluationBarIndex2,
    ltfEvaluationTimestamp,
    htfEvaluationBarIndex: null,
    htfEvaluationTimestamp: null,
    horizonBars,
    htfSourceTrack: input.htfSourceTrack ?? "UNSPECIFIED",
    associations: [],
    replayAssociations: [],
    evaluationAssociations: [],
    unresolved,
    limitations: [...STANDARD_LIMITATIONS12]
  };
}
function buildMarketStructureHtfLiquidityLtfStructureAssociationContext(input) {
  const orderingCtx = buildMarketStructureMtfEventOrderingContext(input);
  const unresolved = [];
  for (const u of orderingCtx.unresolved) {
    unresolved.push({ code: u.code, message: u.message });
  }
  const htfById = indexEventsById(orderingCtx.htfEvents);
  const ltfById = indexEventsById(orderingCtx.ltfEvents);
  const replayAssociations = associationsFromRelations(
    orderingCtx.relations,
    htfById,
    ltfById,
    orderingCtx.htfTimeframeId,
    orderingCtx.ltfTimeframeId
  );
  const evaluationAssociations = associationsFromRelations(
    orderingCtx.evaluationRelations,
    htfById,
    ltfById,
    orderingCtx.htfTimeframeId,
    orderingCtx.ltfTimeframeId
  );
  const limitations = [...STANDARD_LIMITATIONS12];
  if (orderingCtx.htfSourceTrack === "NATIVE_HTF") {
    limitations.push("native_htf_input_declared_not_parity_validated");
  }
  if (orderingCtx.htfEvaluationBarIndex === null) {
    return emptyAssociationContext(
      input,
      orderingCtx.horizonBars,
      unresolved,
      orderingCtx.ltfEvaluationBarIndex,
      orderingCtx.ltfEvaluationTimestamp
    );
  }
  return {
    schemaVersion: MARKET_STRUCTURE_HTF_LIQUIDITY_LTF_STRUCTURE_ASSOCIATION_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_HTF_LIQUIDITY_LTF_STRUCTURE_ASSOCIATION_RESEARCH_RULE_ID,
    ruleIds: {
      association: MARKET_STRUCTURE_HTF_LIQUIDITY_LTF_STRUCTURE_ASSOCIATION_RESEARCH_RULE_ID,
      ordering: MARKET_STRUCTURE_HTF_LIQUIDITY_LTF_STRUCTURE_ORDERING_RULE_ID
    },
    ltfTimeframeId: orderingCtx.ltfTimeframeId,
    htfTimeframeId: orderingCtx.htfTimeframeId,
    ltfEvaluationBarIndex: orderingCtx.ltfEvaluationBarIndex,
    ltfEvaluationTimestamp: orderingCtx.ltfEvaluationTimestamp,
    htfEvaluationBarIndex: orderingCtx.htfEvaluationBarIndex,
    htfEvaluationTimestamp: orderingCtx.htfEvaluationTimestamp,
    horizonBars: orderingCtx.horizonBars,
    htfSourceTrack: orderingCtx.htfSourceTrack,
    associations: replayAssociations,
    replayAssociations,
    evaluationAssociations,
    unresolved,
    limitations
  };
}

// src/wave/market-structure/market-structure-mtf-liquidity-alignment-types.ts
var MARKET_STRUCTURE_MTF_LIQUIDITY_ALIGNMENT_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_MTF_LIQUIDITY_ALIGNMENT_RESEARCH_RULE_ID = "MARKET_STRUCTURE_MTF_LIQUIDITY_ALIGNMENT_RESEARCH_V1";
var MARKET_STRUCTURE_MTF_LIQUIDITY_STATE_COMPARISON_RULE_ID = "MARKET_STRUCTURE_MTF_LIQUIDITY_STATE_COMPARISON_V1";

// src/wave/market-structure/market-structure-mtf-liquidity-alignment.ts
var HIGH_SIDE_KINDS = /* @__PURE__ */ new Set([
  "SINGLE_HIGH",
  "EQH_CLUSTER"
]);
var LOW_SIDE_KINDS = /* @__PURE__ */ new Set([
  "SINGLE_LOW",
  "EQL_CLUSTER"
]);
var STANDARD_LIMITATIONS13 = [
  "research_only",
  "descriptive_liquidity_alignment_only",
  "not_production_signal",
  "no_structure_alignment",
  "no_bos_choch_mss",
  "no_liquidity_structure_causality",
  "no_cross_tf_event_ordering",
  "no_confluence_score",
  "no_prediction",
  "no_optimization",
  "foundation_at_E_only",
  "no_msl6_rebuild",
  "no_msl7c_rebuild",
  "no_msl7e_rebuild",
  "derived_htf_research_track",
  "native_htf_parity_not_established",
  `liquidity_alignment_rule_id=${MARKET_STRUCTURE_MTF_LIQUIDITY_ALIGNMENT_RESEARCH_RULE_ID}`
];
function isHighSidePoolKind(kind) {
  return HIGH_SIDE_KINDS.has(kind);
}
function isLowSidePoolKind(kind) {
  return LOW_SIDE_KINDS.has(kind);
}
function resolveLiquiditySideProfile(pools) {
  let hasHigh = false;
  let hasLow = false;
  for (const pool of pools) {
    if (isHighSidePoolKind(pool.poolKind)) {
      hasHigh = true;
    }
    if (isLowSidePoolKind(pool.poolKind)) {
      hasLow = true;
    }
  }
  if (!hasHigh && !hasLow) {
    return "NONE";
  }
  if (hasHigh && hasLow) {
    return "BOTH_SIDES";
  }
  if (hasHigh) {
    return "HIGH_SIDE_ONLY";
  }
  return "LOW_SIDE_ONLY";
}
function countSides(pools) {
  let high = 0;
  let low = 0;
  for (const pool of pools) {
    if (isHighSidePoolKind(pool.poolKind)) {
      high++;
    }
    if (isLowSidePoolKind(pool.poolKind)) {
      low++;
    }
  }
  return { high, low };
}
function dominantLifecycle(projections) {
  if (projections.length === 0) {
    return "UNTOUCHED";
  }
  const phases = new Set(projections.map((p) => p.phase));
  if (phases.size === 1) {
    return projections[0].phase;
  }
  return "MIXED_LIFECYCLE";
}
function lifecyclePhasesPresent(projections) {
  const phases = new Set(projections.map((p) => p.phase));
  return [...phases].sort();
}
function buildLiquidityLegFoundation(pools) {
  const sideProfile = resolveLiquiditySideProfile(pools);
  const { high, low } = countSides(pools);
  const lifecycle = deriveMarketStructureLiquidityLifecycle({
    pools,
    events: []
  });
  const foundationState = pools.length === 0 ? "NO_LIQUIDITY" : "LIQUIDITY_PRESENT";
  const dominant = dominantLifecycle(lifecycle);
  return {
    foundationState,
    sideProfile,
    visiblePoolCount: pools.length,
    highSidePoolCount: high,
    lowSidePoolCount: low,
    dominantLifecyclePhase: dominant,
    lifecyclePhasesPresent: lifecyclePhasesPresent(lifecycle)
  };
}
function resolveMtfLiquiditySideAlignment(htf, ltf) {
  if (htf === "NONE" && ltf === "NONE") {
    return "NONE";
  }
  if (htf === ltf) {
    return "MATCHING";
  }
  if (htf === "HIGH_SIDE_ONLY" && ltf === "LOW_SIDE_ONLY" || htf === "LOW_SIDE_ONLY" && ltf === "HIGH_SIDE_ONLY") {
    return "DIVERGENT";
  }
  if (htf === "BOTH_SIDES" || ltf === "BOTH_SIDES") {
    return "MIXED";
  }
  if (htf === "NONE" || ltf === "NONE") {
    return "DIVERGENT";
  }
  return "MIXED";
}
function resolveMtfLiquidityLifecycleAlignment(htf, ltf) {
  if (!htf) {
    return "NONE";
  }
  if (htf.foundationState === "NO_LIQUIDITY" && ltf.foundationState === "NO_LIQUIDITY") {
    return "NONE";
  }
  const hPhase = htf.dominantLifecyclePhase;
  const lPhase = ltf.dominantLifecyclePhase;
  if (hPhase === "MIXED_LIFECYCLE" || lPhase === "MIXED_LIFECYCLE") {
    return "MIXED";
  }
  if (hPhase === lPhase) {
    return "MATCHING";
  }
  return "DIVERGENT";
}
function resolveHtfSourceTrack2(input) {
  if (input.htfSourceTrack) {
    return input.htfSourceTrack;
  }
  const ltf = normalizeTimeframeId(input.ltfTimeframeId);
  const htf = normalizeTimeframeId(input.htfTimeframeId);
  if (ltf === "1H" && htf === "4H") {
    return "DERIVED_1H_4H";
  }
  return "UNSPECIFIED";
}
function filterLtfPoolsAtEvaluation(pools, candles, evaluationBarIndex, timeframeId, evaluationTimestamp) {
  const tf = normalizeTimeframeId(timeframeId);
  return pools.filter((pool) => {
    if (pool.knownAtBarIndex > evaluationBarIndex) {
      return false;
    }
    const knownTs = knownAtTimestampFromBarIndex(
      candles,
      pool.knownAtBarIndex,
      tf
    );
    if (knownTs === null) {
      return false;
    }
    return isKnownAtOrBefore(knownTs, evaluationTimestamp);
  });
}
function filterHtfVisiblePools(pools, visiblePoolIds) {
  return pools.filter((p) => visiblePoolIds.has(p.poolId));
}
function emptyContext3(input, unresolved, ltfFoundation, T_LTF, E_LTF) {
  const ltfTf = normalizeTimeframeId(input.ltfTimeframeId);
  const htfTf = normalizeTimeframeId(input.htfTimeframeId);
  return {
    schemaVersion: MARKET_STRUCTURE_MTF_LIQUIDITY_ALIGNMENT_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_MTF_LIQUIDITY_ALIGNMENT_RESEARCH_RULE_ID,
    ruleIds: {
      alignment: MARKET_STRUCTURE_MTF_LIQUIDITY_ALIGNMENT_RESEARCH_RULE_ID,
      comparison: MARKET_STRUCTURE_MTF_LIQUIDITY_STATE_COMPARISON_RULE_ID
    },
    ltfTimeframeId: ltfTf,
    htfTimeframeId: htfTf,
    ltfEvaluationBarIndex: E_LTF,
    ltfEvaluationTimestamp: T_LTF,
    htfEvaluationBarIndex: null,
    htfEvaluationTimestamp: null,
    ltfFoundation,
    htfFoundation: null,
    sideAlignment: "UNRESOLVED",
    lifecycleAlignment: "UNRESOLVED",
    htfSourceTrack: resolveHtfSourceTrack2(input),
    causalStatus: {
      htfBarClosedAtLtfEvaluation: false,
      htfLiquidityVisibilityApplied: false
    },
    evidenceTag: "DESCRIPTIVE_MTF_LIQUIDITY_STATE",
    unresolved,
    limitations: [...STANDARD_LIMITATIONS13]
  };
}
function buildMarketStructureMtfLiquidityAlignmentContext(input) {
  const mtf = buildMarketStructureMtfAlignmentContext(input);
  const E_LTF = mtf.ltf.evaluationBarIndex;
  const T_LTF = mtf.ltf.evaluationTimestamp;
  const unresolved = [];
  for (const u of mtf.unresolved) {
    unresolved.push({ code: u.code, message: u.message });
  }
  const ltfPools = filterLtfPoolsAtEvaluation(
    mtf.ltf.snapshot.liquidity.liquidityPools,
    input.ltfCandles,
    E_LTF,
    mtf.ltf.timeframeId,
    T_LTF
  );
  const ltfFoundation = buildLiquidityLegFoundation(ltfPools);
  if (!mtf.htf || !mtf.visibility || !mtf.alignment.causal) {
    unresolved.push({
      code: "HTF_LIQUIDITY_CONTEXT_UNAVAILABLE",
      message: "HTF causal liquidity context unavailable; MTF liquidity alignment UNRESOLVED."
    });
    return emptyContext3(input, unresolved, ltfFoundation, T_LTF, E_LTF);
  }
  const htfKnownAt = mtf.alignment.htfBarCloseTimestamp;
  if (htfKnownAt === null || !isKnownAtOrBefore(htfKnownAt, T_LTF)) {
    unresolved.push({
      code: "HTF_LIQUIDITY_NOT_VISIBLE_AT_LTF_EVALUATION",
      message: "HTF liquidity visibility fails at LTF evaluation timestamp."
    });
    return emptyContext3(input, unresolved, ltfFoundation, T_LTF, E_LTF);
  }
  const visibleIds = new Set(mtf.visibility.liquidityPoolIds);
  const htfPools = filterHtfVisiblePools(
    mtf.htf.snapshot.liquidity.liquidityPools,
    visibleIds
  );
  const htfFoundation = buildLiquidityLegFoundation(htfPools);
  const sideAlignment = resolveMtfLiquiditySideAlignment(
    htfFoundation.sideProfile,
    ltfFoundation.sideProfile
  );
  const lifecycleAlignment = resolveMtfLiquidityLifecycleAlignment(
    htfFoundation,
    ltfFoundation
  );
  const limitations = [...STANDARD_LIMITATIONS13];
  if (resolveHtfSourceTrack2(input) === "NATIVE_HTF") {
    limitations.push("native_htf_input_declared_not_parity_validated");
  }
  return {
    schemaVersion: MARKET_STRUCTURE_MTF_LIQUIDITY_ALIGNMENT_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_MTF_LIQUIDITY_ALIGNMENT_RESEARCH_RULE_ID,
    ruleIds: {
      alignment: MARKET_STRUCTURE_MTF_LIQUIDITY_ALIGNMENT_RESEARCH_RULE_ID,
      comparison: MARKET_STRUCTURE_MTF_LIQUIDITY_STATE_COMPARISON_RULE_ID
    },
    ltfTimeframeId: mtf.ltf.timeframeId,
    htfTimeframeId: mtf.htf.timeframeId,
    ltfEvaluationBarIndex: E_LTF,
    ltfEvaluationTimestamp: T_LTF,
    htfEvaluationBarIndex: mtf.htf.evaluationBarIndex,
    htfEvaluationTimestamp: mtf.htf.evaluationTimestamp,
    ltfFoundation,
    htfFoundation,
    sideAlignment,
    lifecycleAlignment,
    htfSourceTrack: resolveHtfSourceTrack2(input),
    causalStatus: {
      htfBarClosedAtLtfEvaluation: mtf.alignment.htfBarClosedAtLtfEvaluation,
      htfLiquidityVisibilityApplied: true
    },
    evidenceTag: "DESCRIPTIVE_MTF_LIQUIDITY_STATE",
    unresolved,
    limitations
  };
}

// src/wave/market-structure/market-structure-mtf-mss-association-types.ts
var MARKET_STRUCTURE_MTF_MSS_ASSOCIATION_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_MTF_MSS_ASSOCIATION_RESEARCH_RULE_ID = "MARKET_STRUCTURE_MTF_MSS_ASSOCIATION_RESEARCH_V1";
var MARKET_STRUCTURE_MTF_MSS_ASSOCIATION_ORDERING_RULE_ID = "MARKET_STRUCTURE_MTF_MSS_ASSOCIATION_ORDERING_V1";

// src/wave/market-structure/market-structure-mtf-mss-association.ts
var STRUCTURE_EVENT_FAMILIES = /* @__PURE__ */ new Set([
  "BOS",
  "CHoCH",
  "MSS"
]);
var ELIGIBLE_ORDERING_RELATIONS2 = /* @__PURE__ */ new Set(["BEFORE", "SAME_TIME"]);
var STANDARD_LIMITATIONS14 = [
  "research_only",
  "descriptive_association_only",
  "temporal_association_only",
  "no_prediction",
  "no_causality",
  "no_confirmation",
  "no_production_signal",
  "no_confluence_score",
  "no_msl9c_ordering_duplicate",
  "consumes_msl9c_ordering_context_only",
  "no_msl9d_duplication",
  "no_htf_liquidity_to_ltf_structure_rebuild",
  "no_msl7d_duplication",
  "no_liquidity_endpoints",
  "mss_centric_structure_matrix_only",
  "ordering_eligibility_before_and_same_time_only",
  "cross_tf_timestamp_only",
  "no_cross_tf_index_ordering",
  "no_msl9a_state_as_eligibility",
  "no_msl9b_state_as_eligibility",
  "derived_htf_research_track",
  "native_htf_parity_not_established",
  `association_rule_id=${MARKET_STRUCTURE_MTF_MSS_ASSOCIATION_RESEARCH_RULE_ID}`
];
function buildMtfMssAssociationId(htfEventId, ltfEventId) {
  return `ctssa:${htfEventId}:${ltfEventId}`;
}
function isEligibleMssAssociationMatrixCell(htfEventFamily, ltfEventFamily) {
  if (!STRUCTURE_EVENT_FAMILIES.has(htfEventFamily)) {
    return false;
  }
  if (!STRUCTURE_EVENT_FAMILIES.has(ltfEventFamily)) {
    return false;
  }
  if (htfEventFamily === "BOS" || htfEventFamily === "CHoCH") {
    return ltfEventFamily === "MSS";
  }
  if (htfEventFamily === "MSS") {
    return ltfEventFamily === "BOS" || ltfEventFamily === "CHoCH" || ltfEventFamily === "MSS";
  }
  return false;
}
function associationTypeForMatrixCell(htfEventFamily, ltfEventFamily) {
  if (!isEligibleMssAssociationMatrixCell(htfEventFamily, ltfEventFamily)) {
    return null;
  }
  if (htfEventFamily === "MSS" && ltfEventFamily === "MSS") {
    return "MSS_TO_MSS";
  }
  if (htfEventFamily === "MSS") {
    return "MSS_TO_STRUCTURE";
  }
  return "STRUCTURE_TO_MSS";
}
function isStructureFamily(family) {
  return STRUCTURE_EVENT_FAMILIES.has(family);
}
function isEligibleOrderingRelation2(relation) {
  return ELIGIBLE_ORDERING_RELATIONS2.has(
    relation.ordering
  );
}
function indexEventsById2(events) {
  const map = /* @__PURE__ */ new Map();
  for (const ev of events) {
    map.set(ev.eventId, ev);
  }
  return map;
}
function compareAssociations2(a, b) {
  if (a.htfTriggerTimestamp !== b.htfTriggerTimestamp) {
    return a.htfTriggerTimestamp - b.htfTriggerTimestamp;
  }
  if (a.ltfTriggerTimestamp !== b.ltfTriggerTimestamp) {
    return a.ltfTriggerTimestamp - b.ltfTriggerTimestamp;
  }
  const htf = a.htfEventId.localeCompare(b.htfEventId);
  if (htf !== 0) {
    return htf;
  }
  return a.ltfEventId.localeCompare(b.ltfEventId);
}
function buildAssociationFromRelation2(relation, htf, ltf) {
  const associationType = associationTypeForMatrixCell(
    relation.htfEventFamily,
    relation.ltfEventFamily
  );
  if (!associationType) {
    return null;
  }
  return {
    associationId: buildMtfMssAssociationId(htf.eventId, ltf.eventId),
    associationType,
    ruleId: MARKET_STRUCTURE_MTF_MSS_ASSOCIATION_RESEARCH_RULE_ID,
    orderingRuleId: MARKET_STRUCTURE_MTF_MSS_ASSOCIATION_ORDERING_RULE_ID,
    comparisonRuleId: MARKET_STRUCTURE_CROSS_TF_EVENT_ORDERING_COMPARISON_RULE_ID,
    htfEventId: htf.eventId,
    ltfEventId: ltf.eventId,
    htfEventFamily: htf.eventFamily,
    ltfEventFamily: ltf.eventFamily,
    orderingRelation: relation.ordering,
    htfTriggerTimestamp: htf.orderingTimestamp,
    ltfTriggerTimestamp: ltf.orderingTimestamp,
    htfKnowabilityTimestamp: htf.knowabilityTimestamp,
    ltfKnowabilityTimestamp: ltf.knowabilityTimestamp,
    knownAtTimestamp: ltf.knowabilityTimestamp,
    crossTfRelationId: relation.relationId,
    visibleAtEvaluation: relation.visibleAtEvaluation,
    evidence: "DIRECT_OBSERVATION",
    descriptiveOnly: true
  };
}
function associationsFromRelations2(relations, htfById, ltfById) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const relation of relations) {
    if (!isStructureFamily(relation.htfEventFamily)) {
      continue;
    }
    if (!isStructureFamily(relation.ltfEventFamily)) {
      continue;
    }
    if (!isEligibleMssAssociationMatrixCell(
      relation.htfEventFamily,
      relation.ltfEventFamily
    )) {
      continue;
    }
    if (!isEligibleOrderingRelation2(relation)) {
      continue;
    }
    const htf = htfById.get(relation.htfEventId);
    const ltf = ltfById.get(relation.ltfEventId);
    if (!htf || !ltf) {
      continue;
    }
    if (htf.leg !== "HTF" || ltf.leg !== "LTF") {
      continue;
    }
    const associationId = buildMtfMssAssociationId(htf.eventId, ltf.eventId);
    if (seen.has(associationId)) {
      continue;
    }
    const row = buildAssociationFromRelation2(relation, htf, ltf);
    if (!row) {
      continue;
    }
    seen.add(associationId);
    out.push(row);
  }
  out.sort(compareAssociations2);
  return out;
}
function emptyContext4(input, horizonBars, unresolved, ltfEvaluationBarIndex2, ltfEvaluationTimestamp) {
  return {
    schemaVersion: MARKET_STRUCTURE_MTF_MSS_ASSOCIATION_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_MTF_MSS_ASSOCIATION_RESEARCH_RULE_ID,
    ruleIds: {
      association: MARKET_STRUCTURE_MTF_MSS_ASSOCIATION_RESEARCH_RULE_ID,
      ordering: MARKET_STRUCTURE_MTF_MSS_ASSOCIATION_ORDERING_RULE_ID
    },
    ltfTimeframeId: input.ltfTimeframeId ?? "1H",
    htfTimeframeId: input.htfTimeframeId ?? "4H",
    ltfEvaluationBarIndex: ltfEvaluationBarIndex2,
    ltfEvaluationTimestamp,
    htfEvaluationBarIndex: null,
    htfEvaluationTimestamp: null,
    horizonBars,
    htfSourceTrack: input.htfSourceTrack ?? "UNSPECIFIED",
    associations: [],
    evaluationAssociations: [],
    unresolved,
    limitations: [...STANDARD_LIMITATIONS14]
  };
}
function buildMarketStructureMtfMssAssociationContext(input) {
  const orderingCtx = input.prebuiltOrderingContext ?? buildMarketStructureMtfEventOrderingContext(input);
  const unresolved = [];
  for (const u of orderingCtx.unresolved) {
    unresolved.push({ code: u.code, message: u.message });
  }
  const htfById = indexEventsById2(orderingCtx.htfEvents);
  const ltfById = indexEventsById2(orderingCtx.ltfEvents);
  const associations = associationsFromRelations2(
    orderingCtx.relations,
    htfById,
    ltfById
  );
  const evaluationAssociations = associationsFromRelations2(
    orderingCtx.evaluationRelations,
    htfById,
    ltfById
  );
  const limitations = [...STANDARD_LIMITATIONS14];
  if (orderingCtx.htfSourceTrack === "NATIVE_HTF") {
    limitations.push("native_htf_input_declared_not_parity_validated");
  }
  if (orderingCtx.htfEvaluationBarIndex === null) {
    return emptyContext4(
      input,
      orderingCtx.horizonBars,
      unresolved,
      orderingCtx.ltfEvaluationBarIndex,
      orderingCtx.ltfEvaluationTimestamp
    );
  }
  return {
    schemaVersion: MARKET_STRUCTURE_MTF_MSS_ASSOCIATION_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_MTF_MSS_ASSOCIATION_RESEARCH_RULE_ID,
    ruleIds: {
      association: MARKET_STRUCTURE_MTF_MSS_ASSOCIATION_RESEARCH_RULE_ID,
      ordering: MARKET_STRUCTURE_MTF_MSS_ASSOCIATION_ORDERING_RULE_ID
    },
    ltfTimeframeId: orderingCtx.ltfTimeframeId,
    htfTimeframeId: orderingCtx.htfTimeframeId,
    ltfEvaluationBarIndex: orderingCtx.ltfEvaluationBarIndex,
    ltfEvaluationTimestamp: orderingCtx.ltfEvaluationTimestamp,
    htfEvaluationBarIndex: orderingCtx.htfEvaluationBarIndex,
    htfEvaluationTimestamp: orderingCtx.htfEvaluationTimestamp,
    horizonBars: orderingCtx.horizonBars,
    htfSourceTrack: orderingCtx.htfSourceTrack,
    associations,
    evaluationAssociations,
    unresolved,
    limitations
  };
}

// src/wave/market-structure/market-structure-mtf-structure-alignment-types.ts
var MARKET_STRUCTURE_MTF_STRUCTURE_ALIGNMENT_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_MTF_STRUCTURE_ALIGNMENT_RESEARCH_RULE_ID = "MARKET_STRUCTURE_MTF_STRUCTURE_ALIGNMENT_RESEARCH_V1";
var MARKET_STRUCTURE_MTF_STRUCTURE_STATE_COMPARISON_RULE_ID = "MARKET_STRUCTURE_MTF_STRUCTURE_STATE_COMPARISON_V1";

// src/wave/market-structure/market-structure-mtf-structure-alignment.ts
var STANDARD_LIMITATIONS15 = [
  "research_only",
  "descriptive_alignment_only",
  "not_production_signal",
  "no_liquidity_alignment",
  "no_cross_tf_event_ordering",
  "no_mtf_mss",
  "no_bos_choch_alignment",
  "no_confluence_score",
  "no_prediction",
  "no_optimization",
  "derived_htf_research_track",
  "native_htf_parity_not_established",
  "single_alignment_snapshot",
  `alignment_rule_id=${MARKET_STRUCTURE_MTF_STRUCTURE_ALIGNMENT_RESEARCH_RULE_ID}`
];
function resolveMtfStructureStateAlignment(ltfTrend, htfTrend) {
  if (ltfTrend === "NEUTRAL" || htfTrend === "NEUTRAL") {
    return "NEUTRAL";
  }
  if (ltfTrend === htfTrend) {
    return "ALIGNED";
  }
  return "COUNTER_ALIGNED";
}
function resolveHtfSourceTrack3(input) {
  if (input.htfSourceTrack) {
    return input.htfSourceTrack;
  }
  const ltf = normalizeTimeframeId(input.ltfTimeframeId);
  const htf = normalizeTimeframeId(input.htfTimeframeId);
  if (ltf === "1H" && htf === "4H") {
    return "DERIVED_1H_4H";
  }
  return "UNSPECIFIED";
}
function emptyAlignmentContext(input, unresolved, extraLimitations = []) {
  const ltfTf = normalizeTimeframeId(input.ltfTimeframeId);
  const htfTf = normalizeTimeframeId(input.htfTimeframeId);
  const E = input.ltfEvaluationBarIndex;
  const T_LTF = input.ltfCandles.length > 0 && E >= 0 && E < input.ltfCandles.length ? input.ltfCandles[E].time : NaN;
  const ltfKnownAt = input.ltfCandles.length > 0 && E >= 0 && E < input.ltfCandles.length ? knownAtTimestampFromBarIndex(input.ltfCandles, E, ltfTf) : null;
  return {
    schemaVersion: MARKET_STRUCTURE_MTF_STRUCTURE_ALIGNMENT_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_MTF_STRUCTURE_ALIGNMENT_RESEARCH_RULE_ID,
    ruleIds: {
      alignment: MARKET_STRUCTURE_MTF_STRUCTURE_ALIGNMENT_RESEARCH_RULE_ID,
      comparison: MARKET_STRUCTURE_MTF_STRUCTURE_STATE_COMPARISON_RULE_ID
    },
    ltfTimeframeId: ltfTf,
    htfTimeframeId: htfTf,
    ltfEvaluationBarIndex: E,
    ltfEvaluationTimestamp: T_LTF,
    htfEvaluationBarIndex: null,
    htfEvaluationTimestamp: null,
    ltfTrendContext: null,
    htfTrendContext: null,
    alignment: "UNRESOLVED",
    ltfKnownAtTimestamp: ltfKnownAt,
    htfKnownAtTimestamp: null,
    htfSourceTrack: resolveHtfSourceTrack3(input),
    causalStatus: {
      htfBarClosedAtLtfEvaluation: false,
      htfKnownAtVisibleAtLtfEvaluation: false
    },
    evidenceTag: "DESCRIPTIVE_MTF_STRUCTURE_STATE",
    unresolved,
    limitations: [...STANDARD_LIMITATIONS15, ...extraLimitations]
  };
}
function buildMarketStructureMtfStructureAlignmentContext(input) {
  const mtf = buildMarketStructureMtfAlignmentContext(input);
  const ltfTf = mtf.ltf.timeframeId;
  const htfTf = normalizeTimeframeId(input.htfTimeframeId);
  const E_LTF = mtf.ltf.evaluationBarIndex;
  const T_LTF = mtf.ltf.evaluationTimestamp;
  const unresolved = [];
  for (const u of mtf.unresolved) {
    unresolved.push({ code: u.code, message: u.message });
  }
  const ltfKnownAt = knownAtTimestampFromBarIndex(
    input.ltfCandles,
    E_LTF,
    ltfTf
  );
  const ltfTrend = mtf.ltf.snapshot.protected.trendContext;
  if (!mtf.htf || !mtf.alignment.causal) {
    unresolved.push({
      code: "HTF_CONTEXT_UNAVAILABLE",
      message: "HTF causal snapshot unavailable; MTF structure alignment remains UNRESOLVED."
    });
    return {
      ...emptyAlignmentContext(input, unresolved),
      ltfTrendContext: ltfTrend,
      ltfKnownAtTimestamp: ltfKnownAt
    };
  }
  const htfTrend = mtf.htf.snapshot.protected.trendContext;
  const htfKnownAt = mtf.alignment.htfBarCloseTimestamp;
  if (htfKnownAt === null) {
    unresolved.push({
      code: "CAUSAL_VISIBILITY_UNAVAILABLE",
      message: "HTF bar close timestamp missing for causal visibility check."
    });
    return emptyAlignmentContext(input, unresolved);
  }
  if (!isKnownAtOrBefore(htfKnownAt, T_LTF)) {
    unresolved.push({
      code: "HTF_STATE_KNOWN_AFTER_LTF_EVALUATION",
      message: "HTF structure state knownAt is after LTF evaluation timestamp; alignment UNRESOLVED."
    });
    return emptyAlignmentContext(input, unresolved);
  }
  const alignment = resolveMtfStructureStateAlignment(ltfTrend, htfTrend);
  const limitations = [...STANDARD_LIMITATIONS15];
  if (resolveHtfSourceTrack3(input) === "NATIVE_HTF") {
    limitations.push("native_htf_input_declared_not_parity_validated");
  }
  return {
    schemaVersion: MARKET_STRUCTURE_MTF_STRUCTURE_ALIGNMENT_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_MTF_STRUCTURE_ALIGNMENT_RESEARCH_RULE_ID,
    ruleIds: {
      alignment: MARKET_STRUCTURE_MTF_STRUCTURE_ALIGNMENT_RESEARCH_RULE_ID,
      comparison: MARKET_STRUCTURE_MTF_STRUCTURE_STATE_COMPARISON_RULE_ID
    },
    ltfTimeframeId: ltfTf,
    htfTimeframeId: htfTf,
    ltfEvaluationBarIndex: E_LTF,
    ltfEvaluationTimestamp: T_LTF,
    htfEvaluationBarIndex: mtf.htf.evaluationBarIndex,
    htfEvaluationTimestamp: mtf.htf.evaluationTimestamp,
    ltfTrendContext: ltfTrend,
    htfTrendContext: htfTrend,
    alignment,
    ltfKnownAtTimestamp: ltfKnownAt,
    htfKnownAtTimestamp: htfKnownAt,
    htfSourceTrack: resolveHtfSourceTrack3(input),
    causalStatus: {
      htfBarClosedAtLtfEvaluation: mtf.alignment.htfBarClosedAtLtfEvaluation,
      htfKnownAtVisibleAtLtfEvaluation: isKnownAtOrBefore(htfKnownAt, T_LTF)
    },
    evidenceTag: "DESCRIPTIVE_MTF_STRUCTURE_STATE",
    unresolved,
    limitations
  };
}

// src/wave/market-structure/market-structure-presentation-taxonomy-types.ts
var MARKET_STRUCTURE_PRESENTATION_TAXONOMY_SCHEMA_VERSION = "1.0";

// src/wave/market-structure/market-structure-native-htf-research-presentation.ts
var NATIVE_HTF_RESEARCH_PRESENTATION_V1 = {
  fieldParityStatus: "FIELD_PARITY_FAILED",
  decimalNormalizedVolumeParityStatus: "DECIMAL_NORMALIZED_VOLUME_PARITY_ESTABLISHED",
  semanticParityStatus: "SEMANTIC_PARITY_ESTABLISHED",
  nativeHtfProductionStatus: "NOT_ESTABLISHED",
  canonicalHtfSourceTrack: "DERIVED_1H_4H",
  researchDisclaimer: "Native HTF parity is research-only. Strict OHLCV field parity failed (volume). Decimal-normalized volume tier (3 dp) is established for BTC research samples only and does not enable native HTF production. Canonical HTF path remains DERIVED_1H_4H."
};

// src/wave/market-structure/market-structure-presentation-taxonomy.ts
var CORE_LIMITATION_EXACT = /* @__PURE__ */ new Set([
  "research_only",
  "not_production_signal",
  "no_prediction",
  "no_scoring",
  "descriptive_confluence_surface",
  "no_causality",
  "observational_co_occurrence_only"
]);
function sortUnique(items) {
  return [...new Set(items)].sort((a, b) => a.localeCompare(b));
}
function isCorePresentationLimitation(item) {
  if (CORE_LIMITATION_EXACT.has(item)) {
    return true;
  }
  return false;
}
function buildPresentationTaxonomy(input) {
  const researchFlagSet = new Set(input.researchFlags);
  const core = [];
  const research = [];
  const technical = [];
  for (const item of input.limitations) {
    if (isCorePresentationLimitation(item)) {
      core.push(item);
    } else if (researchFlagSet.has(item)) {
      research.push(item);
    } else {
      technical.push(item);
    }
  }
  for (const flag of input.researchFlags) {
    if (isCorePresentationLimitation(flag)) {
      if (!core.includes(flag)) {
        core.push(flag);
      }
    } else if (!research.includes(flag) && !technical.includes(flag)) {
      research.push(flag);
    }
  }
  const coreSorted = sortUnique(core);
  const researchSorted = sortUnique(research);
  const technicalSorted = sortUnique(
    technical.filter((t) => !coreSorted.includes(t) && !researchSorted.includes(t))
  );
  return {
    schemaVersion: MARKET_STRUCTURE_PRESENTATION_TAXONOMY_SCHEMA_VERSION,
    coreLimitations: coreSorted,
    researchPresentationFlags: researchSorted,
    technicalLimitations: technicalSorted
  };
}

// src/wave/market-structure/market-structure-descriptive-confluence-surface-types.ts
var MARKET_STRUCTURE_DESCRIPTIVE_CONFLUENCE_SURFACE_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_DESCRIPTIVE_CONFLUENCE_SURFACE_RESEARCH_RULE_ID = "MARKET_STRUCTURE_DESCRIPTIVE_CONFLUENCE_SURFACE_RESEARCH_V1";

// src/wave/market-structure/market-structure-chart-overlay-types.ts
var MARKET_STRUCTURE_CHART_OVERLAY_SOURCE_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_CHART_OVERLAY_SOURCE_RULE_ID = "MARKET_STRUCTURE_CHART_OVERLAY_SOURCE_V1";
var CHART_OVERLAY_PROJECTION_SCHEMA_VERSION = "1.0";
var CHART_OVERLAY_PROJECTION_RULE_ID = "CHART_OVERLAY_PROJECTION_V1";
var DEFAULT_CHART_OVERLAY_VISIBILITY_V1 = {
  structure: true,
  internalStructureLabels: false,
  protected: true,
  breakEvents: true,
  liquidity: true,
  liquidityEvents: false,
  mss: false,
  htfContext: false
};

// src/wave/market-structure/market-structure-descriptive-confluence-surface.ts
var V1_ACTIVE_TIMEFRAMES = ["4H", "1H"];
var V1_NOT_ESTABLISHED_TIMEFRAMES = ["15M"];
var REPRESENTATIVE_EVAL_RELATION_CAP = 32;
var SURFACE_RESEARCH_FLAGS = [
  "research_only",
  "descriptive_confluence_surface",
  "observational_co_occurrence_only",
  "no_production_signal",
  "no_causality",
  "no_prediction",
  "no_scoring",
  "native_htf_parity_not_established"
];
var SURFACE_LIMITATIONS = [
  ...SURFACE_RESEARCH_FLAGS,
  `surface_rule_id=${MARKET_STRUCTURE_DESCRIPTIVE_CONFLUENCE_SURFACE_RESEARCH_RULE_ID}`
];
function resolveHorizon(horizonBars) {
  const raw = horizonBars ?? DEFAULT_LIQUIDITY_INTERACTION_HORIZON_BARS;
  return Number.isInteger(raw) && raw > 0 ? raw : DEFAULT_LIQUIDITY_INTERACTION_HORIZON_BARS;
}
function sortTimeframeIds(ids) {
  return [...ids].sort((a, b) => {
    const da = getTimeframeDurationMs(a) ?? 0;
    const db = getTimeframeDurationMs(b) ?? 0;
    if (da !== db) {
      return db - da;
    }
    return a.localeCompare(b);
  });
}
function mergeLimitations(...groups) {
  const set = new Set(SURFACE_LIMITATIONS);
  for (const g of groups) {
    for (const item of g) {
      set.add(item);
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}
function pushUnresolved(out, sourceContext, items) {
  for (const u of items) {
    out.push({ sourceContext, code: u.code, message: u.message });
  }
}
function sortUnresolved(a, b) {
  if (a.sourceContext !== b.sourceContext) {
    return a.sourceContext.localeCompare(b.sourceContext);
  }
  if (a.code !== b.code) {
    return a.code.localeCompare(b.code);
  }
  return a.message.localeCompare(b.message);
}
function familyCounts(relations, leg) {
  const counts = {};
  for (const r of relations) {
    const family = leg === "htf" ? r.htfEventFamily : r.ltfEventFamily;
    counts[family] = (counts[family] ?? 0) + 1;
  }
  return Object.fromEntries(
    Object.entries(counts).sort(([a], [b]) => a.localeCompare(b))
  );
}
function spinePointFromAnnotation(ann) {
  return {
    time: ann.time,
    price: ann.price,
    structureLabel: ann.structureLabel,
    scope: ann.scope,
    swingType: ann.type,
    pivotIndex: ann.pivotIndex,
    confirmationBarIndex: ann.confirmationBarIndex,
    knownAtBarIndex: ann.knownAtBarIndex
  };
}
function spineFromAnnotations(anns) {
  return anns.map(spinePointFromAnnotation);
}
function buildOrderingSummary(ordering, includeReplayRelations) {
  const summary = {
    relationCount: ordering.relations.length,
    evaluationRelationCount: ordering.evaluationRelations.length,
    htfEventFamilyCounts: familyCounts(ordering.evaluationRelations, "htf"),
    ltfEventFamilyCounts: familyCounts(ordering.evaluationRelations, "ltf"),
    representativeEvaluationRelations: ordering.evaluationRelations.slice(
      0,
      REPRESENTATIVE_EVAL_RELATION_CAP
    )
  };
  if (includeReplayRelations) {
    summary.replayRelations = ordering.relations;
  }
  return summary;
}
function buildTimeframeSurface(tfInput, horizon, swingConfig) {
  const tf = normalizeTimeframeId(tfInput.timeframeId);
  const candles = tfInput.candles;
  const E = tfInput.evaluationBarIndex;
  const snapshot = buildMarketStructureSnapshotAtBar({
    candles,
    evaluationBarIndex: E,
    swingConfig
  });
  const interaction = buildMarketStructureLiquidityInteractionContext({
    snapshot,
    candles,
    horizonBars: horizon
  });
  const advanced = buildMarketStructureLiquidityAdvancedInteractionContext({
    snapshot,
    candles,
    horizonBars: horizon
  });
  const lifecycle = deriveMarketStructureLiquidityLifecycle({
    pools: snapshot.liquidity.liquidityPools,
    events: advanced.events
  });
  const mssCtx = buildMarketStructureMssContext({ snapshot });
  const sameTfAssoc = buildMarketStructureLiquidityStructureAssociationContext({
    candles,
    evaluationBarIndex: E,
    timeframeId: tf,
    horizonBars: horizon,
    swingConfig
  });
  const bos = snapshot.break.classifiedEvents.filter((e) => e.eventType === "BOS");
  const choch = snapshot.break.classifiedEvents.filter((e) => e.eventType === "CHoCH");
  const limitations = mergeLimitations(
    snapshot.limitations,
    interaction.limitations,
    advanced.limitations,
    mssCtx.limitations,
    sameTfAssoc.limitations
  );
  const unresolved = [];
  pushUnresolved(unresolved, `MSL-3:${tf}`, snapshot.protected.unresolved);
  pushUnresolved(unresolved, `MSL-6:${tf}`, interaction.unresolved);
  pushUnresolved(unresolved, `MSL-7E:${tf}`, advanced.unresolved);
  pushUnresolved(unresolved, `MSL-8:${tf}`, mssCtx.unresolved);
  pushUnresolved(unresolved, `MSL-7D:${tf}`, sameTfAssoc.unresolved);
  unresolved.sort(sortUnresolved);
  const surface = {
    timeframeId: tf,
    status: "ACTIVE",
    structure: {
      highStructure: snapshot.highStructure,
      lowStructure: snapshot.lowStructure,
      structurePairCount: snapshot.structurePairs.length,
      zigzagSpineCount: snapshot.zigzag.zigzagSpine.length,
      internalStructureCount: snapshot.zigzag.internalStructure.length,
      externalStructureCount: snapshot.zigzag.externalStructure.length,
      bosEvents: bos,
      chochEvents: choch
    },
    protected: {
      protectedHighs: snapshot.protected.protectedHighs,
      protectedLows: snapshot.protected.protectedLows,
      unresolved: snapshot.protected.unresolved,
      trendContext: snapshot.protected.trendContext
    },
    liquidity: {
      bslCandidates: snapshot.liquidity.bslCandidates,
      sslCandidates: snapshot.liquidity.sslCandidates,
      equalHighObservations: snapshot.liquidity.equalHighObservations,
      equalLowObservations: snapshot.liquidity.equalLowObservations,
      liquidityPools: snapshot.liquidity.liquidityPools
    },
    events: {
      wickTouches: interaction.events,
      advancedEvents: advanced.events,
      lifecycleProjections: lifecycle
    },
    mss: {
      researchOnly: true,
      events: mssCtx.events,
      trendContext: mssCtx.trendContext
    },
    sameTfAssociations: {
      liquidityStructureAssociations: sameTfAssoc.associations
    },
    researchMetadata: {
      evaluationBarIndex: E,
      evaluationTimestamp: snapshot.evaluationTimestamp,
      limitationCount: limitations.length
    }
  };
  const chartSlice = {
    timeframeId: tf,
    evaluationBarIndex: E,
    evaluationTimestamp: snapshot.evaluationTimestamp,
    candles,
    externalSpine: spineFromAnnotations(snapshot.zigzag.externalStructure),
    internalSpine: spineFromAnnotations(snapshot.zigzag.internalStructure)
  };
  return { surface, chartSlice, limitations, unresolved };
}
function findTfInput(inputs, timeframeId) {
  const want = normalizeTimeframeId(timeframeId);
  return inputs.find((i) => normalizeTimeframeId(i.timeframeId) === want);
}
function structureAlignmentView(ctx) {
  return {
    state: ctx.alignment,
    ltfTrendContext: ctx.ltfTrendContext,
    htfTrendContext: ctx.htfTrendContext,
    evidenceTag: "DESCRIPTIVE_MTF_STRUCTURE_STATE"
  };
}
function liquidityAlignmentView(ctx) {
  return {
    sideAlignment: ctx.sideAlignment,
    lifecycleAlignment: ctx.lifecycleAlignment,
    ltfSideProfile: ctx.ltfFoundation?.sideProfile ?? null,
    htfSideProfile: ctx.htfFoundation?.sideProfile ?? null,
    evidenceTag: "DESCRIPTIVE_MTF_LIQUIDITY_STATE"
  };
}
function buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource(input) {
  const horizon = resolveHorizon(input.horizonBars);
  const swingConfig = input.swingConfig;
  const ltfTf = normalizeTimeframeId(input.ltfTimeframeId ?? "1H");
  const htfTf = normalizeTimeframeId(input.htfTimeframeId ?? "4H");
  const includeReplay = input.includeReplayRelations === true;
  const timeframeStatus = [
    ...V1_ACTIVE_TIMEFRAMES.map((tf) => ({
      timeframeId: tf,
      status: "ACTIVE"
    })),
    ...V1_NOT_ESTABLISHED_TIMEFRAMES.map((tf) => ({
      timeframeId: tf,
      status: "NOT_ESTABLISHED"
    }))
  ];
  const ltfInput = findTfInput(input.timeframeInputs, ltfTf);
  const htfInputDirect = findTfInput(input.timeframeInputs, htfTf);
  let htfCandles = htfInputDirect?.candles ?? null;
  if (!htfCandles && ltfInput && ltfTf === "1H" && htfTf === "4H") {
    const derived = deriveHtfCandlesFromLtf({
      ltfCandles: ltfInput.candles,
      ltfTimeframeId: ltfTf,
      htfTimeframeId: htfTf
    });
    htfCandles = derived.candles;
  }
  const limitationGroups = [];
  const allUnresolved = [];
  const surfaces = [];
  const chartTimeframes = {};
  let mtfPanel = null;
  const prebuilt = input.prebuiltContexts ?? {};
  let htfEvalIndex = htfInputDirect?.evaluationBarIndex ?? null;
  if (ltfInput && htfCandles) {
    const mtfBase = {
      ltfCandles: ltfInput.candles,
      htfCandles,
      ltfEvaluationBarIndex: ltfInput.evaluationBarIndex,
      ltfTimeframeId: ltfTf,
      htfTimeframeId: htfTf,
      horizonBars: horizon,
      swingConfig,
      htfSourceTrack: input.htfSourceTrack
    };
    const structureAlignment = prebuilt.mtfStructureAlignment ?? buildMarketStructureMtfStructureAlignmentContext(mtfBase);
    const liquidityAlignment = prebuilt.mtfLiquidityAlignment ?? buildMarketStructureMtfLiquidityAlignmentContext(mtfBase);
    const ordering = prebuilt.mtfEventOrdering ?? buildMarketStructureMtfEventOrderingContext(mtfBase);
    const liqToStructure = prebuilt.htfLiquidityLtfStructure ?? buildMarketStructureHtfLiquidityLtfStructureAssociationContext(mtfBase);
    const structureToMss = prebuilt.mtfMssAssociation ?? buildMarketStructureMtfMssAssociationContext(mtfBase);
    if (htfEvalIndex === null && structureAlignment.htfEvaluationBarIndex !== null) {
      htfEvalIndex = structureAlignment.htfEvaluationBarIndex;
    }
    if (htfEvalIndex === null) {
      htfEvalIndex = Math.max(0, htfCandles.length - 1);
    }
    limitationGroups.push(
      structureAlignment.limitations,
      liquidityAlignment.limitations,
      ordering.limitations,
      liqToStructure.limitations,
      structureToMss.limitations
    );
    pushUnresolved(allUnresolved, "MSL-9A", structureAlignment.unresolved);
    pushUnresolved(allUnresolved, "MSL-9B", liquidityAlignment.unresolved);
    pushUnresolved(allUnresolved, "MSL-9C", ordering.unresolved);
    pushUnresolved(allUnresolved, "MSL-9D", liqToStructure.unresolved);
    pushUnresolved(allUnresolved, "MSL-9E", structureToMss.unresolved);
    mtfPanel = {
      htfTimeframeId: htfTf,
      ltfTimeframeId: ltfTf,
      htfSourceTrack: ordering.htfSourceTrack,
      structureAlignment: structureAlignmentView(structureAlignment),
      liquidityAlignment: liquidityAlignmentView(liquidityAlignment),
      eventOrdering: buildOrderingSummary(ordering, includeReplay),
      liquidityToStructureAssociations: liqToStructure.evaluationAssociations,
      structureToMssAssociations: structureToMss.evaluationAssociations,
      evaluationMetadata: {
        ltfEvaluationTimestamp: ordering.ltfEvaluationTimestamp,
        htfEvaluationTimestamp: ordering.htfEvaluationTimestamp,
        horizonBars: horizon
      },
      unresolved: []
    };
  }
  const tfInputsForSurfaces = [];
  if (htfCandles && htfEvalIndex !== null) {
    tfInputsForSurfaces.push({
      timeframeId: htfTf,
      candles: htfCandles,
      evaluationBarIndex: htfEvalIndex
    });
  }
  if (ltfInput) {
    tfInputsForSurfaces.push(ltfInput);
  }
  const sortedTfInputs = sortTimeframeIds(
    tfInputsForSurfaces.map((t) => normalizeTimeframeId(t.timeframeId))
  ).map((id) => tfInputsForSurfaces.find((t) => normalizeTimeframeId(t.timeframeId) === id));
  for (const tfIn of sortedTfInputs) {
    const built = buildTimeframeSurface(tfIn, horizon, swingConfig);
    surfaces.push(built.surface);
    chartTimeframes[built.chartSlice.timeframeId] = built.chartSlice;
    limitationGroups.push(built.limitations);
    allUnresolved.push(...built.unresolved);
  }
  allUnresolved.sort(sortUnresolved);
  const limitations = mergeLimitations(...limitationGroups);
  const researchFlags = [...SURFACE_RESEARCH_FLAGS];
  const presentationTaxonomy = buildPresentationTaxonomy({ limitations, researchFlags });
  const surface = {
    schemaVersion: MARKET_STRUCTURE_DESCRIPTIVE_CONFLUENCE_SURFACE_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_DESCRIPTIVE_CONFLUENCE_SURFACE_RESEARCH_RULE_ID,
    timeframeStatus,
    timeframeSurfaces: surfaces,
    mtfPanel,
    researchFlags,
    limitations,
    unresolved: allUnresolved,
    presentationTaxonomy,
    nativeHtfResearchPresentation: NATIVE_HTF_RESEARCH_PRESENTATION_V1,
    confluencePresentationStatus: "DESCRIPTIVE_CONFLUENCE_ONLY"
  };
  const chartSource = {
    schemaVersion: MARKET_STRUCTURE_CHART_OVERLAY_SOURCE_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_CHART_OVERLAY_SOURCE_RULE_ID,
    ltfTimeframeId: ltfTf,
    htfTimeframeId: htfTf,
    timeframes: chartTimeframes
  };
  return { surface, chartSource };
}

// src/wave/market-structure/market-structure-chart-overlay.ts
var RESEARCH_FLAGS = [
  "research_only",
  "chart_overlay_projection",
  "descriptive_visualization_only",
  "no_production_signal",
  "no_causality",
  "no_prediction",
  "no_scoring"
];
var V1_CHART_TIMEFRAMES = /* @__PURE__ */ new Set(["1H", "4H"]);
var NOT_ESTABLISHED_CHART_TIMEFRAMES = /* @__PURE__ */ new Set(["15M"]);
var FORBIDDEN_LABEL_TOKENS = [
  "BUY",
  "SELL",
  "LONG",
  "SHORT",
  "ENTRY",
  "EXIT"
];
function formatChartEvalUtcLabel(evaluationTimestampMs) {
  const d = new Date(evaluationTimestampMs);
  const iso = d.toISOString();
  const date = iso.slice(0, 10);
  const time = iso.slice(11, 16);
  return `Eval @ ${date} ${time} UTC`;
}
function mergeVisibility(partial) {
  return { ...DEFAULT_CHART_OVERLAY_VISIBILITY_V1, ...partial };
}
function barTime(candles, barIndex) {
  if (!Number.isInteger(barIndex) || barIndex < 0 || barIndex >= candles.length) {
    return null;
  }
  return candles[barIndex].time;
}
function passesClosedContextClip(evaluationBarIndex, triggerBarIndex, knownAtBarIndex) {
  if (triggerBarIndex !== void 0 && triggerBarIndex > evaluationBarIndex) {
    return false;
  }
  if (knownAtBarIndex !== void 0 && knownAtBarIndex > evaluationBarIndex) {
    return false;
  }
  return true;
}
function findTfSurface(surfaces, timeframeId) {
  const want = normalizeTimeframeId(timeframeId);
  return surfaces.find((s) => normalizeTimeframeId(s.timeframeId) === want);
}
function meta(entries) {
  return Object.freeze({ ...entries });
}
function pushTooltip(out, item) {
  out.push(item);
}
function breakLabel(ev) {
  const dir = ev.direction === "UP" ? "UP" : "DOWN";
  return ev.eventType === "BOS" ? `BOS ${dir}` : `CHoCH ${dir}`;
}
function mssLabel(ev) {
  const dir = ev.breakDirection === "UP" ? "UP" : "DOWN";
  return `MSS ${dir}`;
}
function poolKindShort(kind) {
  switch (kind) {
    case "SINGLE_HIGH":
      return "BSL";
    case "SINGLE_LOW":
      return "SSL";
    case "EQH_CLUSTER":
      return "EQH";
    case "EQL_CLUSTER":
      return "EQL";
    default:
      return kind;
  }
}
function assertNoForbiddenTradingLabels(projection) {
  const blob = JSON.stringify(projection);
  for (const token of FORBIDDEN_LABEL_TOKENS) {
    if (blob.includes(`"${token}"`) || blob.includes(` ${token} `)) {
      throw new Error(`forbidden trading label token: ${token}`);
    }
  }
}
function addSpineMarkers(markers, tooltip, slice, visibility, category) {
  const E = slice.evaluationBarIndex;
  const tf = slice.timeframeId;
  const external = slice.externalSpine;
  const internal = slice.internalSpine;
  const addPoint = (p, layer) => {
    if (!passesClosedContextClip(E, void 0, p.knownAtBarIndex)) {
      return;
    }
    if (p.confirmationBarIndex > E) {
      return;
    }
    const isHigh = p.swingType === "HIGH";
    const shSlKind = isHigh ? "SH" : "SL";
    const shSlId = `structure:${tf}:${layer}:pivot:${p.pivotIndex}:${shSlKind}`;
    markers.push({
      id: shSlId,
      category,
      kind: shSlKind,
      time: p.time,
      price: p.price,
      label: shSlKind,
      sourceTimeframe: tf,
      metadata: meta({
        pivotIndex: p.pivotIndex,
        scope: p.scope,
        structureLabel: p.structureLabel,
        layer
      })
    });
    pushTooltip(tooltip, {
      id: shSlId,
      category,
      kind: shSlKind,
      label: shSlKind,
      time: p.time,
      price: p.price,
      sourceTimeframe: tf,
      metadata: meta({
        pivotIndex: p.pivotIndex,
        scope: p.scope,
        structureLabel: p.structureLabel
      })
    });
    const label9 = p.structureLabel;
    const showLabel = layer === "external" || layer === "internal" && visibility.internalStructureLabels;
    if (showLabel && label9 !== "UNKNOWN" && (label9 === "HH" || label9 === "HL" || label9 === "LH" || label9 === "LL")) {
      const labelId = `structure:${tf}:${layer}:label:${p.pivotIndex}:${label9}`;
      markers.push({
        id: labelId,
        category,
        kind: label9,
        time: p.time,
        price: p.price,
        label: label9,
        sourceTimeframe: tf,
        metadata: meta({
          pivotIndex: p.pivotIndex,
          scope: p.scope,
          compact: true,
          layer
        })
      });
      pushTooltip(tooltip, {
        id: labelId,
        category,
        kind: label9,
        label: label9,
        time: p.time,
        price: p.price,
        sourceTimeframe: tf,
        metadata: meta({ pivotIndex: p.pivotIndex, scope: p.scope })
      });
    }
  };
  if (visibility.structure) {
    for (const p of external) {
      addPoint(p, "external");
    }
    if (visibility.internalStructureLabels) {
      for (const p of internal) {
        addPoint(p, "internal");
      }
    }
  }
}
function addProtectedLines(priceLines, tooltip, tfSurface, slice, category, highIndex, lowIndex) {
  const E = slice.evaluationBarIndex;
  const tf = slice.timeframeId;
  const candles = slice.candles;
  const addOne = (c, side, ordinal) => {
    if (!passesClosedContextClip(
      E,
      void 0,
      c.protectedStatusKnownAtBarIndex
    )) {
      return;
    }
    const t = barTime(candles, c.pivotIndex) ?? 0;
    const label9 = side === "HIGH" ? `Protected High #${ordinal}` : `Protected Low #${ordinal}`;
    const id = `protected:${tf}:${side}:${c.pivotIndex}:${ordinal}`;
    priceLines.push({
      id,
      category,
      kind: side === "HIGH" ? "PROTECTED_HIGH" : "PROTECTED_LOW",
      price: c.price,
      label: label9,
      sourceTimeframe: tf,
      metadata: meta({
        pivotIndex: c.pivotIndex,
        statusAtE: c.statusAtE,
        ordinal
      })
    });
    pushTooltip(tooltip, {
      id,
      category,
      kind: side === "HIGH" ? "PROTECTED_HIGH" : "PROTECTED_LOW",
      label: label9,
      time: t,
      price: c.price,
      sourceTimeframe: tf,
      metadata: meta({ pivotIndex: c.pivotIndex, statusAtE: c.statusAtE })
    });
  };
  tfSurface.protected.protectedHighs.forEach(
    (c, i) => addOne(c, "HIGH", highIndex + i + 1)
  );
  tfSurface.protected.protectedLows.forEach(
    (c, i) => addOne(c, "LOW", lowIndex + i + 1)
  );
}
function addBreakMarkers(markers, priceLines, tooltip, tfSurface, slice, category) {
  const E = slice.evaluationBarIndex;
  const tf = slice.timeframeId;
  const candles = slice.candles;
  const events = [
    ...tfSurface.structure.bosEvents,
    ...tfSurface.structure.chochEvents
  ];
  for (const ev of events) {
    if (!passesClosedContextClip(E, ev.triggerBarIndex, ev.knownAtBarIndex)) {
      continue;
    }
    const t = barTime(candles, ev.triggerBarIndex);
    if (t === null) {
      continue;
    }
    const label9 = breakLabel(ev);
    const id = `break:${tf}:${ev.eventId}`;
    markers.push({
      id,
      category,
      kind: ev.eventType,
      time: t,
      price: ev.referencePrice,
      label: label9,
      sourceTimeframe: tf,
      metadata: meta({
        eventId: ev.eventId,
        direction: ev.direction,
        triggerBarIndex: ev.triggerBarIndex,
        referencePrice: ev.referencePrice
      })
    });
    priceLines.push({
      id: `${id}:ref`,
      category,
      kind: "BREAK_REFERENCE",
      price: ev.referencePrice,
      label: `${label9} ref`,
      sourceTimeframe: tf,
      metadata: meta({
        eventId: ev.eventId,
        referencePrice: ev.referencePrice,
        shortReference: true
      })
    });
    pushTooltip(tooltip, {
      id,
      category,
      kind: ev.eventType,
      label: label9,
      time: t,
      price: ev.referencePrice,
      sourceTimeframe: tf,
      metadata: meta({ eventId: ev.eventId, direction: ev.direction })
    });
  }
}
function addLiquidityPools(priceLines, tooltip, tfSurface, slice, category) {
  const E = slice.evaluationBarIndex;
  const tf = slice.timeframeId;
  const seen = /* @__PURE__ */ new Set();
  const lifecycleByPool = new Map(
    tfSurface.events.lifecycleProjections.map((l) => [l.poolId, l.phase])
  );
  for (const pool of tfSurface.liquidity.liquidityPools) {
    if (!passesClosedContextClip(E, void 0, pool.knownAtBarIndex)) {
      continue;
    }
    if (seen.has(pool.poolId)) {
      continue;
    }
    seen.add(pool.poolId);
    const kind = poolKindShort(pool.poolKind);
    const band = pool.priceBand;
    const id = `liquidity:${tf}:${pool.poolId}`;
    priceLines.push({
      id,
      category,
      kind,
      price: pool.price,
      priceBandHigh: band?.upperBound,
      priceBandLow: band?.lowerBound,
      label: kind,
      sourceTimeframe: tf,
      metadata: meta({
        poolId: pool.poolId,
        poolKind: pool.poolKind,
        memberCount: pool.memberCount
      })
    });
    pushTooltip(tooltip, {
      id,
      category,
      kind,
      label: kind,
      time: slice.evaluationTimestamp,
      price: pool.price,
      sourceTimeframe: tf,
      metadata: meta({
        poolId: pool.poolId,
        lifecyclePhase: lifecycleByPool.get(pool.poolId) ?? null
      })
    });
  }
}
function addLiquidityEvents(markers, tooltip, tfSurface, slice, category) {
  const E = slice.evaluationBarIndex;
  const tf = slice.timeframeId;
  const touchEvents = tfSurface.events.wickTouches;
  for (const ev of touchEvents) {
    if (!passesClosedContextClip(E, ev.triggerBarIndex, ev.knownAtBarIndex)) {
      continue;
    }
    const id = `liq-event:${tf}:${ev.eventId}`;
    markers.push({
      id,
      category,
      kind: "Touch",
      time: ev.triggerTimestamp,
      price: ev.referencePrice,
      label: "Touch",
      sourceTimeframe: tf,
      metadata: meta({ eventId: ev.eventId, poolId: ev.poolId })
    });
    pushTooltip(tooltip, {
      id,
      category,
      kind: "Touch",
      label: "Touch",
      time: ev.triggerTimestamp,
      price: ev.referencePrice,
      sourceTimeframe: tf,
      metadata: meta({ poolId: ev.poolId, eventId: ev.eventId })
    });
  }
  const advanced = tfSurface.events.advancedEvents;
  for (const ev of advanced) {
    if (!passesClosedContextClip(E, ev.triggerBarIndex, ev.knownAtBarIndex)) {
      continue;
    }
    const kind = ev.eventType === "LIQUIDITY_SWEEP" ? "Sweep" : ev.eventType === "LIQUIDITY_TAKEN" ? "Taken" : "Reclaim";
    const id = `liq-event:${tf}:${ev.eventId}`;
    markers.push({
      id,
      category,
      kind,
      time: ev.triggerTimestamp,
      price: ev.referencePrice,
      label: kind,
      sourceTimeframe: tf,
      metadata: meta({ eventId: ev.eventId, poolId: ev.poolId })
    });
    pushTooltip(tooltip, {
      id,
      category,
      kind,
      label: kind,
      time: ev.triggerTimestamp,
      price: ev.referencePrice,
      sourceTimeframe: tf,
      metadata: meta({ poolId: ev.poolId, eventId: ev.eventId })
    });
  }
}
function addMssMarkers(markers, tooltip, tfSurface, slice, category) {
  const E = slice.evaluationBarIndex;
  const tf = slice.timeframeId;
  const candles = slice.candles;
  for (const ev of tfSurface.mss.events) {
    if (!passesClosedContextClip(E, ev.triggerBarIndex, ev.knownAtBarIndex)) {
      continue;
    }
    const t = barTime(candles, ev.triggerBarIndex);
    if (t === null) {
      continue;
    }
    const label9 = mssLabel(ev);
    const id = `mss:${tf}:${ev.eventId}`;
    markers.push({
      id,
      category,
      kind: "MSS",
      time: t,
      price: ev.referencePrice,
      label: label9,
      sourceTimeframe: tf,
      metadata: meta({
        eventId: ev.eventId,
        mssDirection: ev.mssDirection,
        breakDirection: ev.breakDirection
      })
    });
    pushTooltip(tooltip, {
      id,
      category,
      kind: "MSS",
      label: label9,
      time: t,
      price: ev.referencePrice,
      sourceTimeframe: tf,
      metadata: meta({ eventId: ev.eventId })
    });
  }
}
function buildActiveProjection(chartTf, visibility, slice, tfSurface, htfSurface, htfSlice) {
  const markers = [];
  const priceLines = [];
  const tooltipItems = [];
  const verticalLines = [
    {
      id: `eval:${chartTf}:${slice.evaluationBarIndex}`,
      category: "EVALUATION",
      time: slice.evaluationTimestamp,
      label: formatChartEvalUtcLabel(slice.evaluationTimestamp),
      sourceTimeframe: chartTf
    }
  ];
  const primaryCategory = "STRUCTURE";
  if (visibility.structure) {
    addSpineMarkers(markers, tooltipItems, slice, visibility, primaryCategory);
  }
  if (visibility.protected) {
    addProtectedLines(
      priceLines,
      tooltipItems,
      tfSurface,
      slice,
      "PROTECTED",
      0,
      0
    );
  }
  if (visibility.breakEvents) {
    addBreakMarkers(
      markers,
      priceLines,
      tooltipItems,
      tfSurface,
      slice,
      "BREAK"
    );
  }
  if (visibility.liquidity) {
    addLiquidityPools(priceLines, tooltipItems, tfSurface, slice, "LIQUIDITY");
  }
  if (visibility.liquidityEvents) {
    addLiquidityEvents(markers, tooltipItems, tfSurface, slice, "LIQUIDITY_EVENT");
  }
  if (visibility.mss) {
    addMssMarkers(markers, tooltipItems, tfSurface, slice, "MSS");
  }
  if (visibility.htfContext && htfSurface && htfSlice && chartTf === "1H") {
    addProtectedLines(
      priceLines,
      tooltipItems,
      htfSurface,
      htfSlice,
      "HTF_CONTEXT",
      0,
      0
    );
    addLiquidityPools(
      priceLines,
      tooltipItems,
      htfSurface,
      htfSlice,
      "HTF_CONTEXT"
    );
  }
  const projection = {
    schemaVersion: CHART_OVERLAY_PROJECTION_SCHEMA_VERSION,
    ruleId: CHART_OVERLAY_PROJECTION_RULE_ID,
    chartTimeframeId: chartTf,
    availability: "ACTIVE",
    evaluationBarIndex: slice.evaluationBarIndex,
    evaluationTimestamp: slice.evaluationTimestamp,
    markers: Object.freeze(markers),
    priceLines: Object.freeze(priceLines),
    verticalLines: Object.freeze(verticalLines),
    tooltipItems: Object.freeze(tooltipItems),
    visibilityDefaults: visibility,
    researchFlags: [...RESEARCH_FLAGS]
  };
  assertNoForbiddenTradingLabels(projection);
  return projection;
}
function emptyProjection(chartTf, availability, statusMessage, visibility) {
  return {
    schemaVersion: CHART_OVERLAY_PROJECTION_SCHEMA_VERSION,
    ruleId: CHART_OVERLAY_PROJECTION_RULE_ID,
    chartTimeframeId: chartTf,
    availability,
    statusMessage,
    evaluationBarIndex: -1,
    evaluationTimestamp: 0,
    markers: [],
    priceLines: [],
    verticalLines: [],
    tooltipItems: [],
    visibilityDefaults: visibility,
    researchFlags: [...RESEARCH_FLAGS]
  };
}
function buildMarketStructureChartOverlayProjection(input) {
  const visibility = mergeVisibility(input.visibility);
  const chartTf = normalizeTimeframeId(input.chartTimeframeId);
  if (NOT_ESTABLISHED_CHART_TIMEFRAMES.has(chartTf)) {
    return emptyProjection(
      chartTf,
      "NOT_ESTABLISHED",
      "MSL NOT ESTABLISHED",
      visibility
    );
  }
  if (!V1_CHART_TIMEFRAMES.has(chartTf)) {
    return emptyProjection(
      chartTf,
      "UNSUPPORTED",
      "RESEARCH OVERLAY UNSUPPORTED",
      visibility
    );
  }
  const slice = input.chartSource.timeframes[chartTf];
  const tfSurface = findTfSurface(input.surface.timeframeSurfaces, chartTf);
  if (!slice || !tfSurface) {
    return emptyProjection(
      chartTf,
      "UNSUPPORTED",
      "RESEARCH OVERLAY UNSUPPORTED",
      visibility
    );
  }
  const htfId = normalizeTimeframeId(input.chartSource.htfTimeframeId);
  const htfSlice = input.chartSource.timeframes[htfId];
  const htfSurface = findTfSurface(input.surface.timeframeSurfaces, htfId);
  return buildActiveProjection(
    chartTf,
    visibility,
    slice,
    tfSurface,
    htfSurface,
    htfSlice
  );
}
function cullStructureLabelMarkersForViewport(markers, viewportTimeFrom, viewportTimeTo, maxExternalLabels = 80) {
  const structureKinds = /* @__PURE__ */ new Set(["HH", "HL", "LH", "LL"]);
  const spineKinds = /* @__PURE__ */ new Set(["SH", "SL", ...structureKinds]);
  const inViewport = markers.filter((m) => {
    if (m.category !== "STRUCTURE" || !spineKinds.has(m.kind)) {
      return true;
    }
    if (m.time < viewportTimeFrom || m.time > viewportTimeTo) {
      return m.kind === "SH" || m.kind === "SL";
    }
    return true;
  });
  const externalLabels = inViewport.filter(
    (m) => structureKinds.has(m.kind) && m.metadata.layer === "external"
  );
  if (externalLabels.length <= maxExternalLabels) {
    return inViewport;
  }
  const keep = new Set(
    externalLabels.slice(-maxExternalLabels).map((m) => m.id)
  );
  return inViewport.filter((m) => {
    if (!structureKinds.has(m.kind) || m.metadata.layer !== "external") {
      return true;
    }
    return keep.has(m.id);
  });
}
function prioritizePriceLinesNearPrice(lines, midPrice, maxLines) {
  if (lines.length <= maxLines) {
    return [...lines];
  }
  return [...lines].sort(
    (a, b) => Math.abs(a.price - midPrice) - Math.abs(b.price - midPrice)
  ).slice(0, maxLines);
}

// src/wave/market-structure/market-structure-scenario-interpretation-types.ts
var MARKET_STRUCTURE_SCENARIO_INTERPRETATION_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_SCENARIO_INTERPRETATION_RULE_ID = "MARKET_STRUCTURE_SCENARIO_INTERPRETATION_DESCRIPTIVE_V1";

// src/wave/market-structure/market-structure-scenario-interpretation.ts
var HTF_ID = "4H";
var LTF_ID = "1H";
function findSurface(ctx, tf) {
  return ctx.timeframeSurfaces.find((s) => s.timeframeId === tf) ?? null;
}
function countDirectionEvents(events, direction) {
  return events.filter((e) => e.direction === direction).length;
}
function hasBearishStructureTransition(surface) {
  const bos = countDirectionEvents(surface.structure.bosEvents, "DOWN");
  const choch = countDirectionEvents(surface.structure.chochEvents, "DOWN");
  return bos + choch > 0;
}
function hasBullishStructureTransition(surface) {
  const bos = countDirectionEvents(surface.structure.bosEvents, "UP");
  const choch = countDirectionEvents(surface.structure.chochEvents, "UP");
  return bos + choch > 0;
}
function buildInvalidationForBearishContinuation(htf) {
  if (!htf) {
    return {
      status: "NOT_ESTABLISHED",
      side: "NONE",
      referencePrice: null,
      pivotIndex: null,
      candidateCount: 0,
      descriptiveNote: "HTF surface unavailable for protected high reference."
    };
  }
  const highs = htf.protected.protectedHighs;
  if (highs.length === 0) {
    return {
      status: "NOT_ESTABLISHED",
      side: "PROTECTED_HIGH",
      referencePrice: null,
      pivotIndex: null,
      candidateCount: 0,
      descriptiveNote: "No protected high candidates at evaluation."
    };
  }
  if (highs.length > 1) {
    return {
      status: "AMBIGUOUS",
      side: "PROTECTED_HIGH",
      referencePrice: null,
      pivotIndex: null,
      candidateCount: highs.length,
      descriptiveNote: "Multiple protected high candidates; no single structural invalidation reference selected."
    };
  }
  const c = highs[0];
  return {
    status: "SINGLE_REFERENCE",
    side: "PROTECTED_HIGH",
    referencePrice: c.price,
    pivotIndex: c.pivotIndex,
    candidateCount: 1,
    descriptiveNote: "Descriptive structural reference from HTF protected high candidate at evaluation."
  };
}
function buildInvalidationForBullishContinuation(htf) {
  if (!htf) {
    return {
      status: "NOT_ESTABLISHED",
      side: "NONE",
      referencePrice: null,
      pivotIndex: null,
      candidateCount: 0,
      descriptiveNote: "HTF surface unavailable for protected low reference."
    };
  }
  const lows = htf.protected.protectedLows;
  if (lows.length === 0) {
    return {
      status: "NOT_ESTABLISHED",
      side: "PROTECTED_LOW",
      referencePrice: null,
      pivotIndex: null,
      candidateCount: 0,
      descriptiveNote: "No protected low candidates at evaluation."
    };
  }
  if (lows.length > 1) {
    return {
      status: "AMBIGUOUS",
      side: "PROTECTED_LOW",
      referencePrice: null,
      pivotIndex: null,
      candidateCount: lows.length,
      descriptiveNote: "Multiple protected low candidates; no single structural invalidation reference selected."
    };
  }
  const c = lows[0];
  return {
    status: "SINGLE_REFERENCE",
    side: "PROTECTED_LOW",
    referencePrice: c.price,
    pivotIndex: c.pivotIndex,
    candidateCount: 1,
    descriptiveNote: "Descriptive structural reference from HTF protected low candidate at evaluation."
  };
}
function buildLiquidityContext(ltf) {
  if (!ltf) {
    return {
      bslCandidateCount: 0,
      sslCandidateCount: 0,
      eqhObservationCount: 0,
      eqlObservationCount: 0,
      wickTouchCount: 0,
      sweepCount: 0,
      takenCount: 0,
      reclaimCount: 0,
      observedInteractionFamilies: [],
      descriptiveNote: "LTF surface unavailable."
    };
  }
  const adv = ltf.events.advancedEvents;
  const sweep = adv.filter((e) => e.eventType === "LIQUIDITY_SWEEP").length;
  const taken = adv.filter((e) => e.eventType === "LIQUIDITY_TAKEN").length;
  const reclaim = adv.filter((e) => e.eventType === "LIQUIDITY_RECLAIM").length;
  const touch = ltf.events.wickTouches.length;
  const observed = [];
  if (touch > 0) observed.push("LIQUIDITY_WICK_TOUCH");
  if (sweep > 0) observed.push("LIQUIDITY_SWEEP");
  if (taken > 0) observed.push("LIQUIDITY_TAKEN");
  if (reclaim > 0) observed.push("LIQUIDITY_RECLAIM");
  return {
    bslCandidateCount: ltf.liquidity.bslCandidates.length,
    sslCandidateCount: ltf.liquidity.sslCandidates.length,
    eqhObservationCount: ltf.liquidity.equalHighObservations.length,
    eqlObservationCount: ltf.liquidity.equalLowObservations.length,
    wickTouchCount: touch,
    sweepCount: sweep,
    takenCount: taken,
    reclaimCount: reclaim,
    observedInteractionFamilies: observed.sort((a, b) => a.localeCompare(b)),
    descriptiveNote: observed.length > 0 ? "Liquidity interaction events observed at LTF evaluation." : "Liquidity foundation present; no wick/sweep/taken/reclaim interaction counted at evaluation."
  };
}
function buildMtfReadModel(ctx) {
  const panel = ctx.mtfPanel;
  if (!panel) {
    return null;
  }
  return {
    structureAlignment: panel.structureAlignment?.state ?? null,
    liquiditySideAlignment: panel.liquidityAlignment?.sideAlignment ?? null,
    liquidityLifecycleAlignment: panel.liquidityAlignment?.lifecycleAlignment ?? null,
    eventOrderingRelationCount: panel.eventOrdering?.relationCount ?? 0,
    evaluationOrderingRelationCount: panel.eventOrdering?.evaluationRelationCount ?? 0,
    liquidityToStructureAssociationCount: panel.liquidityToStructureAssociations.length,
    structureToMssAssociationCount: panel.structureToMssAssociations.length,
    htfSourceTrack: panel.htfSourceTrack,
    evidenceTag: "DESCRIPTIVE_MTF_READ_MODEL_PASSTHROUGH"
  };
}
function baseEvidence(htf, ltf, mtf) {
  const ev = [];
  if (htf) {
    ev.push(`HTF_TREND_${htf.protected.trendContext}`);
    if (htf.protected.protectedHighs.length > 1) ev.push("HTF_MULTIPLE_PROTECTED_HIGH");
    if (htf.protected.protectedHighs.length === 1) ev.push("HTF_PROTECTED_HIGH_PRESENT");
    if (htf.protected.protectedLows.length > 1) ev.push("HTF_MULTIPLE_PROTECTED_LOW");
    if (htf.protected.protectedLows.length === 1) ev.push("HTF_PROTECTED_LOW_PRESENT");
  } else {
    ev.push("HTF_SURFACE_MISSING");
  }
  if (ltf) {
    ev.push(`LTF_TREND_${ltf.protected.trendContext}`);
    if (ltf.structure.bosEvents.length === 0) ev.push("LTF_NO_BOS");
    else ev.push("LTF_BOS_PRESENT");
    if (ltf.structure.chochEvents.length === 0) ev.push("LTF_NO_CHOCH");
    else ev.push("LTF_CHOCH_PRESENT");
    if (hasBearishStructureTransition(ltf)) ev.push("LTF_BEARISH_STRUCTURE_TRANSITION_OBSERVED");
    if (hasBullishStructureTransition(ltf)) ev.push("LTF_BULLISH_STRUCTURE_TRANSITION_OBSERVED");
    if (ltf.mss.events.length === 0) ev.push("LTF_NO_MSS");
    else ev.push("LTF_MSS_PRESENT");
  } else {
    ev.push("LTF_SURFACE_MISSING");
  }
  if (mtf?.structureAlignment) {
    ev.push(`MTF_STRUCTURE_ALIGNMENT_${mtf.structureAlignment}`);
  }
  return ev.sort((a, b) => a.localeCompare(b));
}
function continuationStatus(ltf, bearish) {
  if (!ltf) {
    return "UNRESOLVED";
  }
  const observed = bearish ? hasBearishStructureTransition(ltf) : hasBullishStructureTransition(ltf);
  return observed ? "ACTIVE_CONTEXT" : "WAITING_FOR_TRANSITION";
}
function reversalStatus(ltf, bullish) {
  if (!ltf) {
    return "UNRESOLVED";
  }
  const observed = bullish ? hasBullishStructureTransition(ltf) : hasBearishStructureTransition(ltf);
  return observed ? "ACTIVE_CONTEXT" : "WAITING_FOR_TRANSITION";
}
function buildScenario(type, status, htf, ltf, mtf, required, invalidation, extraEvidence = []) {
  const liquidity = buildLiquidityContext(ltf);
  const evidence = [.../* @__PURE__ */ new Set([...baseEvidence(htf, ltf, mtf), ...extraEvidence])].sort(
    (a, b) => a.localeCompare(b)
  );
  return {
    scenarioType: type,
    status,
    timeframeContext: {
      htfTimeframeId: HTF_ID,
      ltfTimeframeId: LTF_ID,
      htfTrendContext: htf?.protected.trendContext ?? null,
      ltfTrendContext: ltf?.protected.trendContext ?? null,
      fifteenMStatus: "NOT_ESTABLISHED"
    },
    observedEvidence: evidence,
    requiredTransitions: [...required],
    structuralInvalidation: invalidation,
    liquidityContext: liquidity,
    mtfContext: mtf,
    interpretation: "Descriptive scenario interpretation only. Observed structure and liquidity context at evaluation; not a trading signal, entry, exit, or prediction.",
    limitations: [
      "scenario_interpretation_descriptive_v1",
      "no_probability_no_score",
      "required_transition_not_equivalent_to_forecast"
    ]
  };
}
function primaryFamily(htfTrend) {
  if (htfTrend === "BEARISH") return "BEARISH_CONTINUATION";
  if (htfTrend === "BULLISH") return "BULLISH_CONTINUATION";
  if (htfTrend === "NEUTRAL") return "RANGE_OR_UNRESOLVED";
  return "UNRESOLVED";
}
function alternativeFamily(htfTrend) {
  if (htfTrend === "BEARISH") return "BULLISH_REVERSAL";
  if (htfTrend === "BULLISH") return "BEARISH_REVERSAL";
  return null;
}
function buildMarketStructureScenarioInterpretationContext(input) {
  const ctx = input.surface;
  const htf = findSurface(ctx, HTF_ID);
  const ltf = findSurface(ctx, LTF_ID);
  const mtf = buildMtfReadModel(ctx);
  const htfTrend = htf?.protected.trendContext ?? null;
  const evalTs = ctx.mtfPanel?.evaluationMetadata?.ltfEvaluationTimestamp ?? ltf?.researchMetadata.evaluationTimestamp ?? null;
  const unresolved = [];
  if (!htf) {
    unresolved.push({ code: "HTF_SURFACE_MISSING", message: "4H confluence surface not available." });
  }
  if (!ltf) {
    unresolved.push({ code: "LTF_SURFACE_MISSING", message: "1H confluence surface not available." });
  }
  if (!ctx.mtfPanel) {
    unresolved.push({
      code: "MTF_PANEL_MISSING",
      message: "MTF read-model panel unavailable; 9A\u20139E passthrough limited."
    });
  }
  const limitations = [
    "MSL-16 descriptive scenario interpretation",
    "canonical_MTF_4H_1H",
    "15M_NOT_ESTABLISHED",
    "native_HTF_production_not_established",
    "no_trading_signal",
    "no_prediction",
    ...ctx.limitations.filter((l) => l.includes("DERIVED") || l.includes("native"))
  ];
  const researchFlags = [
    "scenario_interpretation_research_only",
    "msl15_historical_descriptive_measurements_catalogued_separately",
    "no_msl15_weighting_in_scenario_selection"
  ];
  let primary = null;
  let alternative = null;
  const pFamily = primaryFamily(htfTrend);
  const aFamily = alternativeFamily(htfTrend);
  if (pFamily === "BEARISH_CONTINUATION") {
    primary = buildScenario(
      pFamily,
      continuationStatus(ltf, true),
      htf,
      ltf,
      mtf,
      ["LTF_BEARISH_STRUCTURE_TRANSITION"],
      buildInvalidationForBearishContinuation(htf)
    );
  } else if (pFamily === "BULLISH_CONTINUATION") {
    primary = buildScenario(
      pFamily,
      continuationStatus(ltf, false),
      htf,
      ltf,
      mtf,
      ["LTF_BULLISH_STRUCTURE_TRANSITION"],
      buildInvalidationForBullishContinuation(htf)
    );
  } else if (pFamily === "RANGE_OR_UNRESOLVED") {
    primary = buildScenario(
      pFamily,
      "UNRESOLVED",
      htf,
      ltf,
      mtf,
      ["NONE"],
      {
        status: "UNRESOLVED",
        side: "NONE",
        referencePrice: null,
        pivotIndex: null,
        candidateCount: 0,
        descriptiveNote: "HTF trend neutral or insufficient directional context."
      }
    );
  } else {
    primary = buildScenario(
      "UNRESOLVED",
      "UNRESOLVED",
      htf,
      ltf,
      mtf,
      ["NONE"],
      {
        status: "UNRESOLVED",
        side: "NONE",
        referencePrice: null,
        pivotIndex: null,
        candidateCount: 0,
        descriptiveNote: "Could not establish HTF trend context."
      }
    );
  }
  if (aFamily === "BULLISH_REVERSAL") {
    alternative = buildScenario(
      aFamily,
      reversalStatus(ltf, true),
      htf,
      ltf,
      mtf,
      ["LTF_BULLISH_STRUCTURE_TRANSITION"],
      buildInvalidationForBearishContinuation(htf),
      ltf && hasBullishStructureTransition(ltf) ? ["COUNTER_HTF_BEARISH_LTF_BULLISH_TRANSITION_OBSERVED"] : ["COUNTER_HTF_BEARISH_LTF_BULLISH_TRANSITION_NOT_OBSERVED"]
    );
  } else if (aFamily === "BEARISH_REVERSAL") {
    alternative = buildScenario(
      aFamily,
      reversalStatus(ltf, false),
      htf,
      ltf,
      mtf,
      ["LTF_BEARISH_STRUCTURE_TRANSITION"],
      buildInvalidationForBullishContinuation(htf),
      ltf && hasBearishStructureTransition(ltf) ? ["COUNTER_HTF_BULLISH_LTF_BEARISH_TRANSITION_OBSERVED"] : ["COUNTER_HTF_BULLISH_LTF_BEARISH_TRANSITION_NOT_OBSERVED"]
    );
  }
  const globalEvidence = baseEvidence(htf, ltf, mtf);
  return {
    schemaVersion: MARKET_STRUCTURE_SCENARIO_INTERPRETATION_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_SCENARIO_INTERPRETATION_RULE_ID,
    evaluationTimestamp: evalTs,
    htfTimeframeId: HTF_ID,
    ltfTimeframeId: LTF_ID,
    primaryScenario: primary,
    alternativeScenario: alternative,
    observedEvidence: globalEvidence,
    unresolved: unresolved.sort((a, b) => a.code.localeCompare(b.code)),
    limitations: [...new Set(limitations)].sort((a, b) => a.localeCompare(b)),
    researchFlags
  };
}

// src/wave/market-structure/market-structure-scenario-timeline-types.ts
var MARKET_STRUCTURE_SCENARIO_TIMELINE_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_SCENARIO_TIMELINE_RULE_ID = "MARKET_STRUCTURE_SCENARIO_TIMELINE_DESCRIPTIVE_V1";

// src/wave/market-structure/market-structure-scenario-timeline.ts
function sortedCopy(values) {
  return [...values].sort();
}
function liquidityFromPrimary(liq) {
  return {
    bslCandidateCount: liq.bslCandidateCount,
    sslCandidateCount: liq.sslCandidateCount,
    sweepCount: liq.sweepCount,
    takenCount: liq.takenCount,
    reclaimCount: liq.reclaimCount,
    observedInteractionFamilies: sortedCopy(liq.observedInteractionFamilies),
    descriptiveNote: liq.descriptiveNote
  };
}
function invKey(inv) {
  if (!inv) {
    return "null";
  }
  return [
    inv.status,
    inv.side,
    inv.referencePrice,
    inv.pivotIndex,
    inv.candidateCount
  ].join("|");
}
function liquidityKey(liq) {
  if (!liq) {
    return "null";
  }
  return [
    liq.bslCandidateCount,
    liq.sslCandidateCount,
    liq.sweepCount,
    liq.takenCount,
    liq.reclaimCount,
    sortedCopy(liq.observedInteractionFamilies).join(","),
    liq.descriptiveNote
  ].join("|");
}
function requiredKey(values) {
  return sortedCopy(values).join("");
}
function projectScenarioTimelineSnapshot(input) {
  const { interpretation, evaluationBarIndex } = input;
  const primary = interpretation.primaryScenario;
  const alternative = interpretation.alternativeScenario;
  return {
    schemaVersion: MARKET_STRUCTURE_SCENARIO_TIMELINE_SCHEMA_VERSION,
    evaluationBarIndex,
    evaluationTimestamp: interpretation.evaluationTimestamp,
    htfTimeframeId: interpretation.htfTimeframeId,
    ltfTimeframeId: interpretation.ltfTimeframeId,
    htfTrend: primary?.timeframeContext.htfTrendContext ?? null,
    ltfTrend: primary?.timeframeContext.ltfTrendContext ?? null,
    primaryFamily: primary?.scenarioType ?? null,
    primaryStatus: primary?.status ?? null,
    alternativeFamily: alternative?.scenarioType ?? null,
    alternativeStatus: alternative?.status ?? null,
    globalObservedEvidence: sortedCopy(interpretation.observedEvidence),
    primaryObservedEvidence: sortedCopy(primary?.observedEvidence ?? []),
    alternativeObservedEvidence: sortedCopy(alternative?.observedEvidence ?? []),
    requiredTransitions: [...primary?.requiredTransitions ?? []],
    structuralInvalidation: primary?.structuralInvalidation ?? null,
    liquidityContext: primary ? liquidityFromPrimary(primary.liquidityContext) : null,
    mtfStructureAlignment: primary?.mtfContext?.structureAlignment ?? null,
    mtfLiquiditySideAlignment: primary?.mtfContext?.liquiditySideAlignment ?? null,
    mtfLiquidityLifecycleAlignment: primary?.mtfContext?.liquidityLifecycleAlignment ?? null,
    unresolved: [...interpretation.unresolved].sort((a, b) => {
      if (a.code !== b.code) {
        return a.code.localeCompare(b.code);
      }
      return a.message.localeCompare(b.message);
    })
  };
}
function evidenceDelta(before, after) {
  const b = new Set(before);
  const a = new Set(after);
  return {
    added: [...a].filter((c) => !b.has(c)).sort(),
    removed: [...b].filter((c) => !a.has(c)).sort()
  };
}
function unresolvedCodeDelta(before, after) {
  const b = new Set(before.map((u) => u.code));
  const a = new Set(after.map((u) => u.code));
  return {
    added: [...a].filter((c) => !b.has(c)).sort(),
    removed: [...b].filter((c) => !a.has(c)).sort()
  };
}
function formatTrend(value) {
  return value ?? "UNRESOLVED";
}
function buildWhatChangedLines(codes, prev, next, evidenceAdded, evidenceRemoved) {
  const lines = [];
  if (codes.includes("INITIAL_SNAPSHOT")) {
    lines.push("Initial scenario timeline snapshot at this evaluation.");
    return lines;
  }
  if (!prev) {
    return lines;
  }
  if (codes.includes("HTF_TREND_CHANGED")) {
    lines.push(`HTF trend: ${formatTrend(prev.htfTrend)} \u2192 ${formatTrend(next.htfTrend)}.`);
  }
  if (codes.includes("LTF_TREND_CHANGED")) {
    lines.push(`LTF trend: ${formatTrend(prev.ltfTrend)} \u2192 ${formatTrend(next.ltfTrend)}.`);
  }
  if (codes.includes("PRIMARY_CHANGED")) {
    lines.push(
      `Primary family: ${prev.primaryFamily ?? "\u2014"} \u2192 ${next.primaryFamily ?? "\u2014"}.`
    );
  }
  if (codes.includes("PRIMARY_STATUS_CHANGED")) {
    lines.push(
      `Primary status: ${prev.primaryStatus ?? "\u2014"} \u2192 ${next.primaryStatus ?? "\u2014"}.`
    );
  }
  if (codes.includes("ALTERNATIVE_ADDED")) {
    lines.push(`Alternative scenario appeared (${next.alternativeFamily ?? "\u2014"}).`);
  }
  if (codes.includes("ALTERNATIVE_REMOVED")) {
    lines.push("Alternative scenario no longer present.");
  }
  if (codes.includes("ALTERNATIVE_CHANGED")) {
    lines.push(
      `Alternative family: ${prev.alternativeFamily ?? "\u2014"} \u2192 ${next.alternativeFamily ?? "\u2014"}.`
    );
  }
  if (codes.includes("ALTERNATIVE_STATUS_CHANGED")) {
    lines.push(
      `Alternative status: ${prev.alternativeStatus ?? "\u2014"} \u2192 ${next.alternativeStatus ?? "\u2014"}.`
    );
  }
  if (codes.includes("REQUIRED_TRANSITION_CHANGED")) {
    lines.push(
      `Required transition list changed (${requiredKey(prev.requiredTransitions)} \u2192 ${requiredKey(next.requiredTransitions)}).`
    );
  }
  if (codes.includes("INVALIDATION_CHANGED")) {
    lines.push("Structural invalidation reference changed (descriptive reference only).");
  }
  if (codes.includes("MTF_ALIGNMENT_CHANGED")) {
    lines.push("MTF alignment passthrough changed.");
  }
  if (codes.includes("LIQUIDITY_CONTEXT_CHANGED")) {
    lines.push("Liquidity context counts or observed interaction families changed.");
  }
  if (codes.includes("UNRESOLVED_CHANGED")) {
    lines.push("Unresolved items changed.");
  }
  if (evidenceAdded.length) {
    lines.push(`Evidence added: ${evidenceAdded.join(", ")}.`);
  }
  if (evidenceRemoved.length) {
    lines.push(`Evidence removed: ${evidenceRemoved.join(", ")}.`);
  }
  return lines;
}
function buildWhyChangedLines(codes, prev, next) {
  if (codes.includes("INITIAL_SNAPSHOT") || !prev) {
    return [
      "Descriptive snapshot at evaluation; no prior snapshot in this timeline window."
    ];
  }
  const lines = [];
  if (codes.includes("PRIMARY_CHANGED")) {
    if (codes.includes("HTF_TREND_CHANGED")) {
      lines.push(
        `Primary scenario changed from ${prev.primaryFamily ?? "\u2014"} to ${next.primaryFamily ?? "\u2014"} because HTF trend changed from ${formatTrend(prev.htfTrend)} to ${formatTrend(next.htfTrend)}.`
      );
    } else if (codes.includes("LTF_TREND_CHANGED")) {
      lines.push(
        `Primary scenario changed from ${prev.primaryFamily ?? "\u2014"} to ${next.primaryFamily ?? "\u2014"} with LTF trend change from ${formatTrend(prev.ltfTrend)} to ${formatTrend(next.ltfTrend)} (field observation only).`
      );
    } else {
      lines.push(
        `Primary scenario family changed from ${prev.primaryFamily ?? "\u2014"} to ${next.primaryFamily ?? "\u2014"} based on observed MSL-16 scenario fields.`
      );
    }
  } else if (next.primaryFamily === prev.primaryFamily && (codes.includes("EVIDENCE_ADDED") || codes.includes("EVIDENCE_REMOVED"))) {
    lines.push(
      `Primary scenario remains ${next.primaryFamily ?? "\u2014"}; observed evidence changed.`
    );
  }
  if (codes.includes("PRIMARY_STATUS_CHANGED") && !codes.includes("PRIMARY_CHANGED")) {
    lines.push(
      `Primary status changed from ${prev.primaryStatus ?? "\u2014"} to ${next.primaryStatus ?? "\u2014"} based on LTF structure transition fields in MSL-16.`
    );
  }
  if (codes.includes("ALTERNATIVE_ADDED")) {
    lines.push(
      `Alternative scenario is present because HTF trend context supports an alternative family (${next.alternativeFamily ?? "\u2014"}).`
    );
  }
  if (codes.includes("ALTERNATIVE_REMOVED")) {
    lines.push(
      "Alternative scenario is absent because MSL-16 alternative read-model is null at this evaluation."
    );
  }
  if (codes.includes("ALTERNATIVE_CHANGED")) {
    lines.push(
      `Alternative scenario family changed from ${prev.alternativeFamily ?? "\u2014"} to ${next.alternativeFamily ?? "\u2014"} (descriptive field change).`
    );
  }
  if (codes.includes("REQUIRED_TRANSITION_CHANGED")) {
    lines.push(
      "Required transition list reflects MSL-16 continuation/reversal rules at this evaluation."
    );
  }
  if (codes.includes("INVALIDATION_CHANGED")) {
    lines.push(
      "Structural invalidation reference updated from HTF protected level candidates (not a trade stop). "
    );
  }
  if (codes.includes("MTF_ALIGNMENT_CHANGED")) {
    lines.push("MTF alignment passthrough fields changed; not recomputed in timeline layer.");
  }
  if (codes.includes("LIQUIDITY_CONTEXT_CHANGED")) {
    lines.push("Liquidity context is descriptive observation from MSL-16 liquidityContext.");
  }
  if (codes.includes("UNRESOLVED_CHANGED")) {
    lines.push("Unresolved list changed from MSL-16 surface/scenario unresolved items.");
  }
  if (lines.length === 0 && codes.length === 0) {
    lines.push("No semantic field changes detected between consecutive snapshots.");
  }
  return lines;
}
function diffScenarioTimelineSnapshots(previous, next) {
  if (!previous) {
    return {
      fromEvaluationBarIndex: null,
      toEvaluationBarIndex: next.evaluationBarIndex,
      changeCodes: ["INITIAL_SNAPSHOT"],
      evidenceAdded: [],
      evidenceRemoved: [],
      unresolvedAdded: [],
      unresolvedRemoved: [],
      whatChangedLines: buildWhatChangedLines(["INITIAL_SNAPSHOT"], null, next, [], []),
      whyChangedLines: buildWhyChangedLines(["INITIAL_SNAPSHOT"], null, next)
    };
  }
  const codes = [];
  const primaryEvidence = evidenceDelta(previous.primaryObservedEvidence, next.primaryObservedEvidence);
  const globalEvidence = evidenceDelta(previous.globalObservedEvidence, next.globalObservedEvidence);
  const evidenceAdded = sortedCopy([
    .../* @__PURE__ */ new Set([...primaryEvidence.added, ...globalEvidence.added])
  ]);
  const evidenceRemoved = sortedCopy([
    .../* @__PURE__ */ new Set([...primaryEvidence.removed, ...globalEvidence.removed])
  ]);
  const unresolvedDelta = unresolvedCodeDelta(previous.unresolved, next.unresolved);
  if (previous.htfTrend !== next.htfTrend) {
    codes.push("HTF_TREND_CHANGED");
  }
  if (previous.ltfTrend !== next.ltfTrend) {
    codes.push("LTF_TREND_CHANGED");
  }
  if (previous.primaryFamily !== next.primaryFamily) {
    codes.push("PRIMARY_CHANGED");
  } else if (previous.primaryStatus !== next.primaryStatus) {
    codes.push("PRIMARY_STATUS_CHANGED");
  }
  if (!previous.alternativeFamily && next.alternativeFamily) {
    codes.push("ALTERNATIVE_ADDED");
  } else if (previous.alternativeFamily && !next.alternativeFamily) {
    codes.push("ALTERNATIVE_REMOVED");
  } else if (previous.alternativeFamily !== next.alternativeFamily) {
    codes.push("ALTERNATIVE_CHANGED");
  } else if (previous.alternativeStatus !== next.alternativeStatus) {
    codes.push("ALTERNATIVE_STATUS_CHANGED");
  }
  if (requiredKey(previous.requiredTransitions) !== requiredKey(next.requiredTransitions)) {
    codes.push("REQUIRED_TRANSITION_CHANGED");
  }
  if (invKey(previous.structuralInvalidation) !== invKey(next.structuralInvalidation)) {
    codes.push("INVALIDATION_CHANGED");
  }
  if (previous.mtfStructureAlignment !== next.mtfStructureAlignment || previous.mtfLiquiditySideAlignment !== next.mtfLiquiditySideAlignment || previous.mtfLiquidityLifecycleAlignment !== next.mtfLiquidityLifecycleAlignment) {
    codes.push("MTF_ALIGNMENT_CHANGED");
  }
  if (liquidityKey(previous.liquidityContext) !== liquidityKey(next.liquidityContext)) {
    codes.push("LIQUIDITY_CONTEXT_CHANGED");
  }
  if (evidenceAdded.length) {
    codes.push("EVIDENCE_ADDED");
  }
  if (evidenceRemoved.length) {
    codes.push("EVIDENCE_REMOVED");
  }
  if (unresolvedDelta.added.length || unresolvedDelta.removed.length || previous.unresolved.length !== next.unresolved.length) {
    codes.push("UNRESOLVED_CHANGED");
  }
  const uniqueCodes = [...new Set(codes)];
  return {
    fromEvaluationBarIndex: previous.evaluationBarIndex,
    toEvaluationBarIndex: next.evaluationBarIndex,
    changeCodes: uniqueCodes,
    evidenceAdded,
    evidenceRemoved,
    unresolvedAdded: unresolvedDelta.added,
    unresolvedRemoved: unresolvedDelta.removed,
    whatChangedLines: buildWhatChangedLines(
      uniqueCodes,
      previous,
      next,
      evidenceAdded,
      evidenceRemoved
    ),
    whyChangedLines: buildWhyChangedLines(uniqueCodes, previous, next)
  };
}
function assertSnapshotsSorted(snapshots) {
  for (let i = 1; i < snapshots.length; i++) {
    const a = snapshots[i - 1];
    const b = snapshots[i];
    if (a.evaluationBarIndex > b.evaluationBarIndex) {
      throw new Error("scenario timeline snapshots must be sorted by evaluationBarIndex ascending");
    }
    if (a.evaluationBarIndex === b.evaluationBarIndex && (a.evaluationTimestamp ?? 0) > (b.evaluationTimestamp ?? 0)) {
      throw new Error("scenario timeline snapshots with same E must be sorted by timestamp ascending");
    }
  }
}
function buildScenarioTimelineReadModel(input) {
  const snapshots = [...input.snapshots];
  if (snapshots.length === 0) {
    return {
      schemaVersion: MARKET_STRUCTURE_SCENARIO_TIMELINE_SCHEMA_VERSION,
      ruleId: MARKET_STRUCTURE_SCENARIO_TIMELINE_RULE_ID,
      entries: [],
      current: null,
      previous: null,
      limitations: [
        "Descriptive scenario timeline only; not a trade signal or setup detector.",
        "INVALIDATED scenario status is not emitted by MSL-16 today."
      ],
      researchFlags: ["scenario_timeline_v1", "no_trade_signal", "no_setup", "manual_review_only"]
    };
  }
  assertSnapshotsSorted(snapshots);
  const entries = snapshots.map((snapshot, index) => {
    const prev = index > 0 ? snapshots[index - 1] : null;
    const diffFromPrevious = diffScenarioTimelineSnapshots(prev, snapshot);
    if (index > 0 && diffFromPrevious.changeCodes.length === 0) {
      return {
        snapshot,
        diffFromPrevious: {
          ...diffFromPrevious,
          whatChangedLines: ["No semantic field changes detected between consecutive snapshots."],
          whyChangedLines: ["Observed MSL-16 fields unchanged at consecutive evaluations."]
        }
      };
    }
    return { snapshot, diffFromPrevious };
  });
  const current = snapshots[snapshots.length - 1];
  const previous = snapshots.length > 1 ? snapshots[snapshots.length - 2] : null;
  return {
    schemaVersion: MARKET_STRUCTURE_SCENARIO_TIMELINE_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_SCENARIO_TIMELINE_RULE_ID,
    entries,
    current,
    previous,
    limitations: [
      "Descriptive scenario timeline only; not a trade signal or setup detector.",
      "Explanations cite MSL-16 field changes only; not causal market forecasts.",
      "INVALIDATED scenario status is not emitted by MSL-16 today."
    ],
    researchFlags: ["scenario_timeline_v1", "no_trade_signal", "no_setup", "manual_review_only"]
  };
}

// src/browser/market-structure-ui-scenario-timeline.ts
var TIMELINE_DISCLAIMER = "RESEARCH ONLY \xB7 No trading signal \xB7 No prediction \xB7 No entry/exit \xB7 Descriptive scenario timeline at evaluation.";
function formatUtcTimestamp(ms) {
  if (ms == null || !Number.isFinite(ms)) {
    return null;
  }
  return new Date(ms).toISOString().replace("T", " ").replace(".000Z", " UTC");
}
function label(value) {
  return value ? value.replace(/_/g, " ") : "\u2014";
}
function formatSnapshotView(snapshot) {
  const ts = formatUtcTimestamp(snapshot.evaluationTimestamp) ?? "\u2014";
  const inv = snapshot.structuralInvalidation;
  const liq = snapshot.liquidityContext;
  const liqParts = [];
  if (liq) {
    if (liq.bslCandidateCount) {
      liqParts.push(`BSL ${liq.bslCandidateCount}`);
    }
    if (liq.sslCandidateCount) {
      liqParts.push(`SSL ${liq.sslCandidateCount}`);
    }
    if (liq.sweepCount) {
      liqParts.push(`sweep ${liq.sweepCount}`);
    }
    if (liq.takenCount) {
      liqParts.push(`taken ${liq.takenCount}`);
    }
    if (liq.reclaimCount) {
      liqParts.push(`reclaim ${liq.reclaimCount}`);
    }
  }
  return {
    evaluationHeader: `E=${snapshot.evaluationBarIndex} \xB7 ${ts}`,
    htfTrend: `${snapshot.htfTimeframeId} ${snapshot.htfTrend ?? "\u2014"}`,
    ltfTrend: `${snapshot.ltfTimeframeId} ${snapshot.ltfTrend ?? "\u2014"}`,
    primaryLine: `${label(snapshot.primaryFamily)} \xB7 ${label(snapshot.primaryStatus)}`,
    alternativeLine: snapshot.alternativeFamily ? `${label(snapshot.alternativeFamily)} \xB7 ${label(snapshot.alternativeStatus)}` : "\u2014",
    requiredTransitions: snapshot.requiredTransitions.map((t) => t.replace(/_/g, " ")),
    invalidationSummary: inv ? label(inv.status) : "\u2014",
    invalidationNote: inv?.descriptiveNote ?? "\u2014",
    liquiditySummary: liqParts.length ? liqParts.join(" \xB7 ") : "\u2014",
    mtfAlignmentSummary: [
      snapshot.mtfStructureAlignment ?? "\u2014",
      snapshot.mtfLiquiditySideAlignment ?? "\u2014",
      snapshot.mtfLiquidityLifecycleAlignment ?? "\u2014"
    ].join(" / "),
    unresolvedItems: snapshot.unresolved.map((u) => `${u.code}: ${u.message}`)
  };
}
function renderEntryHeader(snapshot) {
  const ts = formatUtcTimestamp(snapshot.evaluationTimestamp) ?? "\u2014";
  return `[E=${snapshot.evaluationBarIndex} | ${ts}]`;
}
function presentScenarioTimelinePanel(model) {
  if (!model.current) {
    return {
      availability: "EMPTY",
      disclaimer: TIMELINE_DISCLAIMER,
      researchBanner: "SCENARIO TIMELINE \xB7 MANUAL REVIEW",
      current: null,
      previous: null,
      changeCodes: [],
      whatChanged: [],
      whyChanged: [],
      evidenceAdded: [],
      evidenceRemoved: [],
      recentEntries: [],
      descriptiveObservationNote: "Timeline populates as you refresh live data at new closed-bar evaluations (session memory only)."
    };
  }
  const current = formatSnapshotView(model.current);
  const previous = model.previous ? formatSnapshotView(model.previous) : null;
  const lastEntry = model.entries[model.entries.length - 1];
  const diff = lastEntry?.diffFromPrevious;
  const recentEntries = model.entries.slice(-6).reverse().map((entry) => {
    const codes = entry.diffFromPrevious?.changeCodes ?? [];
    const summary = codes.length === 0 ? "No semantic change from previous snapshot." : (entry.diffFromPrevious?.whatChangedLines ?? []).join(" ");
    return {
      evaluationHeader: renderEntryHeader(entry.snapshot),
      changeCodes: [...codes],
      changeSummary: summary || "\u2014"
    };
  });
  return {
    availability: model.entries.length <= 1 ? "SINGLE" : "MULTI",
    disclaimer: TIMELINE_DISCLAIMER,
    researchBanner: "SCENARIO TIMELINE \xB7 MANUAL REVIEW",
    current,
    previous,
    changeCodes: [...diff?.changeCodes ?? []],
    whatChanged: [...diff?.whatChangedLines ?? []],
    whyChanged: [...diff?.whyChangedLines ?? []],
    evidenceAdded: [...diff?.evidenceAdded ?? []],
    evidenceRemoved: [...diff?.evidenceRemoved ?? []],
    recentEntries,
    descriptiveObservationNote: "All lines are descriptive observations from MSL-16 fields at evaluation; not trade instructions."
  };
}

// src/wave/market-structure/market-structure-market-location-types.ts
var MARKET_STRUCTURE_MARKET_LOCATION_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_MARKET_LOCATION_RULE_ID = "MARKET_STRUCTURE_MARKET_LOCATION_DESCRIPTIVE_V1";

// src/wave/market-structure/market-structure-market-location.ts
function findTfSurface2(surface, timeframeId) {
  const want = normalizeTimeframeId(timeframeId);
  return surface.timeframeSurfaces.find((s) => normalizeTimeframeId(s.timeframeId) === want);
}
function protectedStatus(count) {
  if (count === 0) {
    return "NOT_ESTABLISHED";
  }
  if (count === 1) {
    return "SINGLE_REFERENCE";
  }
  return "AMBIGUOUS";
}
function mapProtectedCandidateStatus(status) {
  if (status === "ACTIVE") {
    return "ACTIVE";
  }
  if (status === "CANDIDATE") {
    return "CANDIDATE";
  }
  return "UNRESOLVED";
}
function protectedLevelRows(timeframeId, highs, lows) {
  const rows = [];
  for (const h of highs) {
    rows.push({
      kind: "PROTECTED_HIGH",
      timeframeId,
      price: h.price,
      pivotIndex: h.pivotIndex,
      source: "MSL-9F_PROTECTED",
      status: mapProtectedCandidateStatus(h.statusAtE),
      candidateCount: highs.length,
      structureLabel: h.structureLabelAtSelection && h.structureLabelAtSelection !== "UNKNOWN" ? h.structureLabelAtSelection : null,
      descriptiveNote: "Protected high candidate from MSL-9F (not a trade target)."
    });
  }
  for (const l of lows) {
    rows.push({
      kind: "PROTECTED_LOW",
      timeframeId,
      price: l.price,
      pivotIndex: l.pivotIndex,
      source: "MSL-9F_PROTECTED",
      status: mapProtectedCandidateStatus(l.statusAtE),
      candidateCount: lows.length,
      structureLabel: l.structureLabelAtSelection && l.structureLabelAtSelection !== "UNKNOWN" ? l.structureLabelAtSelection : null,
      descriptiveNote: "Protected low candidate from MSL-9F (not a trade stop)."
    });
  }
  return rows.sort((a, b) => {
    if (a.kind !== b.kind) {
      return a.kind.localeCompare(b.kind);
    }
    return (a.pivotIndex ?? 0) - (b.pivotIndex ?? 0);
  });
}
function latestSpinePoint(slice, swingType, evaluationBarIndex) {
  if (!slice) {
    return null;
  }
  let best = null;
  for (const p of slice.externalSpine) {
    if (p.swingType !== swingType) {
      continue;
    }
    if (p.confirmationBarIndex > evaluationBarIndex) {
      continue;
    }
    if (!best || p.pivotIndex > best.pivotIndex) {
      best = p;
    }
  }
  if (!best) {
    return null;
  }
  return {
    kind: swingType === "HIGH" ? "CONFIRMED_SH" : "CONFIRMED_SL",
    timeframeId: slice.timeframeId,
    price: best.price,
    pivotIndex: best.pivotIndex,
    source: "MSL-9F_CHART_SPINE",
    status: "SINGLE_REFERENCE",
    candidateCount: 1,
    structureLabel: best.structureLabel !== "UNKNOWN" ? best.structureLabel : null,
    descriptiveNote: "Latest confirmed external spine swing at or before evaluation."
  };
}
function classifyPriceInRange(price, lowBound, highBound) {
  const rangeLow = Math.min(lowBound, highBound);
  const rangeHigh = Math.max(lowBound, highBound);
  if (price > rangeHigh) {
    return "ABOVE_STRUCTURE_RANGE";
  }
  if (price < rangeLow) {
    return "BELOW_STRUCTURE_RANGE";
  }
  if (Math.abs(price - rangeLow) < 1e-12 || Math.abs(price - rangeHigh) < 1e-12) {
    return "BETWEEN_CONFIRMED_SWINGS";
  }
  const mid = (rangeLow + rangeHigh) / 2;
  const span = rangeHigh - rangeLow;
  if (span > 0 && Math.abs(price - mid) <= span * 1e-12) {
    return "MIDDLE_STRUCTURE_REGION";
  }
  if (price >= mid) {
    return "UPPER_STRUCTURE_REGION";
  }
  return "LOWER_STRUCTURE_REGION";
}
function classifyLocation(price, latestSh, latestSl, protectedHighStatus, protectedLowStatus, protectedHighs, protectedLows) {
  if (protectedHighStatus === "AMBIGUOUS" || protectedLowStatus === "AMBIGUOUS") {
    return {
      classification: "NO_ESTABLISHED_LOCATION",
      note: "Protected level ambiguity; no single reference band for location classification."
    };
  }
  if (latestSh?.price != null && latestSl?.price != null) {
    const c = classifyPriceInRange(price, latestSl.price, latestSh.price);
    return {
      classification: c,
      note: `Classification uses latest confirmed external SH (${latestSh.price}) and SL (${latestSl.price}) at evaluation.`
    };
  }
  if (protectedHighStatus === "SINGLE_REFERENCE" && protectedLowStatus === "SINGLE_REFERENCE" && protectedHighs[0] && protectedLows[0]) {
    const c = classifyPriceInRange(price, protectedLows[0].price, protectedHighs[0].price);
    return {
      classification: c,
      note: "Classification uses single protected high/low references (spine unavailable)."
    };
  }
  return {
    classification: "NO_ESTABLISHED_LOCATION",
    note: "Insufficient confirmed swing or single protected references at evaluation."
  };
}
function buildLeg(tfSurface, chartSlice, evaluationPrice) {
  if (!tfSurface) {
    return null;
  }
  const E = tfSurface.researchMetadata.evaluationBarIndex;
  const highs = tfSurface.protected.protectedHighs;
  const lows = tfSurface.protected.protectedLows;
  const phStatus = protectedStatus(highs.length);
  const plStatus = protectedStatus(lows.length);
  const latestSh = latestSpinePoint(chartSlice, "HIGH", E);
  const latestSl = latestSpinePoint(chartSlice, "LOW", E);
  const { classification, note } = classifyLocation(
    evaluationPrice,
    latestSh,
    latestSl,
    phStatus,
    plStatus,
    highs,
    lows
  );
  const unresolvedNotes = [];
  for (const u of tfSurface.protected.unresolved) {
    unresolvedNotes.push(`${u.code}: ${u.message}`);
  }
  return {
    timeframeId: tfSurface.timeframeId,
    trendContext: tfSurface.protected.trendContext,
    classification,
    classificationNote: note,
    referenceLevels: [
      ...protectedLevelRows(tfSurface.timeframeId, highs, lows),
      ...latestSh ? [latestSh] : [],
      ...latestSl ? [latestSl] : []
    ],
    protectedHighStatus: phStatus,
    protectedLowStatus: plStatus,
    protectedHighCandidateCount: highs.length,
    protectedLowCandidateCount: lows.length,
    latestConfirmedSh: latestSh,
    latestConfirmedSl: latestSl,
    unresolvedNotes
  };
}
function coarseBucket(c) {
  return c;
}
function compareLocations(htf, ltf) {
  if (!htf || !ltf) {
    return {
      relationship: "UNRESOLVED",
      note: "HTF or LTF leg missing; comparison not established."
    };
  }
  if (htf.classification === "NO_ESTABLISHED_LOCATION" || ltf.classification === "NO_ESTABLISHED_LOCATION") {
    return {
      relationship: "UNRESOLVED",
      note: "One or both legs lack established location classification."
    };
  }
  const same = coarseBucket(htf.classification) === coarseBucket(ltf.classification);
  return {
    relationship: same ? "ALIGNED" : "DIFFERENT",
    note: same ? "HTF and LTF location classifications match at this evaluation." : "HTF and LTF location classifications differ at this evaluation (descriptive only)."
  };
}
function chartSliceForTf(source, timeframeId) {
  if (!source) {
    return void 0;
  }
  const want = normalizeTimeframeId(timeframeId);
  for (const [key, slice] of Object.entries(source.timeframes)) {
    if (normalizeTimeframeId(key) === want) {
      return slice;
    }
  }
  return void 0;
}
function buildMarketStructureMarketLocationContext(input) {
  const { scenarioInterpretation, structureSurface, evaluationPrice, chartOverlaySource } = input;
  if (!Number.isFinite(evaluationPrice)) {
    throw new Error("market location requires finite evaluationPrice");
  }
  const htfId = scenarioInterpretation.htfTimeframeId;
  const ltfId = scenarioInterpretation.ltfTimeframeId;
  const ltfSurface = findTfSurface2(structureSurface, ltfId);
  const htfSurface = findTfSurface2(structureSurface, htfId);
  const E = ltfSurface?.researchMetadata.evaluationBarIndex ?? 0;
  const ts = scenarioInterpretation.evaluationTimestamp ?? ltfSurface?.researchMetadata.evaluationTimestamp ?? null;
  const htfLeg = buildLeg(htfSurface, chartSliceForTf(chartOverlaySource, htfId), evaluationPrice);
  const ltfLeg = buildLeg(ltfSurface, chartSliceForTf(chartOverlaySource, ltfId), evaluationPrice);
  const cmp = compareLocations(htfLeg, ltfLeg);
  const primary = scenarioInterpretation.primaryScenario;
  const alternative = scenarioInterpretation.alternativeScenario;
  const liq = primary?.liquidityContext;
  return {
    schemaVersion: MARKET_STRUCTURE_MARKET_LOCATION_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_MARKET_LOCATION_RULE_ID,
    evaluationBarIndex: E,
    evaluationTimestamp: ts,
    evaluationPrice,
    htfTimeframeId: htfId,
    ltfTimeframeId: ltfId,
    scenario: {
      primaryFamily: primary?.scenarioType ?? null,
      primaryStatus: primary?.status ?? null,
      alternativeFamily: alternative?.scenarioType ?? null,
      alternativeStatus: alternative?.status ?? null,
      descriptiveNote: "Scenario summary passthrough from MSL-16; not a trade recommendation."
    },
    htfLeg,
    ltfLeg,
    locationComparison: cmp.relationship,
    locationComparisonNote: cmp.note,
    liquidityContext: liq ? {
      bslCandidateCount: liq.bslCandidateCount,
      sslCandidateCount: liq.sslCandidateCount,
      eqhObservationCount: liq.eqhObservationCount,
      eqlObservationCount: liq.eqlObservationCount,
      sweepCount: liq.sweepCount,
      takenCount: liq.takenCount,
      reclaimCount: liq.reclaimCount,
      observedInteractionFamilies: [...liq.observedInteractionFamilies].sort(),
      descriptiveNote: liq.descriptiveNote
    } : null,
    limitations: [
      "Descriptive market location only; not entry/exit/stop/target guidance.",
      "No proximity thresholds; NEAR_* labels are not used in MSL-18 v1.",
      "Location vs trend may diverge; descriptive observation only."
    ],
    researchFlags: ["market_location_v1", "no_trade_signal", "manual_review_only"],
    unresolved: [...scenarioInterpretation.unresolved]
  };
}

// src/browser/market-structure-ui-market-location.ts
var DISCLAIMER = "RESEARCH ONLY \xB7 Descriptive market structure context \xB7 No trading signal \xB7 No prediction \xB7 No entry/exit.";
function fmtPrice(n) {
  if (n == null || !Number.isFinite(n)) {
    return "\u2014";
  }
  return n.toLocaleString(void 0, { minimumFractionDigits: 2, maximumFractionDigits: 8 });
}
function label2(s) {
  return s ? s.replace(/_/g, " ") : "\u2014";
}
function legView(leg) {
  const referenceRows = leg.referenceLevels.map((r) => ({
    label: `${r.kind.replace(/_/g, " ")} (${r.source.replace("MSL-9F_", "")})`,
    price: fmtPrice(r.price),
    status: r.status.replace(/_/g, " "),
    note: r.descriptiveNote
  }));
  const ph = leg.protectedHighStatus === "AMBIGUOUS" ? `AMBIGUOUS \xB7 ${leg.protectedHighCandidateCount} candidates` : leg.protectedHighStatus.replace(/_/g, " ");
  const pl = leg.protectedLowStatus === "AMBIGUOUS" ? `AMBIGUOUS \xB7 ${leg.protectedLowCandidateCount} candidates` : leg.protectedLowStatus.replace(/_/g, " ");
  return {
    timeframeLabel: leg.timeframeId,
    trend: label2(leg.trendContext),
    classification: label2(leg.classification),
    classificationNote: leg.classificationNote,
    referenceRows,
    protectedHighSummary: ph,
    protectedLowSummary: pl
  };
}
function presentMarketLocationPanel(ctx) {
  if (!ctx) {
    return {
      disclaimer: DISCLAIMER,
      researchBanner: "MARKET LOCATION",
      evaluationPrice: "\u2014",
      evaluationHeader: "\u2014",
      scenarioPrimary: "\u2014",
      scenarioAlternative: "\u2014",
      htf: null,
      ltf: null,
      locationComparison: "UNRESOLVED",
      locationComparisonNote: "Location unavailable.",
      liquiditySummary: "\u2014",
      liquidityInteractions: "\u2014",
      descriptiveNote: "Market location requires evaluation price and structure surface."
    };
  }
  const liq = ctx.liquidityContext;
  const liqParts = [];
  if (liq) {
    liqParts.push(`BSL ${liq.bslCandidateCount}`, `SSL ${liq.sslCandidateCount}`);
    if (liq.eqhObservationCount) {
      liqParts.push(`EQH ${liq.eqhObservationCount}`);
    }
    if (liq.eqlObservationCount) {
      liqParts.push(`EQL ${liq.eqlObservationCount}`);
    }
  }
  return {
    disclaimer: DISCLAIMER,
    researchBanner: "MARKET LOCATION",
    evaluationPrice: fmtPrice(ctx.evaluationPrice),
    evaluationHeader: `E=${ctx.evaluationBarIndex}`,
    scenarioPrimary: `${label2(ctx.scenario.primaryFamily)} \xB7 ${label2(ctx.scenario.primaryStatus)}`,
    scenarioAlternative: ctx.scenario.alternativeFamily ? `${label2(ctx.scenario.alternativeFamily)} \xB7 ${label2(ctx.scenario.alternativeStatus)}` : "\u2014",
    htf: ctx.htfLeg ? legView(ctx.htfLeg) : null,
    ltf: ctx.ltfLeg ? legView(ctx.ltfLeg) : null,
    locationComparison: ctx.locationComparison,
    locationComparisonNote: ctx.locationComparisonNote,
    liquiditySummary: liqParts.length ? liqParts.join(" \xB7 ") : "\u2014",
    liquidityInteractions: liq?.observedInteractionFamilies.length ? liq.observedInteractionFamilies.join(", ") : "\u2014",
    descriptiveNote: "Trend describes structure bias; location describes price vs references. Neither implies a trade action."
  };
}

// src/wave/market-structure/market-structure-decision-context-types.ts
var MARKET_STRUCTURE_DECISION_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_DECISION_CONTEXT_RULE_ID = "MARKET_STRUCTURE_DECISION_CONTEXT_DESCRIPTIVE_V1";

// src/wave/market-structure/market-structure-decision-context-forbidden.ts
var FORBIDDEN_KEYS_LOWER = /* @__PURE__ */ new Set([
  "score",
  "signal",
  "probability",
  "prediction",
  "traderecommendation",
  "entry",
  "takeprofit",
  "stoploss",
  "expectancy",
  "profitability",
  "strategy",
  "edge",
  "confidence"
]);
function assertNoForbiddenDecisionContextKeys(payload) {
  walk(payload, "");
}
function walk(value, path) {
  if (value === null || typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      walk(value[i], `${path}[${i}]`);
    }
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    const keyLower = key.toLowerCase();
    if (FORBIDDEN_KEYS_LOWER.has(keyLower)) {
      throw new Error(`forbidden decision context key: ${path ? `${path}.` : ""}${key}`);
    }
    walk(child, path ? `${path}.${key}` : key);
  }
}
function assertNoForbiddenDecisionContextTokens(json) {
  const forbidden = [
    '"BUY"',
    '"SELL"',
    '"LONG"',
    '"SHORT"',
    '"ENTRY"',
    '"EXIT"',
    '"ENTRY_SIGNAL"',
    '"EXIT_SIGNAL"',
    '"TRADE_SIGNAL"',
    '"TAKE_PROFIT"',
    '"stopLoss"',
    '"takeProfit"',
    '"TARGET"',
    '"SIGNAL"',
    '"PREDICTION"',
    '"PROBABILITY"',
    '"SCORE"',
    '"EXPECTANCY"',
    "Long opportunity",
    "Short opportunity",
    "buy zone",
    "sell zone"
  ];
  for (const token of forbidden) {
    if (json.includes(token)) {
      throw new Error(`forbidden token in decision context: ${token}`);
    }
  }
}

// src/wave/market-structure/market-structure-decision-context.ts
function findTfSurface3(surfaces, timeframeId) {
  if (!surfaces?.length) {
    return null;
  }
  const want = normalizeTimeframeId(timeframeId);
  return surfaces.find((s) => normalizeTimeframeId(s.timeframeId) === want) ?? null;
}
function familyLabel(family) {
  return family ? family.replace(/_/g, " ") : "NOT ESTABLISHED";
}
function trendLabel(trend2) {
  if (!trend2) {
    return "UNRESOLVED";
  }
  return trend2.toUpperCase();
}
function transitionDescriptive(code) {
  switch (code) {
    case "LTF_BULLISH_STRUCTURE_TRANSITION":
      return "LTF bullish structure transition";
    case "LTF_BEARISH_STRUCTURE_TRANSITION":
      return "LTF bearish structure transition";
    case "NONE":
      return "No required transition";
    default:
      return code;
  }
}
function referenceSummaryLine(ref, fallback) {
  if (!ref) {
    return fallback;
  }
  const price = ref.price != null && Number.isFinite(ref.price) ? ref.price.toFixed(2) : "\u2014";
  return `${ref.kind.replace(/_/g, " ")} \xB7 ${ref.status.replace(/_/g, " ")} \xB7 ${price}`;
}
function protectedCandidateLines(leg) {
  if (!leg) {
    return [];
  }
  const lines = [];
  if (leg.protectedHighCandidateCount > 0) {
    lines.push(
      `Protected high: ${leg.protectedHighStatus.replace(/_/g, " ")} \xB7 ${leg.protectedHighCandidateCount} candidate(s)`
    );
  }
  if (leg.protectedLowCandidateCount > 0) {
    lines.push(
      `Protected low: ${leg.protectedLowStatus.replace(/_/g, " ")} \xB7 ${leg.protectedLowCandidateCount} candidate(s)`
    );
  }
  for (const r of leg.referenceLevels) {
    if (r.kind === "PROTECTED_HIGH" || r.kind === "PROTECTED_LOW") {
      lines.push(`${r.kind.replace(/_/g, " ")} \xB7 ${r.descriptiveNote}`);
    }
  }
  return lines;
}
function buildMarketState(input) {
  const scenario = input.scenarioInterpretation;
  const primary = scenario.primaryScenario;
  const alternative = scenario.alternativeScenario;
  const loc = input.marketLocation ?? null;
  const locationSummary = loc?.ltfLeg?.classification != null ? loc.ltfLeg.classification.replace(/_/g, " ") : loc?.htfLeg?.classification != null ? loc.htfLeg.classification.replace(/_/g, " ") : null;
  return {
    htfTimeframeId: scenario.htfTimeframeId,
    ltfTimeframeId: scenario.ltfTimeframeId,
    htfTrend: primary?.timeframeContext.htfTrendContext ?? null,
    ltfTrend: primary?.timeframeContext.ltfTrendContext ?? null,
    structureAlignment: primary?.mtfContext?.structureAlignment ?? null,
    primaryScenarioFamily: primary?.scenarioType ?? null,
    primaryScenarioStatus: primary?.status ?? null,
    alternativeScenarioFamily: alternative?.scenarioType ?? null,
    alternativeScenarioStatus: alternative?.status ?? null,
    currentMarketLocationSummary: locationSummary
  };
}
function buildScenarioSection(scenario) {
  return {
    present: scenario != null,
    scenario: scenario ?? null
  };
}
function buildWhatWouldChange(input) {
  const primary = input.scenarioInterpretation.primaryScenario;
  const alternative = input.scenarioInterpretation.alternativeScenario;
  const primaryRequired = (primary?.requiredTransitions ?? []).filter((c) => c !== "NONE");
  const alternativeRequired = (alternative?.requiredTransitions ?? []).filter((c) => c !== "NONE");
  const contextChangeObservations = [];
  const timeline = input.scenarioTimeline ?? null;
  const latestEntry = timeline?.entries.length ? timeline.entries[timeline.entries.length - 1] : null;
  const diff = latestEntry?.diffFromPrevious ?? null;
  if (diff) {
    for (const line of diff.whatChangedLines) {
      contextChangeObservations.push({
        code: "TIMELINE_WHAT_CHANGED",
        descriptiveLine: line
      });
    }
    for (const code of diff.changeCodes) {
      if (code === "EVIDENCE_ADDED" || code === "REQUIRED_TRANSITION_CHANGED") {
        contextChangeObservations.push({
          code,
          descriptiveLine: `Timeline change code: ${code.replace(/_/g, " ")}`
        });
      }
    }
  }
  for (const ev of primary?.observedEvidence ?? []) {
    const lower = ev.toLowerCase();
    if (lower.includes("transition") && lower.includes("observed")) {
      contextChangeObservations.push({
        code: "OBSERVED_EVIDENCE",
        descriptiveLine: ev
      });
    }
  }
  const watchLines = [
    "Monitor whether the current structural context remains consistent with the primary scenario."
  ];
  if (alternative) {
    watchLines.push(
      "Monitor whether structural transitions align with the alternative scenario context."
    );
  }
  if (primary?.status === "WAITING_FOR_TRANSITION") {
    for (const code of primaryRequired) {
      watchLines.push(`Primary context awaiting: ${transitionDescriptive(code)}.`);
    }
  }
  return {
    primaryRequiredTransitions: primaryRequired,
    alternativeRequiredTransitions: alternativeRequired,
    contextChangeObservations,
    structuralInvalidation: primary?.structuralInvalidation ?? null,
    watchLines
  };
}
function buildMarketLocationSection(loc) {
  if (!loc?.ltfLeg && !loc?.htfLeg) {
    return {
      availability: "NOT_AVAILABLE",
      htfClassification: null,
      ltfClassification: null,
      locationComparison: null,
      locationComparisonNote: null,
      protectedReferenceSummary: [],
      confirmedSwingSummary: []
    };
  }
  const protectedLines = [
    ...protectedCandidateLines(loc.htfLeg),
    ...protectedCandidateLines(loc.ltfLeg)
  ];
  const confirmed = [];
  if (loc.htfLeg?.latestConfirmedSh) {
    confirmed.push(`HTF ${referenceSummaryLine(loc.htfLeg.latestConfirmedSh, "\u2014")}`);
  }
  if (loc.htfLeg?.latestConfirmedSl) {
    confirmed.push(`HTF ${referenceSummaryLine(loc.htfLeg.latestConfirmedSl, "\u2014")}`);
  }
  if (loc.ltfLeg?.latestConfirmedSh) {
    confirmed.push(`LTF ${referenceSummaryLine(loc.ltfLeg.latestConfirmedSh, "\u2014")}`);
  }
  if (loc.ltfLeg?.latestConfirmedSl) {
    confirmed.push(`LTF ${referenceSummaryLine(loc.ltfLeg.latestConfirmedSl, "\u2014")}`);
  }
  return {
    availability: "ACTIVE",
    htfClassification: loc.htfLeg?.classification.replace(/_/g, " ") ?? null,
    ltfClassification: loc.ltfLeg?.classification.replace(/_/g, " ") ?? null,
    locationComparison: loc.locationComparison,
    locationComparisonNote: loc.locationComparisonNote,
    protectedReferenceSummary: protectedLines,
    confirmedSwingSummary: confirmed
  };
}
function buildStructureSnapshot(input) {
  const surface = input.structureSurface;
  if (!surface) {
    return {
      availability: "NOT_AVAILABLE",
      htfBosCount: null,
      htfChochCount: null,
      ltfBosCount: null,
      ltfChochCount: null,
      htfStructurePairCount: null,
      ltfStructurePairCount: null,
      htfProtectedHighCount: null,
      htfProtectedLowCount: null,
      ltfProtectedHighCount: null,
      ltfProtectedLowCount: null,
      ltfBslCount: null,
      ltfSslCount: null,
      ltfEqhCount: null,
      ltfEqlCount: null
    };
  }
  const htf = findTfSurface3(surface.timeframeSurfaces, input.scenarioInterpretation.htfTimeframeId);
  const ltf = findTfSurface3(surface.timeframeSurfaces, input.scenarioInterpretation.ltfTimeframeId);
  return {
    availability: "ACTIVE",
    htfBosCount: htf?.structure.bosEvents.length ?? null,
    htfChochCount: htf?.structure.chochEvents.length ?? null,
    ltfBosCount: ltf?.structure.bosEvents.length ?? null,
    ltfChochCount: ltf?.structure.chochEvents.length ?? null,
    htfStructurePairCount: htf?.structure.structurePairCount ?? null,
    ltfStructurePairCount: ltf?.structure.structurePairCount ?? null,
    htfProtectedHighCount: htf?.protected.protectedHighs.length ?? null,
    htfProtectedLowCount: htf?.protected.protectedLows.length ?? null,
    ltfProtectedHighCount: ltf?.protected.protectedHighs.length ?? null,
    ltfProtectedLowCount: ltf?.protected.protectedLows.length ?? null,
    ltfBslCount: ltf?.liquidity.bslCandidates.length ?? null,
    ltfSslCount: ltf?.liquidity.sslCandidates.length ?? null,
    ltfEqhCount: ltf?.liquidity.equalHighObservations.length ?? null,
    ltfEqlCount: ltf?.liquidity.equalLowObservations.length ?? null
  };
}
function buildLiquiditySection(input) {
  const liq = input.scenarioInterpretation.primaryScenario?.liquidityContext ?? null;
  if (!liq) {
    return {
      availability: "NOT_AVAILABLE",
      bslCandidateCount: 0,
      sslCandidateCount: 0,
      eqhObservationCount: 0,
      eqlObservationCount: 0,
      sweepCount: 0,
      takenCount: 0,
      reclaimCount: 0,
      observedInteractionFamilies: [],
      descriptiveNote: "Liquidity context unavailable."
    };
  }
  return {
    availability: "ACTIVE",
    bslCandidateCount: liq.bslCandidateCount,
    sslCandidateCount: liq.sslCandidateCount,
    eqhObservationCount: liq.eqhObservationCount,
    eqlObservationCount: liq.eqlObservationCount,
    sweepCount: liq.sweepCount,
    takenCount: liq.takenCount,
    reclaimCount: liq.reclaimCount,
    observedInteractionFamilies: [...liq.observedInteractionFamilies],
    descriptiveNote: liq.descriptiveNote
  };
}
function buildTimelineSection(timeline) {
  if (!timeline?.entries.length || !timeline.current) {
    return {
      availability: "NOT_AVAILABLE",
      changeCodes: [],
      whatChanged: [],
      whyChanged: [],
      evidenceAdded: [],
      evidenceRemoved: [],
      previousPrimaryFamily: null,
      currentPrimaryFamily: timeline?.current?.primaryFamily ?? null
    };
  }
  const latest = timeline.entries[timeline.entries.length - 1];
  const diff = latest.diffFromPrevious;
  return {
    availability: "ACTIVE",
    changeCodes: diff?.changeCodes ?? ["INITIAL_SNAPSHOT"],
    whatChanged: diff?.whatChangedLines ?? [],
    whyChanged: diff?.whyChangedLines ?? [],
    evidenceAdded: diff?.evidenceAdded ?? [],
    evidenceRemoved: diff?.evidenceRemoved ?? [],
    previousPrimaryFamily: timeline.previous?.primaryFamily ?? null,
    currentPrimaryFamily: timeline.current?.primaryFamily ?? null
  };
}
function buildDecisionSummary(input, marketState, whatWouldChange, locationSection) {
  const primary = input.scenarioInterpretation.primaryScenario;
  const alternative = input.scenarioInterpretation.alternativeScenario;
  const headlineLines = [
    `HTF: ${trendLabel(marketState.htfTrend)}`,
    `LTF: ${trendLabel(marketState.ltfTrend)}`,
    `PRIMARY: ${familyLabel(marketState.primaryScenarioFamily)}`,
    `ALTERNATIVE: ${alternative ? familyLabel(marketState.alternativeScenarioFamily) : "NOT ESTABLISHED"}`,
    `LOCATION: ${locationSection.ltfClassification ?? locationSection.htfClassification ?? "NOT AVAILABLE"}`,
    `STRUCTURE ALIGNMENT: ${marketState.structureAlignment ?? "UNRESOLVED"}`
  ];
  const currentStructuralContext = [];
  if (primary?.interpretation) {
    currentStructuralContext.push(primary.interpretation);
  } else {
    currentStructuralContext.push("Primary scenario context is unresolved.");
  }
  if (primary?.status === "ACTIVE_CONTEXT") {
    const observed = whatWouldChange.contextChangeObservations.find(
      (o) => o.descriptiveLine.toLowerCase().includes("transition")
    );
    if (observed) {
      currentStructuralContext.push(
        `Active context note: ${observed.descriptiveLine}`
      );
    } else if (whatWouldChange.primaryRequiredTransitions.length) {
      currentStructuralContext.push(
        `Required transition context: ${whatWouldChange.primaryRequiredTransitions.map(transitionDescriptive).join("; ")}`
      );
    }
  } else if (primary?.status === "WAITING_FOR_TRANSITION") {
    for (const code of whatWouldChange.primaryRequiredTransitions) {
      currentStructuralContext.push(`Awaiting: ${transitionDescriptive(code)}`);
    }
  }
  if (!alternative) {
    currentStructuralContext.push("Alternative scenario is not established for this context.");
  }
  return {
    headlineLines,
    currentStructuralContext,
    watchLines: [...whatWouldChange.watchLines]
  };
}
function mergeUnresolved(input) {
  const rows = [];
  for (const u of input.scenarioInterpretation.unresolved) {
    rows.push({ code: u.code, message: u.message });
  }
  for (const u of input.marketLocation?.unresolved ?? []) {
    rows.push({ code: u.code, message: u.message });
  }
  if (!input.marketLocation) {
    rows.push({
      code: "MARKET_LOCATION_NOT_PROVIDED",
      message: "Market location read-model was not supplied to decision context."
    });
  }
  if (!input.scenarioTimeline?.entries.length) {
    rows.push({
      code: "SCENARIO_TIMELINE_NOT_AVAILABLE",
      message: "Scenario timeline read-model has no entries."
    });
  }
  rows.sort((a, b) => a.code.localeCompare(b.code) || a.message.localeCompare(b.message));
  return rows;
}
function mergeLimitations2(input) {
  const set = /* @__PURE__ */ new Set();
  for (const l of input.scenarioInterpretation.limitations) {
    set.add(l);
  }
  for (const l of input.marketLocation?.limitations ?? []) {
    set.add(l);
  }
  for (const l of input.scenarioTimeline?.limitations ?? []) {
    set.add(l);
  }
  set.add("Descriptive structure decision context only \u2014 not a trading signal.");
  return [...set].sort((a, b) => a.localeCompare(b));
}
function mergeResearchFlags(input) {
  const set = /* @__PURE__ */ new Set(["RESEARCH_ONLY", "DESCRIPTIVE_STRUCTURE_CONTEXT"]);
  for (const f of input.scenarioInterpretation.researchFlags) {
    set.add(f);
  }
  for (const f of input.marketLocation?.researchFlags ?? []) {
    set.add(f);
  }
  for (const f of input.scenarioTimeline?.researchFlags ?? []) {
    set.add(f);
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}
function buildMarketStructureDecisionContext(input) {
  if (!input.scenarioInterpretation) {
    throw new Error("scenarioInterpretation is required");
  }
  const marketState = buildMarketState(input);
  const primary = buildScenarioSection(input.scenarioInterpretation.primaryScenario);
  const alternativeScenario = input.scenarioInterpretation.alternativeScenario;
  const alternative = {
    present: alternativeScenario != null,
    scenario: alternativeScenario ?? null
  };
  const whatWouldChange = buildWhatWouldChange(input);
  const marketLocationSection = buildMarketLocationSection(input.marketLocation ?? null);
  const structureSnapshot = buildStructureSnapshot(input);
  const liquidity = buildLiquiditySection(input);
  const timeline = buildTimelineSection(input.scenarioTimeline ?? null);
  const decisionSummary = buildDecisionSummary(
    input,
    marketState,
    whatWouldChange,
    marketLocationSection
  );
  const ctx = {
    schemaVersion: MARKET_STRUCTURE_DECISION_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_DECISION_CONTEXT_RULE_ID,
    marketState,
    primary,
    alternative,
    whatWouldChange,
    marketLocationSection,
    structureSnapshot,
    liquidity,
    timeline,
    decisionSummary,
    limitations: mergeLimitations2(input),
    researchFlags: mergeResearchFlags(input),
    unresolved: mergeUnresolved(input)
  };
  assertNoForbiddenDecisionContextKeys(ctx);
  assertNoForbiddenDecisionContextTokens(JSON.stringify(ctx));
  return ctx;
}

// src/browser/market-structure-ui-decision-context.ts
var DISCLAIMER2 = "RESEARCH ONLY \xB7 Descriptive structure context \xB7 No trading signal \xB7 No prediction \xB7 No entry/exit.";
function label3(s) {
  return s ? s.replace(/_/g, " ") : "\u2014";
}
function trend(s) {
  if (!s) {
    return "UNRESOLVED";
  }
  return s.toUpperCase();
}
function presentDecisionContextPanel(ctx) {
  if (!ctx) {
    return {
      disclaimer: DISCLAIMER2,
      researchBanner: "STRUCTURE DECISION CONTEXT",
      htfTimeframeLabel: "\u2014",
      htfTrend: "\u2014",
      ltfTimeframeLabel: "\u2014",
      ltfTrend: "\u2014",
      structureAlignment: "\u2014",
      primaryFamily: "\u2014",
      primaryStatus: "\u2014",
      alternativeFamily: "NOT ESTABLISHED",
      alternativeStatus: "\u2014",
      marketLocationHtf: "\u2014",
      marketLocationLtf: "\u2014",
      locationComparison: "\u2014",
      locationComparisonNote: "Decision context unavailable.",
      currentStructuralContext: [],
      watchLines: [],
      contextChangeLines: [],
      primaryRequiredLines: [],
      alternativeRequiredLines: [],
      invalidationSummary: "\u2014",
      latestChangeSummary: [],
      timelineAvailability: "NOT AVAILABLE",
      liquiditySummary: "\u2014",
      liquidityNote: "\u2014",
      structureCountsSummary: "\u2014",
      headlineLines: [],
      alternativePresent: false
    };
  }
  const ms = ctx.marketState;
  const loc = ctx.marketLocationSection;
  const liq = ctx.liquidity;
  const snap = ctx.structureSnapshot;
  const primaryRequiredLines = ctx.whatWouldChange.primaryRequiredTransitions.map(
    (c) => `PRIMARY REQUIRED: ${c.replace(/_/g, " ").toLowerCase()}`
  );
  const alternativeRequiredLines = ctx.whatWouldChange.alternativeRequiredTransitions.map(
    (c) => `ALTERNATIVE REQUIRED: ${c.replace(/_/g, " ").toLowerCase()}`
  );
  const contextChangeLines = ctx.whatWouldChange.contextChangeObservations.map(
    (o) => o.descriptiveLine
  );
  const inv = ctx.whatWouldChange.structuralInvalidation;
  const invalidationSummary = inv ? `${inv.status.replace(/_/g, " ")} \xB7 ${inv.descriptiveNote}` : "\u2014";
  const structureCountsSummary = snap.availability === "ACTIVE" ? `HTF BOS ${snap.htfBosCount ?? 0} \xB7 CHoCH ${snap.htfChochCount ?? 0} \xB7 pairs ${snap.htfStructurePairCount ?? 0} \xB7 LTF BOS ${snap.ltfBosCount ?? 0} \xB7 CHoCH ${snap.ltfChochCount ?? 0} \xB7 pairs ${snap.ltfStructurePairCount ?? 0}` : "Structure snapshot not available.";
  const liquiditySummary = liq.availability === "ACTIVE" ? `BSL ${liq.bslCandidateCount} \xB7 SSL ${liq.sslCandidateCount} \xB7 EQH ${liq.eqhObservationCount} \xB7 EQL ${liq.eqlObservationCount} \xB7 sweep ${liq.sweepCount} \xB7 taken ${liq.takenCount} \xB7 reclaim ${liq.reclaimCount}` : "\u2014";
  const latestChangeSummary = ctx.timeline.availability === "ACTIVE" ? [
    ...ctx.timeline.whatChanged,
    ...ctx.timeline.whyChanged.map((w) => `Why: ${w}`)
  ] : ["Timeline: NOT AVAILABLE"];
  return {
    disclaimer: DISCLAIMER2,
    researchBanner: "STRUCTURE DECISION CONTEXT",
    htfTimeframeLabel: ms.htfTimeframeId,
    htfTrend: trend(ms.htfTrend),
    ltfTimeframeLabel: ms.ltfTimeframeId,
    ltfTrend: trend(ms.ltfTrend),
    structureAlignment: label3(ms.structureAlignment),
    primaryFamily: label3(ms.primaryScenarioFamily),
    primaryStatus: label3(ms.primaryScenarioStatus),
    alternativeFamily: ctx.alternative.present ? label3(ms.alternativeScenarioFamily) : "NOT ESTABLISHED",
    alternativeStatus: ctx.alternative.present ? label3(ms.alternativeScenarioStatus) : "\u2014",
    marketLocationHtf: loc.htfClassification ?? "\u2014",
    marketLocationLtf: loc.ltfClassification ?? "\u2014",
    locationComparison: loc.locationComparison ?? "\u2014",
    locationComparisonNote: loc.locationComparisonNote ?? "\u2014",
    currentStructuralContext: [...ctx.decisionSummary.currentStructuralContext],
    watchLines: [...ctx.decisionSummary.watchLines],
    contextChangeLines,
    primaryRequiredLines,
    alternativeRequiredLines,
    invalidationSummary,
    latestChangeSummary,
    timelineAvailability: ctx.timeline.availability === "ACTIVE" ? "ACTIVE" : "NOT AVAILABLE",
    liquiditySummary,
    liquidityNote: liq.descriptiveNote,
    structureCountsSummary,
    headlineLines: [...ctx.decisionSummary.headlineLines],
    alternativePresent: ctx.alternative.present
  };
}

// src/wave/market-structure/market-structure-context-transition-types.ts
var MARKET_STRUCTURE_CONTEXT_TRANSITION_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_CONTEXT_TRANSITION_RULE_ID = "MARKET_STRUCTURE_CONTEXT_TRANSITION_DESCRIPTIVE_V1";

// src/wave/market-structure/market-structure-context-transition-forbidden.ts
var FORBIDDEN_KEYS_LOWER2 = /* @__PURE__ */ new Set([
  "score",
  "signal",
  "probability",
  "prediction",
  "traderecommendation",
  "entry",
  "takeprofit",
  "stoploss",
  "expectancy",
  "profitability",
  "strategy",
  "edge",
  "confidence",
  "tradeready",
  "tradetrigger"
]);
function assertNoForbiddenContextTransitionKeys(payload) {
  walk2(payload, "");
}
function walk2(value, path) {
  if (value === null || typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      walk2(value[i], `${path}[${i}]`);
    }
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    const keyLower = key.toLowerCase();
    if (FORBIDDEN_KEYS_LOWER2.has(keyLower)) {
      throw new Error(`forbidden context transition key: ${path ? `${path}.` : ""}${key}`);
    }
    walk2(child, path ? `${path}.${key}` : key);
  }
}
function assertNoForbiddenContextTransitionTokens(json) {
  const forbidden = [
    '"BUY"',
    '"SELL"',
    '"LONG"',
    '"SHORT"',
    '"ENTRY"',
    '"EXIT"',
    '"TAKE_PROFIT"',
    '"stopLoss"',
    '"takeProfit"',
    '"TARGET"',
    '"SIGNAL"',
    '"PREDICTION"',
    '"PROBABILITY"',
    '"SCORE"',
    '"EXPECTANCY"',
    '"TRADE_READY"',
    '"TRADE_TRIGGER"',
    "Long opportunity",
    "Short opportunity",
    "buy zone",
    "sell zone",
    "trade trigger"
  ];
  for (const token of forbidden) {
    if (json.includes(token)) {
      throw new Error(`forbidden token in context transition: ${token}`);
    }
  }
}

// src/wave/market-structure/market-structure-context-transition.ts
var EVIDENCE_BULLISH_LTF = "LTF_BULLISH_STRUCTURE_TRANSITION_OBSERVED";
var EVIDENCE_BEARISH_LTF = "LTF_BEARISH_STRUCTURE_TRANSITION_OBSERVED";
var EVIDENCE_COUNTER_BULL_BEAR = "COUNTER_HTF_BULLISH_LTF_BEARISH_TRANSITION_OBSERVED";
var EVIDENCE_COUNTER_BEAR_BULL = "COUNTER_HTF_BEARISH_LTF_BULLISH_TRANSITION_OBSERVED";
function summaryFromDecision(ctx) {
  const ms = ctx.marketState;
  const loc = ctx.marketLocationSection;
  return {
    primaryFamily: ms.primaryScenarioFamily,
    primaryStatus: ms.primaryScenarioStatus,
    alternativeFamily: ms.alternativeScenarioFamily,
    alternativeStatus: ms.alternativeScenarioStatus,
    htfTrend: ms.htfTrend,
    ltfTrend: ms.ltfTrend,
    structureAlignment: ms.structureAlignment,
    marketLocation: loc.ltfClassification ?? loc.htfClassification,
    evaluationBarIndex: null
  };
}
function summaryFromTimeline(snap) {
  return {
    primaryFamily: snap.primaryFamily,
    primaryStatus: snap.primaryStatus,
    alternativeFamily: snap.alternativeFamily,
    alternativeStatus: snap.alternativeStatus,
    htfTrend: snap.htfTrend,
    ltfTrend: snap.ltfTrend,
    structureAlignment: snap.mtfStructureAlignment,
    marketLocation: null,
    evaluationBarIndex: snap.evaluationBarIndex
  };
}
function mergePreviousSummary(input) {
  if (input.previousDecisionContext) {
    const s = summaryFromDecision(input.previousDecisionContext);
    if (input.previousTimelineSnapshot) {
      return { ...s, evaluationBarIndex: input.previousTimelineSnapshot.evaluationBarIndex };
    }
    return s;
  }
  if (input.previousTimelineSnapshot) {
    return summaryFromTimeline(input.previousTimelineSnapshot);
  }
  return null;
}
function currentSummary(input) {
  const s = summaryFromDecision(input.currentDecisionContext);
  if (input.currentTimelineSnapshot) {
    return { ...s, evaluationBarIndex: input.currentTimelineSnapshot.evaluationBarIndex };
  }
  return s;
}
function evidenceSet(input) {
  const fromScenario = input.scenarioInterpretation?.observedEvidence ?? [];
  const fromTimeline = input.currentTimelineSnapshot?.globalObservedEvidence ?? [];
  const fromPrimary = input.currentTimelineSnapshot?.primaryObservedEvidence ?? [];
  const fromDecisionPrimary = input.currentDecisionContext.primary.scenario?.observedEvidence ?? [];
  return [.../* @__PURE__ */ new Set([...fromScenario, ...fromTimeline, ...fromPrimary, ...fromDecisionPrimary])].sort(
    (a, b) => a.localeCompare(b)
  );
}
function previousEvidenceSet(input) {
  const fromPrevDecision = input.previousDecisionContext?.primary.scenario?.observedEvidence ?? [];
  const fromPrevTimeline = input.previousTimelineSnapshot?.globalObservedEvidence ?? [];
  return [.../* @__PURE__ */ new Set([...fromPrevDecision, ...fromPrevTimeline])].sort((a, b) => a.localeCompare(b));
}
function addedEvidence(input) {
  const timelineAdded = input.currentDecisionContext.timeline.evidenceAdded;
  if (timelineAdded.length) {
    return [...timelineAdded];
  }
  const prev = new Set(previousEvidenceSet(input));
  return evidenceSet(input).filter((e) => !prev.has(e));
}
function hasCounterEvidence(evidence) {
  return evidence.includes(EVIDENCE_COUNTER_BULL_BEAR) || evidence.includes(EVIDENCE_COUNTER_BEAR_BULL);
}
function hasSupportingEvidenceForPrimary(primaryFamilyName, evidence) {
  if (!primaryFamilyName) {
    return false;
  }
  if (primaryFamilyName.includes("BULLISH") && evidence.includes(EVIDENCE_BULLISH_LTF)) {
    return true;
  }
  if (primaryFamilyName.includes("BEARISH") && evidence.includes(EVIDENCE_BEARISH_LTF)) {
    return true;
  }
  return false;
}
function alternativeObserved(input) {
  const prevStatus = input.previousDecisionContext?.marketState.alternativeScenarioStatus ?? input.previousTimelineSnapshot?.alternativeStatus ?? null;
  const currStatus = input.currentDecisionContext.marketState.alternativeScenarioStatus ?? input.currentTimelineSnapshot?.alternativeStatus ?? input.currentDecisionContext.alternative.scenario?.status ?? null;
  if (currStatus === "ACTIVE_CONTEXT" && prevStatus != null && prevStatus !== "ACTIVE_CONTEXT") {
    return true;
  }
  const alt = input.currentDecisionContext.alternative.scenario;
  if (!alt) {
    return false;
  }
  const altEvidence = input.currentTimelineSnapshot?.alternativeObservedEvidence ?? alt.observedEvidence;
  const added = addedEvidence(input);
  return altEvidence.some((e) => added.includes(e) && e.includes("TRANSITION"));
}
function mapChangeCode(code) {
  switch (code) {
    case "HTF_TREND_CHANGED":
      return "HTF trend changed";
    case "LTF_TREND_CHANGED":
      return "LTF trend changed";
    case "PRIMARY_CHANGED":
      return "Primary changed";
    case "PRIMARY_STATUS_CHANGED":
      return "Primary status changed";
    case "ALTERNATIVE_CHANGED":
      return "Alternative changed";
    case "ALTERNATIVE_STATUS_CHANGED":
      return "Alternative status changed";
    case "ALTERNATIVE_ADDED":
      return "Alternative added";
    case "ALTERNATIVE_REMOVED":
      return "Alternative removed";
    case "REQUIRED_TRANSITION_CHANGED":
      return "Required transition changed";
    case "INVALIDATION_CHANGED":
      return "Invalidation changed";
    case "EVIDENCE_ADDED":
      return "Evidence added";
    case "EVIDENCE_REMOVED":
      return "Evidence removed";
    case "MTF_ALIGNMENT_CHANGED":
      return "MTF alignment changed";
    case "LIQUIDITY_CONTEXT_CHANGED":
      return "Liquidity context changed";
    case "UNRESOLVED_CHANGED":
      return "Unresolved changed";
    case "INITIAL_SNAPSHOT":
      return null;
    default:
      return String(code).replace(/_/g, " ").toLowerCase();
  }
}
function buildChanges(input, prev, curr) {
  const changes = [];
  const timeline = input.currentDecisionContext.timeline;
  for (const code of timeline.changeCodes) {
    const mapped = mapChangeCode(code);
    if (mapped) {
      changes.push(mapped);
    }
  }
  for (const line of timeline.whatChanged) {
    if (!changes.includes(line)) {
      changes.push(line);
    }
  }
  if (prev) {
    if (prev.htfTrend !== curr.htfTrend) {
      changes.push(`HTF trend: ${prev.htfTrend ?? "UNRESOLVED"} \u2192 ${curr.htfTrend ?? "UNRESOLVED"}`);
    }
    if (prev.ltfTrend !== curr.ltfTrend) {
      changes.push(`LTF trend: ${prev.ltfTrend ?? "UNRESOLVED"} \u2192 ${curr.ltfTrend ?? "UNRESOLVED"}`);
    }
    if (prev.primaryFamily !== curr.primaryFamily) {
      changes.push(
        `Primary: ${prev.primaryFamily ?? "NOT ESTABLISHED"} \u2192 ${curr.primaryFamily ?? "NOT ESTABLISHED"}`
      );
    }
    if (prev.primaryStatus !== curr.primaryStatus) {
      changes.push(
        `Primary status: ${prev.primaryStatus ?? "\u2014"} \u2192 ${curr.primaryStatus ?? "\u2014"}`
      );
    }
    if (prev.alternativeFamily !== curr.alternativeFamily) {
      changes.push(
        `Alternative: ${prev.alternativeFamily ?? "NOT ESTABLISHED"} \u2192 ${curr.alternativeFamily ?? "NOT ESTABLISHED"}`
      );
    }
    if (prev.structureAlignment !== curr.structureAlignment) {
      changes.push(
        `Structure alignment: ${prev.structureAlignment ?? "UNRESOLVED"} \u2192 ${curr.structureAlignment ?? "UNRESOLVED"}`
      );
    }
    const prevLoc = prev.marketLocation ?? input.previousDecisionContext?.marketLocationSection.ltfClassification;
    const currLoc = curr.marketLocation ?? input.currentDecisionContext.marketLocationSection.ltfClassification;
    if (prevLoc && currLoc && prevLoc !== currLoc) {
      changes.push(`Market location: ${prevLoc} \u2192 ${currLoc}`);
    }
  }
  const added = addedEvidence(input);
  for (const ev of added) {
    if (ev.includes("TRANSITION") || ev.includes("COUNTER")) {
      const line = ev.replace(/_/g, " ").toLowerCase();
      if (!changes.some((c) => c.toLowerCase().includes(line))) {
        changes.push(line);
      }
    }
  }
  return [...new Set(changes)].sort((a, b) => a.localeCompare(b));
}
function summariesEqual(a, b) {
  return a.htfTrend === b.htfTrend && a.ltfTrend === b.ltfTrend && a.primaryFamily === b.primaryFamily && a.primaryStatus === b.primaryStatus && a.alternativeFamily === b.alternativeFamily && a.alternativeStatus === b.alternativeStatus && a.structureAlignment === b.structureAlignment && (a.marketLocation ?? null) === (b.marketLocation ?? null);
}
function classifyState(input, prev, curr, changes) {
  if (!input.currentDecisionContext?.primary.present && !curr.primaryFamily) {
    return { state: "CONTEXT_UNRESOLVED", category: "INSUFFICIENT_DATA" };
  }
  if (!prev) {
    return { state: "INITIAL", category: "INITIAL" };
  }
  if (prev.primaryFamily !== curr.primaryFamily) {
    return { state: "PRIMARY_CONTEXT_CHANGED", category: "PRIMARY_CHANGED" };
  }
  const added = addedEvidence(input);
  const allEvidence = evidenceSet(input);
  const prevEv = previousEvidenceSet(input);
  if (alternativeObserved(input)) {
    return { state: "ALTERNATIVE_CONTEXT_OBSERVED", category: "ALTERNATIVE_STRUCTURE" };
  }
  if (added.some((e) => e.includes("COUNTER")) || hasCounterEvidence(allEvidence) && !hasCounterEvidence(prevEv)) {
    return { state: "COUNTER_TRANSITION_OBSERVED", category: "COUNTER_STRUCTURE" };
  }
  if (added.some(
    (e) => e.includes("TRANSITION") && !e.includes("COUNTER") && hasSupportingEvidenceForPrimary(curr.primaryFamily, [e])
  ) || hasSupportingEvidenceForPrimary(curr.primaryFamily, allEvidence) && !hasSupportingEvidenceForPrimary(curr.primaryFamily, prevEv)) {
    return { state: "SUPPORTING_TRANSITION_OBSERVED", category: "SUPPORTING_STRUCTURE" };
  }
  if (summariesEqual(prev, curr)) {
    return { state: "CONTEXT_STABLE", category: "NO_CHANGE" };
  }
  if (prev.htfTrend === curr.htfTrend && prev.ltfTrend === curr.ltfTrend && prev.primaryFamily === curr.primaryFamily && prev.alternativeFamily === curr.alternativeFamily && prev.primaryStatus === curr.primaryStatus && changes.length === 0) {
    return { state: "CONTEXT_STABLE", category: "NO_CHANGE" };
  }
  if (prev.htfTrend === curr.htfTrend && prev.ltfTrend === curr.ltfTrend && prev.primaryFamily === curr.primaryFamily && prev.alternativeFamily === curr.alternativeFamily && prev.primaryStatus === curr.primaryStatus && changes.length > 0 && changes.every((c) => c.startsWith("Market location:"))) {
    return { state: "CONTEXT_STABLE", category: "NO_CHANGE" };
  }
  if (changes.length === 0) {
    return { state: "CONTEXT_STABLE", category: "NO_CHANGE" };
  }
  return { state: "CONTEXT_UNRESOLVED", category: "NO_CHANGE" };
}
function buildObservations(input, state) {
  const obs = [];
  const added = addedEvidence(input);
  for (const ev of added) {
    if (ev.includes("TRANSITION") || ev.includes("COUNTER")) {
      obs.push(ev.replace(/_/g, " ").toLowerCase());
    }
  }
  if (state === "CONTEXT_STABLE") {
    obs.push("No material scenario-context change observed.");
  }
  return [...new Set(obs)].sort((a, b) => a.localeCompare(b));
}
function buildReasons(input, prev, curr, state, changes) {
  const reasons = [];
  const timelineWhy = input.currentDecisionContext.timeline.whyChanged;
  reasons.push(...timelineWhy);
  if (state === "INITIAL") {
    reasons.push("No previous structural context snapshot was available for comparison.");
  } else if (state === "CONTEXT_STABLE") {
    reasons.push("No material context change was observed between the two snapshots.");
  } else if (state === "PRIMARY_CONTEXT_CHANGED" && prev) {
    if (prev.htfTrend !== curr.htfTrend) {
      reasons.push(
        `Primary context changed because HTF trend changed from ${prev.htfTrend ?? "UNRESOLVED"} to ${curr.htfTrend ?? "UNRESOLVED"}.`
      );
    } else {
      reasons.push(
        `Primary context changed from ${prev.primaryFamily ?? "NOT ESTABLISHED"} to ${curr.primaryFamily ?? "NOT ESTABLISHED"}.`
      );
    }
  } else if (state === "COUNTER_TRANSITION_OBSERVED") {
    reasons.push(
      "Counter-direction structural evidence was observed on the LTF while the HTF trend context remains unchanged relative to the primary scenario."
    );
  } else if (state === "SUPPORTING_TRANSITION_OBSERVED") {
    reasons.push(
      "A structural transition observation aligned with the primary scenario required transition context was recorded."
    );
  } else if (state === "ALTERNATIVE_CONTEXT_OBSERVED") {
    reasons.push("Alternative scenario has observed counter-direction or reversal structural evidence.");
  }
  for (const c of changes) {
    if (c.startsWith("Market location:")) {
      reasons.push(`Market location classification changed (${c}).`);
    }
  }
  return [...new Set(reasons)].sort((a, b) => a.localeCompare(b));
}
function buildReassessment(state, curr) {
  switch (state) {
    case "COUNTER_TRANSITION_OBSERVED":
      return {
        required: true,
        reason: "Counter-direction LTF structural transition observed against the current primary context."
      };
    case "PRIMARY_CONTEXT_CHANGED":
      return {
        required: true,
        reason: `Primary scenario changed to ${curr.primaryFamily ?? "UNRESOLVED"}; structural context should be re-read against existing scenario rules.`
      };
    case "ALTERNATIVE_CONTEXT_OBSERVED":
      return {
        required: true,
        reason: "Alternative scenario structural evidence was observed relative to the prior snapshot."
      };
    case "SUPPORTING_TRANSITION_OBSERVED":
      return {
        required: false,
        reason: "Supporting structural observation aligns with the primary scenario; no mandatory context reassessment flag beyond descriptive monitoring."
      };
    case "INITIAL":
      return { required: false, reason: "Initial context snapshot; no prior comparison baseline." };
    case "CONTEXT_STABLE":
      return { required: false, reason: "Context remains stable between snapshots." };
    default:
      return { required: false, reason: "Context transition state is unresolved or insufficient." };
  }
}
function buildMarketStructureContextTransition(input) {
  if (!input.currentDecisionContext) {
    throw new Error("currentDecisionContext is required");
  }
  const prev = mergePreviousSummary(input);
  const curr = currentSummary(input);
  const changes = buildChanges(input, prev, curr);
  const { state, category } = classifyState(input, prev, curr, changes);
  const observations = buildObservations(input, state);
  const reasons = buildReasons(input, prev, curr, state, changes);
  const prevLoc = prev?.marketLocation ?? input.previousDecisionContext?.marketLocationSection.ltfClassification ?? null;
  const currLoc = curr.marketLocation ?? input.currentDecisionContext.marketLocationSection.ltfClassification ?? null;
  const timelineAvailable = input.currentDecisionContext.timeline.availability === "ACTIVE";
  const unresolved = [];
  if (!timelineAvailable) {
    unresolved.push({
      code: "TIMELINE_NOT_AVAILABLE",
      message: "Scenario timeline read-model was not available for transition diff."
    });
  }
  if (!prev) {
    unresolved.push({
      code: "PREVIOUS_CONTEXT_NOT_AVAILABLE",
      message: "Previous decision context or timeline snapshot was not supplied."
    });
  }
  unresolved.sort((a, b) => a.code.localeCompare(b.code));
  const result = {
    schemaVersion: MARKET_STRUCTURE_CONTEXT_TRANSITION_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_CONTEXT_TRANSITION_RULE_ID,
    state,
    previousContext: prev,
    currentContext: curr,
    transition: {
      detected: state !== "CONTEXT_STABLE" && state !== "INITIAL",
      category,
      changes,
      observations,
      reasons
    },
    primary: {
      family: curr.primaryFamily,
      status: curr.primaryStatus,
      contextChanged: prev != null && prev.primaryFamily !== curr.primaryFamily
    },
    alternative: {
      family: curr.alternativeFamily,
      status: curr.alternativeStatus,
      observed: alternativeObserved(input)
    },
    structuralContext: {
      htfTrend: curr.htfTrend,
      ltfTrend: curr.ltfTrend,
      structureAlignment: curr.structureAlignment,
      marketLocation: currLoc,
      protectedReferences: [
        ...input.currentDecisionContext.marketLocationSection.protectedReferenceSummary
      ],
      locationChanged: Boolean(prevLoc && currLoc && prevLoc !== currLoc),
      previousMarketLocation: prevLoc
    },
    timeline: {
      available: timelineAvailable,
      changeCodes: [...input.currentDecisionContext.timeline.changeCodes],
      whatChanged: [...input.currentDecisionContext.timeline.whatChanged],
      whyChanged: [...input.currentDecisionContext.timeline.whyChanged]
    },
    reassessment: buildReassessment(state, curr),
    limitations: [
      "Descriptive structural context transition only \u2014 not a trading signal.",
      ...input.currentDecisionContext.limitations
    ],
    researchFlags: [
      "RESEARCH_ONLY",
      "DESCRIPTIVE_STRUCTURE_CONTEXT",
      ...input.currentDecisionContext.researchFlags
    ],
    unresolved
  };
  assertNoForbiddenContextTransitionKeys(result);
  assertNoForbiddenContextTransitionTokens(JSON.stringify(result));
  return result;
}

// src/browser/market-structure-ui-context-transition.ts
var DISCLAIMER3 = "RESEARCH ONLY \xB7 Descriptive structure context \xB7 No trading signal \xB7 No prediction \xB7 No entry/exit.";
function label4(s) {
  return s ? s.replace(/_/g, " ") : "\u2014";
}
function presentContextTransitionPanel(ctx) {
  if (!ctx) {
    return {
      disclaimer: DISCLAIMER3,
      researchBanner: "STRUCTURAL CONTEXT TRANSITION",
      state: "\u2014",
      previousPrimary: "\u2014",
      currentPrimary: "\u2014",
      previousHtfTrend: "\u2014",
      currentHtfTrend: "\u2014",
      previousLtfTrend: "\u2014",
      currentLtfTrend: "\u2014",
      transitionDetected: false,
      transitionCategory: "\u2014",
      whatChanged: [],
      whyChanged: [],
      observations: [],
      primaryFamily: "\u2014",
      primaryStatus: "\u2014",
      alternativeFamily: "\u2014",
      alternativeStatus: "\u2014",
      alternativeObserved: false,
      reassessmentRequired: false,
      reassessmentReason: "\u2014",
      marketLocationPrevious: "\u2014",
      marketLocationCurrent: "\u2014",
      locationChanged: false,
      timelineAvailable: false,
      timelineChangeCodes: []
    };
  }
  const prev = ctx.previousContext;
  const curr = ctx.currentContext;
  return {
    disclaimer: DISCLAIMER3,
    researchBanner: "STRUCTURAL CONTEXT TRANSITION",
    state: label4(ctx.state),
    previousPrimary: label4(prev?.primaryFamily),
    currentPrimary: label4(curr.primaryFamily),
    previousHtfTrend: label4(prev?.htfTrend),
    currentHtfTrend: label4(curr.htfTrend),
    previousLtfTrend: label4(prev?.ltfTrend),
    currentLtfTrend: label4(curr.ltfTrend),
    transitionDetected: ctx.transition.detected,
    transitionCategory: label4(ctx.transition.category),
    whatChanged: [...ctx.transition.changes],
    whyChanged: [...ctx.transition.reasons],
    observations: [...ctx.transition.observations],
    primaryFamily: label4(curr.primaryFamily),
    primaryStatus: label4(curr.primaryStatus),
    alternativeFamily: label4(curr.alternativeFamily),
    alternativeStatus: label4(curr.alternativeStatus),
    alternativeObserved: ctx.alternative.observed,
    reassessmentRequired: ctx.reassessment.required,
    reassessmentReason: ctx.reassessment.reason,
    marketLocationPrevious: ctx.structuralContext.previousMarketLocation ?? "\u2014",
    marketLocationCurrent: ctx.structuralContext.marketLocation ?? "\u2014",
    locationChanged: ctx.structuralContext.locationChanged,
    timelineAvailable: ctx.timeline.available,
    timelineChangeCodes: ctx.timeline.changeCodes.map((c) => c.replace(/_/g, " "))
  };
}

// src/wave/market-structure/market-structure-trade-planning-context-types.ts
var MARKET_STRUCTURE_TRADE_PLANNING_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_TRADE_PLANNING_CONTEXT_RULE_ID = "MARKET_STRUCTURE_TRADE_PLANNING_CONTEXT_DESCRIPTIVE_V1";

// src/wave/market-structure/market-structure-trade-planning-context-forbidden.ts
var FORBIDDEN_KEYS_LOWER3 = /* @__PURE__ */ new Set([
  "score",
  "signal",
  "probability",
  "prediction",
  "traderecommendation",
  "entry",
  "takeprofit",
  "stoploss",
  "expectancy",
  "profitability",
  "strategy",
  "edge",
  "confidence",
  "tradeready",
  "tradetrigger",
  "execute",
  "execution",
  "guaranteed",
  "profit",
  "profitable",
  "win",
  "entryorder"
]);
function assertNoForbiddenTradePlanningContextKeys(payload) {
  walk3(payload, "");
}
function walk3(value, path) {
  if (value === null || typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      walk3(value[i], `${path}[${i}]`);
    }
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    const keyLower = key.toLowerCase();
    if (FORBIDDEN_KEYS_LOWER3.has(keyLower)) {
      throw new Error(`forbidden trade planning context key: ${path ? `${path}.` : ""}${key}`);
    }
    walk3(child, path ? `${path}.${key}` : key);
  }
}
function assertNoForbiddenTradePlanningContextTokens(json) {
  const forbidden = [
    '"BUY"',
    '"SELL"',
    '"LONG"',
    '"SHORT"',
    '"TRADE_READY"',
    '"TRADE_TRIGGER"',
    '"EXECUTE"',
    '"EXECUTION"',
    '"GUARANTEED"',
    '"PROFITABLE"',
    '"PREDICTION"',
    '"PROBABILITY"',
    '"SIGNAL"',
    '"TAKE_PROFIT"',
    '"ENTRY_ORDER"',
    '"stopLoss"',
    '"takeProfit"',
    "Long opportunity",
    "Short opportunity",
    "trade trigger",
    "ready to trade"
  ];
  for (const token of forbidden) {
    if (json.includes(token)) {
      throw new Error(`forbidden token in trade planning context: ${token}`);
    }
  }
}

// src/wave/market-structure/market-structure-trade-planning-context.ts
var EVIDENCE_BULLISH = "LTF_BULLISH_STRUCTURE_TRANSITION_OBSERVED";
var EVIDENCE_BEARISH = "LTF_BEARISH_STRUCTURE_TRANSITION_OBSERVED";
function planningSideFromFamily(family) {
  switch (family) {
    case "BULLISH_CONTINUATION":
      return "BULLISH_CONTEXT";
    case "BEARISH_CONTINUATION":
      return "BEARISH_CONTEXT";
    case "BULLISH_REVERSAL":
      return "BULLISH_REVERSAL_CONTEXT";
    case "BEARISH_REVERSAL":
      return "BEARISH_REVERSAL_CONTEXT";
    default:
      return "UNRESOLVED";
  }
}
function transitionLabel(code) {
  switch (code) {
    case "LTF_BULLISH_STRUCTURE_TRANSITION":
      return "LTF bullish structure transition";
    case "LTF_BEARISH_STRUCTURE_TRANSITION":
      return "LTF bearish structure transition";
    case "NONE":
      return "No required structural condition";
    default:
      return code;
  }
}
function primaryRequiredTransition(scenario) {
  if (!scenario) {
    return "NONE";
  }
  const req = scenario.requiredTransitions.filter((c) => c !== "NONE");
  return req[0] ?? "NONE";
}
function structuralCondition(scenario) {
  const code = primaryRequiredTransition(scenario);
  if (code === "NONE" || !scenario) {
    return {
      code: "NONE",
      descriptiveLabel: transitionLabel("NONE"),
      status: "NOT_ESTABLISHED",
      source: "MSL16_REQUIRED_TRANSITION"
    };
  }
  const ev = scenario.observedEvidence;
  const observed = code === "LTF_BULLISH_STRUCTURE_TRANSITION" && ev.includes(EVIDENCE_BULLISH) || code === "LTF_BEARISH_STRUCTURE_TRANSITION" && ev.includes(EVIDENCE_BEARISH);
  return {
    code,
    descriptiveLabel: transitionLabel(code),
    status: observed ? "OBSERVED" : "NOT_OBSERVED",
    source: "MSL16_REQUIRED_TRANSITION"
  };
}
function invalidationCandidatesFromLocation(loc, side) {
  if (!loc) {
    return [];
  }
  const legs = [loc.htfLeg, loc.ltfLeg].filter(Boolean);
  const out = [];
  for (const leg of legs) {
    for (const r of leg.referenceLevels) {
      if (r.kind === side || side === "PROTECTED_HIGH" && r.kind === "PROTECTED_HIGH" || side === "PROTECTED_LOW" && r.kind === "PROTECTED_LOW") {
        out.push({
          kind: r.kind,
          price: r.price,
          pivotIndex: r.pivotIndex,
          status: r.status,
          descriptiveNote: r.descriptiveNote
        });
      }
    }
    if (side === "PROTECTED_HIGH" && leg.protectedHighCandidateCount > 1) {
      for (const r of leg.referenceLevels.filter((x) => x.kind === "PROTECTED_HIGH")) {
        if (!out.some((o) => o.pivotIndex === r.pivotIndex && o.price === r.price)) {
          out.push({
            kind: r.kind,
            price: r.price,
            pivotIndex: r.pivotIndex,
            status: r.status,
            descriptiveNote: r.descriptiveNote
          });
        }
      }
    }
    if (side === "PROTECTED_LOW" && leg.protectedLowCandidateCount > 1) {
      for (const r of leg.referenceLevels.filter((x) => x.kind === "PROTECTED_LOW")) {
        if (!out.some((o) => o.pivotIndex === r.pivotIndex && o.price === r.price)) {
          out.push({
            kind: r.kind,
            price: r.price,
            pivotIndex: r.pivotIndex,
            status: r.status,
            descriptiveNote: r.descriptiveNote
          });
        }
      }
    }
  }
  return out.sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
}
function structuralInvalidationView(scenario, loc) {
  const inv = scenario?.structuralInvalidation;
  if (!inv) {
    return {
      status: "NOT_ESTABLISHED",
      side: "NONE",
      referencePrice: null,
      pivotIndex: null,
      candidateCount: 0,
      descriptiveNote: "Structural invalidation reference unavailable.",
      candidates: []
    };
  }
  const side = inv.side;
  const candidates = inv.status === "AMBIGUOUS" ? invalidationCandidatesFromLocation(loc, side === "PROTECTED_HIGH" ? "PROTECTED_HIGH" : "PROTECTED_LOW") : inv.referencePrice != null ? [
    {
      kind: side,
      price: inv.referencePrice,
      pivotIndex: inv.pivotIndex,
      status: inv.status,
      descriptiveNote: inv.descriptiveNote
    }
  ] : invalidationCandidatesFromLocation(
    loc,
    side === "PROTECTED_HIGH" ? "PROTECTED_HIGH" : "PROTECTED_LOW"
  );
  return {
    status: inv.status,
    side: inv.side,
    referencePrice: inv.status === "SINGLE_REFERENCE" ? inv.referencePrice : null,
    pivotIndex: inv.status === "SINGLE_REFERENCE" ? inv.pivotIndex : null,
    candidateCount: inv.candidateCount,
    descriptiveNote: inv.descriptiveNote,
    candidates
  };
}
function collectStructuralPriceReferences(loc, surface, ltfId) {
  const refs = [];
  if (loc) {
    for (const leg of [loc.htfLeg, loc.ltfLeg]) {
      if (!leg) continue;
      for (const r of leg.referenceLevels) {
        refs.push({
          kind: r.kind.replace(/_/g, " "),
          price: r.price,
          pivotIndex: r.pivotIndex,
          source: r.source,
          descriptiveNote: r.descriptiveNote
        });
      }
    }
  }
  const ltf = findTf(surface, ltfId);
  if (ltf) {
    for (const ph of ltf.protected.protectedHighs) {
      refs.push({
        kind: "PROTECTED HIGH",
        price: ph.price,
        pivotIndex: ph.pivotIndex,
        source: "MSL-9F_PROTECTED",
        descriptiveNote: `Protected high candidate \xB7 ${ph.statusAtE}`
      });
    }
    for (const pl of ltf.protected.protectedLows) {
      refs.push({
        kind: "PROTECTED LOW",
        price: pl.price,
        pivotIndex: pl.pivotIndex,
        source: "MSL-9F_PROTECTED",
        descriptiveNote: `Protected low candidate \xB7 ${pl.statusAtE}`
      });
    }
  }
  const seen = /* @__PURE__ */ new Set();
  return refs.filter((r) => {
    const k = `${r.kind}:${r.pivotIndex}:${r.price}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return r.price != null && Number.isFinite(r.price);
  });
}
function findTf(surface, tf) {
  if (!surface) return null;
  const want = normalizeTimeframeId(tf);
  return surface.timeframeSurfaces.find((s) => normalizeTimeframeId(s.timeframeId) === want) ?? null;
}
function collectPotentialReactions(loc, surface, ltfId, decisionLiquidityNote) {
  const refs = [];
  let idx = 0;
  const push = (kind, price, pivot, source, note) => {
    if (price == null || !Number.isFinite(price)) return;
    refs.push({
      referenceId: `reaction:${idx++}`,
      kind,
      price,
      pivotIndex: pivot,
      source,
      descriptiveNote: note
    });
  };
  if (loc) {
    for (const leg of [loc.htfLeg, loc.ltfLeg]) {
      if (!leg) continue;
      if (leg.latestConfirmedSh) {
        push("CONFIRMED SH", leg.latestConfirmedSh.price, leg.latestConfirmedSh.pivotIndex, leg.latestConfirmedSh.source, leg.latestConfirmedSh.descriptiveNote);
      }
      if (leg.latestConfirmedSl) {
        push("CONFIRMED SL", leg.latestConfirmedSl.price, leg.latestConfirmedSl.pivotIndex, leg.latestConfirmedSl.source, leg.latestConfirmedSl.descriptiveNote);
      }
      for (const r of leg.referenceLevels) {
        if (r.kind === "PROTECTED_HIGH" || r.kind === "PROTECTED_LOW") {
          push(r.kind.replace(/_/g, " "), r.price, r.pivotIndex, r.source, r.descriptiveNote);
        }
      }
    }
  }
  const ltf = findTf(surface, ltfId);
  if (ltf) {
    for (const b of ltf.liquidity.bslCandidates) {
      push("BSL CANDIDATE", b.price, b.sourcePivotIndex, "MSL-9F_LIQUIDITY", "Liquidity foundation BSL candidate (reference only).");
    }
    for (const s of ltf.liquidity.sslCandidates) {
      push("SSL CANDIDATE", s.price, s.sourcePivotIndex, "MSL-9F_LIQUIDITY", "Liquidity foundation SSL candidate (reference only).");
    }
  }
  if (decisionLiquidityNote) {
    refs.push({
      referenceId: `reaction:${idx++}`,
      kind: "LIQUIDITY CONTEXT",
      price: null,
      pivotIndex: null,
      source: "MSL16_LIQUIDITY",
      descriptiveNote: decisionLiquidityNote
    });
  }
  return refs;
}
function buildPlanningLeg(role, scenario, loc, surface, ltfId, liquidityNote) {
  if (!scenario) {
    return null;
  }
  const side = planningSideFromFamily(scenario.scenarioType);
  const structRefs = collectStructuralPriceReferences(loc, surface, ltfId);
  return {
    role,
    scenarioFamily: scenario.scenarioType,
    planningSide: side,
    structuralCondition: structuralCondition(scenario),
    structuralInvalidation: structuralInvalidationView(scenario, loc),
    structuralPriceReferences: structRefs,
    potentialReactionReferences: collectPotentialReactions(loc, surface, ltfId, role === "PRIMARY" ? liquidityNote : "")
  };
}
function isBullishPlanning(side) {
  return side === "BULLISH_CONTEXT" || side === "BULLISH_REVERSAL_CONTEXT";
}
function isBearishPlanning(side) {
  return side === "BEARISH_CONTEXT" || side === "BEARISH_REVERSAL_CONTEXT";
}
function computeRiskReward(planningPrice, primarySide, invalidation, reactions) {
  if (planningPrice == null || !Number.isFinite(planningPrice)) {
    return { riskDistance: null, riskDistanceStatus: "NOT_ESTABLISHED", rows: [] };
  }
  if (invalidation.status !== "SINGLE_REFERENCE" || invalidation.referencePrice == null) {
    return { riskDistance: null, riskDistanceStatus: "NOT_ESTABLISHED", rows: [] };
  }
  const riskDistance = Math.abs(planningPrice - invalidation.referencePrice);
  const rows = [];
  for (const t of reactions) {
    if (t.price == null || !Number.isFinite(t.price)) continue;
    let rewardDistance = null;
    if (isBullishPlanning(primarySide) && t.price > planningPrice) {
      rewardDistance = t.price - planningPrice;
    } else if (isBearishPlanning(primarySide) && t.price < planningPrice) {
      rewardDistance = planningPrice - t.price;
    } else if (primarySide === "UNRESOLVED") {
      rewardDistance = Math.abs(t.price - planningPrice);
    }
    if (rewardDistance == null || rewardDistance <= 0) continue;
    rows.push({
      targetReferenceId: t.referenceId,
      targetKind: t.kind,
      targetPrice: t.price,
      riskDistance,
      rewardDistance,
      ratio: riskDistance > 0 ? Number((rewardDistance / riskDistance).toFixed(4)) : null
    });
  }
  rows.sort((a, b) => (a.targetReferenceId ?? "").localeCompare(b.targetReferenceId ?? ""));
  return {
    riskDistance,
    riskDistanceStatus: "ESTABLISHED",
    rows
  };
}
function resolvePlanningStatus(primary, reassessmentRequired, hasReferences) {
  if (reassessmentRequired) {
    return "REASSESSMENT_REQUIRED";
  }
  if (!primary) {
    return "NOT_ESTABLISHED";
  }
  if (primary.structuralInvalidation.status === "AMBIGUOUS") {
    return "STRUCTURAL_REFERENCE_AMBIGUOUS";
  }
  if (primary.structuralCondition.status === "OBSERVED") {
    return hasReferences ? "PLANNING_REFERENCES_AVAILABLE" : "STRUCTURAL_CONDITION_OBSERVED";
  }
  if (primary.structuralCondition.status === "NOT_OBSERVED") {
    return "STRUCTURAL_CONDITION_NOT_OBSERVED";
  }
  if (hasReferences) {
    return "PLANNING_REFERENCES_AVAILABLE";
  }
  return "CONTEXT_ONLY";
}
function candidatePlanningRef(evaluationPrice) {
  if (evaluationPrice != null && Number.isFinite(evaluationPrice)) {
    return {
      kind: "CURRENT_EVALUATION_PRICE",
      price: evaluationPrice,
      descriptiveNote: "Current evaluation price for manual planning reference only (not an executable order level)."
    };
  }
  return {
    kind: "NOT_ESTABLISHED",
    price: null,
    descriptiveNote: "Evaluation price was not supplied."
  };
}
function buildMarketStructureTradePlanningContext(input) {
  if (!input.decisionContext) {
    throw new Error("decisionContext is required");
  }
  const dc = input.decisionContext;
  const ms = dc.marketState;
  const evalPrice = input.evaluationPrice != null && Number.isFinite(input.evaluationPrice) ? input.evaluationPrice : input.marketLocation?.evaluationPrice ?? null;
  const primaryScenario = input.scenarioInterpretation?.primaryScenario ?? dc.primary.scenario ?? null;
  const alternativeScenario = input.scenarioInterpretation?.alternativeScenario ?? dc.alternative.scenario ?? null;
  const ltfId = ms.ltfTimeframeId;
  const liquidityNote = dc.liquidity.descriptiveNote;
  const primaryPlanning = buildPlanningLeg(
    "PRIMARY",
    primaryScenario,
    input.marketLocation,
    input.structureSurface,
    ltfId,
    liquidityNote
  );
  const alternativePlanning = buildPlanningLeg(
    "ALTERNATIVE",
    alternativeScenario,
    input.marketLocation,
    input.structureSurface,
    ltfId,
    ""
  );
  const structuralPriceReferences = primaryPlanning?.structuralPriceReferences ?? [];
  const potentialReactionReferences = primaryPlanning?.potentialReactionReferences ?? [];
  const reassessmentRequired = input.contextTransition?.reassessment.required === true;
  const reassessmentReason = input.contextTransition?.reassessment.reason ?? "No context transition reassessment signal.";
  const planningStatus = resolvePlanningStatus(
    primaryPlanning,
    reassessmentRequired,
    structuralPriceReferences.length > 0 || potentialReactionReferences.some((r) => r.price != null)
  );
  const marketContext = {
    evaluationPrice: evalPrice,
    htfTimeframeId: ms.htfTimeframeId,
    ltfTimeframeId: ms.ltfTimeframeId,
    htfTrend: ms.htfTrend,
    ltfTrend: ms.ltfTrend,
    structureAlignment: ms.structureAlignment,
    primaryScenarioFamily: ms.primaryScenarioFamily,
    alternativeScenarioFamily: ms.alternativeScenarioFamily,
    marketLocation: dc.marketLocationSection.ltfClassification ?? dc.marketLocationSection.htfClassification,
    contextTransitionState: input.contextTransition?.state ?? null
  };
  const candidatePlanningReference = candidatePlanningRef(evalPrice);
  const primarySide = primaryPlanning?.planningSide ?? "UNRESOLVED";
  const riskReward = computeRiskReward(
    candidatePlanningReference.price,
    primarySide,
    primaryPlanning?.structuralInvalidation ?? {
      status: "NOT_ESTABLISHED",
      side: "NONE",
      referencePrice: null,
      pivotIndex: null,
      candidateCount: 0,
      descriptiveNote: "",
      candidates: []
    },
    potentialReactionReferences
  );
  const unresolved = [];
  if (candidatePlanningReference.kind === "NOT_ESTABLISHED") {
    unresolved.push({
      code: "EVALUATION_PRICE_NOT_ESTABLISHED",
      message: "Planning reference price requires evaluation price input."
    });
  }
  for (const u of dc.unresolved) {
    unresolved.push({ code: u.code, message: u.message });
  }
  unresolved.sort((a, b) => a.code.localeCompare(b.code));
  const ctx = {
    schemaVersion: MARKET_STRUCTURE_TRADE_PLANNING_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_TRADE_PLANNING_CONTEXT_RULE_ID,
    marketContext,
    primaryPlanning,
    alternativePlanning,
    candidatePlanningReference,
    structuralPriceReferences,
    potentialReactionReferences,
    riskReward,
    planningStatus,
    reassessment: {
      required: reassessmentRequired,
      reason: reassessmentReason,
      source: reassessmentRequired ? "MSL20_CONTEXT_TRANSITION" : "NONE"
    },
    limitations: [
      "Trade planning context is descriptive research output only \u2014 not a trading signal or automated execution.",
      ...dc.limitations
    ],
    researchFlags: ["RESEARCH_ONLY", "PLANNING_CONTEXT_ONLY", ...dc.researchFlags],
    unresolved
  };
  assertNoForbiddenTradePlanningContextKeys(ctx);
  assertNoForbiddenTradePlanningContextTokens(JSON.stringify(ctx));
  return ctx;
}

// src/browser/market-structure-ui-trade-planning-context.ts
var DISCLAIMER4 = "RESEARCH / PLANNING CONTEXT ONLY \xB7 No automated trade \xB7 No signal \xB7 No prediction \xB7 No guaranteed outcome.";
var IMPORTANT = "Planning references are descriptive structural references. They are not trading signals.";
function label5(s) {
  return s ? s.replace(/_/g, " ") : "\u2014";
}
function fmtPrice2(n) {
  if (n == null || !Number.isFinite(n)) return "\u2014";
  return n.toLocaleString(void 0, { minimumFractionDigits: 2, maximumFractionDigits: 8 });
}
function presentTradePlanningContextPanel(ctx) {
  if (!ctx) {
    return {
      disclaimer: DISCLAIMER4,
      researchBanner: "TRADE PLANNING CONTEXT",
      htfTrend: "\u2014",
      ltfTrend: "\u2014",
      primaryScenario: "\u2014",
      alternativeScenario: "\u2014",
      planningSide: "\u2014",
      structuralCondition: "\u2014",
      structuralConditionStatus: "\u2014",
      invalidationSummary: "\u2014",
      invalidationStatus: "\u2014",
      invalidationCandidates: [],
      currentPrice: "\u2014",
      planningReferenceKind: "\u2014",
      structuralReferences: [],
      potentialReactions: [],
      riskDistance: "\u2014",
      riskRewardRows: [],
      planningStatus: "\u2014",
      reassessmentRequired: false,
      reassessmentReason: "\u2014",
      alternativePlanningSide: "\u2014",
      alternativeCondition: "\u2014",
      importantNote: IMPORTANT
    };
  }
  const p = ctx.primaryPlanning;
  const a = ctx.alternativePlanning;
  const inv = p?.structuralInvalidation;
  const invalidationCandidates = inv?.candidates.map(
    (c) => `${c.kind.replace(/_/g, " ")} @ ${fmtPrice2(c.price)} \xB7 ${c.status.replace(/_/g, " ")}`
  ) ?? [];
  const structuralReferences = ctx.structuralPriceReferences.map(
    (r) => `${r.kind} @ ${fmtPrice2(r.price)} (${r.source.replace("MSL-9F_", "")})`
  );
  const potentialReactions = ctx.potentialReactionReferences.filter((r) => r.price != null).map((r) => `${r.kind} @ ${fmtPrice2(r.price)} \xB7 ${r.descriptiveNote}`);
  const riskRewardRows = ctx.riskReward.rows.map(
    (r) => `${r.targetKind} @ ${fmtPrice2(r.targetPrice)} \xB7 risk ${fmtPrice2(r.riskDistance)} \xB7 reward ${fmtPrice2(r.rewardDistance)} \xB7 R:R ${r.ratio ?? "\u2014"}`
  );
  return {
    disclaimer: DISCLAIMER4,
    researchBanner: "TRADE PLANNING CONTEXT",
    htfTrend: label5(ctx.marketContext.htfTrend),
    ltfTrend: label5(ctx.marketContext.ltfTrend),
    primaryScenario: label5(ctx.marketContext.primaryScenarioFamily),
    alternativeScenario: label5(ctx.marketContext.alternativeScenarioFamily),
    planningSide: label5(p?.planningSide),
    structuralCondition: p?.structuralCondition.descriptiveLabel ?? "\u2014",
    structuralConditionStatus: label5(p?.structuralCondition.status),
    invalidationSummary: inv?.descriptiveNote ?? "\u2014",
    invalidationStatus: label5(inv?.status),
    invalidationCandidates,
    currentPrice: fmtPrice2(ctx.candidatePlanningReference.price),
    planningReferenceKind: label5(ctx.candidatePlanningReference.kind),
    structuralReferences,
    potentialReactions,
    riskDistance: ctx.riskReward.riskDistanceStatus === "ESTABLISHED" ? fmtPrice2(ctx.riskReward.riskDistance) : "NOT ESTABLISHED",
    riskRewardRows,
    planningStatus: label5(ctx.planningStatus),
    reassessmentRequired: ctx.reassessment.required,
    reassessmentReason: ctx.reassessment.reason,
    alternativePlanningSide: label5(a?.planningSide),
    alternativeCondition: a?.structuralCondition.descriptiveLabel ?? "\u2014",
    importantNote: IMPORTANT
  };
}

// src/wave/market-structure/market-structure-structural-review-context-types.ts
var MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_RULE_ID = "MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_DESCRIPTIVE_V1";

// src/wave/market-structure/market-structure-structural-review-context-forbidden.ts
var FORBIDDEN_KEYS_LOWER4 = /* @__PURE__ */ new Set([
  "score",
  "signal",
  "probability",
  "prediction",
  "traderecommendation",
  "entry",
  "takeprofit",
  "stoploss",
  "expectancy",
  "profitability",
  "strategy",
  "edge",
  "confidence",
  "tradeready",
  "tradetrigger",
  "execute",
  "execution",
  "guaranteed",
  "profit",
  "profitable",
  "win",
  "entryorder"
]);
function assertNoForbiddenStructuralReviewContextKeys(payload) {
  walk4(payload, "");
}
function walk4(value, path) {
  if (value === null || typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      walk4(value[i], `${path}[${i}]`);
    }
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    const keyLower = key.toLowerCase();
    if (FORBIDDEN_KEYS_LOWER4.has(keyLower)) {
      throw new Error(`forbidden structural review context key: ${path ? `${path}.` : ""}${key}`);
    }
    walk4(child, path ? `${path}.${key}` : key);
  }
}
function assertNoForbiddenStructuralReviewContextTokens(json) {
  const forbidden = [
    '"BUY"',
    '"SELL"',
    '"LONG"',
    '"SHORT"',
    '"SIGNAL"',
    '"TRADE_READY"',
    '"TRADE_TRIGGER"',
    '"EXECUTE"',
    '"EXECUTION"',
    '"ENTRY"',
    '"ENTRY_ORDER"',
    '"TAKE_PROFIT"',
    '"STOP_LOSS"',
    '"GUARANTEED"',
    '"PROFITABLE"',
    '"PREDICTION"',
    '"PROBABILITY"',
    "Long a\xE7",
    "Short a\xE7",
    "i\u015Fleme gir"
  ];
  for (const token of forbidden) {
    if (json.includes(token)) {
      throw new Error(`forbidden token in structural review context: ${token}`);
    }
  }
}

// src/wave/market-structure/market-structure-structural-review-context.ts
var STATE_PRIORITY = {
  PRIMARY_CONTEXT_CHANGED: 1,
  COUNTER_CONTEXT_REVIEW: 2,
  INVALIDATION_CONTEXT_CHANGED: 3,
  STRUCTURAL_CONDITION_REVIEW: 4,
  LOCATION_CONTEXT_CHANGED: 5,
  PLANNING_REFERENCE_CHANGED: 6,
  REVIEW_REQUIRED: 7,
  NO_REVIEW_CHANGE: 8,
  CONTEXT_UNRESOLVED: 9,
  INITIAL: 10
};
var REASON_META = {
  HTF_TREND_CHANGED: {
    label: "HTF trend changed",
    buildDescription: (c) => `HTF trend changed from ${c.prevHtf ?? "UNRESOLVED"} to ${c.currHtf ?? "UNRESOLVED"}.`
  },
  LTF_TREND_CHANGED: {
    label: "LTF trend changed",
    buildDescription: (c) => `LTF trend changed from ${c.prevLtf ?? "UNRESOLVED"} to ${c.currLtf ?? "UNRESOLVED"}.`
  },
  PRIMARY_SCENARIO_CHANGED: {
    label: "Primary scenario changed",
    buildDescription: (c) => `Primary scenario changed from ${c.prevPrimary ?? "NOT ESTABLISHED"} to ${c.currPrimary ?? "NOT ESTABLISHED"}.`
  },
  ALTERNATIVE_CONTEXT_OBSERVED: {
    label: "Alternative context observed",
    buildDescription: () => "Alternative scenario structural evidence or status changed relative to the prior snapshot."
  },
  COUNTER_TRANSITION_OBSERVED: {
    label: "Counter transition observed",
    buildDescription: () => "A counter-direction LTF structural transition was observed against the current primary context."
  },
  SUPPORTING_TRANSITION_OBSERVED: {
    label: "Supporting transition observed",
    buildDescription: () => "A structural transition observation aligned with the primary scenario context was recorded."
  },
  STRUCTURAL_CONDITION_CHANGED: {
    label: "Structural condition changed",
    buildDescription: (c) => `Structural condition status changed from ${c.prevCondition ?? "NOT ESTABLISHED"} to ${c.currCondition ?? "NOT ESTABLISHED"}.`
  },
  INVALIDATION_REFERENCE_CHANGED: {
    label: "Invalidation reference changed",
    buildDescription: (c) => c.invalidationAmbiguous ? "Structural invalidation reference became ambiguous relative to the prior snapshot." : "Structural invalidation reference changed relative to the prior snapshot."
  },
  LOCATION_CHANGED: {
    label: "Market location changed",
    buildDescription: (c) => `Market location changed from ${c.prevLocation ?? "UNRESOLVED"} to ${c.currLocation ?? "UNRESOLVED"}.`
  },
  MTF_ALIGNMENT_CHANGED: {
    label: "MTF alignment changed",
    buildDescription: (c) => `Structure alignment changed from ${c.prevAlignment ?? "UNRESOLVED"} to ${c.currAlignment ?? "UNRESOLVED"}.`
  },
  PLANNING_REFERENCE_CHANGED: {
    label: "Planning reference changed",
    buildDescription: () => "Planning reference prices or reaction reference set changed."
  },
  EVIDENCE_CHANGED: {
    label: "Evidence changed",
    buildDescription: () => "New scenario evidence was recorded on the timeline."
  },
  REASSESSMENT_REQUIRED: {
    label: "Reassessment required",
    buildDescription: (c) => c.reassessmentReason ?? "Context transition reassessment flag is set."
  },
  CONTEXT_STABLE: {
    label: "Context stable",
    buildDescription: () => "No material structural context change was observed."
  },
  UNRESOLVED_CHANGE: {
    label: "Unresolved change",
    buildDescription: () => "Change could not be classified with available read-model inputs."
  }
};
function mapChangeCode2(code) {
  switch (code) {
    case "HTF_TREND_CHANGED":
      return "HTF trend changed";
    case "LTF_TREND_CHANGED":
      return "LTF trend changed";
    case "PRIMARY_CHANGED":
      return "Primary scenario changed";
    case "PRIMARY_STATUS_CHANGED":
      return "Primary status changed";
    case "ALTERNATIVE_CHANGED":
      return "Alternative changed";
    case "ALTERNATIVE_STATUS_CHANGED":
      return "Alternative status changed";
    case "ALTERNATIVE_ADDED":
      return "Alternative context became available";
    case "ALTERNATIVE_REMOVED":
      return "Alternative removed";
    case "MTF_ALIGNMENT_CHANGED":
      return "MTF alignment changed";
    case "INVALIDATION_CHANGED":
      return "Invalidation changed";
    case "EVIDENCE_ADDED":
      return "Evidence added";
    case "EVIDENCE_REMOVED":
      return "Evidence removed";
    case "LIQUIDITY_CONTEXT_CHANGED":
      return "Liquidity context changed";
    case "INITIAL_SNAPSHOT":
      return null;
    default:
      return String(code).replace(/_/g, " ").toLowerCase();
  }
}
function snapshotFromDecision(decision, planning) {
  const ms = decision.marketState;
  const loc = decision.marketLocationSection;
  const primaryPlan = planning?.primaryPlanning;
  return {
    htfTrend: ms.htfTrend,
    ltfTrend: ms.ltfTrend,
    primaryScenarioFamily: ms.primaryScenarioFamily,
    primaryScenarioStatus: ms.primaryScenarioStatus,
    alternativeScenarioFamily: ms.alternativeScenarioFamily,
    alternativeScenarioStatus: ms.alternativeScenarioStatus,
    structureAlignment: ms.structureAlignment,
    marketLocation: loc.ltfClassification ?? loc.htfClassification ?? ms.currentMarketLocationSummary,
    structuralConditionStatus: primaryPlan?.structuralCondition.status ?? null,
    structuralConditionLabel: primaryPlan?.structuralCondition.descriptiveLabel ?? null,
    invalidationStatus: primaryPlan?.structuralInvalidation.status ?? null,
    planningReferenceKind: planning?.candidatePlanningReference.kind ?? null
  };
}
function planningFingerprint(plan) {
  if (!plan) {
    return "";
  }
  const p = plan.primaryPlanning;
  const inv = p?.structuralInvalidation;
  const invPart = inv ? `${inv.status}|${inv.candidateCount}|${inv.referencePrice}|${inv.candidates.map((c) => `${c.kind}:${c.price}`).join(",")}` : "";
  const reactions = plan.potentialReactionReferences.map((r) => `${r.referenceId}:${r.price}`).sort().join("|");
  const cond = p?.structuralCondition.status ?? "";
  const cand = `${plan.candidatePlanningReference.kind}:${plan.candidatePlanningReference.price}`;
  return `${cond}#${invPart}#${reactions}#${cand}`;
}
function invalidationAmbiguityIncreased(prev, curr) {
  const pCount = prev?.primaryPlanning?.structuralInvalidation.candidateCount ?? 0;
  const cCount = curr?.primaryPlanning?.structuralInvalidation.candidateCount ?? 0;
  const pStatus = prev?.primaryPlanning?.structuralInvalidation.status ?? "";
  const cStatus = curr?.primaryPlanning?.structuralInvalidation.status ?? "";
  return cCount > pCount || cStatus.includes("AMBIGUOUS") && !pStatus.includes("AMBIGUOUS") || curr?.planningStatus === "STRUCTURAL_REFERENCE_AMBIGUOUS";
}
function targetsForCode(code) {
  switch (code) {
    case "HTF_TREND_CHANGED":
      return ["HTF_STRUCTURE", "SCENARIO", "MTF_ALIGNMENT"];
    case "LTF_TREND_CHANGED":
      return ["LTF_STRUCTURE", "SCENARIO", "MTF_ALIGNMENT"];
    case "PRIMARY_SCENARIO_CHANGED":
      return ["SCENARIO", "HTF_STRUCTURE", "LTF_STRUCTURE", "PLANNING_CONTEXT"];
    case "ALTERNATIVE_CONTEXT_OBSERVED":
      return ["SCENARIO", "ALTERNATIVE_CONTEXT", "LTF_STRUCTURE"];
    case "COUNTER_TRANSITION_OBSERVED":
      return ["SCENARIO", "LTF_STRUCTURE", "ALTERNATIVE_CONTEXT", "PLANNING_CONTEXT"];
    case "SUPPORTING_TRANSITION_OBSERVED":
      return ["SCENARIO", "LTF_STRUCTURE", "STRUCTURAL_CONDITION", "PLANNING_CONTEXT"];
    case "STRUCTURAL_CONDITION_CHANGED":
      return ["STRUCTURAL_CONDITION", "LTF_STRUCTURE", "PLANNING_REFERENCES"];
    case "INVALIDATION_REFERENCE_CHANGED":
      return ["INVALIDATION_REFERENCE", "PLANNING_REFERENCES", "SCENARIO"];
    case "LOCATION_CHANGED":
      return ["MARKET_LOCATION", "SCENARIO"];
    case "MTF_ALIGNMENT_CHANGED":
      return ["MTF_ALIGNMENT", "HTF_STRUCTURE", "LTF_STRUCTURE"];
    case "PLANNING_REFERENCE_CHANGED":
      return ["PLANNING_REFERENCES", "PLANNING_CONTEXT"];
    case "EVIDENCE_CHANGED":
      return ["SCENARIO", "LTF_STRUCTURE"];
    case "REASSESSMENT_REQUIRED":
      return ["SCENARIO", "PLANNING_CONTEXT", "LTF_STRUCTURE"];
    default:
      return ["SCENARIO"];
  }
}
function stateForCode(code) {
  switch (code) {
    case "PRIMARY_SCENARIO_CHANGED":
      return "PRIMARY_CONTEXT_CHANGED";
    case "COUNTER_TRANSITION_OBSERVED":
      return "COUNTER_CONTEXT_REVIEW";
    case "INVALIDATION_REFERENCE_CHANGED":
      return "INVALIDATION_CONTEXT_CHANGED";
    case "STRUCTURAL_CONDITION_CHANGED":
      return "STRUCTURAL_CONDITION_REVIEW";
    case "LOCATION_CHANGED":
      return "LOCATION_CONTEXT_CHANGED";
    case "PLANNING_REFERENCE_CHANGED":
      return "PLANNING_REFERENCE_CHANGED";
    case "ALTERNATIVE_CONTEXT_OBSERVED":
      return "COUNTER_CONTEXT_REVIEW";
    case "SUPPORTING_TRANSITION_OBSERVED":
      return "STRUCTURAL_CONDITION_REVIEW";
    case "HTF_TREND_CHANGED":
    case "LTF_TREND_CHANGED":
    case "MTF_ALIGNMENT_CHANGED":
    case "EVIDENCE_CHANGED":
    case "REASSESSMENT_REQUIRED":
      return "REVIEW_REQUIRED";
    default:
      return "REVIEW_REQUIRED";
  }
}
function detectItems(input) {
  const items = [];
  const prev = input.previousDecisionContext;
  const curr = input.currentDecisionContext;
  if (!prev) {
    return items;
  }
  const prevMs = prev.marketState;
  const currMs = curr.marketState;
  const reasonCtx = {
    prevHtf: prevMs.htfTrend,
    currHtf: currMs.htfTrend,
    prevLtf: prevMs.ltfTrend,
    currLtf: currMs.ltfTrend,
    prevPrimary: prevMs.primaryScenarioFamily,
    currPrimary: currMs.primaryScenarioFamily,
    prevCondition: input.previousTradePlanningContext?.primaryPlanning?.structuralCondition.status ?? null,
    currCondition: input.currentTradePlanningContext?.primaryPlanning?.structuralCondition.status ?? null,
    prevLocation: prev.marketLocationSection.ltfClassification ?? prev.marketLocationSection.htfClassification,
    currLocation: curr.marketLocationSection.ltfClassification ?? curr.marketLocationSection.htfClassification,
    prevAlignment: prevMs.structureAlignment,
    currAlignment: currMs.structureAlignment,
    invalidationAmbiguous: invalidationAmbiguityIncreased(
      input.previousTradePlanningContext,
      input.currentTradePlanningContext
    ),
    reassessmentReason: input.currentContextTransition?.reassessment.reason ?? input.currentTradePlanningContext?.reassessment.reason ?? null
  };
  const push = (code) => {
    items.push({
      code,
      state: stateForCode(code),
      targets: targetsForCode(code)
    });
  };
  if (prevMs.htfTrend !== currMs.htfTrend) {
    push("HTF_TREND_CHANGED");
  }
  if (prevMs.ltfTrend !== currMs.ltfTrend) {
    push("LTF_TREND_CHANGED");
  }
  if (prevMs.primaryScenarioFamily !== currMs.primaryScenarioFamily) {
    push("PRIMARY_SCENARIO_CHANGED");
  }
  if (prevMs.structureAlignment !== currMs.structureAlignment) {
    push("MTF_ALIGNMENT_CHANGED");
  }
  const prevLoc = reasonCtx.prevLocation;
  const currLoc = reasonCtx.currLocation;
  if (prevLoc && currLoc && prevLoc !== currLoc) {
    push("LOCATION_CHANGED");
  }
  const transitionState = input.currentContextTransition?.state;
  if (transitionState === "COUNTER_TRANSITION_OBSERVED") {
    push("COUNTER_TRANSITION_OBSERVED");
  }
  if (transitionState === "SUPPORTING_TRANSITION_OBSERVED") {
    push("SUPPORTING_TRANSITION_OBSERVED");
  }
  if (transitionState === "ALTERNATIVE_CONTEXT_OBSERVED") {
    push("ALTERNATIVE_CONTEXT_OBSERVED");
  }
  const reassessment = input.currentContextTransition?.reassessment.required === true || input.currentTradePlanningContext?.reassessment.required === true;
  if (reassessment) {
    push("REASSESSMENT_REQUIRED");
  }
  const prevCond = reasonCtx.prevCondition;
  const currCond = reasonCtx.currCondition;
  if (prevCond && currCond && prevCond !== currCond) {
    push("STRUCTURAL_CONDITION_CHANGED");
  } else if (prevCond === "NOT_OBSERVED" && currCond === "OBSERVED") {
    push("STRUCTURAL_CONDITION_CHANGED");
  }
  const prevInv = input.previousTradePlanningContext?.primaryPlanning?.structuralInvalidation;
  const currInv = input.currentTradePlanningContext?.primaryPlanning?.structuralInvalidation;
  if (prevInv && currInv) {
    const invChanged = prevInv.status !== currInv.status || prevInv.referencePrice !== currInv.referencePrice || prevInv.candidateCount !== currInv.candidateCount;
    if (invChanged || reasonCtx.invalidationAmbiguous) {
      push("INVALIDATION_REFERENCE_CHANGED");
    }
  }
  const prevFp = planningFingerprint(input.previousTradePlanningContext);
  const currFp = planningFingerprint(input.currentTradePlanningContext);
  if (prevFp && currFp && prevFp !== currFp) {
    const alreadyInv = items.some((i) => i.code === "INVALIDATION_REFERENCE_CHANGED") || items.some((i) => i.code === "STRUCTURAL_CONDITION_CHANGED");
    if (!alreadyInv) {
      push("PLANNING_REFERENCE_CHANGED");
    }
  }
  if (curr.timeline.evidenceAdded.length > 0) {
    const onlyEvidence = items.length === 0 && curr.timeline.changeCodes.some((c) => c === "EVIDENCE_ADDED" || c === "EVIDENCE_REMOVED");
    if (onlyEvidence || curr.timeline.evidenceAdded.length > 0) {
      const hasStructuralEvidence = curr.timeline.evidenceAdded.some(
        (e) => e.includes("TRANSITION") || e.includes("COUNTER")
      );
      if (hasStructuralEvidence && !items.some((i) => i.code.includes("TRANSITION"))) {
        push("EVIDENCE_CHANGED");
      }
    }
  }
  return items;
}
function pickState(items) {
  if (!items.length) {
    return "NO_REVIEW_CHANGE";
  }
  let best = "NO_REVIEW_CHANGE";
  let bestP = STATE_PRIORITY.NO_REVIEW_CHANGE;
  for (const item of items) {
    const p = STATE_PRIORITY[item.state];
    if (p < bestP) {
      bestP = p;
      best = item.state;
    }
  }
  return best;
}
function buildWhatChanged(input) {
  const changes = [];
  const timeline = input.currentDecisionContext.timeline;
  for (const code of timeline.changeCodes) {
    const mapped = mapChangeCode2(code);
    if (mapped) {
      changes.push(mapped);
    }
  }
  for (const line of timeline.whatChanged) {
    if (!changes.includes(line)) {
      changes.push(line);
    }
  }
  const prev = input.previousDecisionContext;
  const curr = input.currentDecisionContext;
  if (prev) {
    const p = prev.marketState;
    const c = curr.marketState;
    if (p.htfTrend !== c.htfTrend) {
      changes.push(`HTF trend: ${p.htfTrend ?? "UNRESOLVED"} \u2192 ${c.htfTrend ?? "UNRESOLVED"}`);
    }
    if (p.ltfTrend !== c.ltfTrend) {
      changes.push(`LTF trend: ${p.ltfTrend ?? "UNRESOLVED"} \u2192 ${c.ltfTrend ?? "UNRESOLVED"}`);
    }
    if (p.primaryScenarioFamily !== c.primaryScenarioFamily) {
      changes.push(
        `Primary: ${p.primaryScenarioFamily ?? "NOT ESTABLISHED"} \u2192 ${c.primaryScenarioFamily ?? "NOT ESTABLISHED"}`
      );
    }
    const prevCond = input.previousTradePlanningContext?.primaryPlanning?.structuralCondition.status ?? null;
    const currCond = input.currentTradePlanningContext?.primaryPlanning?.structuralCondition.status ?? null;
    if (prevCond && currCond && prevCond !== currCond) {
      changes.push(`Structural condition: ${prevCond} \u2192 ${currCond}`);
    }
    const prevLoc = prev.marketLocationSection.ltfClassification;
    const currLoc = curr.marketLocationSection.ltfClassification;
    if (prevLoc && currLoc && prevLoc !== currLoc) {
      changes.push(`Location: ${prevLoc} \u2192 ${currLoc}`);
    }
  }
  return [...new Set(changes)].sort((a, b) => a.localeCompare(b));
}
function buildComparison(prevSnap, currSnap) {
  const fields = [];
  const add = (field, previous, current) => {
    if (previous !== current) {
      fields.push({ field, previous, current });
    }
  };
  if (prevSnap) {
    add("HTF", prevSnap.htfTrend, currSnap.htfTrend);
    add("LTF", prevSnap.ltfTrend, currSnap.ltfTrend);
    add("Primary", prevSnap.primaryScenarioFamily, currSnap.primaryScenarioFamily);
    add("Primary status", prevSnap.primaryScenarioStatus, currSnap.primaryScenarioStatus);
    add("Alternative", prevSnap.alternativeScenarioFamily, currSnap.alternativeScenarioFamily);
    add("Structural condition", prevSnap.structuralConditionStatus, currSnap.structuralConditionStatus);
    add("Location", prevSnap.marketLocation, currSnap.marketLocation);
    add("Invalidation", prevSnap.invalidationStatus, currSnap.invalidationStatus);
    add("MTF alignment", prevSnap.structureAlignment, currSnap.structureAlignment);
  }
  return fields;
}
function priorityForState(state) {
  switch (state) {
    case "PRIMARY_CONTEXT_CHANGED":
    case "COUNTER_CONTEXT_REVIEW":
      return "IMPORTANT";
    case "LOCATION_CONTEXT_CHANGED":
    case "PLANNING_REFERENCE_CHANGED":
    case "INVALIDATION_CONTEXT_CHANGED":
    case "STRUCTURAL_CONDITION_REVIEW":
    case "REVIEW_REQUIRED":
      return "NORMAL";
    case "NO_REVIEW_CHANGE":
    case "INITIAL":
      return "NONE";
    default:
      return "NORMAL";
  }
}
function buildWhyReview(reasons, state) {
  if (state === "NO_REVIEW_CHANGE") {
    return ["No material structural context change was observed."];
  }
  if (state === "INITIAL") {
    return ["Initial evaluation; no previous structural context snapshot for comparison."];
  }
  const lines = reasons.map((r) => {
    if (r.code === "CONTEXT_STABLE") {
      return r.description;
    }
    const desc = r.description.endsWith(".") ? r.description.slice(0, -1) : r.description;
    return `Review is required because ${desc.charAt(0).toLowerCase()}${desc.slice(1)}.`;
  });
  return [...new Set(lines)].sort((a, b) => a.localeCompare(b));
}
function buildMarketStructureStructuralReviewContext(input) {
  const unresolved = [];
  const limitations = [];
  const researchFlags = [
    "RESEARCH_REVIEW_CONTEXT_ONLY",
    "NO_TRADING_SIGNAL",
    "NO_PREDICTION",
    "NO_ENTRY_EXIT"
  ];
  const currDecision = input.currentDecisionContext;
  if (!currDecision?.marketState) {
    unresolved.push({ code: "CURRENT_DECISION_MISSING", message: "Current decision context is unavailable." });
  }
  const currentSnap = snapshotFromDecision(currDecision, input.currentTradePlanningContext);
  const previousSnap = input.previousDecisionContext ? snapshotFromDecision(input.previousDecisionContext, input.previousTradePlanningContext) : null;
  const timelineAvailable = currDecision.timeline.availability === "ACTIVE";
  if (!input.previousDecisionContext) {
    const reviewEvent2 = {
      required: false,
      state: "INITIAL",
      priority: "NONE",
      reasons: [],
      whatChanged: [],
      why: ["Initial evaluation; no previous structural context snapshot for comparison."],
      reviewTargets: [],
      previous: null,
      current: currentSnap
    };
    const out2 = {
      schemaVersion: MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_SCHEMA_VERSION,
      ruleId: MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_RULE_ID,
      reviewEvent: reviewEvent2,
      primaryScenarioFamily: currentSnap.primaryScenarioFamily,
      primaryScenarioStatus: currentSnap.primaryScenarioStatus,
      alternativeScenarioFamily: currentSnap.alternativeScenarioFamily,
      alternativeScenarioStatus: currentSnap.alternativeScenarioStatus,
      comparison: [],
      timelineAvailable,
      reassessmentRequired: false,
      reassessmentReason: null,
      limitations,
      researchFlags,
      unresolved
    };
    assertNoForbiddenStructuralReviewContextKeys(out2);
    assertNoForbiddenStructuralReviewContextTokens(JSON.stringify(out2));
    return out2;
  }
  if (!currDecision.primary.present && !currentSnap.primaryScenarioFamily) {
    const reviewEvent2 = {
      required: false,
      state: "CONTEXT_UNRESOLVED",
      priority: "NORMAL",
      reasons: [
        {
          code: "UNRESOLVED_CHANGE",
          label: REASON_META.UNRESOLVED_CHANGE.label,
          description: REASON_META.UNRESOLVED_CHANGE.buildDescription({})
        }
      ],
      whatChanged: [],
      why: ["Structural review context is unresolved because the current decision context is incomplete."],
      reviewTargets: ["SCENARIO"],
      previous: previousSnap,
      current: currentSnap
    };
    const out2 = {
      schemaVersion: MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_SCHEMA_VERSION,
      ruleId: MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_RULE_ID,
      reviewEvent: reviewEvent2,
      primaryScenarioFamily: currentSnap.primaryScenarioFamily,
      primaryScenarioStatus: currentSnap.primaryScenarioStatus,
      alternativeScenarioFamily: currentSnap.alternativeScenarioFamily,
      alternativeScenarioStatus: currentSnap.alternativeScenarioStatus,
      comparison: buildComparison(previousSnap, currentSnap),
      timelineAvailable,
      reassessmentRequired: false,
      reassessmentReason: null,
      limitations,
      researchFlags,
      unresolved: [
        ...unresolved,
        { code: "PARTIAL_CURRENT", message: "Current decision context primary section is not established." }
      ]
    };
    assertNoForbiddenStructuralReviewContextKeys(out2);
    assertNoForbiddenStructuralReviewContextTokens(JSON.stringify(out2));
    return out2;
  }
  const reasonCtx = {
    prevHtf: previousSnap?.htfTrend ?? null,
    currHtf: currentSnap.htfTrend,
    prevLtf: previousSnap?.ltfTrend ?? null,
    currLtf: currentSnap.ltfTrend,
    prevPrimary: previousSnap?.primaryScenarioFamily ?? null,
    currPrimary: currentSnap.primaryScenarioFamily,
    prevCondition: previousSnap?.structuralConditionStatus ?? null,
    currCondition: currentSnap.structuralConditionStatus,
    prevLocation: previousSnap?.marketLocation ?? null,
    currLocation: currentSnap.marketLocation,
    prevAlignment: previousSnap?.structureAlignment ?? null,
    currAlignment: currentSnap.structureAlignment,
    invalidationAmbiguous: invalidationAmbiguityIncreased(
      input.previousTradePlanningContext,
      input.currentTradePlanningContext
    ),
    reassessmentReason: input.currentContextTransition?.reassessment.reason ?? input.currentTradePlanningContext?.reassessment.reason ?? null
  };
  const detected = detectItems(input);
  let state = pickState(detected);
  const whatChanged = buildWhatChanged(input);
  if (detected.length === 0 && whatChanged.length === 0) {
    state = "NO_REVIEW_CHANGE";
  }
  const reasonCodes = detected.length ? [...new Set(detected.map((d) => d.code))] : state === "NO_REVIEW_CHANGE" ? ["CONTEXT_STABLE"] : ["UNRESOLVED_CHANGE"];
  const reasons = reasonCodes.map((code) => ({
    code,
    label: REASON_META[code].label,
    description: REASON_META[code].buildDescription(reasonCtx)
  }));
  const reviewTargets = [
    ...new Set(detected.flatMap((d) => d.targets))
  ].sort();
  const reviewRequired = state !== "NO_REVIEW_CHANGE" && state !== "INITIAL" && state !== "CONTEXT_UNRESOLVED" && reasonCodes.some((c) => c !== "CONTEXT_STABLE");
  const reassessmentRequired = input.currentContextTransition?.reassessment.required === true || input.currentTradePlanningContext?.reassessment.required === true;
  const reviewEvent = {
    required: reviewRequired,
    state,
    priority: priorityForState(state),
    reasons,
    whatChanged,
    why: buildWhyReview(reasons, state),
    reviewTargets,
    previous: previousSnap,
    current: currentSnap
  };
  const out = {
    schemaVersion: MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_STRUCTURAL_REVIEW_CONTEXT_RULE_ID,
    reviewEvent,
    primaryScenarioFamily: currentSnap.primaryScenarioFamily,
    primaryScenarioStatus: currentSnap.primaryScenarioStatus,
    alternativeScenarioFamily: currentSnap.alternativeScenarioFamily,
    alternativeScenarioStatus: currentSnap.alternativeScenarioStatus,
    comparison: buildComparison(previousSnap, currentSnap),
    timelineAvailable,
    reassessmentRequired,
    reassessmentReason: reasonCtx.reassessmentReason,
    limitations,
    researchFlags,
    unresolved
  };
  assertNoForbiddenStructuralReviewContextKeys(out);
  assertNoForbiddenStructuralReviewContextTokens(JSON.stringify(out));
  return out;
}

// src/browser/market-structure-ui-structural-review-context.ts
var DISCLAIMER5 = "RESEARCH / REVIEW CONTEXT ONLY \xB7 NO TRADING SIGNAL \xB7 NO PREDICTION \xB7 NO ENTRY / EXIT \xB7 NO AUTOMATED TRADE";
var IMPORTANT2 = "Review required describes descriptive structural change only. It is not a trade signal or entry instruction.";
function label6(s) {
  return s ? s.replace(/_/g, " ") : "\u2014";
}
function presentStructuralReviewContextPanel(ctx) {
  if (!ctx) {
    return {
      disclaimer: DISCLAIMER5,
      researchBanner: "STRUCTURAL REVIEW CONTEXT",
      state: "\u2014",
      reviewRequired: false,
      reviewPriority: "\u2014",
      htfTrend: "\u2014",
      ltfTrend: "\u2014",
      primaryScenario: "\u2014",
      primaryStatus: "\u2014",
      alternativeScenario: "\u2014",
      alternativeStatus: "\u2014",
      whyReview: [],
      whatChanged: [],
      reviewTargets: [],
      comparisonRows: [],
      previousHtf: "\u2014",
      currentHtf: "\u2014",
      previousLtf: "\u2014",
      currentLtf: "\u2014",
      previousPrimary: "\u2014",
      currentPrimary: "\u2014",
      previousLocation: "\u2014",
      currentLocation: "\u2014",
      previousCondition: "\u2014",
      currentCondition: "\u2014",
      reassessmentRequired: false,
      reassessmentReason: "\u2014",
      timelineAvailable: false,
      reasons: [],
      importantNote: IMPORTANT2
    };
  }
  const ev = ctx.reviewEvent;
  const prev = ev.previous;
  const curr = ev.current;
  return {
    disclaimer: DISCLAIMER5,
    researchBanner: "STRUCTURAL REVIEW CONTEXT",
    state: label6(ev.state),
    reviewRequired: ev.required,
    reviewPriority: label6(ev.priority),
    htfTrend: label6(curr.htfTrend),
    ltfTrend: label6(curr.ltfTrend),
    primaryScenario: label6(ctx.primaryScenarioFamily),
    primaryStatus: label6(ctx.primaryScenarioStatus),
    alternativeScenario: label6(ctx.alternativeScenarioFamily),
    alternativeStatus: label6(ctx.alternativeScenarioStatus),
    whyReview: [...ev.why],
    whatChanged: [...ev.whatChanged],
    reviewTargets: ev.reviewTargets.map((t) => label6(t)),
    comparisonRows: ctx.comparison.map((r) => ({
      field: r.field,
      previous: label6(r.previous),
      current: label6(r.current)
    })),
    previousHtf: label6(prev?.htfTrend),
    currentHtf: label6(curr.htfTrend),
    previousLtf: label6(prev?.ltfTrend),
    currentLtf: label6(curr.ltfTrend),
    previousPrimary: label6(prev?.primaryScenarioFamily),
    currentPrimary: label6(curr.primaryScenarioFamily),
    previousLocation: label6(prev?.marketLocation),
    currentLocation: label6(curr.marketLocation),
    previousCondition: label6(prev?.structuralConditionStatus),
    currentCondition: label6(curr.structuralConditionStatus),
    reassessmentRequired: ctx.reassessmentRequired,
    reassessmentReason: ctx.reassessmentReason ?? "\u2014",
    timelineAvailable: ctx.timelineAvailable,
    reasons: ev.reasons.map((r) => ({
      code: r.code,
      label: r.label,
      description: r.description
    })),
    importantNote: IMPORTANT2
  };
}

// src/wave/market-structure/market-structure-structural-alert-candidate-context-types.ts
var MARKET_STRUCTURE_STRUCTURAL_ALERT_CANDIDATE_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_STRUCTURAL_ALERT_CANDIDATE_CONTEXT_RULE_ID = "MARKET_STRUCTURE_STRUCTURAL_ALERT_CANDIDATE_CONTEXT_DESCRIPTIVE_V1";

// src/wave/market-structure/market-structure-structural-alert-candidate-context-forbidden.ts
var FORBIDDEN_KEYS_LOWER5 = /* @__PURE__ */ new Set([
  "score",
  "signal",
  "probability",
  "prediction",
  "traderecommendation",
  "entry",
  "takeprofit",
  "stoploss",
  "expectancy",
  "profitability",
  "strategy",
  "edge",
  "confidence",
  "tradeready",
  "tradetrigger",
  "execute",
  "execution",
  "guaranteed",
  "profit",
  "profitable",
  "win",
  "entryorder"
]);
function assertNoForbiddenStructuralAlertCandidateContextKeys(payload) {
  walk5(payload, "");
}
function walk5(value, path) {
  if (value === null || typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      walk5(value[i], `${path}[${i}]`);
    }
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    const keyLower = key.toLowerCase();
    if (FORBIDDEN_KEYS_LOWER5.has(keyLower)) {
      throw new Error(`forbidden structural alert candidate context key: ${path ? `${path}.` : ""}${key}`);
    }
    walk5(child, path ? `${path}.${key}` : key);
  }
}
function assertNoForbiddenStructuralAlertCandidateContextTokens(json) {
  const forbidden = [
    '"BUY"',
    '"SELL"',
    '"LONG"',
    '"SHORT"',
    '"SIGNAL"',
    '"TRADE_READY"',
    '"TRADE_TRIGGER"',
    '"EXECUTE"',
    '"EXECUTION"',
    '"ENTRY"',
    '"ENTRY_ORDER"',
    '"TAKE_PROFIT"',
    '"STOP_LOSS"',
    '"GUARANTEED"',
    '"PROFITABLE"',
    '"PREDICTION"',
    '"PROBABILITY"'
  ];
  for (const token of forbidden) {
    if (json.includes(token)) {
      throw new Error(`forbidden token in structural alert candidate context: ${token}`);
    }
  }
}

// src/wave/market-structure/market-structure-structural-alert-candidate-context.ts
var REASON_META2 = {
  PRIMARY_CONTEXT_CHANGED: {
    label: "Primary context changed",
    priority: "IMPORTANT",
    alertType: "STRUCTURAL_CONTEXT_CHANGE"
  },
  COUNTER_CONTEXT_OBSERVED: {
    label: "Counter context observed",
    priority: "IMPORTANT",
    alertType: "COUNTER_CONTEXT_CHANGE"
  },
  STRUCTURAL_CONDITION_OBSERVED: {
    label: "Structural condition observed",
    priority: "IMPORTANT",
    alertType: "STRUCTURAL_CONDITION_CHANGE"
  },
  INVALIDATION_CONTEXT_CHANGED: {
    label: "Invalidation context changed",
    priority: "IMPORTANT",
    alertType: "INVALIDATION_CONTEXT_CHANGE"
  },
  LOCATION_CONTEXT_CHANGED: {
    label: "Location context changed",
    priority: "NORMAL",
    alertType: "LOCATION_CONTEXT_CHANGE"
  },
  PLANNING_REFERENCE_CHANGED: {
    label: "Planning reference changed",
    priority: "NORMAL",
    alertType: "PLANNING_CONTEXT_CHANGE"
  },
  HTF_CONTEXT_CHANGED: {
    label: "HTF context changed",
    priority: "IMPORTANT",
    alertType: "STRUCTURAL_CONTEXT_CHANGE"
  },
  LTF_CONTEXT_CHANGED: {
    label: "LTF context changed",
    priority: "NORMAL",
    alertType: "STRUCTURAL_CONTEXT_CHANGE"
  },
  MTF_ALIGNMENT_CHANGED: {
    label: "MTF alignment changed",
    priority: "NORMAL",
    alertType: "MTF_CONTEXT_CHANGE"
  },
  REASSESSMENT_REQUIRED: {
    label: "Reassessment required",
    priority: "IMPORTANT",
    alertType: "STRUCTURAL_CONTEXT_CHANGE"
  },
  LIQUIDITY_CONTEXT_CHANGE: {
    label: "Liquidity context changed",
    priority: "NORMAL",
    alertType: "STRUCTURAL_CONTEXT_CHANGE"
  }
};
var PRIORITY_RANK = {
  IMPORTANT: 1,
  NORMAL: 2,
  NONE: 3
};
function mapReviewReasonToAlert(code) {
  switch (code) {
    case "PRIMARY_SCENARIO_CHANGED":
      return "PRIMARY_CONTEXT_CHANGED";
    case "COUNTER_TRANSITION_OBSERVED":
    case "ALTERNATIVE_CONTEXT_OBSERVED":
      return "COUNTER_CONTEXT_OBSERVED";
    case "STRUCTURAL_CONDITION_CHANGED":
    case "SUPPORTING_TRANSITION_OBSERVED":
      return "STRUCTURAL_CONDITION_OBSERVED";
    case "INVALIDATION_REFERENCE_CHANGED":
      return "INVALIDATION_CONTEXT_CHANGED";
    case "LOCATION_CHANGED":
      return "LOCATION_CONTEXT_CHANGED";
    case "PLANNING_REFERENCE_CHANGED":
      return "PLANNING_REFERENCE_CHANGED";
    case "HTF_TREND_CHANGED":
      return "HTF_CONTEXT_CHANGED";
    case "LTF_TREND_CHANGED":
      return "LTF_CONTEXT_CHANGED";
    case "MTF_ALIGNMENT_CHANGED":
      return "MTF_ALIGNMENT_CHANGED";
    case "REASSESSMENT_REQUIRED":
      return "REASSESSMENT_REQUIRED";
    case "EVIDENCE_CHANGED":
      return null;
    case "CONTEXT_STABLE":
    case "UNRESOLVED_CHANGE":
      return null;
    default:
      return null;
  }
}
function mapReviewStateToAlertReasons(review) {
  const codes = /* @__PURE__ */ new Set();
  for (const r of review.reviewEvent.reasons) {
    const mapped = mapReviewReasonToAlert(r.code);
    if (mapped) {
      codes.add(mapped);
    }
  }
  const state = review.reviewEvent.state;
  if (state === "PRIMARY_CONTEXT_CHANGED") {
    codes.add("PRIMARY_CONTEXT_CHANGED");
  }
  if (state === "COUNTER_CONTEXT_REVIEW") {
    codes.add("COUNTER_CONTEXT_OBSERVED");
  }
  if (state === "STRUCTURAL_CONDITION_REVIEW") {
    codes.add("STRUCTURAL_CONDITION_OBSERVED");
  }
  if (state === "INVALIDATION_CONTEXT_CHANGED") {
    codes.add("INVALIDATION_CONTEXT_CHANGED");
  }
  if (state === "LOCATION_CONTEXT_CHANGED") {
    codes.add("LOCATION_CONTEXT_CHANGED");
  }
  if (state === "PLANNING_REFERENCE_CHANGED") {
    codes.add("PLANNING_REFERENCE_CHANGED");
  }
  if (review.reassessmentRequired) {
    codes.add("REASSESSMENT_REQUIRED");
  }
  for (const line of review.reviewEvent.whatChanged) {
    if (line.toLowerCase().includes("liquidity")) {
      codes.add("LIQUIDITY_CONTEXT_CHANGE");
    }
  }
  return [...codes].sort();
}
function targetsForAlertReason(code) {
  switch (code) {
    case "PRIMARY_CONTEXT_CHANGED":
      return ["SCENARIO", "HTF_STRUCTURE", "LTF_STRUCTURE", "PLANNING_CONTEXT"];
    case "COUNTER_CONTEXT_OBSERVED":
      return ["SCENARIO", "LTF_STRUCTURE", "ALTERNATIVE_CONTEXT", "PLANNING_CONTEXT"];
    case "STRUCTURAL_CONDITION_OBSERVED":
      return ["STRUCTURAL_CONDITION", "LTF_STRUCTURE", "PLANNING_CONTEXT"];
    case "INVALIDATION_CONTEXT_CHANGED":
      return ["INVALIDATION_REFERENCE", "PLANNING_CONTEXT"];
    case "LOCATION_CONTEXT_CHANGED":
      return ["MARKET_LOCATION", "PLANNING_CONTEXT"];
    case "PLANNING_REFERENCE_CHANGED":
      return ["PLANNING_REFERENCES", "PLANNING_CONTEXT"];
    case "HTF_CONTEXT_CHANGED":
      return ["HTF_STRUCTURE", "SCENARIO", "MTF_ALIGNMENT"];
    case "LTF_CONTEXT_CHANGED":
      return ["LTF_STRUCTURE", "SCENARIO", "MTF_ALIGNMENT"];
    case "MTF_ALIGNMENT_CHANGED":
      return ["MTF_ALIGNMENT", "HTF_STRUCTURE", "LTF_STRUCTURE"];
    case "REASSESSMENT_REQUIRED":
      return ["SCENARIO", "PLANNING_CONTEXT", "LTF_STRUCTURE"];
    case "LIQUIDITY_CONTEXT_CHANGE":
      return ["LIQUIDITY_CONTEXT", "SCENARIO"];
    default:
      return ["SCENARIO"];
  }
}
function buildSnapshot(input, role) {
  const decision = role === "current" ? input.currentDecisionContext : input.previousDecisionContext;
  const planning = role === "current" ? input.currentTradePlanningContext : input.previousTradePlanningContext;
  const transition = role === "current" ? input.currentContextTransition : input.previousContextTransition;
  const timeline = role === "current" ? input.currentTimelineSnapshot : input.previousTimelineSnapshot;
  const review = role === "current" ? input.currentReviewContext : input.previousReviewContext;
  if (!decision && !review) {
    return null;
  }
  const ms = decision?.marketState;
  const snap = review?.reviewEvent.current;
  const prevSnap = review?.reviewEvent.previous;
  const useSnap = role === "current" ? snap : prevSnap;
  return {
    symbol: input.symbol ?? null,
    evaluationTimestamp: timeline?.evaluationTimestamp ?? null,
    evaluationBarIndex: timeline?.evaluationBarIndex ?? null,
    evaluationPrice: input.evaluationPrice ?? planning?.marketContext.evaluationPrice ?? null,
    htfTimeframeId: ms?.htfTimeframeId ?? null,
    ltfTimeframeId: ms?.ltfTimeframeId ?? null,
    htfTrend: useSnap?.htfTrend ?? ms?.htfTrend ?? null,
    ltfTrend: useSnap?.ltfTrend ?? ms?.ltfTrend ?? null,
    primaryScenarioFamily: useSnap?.primaryScenarioFamily ?? ms?.primaryScenarioFamily ?? null,
    primaryScenarioStatus: useSnap?.primaryScenarioStatus ?? ms?.primaryScenarioStatus ?? null,
    alternativeScenarioFamily: useSnap?.alternativeScenarioFamily ?? ms?.alternativeScenarioFamily ?? null,
    alternativeScenarioStatus: useSnap?.alternativeScenarioStatus ?? ms?.alternativeScenarioStatus ?? null,
    marketLocation: useSnap?.marketLocation ?? ms?.currentMarketLocationSummary ?? null,
    contextTransitionState: transition?.state ?? null,
    planningSide: planning?.primaryPlanning?.planningSide ?? null,
    structuralConditionStatus: useSnap?.structuralConditionStatus ?? planning?.primaryPlanning?.structuralCondition.status ?? null,
    reviewState: review?.reviewEvent.state ?? null
  };
}
function buildChanges2(input) {
  const review = input.currentReviewContext;
  const lines = review.comparison.map((c) => ({
    field: c.field,
    previous: c.previous,
    current: c.current
  }));
  const prev = review.reviewEvent.previous;
  const curr = review.reviewEvent.current;
  if (prev && lines.length === 0) {
    const add = (field, p, c) => {
      if ((p ?? null) !== (c ?? null)) {
        lines.push({ field, previous: p ?? null, current: c ?? null });
      }
    };
    add("HTF", prev.htfTrend, curr.htfTrend);
    add("LTF", prev.ltfTrend, curr.ltfTrend);
    add("Primary", prev.primaryScenarioFamily, curr.primaryScenarioFamily);
    add("Location", prev.marketLocation, curr.marketLocation);
    add("Structural condition", prev.structuralConditionStatus, curr.structuralConditionStatus);
  }
  return lines;
}
function invalidationFingerprint(planning) {
  const inv = planning?.primaryPlanning?.structuralInvalidation;
  if (!inv) {
    return "";
  }
  return `${inv.status}|${inv.candidateCount}|${inv.referencePrice}`;
}
function buildFingerprint(input, alertType, reasonCodes) {
  const symbol = input.symbol ?? "UNKNOWN";
  const bar = input.currentTimelineSnapshot?.evaluationBarIndex ?? "NA";
  const review = input.currentReviewContext;
  const curr = review.reviewEvent.current;
  const prev = review.reviewEvent.previous;
  const primaryDelta = `${prev?.primaryScenarioFamily ?? "\u2014"}>${curr.primaryScenarioFamily ?? "\u2014"}`;
  const changeCodes = (input.currentDecisionContext?.timeline.changeCodes ?? []).join(",");
  const inv = invalidationFingerprint(input.currentTradePlanningContext);
  return [
    alertType,
    symbol,
    `E=${bar}`,
    reasonCodes.join("+"),
    primaryDelta,
    curr.structuralConditionStatus ?? "",
    inv,
    curr.marketLocation ?? "",
    changeCodes
  ].join("|");
}
function pickAlertType(reasonCodes) {
  for (const code of reasonCodes) {
    const t = REASON_META2[code]?.alertType;
    if (t && t !== "STRUCTURAL_CONTEXT_CHANGE") {
      return t;
    }
  }
  return "STRUCTURAL_CONTEXT_CHANGE";
}
function pickPriority(reasonCodes) {
  let best = "NONE";
  let rank = PRIORITY_RANK.NONE;
  for (const code of reasonCodes) {
    const p = REASON_META2[code]?.priority ?? "NORMAL";
    const r = PRIORITY_RANK[p];
    if (r < rank) {
      rank = r;
      best = p;
    }
  }
  return reasonCodes.length ? best : "NONE";
}
function buildReasons2(codes, review) {
  const reviewByAlert = /* @__PURE__ */ new Map();
  for (const rr of review.reviewEvent.reasons) {
    const mapped = mapReviewReasonToAlert(rr.code);
    if (mapped && !reviewByAlert.has(mapped)) {
      reviewByAlert.set(mapped, rr.description);
    }
  }
  return codes.map((code) => ({
    code,
    label: REASON_META2[code].label,
    description: reviewByAlert.get(code) ?? review.reviewEvent.why.find((w) => w.toLowerCase().includes(code.replace(/_/g, " ").toLowerCase())) ?? REASON_META2[code].label
  }));
}
function buildSummary(symbol, reasons, review) {
  const sym = symbol ?? "Symbol";
  if (!reasons.length) {
    return `${sym}: No new structural alert candidate was observed.`;
  }
  const primary = reasons.find((r) => r.code === "PRIMARY_CONTEXT_CHANGED");
  if (primary) {
    return `${sym}: Primary scenario context changed. ${primary.description} Review required.`;
  }
  const counter = reasons.find((r) => r.code === "COUNTER_CONTEXT_OBSERVED");
  if (counter) {
    return `${sym}: Counter-direction structural evidence was observed. Review primary and alternative scenarios.`;
  }
  const cond = reasons.find((r) => r.code === "STRUCTURAL_CONDITION_OBSERVED");
  if (cond) {
    return `${sym}: Structural context changed. ${cond.description} Review the current scenario and planning context.`;
  }
  const first = reasons[0];
  return `${sym}: Structural context changed. ${first.description}`;
}
function unresolvedFromInput(input) {
  const u = [];
  if (!input.currentReviewContext) {
    u.push({ code: "REVIEW_MISSING", message: "Current structural review context is unavailable." });
  }
  if (input.currentReviewContext.reviewEvent.state === "CONTEXT_UNRESOLVED") {
    u.push({ code: "REVIEW_UNRESOLVED", message: "Structural review context is unresolved." });
  }
  return u;
}
function buildMarketStructureStructuralAlertCandidateContext(input) {
  const researchFlags = [
    "STRUCTURAL_ALERT_CANDIDATE_ONLY",
    "REVIEW_REQUIRED",
    "NO_TRADING_SIGNAL",
    "NO_PREDICTION",
    "NO_AUTOMATED_TRADE"
  ];
  const limitations = [];
  const unresolved = unresolvedFromInput(input);
  const review = input.currentReviewContext;
  const currentContext = buildSnapshot(input, "current");
  const previousContext = buildSnapshot(input, "previous");
  const changes = buildChanges2(input);
  const emptyTrigger = (state2, priority2 = "NONE") => ({
    isCandidate: false,
    state: state2,
    priority: priority2,
    alertType: null
  });
  if (!input.previousReviewContext && review.reviewEvent.state === "INITIAL") {
    const trigger2 = emptyTrigger("INITIAL");
    const out = assemble(input, trigger2, [], [], currentContext, previousContext, changes, "", unresolved, limitations, researchFlags);
    return out;
  }
  if (review.reviewEvent.state === "CONTEXT_UNRESOLVED" || unresolved.length > 0) {
    const trigger2 = emptyTrigger("CONTEXT_UNRESOLVED", "NORMAL");
    const out = assemble(input, trigger2, [], [], currentContext, previousContext, changes, "", unresolved, limitations, researchFlags);
    return out;
  }
  if (!review.reviewEvent.required || review.reviewEvent.state === "NO_REVIEW_CHANGE") {
    const trigger2 = emptyTrigger("NO_CANDIDATE");
    const out = assemble(
      input,
      trigger2,
      [],
      [],
      currentContext,
      previousContext,
      changes,
      "",
      unresolved,
      limitations,
      researchFlags,
      false,
      null,
      "NEW",
      true
    );
    return out;
  }
  let reasonCodes = mapReviewStateToAlertReasons(review);
  reasonCodes = reasonCodes.filter((c) => c !== "LIQUIDITY_CONTEXT_CHANGE" || changes.some((x) => x.field.toLowerCase().includes("liquidity")));
  if (!reasonCodes.length) {
    const trigger2 = emptyTrigger("NO_CANDIDATE");
    const out = assemble(input, trigger2, [], [], currentContext, previousContext, changes, "", unresolved, limitations, researchFlags);
    return out;
  }
  const alertType = pickAlertType(reasonCodes);
  const priority = pickPriority(reasonCodes);
  const fingerprint = buildFingerprint(input, alertType, reasonCodes);
  const reasons = buildReasons2(reasonCodes, review);
  const reviewTargets = [
    .../* @__PURE__ */ new Set([
      ...reasonCodes.flatMap((c) => targetsForAlertReason(c)),
      ...review.reviewEvent.reviewTargets
    ])
  ].sort();
  let state = "CANDIDATE";
  let suppressed = false;
  let suppressionReason = null;
  let lifecycle = "NEW";
  if (input.previousAlertFingerprint && input.previousAlertFingerprint === fingerprint) {
    state = "CANDIDATE_SUPPRESSED";
    suppressed = true;
    suppressionReason = "Same structural event fingerprint was already observed.";
    lifecycle = "SUPPRESSED";
  } else if (input.previousAlertFingerprint && input.previousAlertFingerprint !== fingerprint) {
    state = "CANDIDATE_UPDATED";
    lifecycle = "CANDIDATE";
  } else {
    lifecycle = "CANDIDATE";
  }
  const trigger = {
    isCandidate: state === "CANDIDATE" || state === "CANDIDATE_UPDATED",
    state,
    priority,
    alertType
  };
  return assemble(
    input,
    trigger,
    reasons,
    reviewTargets,
    currentContext,
    previousContext,
    changes,
    fingerprint,
    unresolved,
    limitations,
    researchFlags,
    suppressed,
    suppressionReason,
    lifecycle
  );
}
function assemble(input, trigger, reasons, reviewTargets, currentContext, previousContext, changes, fingerprint, unresolved, limitations, researchFlags, suppressed = false, suppressionReason = null, lifecycle = "NEW", noCandidateSummary = false) {
  const planning = input.currentTradePlanningContext;
  const summary = noCandidateSummary ? `${input.symbol ?? "Symbol"}: No new structural alert candidate was observed.` : buildSummary(input.symbol ?? null, reasons, input.currentReviewContext);
  const title = "STRUCTURAL REVIEW";
  const notificationContext = {
    title,
    summary,
    reasons: reasons.map((r) => r.description),
    reviewTargets: reviewTargets.map((t) => t.replace(/_/g, " "))
  };
  const notificationPayload = {
    channel: "STRUCTURAL_REVIEW",
    symbol: input.symbol ?? null,
    timestamp: currentContext.evaluationTimestamp,
    evaluationPrice: currentContext.evaluationPrice,
    title,
    summary,
    reasons: notificationContext.reasons,
    reviewTargets: notificationContext.reviewTargets,
    fingerprint
  };
  const out = {
    schemaVersion: MARKET_STRUCTURE_STRUCTURAL_ALERT_CANDIDATE_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_STRUCTURAL_ALERT_CANDIDATE_CONTEXT_RULE_ID,
    alertCandidate: trigger,
    trigger,
    currentContext,
    previousContext,
    changes,
    reasons,
    reviewTargets,
    planningContext: {
      planningSide: planning?.primaryPlanning?.planningSide ?? null,
      structuralConditionLabel: planning?.primaryPlanning?.structuralCondition.descriptiveLabel ?? null,
      structuralConditionStatus: planning?.primaryPlanning?.structuralCondition.status ?? null,
      invalidationStatus: planning?.primaryPlanning?.structuralInvalidation.status ?? null,
      planningStatus: planning?.planningStatus ?? null
    },
    deduplication: {
      fingerprint,
      suppressed,
      suppressionReason,
      lifecycle
    },
    notificationContext,
    notificationPayload,
    limitations,
    researchFlags,
    unresolved
  };
  assertNoForbiddenStructuralAlertCandidateContextKeys(out);
  assertNoForbiddenStructuralAlertCandidateContextTokens(JSON.stringify(out));
  return out;
}

// src/browser/market-structure-ui-structural-alert-candidate-context.ts
var DISCLAIMER6 = "STRUCTURAL ALERT CANDIDATE ONLY \xB7 REVIEW REQUIRED \xB7 NO TRADING SIGNAL \xB7 NO PREDICTION \xB7 NO AUTOMATED TRADE";
var IMPORTANT3 = "Alert candidate indicates a descriptive structural change worth opening the app to review. It is not a trade signal.";
function label7(s) {
  return s ? s.replace(/_/g, " ") : "\u2014";
}
function presentStructuralAlertCandidateContextPanel(ctx) {
  if (!ctx) {
    return {
      disclaimer: DISCLAIMER6,
      researchBanner: "STRUCTURAL ALERT CANDIDATE",
      state: "\u2014",
      isCandidate: false,
      priority: "\u2014",
      alertType: "\u2014",
      summary: "\u2014",
      whyLines: [],
      whatChanged: [],
      reviewTargets: [],
      currentHtf: "\u2014",
      currentLtf: "\u2014",
      currentPrimary: "\u2014",
      currentAlternative: "\u2014",
      planningSide: "\u2014",
      planningStatus: "\u2014",
      structuralCondition: "\u2014",
      fingerprint: "\u2014",
      suppressed: false,
      suppressionReason: "\u2014",
      notificationTitle: "\u2014",
      importantNote: IMPORTANT3
    };
  }
  const c = ctx.currentContext;
  return {
    disclaimer: DISCLAIMER6,
    researchBanner: "STRUCTURAL ALERT CANDIDATE",
    state: label7(ctx.alertCandidate.state),
    isCandidate: ctx.alertCandidate.isCandidate,
    priority: label7(ctx.alertCandidate.priority),
    alertType: label7(ctx.alertCandidate.alertType),
    summary: ctx.notificationContext.summary,
    whyLines: ctx.reasons.map((r) => r.description),
    whatChanged: ctx.changes.map((ch) => ({
      field: ch.field,
      previous: label7(ch.previous),
      current: label7(ch.current)
    })),
    reviewTargets: ctx.reviewTargets.map((t) => label7(t)),
    currentHtf: `${label7(c.htfTimeframeId)} \xB7 ${label7(c.htfTrend)}`,
    currentLtf: `${label7(c.ltfTimeframeId)} \xB7 ${label7(c.ltfTrend)}`,
    currentPrimary: label7(c.primaryScenarioFamily),
    currentAlternative: label7(c.alternativeScenarioFamily),
    planningSide: label7(ctx.planningContext.planningSide),
    planningStatus: label7(ctx.planningContext.planningStatus),
    structuralCondition: label7(ctx.planningContext.structuralConditionStatus),
    fingerprint: ctx.deduplication.fingerprint || "\u2014",
    suppressed: ctx.deduplication.suppressed,
    suppressionReason: ctx.deduplication.suppressionReason ?? "\u2014",
    notificationTitle: ctx.notificationContext.title,
    importantNote: IMPORTANT3
  };
}

// src/wave/market-structure/market-structure-structural-notification-context-types.ts
var MARKET_STRUCTURE_STRUCTURAL_NOTIFICATION_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_STRUCTURAL_NOTIFICATION_CONTEXT_RULE_ID = "MARKET_STRUCTURE_STRUCTURAL_NOTIFICATION_CONTEXT_DESCRIPTIVE_V1";

// src/wave/market-structure/market-structure-structural-notification-context-forbidden.ts
var FORBIDDEN_KEYS_LOWER6 = /* @__PURE__ */ new Set([
  "score",
  "signal",
  "probability",
  "prediction",
  "traderecommendation",
  "entry",
  "takeprofit",
  "stoploss",
  "expectancy",
  "profitability",
  "strategy",
  "edge",
  "confidence",
  "tradeready",
  "tradetrigger",
  "execute",
  "execution",
  "guaranteed",
  "profit",
  "profitable",
  "win",
  "entryorder",
  "telegrambottoken",
  "bottoken",
  "chatid"
]);
function assertNoForbiddenStructuralNotificationContextKeys(payload) {
  walk6(payload, "");
}
function walk6(value, path) {
  if (value === null || typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      walk6(value[i], `${path}[${i}]`);
    }
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    const keyLower = key.toLowerCase();
    if (FORBIDDEN_KEYS_LOWER6.has(keyLower)) {
      throw new Error(`forbidden structural notification context key: ${path ? `${path}.` : ""}${key}`);
    }
    walk6(child, path ? `${path}.${key}` : key);
  }
}
function assertNoForbiddenStructuralNotificationContextTokens(json) {
  const forbidden = [
    '"BUY"',
    '"SELL"',
    '"LONG"',
    '"SHORT"',
    '"SIGNAL"',
    '"TRADE_READY"',
    '"TRADE_TRIGGER"',
    '"EXECUTE"',
    '"EXECUTION"',
    '"ENTRY"',
    '"ENTRY_ORDER"',
    '"TAKE_PROFIT"',
    '"STOP_LOSS"',
    '"GUARANTEED"',
    '"PROFITABLE"',
    '"PREDICTION"',
    '"PROBABILITY"',
    "open a long",
    "open a short",
    "enter now",
    "take profit",
    "Open Long",
    "Short now"
  ];
  for (const token of forbidden) {
    if (json.includes(token)) {
      throw new Error(`forbidden token in structural notification context: ${token}`);
    }
  }
  if (/bot\d+:/i.test(json) || json.includes("TELEGRAM_BOT_TOKEN")) {
    throw new Error("forbidden secret material in structural notification context");
  }
}

// src/wave/market-structure/market-structure-structural-notification-context.ts
var FOOTER = "RESEARCH ONLY\nNO TRADING SIGNAL\nNO PREDICTION\nNO AUTOMATED TRADE";
function mapReasonToNotificationType(code) {
  switch (code) {
    case "PRIMARY_CONTEXT_CHANGED":
      return "PRIMARY_CONTEXT_CHANGE";
    case "COUNTER_CONTEXT_OBSERVED":
      return "COUNTER_CONTEXT_CHANGE";
    case "STRUCTURAL_CONDITION_OBSERVED":
      return "STRUCTURAL_CONDITION_CHANGE";
    case "INVALIDATION_CONTEXT_CHANGED":
      return "INVALIDATION_CONTEXT_CHANGE";
    case "LOCATION_CONTEXT_CHANGED":
      return "LOCATION_CONTEXT_CHANGE";
    case "PLANNING_REFERENCE_CHANGED":
      return "PLANNING_CONTEXT_CHANGE";
    case "MTF_ALIGNMENT_CHANGED":
      return "MTF_CONTEXT_CHANGE";
    case "REASSESSMENT_REQUIRED":
      return "REASSESSMENT_REQUIRED";
    default:
      return "STRUCTURAL_REVIEW";
  }
}
function pickNotificationType(reasonCodes) {
  const priority = [
    "PRIMARY_CONTEXT_CHANGE",
    "COUNTER_CONTEXT_CHANGE",
    "STRUCTURAL_CONDITION_CHANGE",
    "INVALIDATION_CONTEXT_CHANGE",
    "REASSESSMENT_REQUIRED",
    "LOCATION_CONTEXT_CHANGE",
    "PLANNING_CONTEXT_CHANGE",
    "MTF_CONTEXT_CHANGE",
    "STRUCTURAL_REVIEW"
  ];
  const mapped = reasonCodes.map(mapReasonToNotificationType);
  for (const p of priority) {
    if (mapped.includes(p)) {
      return p;
    }
  }
  return "STRUCTURAL_REVIEW";
}
function fmtTrend(t) {
  return t ? t.replace(/_/g, " ") : "UNRESOLVED";
}
function fmtPrice3(n) {
  if (n == null || !Number.isFinite(n)) {
    return "\u2014";
  }
  return n.toLocaleString(void 0, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}
function fmtTimestamp(ms) {
  if (ms == null) {
    return "\u2014";
  }
  return new Date(ms).toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC");
}
function historyHasFingerprint(history, symbol, fingerprint) {
  return history.some(
    (h) => h.fingerprint === fingerprint && (h.symbol ?? null) === (symbol ?? null)
  );
}
function buildSummary2(symbol, alertSummary) {
  const sym = symbol ?? "Symbol";
  if (alertSummary.includes(sym)) {
    return alertSummary;
  }
  return `${sym}: ${alertSummary.replace(/^[A-Z]+:\s*/i, "")}`;
}
function buildDetailedMessage(symbol, alert, whyLines, applicationUrl) {
  const c = alert.currentContext;
  const sym = symbol ?? c.symbol ?? "SYMBOL";
  const lines = [
    "STRUCTURAL REVIEW CANDIDATE",
    "",
    `${sym} \xB7 ${c.ltfTimeframeId ?? "LTF"} / ${c.htfTimeframeId ?? "HTF"}`,
    "",
    "Primary:",
    fmtTrend(c.primaryScenarioFamily),
    "",
    "Alternative:",
    fmtTrend(c.alternativeScenarioFamily),
    "",
    "HTF:",
    fmtTrend(c.htfTrend),
    "",
    "LTF:",
    fmtTrend(c.ltfTrend),
    "",
    "Structural context:",
    fmtTrend(c.contextTransitionState ?? c.structuralConditionStatus),
    "",
    "Why review:",
    ...whyLines.map((w) => w.trim()).filter(Boolean),
    "",
    "What changed:",
    ...alert.changes.length ? alert.changes.map((ch) => `${ch.field}: ${fmtTrend(ch.previous)} \u2192 ${fmtTrend(ch.current)}`) : alert.notificationContext.reasons,
    "",
    "Review:",
    ...alert.reviewTargets.map((t) => `- ${t.replace(/_/g, " ")}`),
    "",
    "Evaluation:",
    c.evaluationBarIndex != null ? `E=${c.evaluationBarIndex}` : fmtTimestamp(c.evaluationTimestamp),
    "",
    "Price:",
    fmtPrice3(c.evaluationPrice),
    "",
    applicationUrl ? `Open the application and review the current context:
${applicationUrl}` : "Open the application and review the current context.",
    "",
    FOOTER
  ];
  return lines.join("\n");
}
function resolveBaseState(input) {
  const alert = input.alertCandidate;
  const fingerprint = alert.deduplication.fingerprint;
  const symbol = input.symbol ?? alert.currentContext.symbol ?? null;
  const history = input.notificationHistory ?? [];
  if (alert.unresolved.length > 0 || alert.alertCandidate.state === "CONTEXT_UNRESOLVED") {
    return {
      state: "CONTEXT_UNRESOLVED",
      suppressed: false,
      suppressionReason: null,
      fingerprint
    };
  }
  if (alert.alertCandidate.state === "INITIAL" || alert.alertCandidate.state === "NO_CANDIDATE" || !alert.alertCandidate.isCandidate) {
    return {
      state: "NOT_AVAILABLE",
      suppressed: false,
      suppressionReason: null,
      fingerprint
    };
  }
  if (alert.alertCandidate.state === "CANDIDATE_SUPPRESSED" || alert.deduplication.suppressed) {
    return {
      state: "NOTIFICATION_SUPPRESSED",
      suppressed: true,
      suppressionReason: alert.deduplication.suppressionReason ?? "Alert candidate was suppressed by structural fingerprint deduplication.",
      fingerprint
    };
  }
  const prevFp = input.previousNotificationContext?.fingerprint ?? null;
  if (fingerprint && prevFp === fingerprint) {
    return {
      state: "NOTIFICATION_SUPPRESSED",
      suppressed: true,
      suppressionReason: "Same structural event fingerprint was already notified.",
      fingerprint
    };
  }
  if (fingerprint && historyHasFingerprint(history, symbol, fingerprint)) {
    return {
      state: "NOTIFICATION_SUPPRESSED",
      suppressed: true,
      suppressionReason: "Notification history already contains this fingerprint for the symbol.",
      fingerprint
    };
  }
  return {
    state: "NOTIFICATION_READY",
    suppressed: false,
    suppressionReason: null,
    fingerprint
  };
}
function buildMarketStructureStructuralNotificationContext(input) {
  const researchFlags = [
    "STRUCTURAL_NOTIFICATION_ONLY",
    "NO_TRADING_SIGNAL",
    "NO_PREDICTION",
    "NO_AUTOMATED_TRADE"
  ];
  const limitations = [
    "Notification context is descriptive review-only. Telegram delivery requires a separate transport layer with secrets outside the browser bundle."
  ];
  const alert = input.alertCandidate;
  const channel = input.channel ?? "TELEGRAM";
  const symbol = input.symbol ?? alert.currentContext.symbol ?? null;
  const reasonCodes = alert.reasons.map((r) => r.code);
  const notificationType = pickNotificationType(reasonCodes);
  const base = resolveBaseState(input);
  let notificationState = base.state;
  if (input.telegramDeliveryResult?.status === "SENT" && base.state === "NOTIFICATION_READY") {
    notificationState = "NOTIFICATION_SENT";
  } else if (input.telegramDeliveryResult?.status === "FAILED" && base.state === "NOTIFICATION_READY") {
    notificationState = "NOTIFICATION_FAILED";
  }
  const whyReview = alert.reasons.map((r) => r.description);
  const notificationSummary = buildSummary2(symbol, alert.notificationContext.summary);
  const notificationMessage = buildDetailedMessage(
    symbol,
    alert,
    whyReview.length ? whyReview : alert.notificationContext.reasons,
    input.applicationUrl ?? null
  );
  const payload = {
    channel,
    notificationType,
    symbol,
    evaluationTimestamp: alert.currentContext.evaluationTimestamp,
    evaluationBarIndex: alert.currentContext.evaluationBarIndex,
    evaluationPrice: alert.currentContext.evaluationPrice,
    title: alert.notificationContext.title,
    summary: notificationSummary,
    message: notificationMessage,
    reasons: alert.reasons.map((r) => r.description),
    reasonCodes,
    reviewTargets: alert.reviewTargets.map((t) => t.replace(/_/g, " ")),
    fingerprint: base.fingerprint,
    priority: alert.alertCandidate.priority,
    applicationUrl: input.applicationUrl ?? null
  };
  const delivery = {
    status: notificationState === "NOTIFICATION_SENT" ? "SENT" : notificationState === "NOTIFICATION_FAILED" ? "FAILED" : notificationState === "NOTIFICATION_READY" ? "READY" : "NOT_ATTEMPTED",
    provider: channel,
    messageId: input.telegramDeliveryResult?.messageId ?? null,
    errorCode: input.telegramDeliveryResult?.errorCode ?? null,
    errorCategory: input.telegramDeliveryResult?.errorCategory ?? null
  };
  const content = {
    symbol,
    evaluationTimestamp: alert.currentContext.evaluationTimestamp,
    evaluationBarIndex: alert.currentContext.evaluationBarIndex,
    evaluationPrice: alert.currentContext.evaluationPrice,
    htfTimeframeId: alert.currentContext.htfTimeframeId,
    ltfTimeframeId: alert.currentContext.ltfTimeframeId,
    htfTrend: alert.currentContext.htfTrend,
    ltfTrend: alert.currentContext.ltfTrend,
    primaryScenarioFamily: alert.currentContext.primaryScenarioFamily,
    alternativeScenarioFamily: alert.currentContext.alternativeScenarioFamily,
    marketLocation: alert.currentContext.marketLocation,
    transitionState: alert.currentContext.contextTransitionState,
    planningSide: alert.planningContext.planningSide,
    reviewState: alert.currentContext.reviewState,
    alertState: alert.alertCandidate.state,
    priority: alert.alertCandidate.priority,
    whatChanged: alert.changes.map(
      (c) => `${c.field}: ${c.previous ?? "\u2014"} \u2192 ${c.current ?? "\u2014"}`
    ),
    whyReview
  };
  const out = {
    schemaVersion: MARKET_STRUCTURE_STRUCTURAL_NOTIFICATION_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_STRUCTURAL_NOTIFICATION_CONTEXT_RULE_ID,
    channel,
    notificationState,
    notificationType,
    notificationSummary,
    notificationMessage,
    payload,
    content,
    delivery,
    fingerprint: base.fingerprint,
    deduplicationSuppressed: base.suppressed,
    suppressionReason: base.suppressionReason,
    limitations,
    researchFlags,
    unresolved: alert.unresolved
  };
  assertNoForbiddenStructuralNotificationContextKeys(out);
  assertNoForbiddenStructuralNotificationContextTokens(JSON.stringify(out));
  return out;
}

// src/wave/market-structure/market-structure-trade-decision-readiness-context-types.ts
var MARKET_STRUCTURE_TRADE_DECISION_READINESS_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_TRADE_DECISION_READINESS_CONTEXT_RULE_ID = "MARKET_STRUCTURE_TRADE_DECISION_READINESS_CONTEXT_DESCRIPTIVE_V1";

// src/wave/market-structure/market-structure-trade-decision-readiness-context-forbidden.ts
var FORBIDDEN_SUBSTRINGS = [
  '"BUY"',
  '"SELL"',
  '"LONG"',
  '"SHORT"',
  '"SIGNAL"',
  '"ENTRY"',
  '"EXIT"',
  "TAKE_PROFIT",
  "STOP_LOSS",
  "TRADE_READY",
  "TRADE_TRIGGER",
  '"EXECUTE"',
  '"ORDER"',
  "PROFIT_TARGET",
  "WIN_RATE",
  "PROBABILITY",
  "i\u015Fleme gir"
];
function assertNoForbiddenTradeDecisionReadinessContextTokens(json) {
  for (const token of FORBIDDEN_SUBSTRINGS) {
    if (json.includes(token)) {
      throw new Error(`forbidden trade decision readiness token: ${token}`);
    }
  }
}
function assertNoForbiddenTradeDecisionReadinessContextKeys(obj) {
  const walk11 = (v, path) => {
    if (v == null || typeof v !== "object") {
      return;
    }
    if (Array.isArray(v)) {
      v.forEach((item, i) => walk11(item, `${path}[${i}]`));
      return;
    }
    for (const [k, val] of Object.entries(v)) {
      const lower = k.toLowerCase();
      if (lower === "tradereadiness" || lower === "tradesignal" || lower === "winrate" || lower === "probabilityscore") {
        throw new Error(`forbidden trade decision readiness key: ${path}.${k}`);
      }
      walk11(val, `${path}.${k}`);
    }
  };
  walk11(obj, "root");
}

// src/wave/market-structure/market-structure-trade-decision-readiness-context.ts
function trendLabel2(t) {
  return t ? t.replace(/_/g, " ") : "NOT ESTABLISHED";
}
function checklistItem(id, label9, status, description, source, whatToObserve) {
  return { id, label: label9, status, description, source, whatToObserve };
}
function resolveReadinessState(input) {
  const { decision, transition, review, planning, annotation, warnings } = input;
  if (!decision) {
    return "INSUFFICIENT_CONTEXT";
  }
  if (transition?.state === "INITIAL" && !transition.previousContext) {
    if (!decision.marketState.htfTrend && !decision.marketState.ltfTrend && !decision.marketState.primaryScenarioFamily) {
      return "INITIAL";
    }
  }
  const inv = planning?.primaryPlanning?.structuralInvalidation.status ?? "";
  if (inv === "AMBIGUOUS" || inv.includes("AMBIGUOUS")) {
    return "CONTEXT_UNRESOLVED";
  }
  if (warnings.some((w) => w.code === "PRIMARY_ALTERNATIVE_CONFLICT")) {
    return "CONTEXT_CONFLICT";
  }
  if (review?.reviewEvent.required) {
    return "STRUCTURE_REQUIRES_REASSESSMENT";
  }
  if (transition?.reassessment.required || planning?.reassessment.required) {
    return "STRUCTURE_REQUIRES_REASSESSMENT";
  }
  if (transition?.state === "CONTEXT_UNRESOLVED") {
    return "CONTEXT_UNRESOLVED";
  }
  if (!decision.marketState.htfTrend && !decision.marketState.ltfTrend && decision.structureSnapshot.availability === "NOT_AVAILABLE") {
    return "INSUFFICIENT_CONTEXT";
  }
  const phAmb = annotation?.importantLevels.protectedHighStatus === "AMBIGUOUS";
  const plAmb = annotation?.importantLevels.protectedLowStatus === "AMBIGUOUS";
  if (phAmb && plAmb && !decision.marketState.primaryScenarioFamily && !decision.marketLocationSection.ltfClassification) {
    return "CONTEXT_UNRESOLVED";
  }
  return "STRUCTURE_READABLE";
}
function chartBadgeForState(state) {
  switch (state) {
    case "STRUCTURE_READABLE":
      return "STRUCTURE READABLE";
    case "STRUCTURE_REQUIRES_REASSESSMENT":
      return "REASSESSMENT REQUIRED";
    case "CONTEXT_UNRESOLVED":
    case "CONTEXT_CONFLICT":
      return "CONTEXT UNRESOLVED";
    default:
      return null;
  }
}
function buildMarketStructureTradeDecisionReadinessContext(input) {
  const dc = input.decisionContext;
  const tr = input.contextTransition ?? null;
  const plan = input.tradePlanningContext ?? null;
  const rev = input.structuralReviewContext ?? null;
  const ann = input.educationalStructuralChartAnnotation ?? null;
  const overlay = input.educationalStructuralLevelOverlay ?? null;
  const loc = input.marketLocation ?? null;
  const scenario = input.scenarioInterpretation ?? null;
  const timeline = input.scenarioTimeline ?? null;
  const efi = input.educationalElliottFibonacciContext ?? null;
  const invStatus = plan?.primaryPlanning?.structuralInvalidation.status ?? "";
  const cond = plan?.primaryPlanning?.structuralCondition.status ?? "";
  const timelineAvailable = timeline?.current != null && (timeline.entries.length > 0 || timeline.previous != null);
  const warnings = [];
  const align = dc?.marketState.structureAlignment?.toUpperCase() ?? "";
  if (align.includes("COUNTER") || tr?.state === "COUNTER_TRANSITION_OBSERVED") {
    warnings.push({
      code: "HTF_LTF_CONFLICT",
      message: "HTF ve LTF yap\u0131s\u0131 ayn\u0131 y\xF6nde g\xF6r\xFCnm\xFCyor; mevcut ba\u011Flam yeniden de\u011Ferlendirilmeli."
    });
  }
  if (ann?.importantLevels.protectedHighStatus === "AMBIGUOUS") {
    warnings.push({
      code: "PROTECTED_LEVEL_AMBIGUOUS",
      message: "Protected High belirsiz; tek aday zorlanmamal\u0131."
    });
  }
  if (ann?.importantLevels.protectedLowStatus === "AMBIGUOUS") {
    warnings.push({
      code: "PROTECTED_LEVEL_AMBIGUOUS",
      message: "Protected Low belirsiz; tek aday zorlanmamal\u0131."
    });
  }
  if (invStatus.includes("AMBIGUOUS")) {
    warnings.push({
      code: "INVALIDATION_AMBIGUOUS",
      message: "Yap\u0131sal invalidation referans\u0131 belirsiz; otomatik se\xE7im yap\u0131lmaz."
    });
  }
  if (cond === "NOT_OBSERVED" || cond === "NOT_ESTABLISHED") {
    warnings.push({
      code: "STRUCTURAL_CONDITION_NOT_ESTABLISHED",
      message: "Yap\u0131sal condition hen\xFCz g\xF6zlemlenmedi; mevcut ge\xE7i\u015F/kan\u0131t izlenmeli."
    });
  }
  if (rev?.reviewEvent.required) {
    warnings.push({
      code: "REASSESSMENT_REQUIRED",
      message: "Structural review gerekli \u2014 e\u011Fitimsel yeniden okuma, i\u015Flem sinyali de\u011Fil."
    });
  }
  if (tr?.reassessment.required || plan?.reassessment.required) {
    warnings.push({
      code: "REASSESSMENT_REQUIRED",
      message: tr?.reassessment.reason || plan?.reassessment.reason || "Reassessment required."
    });
  }
  if (!timelineAvailable) {
    warnings.push({
      code: "TIMELINE_NOT_AVAILABLE",
      message: "Scenario timeline yok; \xF6nceki/sonraki kar\u015F\u0131la\u015Ft\u0131rma s\u0131n\u0131rl\u0131."
    });
  }
  if (!loc?.ltfLeg?.classification && !loc?.htfLeg?.classification) {
    warnings.push({
      code: "LOCATION_NOT_AVAILABLE",
      message: "Market location hen\xFCz kurulmad\u0131."
    });
  }
  if (!dc) {
    warnings.push({
      code: "INSUFFICIENT_CONTEXT",
      message: "Decision context eksik."
    });
  }
  const readinessState = resolveReadinessState({
    decision: dc,
    transition: tr,
    review: rev,
    planning: plan,
    annotation: ann,
    warnings
  });
  const htfTrend = dc?.marketState.htfTrend ?? null;
  const ltfTrend = dc?.marketState.ltfTrend ?? null;
  const htfObs = htfTrend != null;
  const ltfObs = ltfTrend != null;
  const checklist = [
    checklistItem(
      "htf_trend",
      "HTF trend",
      htfObs ? "OBSERVED" : "NOT_ESTABLISHED",
      trendLabel2(htfTrend),
      "MSL-17 decisionContext",
      "4H derived trend \u2014 trade direction de\u011Fil."
    ),
    checklistItem(
      "ltf_trend",
      "LTF trend",
      ltfObs ? "OBSERVED" : "NOT_ESTABLISHED",
      trendLabel2(ltfTrend),
      "MSL-17 decisionContext",
      "1H trend \u2014 location ile kar\u0131\u015Ft\u0131rma."
    ),
    checklistItem(
      "alignment",
      "HTF/LTF alignment",
      dc?.marketState.structureAlignment ? "OBSERVED" : "NOT_ESTABLISHED",
      dc?.marketState.structureAlignment ?? "\u2014",
      "MSL-17",
      "Alignment \u2260 trade signal."
    ),
    checklistItem(
      "primary",
      "Primary scenario",
      scenario?.primaryScenario ? "OBSERVED" : "NOT_ESTABLISHED",
      scenario?.primaryScenario?.scenarioType ?? "\u2014",
      "MSL-16",
      "Primary otomatik trade y\xF6n\xFC de\u011Fil."
    ),
    checklistItem(
      "alternative",
      "Alternative scenario",
      scenario?.alternativeScenario ? "OBSERVED" : "NOT_OBSERVED",
      scenario?.alternativeScenario?.scenarioType ?? "\u2014",
      "MSL-16",
      "Alternative hangi ge\xE7i\u015Fle anlam kazan\u0131r?"
    ),
    checklistItem(
      "location",
      "Current market location",
      loc?.ltfLeg?.classification ? "OBSERVED" : "NOT_AVAILABLE",
      loc?.ltfLeg?.classification ?? "\u2014",
      "MSL-18",
      "Location \u2260 trend."
    ),
    checklistItem(
      "sh",
      "Latest confirmed SH",
      ann?.importantLevels.confirmedSH ? "OBSERVED" : "NOT_ESTABLISHED",
      ann?.importantLevels.confirmedSH ? `bar ${ann.importantLevels.confirmedSH.barIndex} @ ${ann.importantLevels.confirmedSH.price}` : "\u2014",
      "MSL-26 annotation",
      "Wick \u2260 close."
    ),
    checklistItem(
      "sl",
      "Latest confirmed SL",
      ann?.importantLevels.confirmedSL ? "OBSERVED" : "NOT_ESTABLISHED",
      ann?.importantLevels.confirmedSL ? `bar ${ann.importantLevels.confirmedSL.barIndex} @ ${ann.importantLevels.confirmedSL.price}` : "\u2014",
      "MSL-26 annotation",
      "Structure point semanti\u011Fi."
    ),
    checklistItem(
      "protected_high",
      "Protected High",
      ann?.importantLevels.protectedHighStatus === "AMBIGUOUS" ? "AMBIGUOUS" : ann?.importantLevels.protectedHigh ? "OBSERVED" : "NOT_ESTABLISHED",
      ann?.importantLevels.protectedHighStatus ?? "NOT_ESTABLISHED",
      "MSL-26/27",
      "AMBIGUOUS ise aday listesine bak."
    ),
    checklistItem(
      "protected_low",
      "Protected Low",
      ann?.importantLevels.protectedLowStatus === "AMBIGUOUS" ? "AMBIGUOUS" : ann?.importantLevels.protectedLow ? "OBSERVED" : "NOT_ESTABLISHED",
      ann?.importantLevels.protectedLowStatus ?? "NOT_ESTABLISHED",
      "MSL-26/27",
      "Tek aday se\xE7me."
    ),
    checklistItem(
      "bos_choch",
      "BOS / CHoCH context",
      ann && (ann.structureEvents.recentBos.length > 0 || ann.structureEvents.recentChoch.length > 0) ? "OBSERVED" : "NOT_OBSERVED",
      ann ? [
        ...ann.structureEvents.recentBos.slice(-1).map((e) => `BOS ${e.direction}`),
        ...ann.structureEvents.recentChoch.slice(-1).map((e) => `CHoCH ${e.direction}`)
      ].join(" \xB7 ") || "none at E" : "none at E",
      "MSL-26",
      "Event \u2260 entry trigger."
    ),
    checklistItem(
      "supporting_transition",
      "Supporting transition",
      tr?.state === "SUPPORTING_TRANSITION_OBSERVED" ? "OBSERVED" : "NOT_OBSERVED",
      tr?.state ?? "\u2014",
      "MSL-20",
      "Supporting \u2014 reversal sinyali de\u011Fil."
    ),
    checklistItem(
      "counter_transition",
      "Counter transition",
      tr?.state === "COUNTER_TRANSITION_OBSERVED" ? "OBSERVED" : "NOT_OBSERVED",
      tr?.transition.category ?? "\u2014",
      "MSL-20",
      "Counter \u2014 otomatik ters y\xF6n de\u011Fil."
    ),
    checklistItem(
      "structural_condition",
      "Structural condition",
      cond === "OBSERVED" ? "OBSERVED" : cond ? "NOT_OBSERVED" : "NOT_ESTABLISHED",
      plan?.primaryPlanning?.structuralCondition.descriptiveLabel ?? "\u2014",
      "MSL-21",
      "Condition \u2260 entry."
    ),
    checklistItem(
      "invalidation",
      "Structural invalidation reference",
      invStatus.includes("AMBIGUOUS") ? "AMBIGUOUS" : invStatus.includes("ESTABLISHED") || invStatus === "OBSERVED" ? "OBSERVED" : "NOT_ESTABLISHED",
      plan?.primaryPlanning?.structuralInvalidation.descriptiveNote ?? "\u2014",
      "MSL-21",
      "Invalidation \u2260 stop order."
    ),
    checklistItem(
      "planning_ref",
      "Planning reference",
      plan?.primaryPlanning ? "OBSERVED" : "NOT_ESTABLISHED",
      plan?.planningStatus ?? "\u2014",
      "MSL-21",
      "Reference-only planning."
    ),
    checklistItem(
      "reassessment",
      "Reassessment state",
      rev?.reviewEvent.required || tr?.reassessment.required ? "OBSERVED" : "NOT_OBSERVED",
      rev?.reviewEvent.required ? "REVIEW_REQUIRED" : "NO_REVIEW",
      "MSL-22/20",
      "Review \u2260 trade signal."
    ),
    checklistItem(
      "timeline",
      "Timeline evidence",
      timelineAvailable ? "OBSERVED" : "NOT_AVAILABLE",
      timelineAvailable ? "ACTIVE" : "NOT_AVAILABLE",
      "MSL-19",
      "Previous/current timeline."
    ),
    checklistItem(
      "liquidity",
      "Liquidity context",
      dc?.liquidity.availability === "ACTIVE" ? "OBSERVED" : "NOT_AVAILABLE",
      `BSL ${dc?.liquidity.bslCandidateCount ?? 0} \xB7 SSL ${dc?.liquidity.sslCandidateCount ?? 0}`,
      "MSL-9F/16",
      "Reference-only \u2014 hedef de\u011Fil."
    ),
    checklistItem(
      "eval_price",
      "Current evaluation price",
      input.evaluationPrice != null ? "OBSERVED" : "NOT_AVAILABLE",
      input.evaluationPrice != null ? String(input.evaluationPrice) : "\u2014",
      "evaluation",
      "Closed bar evaluation price."
    )
  ];
  const readingSequence = [
    {
      stepId: "HTF_CONTEXT",
      title: "HTF context",
      status: htfObs ? "OBSERVED" : "NOT_ESTABLISHED",
      explanation: "HTF yap\u0131s\u0131 nedir?",
      observation: trendLabel2(htfTrend),
      nextObservation: overlay?.contextBadge.htfTrendLabel ?? "HTF overlay badge"
    },
    {
      stepId: "LTF_CONTEXT",
      title: "LTF context",
      status: ltfObs ? "OBSERVED" : "NOT_ESTABLISHED",
      explanation: "LTF yap\u0131s\u0131 nedir?",
      observation: trendLabel2(ltfTrend),
      nextObservation: overlay?.contextBadge.ltfTrendLabel ?? "LTF overlay badge"
    },
    {
      stepId: "MTF_ALIGNMENT",
      title: "MTF alignment",
      status: dc?.marketState.structureAlignment ? "OBSERVED" : "NOT_ESTABLISHED",
      explanation: "HTF/LTF uyumu",
      observation: dc?.marketState.structureAlignment ?? "UNRESOLVED",
      nextObservation: "Decision context alignment field"
    },
    {
      stepId: "STRUCTURE_POINTS",
      title: "Structure points",
      status: ann?.importantLevels.confirmedSH || ann?.importantLevels.confirmedSL ? "OBSERVED" : "NOT_ESTABLISHED",
      explanation: "Son SH/SL",
      observation: `SH ${ann?.importantLevels.confirmedSH?.price ?? "\u2014"} \xB7 SL ${ann?.importantLevels.confirmedSL?.price ?? "\u2014"}`,
      nextObservation: "Educational structure table"
    },
    {
      stepId: "PROTECTED_LEVELS",
      title: "Protected levels",
      status: ann?.importantLevels.protectedHighStatus === "AMBIGUOUS" || ann?.importantLevels.protectedLowStatus === "AMBIGUOUS" ? "AMBIGUOUS" : ann?.importantLevels.protectedHigh || ann?.importantLevels.protectedLow ? "OBSERVED" : "NOT_ESTABLISHED",
      explanation: "Protected High/Low",
      observation: `PH ${ann?.importantLevels.protectedHighStatus ?? "\u2014"} \xB7 PL ${ann?.importantLevels.protectedLowStatus ?? "\u2014"}`,
      nextObservation: "Overlay protected labels"
    },
    {
      stepId: "BOS_CHOCH",
      title: "BOS / CHoCH",
      status: ann && (ann.structureEvents.recentBos.length || ann.structureEvents.recentChoch.length) ? "OBSERVED" : "NOT_OBSERVED",
      explanation: "Son structural events",
      observation: checklist.find((c) => c.id === "bos_choch").description,
      nextObservation: "Chart overlay BOS/CHoCH toggles"
    },
    {
      stepId: "MARKET_LOCATION",
      title: "Market location",
      status: loc?.ltfLeg?.classification ? "OBSERVED" : "NOT_AVAILABLE",
      explanation: "Fiyat yap\u0131n\u0131n neresinde?",
      observation: loc?.ltfLeg?.classification ?? "NOT_ESTABLISHED",
      nextObservation: loc?.ltfLeg?.classificationNote ?? "MSL-18 panel"
    },
    {
      stepId: "PRIMARY_ALTERNATIVE",
      title: "Primary / Alternative",
      status: scenario?.primaryScenario ? "OBSERVED" : "NOT_ESTABLISHED",
      explanation: "Senaryo ba\u011Flam\u0131",
      observation: `PRIMARY ${scenario?.primaryScenario?.scenarioType ?? "\u2014"} \xB7 ALT ${scenario?.alternativeScenario?.scenarioType ?? "\u2014"}`,
      nextObservation: "Scenario interpretation panel"
    },
    {
      stepId: "TRANSITION",
      title: "Transition",
      status: tr?.state ? "OBSERVED" : "NOT_AVAILABLE",
      explanation: "Previous \u2192 current",
      observation: tr?.state ?? "INITIAL",
      nextObservation: tr?.timeline.whatChanged.join("; ") || "Context transition panel"
    },
    {
      stepId: "STRUCTURAL_CONDITION",
      title: "Structural condition",
      status: cond === "OBSERVED" ? "OBSERVED" : "NOT_ESTABLISHED",
      explanation: "Planning condition (descriptive)",
      observation: plan?.primaryPlanning?.structuralCondition.descriptiveLabel ?? "\u2014",
      nextObservation: "MSL-21 \u2014 not entry signal"
    },
    {
      stepId: "INVALIDATION",
      title: "Invalidation",
      status: invStatus.includes("AMBIGUOUS") ? "AMBIGUOUS" : invStatus ? "OBSERVED" : "NOT_ESTABLISHED",
      explanation: "Invalidation reference",
      observation: plan?.primaryPlanning?.structuralInvalidation.descriptiveNote ?? "\u2014",
      nextObservation: "Do not auto-pick candidate"
    },
    {
      stepId: "PLANNING_REFERENCE",
      title: "Planning reference",
      status: plan?.primaryPlanning ? "OBSERVED" : "NOT_ESTABLISHED",
      explanation: "Planning side semantic context",
      observation: plan?.primaryPlanning?.planningSide ?? "UNRESOLVED",
      nextObservation: "Risk/reward rows are descriptive"
    },
    {
      stepId: "REASSESSMENT",
      title: "Reassessment",
      status: rev?.reviewEvent.required ? "OBSERVED" : "NOT_OBSERVED",
      explanation: "Review / reassessment",
      observation: rev?.reviewEvent.required ? "REVIEW_REQUIRED" : "NO_REVIEW",
      nextObservation: rev?.reviewEvent.reasons.map((r) => r.label).join("; ") || "\u2014"
    },
    {
      stepId: "WHAT_WOULD_CHANGE",
      title: "What would change",
      status: (dc?.whatWouldChange.primaryRequiredTransitions.length ?? 0) > 0 || (ann?.whatIfNotesTr.length ?? 0) > 0 ? "OBSERVED" : "NOT_OBSERVED",
      explanation: "Yorumu de\u011Fi\u015Ftirecek yap\u0131sal de\u011Fi\u015Fiklikler",
      observation: [
        ...dc?.whatWouldChange.primaryRequiredTransitions ?? [],
        ...(ann?.whatIfNotesTr ?? []).slice(0, 2)
      ].join(" \xB7 "),
      nextObservation: "Scenario invalidation notes"
    }
  ];
  const whatWouldClarify = [];
  if (!ltfObs) {
    whatWouldClarify.push({
      condition: "LTF trend not established",
      currentStatus: "NOT_ESTABLISHED",
      requiredObservation: "Observe next confirmed structure on 1H.",
      source: "MSL-17"
    });
  }
  if (!scenario?.primaryScenario) {
    whatWouldClarify.push({
      condition: "Primary scenario unresolved",
      currentStatus: "NOT_ESTABLISHED",
      requiredObservation: "Observe scenario-changing structural evidence.",
      source: "MSL-16"
    });
  }
  if (ann?.importantLevels.protectedHighStatus === "AMBIGUOUS") {
    whatWouldClarify.push({
      condition: "Protected High ambiguous",
      currentStatus: "AMBIGUOUS",
      requiredObservation: "Do not force a single protected reference.",
      source: "MSL-26"
    });
  }
  if (tr?.reassessment.required) {
    whatWouldClarify.push({
      condition: "MSL-20 reassessment required",
      currentStatus: "OBSERVED",
      requiredObservation: "Reassess HTF/LTF transition context.",
      source: "MSL-20"
    });
  }
  if (cond === "NOT_OBSERVED") {
    whatWouldClarify.push({
      condition: "Structural condition not observed",
      currentStatus: "NOT_OBSERVED",
      requiredObservation: "Wait for existing required transition/evidence from MSL-16.",
      source: "MSL-21"
    });
  }
  for (const code of dc?.whatWouldChange.primaryRequiredTransitions ?? []) {
    whatWouldClarify.push({
      condition: `Primary required transition: ${code}`,
      currentStatus: "NOT_OBSERVED",
      requiredObservation: `Observe ${code.replace(/_/g, " ")}.`,
      source: "MSL-16/17"
    });
  }
  const confirmed = checklist.filter((c) => c.status === "OBSERVED").map((c) => `${c.label}: ${c.description}`);
  const notConfirmed = checklist.filter((c) => c.status !== "OBSERVED").map((c) => `${c.label}: ${c.status}`);
  const mainUncertainty = warnings[0]?.message ?? whatWouldClarify[0]?.requiredObservation ?? "Belirsizlik i\xE7in mevcut read-model alanlar\u0131n\u0131 izleyin.";
  const summary = {
    headline: `Readiness: ${readinessState.replace(/_/g, " ")} (descriptive only)`,
    currentContext: `HTF ${trendLabel2(htfTrend)} \xB7 LTF ${trendLabel2(ltfTrend)} \xB7 Alignment ${dc?.marketState.structureAlignment ?? "\u2014"}`,
    mainObservation: confirmed.slice(0, 3).join(" | ") || "Limited structural observations at E.",
    mainUncertainty,
    whatWouldChange: dc?.whatWouldChange.contextChangeObservations.map((o) => o.descriptiveLine).join(" ") || ann?.whatIfNotesTr.slice(0, 2).join(" ") || "See primary required transitions.",
    educationalConclusion: "Bu panel i\u015Flem karar\u0131 vermez. Yap\u0131 okunabilir \u2260 i\u015Flem yap\u0131lmal\u0131. Kullan\u0131c\u0131 karar\u0131 gerekir."
  };
  const fib = efi?.ltf.fibonacci ?? null;
  const ell = efi?.ltf.elliott ?? null;
  const supplementary = {
    fibonacci: fib?.anchor ? `SUPPLEMENTARY \xB7 anchor ${fib.anchor.startBarIndex}\u2192${fib.anchor.endBarIndex} \xB7 ${fib.retracementLevels.length} retracements` : "NOT_AVAILABLE",
    elliott: ell?.counts[0] ? `SUPPLEMENTARY \xB7 ${ell.counts[0].label} (possible only)` : "NOT_AVAILABLE",
    liquidity: `REFERENCE_ONLY \xB7 BSL ${dc?.liquidity.bslCandidateCount ?? 0} \xB7 SSL ${dc?.liquidity.sslCandidateCount ?? 0}`,
    alignmentNote: "Structure \xF6nceliklidir; Fib/Elliott yap\u0131n\u0131n yerine ge\xE7mez."
  };
  const ctx = {
    schemaVersion: MARKET_STRUCTURE_TRADE_DECISION_READINESS_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_TRADE_DECISION_READINESS_CONTEXT_RULE_ID,
    symbol: input.symbol,
    evaluationBarIndex: input.evaluationBarIndex ?? null,
    evaluationPrice: input.evaluationPrice ?? null,
    readinessState,
    descriptiveOnly: true,
    noSignal: true,
    noPrediction: true,
    noExecution: true,
    userDecisionRequired: true,
    structureReadableNotTradeReady: true,
    chartBadgeLabel: chartBadgeForState(readinessState),
    checklist,
    readingSequence,
    confirmedObservations: confirmed,
    notConfirmedObservations: notConfirmed,
    whatWouldClarify,
    decisionContextWarnings: warnings,
    summary,
    supplementary,
    limitations: [
      "Trade Decision Readiness is educational only.",
      "STRUCTURE_READABLE does not mean trade ready."
    ],
    researchFlags: ["MSL-38_TRADE_DECISION_READINESS_DESCRIPTIVE"],
    unresolved: []
  };
  assertNoForbiddenTradeDecisionReadinessContextKeys(ctx);
  assertNoForbiddenTradeDecisionReadinessContextTokens(JSON.stringify(ctx));
  return ctx;
}

// src/browser/market-structure-ui-trade-decision-readiness-context.ts
var DISCLAIMER7 = "TRADE DECISION READINESS \xB7 DESCRIPTIVE / EDUCATIONAL ONLY \xB7 NO SIGNAL \xB7 NO EXECUTION \xB7 NO PREDICTION";
var STRUCTURE_NOTE = "Yap\u0131 okunabilir (STRUCTURE READABLE) \u2260 i\u015Flem yap\u0131lmal\u0131 (trade ready). Bu panel karar vermez.";
function markForStatus(status) {
  switch (status) {
    case "OBSERVED":
      return "\u2713";
    case "AMBIGUOUS":
      return "?";
    case "NOT_AVAILABLE":
      return "\u2014";
    default:
      return "\u25CB";
  }
}
function presentTradeDecisionReadinessContextPanel(ctx) {
  if (!ctx) {
    return {
      disclaimer: DISCLAIMER7,
      researchBanner: "TRADE DECISION READINESS",
      readinessState: "\u2014",
      structureReadableNote: STRUCTURE_NOTE,
      chartBadgeLabel: null,
      headline: "\u2014",
      currentContext: "\u2014",
      htf: "\u2014",
      ltf: "\u2014",
      alignment: "\u2014",
      location: "\u2014",
      primary: "\u2014",
      alternative: "\u2014",
      checklist: [],
      confirmed: [],
      notConfirmed: [],
      whatWouldClarify: [],
      warnings: [],
      supplementaryFib: "\u2014",
      supplementaryElliott: "\u2014",
      supplementaryLiquidity: "\u2014",
      educationalConclusion: STRUCTURE_NOTE
    };
  }
  const htf = ctx.checklist.find((c) => c.id === "htf_trend");
  const ltf = ctx.checklist.find((c) => c.id === "ltf_trend");
  const align = ctx.checklist.find((c) => c.id === "alignment");
  const loc = ctx.checklist.find((c) => c.id === "location");
  const primary = ctx.checklist.find((c) => c.id === "primary");
  const alt = ctx.checklist.find((c) => c.id === "alternative");
  const checklist = ctx.checklist.map(
    (c) => ({
      mark: markForStatus(c.status),
      label: c.label,
      status: c.status.replace(/_/g, " "),
      description: c.description
    })
  );
  return {
    disclaimer: DISCLAIMER7,
    researchBanner: "TRADE DECISION READINESS",
    readinessState: ctx.readinessState.replace(/_/g, " "),
    structureReadableNote: STRUCTURE_NOTE,
    chartBadgeLabel: ctx.chartBadgeLabel,
    headline: ctx.summary.headline,
    currentContext: ctx.summary.currentContext,
    htf: htf?.description ?? "\u2014",
    ltf: ltf?.description ?? "\u2014",
    alignment: align?.description ?? "\u2014",
    location: loc?.description ?? "\u2014",
    primary: primary?.description ?? "\u2014",
    alternative: alt?.description ?? "\u2014",
    checklist,
    confirmed: [...ctx.confirmedObservations],
    notConfirmed: [...ctx.notConfirmedObservations],
    whatWouldClarify: ctx.whatWouldClarify.map(
      (w) => `${w.condition}: ${w.requiredObservation} (${w.source})`
    ),
    warnings: ctx.decisionContextWarnings.map((w) => w.message),
    supplementaryFib: ctx.supplementary.fibonacci,
    supplementaryElliott: ctx.supplementary.elliott,
    supplementaryLiquidity: ctx.supplementary.liquidity,
    educationalConclusion: ctx.summary.educationalConclusion
  };
}
function renderTradeDecisionReadinessContextPanelHtml(panel) {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const rows = panel.checklist.map(
    (r) => `<tr><td>${esc(r.mark)}</td><td>${esc(r.label)}</td><td>${esc(r.status)}</td><td>${esc(r.description)}</td></tr>`
  ).join("");
  const warn = panel.warnings.length > 0 ? `<h4>Review warnings</h4><ul>${panel.warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : "";
  return `<section class="panel msl-trade-decision-readiness">
<h3>${esc(panel.researchBanner)}</h3>
<p class="disclaimer">${esc(panel.disclaimer)}</p>
<p class="muted">${esc(panel.structureReadableNote)}</p>
<h4>A. CURRENT READING</h4>
<p><strong>State:</strong> ${esc(panel.readinessState)}</p>
<p>${esc(panel.headline)}</p>
<p>HTF: ${esc(panel.htf)} \xB7 LTF: ${esc(panel.ltf)} \xB7 Alignment: ${esc(panel.alignment)}</p>
<p>Location: ${esc(panel.location)} \xB7 Primary: ${esc(panel.primary)} \xB7 Alternative: ${esc(panel.alternative)}</p>
<h4>B. STRUCTURE CHECKLIST</h4>
<table class="msl-checklist"><tbody>${rows}</tbody></table>
<h4>C. WHAT IS CONFIRMED?</h4>
<ul>${panel.confirmed.slice(0, 8).map((c) => `<li>${esc(c)}</li>`).join("") || "<li>\u2014</li>"}</ul>
<h4>D. WHAT IS NOT CONFIRMED?</h4>
<ul>${panel.notConfirmed.slice(0, 8).map((c) => `<li>${esc(c)}</li>`).join("") || "<li>\u2014</li>"}</ul>
<h4>E. WHAT WOULD CLARIFY THE CONTEXT?</h4>
<ul>${panel.whatWouldClarify.map((c) => `<li>${esc(c)}</li>`).join("") || "<li>\u2014</li>"}</ul>
${warn}
<h4>G. SUPPLEMENTARY</h4>
<p>${esc(panel.supplementaryFib)}</p>
<p>${esc(panel.supplementaryElliott)}</p>
<p>${esc(panel.supplementaryLiquidity)}</p>
<h4>H. EDUCATIONAL CONCLUSION</h4>
<p>${esc(panel.educationalConclusion)}</p>
</section>`;
}

// src/browser/market-structure-ui-structural-notification-context.ts
var DISCLAIMER8 = "RESEARCH ONLY \xB7 NO TRADING SIGNAL \xB7 NO PREDICTION \xB7 NO AUTOMATED TRADE \xB7 Telegram secrets are not available in the browser bundle.";
var IMPORTANT4 = "Notification content is review-only. Delivery requires a server-side transport with environment-configured Telegram credentials.";
function label8(s) {
  return s ? s.replace(/_/g, " ") : "\u2014";
}
function presentStructuralNotificationContextPanel(ctx) {
  if (!ctx) {
    return {
      disclaimer: DISCLAIMER8,
      researchBanner: "STRUCTURAL NOTIFICATION",
      state: "\u2014",
      channel: "\u2014",
      notificationType: "\u2014",
      priority: "\u2014",
      summary: "\u2014",
      primaryReason: "\u2014",
      messagePreview: "\u2014",
      fingerprint: "\u2014",
      deliveryStatus: "\u2014",
      telegramConfigured: "NOT CONFIGURED",
      suppressed: false,
      suppressionReason: "\u2014",
      importantNote: IMPORTANT4
    };
  }
  const preview = ctx.notificationMessage.length > 1200 ? `${ctx.notificationMessage.slice(0, 1200)}\u2026` : ctx.notificationMessage;
  return {
    disclaimer: DISCLAIMER8,
    researchBanner: "STRUCTURAL NOTIFICATION",
    state: label8(ctx.notificationState),
    channel: label8(ctx.channel),
    notificationType: label8(ctx.notificationType),
    priority: label8(ctx.content.priority),
    summary: ctx.notificationSummary,
    primaryReason: ctx.payload.reasonCodes[0] ? label8(ctx.payload.reasonCodes[0]) : "\u2014",
    messagePreview: preview,
    fingerprint: ctx.fingerprint || "\u2014",
    deliveryStatus: label8(ctx.delivery.status),
    telegramConfigured: "NOT CONFIGURED",
    suppressed: ctx.deduplicationSuppressed,
    suppressionReason: ctx.suppressionReason ?? "\u2014",
    importantNote: IMPORTANT4
  };
}

// src/wave/market-structure/market-structure-educational-ohlcv-window-types.ts
var MARKET_STRUCTURE_EDUCATIONAL_OHLCV_WINDOW_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_EDUCATIONAL_OHLCV_WINDOW_RULE_ID = "MARKET_STRUCTURE_EDUCATIONAL_OHLCV_WINDOW_V1";
var EDUCATIONAL_OHLCV_WINDOW_DEFAULT_SIZE = 50;
var EDUCATIONAL_OHLCV_WINDOW_TIMEFRAME = "1H";

// src/wave/market-structure/market-structure-educational-ohlcv-window-forbidden.ts
var FORBIDDEN_KEYS_LOWER7 = /* @__PURE__ */ new Set([
  "signal",
  "traderecommendation",
  "entry",
  "takeprofit",
  "stoploss",
  "tradeready",
  "tradetrigger",
  "execute",
  "execution",
  "prediction",
  "probability"
]);
function assertNoForbiddenEducationalOhlcvWindowKeys(payload) {
  walk7(payload, "");
}
function walk7(value, path) {
  if (value === null || typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      walk7(value[i], `${path}[${i}]`);
    }
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    const keyLower = key.toLowerCase();
    if (FORBIDDEN_KEYS_LOWER7.has(keyLower)) {
      throw new Error(`forbidden educational ohlcv window key: ${path ? `${path}.` : ""}${key}`);
    }
    walk7(child, path ? `${path}.${key}` : key);
  }
}
function assertNoForbiddenEducationalOhlcvWindowTokens(json) {
  const forbidden = [
    '"BUY"',
    '"SELL"',
    '"LONG"',
    '"SHORT"',
    '"TRADE_SIGNAL"',
    '"ENTRY_SIGNAL"',
    '"TAKE_PROFIT"',
    '"STOP_LOSS"'
  ];
  for (const token of forbidden) {
    if (json.includes(token)) {
      throw new Error(`forbidden educational ohlcv window token: ${token}`);
    }
  }
}

// src/wave/market-structure/market-structure-educational-ohlcv-window.ts
function emptyWindow(input, windowSizeRequested, unresolved, limitations) {
  return finalize(
    {
      symbol: input.symbol ?? null,
      timeframeId: EDUCATIONAL_OHLCV_WINDOW_TIMEFRAME,
      windowSizeRequested,
      windowSizeReturned: 0,
      evaluationBarIndex: Number.isInteger(input.evaluationBarIndex) ? input.evaluationBarIndex : -1,
      evaluationTime: null,
      firstCandleTime: null,
      lastCandleTime: null,
      sortOrder: "OLDEST_TO_NEWEST",
      candles: [],
      unresolved,
      limitations,
      researchFlags: [
        "EDUCATIONAL_DATA_ONLY",
        "NO_TRADING_SIGNAL",
        "NO_PREDICTION",
        "NO_ENTRY_EXIT"
      ]
    },
    input
  );
}
function finalize(partial, _input) {
  const out = {
    schemaVersion: MARKET_STRUCTURE_EDUCATIONAL_OHLCV_WINDOW_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_EDUCATIONAL_OHLCV_WINDOW_RULE_ID,
    ...partial
  };
  assertNoForbiddenEducationalOhlcvWindowKeys(out);
  assertNoForbiddenEducationalOhlcvWindowTokens(JSON.stringify(out));
  return out;
}
function buildMarketStructureEducationalOhlcvWindow(input) {
  const researchFlags = [
    "EDUCATIONAL_DATA_ONLY",
    "NO_TRADING_SIGNAL",
    "NO_PREDICTION",
    "NO_ENTRY_EXIT"
  ];
  const limitations = [
    "Educational OHLCV window is read-only candle history for structure study. It does not generate trade signals."
  ];
  const tfRaw = input.timeframeId ?? EDUCATIONAL_OHLCV_WINDOW_TIMEFRAME;
  const tf = normalizeTimeframeId(tfRaw);
  if (tf !== EDUCATIONAL_OHLCV_WINDOW_TIMEFRAME) {
    return emptyWindow(input, input.windowSize ?? EDUCATIONAL_OHLCV_WINDOW_DEFAULT_SIZE, [
      `Educational OHLCV window supports ${EDUCATIONAL_OHLCV_WINDOW_TIMEFRAME} only; received ${tf}.`
    ], [...limitations, "Timeframe guard rejected non-1H request."]);
  }
  const windowSizeRequested = Math.max(
    1,
    Math.floor(input.windowSize ?? EDUCATIONAL_OHLCV_WINDOW_DEFAULT_SIZE)
  );
  const candles = input.candles ?? [];
  if (candles.length === 0) {
    return emptyWindow(input, windowSizeRequested, ["No OHLCV candles supplied."], [
      ...limitations,
      "Empty candle series."
    ]);
  }
  const evaluationBarIndex = input.evaluationBarIndex;
  if (!Number.isInteger(evaluationBarIndex) || evaluationBarIndex < 0) {
    return emptyWindow(input, windowSizeRequested, ["evaluationBarIndex must be a non-negative integer."], [
      ...limitations
    ]);
  }
  if (evaluationBarIndex >= candles.length) {
    return emptyWindow(input, windowSizeRequested, [
      "evaluationBarIndex must refer to an existing candle index (no future bars)."
    ], [...limitations]);
  }
  const startIndex = Math.max(0, evaluationBarIndex - windowSizeRequested + 1);
  const rows = [];
  const structureMap = input.structurePointTypeByBarIndex ?? {};
  for (let i = startIndex; i <= evaluationBarIndex; i++) {
    const c = candles[i];
    if (!c) {
      continue;
    }
    rows.push({
      candleIndex: i,
      time: c.time,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      volume: c.volume,
      wickHigh: c.high,
      wickLow: c.low,
      structurePointType: structureMap[i] ?? null
    });
  }
  for (const row of rows) {
    if (row.candleIndex > evaluationBarIndex) {
      throw new Error("educational window includes candle index after evaluation bar");
    }
  }
  const unresolved = [];
  if (rows.length < windowSizeRequested) {
    unresolved.push(
      `Only ${rows.length} closed candles available before evaluation bar; requested ${windowSizeRequested}.`
    );
  }
  const evalCandle = candles[evaluationBarIndex];
  return finalize(
    {
      symbol: input.symbol ?? null,
      timeframeId: EDUCATIONAL_OHLCV_WINDOW_TIMEFRAME,
      windowSizeRequested,
      windowSizeReturned: rows.length,
      evaluationBarIndex,
      evaluationTime: evalCandle.time,
      firstCandleTime: rows[0]?.time ?? null,
      lastCandleTime: rows[rows.length - 1]?.time ?? null,
      sortOrder: "OLDEST_TO_NEWEST",
      candles: rows,
      unresolved,
      limitations: [...limitations],
      researchFlags: [...researchFlags]
    },
    input
  );
}

// src/wave/market-structure/market-structure-educational-structural-chart-annotation-types.ts
var MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_CHART_ANNOTATION_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_CHART_ANNOTATION_RULE_ID = "MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_CHART_ANNOTATION_DESCRIPTIVE_V1";

// src/wave/market-structure/market-structure-educational-structural-chart-annotation-forbidden.ts
var FORBIDDEN_KEYS_LOWER8 = /* @__PURE__ */ new Set([
  "traderecommendation",
  "entryorder",
  "takeprofit",
  "stoploss",
  "tradeready",
  "tradetrigger",
  "probability",
  "signalstrength"
]);
function assertNoForbiddenEducationalStructuralChartAnnotationKeys(payload) {
  walk8(payload, "");
}
function walk8(value, path) {
  if (value === null || typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      walk8(value[i], `${path}[${i}]`);
    }
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (FORBIDDEN_KEYS_LOWER8.has(key.toLowerCase())) {
      throw new Error(`forbidden educational chart annotation key: ${path ? `${path}.` : ""}${key}`);
    }
    walk8(child, path ? `${path}.${key}` : key);
  }
}
function assertNoForbiddenEducationalStructuralChartAnnotationTokens(json) {
  const forbidden = [
    '"BUY"',
    '"SELL"',
    '"LONG"',
    '"SHORT"',
    '"TRADE_SIGNAL"',
    '"ENTRY_ORDER"',
    '"TAKE_PROFIT"',
    '"STOP_LOSS"',
    '"TRADE_READY"',
    '"TRADE_TRIGGER"',
    '"AUTOMATED_TRADE"',
    "open a long",
    "open a short",
    "giri\u015F noktas\u0131",
    "short f\u0131rsat"
  ];
  for (const token of forbidden) {
    if (json.toLowerCase().includes(token.toLowerCase())) {
      throw new Error(`forbidden educational chart annotation token: ${token}`);
    }
  }
}

// src/wave/market-structure/market-structure-educational-structural-chart-annotation.ts
var RESEARCH_FLAGS2 = [
  "EDUCATIONAL_CHART_ANNOTATION",
  "RESEARCH_ONLY",
  "NO_TRADING_SIGNAL",
  "NO_PREDICTION",
  "NO_AUTOMATED_TRADE"
];
var WHAT_IF_NOTES_TR = [
  "\xD6nemli SH seviyesine yaln\u0131zca wick gelirse tek ba\u015F\u0131na yap\u0131sal k\u0131r\u0131l\u0131m kabul edilmez (MSL wick/close kurallar\u0131).",
  "SH \xFCzerinde close olu\u015Fursa mevcut MSL break kurallar\u0131 kontrol edilir.",
  "Yap\u0131sal k\u0131r\u0131l\u0131m do\u011Frulan\u0131rsa sonraki geri \xE7ekilme ve HL/LH yap\u0131s\u0131 izlenir.",
  "Mevcut HL bozulursa yap\u0131 yeniden de\u011Ferlendirilir.",
  "HTF ve LTF farkl\u0131la\u015F\u0131rsa MTF context yeniden de\u011Ferlendirilir."
];
function findTfSurface4(surface, tf) {
  if (!surface) {
    return null;
  }
  const id = normalizeTimeframeId(tf);
  return surface.timeframeSurfaces.find((s) => normalizeTimeframeId(s.timeframeId) === id) ?? null;
}
function filterEventsAtOrBeforeE(events, E) {
  return events.filter((e) => e.triggerBarIndex <= E && e.knownAtBarIndex <= E);
}
function buildStructureEvents(ltf, chartTf, E, overlaySpine) {
  const spine = overlaySpine.filter((p) => p.pivotIndex <= E);
  const highs = spine.filter((p) => p.swingType === "HIGH").map((p) => ({
    barIndex: p.pivotIndex,
    price: p.price,
    label: p.structureLabel !== "UNKNOWN" ? p.structureLabel : null
  })).sort((a, b) => b.barIndex - a.barIndex);
  const lows = spine.filter((p) => p.swingType === "LOW").map((p) => ({
    barIndex: p.pivotIndex,
    price: p.price,
    label: p.structureLabel !== "UNKNOWN" ? p.structureLabel : null
  })).sort((a, b) => b.barIndex - a.barIndex);
  const structure = ltf?.structure;
  const bos = structure ? filterEventsAtOrBeforeE(structure.bosEvents, E).slice(-3).map((e) => ({
    barIndex: e.triggerBarIndex,
    price: e.referencePrice,
    direction: e.direction,
    eventId: e.eventId
  })) : [];
  const choch = structure ? filterEventsAtOrBeforeE(structure.chochEvents, E).slice(-3).map((e) => ({
    barIndex: e.triggerBarIndex,
    price: e.referencePrice,
    direction: e.direction,
    eventId: e.eventId
  })) : [];
  const classifications = [];
  if (structure) {
    const hs = structure.highStructure.slice(-4);
    const ls = structure.lowStructure.slice(-4);
    classifications.push(...hs, ...ls);
  }
  return {
    recentSH: highs.slice(0, 5),
    recentSL: lows.slice(0, 5),
    structureClassifications: [...new Set(classifications)],
    recentBos: bos,
    recentChoch: choch
  };
}
function protectedStatusSummary(candidates, unresolvedCount) {
  if (unresolvedCount > 0 || candidates.length > 1) {
    return "AMBIGUOUS";
  }
  if (candidates.length === 1) {
    return candidates[0].statusAtE;
  }
  return "NONE";
}
function buildImportantLevels(ltf, events) {
  const ph = ltf?.protected.protectedHighs ?? [];
  const pl = ltf?.protected.protectedLows ?? [];
  const unres = ltf?.protected.unresolved ?? [];
  const phStatus = protectedStatusSummary(ph, unres.length);
  const plStatus = protectedStatusSummary(pl, unres.length);
  const latestSh = events.recentSH[0] ?? null;
  const latestSl = events.recentSL[0] ?? null;
  return {
    confirmedSH: latestSh ? { barIndex: latestSh.barIndex, price: latestSh.price, label: latestSh.label } : null,
    confirmedSL: latestSl ? { barIndex: latestSl.barIndex, price: latestSl.price, label: latestSl.label } : null,
    protectedHigh: ph.length === 1 ? { price: ph[0].price, status: ph[0].statusAtE, candidateCount: 1 } : ph.length > 1 ? { price: ph[0].price, status: "AMBIGUOUS", candidateCount: ph.length } : null,
    protectedLow: pl.length === 1 ? { price: pl[0].price, status: pl[0].statusAtE, candidateCount: 1 } : pl.length > 1 ? { price: pl[0].price, status: "AMBIGUOUS", candidateCount: pl.length } : null,
    protectedHighStatus: phStatus,
    protectedLowStatus: plStatus,
    protectedHighCandidates: ph.map((c) => ({
      barIndex: c.pivotIndex,
      price: c.price,
      status: c.statusAtE
    })),
    protectedLowCandidates: pl.map((c) => ({
      barIndex: c.pivotIndex,
      price: c.price,
      status: c.statusAtE
    })),
    candidateCounts: {
      protectedHigh: ph.length,
      protectedLow: pl.length,
      bsl: ltf?.liquidity.bslCandidates.length ?? 0,
      ssl: ltf?.liquidity.sslCandidates.length ?? 0
    }
  };
}
function pushAnnotation(list, item) {
  list.push(item);
}
function sortAnnotations(items) {
  return [...items].sort((a, b) => {
    if (a.priority !== b.priority) {
      return a.priority - b.priority;
    }
    const ba = a.barIndex ?? -1;
    const bb = b.barIndex ?? -1;
    if (ba !== bb) {
      return ba - bb;
    }
    return a.id.localeCompare(b.id);
  });
}
function buildMarketStructureEducationalStructuralChartAnnotation(input) {
  const E = input.evaluationBarIndex;
  const chartTf = normalizeTimeframeId(input.chartTimeframeId ?? "1H");
  const ltfTf = normalizeTimeframeId(input.ltfTimeframeId ?? "1H");
  const htfTf = normalizeTimeframeId(input.htfTimeframeId ?? "4H");
  const ltfSurface = findTfSurface4(input.structureSurface, ltfTf);
  const slice = input.chartOverlaySource?.timeframes[chartTf];
  const spine = slice?.externalSpine.map((p) => ({
    pivotIndex: p.pivotIndex,
    price: p.price,
    swingType: p.swingType,
    structureLabel: p.structureLabel
  })) ?? [];
  const ms = input.decisionContext?.marketState;
  const structureEvents = buildStructureEvents(ltfSurface, chartTf, E, spine);
  const importantLevels = buildImportantLevels(ltfSurface, structureEvents);
  const loc = input.decisionContext?.marketLocationSection;
  const transition = input.contextTransition;
  const review = input.structuralReview;
  const alert = input.structuralAlertCandidate;
  const timelineEntry = input.scenarioTimeline?.entries[input.scenarioTimeline.entries.length - 1] ?? null;
  const timelineDiff = timelineEntry?.diffFromPrevious ?? null;
  const annotations = [];
  const limitations = [
    "Educational chart annotations are descriptive only. Colors are not trade signals."
  ];
  const unresolved = [];
  if (chartTf !== "1H") {
    unresolved.push("Educational structural chart annotations target 1H chart timeframe.");
  }
  if (input.evaluationPrice != null && Number.isFinite(input.evaluationPrice)) {
    pushAnnotation(annotations, {
      id: "current-price",
      type: "CURRENT_PRICE",
      category: "META",
      priority: 1,
      barIndex: E,
      price: input.evaluationPrice,
      price2: null,
      title: "MEVCUT F\u0130YAT",
      text: `Mevcut fiyat (evaluation close): ${input.evaluationPrice}`,
      shortText: String(input.evaluationPrice),
      side: "RIGHT",
      visible: true,
      source: "evaluationPrice",
      sourceCode: null,
      semanticColor: "EDUCATIONAL_META"
    });
  }
  if (importantLevels.confirmedSH) {
    const sh = importantLevels.confirmedSH;
    pushAnnotation(annotations, {
      id: `sh-${sh.barIndex}`,
      type: "IMPORTANT_HIGH",
      category: "STRUCTURE",
      priority: 10,
      barIndex: sh.barIndex,
      price: sh.price,
      price2: null,
      title: "\xD6nemli SH",
      text: sh.label ? `\xD6nemli SH \xB7 ${sh.label}` : "\xD6nemli yap\u0131 tepesi (SH)",
      shortText: `SH ${sh.price}`,
      side: "CHART",
      visible: true,
      source: "chartOverlaySpine",
      sourceCode: sh.label,
      semanticColor: "STRUCTURAL_REFERENCE"
    });
  }
  if (importantLevels.confirmedSL) {
    const sl = importantLevels.confirmedSL;
    pushAnnotation(annotations, {
      id: `sl-${sl.barIndex}`,
      type: "IMPORTANT_LOW",
      category: "STRUCTURE",
      priority: 10,
      barIndex: sl.barIndex,
      price: sl.price,
      price2: null,
      title: "\xD6nemli SL",
      text: sl.label ? `\xD6nemli SL \xB7 ${sl.label}` : "\xD6nemli yap\u0131 dibi (SL)",
      shortText: `SL ${sl.price}`,
      side: "CHART",
      visible: true,
      source: "chartOverlaySpine",
      sourceCode: sl.label,
      semanticColor: "STRUCTURAL_REFERENCE"
    });
  }
  if (importantLevels.protectedHighStatus === "AMBIGUOUS") {
    pushAnnotation(annotations, {
      id: "protected-high-ambiguous",
      type: "PROTECTED_HIGH",
      category: "WATCH",
      priority: 15,
      barIndex: null,
      price: importantLevels.protectedHigh?.price ?? null,
      price2: null,
      title: "Protected High \u2014 belirsiz",
      text: `Protected High: AMBIGUOUS (${importantLevels.protectedHighCandidates.length} aday)`,
      shortText: "PH ?",
      side: "PANEL",
      visible: true,
      source: "MSL-9F protected",
      sourceCode: "AMBIGUOUS",
      semanticColor: "WATCH"
    });
  } else if (importantLevels.protectedHigh) {
    pushAnnotation(annotations, {
      id: "protected-high",
      type: "PROTECTED_HIGH",
      category: "STRUCTURE",
      priority: 16,
      barIndex: importantLevels.protectedHighCandidates[0]?.barIndex ?? null,
      price: importantLevels.protectedHigh.price,
      price2: null,
      title: "Protected High",
      text: `Protected High referans\u0131 (${importantLevels.protectedHigh.status})`,
      shortText: `PH ${importantLevels.protectedHigh.price}`,
      side: "CHART",
      visible: true,
      source: "MSL-9F protected",
      sourceCode: importantLevels.protectedHigh.status,
      semanticColor: "STRUCTURAL_REFERENCE"
    });
  }
  if (importantLevels.protectedLowStatus === "AMBIGUOUS") {
    pushAnnotation(annotations, {
      id: "protected-low-ambiguous",
      type: "PROTECTED_LOW",
      category: "WATCH",
      priority: 15,
      barIndex: null,
      price: importantLevels.protectedLow?.price ?? null,
      price2: null,
      title: "Protected Low \u2014 belirsiz",
      text: `Protected Low: AMBIGUOUS (${importantLevels.protectedLowCandidates.length} aday)`,
      shortText: "PL ?",
      side: "PANEL",
      visible: true,
      source: "MSL-9F protected",
      sourceCode: "AMBIGUOUS",
      semanticColor: "WATCH"
    });
  } else if (importantLevels.protectedLow) {
    pushAnnotation(annotations, {
      id: "protected-low",
      type: "PROTECTED_LOW",
      category: "STRUCTURE",
      priority: 16,
      barIndex: importantLevels.protectedLowCandidates[0]?.barIndex ?? null,
      price: importantLevels.protectedLow.price,
      price2: null,
      title: "Protected Low",
      text: `Protected Low referans\u0131 (${importantLevels.protectedLow.status})`,
      shortText: `PL ${importantLevels.protectedLow.price}`,
      side: "CHART",
      visible: true,
      source: "MSL-9F protected",
      sourceCode: importantLevels.protectedLow.status,
      semanticColor: "STRUCTURAL_REFERENCE"
    });
  }
  for (const bos of structureEvents.recentBos) {
    pushAnnotation(annotations, {
      id: `bos-${bos.eventId}`,
      type: "BOS_REFERENCE",
      category: "STRUCTURE",
      priority: 20,
      barIndex: bos.barIndex,
      price: bos.price,
      price2: null,
      title: bos.direction === "UP" ? "BOS UP" : "BOS DOWN",
      text: `BOS ${bos.direction} (yap\u0131sal referans)`,
      shortText: `BOS ${bos.direction}`,
      side: "CHART",
      visible: true,
      source: "MSL-9F bosEvents",
      sourceCode: bos.direction,
      semanticColor: bos.direction === "UP" ? "BULLISH_CONTEXT" : "BEARISH_CONTEXT"
    });
  }
  for (const ch of structureEvents.recentChoch) {
    pushAnnotation(annotations, {
      id: `choch-${ch.eventId}`,
      type: "CHOCH_REFERENCE",
      category: "STRUCTURE",
      priority: 21,
      barIndex: ch.barIndex,
      price: ch.price,
      price2: null,
      title: ch.direction === "UP" ? "CHoCH UP" : "CHoCH DOWN",
      text: `CHoCH ${ch.direction} (kar\u015F\u0131 yap\u0131 referans\u0131)`,
      shortText: `CHoCH ${ch.direction}`,
      side: "CHART",
      visible: true,
      source: "MSL-9F chochEvents",
      sourceCode: ch.direction,
      semanticColor: "WATCH"
    });
  }
  if (ms?.htfTrend) {
    pushAnnotation(annotations, {
      id: "htf-context",
      type: "HTF_CONTEXT",
      category: "HTF_LTF",
      priority: 30,
      barIndex: null,
      price: null,
      price2: null,
      title: `HTF ${htfTf}`,
      text: `HTF trend: ${ms.htfTrend.replace(/_/g, " ")}`,
      shortText: ms.htfTrend,
      side: "PANEL",
      visible: true,
      source: "MSL-19 decisionContext",
      sourceCode: ms.htfTrend,
      semanticColor: ms.htfTrend === "BULLISH" ? "BULLISH_CONTEXT" : ms.htfTrend === "BEARISH" ? "BEARISH_CONTEXT" : "NEUTRAL"
    });
  }
  if (ms?.ltfTrend) {
    pushAnnotation(annotations, {
      id: "ltf-context",
      type: "LTF_CONTEXT",
      category: "HTF_LTF",
      priority: 31,
      barIndex: null,
      price: null,
      price2: null,
      title: `LTF ${ltfTf}`,
      text: `LTF trend: ${ms.ltfTrend.replace(/_/g, " ")}`,
      shortText: ms.ltfTrend,
      side: "PANEL",
      visible: true,
      source: "MSL-19 decisionContext",
      sourceCode: ms.ltfTrend,
      semanticColor: ms.ltfTrend === "BULLISH" ? "BULLISH_CONTEXT" : ms.ltfTrend === "BEARISH" ? "BEARISH_CONTEXT" : "NEUTRAL"
    });
  }
  if (loc?.availability === "ACTIVE") {
    pushAnnotation(annotations, {
      id: "location-note",
      type: "LOCATION_NOTE",
      category: "LOCATION",
      priority: 40,
      barIndex: null,
      price: null,
      price2: null,
      title: "Market Location",
      text: `HTF: ${loc.htfClassification ?? "\u2014"} \xB7 LTF: ${loc.ltfClassification ?? "\u2014"}`,
      shortText: loc.locationComparison ?? "\u2014",
      side: "PANEL",
      visible: true,
      source: "MSL-18 marketLocation",
      sourceCode: loc.locationComparison,
      semanticColor: loc.locationComparison === "DIFFERENT" ? "WATCH" : "NEUTRAL"
    });
  }
  if (transition?.state) {
    pushAnnotation(annotations, {
      id: "transition-note",
      type: "TRANSITION_NOTE",
      category: "WATCH",
      priority: 50,
      barIndex: E,
      price: null,
      price2: null,
      title: "Transition",
      text: transition.state.replace(/_/g, " "),
      shortText: transition.state,
      side: "PANEL",
      visible: true,
      source: "MSL-20 contextTransition",
      sourceCode: transition.state,
      semanticColor: transition.state.includes("COUNTER") ? "BEARISH_CONTEXT" : transition.state.includes("SUPPORTING") ? "BULLISH_CONTEXT" : "NEUTRAL"
    });
  }
  if (review?.reviewEvent.state) {
    const required = review.reviewEvent.required;
    pushAnnotation(annotations, {
      id: "review-note",
      type: "REVIEW_NOTE",
      category: "REVIEW",
      priority: 60,
      barIndex: E,
      price: null,
      price2: null,
      title: required ? "Review gerekli" : "Review",
      text: review.reviewEvent.state.replace(/_/g, " "),
      shortText: review.reviewEvent.state,
      side: "PANEL",
      visible: true,
      source: "MSL-22 structuralReview",
      sourceCode: review.reviewEvent.state,
      semanticColor: required ? "WATCH" : "NEUTRAL"
    });
  }
  if (alert?.alertCandidate.state) {
    pushAnnotation(annotations, {
      id: "alert-note",
      type: "WATCH_NOTE",
      category: "REVIEW",
      priority: 70,
      barIndex: E,
      price: null,
      price2: null,
      title: "Alert candidate",
      text: `${alert.alertCandidate.state.replace(/_/g, " ")} \xB7 ${alert.alertCandidate.priority}`,
      shortText: alert.alertCandidate.state,
      side: "PANEL",
      visible: true,
      source: "MSL-23 alertCandidate",
      sourceCode: alert.alertCandidate.state,
      semanticColor: "WATCH"
    });
  }
  if (input.scenarioInterpretation?.primaryScenario) {
    const p = input.scenarioInterpretation.primaryScenario;
    pushAnnotation(annotations, {
      id: "scenario-primary",
      type: "SCENARIO_NOTE",
      category: "SCENARIOS",
      priority: 80,
      barIndex: null,
      price: null,
      price2: null,
      title: "PRIMARY (descriptive)",
      text: `${p.scenarioType.replace(/_/g, " ")} \xB7 ${p.status.replace(/_/g, " ")}`,
      shortText: p.scenarioType,
      side: "PANEL",
      visible: true,
      source: "MSL-16 scenarioInterpretation",
      sourceCode: p.scenarioType,
      semanticColor: "NEUTRAL"
    });
  }
  const window2 = input.educationalOhlcvWindow;
  if (window2 && window2.candles.length) {
    for (const row of window2.candles) {
      if (row.structurePointType) {
        const candle = row;
        const wickNote = candle.structurePointType === "SH" ? `Wick High: ${candle.wickHigh} \xB7 Close: ${candle.close}` : `Wick Low: ${candle.wickLow} \xB7 Close: ${candle.close}`;
        pushAnnotation(annotations, {
          id: `candle-sp-${row.candleIndex}`,
          type: "STRUCTURE_POINT",
          category: "STRUCTURE",
          priority: 25,
          barIndex: row.candleIndex,
          price: row.structurePointType === "SH" ? row.wickHigh : row.wickLow,
          price2: row.close,
          title: `${row.candleIndex} ${row.structurePointType}`,
          text: wickNote,
          shortText: `${row.structurePointType} @ ${row.candleIndex}`,
          side: "CHART",
          visible: row.candleIndex >= window2.evaluationBarIndex - 50,
          source: "MSL-25 educationalOHLCVWindow",
          sourceCode: row.structurePointType,
          semanticColor: "STRUCTURAL_REFERENCE"
        });
      }
    }
  }
  if (ltfSurface && importantLevels.candidateCounts.bsl > 0) {
    pushAnnotation(annotations, {
      id: "bsl-ref",
      type: "LIQUIDITY_REFERENCE",
      category: "WATCH",
      priority: 90,
      barIndex: null,
      price: null,
      price2: null,
      title: "BSL reference",
      text: `BSL aday say\u0131s\u0131: ${importantLevels.candidateCounts.bsl}`,
      shortText: "BSL ref",
      side: "PANEL",
      visible: true,
      source: "MSL-9F liquidity",
      sourceCode: "BSL",
      semanticColor: "NEUTRAL"
    });
  }
  pushAnnotation(annotations, {
    id: "edu-disclaimer",
    type: "EDUCATIONAL_NOTE",
    category: "META",
    priority: 100,
    barIndex: null,
    price: null,
    price2: null,
    title: "RESEARCH ONLY",
    text: "E\u011Fitim ama\xE7l\u0131 g\xF6rsel anlat\u0131m. Trading signal de\u011Fildir.",
    shortText: "RESEARCH ONLY",
    side: "PANEL",
    visible: true,
    source: "MSL-26",
    sourceCode: null,
    semanticColor: "EDUCATIONAL_META"
  });
  const scenarioSummaryLines = [];
  if (ms) {
    scenarioSummaryLines.push(`HTF ${htfTf}: ${ms.htfTrend ?? "\u2014"}`);
    scenarioSummaryLines.push(`LTF ${ltfTf}: ${ms.ltfTrend ?? "\u2014"}`);
    scenarioSummaryLines.push(`PRIMARY: ${ms.primaryScenarioFamily ?? "\u2014"}`);
    scenarioSummaryLines.push(`ALTERNATIVE: ${ms.alternativeScenarioFamily ?? "\u2014"}`);
    scenarioSummaryLines.push(`LOCATION: ${ms.currentMarketLocationSummary ?? "\u2014"}`);
    scenarioSummaryLines.push(`TRANSITION: ${transition?.state ?? "\u2014"}`);
    scenarioSummaryLines.push(`REVIEW: ${review?.reviewEvent.state ?? "\u2014"}`);
  }
  const out = {
    schemaVersion: MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_CHART_ANNOTATION_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_CHART_ANNOTATION_RULE_ID,
    symbol: input.symbol,
    evaluation: {
      evaluationBarIndex: E,
      evaluationTime: input.evaluationTime,
      evaluationPrice: input.evaluationPrice
    },
    timeframe: {
      chartTimeframe: chartTf,
      htfTimeframe: htfTf,
      ltfTimeframe: ltfTf
    },
    currentStructure: {
      htfTrend: ms?.htfTrend ?? null,
      ltfTrend: ms?.ltfTrend ?? null,
      structureAlignment: ms?.structureAlignment ?? null,
      primaryFamily: ms?.primaryScenarioFamily ?? null,
      primaryStatus: ms?.primaryScenarioStatus ?? null,
      alternativeFamily: ms?.alternativeScenarioFamily ?? null,
      alternativeStatus: ms?.alternativeScenarioStatus ?? null
    },
    importantLevels,
    structureEvents,
    location: {
      htfLocation: input.marketLocation?.htfLeg?.classification ?? loc?.htfClassification ?? null,
      ltfLocation: input.marketLocation?.ltfLeg?.classification ?? loc?.ltfClassification ?? null,
      comparison: input.marketLocation?.locationComparison ?? loc?.locationComparison ?? null
    },
    transition: {
      state: transition?.state ?? null,
      summary: transition?.transition.changes[0] ?? transition?.transition.observations[0] ?? null,
      reassessmentStatus: transition?.reassessment.required ? "REQUIRED" : "NOT_REQUIRED"
    },
    review: {
      state: review?.reviewEvent.state ?? null,
      reviewRequired: review?.reviewEvent.required ?? false,
      primaryReason: review?.reviewEvent.reasons[0]?.code ?? null,
      reviewTargets: review?.reviewEvent.reviewTargets.map((t) => t.replace(/_/g, " ")) ?? []
    },
    alert: {
      state: alert?.alertCandidate.state ?? null,
      candidateState: alert?.alertCandidate.state ?? null,
      priority: alert?.alertCandidate.priority ?? null,
      reasons: alert?.reasons.map((r) => r.code) ?? []
    },
    timeline: {
      changeCodes: timelineDiff?.changeCodes ?? [],
      whatChanged: timelineDiff?.whatChangedLines ?? [],
      whyChanged: timelineDiff?.whyChangedLines ?? []
    },
    scenarioSummaryLines,
    whatIfNotesTr: [...WHAT_IF_NOTES_TR],
    educationalAnnotations: sortAnnotations(annotations),
    limitations: [...limitations],
    researchFlags: [...RESEARCH_FLAGS2],
    unresolved
  };
  assertNoForbiddenEducationalStructuralChartAnnotationKeys(out);
  assertNoForbiddenEducationalStructuralChartAnnotationTokens(JSON.stringify(out));
  return out;
}

// src/wave/market-structure/market-structure-educational-structural-level-overlay-types.ts
var MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_LEVEL_OVERLAY_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_LEVEL_OVERLAY_RULE_ID = "MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_LEVEL_OVERLAY_DESCRIPTIVE_V1";

// src/wave/market-structure/market-structure-educational-structural-level-overlay-forbidden.ts
var FORBIDDEN_KEYS_LOWER9 = /* @__PURE__ */ new Set([
  "traderecommendation",
  "entryorder",
  "takeprofit",
  "stoploss",
  "tradeready",
  "tradetrigger",
  "probability",
  "signalstrength"
]);
function assertNoForbiddenEducationalStructuralLevelOverlayKeys(payload) {
  walk9(payload, "");
}
function walk9(value, path) {
  if (value === null || typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      walk9(value[i], `${path}[${i}]`);
    }
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (FORBIDDEN_KEYS_LOWER9.has(key.toLowerCase())) {
      throw new Error(`forbidden educational structural level overlay key: ${path ? `${path}.` : ""}${key}`);
    }
    walk9(child, path ? `${path}.${key}` : key);
  }
}
function assertNoForbiddenEducationalStructuralLevelOverlayTokens(json) {
  const forbidden = [
    '"BUY"',
    '"SELL"',
    '"LONG"',
    '"SHORT"',
    '"TRADE_SIGNAL"',
    '"ENTRY_ORDER"',
    '"TAKE_PROFIT"',
    '"STOP_LOSS"',
    '"TRADE_READY"',
    '"TRADE_TRIGGER"',
    '"AUTOMATED_TRADE"',
    "BUY ZONE",
    "SELL ZONE",
    "long zone",
    "short zone"
  ];
  for (const token of forbidden) {
    if (json.toLowerCase().includes(token.toLowerCase())) {
      throw new Error(`forbidden educational structural level overlay token: ${token}`);
    }
  }
}

// src/wave/market-structure/market-structure-educational-structural-level-overlay.ts
var RESEARCH_FLAGS3 = [
  "EDUCATIONAL_STRUCTURAL_LEVEL_OVERLAY",
  "RESEARCH_ONLY",
  "NO_TRADING_SIGNAL",
  "NO_PREDICTION",
  "NO_AUTOMATED_TRADE"
];
var MAX_LEVELS = 10;
function findTfSurface5(surface, tf) {
  if (!surface) {
    return null;
  }
  const id = normalizeTimeframeId(tf);
  return surface.timeframeSurfaces.find((s) => normalizeTimeframeId(s.timeframeId) === id) ?? null;
}
function filterEventsAtOrBeforeE2(events, E) {
  return events.filter((e) => e.triggerBarIndex <= E && e.knownAtBarIndex <= E);
}
function priceProximity(a, b) {
  const mid = (Math.abs(a) + Math.abs(b)) / 2;
  const eps = Math.max(mid * 1e-4, 1e-8);
  return Math.abs(a - b) <= eps;
}
function tooltipFor(label9, price, source, tf, status, barIndex) {
  const lines = [label9, `Price: ${price ?? "\u2014"}`, `Source: ${source}`, `TF: ${tf}`, `Status: ${status}`];
  if (barIndex != null) {
    lines.push(`Bar: ${barIndex}`);
  }
  return lines;
}
function pushLevel(list, level) {
  list.push(level);
}
function dedupeAndCapLevels(levels) {
  const sorted = [...levels].sort((a, b) => {
    if (a.priority !== b.priority) {
      return a.priority - b.priority;
    }
    return a.id.localeCompare(b.id);
  });
  const kept = [];
  for (const level of sorted) {
    const levelPrice3 = level.price;
    if (levelPrice3 == null || !Number.isFinite(levelPrice3)) {
      if (level.ambiguous) {
        kept.push(level);
      }
      continue;
    }
    const clash = kept.find((k) => k.price != null && priceProximity(k.price, levelPrice3));
    if (clash) {
      continue;
    }
    kept.push(level);
    if (kept.filter((k) => k.price != null).length >= MAX_LEVELS) {
      break;
    }
  }
  return kept.sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
}
function spineAtE(chartOverlaySource, tf, E) {
  const slice = chartOverlaySource?.timeframes[normalizeTimeframeId(tf)];
  return slice?.externalSpine.filter((p) => p.pivotIndex <= E).map((p) => ({
    pivotIndex: p.pivotIndex,
    price: p.price,
    swingType: p.swingType,
    structureLabel: p.structureLabel
  })) ?? [];
}
function latestSwing(spine, swingType) {
  const rows = spine.filter((p) => p.swingType === swingType).sort((a, b) => b.pivotIndex - a.pivotIndex);
  const row = rows[0];
  if (!row) {
    return null;
  }
  return {
    barIndex: row.pivotIndex,
    price: row.price,
    label: row.structureLabel !== "UNKNOWN" ? row.structureLabel : null
  };
}
function deriveMajorSupport(ltf, latestSl, chartTf) {
  const pl = ltf?.protected.protectedLows ?? [];
  const levels = [];
  if (pl.length > 1) {
    pushLevel(levels, {
      id: "major-support-ambiguous",
      kind: "MAJOR_SUPPORT",
      priority: 2,
      price: null,
      shortLabel: "ANA DESTEK",
      fullLabel: "ANA DESTEK \xB7 AMBIGUOUS",
      colorRole: "GREEN_SUPPORT",
      source: "Protected Low candidates",
      timeframeId: chartTf,
      status: "AMBIGUOUS",
      barIndex: null,
      ambiguous: true,
      tooltipLines: [
        "ANA DESTEK",
        "Status: AMBIGUOUS",
        ...pl.map((c, i) => `Candidate ${i + 1}: ${c.price} (${c.statusAtE})`)
      ]
    });
    for (const [i, c] of pl.entries()) {
      pushLevel(levels, {
        id: `pl-candidate-${i}`,
        kind: "PROTECTED_LOW",
        priority: 7,
        price: c.price,
        shortLabel: "PL",
        fullLabel: "PROTECTED LOW",
        colorRole: "GREEN_SUPPORT",
        source: "Protected Low",
        timeframeId: chartTf,
        status: c.statusAtE,
        barIndex: c.pivotIndex,
        ambiguous: true,
        tooltipLines: tooltipFor("PROTECTED LOW", c.price, "Protected Low", chartTf, c.statusAtE, c.pivotIndex)
      });
    }
    return { levels };
  }
  if (pl.length === 1) {
    const c = pl[0];
    pushLevel(levels, {
      id: "major-support",
      kind: "MAJOR_SUPPORT",
      priority: 2,
      price: c.price,
      shortLabel: "ANA DESTEK",
      fullLabel: "ANA DESTEK",
      colorRole: "GREEN_SUPPORT",
      source: "Protected Low",
      timeframeId: chartTf,
      status: c.statusAtE,
      barIndex: c.pivotIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("ANA DESTEK", c.price, "Protected Low", chartTf, c.statusAtE, c.pivotIndex)
    });
    return { levels };
  }
  if (latestSl) {
    pushLevel(levels, {
      id: "major-support-sl",
      kind: "MAJOR_SUPPORT",
      priority: 2,
      price: latestSl.price,
      shortLabel: "ANA DESTEK",
      fullLabel: "ANA DESTEK",
      colorRole: "GREEN_SUPPORT",
      source: latestSl.label ? `Structure ${latestSl.label}` : "Structural low",
      timeframeId: chartTf,
      status: "CONFIRMED",
      barIndex: latestSl.barIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("ANA DESTEK", latestSl.price, "Confirmed SL", chartTf, "CONFIRMED", latestSl.barIndex)
    });
  }
  return { levels };
}
function deriveMajorResistance(ltf, latestSh, chartTf) {
  const ph = ltf?.protected.protectedHighs ?? [];
  const levels = [];
  if (ph.length > 1) {
    pushLevel(levels, {
      id: "major-resistance-ambiguous",
      kind: "MAJOR_RESISTANCE",
      priority: 3,
      price: null,
      shortLabel: "ANA D\u0130REN\xC7",
      fullLabel: "ANA D\u0130REN\xC7 \xB7 AMBIGUOUS",
      colorRole: "RED_RESISTANCE",
      source: "Protected High candidates",
      timeframeId: chartTf,
      status: "AMBIGUOUS",
      barIndex: null,
      ambiguous: true,
      tooltipLines: [
        "ANA D\u0130REN\xC7",
        "Status: AMBIGUOUS",
        ...ph.map((c, i) => `Candidate ${i + 1}: ${c.price} (${c.statusAtE})`)
      ]
    });
    for (const [i, c] of ph.entries()) {
      pushLevel(levels, {
        id: `ph-candidate-${i}`,
        kind: "PROTECTED_HIGH",
        priority: 6,
        price: c.price,
        shortLabel: "PH",
        fullLabel: "PROTECTED HIGH",
        colorRole: "RED_RESISTANCE",
        source: "Protected High",
        timeframeId: chartTf,
        status: c.statusAtE,
        barIndex: c.pivotIndex,
        ambiguous: true,
        tooltipLines: tooltipFor("PROTECTED HIGH", c.price, "Protected High", chartTf, c.statusAtE, c.pivotIndex)
      });
    }
    return { levels };
  }
  if (ph.length === 1) {
    const c = ph[0];
    pushLevel(levels, {
      id: "major-resistance",
      kind: "MAJOR_RESISTANCE",
      priority: 3,
      price: c.price,
      shortLabel: "ANA D\u0130REN\xC7",
      fullLabel: "ANA D\u0130REN\xC7",
      colorRole: "RED_RESISTANCE",
      source: "Protected High",
      timeframeId: chartTf,
      status: c.statusAtE,
      barIndex: c.pivotIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("ANA D\u0130REN\xC7", c.price, "Protected High", chartTf, c.statusAtE, c.pivotIndex)
    });
    return { levels };
  }
  if (latestSh) {
    pushLevel(levels, {
      id: "major-resistance-sh",
      kind: "MAJOR_RESISTANCE",
      priority: 3,
      price: latestSh.price,
      shortLabel: "ANA D\u0130REN\xC7",
      fullLabel: "ANA D\u0130REN\xC7",
      colorRole: "RED_RESISTANCE",
      source: latestSh.label ? `Structure ${latestSh.label}` : "Structural high",
      timeframeId: chartTf,
      status: "CONFIRMED",
      barIndex: latestSh.barIndex,
      ambiguous: false,
      tooltipLines: tooltipFor(
        "ANA D\u0130REN\xC7",
        latestSh.price,
        "Confirmed SH",
        chartTf,
        "CONFIRMED",
        latestSh.barIndex
      )
    });
  }
  return { levels };
}
function deriveHtfHighLow(htfSurface, htfSpine, htfTf) {
  const ph = htfSurface?.protected.protectedHighs ?? [];
  const pl = htfSurface?.protected.protectedLows ?? [];
  let high = null;
  let low = null;
  if (ph.length === 1) {
    const c = ph[0];
    high = {
      id: "htf-high",
      kind: "HTF_HIGH",
      priority: 4,
      price: c.price,
      shortLabel: "HTF HIGH",
      fullLabel: "HTF HIGH",
      colorRole: "BLUE_HTF_NEUTRAL",
      source: "HTF Protected High",
      timeframeId: htfTf,
      status: c.statusAtE,
      barIndex: c.pivotIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("HTF HIGH", c.price, "HTF Protected High", htfTf, c.statusAtE, c.pivotIndex)
    };
  } else {
    const sh = latestSwing(htfSpine, "HIGH");
    if (sh) {
      high = {
        id: "htf-high",
        kind: "HTF_HIGH",
        priority: 4,
        price: sh.price,
        shortLabel: "HTF HIGH",
        fullLabel: "HTF HIGH",
        colorRole: "BLUE_HTF_NEUTRAL",
        source: sh.label ? `HTF ${sh.label}` : "HTF structural high",
        timeframeId: htfTf,
        status: "CONFIRMED",
        barIndex: sh.barIndex,
        ambiguous: false,
        tooltipLines: tooltipFor("HTF HIGH", sh.price, "HTF structure", htfTf, "CONFIRMED", sh.barIndex)
      };
    }
  }
  if (pl.length === 1) {
    const c = pl[0];
    low = {
      id: "htf-low",
      kind: "HTF_LOW",
      priority: 5,
      price: c.price,
      shortLabel: "HTF LOW",
      fullLabel: "HTF LOW",
      colorRole: "BLUE_HTF_NEUTRAL",
      source: "HTF Protected Low",
      timeframeId: htfTf,
      status: c.statusAtE,
      barIndex: c.pivotIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("HTF LOW", c.price, "HTF Protected Low", htfTf, c.statusAtE, c.pivotIndex)
    };
  } else {
    const sl = latestSwing(htfSpine, "LOW");
    if (sl) {
      low = {
        id: "htf-low",
        kind: "HTF_LOW",
        priority: 5,
        price: sl.price,
        shortLabel: "HTF LOW",
        fullLabel: "HTF LOW",
        colorRole: "BLUE_HTF_NEUTRAL",
        source: sl.label ? `HTF ${sl.label}` : "HTF structural low",
        timeframeId: htfTf,
        status: "CONFIRMED",
        barIndex: sl.barIndex,
        ambiguous: false,
        tooltipLines: tooltipFor("HTF LOW", sl.price, "HTF structure", htfTf, "CONFIRMED", sl.barIndex)
      };
    }
  }
  return { high, low };
}
function protectedSingles(ltf, chartTf, majorAlready) {
  const levels = [];
  const ph = ltf?.protected.protectedHighs ?? [];
  const pl = ltf?.protected.protectedLows ?? [];
  if (ph.length === 1 && !majorAlready.hasPh) {
    const c = ph[0];
    pushLevel(levels, {
      id: "protected-high",
      kind: "PROTECTED_HIGH",
      priority: 6,
      price: c.price,
      shortLabel: "PH",
      fullLabel: "PROTECTED HIGH",
      colorRole: "RED_RESISTANCE",
      source: "Protected High",
      timeframeId: chartTf,
      status: c.statusAtE,
      barIndex: c.pivotIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("PH", c.price, "Protected High", chartTf, c.statusAtE, c.pivotIndex)
    });
  }
  if (pl.length === 1 && !majorAlready.hasPl) {
    const c = pl[0];
    pushLevel(levels, {
      id: "protected-low",
      kind: "PROTECTED_LOW",
      priority: 7,
      price: c.price,
      shortLabel: "PL",
      fullLabel: "PROTECTED LOW",
      colorRole: "GREEN_SUPPORT",
      source: "Protected Low",
      timeframeId: chartTf,
      status: c.statusAtE,
      barIndex: c.pivotIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("PL", c.price, "Protected Low", chartTf, c.statusAtE, c.pivotIndex)
    });
  }
  return levels;
}
function buildMarketStructureEducationalStructuralLevelOverlay(input) {
  const E = input.evaluationBarIndex;
  const chartTf = normalizeTimeframeId(input.chartTimeframeId ?? "1H");
  const ltfTf = normalizeTimeframeId(input.ltfTimeframeId ?? "1H");
  const htfTf = normalizeTimeframeId(input.htfTimeframeId ?? "4H");
  const ltfSurface = findTfSurface5(input.structureSurface, ltfTf);
  const htfSurface = findTfSurface5(input.structureSurface, htfTf);
  const ltfSpine = spineAtE(input.chartOverlaySource, chartTf, E);
  const htfSpine = spineAtE(input.chartOverlaySource, htfTf, E);
  const latestSh = latestSwing(ltfSpine, "HIGH");
  const latestSl = latestSwing(ltfSpine, "LOW");
  const levels = [];
  const zones = [];
  const limitations = [
    "Educational structural level overlay is descriptive only. Colors are not trade direction."
  ];
  const unresolved = [];
  if (chartTf !== "1H") {
    unresolved.push("Educational structural level overlay targets 1H chart timeframe.");
  }
  const ms = input.decisionContext?.marketState;
  if (input.evaluationPrice != null && Number.isFinite(input.evaluationPrice)) {
    pushLevel(levels, {
      id: "current-price",
      kind: "CURRENT",
      priority: 1,
      price: input.evaluationPrice,
      shortLabel: "CURRENT",
      fullLabel: "CURRENT PRICE",
      colorRole: "NEUTRAL_META",
      source: "Evaluation close",
      timeframeId: chartTf,
      status: "EVALUATION",
      barIndex: E,
      ambiguous: false,
      tooltipLines: tooltipFor(
        "CURRENT",
        input.evaluationPrice,
        "Evaluation close",
        chartTf,
        "EVALUATION",
        E
      )
    });
  }
  const majorSupport = deriveMajorSupport(ltfSurface, latestSl, chartTf);
  levels.push(...majorSupport.levels);
  const majorResistance = deriveMajorResistance(ltfSurface, latestSh, chartTf);
  levels.push(...majorResistance.levels);
  const htfBounds = deriveHtfHighLow(htfSurface, htfSpine, htfTf);
  if (htfBounds.high) {
    levels.push(htfBounds.high);
  }
  if (htfBounds.low) {
    levels.push(htfBounds.low);
  }
  const phCount = ltfSurface?.protected.protectedHighs.length ?? 0;
  const plCount = ltfSurface?.protected.protectedLows.length ?? 0;
  levels.push(
    ...protectedSingles(ltfSurface, chartTf, {
      hasPh: phCount === 1,
      hasPl: plCount === 1
    })
  );
  if (latestSh) {
    pushLevel(levels, {
      id: "major-sh",
      kind: "SH",
      priority: 8,
      price: latestSh.price,
      shortLabel: "SH",
      fullLabel: "SWING HIGH",
      colorRole: "RED_RESISTANCE",
      source: latestSh.label ?? "Structure high",
      timeframeId: chartTf,
      status: "CONFIRMED",
      barIndex: latestSh.barIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("SH", latestSh.price, "Structure high", chartTf, "CONFIRMED", latestSh.barIndex)
    });
  }
  if (latestSl) {
    pushLevel(levels, {
      id: "major-sl",
      kind: "SL",
      priority: 8,
      price: latestSl.price,
      shortLabel: "SL",
      fullLabel: "SWING LOW",
      colorRole: "GREEN_SUPPORT",
      source: latestSl.label ?? "Structure low",
      timeframeId: chartTf,
      status: "CONFIRMED",
      barIndex: latestSl.barIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("SL", latestSl.price, "Structure low", chartTf, "CONFIRMED", latestSl.barIndex)
    });
  }
  const structure = ltfSurface?.structure;
  const bos = structure ? filterEventsAtOrBeforeE2(structure.bosEvents, E) : [];
  const choch = structure ? filterEventsAtOrBeforeE2(structure.chochEvents, E) : [];
  const lastBos = bos[bos.length - 1];
  if (lastBos) {
    pushLevel(levels, {
      id: "last-bos",
      kind: lastBos.direction === "UP" ? "BOS_UP" : "BOS_DOWN",
      priority: 9,
      price: lastBos.referencePrice,
      shortLabel: lastBos.direction === "UP" ? "BOS UP" : "BOS DOWN",
      fullLabel: lastBos.direction === "UP" ? "BOS UP" : "BOS DOWN",
      colorRole: lastBos.direction === "UP" ? "GREEN_SUPPORT" : "RED_RESISTANCE",
      source: "BOS event",
      timeframeId: chartTf,
      status: "CONFIRMED",
      barIndex: lastBos.triggerBarIndex,
      ambiguous: false,
      tooltipLines: tooltipFor(
        lastBos.direction === "UP" ? "BOS UP" : "BOS DOWN",
        lastBos.referencePrice,
        "BOS read-model",
        chartTf,
        "CONFIRMED",
        lastBos.triggerBarIndex
      )
    });
  }
  const lastChoch = choch[choch.length - 1];
  if (lastChoch) {
    pushLevel(levels, {
      id: "last-choch",
      kind: "CHOCH",
      priority: 9,
      price: lastChoch.referencePrice,
      shortLabel: "CHoCH",
      fullLabel: "CHoCH",
      colorRole: "NEUTRAL_META",
      source: "CHoCH event",
      timeframeId: chartTf,
      status: "CONFIRMED",
      barIndex: lastChoch.triggerBarIndex,
      ambiguous: false,
      tooltipLines: tooltipFor(
        "CHoCH",
        lastChoch.referencePrice,
        "CHoCH read-model",
        chartTf,
        "CONFIRMED",
        lastChoch.triggerBarIndex
      )
    });
  }
  const bsl = ltfSurface?.liquidity.bslCandidates.filter((c) => c.knownAtBarIndex <= E) ?? [];
  const ssl = ltfSurface?.liquidity.sslCandidates.filter((c) => c.knownAtBarIndex <= E) ?? [];
  const lastBsl = [...bsl].sort((a, b) => b.knownAtBarIndex - a.knownAtBarIndex)[0];
  const lastSsl = [...ssl].sort((a, b) => b.knownAtBarIndex - a.knownAtBarIndex)[0];
  if (lastBsl) {
    pushLevel(levels, {
      id: "bsl",
      kind: "BSL",
      priority: 10,
      price: lastBsl.price,
      shortLabel: "BSL",
      fullLabel: "BSL",
      colorRole: "RED_RESISTANCE",
      source: "Liquidity reference",
      timeframeId: chartTf,
      status: lastBsl.statusAtE,
      barIndex: lastBsl.knownAtBarIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("BSL", lastBsl.price, "Liquidity reference", chartTf, lastBsl.statusAtE, null)
    });
  }
  if (lastSsl) {
    pushLevel(levels, {
      id: "ssl",
      kind: "SSL",
      priority: 10,
      price: lastSsl.price,
      shortLabel: "SSL",
      fullLabel: "SSL",
      colorRole: "GREEN_SUPPORT",
      source: "Liquidity reference",
      timeframeId: chartTf,
      status: lastSsl.statusAtE,
      barIndex: lastSsl.knownAtBarIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("SSL", lastSsl.price, "Liquidity reference", chartTf, lastSsl.statusAtE, null)
    });
  }
  if (htfBounds.high?.price != null && htfBounds.low?.price != null && htfBounds.high.price > htfBounds.low.price) {
    zones.push({
      id: "htf-structural-range",
      kind: "HTF_STRUCTURAL_RANGE",
      topPrice: htfBounds.high.price,
      bottomPrice: htfBounds.low.price,
      shortLabel: "HTF RANGE",
      colorRole: "BLUE_HTF_NEUTRAL"
    });
  }
  const contextBadge = {
    htfTimeframeId: htfTf,
    ltfTimeframeId: ltfTf,
    htfTrendLabel: ms?.htfTrend ?? null,
    ltfTrendLabel: ms?.ltfTrend ?? null,
    disclaimer: "STRUCTURAL LEVELS \xB7 EDUCATIONAL ONLY"
  };
  const finalLevels = dedupeAndCapLevels(levels);
  const result = {
    schemaVersion: MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_LEVEL_OVERLAY_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_LEVEL_OVERLAY_RULE_ID,
    symbol: input.symbol,
    evaluation: {
      evaluationBarIndex: E,
      evaluationTime: input.evaluationTime,
      evaluationPrice: input.evaluationPrice
    },
    timeframe: {
      chartTimeframe: chartTf,
      htfTimeframe: htfTf,
      ltfTimeframe: ltfTf
    },
    researchFlags: [...RESEARCH_FLAGS3],
    limitations,
    unresolved,
    contextBadge,
    levels: finalLevels,
    zones,
    colorSemantics: {
      greenSupportMeans: "Bullish/supporting structural reference",
      redResistanceMeans: "Bearish/resistance structural reference",
      blueHtfMeans: "HTF neutral structural reference",
      notTradeDirection: true
    }
  };
  assertNoForbiddenEducationalStructuralLevelOverlayKeys(result);
  assertNoForbiddenEducationalStructuralLevelOverlayTokens(JSON.stringify(result));
  return result;
}

// src/wave/market-structure/market-structure-educational-elliott-fibonacci-context-types.ts
var MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_FIBONACCI_CONTEXT_SCHEMA_VERSION = "1.0";
var MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_FIBONACCI_CONTEXT_RULE_ID = "MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_FIBONACCI_CONTEXT_DESCRIPTIVE_V1";

// src/wave/market-structure/market-structure-educational-elliott-fibonacci-context-forbidden.ts
var FORBIDDEN_KEYS_LOWER10 = /* @__PURE__ */ new Set([
  "traderecommendation",
  "entryorder",
  "takeprofit",
  "stoploss",
  "tradeready",
  "tradetrigger",
  "probability",
  "signalstrength",
  "confluencescore",
  "tradingscore"
]);
function assertNoForbiddenEducationalElliottFibonacciContextKeys(payload) {
  walk10(payload, "");
}
function walk10(value, path) {
  if (value === null || typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      walk10(value[i], `${path}[${i}]`);
    }
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (FORBIDDEN_KEYS_LOWER10.has(key.toLowerCase())) {
      throw new Error(
        `forbidden educational elliott fibonacci context key: ${path ? `${path}.` : ""}${key}`
      );
    }
    walk10(child, path ? `${path}.${key}` : key);
  }
}
function assertNoForbiddenEducationalElliottFibonacciContextTokens(json) {
  const forbidden = [
    '"BUY"',
    '"SELL"',
    '"LONG"',
    '"SHORT"',
    '"TRADE_SIGNAL"',
    '"ENTRY_ORDER"',
    '"TAKE_PROFIT"',
    '"STOP_LOSS"',
    '"TRADE_READY"',
    '"TRADE_TRIGGER"',
    '"AUTOMATED_TRADE"',
    '"PREDICTION"',
    '"PROBABILITY"',
    '"SCORE"',
    "Wave 3 confirmed",
    "open a long",
    "open a short"
  ];
  for (const token of forbidden) {
    if (json.includes(token)) {
      throw new Error(`forbidden educational elliott fibonacci context token: ${token}`);
    }
  }
}

// src/wave/market-structure/market-structure-educational-fibonacci-anchor.ts
var STRUCTURE_SWING_LABELS = /* @__PURE__ */ new Set(["SH", "SL", "HH", "HL", "LH", "LL"]);
function displayStructureLabel(p) {
  if (STRUCTURE_SWING_LABELS.has(p.structureLabel)) {
    return p.structureLabel;
  }
  return p.swingType === "HIGH" ? "SH" : "SL";
}
function sourceKindForLeg(start, end) {
  const a = displayStructureLabel(start);
  const b = displayStructureLabel(end);
  if (STRUCTURE_SWING_LABELS.has(a) && STRUCTURE_SWING_LABELS.has(b)) {
    return "CONFIRMED_SWING";
  }
  return "STRUCTURE_SPINE";
}
function atrAtBar(candles, barIndex, period = 14) {
  if (!candles.length) {
    return 0;
  }
  const series = computeAtrSeries([...candles], period);
  const idx = Math.min(Math.max(barIndex, 0), series.length - 1);
  return series[idx] ?? 0;
}
function isMeaningfulFibLeg(input) {
  const barSpan = input.endBarIndex - input.startBarIndex;
  const range = Math.abs(input.endPrice - input.startPrice);
  if (barSpan < 1 || range <= 0) {
    return false;
  }
  const atr = Math.max(input.atrAtEnd, 1e-12);
  const rangeVsAtr = range / atr;
  if (rangeVsAtr < 1.25) {
    return false;
  }
  if (barSpan <= 5 && rangeVsAtr < 2.5) {
    return false;
  }
  return true;
}
function legKind(start, end, direction) {
  const s = displayStructureLabel(start);
  const e = displayStructureLabel(end);
  if (direction === "DOWN" && start.swingType === "HIGH" && end.swingType === "LOW") {
    if (s === "SH" || s === "HH" || s === "LH") {
      return "IMPULSE_DOWN";
    }
  }
  if (direction === "UP" && start.swingType === "LOW" && end.swingType === "HIGH") {
    if (s === "SL" || s === "HL" || s === "LL") {
      return "IMPULSE_UP";
    }
  }
  return "SPINE_LEG";
}
function legPriority(kind) {
  switch (kind) {
    case "IMPULSE_DOWN":
      return 4;
    case "IMPULSE_UP":
      return 3;
    case "SPINE_LEG":
      return 2;
    default:
      return 0;
  }
}
function barTimeMs(candles, barIndex) {
  return candles[barIndex]?.time ?? null;
}
function educationalFibAnchorFromCandidate(c, educationalNote) {
  const range = Math.abs(c.endPrice - c.startPrice);
  const mid = (Math.abs(c.startPrice) + Math.abs(c.endPrice)) / 2;
  const pct = mid > 0 ? range / mid * 100 : 0;
  return {
    direction: c.direction,
    startBarIndex: c.startBarIndex,
    startPrice: c.startPrice,
    endBarIndex: c.endBarIndex,
    endPrice: c.endPrice,
    source: c.sourceKind,
    status: "MEANINGFUL_COMPLETED_SWING",
    startTimeMs: c.startTimeMs,
    endTimeMs: c.endTimeMs,
    startStructureLabel: c.startStructureLabel,
    endStructureLabel: c.endStructureLabel,
    priceRange: range,
    priceRangePercent: pct,
    microSwingRejected: false,
    educationalNote: educationalNote ?? null
  };
}
function buildAnchorFromCandidate(c) {
  return educationalFibAnchorFromCandidate(c, null);
}
function enumerateConfirmedSpineLegCandidates(spine, candles, E) {
  const confirmed = spine.filter((p) => p.confirmationBarIndex <= E && p.pivotIndex <= E).sort((a, b) => a.pivotIndex - b.pivotIndex);
  const out = [];
  for (let i = 0; i < confirmed.length; i++) {
    for (let j = i + 1; j < confirmed.length; j++) {
      const start = confirmed[i];
      const end = confirmed[j];
      if (start.swingType === end.swingType) {
        continue;
      }
      let direction = null;
      if (start.swingType === "LOW" && end.swingType === "HIGH" && start.price < end.price) {
        direction = "UP";
      } else if (start.swingType === "HIGH" && end.swingType === "LOW" && start.price > end.price) {
        direction = "DOWN";
      }
      if (!direction) {
        continue;
      }
      out.push({
        direction,
        startBarIndex: start.pivotIndex,
        endBarIndex: end.pivotIndex,
        startPrice: start.price,
        endPrice: end.price,
        startStructureLabel: displayStructureLabel(start),
        endStructureLabel: displayStructureLabel(end),
        startTimeMs: barTimeMs(candles, start.pivotIndex),
        endTimeMs: barTimeMs(candles, end.pivotIndex),
        sourceKind: sourceKindForLeg(start, end),
        legKind: legKind(start, end, direction)
      });
    }
  }
  return out;
}
function rankMeaningfulFibLegCandidates(input) {
  const E = input.evaluationBarIndex;
  const candidates = enumerateConfirmedSpineLegCandidates(input.spine, input.candles, E);
  let microSwingRejected = false;
  const meaningful = [];
  for (const c of candidates) {
    const atrEnd = atrAtBar(input.candles, c.endBarIndex);
    if (isMeaningfulFibLeg({
      startBarIndex: c.startBarIndex,
      endBarIndex: c.endBarIndex,
      startPrice: c.startPrice,
      endPrice: c.endPrice,
      atrAtEnd: atrEnd
    })) {
      meaningful.push(c);
    } else {
      microSwingRejected = true;
    }
  }
  meaningful.sort((a, b) => {
    if (b.endBarIndex !== a.endBarIndex) {
      return b.endBarIndex - a.endBarIndex;
    }
    const pri = legPriority(b.legKind) - legPriority(a.legKind);
    if (pri !== 0) {
      return pri;
    }
    return Math.abs(b.endPrice - b.startPrice) - Math.abs(a.endPrice - a.startPrice);
  });
  return { meaningfulSorted: meaningful, microSwingRejected };
}
function selectMeaningfulFibonacciAnchor(input) {
  const E = input.evaluationBarIndex;
  const { meaningfulSorted: meaningful, microSwingRejected } = rankMeaningfulFibLegCandidates(input);
  if (!meaningful.length) {
    return {
      anchor: null,
      microSwingRejected,
      educationalNote: microSwingRejected ? "Meaningful completed swing not available (local moves rejected)." : "Meaningful completed swing not available.",
      rejectedReason: microSwingRejected ? "REJECT_MICRO_SWING" : "NO_CONFIRMED_PAIR"
    };
  }
  const candidates = enumerateConfirmedSpineLegCandidates(input.spine, input.candles, E);
  const lastSpine = input.spine.filter((p) => p.confirmationBarIndex <= E).sort((a, b) => b.pivotIndex - a.pivotIndex)[0];
  let educationalNote = null;
  let chosen = meaningful[0];
  if (lastSpine && lastSpine.pivotIndex === chosen.endBarIndex) {
    const newerMicro = candidates.find(
      (c) => c.endBarIndex >= lastSpine.pivotIndex && c.startBarIndex >= chosen.endBarIndex - 2 && !meaningful.some(
        (m) => m.startBarIndex === c.startBarIndex && m.endBarIndex === c.endBarIndex && m.direction === c.direction
      )
    );
    if (newerMicro) {
      educationalNote = "CURRENT MOVE INCOMPLETE \xB7 USING LAST COMPLETED MEANINGFUL SWING";
    }
  } else if (chosen.endBarIndex < E - 2) {
    educationalNote = "USING LAST COMPLETED MEANINGFUL SWING";
  }
  const anchor = buildAnchorFromCandidate(chosen);
  if (educationalNote) {
    anchor.educationalNote = educationalNote;
  }
  return {
    anchor,
    microSwingRejected,
    educationalNote,
    rejectedReason: null
  };
}
function spinePivotFromOverlaySlice(slice, E, windowStart) {
  return slice?.externalSpine.filter((p) => p.pivotIndex <= E && p.pivotIndex >= windowStart).map((p) => ({
    pivotIndex: p.pivotIndex,
    price: p.price,
    swingType: p.swingType,
    structureLabel: p.structureLabel,
    confirmationBarIndex: p.confirmationBarIndex
  })).sort((a, b) => a.pivotIndex - b.pivotIndex) ?? [];
}
function pickMeaningfulFibonacciAnchorForTimeframe(slice, E, windowStart) {
  const spine = spinePivotFromOverlaySlice(slice, E, windowStart);
  const candles = slice?.candles ?? [];
  return selectMeaningfulFibonacciAnchor({
    spine,
    candles,
    evaluationBarIndex: E
  });
}

// src/wave/market-structure/market-structure-educational-fibonacci-anchor-classification.ts
function legMetricSnapshot(c, candles) {
  const range = Math.abs(c.endPrice - c.startPrice);
  const mid = (Math.abs(c.startPrice) + Math.abs(c.endPrice)) / 2;
  const pct = mid > 0 ? range / mid * 100 : 0;
  const atr = atrAtBar(candles, c.endBarIndex);
  return {
    percentageRange: pct,
    atrMultiple: atr > 0 ? range / atr : 0,
    durationBars: c.endBarIndex - c.startBarIndex,
    priceRange: range
  };
}
function classifyFibLegCandidate(input) {
  const m = legMetricSnapshot(input.candidate, input.candles);
  const alternatives = input.meaningfulPool.filter(
    (a) => !(a.startBarIndex === input.candidate.startBarIndex && a.endBarIndex === input.candidate.endBarIndex && a.direction === input.candidate.direction)
  ).map((a) => legMetricSnapshot(a, input.candles));
  const largerAlt = alternatives.find((a) => a.percentageRange >= m.percentageRange * 1.5);
  if (m.percentageRange >= 4 && m.atrMultiple >= 2.5 && m.durationBars >= 8) {
    return "CLEARLY_MEANINGFUL";
  }
  if (m.percentageRange < 2.5 && m.atrMultiple < 2.5) {
    if (largerAlt) {
      return "BORDERLINE";
    }
    return "MEANINGFUL_BUT_SMALL";
  }
  if (largerAlt || m.percentageRange >= 2 && m.percentageRange < 4) {
    return "BORDERLINE";
  }
  return "CLEARLY_MEANINGFUL";
}

// src/wave/market-structure/market-structure-educational-fibonacci-anchor-tuning.ts
function sameCandidate(a, b) {
  return a.startBarIndex === b.startBarIndex && a.endBarIndex === b.endBarIndex && a.direction === b.direction;
}
function structurallyConnected(legacy, candidate, evaluationBarIndex) {
  if (candidate.direction !== legacy.direction) {
    return false;
  }
  if (candidate.endBarIndex > evaluationBarIndex) {
    return false;
  }
  const endDelta = Math.abs(candidate.endBarIndex - legacy.endBarIndex);
  if (endDelta > 6) {
    return false;
  }
  const span = legacy.endBarIndex - legacy.startBarIndex;
  const maxLookback = Math.min(160, Math.max(span * 3, 48));
  if (legacy.endBarIndex - candidate.startBarIndex > maxLookback) {
    return false;
  }
  if (evaluationBarIndex - candidate.endBarIndex > 40) {
    return false;
  }
  if (legacy.direction === "DOWN") {
    return candidate.startBarIndex <= legacy.startBarIndex && candidate.startPrice >= legacy.startPrice * 0.995 && candidate.endPrice <= legacy.endPrice * 1.005;
  }
  return candidate.startBarIndex <= legacy.startBarIndex && candidate.startPrice <= legacy.startPrice * 1.005 && candidate.endPrice >= legacy.endPrice * 0.995;
}
function meaningfullyWider(legacy, candidate, candles) {
  const l = legMetricSnapshot(legacy, candles);
  const c = legMetricSnapshot(candidate, candles);
  if (c.priceRange <= l.priceRange) {
    return false;
  }
  const atr = atrAtBar(candles, candidate.endBarIndex);
  const minExtra = Math.max(l.priceRange * 0.12, atr * 0.75);
  return c.priceRange >= l.priceRange + minExtra;
}
function rankTunedCandidate(candidate, legacy, evaluationBarIndex, candles, classRank) {
  const m = legMetricSnapshot(candidate, candles);
  const endProximity = 30 - Math.min(30, Math.abs(candidate.endBarIndex - legacy.endBarIndex) * 4);
  const recency = 20 - Math.min(20, (evaluationBarIndex - candidate.endBarIndex) * 0.5);
  const startPenalty = Math.min(40, (legacy.endBarIndex - candidate.startBarIndex) * 0.15);
  return classRank * 100 + m.percentageRange * 4 + m.atrMultiple * 2 + endProximity + recency - startPenalty;
}
function compareLegacyAndTunedFibonacciAnchor(input) {
  const legacySelection = pickMeaningfulFibonacciAnchorForTimeframe(
    input.slice,
    input.evaluationBarIndex,
    input.windowStart
  );
  const legacyAnchor = legacySelection.anchor;
  if (!legacyAnchor) {
    return {
      legacySelection,
      legacyAnchor: null,
      tunedAnchor: null,
      anchorChanged: false,
      applyTunedToProduction: false,
      selectionReason: "LEGACY_ONLY_NO_ANCHOR",
      legacyClassification: "NOT_MEANINGFUL",
      tunedClassification: "NOT_MEANINGFUL"
    };
  }
  const spine = spinePivotFromOverlaySlice(input.slice, input.evaluationBarIndex, input.windowStart);
  const candles = input.slice?.candles ?? [];
  const { meaningfulSorted } = rankMeaningfulFibLegCandidates({
    spine,
    candles,
    evaluationBarIndex: input.evaluationBarIndex
  });
  const legacyCandidate = meaningfulSorted.find(
    (c) => c.startBarIndex === legacyAnchor.startBarIndex && c.endBarIndex === legacyAnchor.endBarIndex && c.direction === legacyAnchor.direction
  );
  if (!legacyCandidate) {
    return {
      legacySelection,
      legacyAnchor,
      tunedAnchor: legacyAnchor,
      anchorChanged: false,
      applyTunedToProduction: false,
      selectionReason: "LEGACY_RETAINED_NO_BETTER_CANDIDATE",
      legacyClassification: "NOT_MEANINGFUL",
      tunedClassification: "NOT_MEANINGFUL"
    };
  }
  const legacyClass = classifyFibLegCandidate({
    candidate: legacyCandidate,
    candles,
    meaningfulPool: meaningfulSorted
  });
  if (legacyClass === "CLEARLY_MEANINGFUL") {
    return {
      legacySelection,
      legacyAnchor,
      tunedAnchor: legacyAnchor,
      anchorChanged: false,
      applyTunedToProduction: false,
      selectionReason: "LEGACY_RETAINED_CLEARLY_MEANINGFUL",
      legacyClassification: legacyClass,
      tunedClassification: legacyClass
    };
  }
  let best = null;
  let bestScore = -Infinity;
  for (const c of meaningfulSorted) {
    if (sameCandidate(c, legacyCandidate)) {
      continue;
    }
    if (!structurallyConnected(legacyCandidate, c, input.evaluationBarIndex)) {
      continue;
    }
    if (!meaningfullyWider(legacyCandidate, c, candles)) {
      continue;
    }
    const cls = classifyFibLegCandidate({ candidate: c, candles, meaningfulPool: meaningfulSorted });
    const classRank = cls === "CLEARLY_MEANINGFUL" ? 3 : cls === "BORDERLINE" ? 1 : 0;
    if (classRank === 0) {
      continue;
    }
    const score = rankTunedCandidate(c, legacyCandidate, input.evaluationBarIndex, candles, classRank);
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  if (!best) {
    return {
      legacySelection,
      legacyAnchor,
      tunedAnchor: legacyAnchor,
      anchorChanged: false,
      applyTunedToProduction: false,
      selectionReason: "LEGACY_RETAINED_NO_BETTER_CANDIDATE",
      legacyClassification: legacyClass,
      tunedClassification: legacyClass
    };
  }
  const tunedClass = classifyFibLegCandidate({
    candidate: best,
    candles,
    meaningfulPool: meaningfulSorted
  });
  const legacyMetrics = legMetricSnapshot(legacyCandidate, candles);
  const tunedMetrics = legMetricSnapshot(best, candles);
  const note = legacyClass === "BORDERLINE" || legacyClass === "MEANINGFUL_BUT_SMALL" ? "USING WIDER COMPLETED MEANINGFUL SWING (MSL-51 tuning)" : null;
  const tunedAnchor = educationalFibAnchorFromCandidate(best, note);
  const applyTuned = tunedClass === "CLEARLY_MEANINGFUL" && (legacyClass === "BORDERLINE" || legacyClass === "MEANINGFUL_BUT_SMALL") && tunedMetrics.percentageRange > legacyMetrics.percentageRange && tunedMetrics.priceRange > legacyMetrics.priceRange;
  const reason = applyTuned ? tunedClass === "CLEARLY_MEANINGFUL" ? "TUNED_WIDER_CLEARLY_MEANINGFUL_IN_CONTEXT" : "TUNED_IMPROVED_BORDERLINE_CONTEXT" : "LEGACY_RETAINED_NO_BETTER_CANDIDATE";
  return {
    legacySelection,
    legacyAnchor,
    tunedAnchor: applyTuned ? tunedAnchor : legacyAnchor,
    anchorChanged: applyTuned,
    applyTunedToProduction: applyTuned,
    selectionReason: applyTuned ? reason : "LEGACY_RETAINED_NO_BETTER_CANDIDATE",
    legacyClassification: legacyClass,
    tunedClassification: applyTuned ? tunedClass : legacyClass
  };
}
function pickEducationalFibonacciAnchorForTimeframe(input) {
  return compareLegacyAndTunedFibonacciAnchor(input);
}

// src/wave/market-structure/market-structure-educational-elliott-fibonacci-context.ts
var RESEARCH_FLAGS4 = [
  "EDUCATIONAL_ELLIOTT_FIBONACCI_CONTEXT",
  "RESEARCH_ONLY",
  "NO_TRADING_SIGNAL",
  "NO_PREDICTION",
  "NO_AUTOMATED_TRADE"
];
var RETRACE_RATIOS = [0.236, 0.382, 0.5, 0.618, 0.786, 1];
var EXTENSION_RATIOS = [1.272, 1.618];
function spineAtE2(chartOverlaySource, tf, E, windowStart) {
  const slice = chartOverlaySource?.timeframes[normalizeTimeframeId(tf)];
  return slice?.externalSpine.filter((p) => p.pivotIndex <= E && p.pivotIndex >= windowStart).map((p) => ({
    pivotIndex: p.pivotIndex,
    price: p.price,
    swingType: p.swingType,
    structureLabel: p.structureLabel
  })).sort((a, b) => a.pivotIndex - b.pivotIndex) ?? [];
}
function priceProximity2(a, b) {
  const mid = (Math.abs(a) + Math.abs(b)) / 2;
  return Math.abs(a - b) <= Math.max(mid * 1e-4, 1e-8);
}
function retracePrice(direction, start, end, ratio) {
  const range = Math.abs(end - start);
  if (direction === "UP") {
    return end - range * ratio;
  }
  return end + range * ratio;
}
function extensionPrice(direction, start, end, ratio) {
  const range = Math.abs(end - start);
  if (direction === "UP") {
    return end + range * (ratio - 1);
  }
  return end - range * (ratio - 1);
}
function buildFibSection(anchor, overlay, evaluationPrice, selectionMeta) {
  const emptyFib = {
    anchor: selectionMeta.fibonacciEstablished ? anchor : null,
    retracementLevels: [],
    extensionLevels: [],
    structureOverlaps: [],
    currentPriceRegionNote: null,
    fibonacciEstablished: selectionMeta.fibonacciEstablished,
    fibonacciStatusNote: selectionMeta.fibonacciStatusNote,
    microSwingRejected: selectionMeta.microSwingRejected
  };
  if (!anchor || anchor.endPrice === anchor.startPrice || anchor.status !== "MEANINGFUL_COMPLETED_SWING" || !selectionMeta.fibonacciEstablished) {
    return emptyFib;
  }
  const retracementLevels = RETRACE_RATIOS.map((ratio) => ({
    ratio,
    price: retracePrice(anchor.direction, anchor.startPrice, anchor.endPrice, ratio),
    label: `${ratio}`,
    status: "EDUCATIONAL_REFERENCE",
    kind: "RETRACEMENT"
  }));
  const extensionLevels = [];
  if (Math.abs(anchor.endPrice - anchor.startPrice) > 0) {
    for (const ratio of EXTENSION_RATIOS) {
      extensionLevels.push({
        ratio,
        price: extensionPrice(anchor.direction, anchor.startPrice, anchor.endPrice, ratio),
        label: `${ratio}`,
        status: "EDUCATIONAL_REFERENCE",
        kind: "EXTENSION"
      });
    }
  }
  const structureOverlaps = [];
  const refs = overlay?.levels.filter((l) => l.price != null && l.kind !== "CURRENT") ?? [];
  for (const fib of retracementLevels) {
    for (const ref of refs) {
      if (priceProximity2(fib.price, ref.price)) {
        structureOverlaps.push({
          ratio: fib.ratio,
          fibPrice: fib.price,
          structureLabel: ref.shortLabel,
          structurePrice: ref.price,
          note: `${fib.ratio} retracement overlaps with ${ref.fullLabel} reference`
        });
      }
    }
  }
  let currentPriceRegionNote = null;
  if (evaluationPrice != null) {
    const sorted = [...retracementLevels].sort(
      (a, b) => Math.abs(a.price - evaluationPrice) - Math.abs(b.price - evaluationPrice)
    );
    const nearest = sorted[0];
    if (nearest) {
      currentPriceRegionNote = `Evaluation price is nearest the ${nearest.ratio} educational retracement region (descriptive only).`;
    }
  }
  return {
    anchor,
    retracementLevels,
    extensionLevels,
    structureOverlaps,
    currentPriceRegionNote,
    fibonacciEstablished: true,
    fibonacciStatusNote: anchor.educationalNote ?? null,
    microSwingRejected: selectionMeta.microSwingRejected
  };
}
function buildElliottCounts(spine) {
  if (spine.length < 3) {
    return [
      {
        countKind: "PRIMARY_POSSIBLE",
        label: "PRIMARY POSSIBLE COUNT",
        waves: [],
        status: "UNRESOLVED"
      }
    ];
  }
  const recent = spine.slice(-6);
  const primaryWaves = [];
  const impulseLabels = ["Possible Wave 1", "Possible Wave 2", "Possible Wave 3", "Possible Wave 4", "Possible Wave 5"];
  for (let i = 0; i < recent.length - 1 && i < impulseLabels.length; i++) {
    const a = recent[i];
    const b = recent[i + 1];
    primaryWaves.push({
      label: impulseLabels[i],
      waveType: i % 2 === 0 ? "IMPULSE" : "CORRECTIVE",
      startBarIndex: a.pivotIndex,
      endBarIndex: b.pivotIndex,
      startPrice: a.price,
      endPrice: b.price,
      direction: b.price >= a.price ? "UP" : "DOWN",
      confidenceStatus: "POSSIBLE",
      status: "POSSIBLE",
      notes: [`${a.structureLabel} \u2192 ${b.structureLabel} segment (descriptive)`]
    });
  }
  const altWaves = [];
  const abc = recent.slice(-4);
  const abcLabels = ["Possible A", "Possible B", "Possible C"];
  for (let i = 0; i < abc.length - 1 && i < abcLabels.length; i++) {
    const a = abc[i];
    const b = abc[i + 1];
    altWaves.push({
      label: abcLabels[i],
      waveType: "CORRECTIVE",
      startBarIndex: a.pivotIndex,
      endBarIndex: b.pivotIndex,
      startPrice: a.price,
      endPrice: b.price,
      direction: b.price >= a.price ? "UP" : "DOWN",
      confidenceStatus: "ALTERNATIVE",
      status: "ALTERNATIVE",
      notes: ["Alternative corrective interpretation"]
    });
  }
  return [
    {
      countKind: "PRIMARY_POSSIBLE",
      label: "PRIMARY POSSIBLE COUNT",
      waves: primaryWaves,
      status: primaryWaves.length ? "POSSIBLE" : "UNRESOLVED"
    },
    {
      countKind: "ALTERNATIVE_POSSIBLE",
      label: "ALTERNATIVE COUNT",
      waves: altWaves,
      status: altWaves.length ? "ALTERNATIVE" : "UNRESOLVED"
    }
  ];
}
function buildElliottInvalidation(counts, anchor) {
  const w1 = counts[0]?.waves[0];
  const w2 = counts[0]?.waves[1];
  if (w1 && w2 && anchor?.direction === "UP") {
    return {
      educationalInvalidation: true,
      description: "Under this possible count, if price moves below the Possible Wave 1 origin, the primary interpretation may need reassessment (educational only).",
      referencePrice: w1.startPrice,
      referenceBarIndex: w1.startBarIndex
    };
  }
  if (w1 && anchor?.direction === "DOWN") {
    return {
      educationalInvalidation: true,
      description: "Under this possible count, if price moves above the Possible Wave 1 origin, the primary interpretation may need reassessment (educational only).",
      referencePrice: w1.startPrice,
      referenceBarIndex: w1.startBarIndex
    };
  }
  return null;
}
function structureRelationshipNotes(counts, input) {
  const notes = [];
  const w3 = counts[0]?.waves[2];
  if (w3?.direction === "UP") {
    notes.push("Possible Wave 3 context: structural expansion segment (descriptive, not a signal).");
  }
  const bos = input.educationalStructuralLevelOverlay?.levels.find(
    (l) => l.kind === "BOS_UP" || l.kind === "BOS_DOWN"
  );
  if (bos && w3) {
    notes.push(
      `Possible Wave 3 context may be discussed alongside ${bos.shortLabel} structural reference (descriptive).`
    );
  }
  const choch = input.educationalStructuralLevelOverlay?.levels.find((l) => l.kind === "CHOCH");
  if (choch) {
    notes.push(
      "Possible corrective context: CHoCH may indicate the current Elliott interpretation should be reassessed (descriptive)."
    );
  }
  return notes;
}
function compareHtfLtf(ltf, htf) {
  if (!htf) {
    return "NOT_AVAILABLE";
  }
  const lDir = ltf.counts[0]?.waves[0]?.direction ?? null;
  const hDir = htf.counts[0]?.waves[0]?.direction ?? null;
  if (!lDir || !hDir) {
    return "UNRESOLVED";
  }
  return lDir === hDir ? "ALIGNED" : "DIFFERENT";
}
function buildTfContext(tf, E, windowStart, input) {
  const slice = input.chartOverlaySource?.timeframes[normalizeTimeframeId(tf)];
  const evalBar = slice?.evaluationBarIndex ?? E;
  const htfTf = normalizeTimeframeId(input.htfTimeframeId ?? "4H");
  const winStart = normalizeTimeframeId(tf) === htfTf && slice ? Math.max(0, evalBar - Math.min(slice.candles.length, 120) + 1) : windowStart;
  const spine = spineAtE2(input.chartOverlaySource, tf, evalBar, winStart);
  const tuning = pickEducationalFibonacciAnchorForTimeframe({
    slice,
    evaluationBarIndex: evalBar,
    windowStart: winStart
  });
  const selection = tuning.legacySelection;
  const anchor = tuning.applyTunedToProduction ? tuning.tunedAnchor : tuning.legacyAnchor;
  const fibonacciEstablished = anchor != null && anchor.status === "MEANINGFUL_COMPLETED_SWING";
  const fibonacciStatusNote = fibonacciEstablished ? anchor.educationalNote ?? null : selection.educationalNote ?? "NOT ESTABLISHED \u2014 Meaningful completed swing not available.";
  const fibonacci = buildFibSection(anchor, input.educationalStructuralLevelOverlay, input.evaluationPrice, {
    fibonacciEstablished,
    fibonacciStatusNote,
    microSwingRejected: selection.microSwingRejected
  });
  const counts = buildElliottCounts(spine);
  const elliott = {
    counts,
    structureRelationshipNotes: structureRelationshipNotes(counts, input),
    educationalInvalidation: buildElliottInvalidation(counts, anchor),
    htfLtfRelation: "UNRESOLVED"
  };
  return { timeframeId: tf, fibonacci, elliott };
}
function buildMarketStructureEducationalElliottFibonacciContext(input) {
  const E = input.evaluationBarIndex;
  const chartTf = normalizeTimeframeId(input.chartTimeframeId ?? "1H");
  const ltfTf = normalizeTimeframeId(input.ltfTimeframeId ?? "1H");
  const htfTf = normalizeTimeframeId(input.htfTimeframeId ?? "4H");
  const windowStart = Math.max(0, E - (input.educationalOhlcvWindow?.windowSizeReturned ?? 50) + 1);
  const limitations = [
    "Elliott and Fibonacci context is educational and descriptive only.",
    "Levels are not entry, exit, take-profit, or prediction targets."
  ];
  const unresolved = [];
  if (chartTf !== "1H") {
    unresolved.push("Educational Elliott/Fibonacci context targets 1H chart timeframe.");
  }
  if (!input.educationalOhlcvWindow) {
    unresolved.push("Educational OHLCV window unavailable.");
  }
  const ltf = buildTfContext(ltfTf, E, windowStart, input);
  const htfSlice = input.chartOverlaySource?.timeframes[htfTf];
  const htf = htfSlice != null ? buildTfContext(htfTf, htfSlice.evaluationBarIndex, Math.max(0, htfSlice.evaluationBarIndex - 120), input) : null;
  const relation = compareHtfLtf(ltf.elliott, htf?.elliott ?? null);
  ltf.elliott = { ...ltf.elliott, htfLtfRelation: relation };
  if (htf) {
    htf.elliott = { ...htf.elliott, htfLtfRelation: relation };
  }
  const ms = input.decisionContext?.marketState;
  const loc = input.marketLocation?.locationComparisonNote ?? null;
  const primary = ltf.elliott.counts.find((c) => c.countKind === "PRIMARY_POSSIBLE");
  const alt = ltf.elliott.counts.find((c) => c.countKind === "ALTERNATIVE_POSSIBLE");
  const whatIfNotes = [];
  if (ltf.elliott.educationalInvalidation) {
    whatIfNotes.push(ltf.elliott.educationalInvalidation.description);
  }
  whatIfNotes.push(
    "Possible Wave 2 context: price remaining above the relevant structural low is one educational reading (not a trade rule)."
  );
  if (input.educationalStructuralLevelOverlay?.levels.some((l) => l.kind === "BOS_UP")) {
    whatIfNotes.push(
      "Possible Wave 3 context: new structural expansion / BOS may support this interpretation (descriptive only)."
    );
  }
  const result = {
    schemaVersion: MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_FIBONACCI_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_FIBONACCI_CONTEXT_RULE_ID,
    symbol: input.symbol,
    evaluation: {
      evaluationBarIndex: E,
      evaluationTime: input.evaluationTime,
      evaluationPrice: input.evaluationPrice
    },
    timeframe: {
      chartTimeframe: chartTf,
      htfTimeframe: htfTf,
      ltfTimeframe: ltfTf
    },
    researchFlags: [...RESEARCH_FLAGS4],
    limitations,
    unresolved,
    ltf,
    htf,
    summaryPanel: {
      currentStructureLines: [
        ms?.htfTrend ? `HTF: ${ms.htfTrend}` : "HTF: \u2014",
        ms?.ltfTrend ? `LTF: ${ms.ltfTrend}` : "LTF: \u2014"
      ],
      marketLocationLine: loc,
      fibonacciSummary: ltf.fibonacci.fibonacciEstablished && ltf.fibonacci.anchor ? `Anchor (${ltf.fibonacci.anchor.source}): ${ltf.fibonacci.anchor.direction === "UP" ? "Confirmed swing low \u2192 confirmed swing high" : "Confirmed swing high \u2192 confirmed swing low"}` : ltf.fibonacci.fibonacciStatusNote,
      elliottPrimarySummary: primary?.waves.length ? primary.waves.map((w) => w.label.replace("Possible Wave ", "")).join(" \u2192 ") : null,
      elliottAlternativeSummary: alt?.waves.length ? alt.waves.map((w) => w.label.replace("Possible ", "")).join(" \u2192 ") : null,
      structuralObservation: ltf.fibonacci.structureOverlaps[0]?.note ?? null,
      whatIfNotes,
      disclaimer: "DESCRIPTIVE ONLY \xB7 NOT A PREDICTION \xB7 NOT A TRADE SIGNAL"
    },
    descriptiveOnly: true,
    noPrediction: true,
    noTradingSignal: true
  };
  assertNoForbiddenEducationalElliottFibonacciContextKeys(result);
  assertNoForbiddenEducationalElliottFibonacciContextTokens(JSON.stringify(result));
  return result;
}

// src/browser/market-structure-ui-presenter-types.ts
function assertNoForbiddenTradingTokens(payload) {
  const forbidden = [
    '"BUY"',
    '"SELL"',
    '"LONG"',
    '"SHORT"',
    '"ENTRY"',
    '"EXIT"',
    '"SIGNAL"',
    '"confluenceScore"',
    '"probability"',
    '"signalStrength"',
    '"causedBy"',
    '"triggeredBy"',
    '"caused"',
    '"led to"',
    '"confirmed trade"'
  ];
  for (const token of forbidden) {
    if (payload.includes(token)) {
      throw new Error(`forbidden token in UI view-model: ${token}`);
    }
  }
}

// src/browser/market-structure-ui-presenter.ts
var DEMO_UNAVAILABLE_DEFAULT = "DEMO MSL data unavailable: 1H-aligned research fixture required";
var lastDecisionContextBySymbol = /* @__PURE__ */ new Map();
var lastContextTransitionBySymbol = /* @__PURE__ */ new Map();
var lastTradePlanningBySymbol = /* @__PURE__ */ new Map();
var lastStructuralReviewBySymbol = /* @__PURE__ */ new Map();
var lastAlertFingerprintBySymbol = /* @__PURE__ */ new Map();
var lastNotificationBySymbol = /* @__PURE__ */ new Map();
var notificationHistoryBySymbol = /* @__PURE__ */ new Map();
var CORE_RESEARCH_DISCLAIMER = "Observational co-occurrence only. Not a trading signal, entry, exit, stop, target, or production rule.";
var SCENARIO_GLOBAL_DISCLAIMER = "Scenario interpretation only. Descriptive structure context at evaluation \u2014 not a trading signal, prediction, or entry/exit.";
function formatScenarioTypeLabel(type) {
  return type.replace(/_/g, " ");
}
function formatScenarioStatusLabel(status) {
  return status.replace(/_/g, " ");
}
function presentScenarioCard(role, scenario) {
  const inv = scenario.structuralInvalidation;
  const liq = scenario.liquidityContext;
  const liqParts = [];
  if (liq.bslCandidateCount > 0) {
    liqParts.push(`BSL candidates ${liq.bslCandidateCount}`);
  }
  if (liq.sslCandidateCount > 0) {
    liqParts.push(`SSL candidates ${liq.sslCandidateCount}`);
  }
  if (liq.eqhObservationCount > 0) {
    liqParts.push(`EQH ${liq.eqhObservationCount}`);
  }
  if (liq.eqlObservationCount > 0) {
    liqParts.push(`EQL ${liq.eqlObservationCount}`);
  }
  const refLabel = inv.status === "SINGLE_REFERENCE" && inv.referencePrice != null ? `${inv.side === "PROTECTED_LOW" ? "SL" : inv.side === "PROTECTED_HIGH" ? "SH" : "REF"} ${formatPrice(inv.referencePrice)}` : null;
  return {
    role,
    scenarioTypeLabel: formatScenarioTypeLabel(scenario.scenarioType),
    statusLabel: formatScenarioStatusLabel(scenario.status),
    htfTrend: scenario.timeframeContext.htfTrendContext,
    ltfTrend: scenario.timeframeContext.ltfTrendContext,
    observedEvidence: [...scenario.observedEvidence],
    requiredTransitions: scenario.requiredTransitions.map((t) => t.replace(/_/g, " ")),
    structuralInvalidationLabel: inv.status.replace(/_/g, " "),
    structuralInvalidationNote: inv.descriptiveNote,
    structuralReferencePivotIndex: inv.status === "SINGLE_REFERENCE" ? inv.pivotIndex : null,
    structuralReferenceLabel: refLabel,
    liquiditySummary: liqParts.length ? liqParts.join(" \xB7 ") : "No BSL/SSL candidates counted at LTF",
    liquidityInteractionFamilies: [...liq.observedInteractionFamilies],
    interpretation: scenario.interpretation
  };
}
function presentScenarioInterpretationPanel(surface) {
  const ctx = buildMarketStructureScenarioInterpretationContext({ surface });
  const primary = ctx.primaryScenario ? presentScenarioCard("PRIMARY", ctx.primaryScenario) : null;
  const alternative = ctx.alternativeScenario ? presentScenarioCard("ALTERNATIVE", ctx.alternativeScenario) : null;
  const globalInterpretation = primary?.statusLabel === "WAITING FOR TRANSITION" && alternative ? "Current HTF/LTF relationship does not establish a directional execution condition. Scenario interpretation only." : "Descriptive scenario read-model at evaluation. No trading signal.";
  return {
    schemaVersion: ctx.schemaVersion,
    globalDisclaimer: SCENARIO_GLOBAL_DISCLAIMER,
    researchOnlyBanner: "RESEARCH ONLY \xB7 No trading signal \xB7 No prediction \xB7 No entry/exit",
    primary,
    alternative,
    globalInterpretation,
    limitations: [...ctx.limitations]
  };
}
function formatUtcTimestamp2(ms) {
  if (ms == null || !Number.isFinite(ms) || ms <= 0) {
    return null;
  }
  return new Date(ms).toISOString().replace("T", " ").replace(".000Z", " UTC");
}
function formatPrice(value) {
  if (!Number.isFinite(value)) {
    return "\u2014";
  }
  return value.toLocaleString(void 0, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8
  });
}
function structureEventRow(e) {
  return {
    id: e.eventId,
    summary: `${e.eventType} ${e.direction} ref@${formatPrice(e.referencePrice)} bar ${e.triggerBarIndex}`
  };
}
function protectedRow(index, c) {
  return {
    index,
    price: formatPrice(c.price),
    pivotIndex: c.pivotIndex,
    statusAtE: c.statusAtE,
    type: c.type
  };
}
function countAdvanced(events, type) {
  return events.filter((e) => e.eventType === type).length;
}
function lifecycleCounts(phases) {
  const counts = {};
  for (const p of phases) {
    counts[p.phase] = (counts[p.phase] ?? 0) + 1;
  }
  return Object.fromEntries(
    Object.entries(counts).sort(([a], [b]) => a.localeCompare(b))
  );
}
function mssRow(e) {
  return {
    id: e.eventId,
    summary: `${e.mssDirection} ${e.primaryReferenceKind} @ ${formatPrice(e.referencePrice)} scope ${e.referenceScope} pivot ${e.referencePivotIndex} trigger ${e.triggerBarIndex}`
  };
}
function sameTfRow(a) {
  return {
    id: a.associationId,
    summary: `${a.associationType} liq ${a.sourceLiquidityEventId} \u2192 struct ${a.targetStructureEventId}`
  };
}
function orderingRow(r) {
  return {
    id: r.relationId,
    summary: `${r.htfEventFamily} / ${r.ltfEventFamily} \xB7 ${r.orderingRelation}`
  };
}
function assoc9dRow(a) {
  return {
    id: a.associationId,
    summary: `${a.associationType} \xB7 ${a.orderingRelation} \xB7 ${a.htfLiquidityEventFamily}\u2192${a.ltfStructureEventFamily}`
  };
}
function assoc9eRow(a) {
  return {
    id: a.associationId,
    summary: `${a.associationType} \xB7 ${a.orderingRelation} \xB7 ${a.htfEventFamily}\u2192${a.ltfEventFamily}`
  };
}
function presentTimeframeCard(surface) {
  const { structure, protected: prot, liquidity, events, mss, sameTfAssociations, researchMetadata } = surface;
  return {
    timeframeId: surface.timeframeId,
    trendContext: prot.trendContext,
    highStructure: [...structure.highStructure],
    lowStructure: [...structure.lowStructure],
    structurePairCount: structure.structurePairCount,
    zigzagSpineCount: structure.zigzagSpineCount,
    internalStructureCount: structure.internalStructureCount,
    externalStructureCount: structure.externalStructureCount,
    structureEvents: {
      bosCount: structure.bosEvents.length,
      chochCount: structure.chochEvents.length,
      bosRows: structure.bosEvents.map(structureEventRow),
      chochRows: structure.chochEvents.map(structureEventRow)
    },
    protectedHighs: prot.protectedHighs.map((c, i) => protectedRow(i + 1, c)),
    protectedLows: prot.protectedLows.map((c, i) => protectedRow(i + 1, c)),
    multipleProtectedHighs: prot.protectedHighs.length > 1,
    multipleProtectedLows: prot.protectedLows.length > 1,
    bslCount: liquidity.bslCandidates.length,
    sslCount: liquidity.sslCandidates.length,
    eqhCount: liquidity.equalHighObservations.length,
    eqlCount: liquidity.equalLowObservations.length,
    poolCount: liquidity.liquidityPools.length,
    wickTouchCount: events.wickTouches.length,
    sweepCount: countAdvanced(events.advancedEvents, "LIQUIDITY_SWEEP"),
    takenCount: countAdvanced(events.advancedEvents, "LIQUIDITY_TAKEN"),
    reclaimCount: countAdvanced(events.advancedEvents, "LIQUIDITY_RECLAIM"),
    lifecycleCounts: lifecycleCounts(events.lifecycleProjections),
    mssEventRows: mss.events.map(mssRow),
    mssCount: mss.events.length,
    sameTfAssociationCount: sameTfAssociations.liquidityStructureAssociations.length,
    sameTfAssociationRows: sameTfAssociations.liquidityStructureAssociations.map(sameTfRow),
    evaluationBarIndex: researchMetadata.evaluationBarIndex,
    evaluationTimestampUtc: formatUtcTimestamp2(researchMetadata.evaluationTimestamp) ?? "\u2014"
  };
}
function presentTimeframeTier1Card(card) {
  return {
    timeframeId: card.timeframeId,
    trendContext: card.trendContext,
    highStructure: card.highStructure,
    lowStructure: card.lowStructure,
    structurePairCount: card.structurePairCount,
    bosCount: card.structureEvents.bosCount,
    chochCount: card.structureEvents.chochCount,
    protectedHighs: card.protectedHighs,
    protectedLows: card.protectedLows,
    multipleProtectedHighs: card.multipleProtectedHighs,
    multipleProtectedLows: card.multipleProtectedLows,
    bslCount: card.bslCount,
    sslCount: card.sslCount,
    eqhCount: card.eqhCount,
    eqlCount: card.eqlCount,
    poolCount: card.poolCount
  };
}
function presentTimeframeTier2Card(card) {
  return {
    timeframeId: card.timeframeId,
    zigzagSpineCount: card.zigzagSpineCount,
    internalStructureCount: card.internalStructureCount,
    externalStructureCount: card.externalStructureCount,
    structureEvents: card.structureEvents,
    wickTouchCount: card.wickTouchCount,
    sweepCount: card.sweepCount,
    takenCount: card.takenCount,
    reclaimCount: card.reclaimCount,
    lifecycleCounts: card.lifecycleCounts,
    mssPresentationNote: "MSS_RESEARCH_ONLY_NOT_SIGNAL",
    mssEventRows: card.mssEventRows,
    mssCount: card.mssCount,
    sameTfAssociationCount: card.sameTfAssociationCount,
    sameTfAssociationRows: card.sameTfAssociationRows,
    evaluationBarIndex: card.evaluationBarIndex,
    evaluationTimestampUtc: card.evaluationTimestampUtc
  };
}
function presentMtfTier1(mtf) {
  return {
    htfTimeframeId: mtf.htfTimeframeId,
    ltfTimeframeId: mtf.ltfTimeframeId,
    htfSourceTrack: mtf.htfSourceTrack,
    structureAlignment: mtf.structureAlignment,
    liquiditySideAlignment: mtf.liquiditySideAlignment,
    liquidityLifecycleAlignment: mtf.liquidityLifecycleAlignment,
    ltfEvaluationTimestampUtc: mtf.ltfEvaluationTimestampUtc,
    htfEvaluationTimestampUtc: mtf.htfEvaluationTimestampUtc
  };
}
function presentMtfTier2(mtf) {
  return {
    relationCount: mtf.relationCount,
    evaluationRelationCount: mtf.evaluationRelationCount,
    htfEventFamilyCounts: mtf.htfEventFamilyCounts,
    ltfEventFamilyCounts: mtf.ltfEventFamilyCounts,
    representativeRelationRows: mtf.representativeRelationRows,
    replayRelationRows: mtf.replayRelationRows,
    liquidityToStructureCount: mtf.liquidityToStructureCount,
    liquidityToStructureRows: mtf.liquidityToStructureRows,
    structureToMssCount: mtf.structureToMssCount,
    structureToMssRows: mtf.structureToMssRows,
    orderingPresentationNote: "TEMPORAL_ORDERING_ONLY",
    associationPresentationNote: "DESCRIPTIVE_ASSOCIATION_ONLY"
  };
}
function findSurface2(ctx, tf) {
  return ctx.timeframeSurfaces.find((s) => s.timeframeId === tf) ?? null;
}
function presentMtfSummary(ctx, includeReplay) {
  const panel = ctx.mtfPanel;
  if (!panel) {
    return null;
  }
  const ordering = panel.eventOrdering;
  return {
    htfTimeframeId: panel.htfTimeframeId,
    ltfTimeframeId: panel.ltfTimeframeId,
    htfSourceTrack: panel.htfSourceTrack,
    structureAlignment: panel.structureAlignment?.state ?? null,
    liquiditySideAlignment: panel.liquidityAlignment?.sideAlignment ?? null,
    liquidityLifecycleAlignment: panel.liquidityAlignment?.lifecycleAlignment ?? null,
    relationCount: ordering?.relationCount ?? 0,
    evaluationRelationCount: ordering?.evaluationRelationCount ?? 0,
    htfEventFamilyCounts: ordering?.htfEventFamilyCounts ?? {},
    ltfEventFamilyCounts: ordering?.ltfEventFamilyCounts ?? {},
    representativeRelationRows: (ordering?.representativeEvaluationRelations ?? []).map(orderingRow),
    replayRelationRows: includeReplay && ordering?.replayRelations ? ordering.replayRelations.map(orderingRow) : null,
    liquidityToStructureCount: panel.liquidityToStructureAssociations.length,
    liquidityToStructureRows: panel.liquidityToStructureAssociations.map(assoc9dRow),
    structureToMssCount: panel.structureToMssAssociations.length,
    structureToMssRows: panel.structureToMssAssociations.map(assoc9eRow),
    ltfEvaluationTimestampUtc: formatUtcTimestamp2(
      panel.evaluationMetadata?.ltfEvaluationTimestamp
    ),
    htfEvaluationTimestampUtc: formatUtcTimestamp2(
      panel.evaluationMetadata?.htfEvaluationTimestamp ?? null
    )
  };
}
function collectDebugLines(ctx) {
  const lines = [];
  for (const s of ctx.timeframeSurfaces) {
    lines.push(
      `${s.timeframeId} evalBar=${s.researchMetadata.evaluationBarIndex} evalTs=${s.researchMetadata.evaluationTimestamp}`
    );
  }
  if (ctx.mtfPanel?.evaluationMetadata) {
    const m = ctx.mtfPanel.evaluationMetadata;
    lines.push(`MTF horizonBars=${m.horizonBars}`);
  }
  for (const a of ctx.mtfPanel?.liquidityToStructureAssociations ?? []) {
    lines.push(
      `9D ${a.associationId} knownAt=${a.knownAtTimestamp} visibleAtEval=${a.visibleAtEvaluation}`
    );
  }
  for (const a of ctx.mtfPanel?.structureToMssAssociations ?? []) {
    lines.push(
      `9E ${a.associationId} knownAt=${a.knownAtTimestamp} visibleAtEval=${a.visibleAtEvaluation}`
    );
  }
  for (const s of ctx.timeframeSurfaces) {
    for (const e of s.mss.events) {
      lines.push(`MSS ${e.eventId} knownAtBar=${e.knownAtBarIndex} trigger=${e.triggerBarIndex}`);
    }
  }
  return lines.sort((a, b) => a.localeCompare(b));
}
function presentMarketStructureUiViewModel(input) {
  const includeReplay = input.includeReplayRelations === true;
  const demoMsg = input.loadStatus === "demo_unavailable" ? input.demoUnavailableMessage ?? DEMO_UNAVAILABLE_DEFAULT : null;
  if (input.loadStatus !== "ready" || !input.surface) {
    const vm2 = {
      loadStatus: input.loadStatus,
      symbol: input.symbol,
      dataMode: input.dataMode,
      demoUnavailableMessage: demoMsg,
      errorMessage: input.errorMessage ?? null,
      researchFlags: [],
      limitations: [],
      presentationTaxonomy: null,
      evaluationLtfUtc: null,
      evaluationHtfUtc: null,
      fifteenMStatus: "NOT_ESTABLISHED",
      timeframeCards: { fourH: null, oneH: null },
      mtfSummary: null,
      tier1: null,
      tier2: null,
      scenarioInterpretation: null,
      scenarioTimeline: null,
      marketLocation: null,
      structureDecisionContext: null,
      contextTransition: null,
      tradePlanningContext: null,
      structuralReviewContext: null,
      structuralAlertCandidateContext: null,
      structuralNotificationContext: null,
      tradeDecisionReadinessContext: null,
      education: null,
      educationalStructuralChartAnnotation: null,
      educationalStructuralLevelOverlay: null,
      educationalElliottFibonacciContext: null,
      unresolved: [],
      debugDetailLines: [],
      forbiddenTokenScan: { ok: true }
    };
    const json2 = JSON.stringify(vm2);
    assertNoForbiddenTradingTokens(json2);
    return vm2;
  }
  const ctx = input.surface;
  const fourH = findSurface2(ctx, "4H");
  const oneH = findSurface2(ctx, "1H");
  const mtf = presentMtfSummary(ctx, includeReplay);
  const unresolved = [...ctx.unresolved].map((u) => ({
    sourceContext: u.sourceContext,
    code: u.code,
    message: u.message
  })).sort((a, b) => {
    if (a.sourceContext !== b.sourceContext) {
      return a.sourceContext.localeCompare(b.sourceContext);
    }
    if (a.code !== b.code) {
      return a.code.localeCompare(b.code);
    }
    return a.message.localeCompare(b.message);
  });
  const fourHCard = fourH ? presentTimeframeCard(fourH) : null;
  const oneHCard = oneH ? presentTimeframeCard(oneH) : null;
  const debugDetailLines = collectDebugLines(ctx);
  const taxonomy = ctx.presentationTaxonomy;
  const scenarioInterpretation = presentScenarioInterpretationPanel(ctx);
  const scenarioTimelineReadModel = buildScenarioTimelineReadModel({
    snapshots: input.scenarioTimelineSnapshots ?? []
  });
  const scenarioTimeline = presentScenarioTimelinePanel(scenarioTimelineReadModel);
  const scenarioCtx = buildMarketStructureScenarioInterpretationContext({ surface: ctx });
  const marketLocationCtx = input.evaluationPrice != null && Number.isFinite(input.evaluationPrice) ? buildMarketStructureMarketLocationContext({
    scenarioInterpretation: scenarioCtx,
    structureSurface: ctx,
    evaluationPrice: input.evaluationPrice,
    chartOverlaySource: input.chartOverlaySource ?? null
  }) : null;
  const marketLocation = presentMarketLocationPanel(marketLocationCtx);
  const previousDecisionContext = input.previousDecisionContext ?? lastDecisionContextBySymbol.get(input.symbol) ?? null;
  const decisionContextModel = buildMarketStructureDecisionContext({
    scenarioInterpretation: scenarioCtx,
    scenarioTimeline: scenarioTimelineReadModel,
    marketLocation: marketLocationCtx,
    structureSurface: ctx
  });
  const structureDecisionContext = presentDecisionContextPanel(decisionContextModel);
  const contextTransitionModel = buildMarketStructureContextTransition({
    previousDecisionContext,
    currentDecisionContext: decisionContextModel,
    previousTimelineSnapshot: scenarioTimelineReadModel.previous,
    currentTimelineSnapshot: scenarioTimelineReadModel.current,
    scenarioInterpretation: scenarioCtx
  });
  const contextTransition = presentContextTransitionPanel(contextTransitionModel);
  const tradePlanningModel = buildMarketStructureTradePlanningContext({
    decisionContext: decisionContextModel,
    contextTransition: contextTransitionModel,
    scenarioInterpretation: scenarioCtx,
    marketLocation: marketLocationCtx,
    structureSurface: ctx,
    evaluationPrice: input.evaluationPrice ?? null
  });
  const tradePlanningContext = presentTradePlanningContextPanel(tradePlanningModel);
  const previousContextTransition = lastContextTransitionBySymbol.get(input.symbol) ?? null;
  const previousTradePlanning = lastTradePlanningBySymbol.get(input.symbol) ?? null;
  const structuralReviewModel = buildMarketStructureStructuralReviewContext({
    previousDecisionContext,
    currentDecisionContext: decisionContextModel,
    previousContextTransition,
    currentContextTransition: contextTransitionModel,
    previousTradePlanningContext: previousTradePlanning,
    currentTradePlanningContext: tradePlanningModel,
    previousTimelineSnapshot: scenarioTimelineReadModel.previous,
    currentTimelineSnapshot: scenarioTimelineReadModel.current,
    scenarioInterpretation: scenarioCtx,
    evaluationPrice: input.evaluationPrice ?? null
  });
  const structuralReviewContext = presentStructuralReviewContextPanel(structuralReviewModel);
  const previousStructuralReview = lastStructuralReviewBySymbol.get(input.symbol) ?? null;
  const structuralAlertCandidateModel = buildMarketStructureStructuralAlertCandidateContext({
    currentReviewContext: structuralReviewModel,
    previousReviewContext: previousStructuralReview,
    currentDecisionContext: decisionContextModel,
    previousDecisionContext,
    currentContextTransition: contextTransitionModel,
    previousContextTransition,
    currentTradePlanningContext: tradePlanningModel,
    previousTradePlanningContext: previousTradePlanning,
    currentTimelineSnapshot: scenarioTimelineReadModel.current,
    previousTimelineSnapshot: scenarioTimelineReadModel.previous,
    evaluationPrice: input.evaluationPrice ?? null,
    symbol: input.symbol,
    previousAlertFingerprint: lastAlertFingerprintBySymbol.get(input.symbol) ?? null
  });
  const structuralAlertCandidateContext = presentStructuralAlertCandidateContextPanel(
    structuralAlertCandidateModel
  );
  if (structuralAlertCandidateModel.deduplication.fingerprint) {
    lastAlertFingerprintBySymbol.set(
      input.symbol,
      structuralAlertCandidateModel.deduplication.fingerprint
    );
  }
  const structuralNotificationModel = buildMarketStructureStructuralNotificationContext({
    alertCandidate: structuralAlertCandidateModel,
    previousNotificationContext: lastNotificationBySymbol.get(input.symbol) ?? null,
    notificationHistory: notificationHistoryBySymbol.get(input.symbol) ?? [],
    symbol: input.symbol,
    channel: "TELEGRAM"
  });
  const structuralNotificationContext = presentStructuralNotificationContextPanel(
    structuralNotificationModel
  );
  lastNotificationBySymbol.set(input.symbol, structuralNotificationModel);
  lastStructuralReviewBySymbol.set(input.symbol, structuralReviewModel);
  lastDecisionContextBySymbol.set(input.symbol, decisionContextModel);
  lastContextTransitionBySymbol.set(input.symbol, contextTransitionModel);
  lastTradePlanningBySymbol.set(input.symbol, tradePlanningModel);
  const evalBar = input.evaluationBarIndex ?? oneH?.evaluationBarIndex ?? 0;
  const evalTs = findSurface2(ctx, "1H")?.researchMetadata.evaluationTimestamp ?? (oneH?.evaluationTimestampUtc ? Date.parse(`${oneH.evaluationTimestampUtc.replace(" UTC", "")}Z`) : null);
  const educationalOhlcvWindow = input.ltfCandles?.length && Number.isInteger(evalBar) ? buildMarketStructureEducationalOhlcvWindow({
    candles: input.ltfCandles,
    evaluationBarIndex: evalBar,
    symbol: input.symbol,
    timeframeId: "1H"
  }) : null;
  const educationalOverlayInput = {
    symbol: input.symbol,
    evaluationBarIndex: evalBar,
    evaluationPrice: input.evaluationPrice ?? null,
    evaluationTime: Number.isFinite(evalTs) ? evalTs : null,
    chartTimeframeId: "1H",
    htfTimeframeId: "4H",
    ltfTimeframeId: "1H",
    structureSurface: ctx,
    chartOverlaySource: input.chartOverlaySource ?? null,
    scenarioInterpretation: scenarioCtx,
    scenarioTimeline: scenarioTimelineReadModel,
    marketLocation: marketLocationCtx,
    decisionContext: decisionContextModel,
    contextTransition: contextTransitionModel,
    tradePlanning: tradePlanningModel,
    structuralReview: structuralReviewModel,
    structuralAlertCandidate: structuralAlertCandidateModel,
    structuralNotification: structuralNotificationModel,
    educationalOhlcvWindow
  };
  const educationalStructuralChartAnnotation = buildMarketStructureEducationalStructuralChartAnnotation(educationalOverlayInput);
  const educationalStructuralLevelOverlay = buildMarketStructureEducationalStructuralLevelOverlay(educationalOverlayInput);
  const educationalElliottFibonacciContext = buildMarketStructureEducationalElliottFibonacciContext({
    ...educationalOverlayInput,
    educationalStructuralChartAnnotation,
    educationalStructuralLevelOverlay
  });
  const tradeDecisionReadinessModel = buildMarketStructureTradeDecisionReadinessContext({
    symbol: input.symbol,
    evaluationBarIndex: evalBar,
    evaluationPrice: input.evaluationPrice ?? null,
    decisionContext: decisionContextModel,
    contextTransition: contextTransitionModel,
    tradePlanningContext: tradePlanningModel,
    structuralReviewContext: structuralReviewModel,
    structuralAlertCandidateContext: structuralAlertCandidateModel,
    structuralNotificationContext: structuralNotificationModel,
    scenarioInterpretation: scenarioCtx,
    scenarioTimeline: scenarioTimelineReadModel,
    marketLocation: marketLocationCtx,
    structureSurface: ctx,
    educationalOhlcvWindow,
    educationalStructuralChartAnnotation,
    educationalStructuralLevelOverlay,
    educationalElliottFibonacciContext
  });
  const tradeDecisionReadinessContext = presentTradeDecisionReadinessContextPanel(
    tradeDecisionReadinessModel
  );
  const tier1 = {
    timeframeCards: {
      fourH: fourHCard ? presentTimeframeTier1Card(fourHCard) : null,
      oneH: oneHCard ? presentTimeframeTier1Card(oneHCard) : null
    },
    mtfSummary: mtf ? presentMtfTier1(mtf) : null,
    scenarioInterpretation,
    scenarioTimeline,
    marketLocation,
    structureDecisionContext,
    contextTransition,
    tradePlanningContext,
    structuralReviewContext,
    structuralAlertCandidateContext,
    structuralNotificationContext,
    tradeDecisionReadinessContext,
    coreLimitations: [...taxonomy.coreLimitations],
    coreResearchDisclaimer: CORE_RESEARCH_DISCLAIMER,
    unresolved,
    nativeHtfResearchPresentation: ctx.nativeHtfResearchPresentation,
    confluencePresentationStatus: ctx.confluencePresentationStatus
  };
  const tier2 = {
    timeframeCards: {
      fourH: fourHCard ? presentTimeframeTier2Card(fourHCard) : null,
      oneH: oneHCard ? presentTimeframeTier2Card(oneHCard) : null
    },
    mtfSummary: mtf ? presentMtfTier2(mtf) : null,
    researchPresentationFlags: [...taxonomy.researchPresentationFlags],
    technicalLimitations: [...taxonomy.technicalLimitations],
    limitations: [...ctx.limitations],
    debugDetailLines
  };
  const vm = {
    loadStatus: "ready",
    symbol: input.symbol,
    dataMode: input.dataMode,
    demoUnavailableMessage: null,
    errorMessage: null,
    researchFlags: [...ctx.researchFlags],
    limitations: [...ctx.limitations],
    presentationTaxonomy: taxonomy,
    evaluationLtfUtc: mtf?.ltfEvaluationTimestampUtc ?? oneH?.evaluationTimestampUtc ?? null,
    evaluationHtfUtc: mtf?.htfEvaluationTimestampUtc ?? fourH?.evaluationTimestampUtc ?? null,
    fifteenMStatus: "NOT_ESTABLISHED",
    timeframeCards: {
      fourH: fourHCard,
      oneH: oneHCard
    },
    mtfSummary: mtf,
    tier1,
    tier2,
    scenarioInterpretation,
    scenarioTimeline,
    marketLocation,
    structureDecisionContext,
    contextTransition,
    tradePlanningContext,
    structuralReviewContext,
    structuralAlertCandidateContext,
    structuralNotificationContext,
    tradeDecisionReadinessContext,
    education: null,
    educationalStructuralChartAnnotation,
    educationalStructuralLevelOverlay,
    educationalElliottFibonacciContext,
    unresolved,
    debugDetailLines,
    forbiddenTokenScan: { ok: true }
  };
  const json = JSON.stringify(vm);
  assertNoForbiddenTradingTokens(json);
  return vm;
}
function attachEducationPanelToViewModel(vm, education) {
  return { ...vm, education };
}

// src/browser/market-structure-ui-education-presenter.ts
var NOT_ESTABLISHED_TFS = /* @__PURE__ */ new Set(["15M"]);
var RELATION_LABELS = /* @__PURE__ */ new Set(["HH", "HL", "LH", "LL"]);
function formatEducationPrice(value) {
  if (!Number.isFinite(value)) {
    return "\u2014";
  }
  return value.toLocaleString(void 0, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8
  });
}
function spinePointType(p) {
  return p.swingType === "HIGH" ? "SH" : "SL";
}
function relationFromStructureLabel(label9) {
  if (!label9 || !RELATION_LABELS.has(label9)) {
    return null;
  }
  return label9;
}
function buildStructurePointRowsFromSlice(slice) {
  const { candles, externalSpine, timeframeId, evaluationBarIndex } = slice;
  const rows = [];
  let lastSh = null;
  let lastSl = null;
  for (const p of externalSpine) {
    if (p.confirmationBarIndex > evaluationBarIndex) {
      continue;
    }
    const candle = candles[p.pivotIndex];
    if (!candle) {
      continue;
    }
    const type = spinePointType(p);
    const wickPrice = type === "SH" ? candle.high : candle.low;
    const prevSame = type === "SH" ? lastSh : lastSl;
    const delta = prevSame !== null ? wickPrice - prevSame.wickPrice : null;
    const row = {
      rowId: `${timeframeId}:${p.pivotIndex}:${type}`,
      pivotIndex: p.pivotIndex,
      timeMs: candle.time,
      timeUtc: formatUtcTimestamp2(candle.time) ?? "\u2014",
      timeframeId,
      type,
      wickPrice,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
      volume: candle.volume,
      structureLabel: p.structureLabel !== "UNKNOWN" ? p.structureLabel : null,
      previousSameSidePivotIndex: prevSame?.pivotIndex ?? null,
      previousSameSideWick: prevSame?.wickPrice ?? null,
      deltaFromPreviousSameSide: delta,
      relationLabel: relationFromStructureLabel(
        p.structureLabel !== "UNKNOWN" ? p.structureLabel : null
      )
    };
    rows.push(row);
    if (type === "SH") {
      lastSh = row;
    } else {
      lastSl = row;
    }
  }
  return rows.sort((a, b) => a.pivotIndex - b.pivotIndex);
}
function buildCandleInspectorModel(input) {
  const candle = input.candles[input.pivotIndex];
  if (!candle) {
    return null;
  }
  const sp = input.structurePoints.find((r) => r.pivotIndex === input.pivotIndex);
  const tSec = Math.floor(candle.time / 1e3);
  const eventsAtCandle = input.projection?.markers.filter(
    (m) => Math.floor(m.time / 1e3) === tSec
  ) ?? [];
  const structureLabels2 = eventsAtCandle.filter((m) => m.category === "STRUCTURE" && m.kind !== "SH" && m.kind !== "SL").map((m) => m.kind);
  return {
    pivotIndex: input.pivotIndex,
    timeMs: candle.time,
    timeUtc: formatUtcTimestamp2(candle.time) ?? "\u2014",
    timeframeId: input.timeframeId,
    open: candle.open,
    high: candle.high,
    low: candle.low,
    close: candle.close,
    volume: candle.volume,
    structureAtCandle: sp?.type ?? null,
    structureLabels: structureLabels2,
    eventsAtCandle
  };
}
function formatCandleInspectorHtml(model) {
  const lines = [
    "Candle",
    model.timeUtc,
    "",
    `Open: ${formatEducationPrice(model.open)}`,
    `High: ${formatEducationPrice(model.high)}`,
    `Low: ${formatEducationPrice(model.low)}`,
    `Close: ${formatEducationPrice(model.close)}`,
    `Volume: ${formatEducationPrice(model.volume)}`,
    "",
    `Index: ${model.pivotIndex}`,
    `Timeframe: ${model.timeframeId}`
  ];
  if (model.structureAtCandle) {
    lines.push(`Structure: ${model.structureAtCandle}`);
  }
  if (model.structureLabels.length) {
    lines.push(`Labels: ${model.structureLabels.join(", ")}`);
  }
  const breaks = model.eventsAtCandle.filter((m) => m.category === "BREAK");
  for (const b of breaks) {
    lines.push(`${b.kind} ${b.metadata.direction ?? ""}`.trim());
  }
  return lines.join("\n");
}
function buildScenarioStructureNavLinks(scenario, structurePoints) {
  if (!scenario) {
    return [];
  }
  const links = [];
  for (const sc of [scenario.primaryScenario, scenario.alternativeScenario]) {
    if (!sc) {
      continue;
    }
    const inv = sc.structuralInvalidation;
    if (inv.status === "SINGLE_REFERENCE" && inv.pivotIndex != null && inv.referencePrice != null) {
      const match = structurePoints.find((r) => r.pivotIndex === inv.pivotIndex);
      const side = inv.side === "PROTECTED_HIGH" ? "PROTECTED_HIGH" : inv.side === "PROTECTED_LOW" ? "PROTECTED_LOW" : "STRUCTURE";
      const typeLabel = match?.type ?? (inv.side === "PROTECTED_LOW" ? "SL" : "SH");
      links.push({
        label: `${typeLabel} ${formatEducationPrice(inv.referencePrice)}`,
        pivotIndex: inv.pivotIndex,
        timeMs: match?.timeMs ?? 0,
        side
      });
    }
  }
  return links;
}
function structurePointTypeMap(rows) {
  const map = {};
  for (const row of rows) {
    map[row.pivotIndex] = row.type;
  }
  return map;
}
function presentEducationalOhlcvWindowPanel(input) {
  const window2 = buildMarketStructureEducationalOhlcvWindow({
    candles: input.candles,
    evaluationBarIndex: input.evaluationBarIndex,
    symbol: input.symbol,
    timeframeId: "1H",
    structurePointTypeByBarIndex: structurePointTypeMap(input.structurePoints)
  });
  if (window2.windowSizeReturned === 0) {
    return null;
  }
  return {
    symbol: window2.symbol,
    timeframeId: "1H",
    evaluationBarIndex: window2.evaluationBarIndex,
    evaluationTimeUtc: formatUtcTimestamp2(window2.evaluationTime) ?? "\u2014",
    windowSizeRequested: window2.windowSizeRequested,
    windowSizeReturned: window2.windowSizeReturned,
    firstCandleTimeUtc: formatUtcTimestamp2(window2.firstCandleTime) ?? "\u2014",
    lastCandleTimeUtc: formatUtcTimestamp2(window2.lastCandleTime) ?? "\u2014",
    sortOrder: window2.sortOrder,
    candles: window2.candles.map((c) => ({
      candleIndex: c.candleIndex,
      timeUtc: formatUtcTimestamp2(c.time) ?? "\u2014",
      open: formatEducationPrice(c.open),
      high: formatEducationPrice(c.high),
      low: formatEducationPrice(c.low),
      close: formatEducationPrice(c.close),
      volume: formatEducationPrice(c.volume),
      wickHigh: formatEducationPrice(c.wickHigh),
      wickLow: formatEducationPrice(c.wickLow),
      structurePointType: c.structurePointType
    })),
    limitations: window2.limitations,
    disclaimer: "Educational data only \xB7 RESEARCH ONLY \xB7 NO TRADING SIGNAL \xB7 NO PREDICTION \xB7 NO ENTRY / EXIT"
  };
}
function presentMarketStructureEducationPanel(input) {
  const tf = normalizeTimeframeId(input.chartTimeframeId);
  if (NOT_ESTABLISHED_TFS.has(tf)) {
    return {
      chartTimeframeId: tf,
      fifteenMStatus: "NOT_ESTABLISHED",
      availability: "NOT_ESTABLISHED",
      statusMessage: "15M structure education data is not established.",
      structurePoints: [],
      scenarioNavLinks: [],
      educationalOhlcvWindow: null
    };
  }
  const slice = input.chartSource.timeframes[tf];
  if (!slice || input.projection.availability !== "ACTIVE") {
    return {
      chartTimeframeId: tf,
      fifteenMStatus: "NOT_ESTABLISHED",
      availability: "NOT_ESTABLISHED",
      statusMessage: input.projection.statusMessage ?? "Chart not active for this timeframe.",
      structurePoints: [],
      scenarioNavLinks: [],
      educationalOhlcvWindow: null
    };
  }
  const structurePoints = buildStructurePointRowsFromSlice(slice);
  const educationalOhlcvWindow = tf === "1H" ? presentEducationalOhlcvWindowPanel({
    candles: slice.candles,
    evaluationBarIndex: slice.evaluationBarIndex,
    symbol: input.symbol ?? null,
    structurePoints
  }) : null;
  return {
    chartTimeframeId: tf,
    fifteenMStatus: "NOT_ESTABLISHED",
    availability: "ACTIVE",
    statusMessage: null,
    structurePoints,
    scenarioNavLinks: buildScenarioStructureNavLinks(input.scenarioContext, structurePoints),
    educationalOhlcvWindow
  };
}

// src/browser/market-structure-ui-educational-structural-level-overlay-types.ts
var MAJOR_STRUCTURE_LEVEL_KINDS = /* @__PURE__ */ new Set([
  "SH",
  "SL"
]);

// src/browser/market-structure-ui-educational-structural-level-overlay.ts
function readEducationalStructureOverlayVisibilityFromDom() {
  if (typeof document === "undefined") {
    return { overlayEnabled: false, majorStructureLevels: true };
  }
  const chk = (id, fallback) => {
    const el = document.getElementById(id);
    return el ? el.checked : fallback;
  };
  return {
    overlayEnabled: chk("msl-edu-structure-overlay", false),
    majorStructureLevels: chk("msl-edu-major-structure", true)
  };
}
function colorRoleToCss(role) {
  switch (role) {
    case "GREEN_SUPPORT":
      return "#26a69a";
    case "RED_RESISTANCE":
      return "#ef5350";
    case "BLUE_HTF_NEUTRAL":
      return "#5b9cf5";
    default:
      return "#9b87f5";
  }
}
function shortenOverlayLabel(label9, narrow) {
  if (!narrow) {
    return label9;
  }
  const map = {
    "PROTECTED HIGH": "PH",
    "PROTECTED LOW": "PL",
    "HTF HIGH": "HTF H",
    "HTF LOW": "HTF L",
    "ANA DESTEK": "DESTEK",
    "ANA D\u0130REN\xC7": "D\u0130REN\xC7",
    "BOS UP": "BOS\u2191",
    "BOS DOWN": "BOS\u2193"
  };
  return map[label9] ?? label9;
}
function filterOverlayLevelsForChart(overlay, visibility, options) {
  if (!visibility.overlayEnabled) {
    return [];
  }
  const narrow = options?.narrowLabels === true;
  const filtered = overlay.levels.filter((level) => {
    if (!visibility.majorStructureLevels && MAJOR_STRUCTURE_LEVEL_KINDS.has(level.kind)) {
      return false;
    }
    return level.price != null && Number.isFinite(level.price);
  });
  return filtered.map((level) => ({
    ...level,
    shortLabel: shortenOverlayLabel(level.shortLabel, narrow)
  }));
}
function formatEducationalOverlayLevelTooltip(level) {
  return level.tooltipLines.join("\n");
}
function formatHtfTrendBadgeText(overlay) {
  const b = overlay.contextBadge;
  return b.htfTrendLabel ? `HTF ${b.htfTimeframeId} \xB7 ${b.htfTrendLabel}` : `HTF ${b.htfTimeframeId}`;
}
function formatLtfTrendBadgeText(overlay) {
  const b = overlay.contextBadge;
  return b.ltfTrendLabel ? `LTF ${b.ltfTimeframeId} \xB7 ${b.ltfTrendLabel}` : `LTF ${b.ltfTimeframeId}`;
}
function formatLocationBadgeText(classification) {
  const readable = classification.replace(/_/g, " ");
  return `LOCATION \xB7 ${readable}`;
}
function htfBoundaryLevelFromZone(kind, price, htfTimeframeId) {
  const isHigh = kind === "HTF_HIGH";
  return {
    id: `chart-display-${kind.toLowerCase().replace("_", "-")}`,
    kind,
    priority: isHigh ? 4 : 5,
    price,
    shortLabel: isHigh ? "HTF HIGH" : "HTF LOW",
    fullLabel: isHigh ? "HTF HIGH" : "HTF LOW",
    colorRole: "BLUE_HTF_NEUTRAL",
    source: "HTF structural range (MSL-27 zone \u2014 chart display restore)",
    timeframeId: htfTimeframeId,
    status: "CONFIRMED",
    barIndex: null,
    ambiguous: false,
    tooltipLines: [
      isHigh ? "HTF HIGH" : "HTF LOW",
      `Price: ${price}`,
      "Source: HTF_STRUCTURAL_RANGE zone",
      `TF: ${htfTimeframeId}`,
      "Status: CONFIRMED"
    ]
  };
}
function augmentHtfBoundaryLevelsForChartDisplay(levels, overlay, visibility, options) {
  const narrow = options?.narrowLabels === true;
  let result = levels.map((level) => ({
    ...level,
    shortLabel: shortenOverlayLabel(level.shortLabel, narrow)
  }));
  if (!overlay || !visibility.overlayEnabled || !visibility.majorStructureLevels) {
    return result;
  }
  const zone = overlay.zones.find((z) => z.kind === "HTF_STRUCTURAL_RANGE");
  if (!zone) {
    return result;
  }
  const htfTf = overlay.timeframe.htfTimeframe;
  const hasKind = (kind) => result.some((l) => l.kind === kind);
  if (!hasKind("HTF_HIGH") && Number.isFinite(zone.topPrice)) {
    result = [
      ...result,
      htfBoundaryLevelFromZone("HTF_HIGH", zone.topPrice, htfTf)
    ];
  }
  if (!hasKind("HTF_LOW") && Number.isFinite(zone.bottomPrice)) {
    result = [
      ...result,
      htfBoundaryLevelFromZone("HTF_LOW", zone.bottomPrice, htfTf)
    ];
  }
  return result.sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
}
function swingLevelFromAnnotation(kind, spec, chartTimeframeId) {
  const isSh = kind === "SH";
  const source = spec.label ?? (isSh ? "CONFIRMED_SWING" : "CONFIRMED_SWING");
  const status = "CONFIRMED";
  const tooltipLines = [
    kind,
    `Price: ${spec.price}`,
    `Source: ${source}`,
    `TF: ${chartTimeframeId}`,
    `Status: ${status}`,
    `Bar: ${spec.barIndex}`
  ];
  return {
    id: `chart-display-${kind.toLowerCase()}`,
    kind,
    priority: 8,
    price: spec.price,
    shortLabel: kind,
    fullLabel: isSh ? "SWING HIGH" : "SWING LOW",
    colorRole: isSh ? "RED_RESISTANCE" : "GREEN_SUPPORT",
    source,
    timeframeId: chartTimeframeId,
    status,
    barIndex: spec.barIndex,
    ambiguous: false,
    tooltipLines
  };
}
function augmentSwingLevelsForChartDisplay(levels, annotation, visibility, chartTimeframeId, options) {
  const narrow = options?.narrowLabels === true;
  let result = augmentHtfBoundaryLevelsForChartDisplay(
    levels,
    options?.overlay ?? null,
    visibility,
    { narrowLabels: narrow }
  );
  if (!visibility.overlayEnabled || !visibility.majorStructureLevels || !annotation) {
    return result;
  }
  const hasKind = (kind) => result.some((l) => l.kind === kind);
  const sh = annotation.importantLevels.confirmedSH;
  const sl = annotation.importantLevels.confirmedSL;
  if (sh && !hasKind("SH")) {
    result = [...result, swingLevelFromAnnotation("SH", sh, chartTimeframeId)];
  }
  if (sl && !hasKind("SL")) {
    result = [...result, swingLevelFromAnnotation("SL", sl, chartTimeframeId)];
  }
  return result.sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
}

// src/browser/market-structure-ui-educational-mtf-visualization.ts
var HTF_KINDS = /* @__PURE__ */ new Set([
  "HTF_HIGH",
  "HTF_LOW",
  "MAJOR_SUPPORT",
  "MAJOR_RESISTANCE"
]);
var LTF_KINDS = /* @__PURE__ */ new Set(["SH", "SL", "BOS_UP", "BOS_DOWN", "CHOCH", "BSL", "SSL"]);
var PROTECTED_KINDS = /* @__PURE__ */ new Set(["PROTECTED_HIGH", "PROTECTED_LOW"]);
var EDUCATIONAL_MTF_SEMANTIC_GUARDS = {
  bullishIsNotLong: true,
  bearishIsNotShort: true,
  greenSupportIsNotLong: true,
  redResistanceIsNotShort: true,
  bosIsNotEntry: true,
  chochIsNotEntry: true,
  reviewIsNotTradeSignal: true
};
function readEducationalMtfVisualizationVisibilityFromDom() {
  const chk = (id, fallback) => {
    if (typeof document === "undefined") {
      return fallback;
    }
    const el = document.getElementById(id);
    return el ? el.checked : fallback;
  };
  const master = chk("msl-edu-mtf-master", false);
  return {
    masterEnabled: master,
    htfLevels: master && chk("msl-edu-mtf-htf", true),
    ltfStructure: master && chk("msl-edu-mtf-ltf", true),
    structureLabels: master && chk("msl-edu-mtf-labels", false),
    bosChoch: master && chk("msl-edu-mtf-bos-choch", false),
    protectedLevels: master && chk("msl-edu-mtf-protected", false),
    majorLevels: master && chk("msl-edu-mtf-major", true),
    location: master && chk("msl-edu-mtf-location", true),
    scenario: master && chk("msl-edu-mtf-scenario", true),
    transition: master && chk("msl-edu-mtf-transition", true),
    review: master && chk("msl-edu-mtf-review", true),
    planning: master && chk("msl-edu-mtf-planning", false),
    fibonacci: master && chk("msl-edu-mtf-fib", false),
    elliott: master && chk("msl-edu-mtf-elliott", false)
  };
}
function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function mergeElliottFibVisibilityForMtf(base, mtf) {
  if (!mtf.masterEnabled) {
    return base;
  }
  return {
    ...base,
    enabled: base.enabled || mtf.fibonacci || mtf.elliott,
    fibLevels: base.fibLevels || mtf.fibonacci,
    elliott: base.elliott || mtf.elliott,
    elliottLabels: base.elliottLabels || mtf.elliott,
    anchor: base.anchor || mtf.fibonacci,
    notes: base.notes
  };
}
function resolveOverlayEnabledForMtf(legacy, mtf) {
  const overlayEnabled = legacy.overlayEnabled || mtf.masterEnabled;
  const majorStructureLevels = legacy.majorStructureLevels || mtf.masterEnabled && mtf.majorLevels;
  return { overlayEnabled, majorStructureLevels };
}
function filterOverlayLevelsForEducationalMtf(overlay, mtf, legacy, options) {
  const resolved = resolveOverlayEnabledForMtf(legacy, mtf);
  if (!resolved.overlayEnabled) {
    return [];
  }
  const narrow = options?.narrowLabels === true;
  return filterLevelsInternal(overlay, mtf, resolved, narrow);
}
function filterLevelsInternal(overlay, mtf, legacy, narrow) {
  return overlay.levels.filter((level) => {
    if (level.price == null || !Number.isFinite(level.price)) {
      return false;
    }
    const isHtf = level.timeframeId === "4H" || HTF_KINDS.has(level.kind);
    const isLtf = level.timeframeId === "1H" || LTF_KINDS.has(level.kind);
    if (HTF_KINDS.has(level.kind) && !mtf.htfLevels && mtf.masterEnabled) {
      return false;
    }
    if (PROTECTED_KINDS.has(level.kind)) {
      if (mtf.masterEnabled && !mtf.protectedLevels) {
        return false;
      }
    }
    if (level.kind === "BOS_UP" || level.kind === "BOS_DOWN" || level.kind === "CHOCH") {
      if (mtf.masterEnabled && !mtf.bosChoch) {
        return false;
      }
    }
    if ((level.kind === "SH" || level.kind === "SL") && mtf.masterEnabled) {
      if (!mtf.ltfStructure && !legacy.majorStructureLevels) {
        return false;
      }
    }
    if ((level.kind === "MAJOR_SUPPORT" || level.kind === "MAJOR_RESISTANCE") && mtf.masterEnabled && !mtf.majorLevels) {
      return false;
    }
    if (isHtf && mtf.masterEnabled && !mtf.htfLevels) {
      return false;
    }
    if (isLtf && mtf.masterEnabled && !mtf.ltfStructure && !legacy.majorStructureLevels) {
      if (level.kind === "SH" || level.kind === "SL") {
        return false;
      }
    }
    if (!mtf.masterEnabled && !legacy.overlayEnabled) {
      return false;
    }
    if (!mtf.masterEnabled && (level.kind === "SH" || level.kind === "SL") && !legacy.majorStructureLevels) {
      return false;
    }
    return true;
  }).map((level) => ({
    ...level,
    shortLabel: level.ambiguous ? `${shortenOverlayLabel(level.shortLabel, narrow)} \xB7 AMB` : shortenOverlayLabel(level.shortLabel, narrow)
  }));
}
function buildEducationalMtfVisualizationModel(input) {
  const { viewModel, overlay, annotation, visibility, legacyOverlayVisibility } = input;
  if (!visibility.masterEnabled && !legacyOverlayVisibility.overlayEnabled) {
    return null;
  }
  const enabledLayerIds = [];
  if (visibility.masterEnabled) {
    enabledLayerIds.push("EDUCATIONAL_MTF_MASTER");
  }
  const chartLevels = overlay ? augmentSwingLevelsForChartDisplay(
    filterOverlayLevelsForEducationalMtf(overlay, visibility, legacyOverlayVisibility, {
      narrowLabels: true
    }),
    annotation,
    legacyOverlayVisibility,
    overlay.timeframe.chartTimeframe,
    { narrowLabels: true, overlay }
  ) : [];
  const structureLabelKinds = /* @__PURE__ */ new Set([
    "SH",
    "SL",
    "BSL",
    "SSL"
  ]);
  const structureLabelMarkers = overlay && visibility.structureLabels && visibility.masterEnabled ? overlay.levels.filter((l) => structureLabelKinds.has(l.kind)).filter((l) => l.price != null && Number.isFinite(l.price)).map((l) => ({
    barIndex: l.barIndex ?? 0,
    timeMs: 0,
    price: l.price ?? 0,
    label: shortenOverlayLabel(l.shortLabel, true),
    timeframeId: l.timeframeId
  })) : [];
  const badges = [];
  if (overlay && (visibility.masterEnabled || legacyOverlayVisibility.overlayEnabled)) {
    badges.push({
      id: "htf-trend",
      text: formatHtfTrendBadgeText(overlay),
      anchor: "top-right",
      lineIndex: 0
    });
    badges.push({
      id: "ltf-trend",
      text: formatLtfTrendBadgeText(overlay),
      anchor: "top-right",
      lineIndex: 1
    });
    badges.push({
      id: "htf-data-source",
      text: "HTF 4H \xB7 DERIVED FROM 1H",
      anchor: "top-right",
      lineIndex: 2
    });
  }
  if (visibility.location && viewModel.marketLocation?.ltf) {
    badges.push({
      id: "location",
      text: formatLocationBadgeText(viewModel.marketLocation.ltf.classification),
      anchor: "top-left",
      lineIndex: 0
    });
    enabledLayerIds.push("LOCATION");
  }
  if (visibility.scenario && viewModel.scenarioInterpretation?.primary) {
    const p = viewModel.scenarioInterpretation.primary;
    badges.push({
      id: "scenario-primary",
      text: `PRIMARY \xB7 ${p.scenarioTypeLabel}`,
      anchor: "top-left",
      lineIndex: 1
    });
    enabledLayerIds.push("SCENARIO");
  }
  if (visibility.scenario && viewModel.scenarioInterpretation?.alternative) {
    const a = viewModel.scenarioInterpretation.alternative;
    badges.push({
      id: "scenario-alternative",
      text: `ALT \xB7 ${a.scenarioTypeLabel}`,
      anchor: "top-left",
      lineIndex: 2
    });
  }
  if (visibility.transition && viewModel.contextTransition) {
    badges.push({
      id: "transition",
      text: `TRANSITION \xB7 ${viewModel.contextTransition.transitionCategory.replace(/_/g, " ")}`,
      anchor: "top-left",
      lineIndex: 3
    });
    enabledLayerIds.push("TRANSITION");
  }
  if (visibility.review && viewModel.structuralReviewContext?.reviewRequired) {
    badges.push({
      id: "review",
      text: "STRUCTURAL REVIEW",
      anchor: "bottom-left",
      lineIndex: 0
    });
    enabledLayerIds.push("REVIEW");
  }
  const panelSections = [];
  panelSections.push({
    title: "HTF DATA",
    lines: [
      "Production HTF track: DERIVED_1H_4H (500\xD71H \u2192 4H aggregation).",
      "Native 4H is not shown on this chart (MSL-32 research only)."
    ]
  });
  if (overlay) {
    panelSections.push({
      title: "CURRENT STRUCTURE (OVERLAY)",
      lines: overlay.levels.slice(0, 12).map((l) => `${l.shortLabel}: ${l.fullLabel}`)
    });
  }
  if (viewModel.marketLocation) {
    panelSections.push({
      title: "LOCATION",
      lines: [
        viewModel.marketLocation.locationComparison,
        viewModel.marketLocation.locationComparisonNote,
        viewModel.marketLocation.descriptiveNote
      ].filter(Boolean)
    });
  }
  if (viewModel.scenarioInterpretation) {
    const lines = [viewModel.scenarioInterpretation.globalDisclaimer];
    if (viewModel.scenarioInterpretation.primary) {
      lines.push(`Primary: ${viewModel.scenarioInterpretation.primary.scenarioTypeLabel}`);
    }
    if (viewModel.scenarioInterpretation.alternative) {
      lines.push(`Alternative: ${viewModel.scenarioInterpretation.alternative.scenarioTypeLabel}`);
    }
    panelSections.push({ title: "SCENARIO", lines });
  }
  if (viewModel.contextTransition) {
    panelSections.push({
      title: "TRANSITION",
      lines: [
        viewModel.contextTransition.state,
        ...viewModel.contextTransition.whatChanged,
        ...viewModel.contextTransition.whyChanged
      ]
    });
  }
  if (viewModel.structuralReviewContext) {
    panelSections.push({
      title: "REVIEW",
      lines: [
        viewModel.structuralReviewContext.reviewRequired ? "Review required (not a trade signal)." : "No structural review flag.",
        ...viewModel.structuralReviewContext.whyReview
      ]
    });
  }
  if (visibility.planning && viewModel.tradePlanningContext) {
    panelSections.push({
      title: "PLANNING (EDUCATIONAL REFERENCES)",
      lines: [
        viewModel.tradePlanningContext.structuralCondition,
        ...viewModel.tradePlanningContext.structuralReferences,
        viewModel.tradePlanningContext.importantNote
      ]
    });
  }
  const whatWouldChangeLines = [];
  if (annotation) {
    for (const item of annotation.educationalAnnotations) {
      if (item.whatWouldChange) {
        whatWouldChangeLines.push(item.whatWouldChange);
      }
    }
  }
  if (viewModel.scenarioInterpretation?.primary?.structuralInvalidationNote) {
    whatWouldChangeLines.push(viewModel.scenarioInterpretation.primary.structuralInvalidationNote);
  }
  if (visibility.htfLevels) {
    enabledLayerIds.push("HTF_LEVELS");
  }
  if (visibility.ltfStructure) {
    enabledLayerIds.push("LTF_STRUCTURE");
  }
  if (visibility.fibonacci) {
    enabledLayerIds.push("FIBONACCI");
  }
  if (visibility.elliott) {
    enabledLayerIds.push("ELLIOTT");
  }
  return {
    schemaVersion: "1.0",
    htfDataSourceLine: "HTF DATA: DERIVED 1H \u2192 4H",
    chartBadges: badges,
    structureLabelMarkers,
    chartLevels,
    panelSections,
    whatWouldChangeLines,
    enabledLayerIds,
    semanticGuards: EDUCATIONAL_MTF_SEMANTIC_GUARDS
  };
}
function renderEducationalMtfPanelHtml(model) {
  if (!model) {
    return "";
  }
  const parts = [
    `<div class="edu-struct-panel edu-mtf-panel" data-msl="edu-mtf-viz">`,
    `<div class="edu-struct-title">Educational Structure Explanation</div>`,
    `<div class="edu-ann-line">${escapeHtml(model.htfDataSourceLine)}</div>`
  ];
  for (const sec of model.panelSections) {
    parts.push(`<div class="edu-struct-title">${escapeHtml(sec.title)}</div>`);
    for (const line of sec.lines) {
      parts.push(`<div class="edu-ann-line">${escapeHtml(line)}</div>`);
    }
  }
  if (model.whatWouldChangeLines.length) {
    parts.push(`<div class="edu-struct-title">WHAT WOULD CHANGE?</div>`);
    parts.push(`<ul class="edu-what-if">`);
    for (const line of model.whatWouldChangeLines.slice(0, 8)) {
      parts.push(`<li>${escapeHtml(line)}</li>`);
    }
    parts.push(`</ul>`);
  }
  parts.push(`</div>`);
  return parts.join("");
}

// src/browser/market-structure-ui-educational-fibonacci-visual-simplification-types.ts
var EDUCATIONAL_FIB_CORE_CHART_RATIOS = [0.382, 0.5, 0.618, 1];
var EDUCATIONAL_FIB_OPTIONAL_CHART_RATIOS = [0.236, 0.786];
var EDUCATIONAL_FIB_EXTENSION_CHART_RATIOS = [1.272, 1.618];
var EDUCATIONAL_FIB_LEGACY_PRIORITY_CHART_RATIOS = [
  0.236,
  0.382,
  0.5,
  0.618,
  0.786,
  1,
  1.272,
  1.618
];
var DEFAULT_EDUCATIONAL_FIB_OPTIONAL_LEVEL_VISIBILITY = {
  ratio0236: false,
  ratio0786: false,
  extension1272: false,
  extension1618: false
};

// src/browser/market-structure-ui-educational-fibonacci-visual-simplification.ts
var RATIO_EPS = 1e-6;
function fibRatioMatches(a, b) {
  return Math.abs(a - b) <= RATIO_EPS;
}
function readEducationalFibOptionalLevelVisibilityFromDom() {
  if (typeof document === "undefined") {
    return { ...DEFAULT_EDUCATIONAL_FIB_OPTIONAL_LEVEL_VISIBILITY };
  }
  const chk = (id) => {
    const el = document.getElementById(id);
    return el?.checked === true;
  };
  return {
    ratio0236: chk("msl-edu-ef-fib-0236"),
    ratio0786: chk("msl-edu-ef-fib-0786"),
    extension1272: chk("msl-edu-ef-fib-1272"),
    extension1618: chk("msl-edu-ef-fib-1618")
  };
}
function allowedFibChartRatiosForPresentation(input) {
  if (input.useLegacyPresentation || input.chartTimeframeId === "4H") {
    return [...EDUCATIONAL_FIB_LEGACY_PRIORITY_CHART_RATIOS];
  }
  if (input.chartTimeframeId !== "1H") {
    return [...EDUCATIONAL_FIB_LEGACY_PRIORITY_CHART_RATIOS];
  }
  const allowed = [...EDUCATIONAL_FIB_CORE_CHART_RATIOS];
  if (input.optional.ratio0236) {
    allowed.push(EDUCATIONAL_FIB_OPTIONAL_CHART_RATIOS[0]);
  }
  if (input.optional.ratio0786) {
    allowed.push(EDUCATIONAL_FIB_OPTIONAL_CHART_RATIOS[1]);
  }
  if (input.optional.extension1272) {
    allowed.push(EDUCATIONAL_FIB_EXTENSION_CHART_RATIOS[0]);
  }
  if (input.optional.extension1618) {
    allowed.push(EDUCATIONAL_FIB_EXTENSION_CHART_RATIOS[1]);
  }
  return allowed;
}
function filterEducationalFibLevelsForChartPresentation(levels, input) {
  const optional = input.optional ?? readEducationalFibOptionalLevelVisibilityFromDom();
  const allowed = allowedFibChartRatiosForPresentation({
    chartTimeframeId: input.chartTimeframeId,
    optional,
    useLegacyPresentation: input.useLegacyPresentation
  });
  const picked = [];
  for (const target of allowed) {
    const match = levels.find((l) => fibRatioMatches(l.ratio, target));
    if (match) {
      picked.push(match);
    }
  }
  return picked.length > 0 ? picked : [...levels];
}
function capFibLevelsLegacyPriority(levels, maxLevels) {
  if (levels.length <= maxLevels) {
    return [...levels];
  }
  const priority = new Set(EDUCATIONAL_FIB_LEGACY_PRIORITY_CHART_RATIOS);
  const preferred = levels.filter(
    (l) => [...priority].some((p) => fibRatioMatches(l.ratio, p))
  );
  return preferred.length >= 4 ? preferred : levels.slice(0, maxLevels);
}

// src/browser/market-structure-ui-educational-scenario-clarity-types.ts
var MARKET_STRUCTURE_EDUCATIONAL_SCENARIO_CLARITY_SCHEMA_VERSION = "MSL-43_EDUCATIONAL_SCENARIO_CLARITY_V1";

// src/browser/market-structure-ui-educational-scenario-clarity.ts
var EDUCATIONAL_SCENARIO_NOT_ESTABLISHED_PRIMARY = "PRIMARY: NOT ESTABLISHED \u2014 scenario read-model has no primary interpretation at this evaluation.";
var EDUCATIONAL_SCENARIO_NOT_ESTABLISHED_ALTERNATIVE = "ALTERNATIVE: NOT ESTABLISHED \u2014 read-model has no alternative scenario at this evaluation (descriptive only, not a prediction).";
var EDUCATIONAL_SCENARIO_PANEL_ABSENT = "Scenario interpretation panel unavailable \u2014 no scenario read-model at this evaluation.";
function resolveScenarioInterpretationPanelFromViewModel(vm) {
  return vm.scenarioInterpretation ?? vm.tier1?.scenarioInterpretation ?? null;
}
function slotStatus(present) {
  return present ? "AVAILABLE" : "NOT_AVAILABLE";
}
function describePrimaryCard(card) {
  if (!card) {
    return [];
  }
  return [
    `Current structural interpretation: ${card.scenarioTypeLabel}`,
    `Status at evaluation: ${card.statusLabel}`,
    card.interpretation.trim(),
    `HTF context: ${card.htfTrend ?? "\u2014"} \xB7 LTF context: ${card.ltfTrend ?? "\u2014"}`,
    `Structural invalidation (descriptive): ${card.structuralInvalidationLabel} \u2014 ${card.structuralInvalidationNote}`
  ].filter((l) => l.trim().length > 0);
}
function describeAlternativeCard(card) {
  if (!card) {
    return [];
  }
  return [
    `If the current structural condition changes: ${card.scenarioTypeLabel}`,
    `Status at evaluation: ${card.statusLabel}`,
    card.interpretation.trim(),
    `Required transition (read-model): ${card.requiredTransitions.join(", ") || "\u2014"}`,
    `Structural invalidation (descriptive): ${card.structuralInvalidationLabel} \u2014 ${card.structuralInvalidationNote}`
  ].filter((l) => l.trim().length > 0);
}
function buildEducationalScenarioReadingStepLines(input) {
  const lines = [];
  const panel = input.panel;
  lines.push("SCENARIO (educational \xB7 not a trading signal)");
  if (!panel) {
    lines.push(EDUCATIONAL_SCENARIO_PANEL_ABSENT);
    return lines;
  }
  lines.push("PRIMARY");
  if (panel.primary) {
    lines.push(...describePrimaryCard(panel.primary));
  } else {
    lines.push(EDUCATIONAL_SCENARIO_NOT_ESTABLISHED_PRIMARY);
  }
  lines.push("ALTERNATIVE");
  if (panel.alternative) {
    lines.push(...describeAlternativeCard(panel.alternative));
  } else {
    lines.push(EDUCATIONAL_SCENARIO_NOT_ESTABLISHED_ALTERNATIVE);
  }
  lines.push("WHAT WOULD CHANGE?");
  const wwc = input.whatWouldChangeLines.filter((l) => l.trim().length > 0);
  if (wwc.length) {
    for (const line of wwc.slice(0, 6)) {
      lines.push(line);
    }
  } else if (panel.primary?.structuralInvalidationNote?.trim()) {
    lines.push(panel.primary.structuralInvalidationNote.trim());
  } else {
    lines.push(
      "NOT ESTABLISHED \u2014 no what-would-change notes in read-model at this evaluation."
    );
  }
  if (panel.limitations.length) {
    lines.push(`Limitations: ${panel.limitations.slice(0, 2).join(" \xB7 ")}`);
  }
  return lines;
}
function resolveScenarioQuestionHAnswerability(model) {
  if (!model.panelPresent) {
    return "NOT_ESTABLISHED_DATA_NOT_AVAILABLE";
  }
  const hasEducationalFraming = model.readingScenarioLines.some(
    (l) => l.startsWith("PRIMARY") || l.startsWith("ALTERNATIVE") || l.startsWith("WHAT WOULD CHANGE") || l.includes("NOT ESTABLISHED")
  );
  if (!hasEducationalFraming) {
    return "NOT_ESTABLISHED_DATA_NOT_AVAILABLE";
  }
  return "ANSWERABLE";
}
function buildEducationalScenarioClarityModel(input) {
  const panel = input.panel;
  const primaryStatus = slotStatus(!!panel?.primary);
  const alternativeStatus = slotStatus(!!panel?.alternative);
  const wwcFiltered = input.whatWouldChangeLines.filter((l) => l.trim().length > 0);
  const whatWouldChangeStatus = slotStatus(
    wwcFiltered.length > 0 || !!panel?.primary?.structuralInvalidationNote?.trim()
  );
  const readingScenarioLines = buildEducationalScenarioReadingStepLines(input);
  const base = {
    schemaVersion: MARKET_STRUCTURE_EDUCATIONAL_SCENARIO_CLARITY_SCHEMA_VERSION,
    panelPresent: panel != null,
    primaryStatus,
    alternativeStatus,
    whatWouldChangeStatus,
    primaryTypeLabel: panel?.primary?.scenarioTypeLabel ?? null,
    alternativeTypeLabel: panel?.alternative?.scenarioTypeLabel ?? null,
    readingScenarioLines,
    questionH: "NOT_ESTABLISHED_DATA_NOT_AVAILABLE",
    questionHEvidence: ""
  };
  const questionH = resolveScenarioQuestionHAnswerability(base);
  return {
    ...base,
    questionH,
    questionHEvidence: `primary=${primaryStatus} alternative=${alternativeStatus} whatWouldChange=${whatWouldChangeStatus}`
  };
}

// src/browser/market-structure-ui-educational-elliott-detail.ts
var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function formatEducationalUtcBarTime(epochMs) {
  if (epochMs == null || !Number.isFinite(epochMs)) {
    return null;
  }
  const d = new Date(epochMs);
  const day = d.getUTCDate();
  const mon = MONTHS[d.getUTCMonth()];
  const year = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${String(day).padStart(2, "0")} ${mon} ${year} \xB7 ${hh}:${mm} UTC`;
}
function formatEducationalPrice(price) {
  if (Math.abs(price) >= 1e3) {
    return price.toLocaleString("en-US", { maximumFractionDigits: 1 });
  }
  return price.toLocaleString("en-US", { maximumFractionDigits: 4 });
}
function waveShortLabel(label9) {
  return label9.replace(/^Possible Wave /i, "").replace(/^Possible /i, "").trim();
}
function barTime2(candles, barIndex) {
  const c = candles[barIndex];
  return c?.time ?? null;
}
function buildSegmentRows(count, scenario, timeframeId, candles) {
  if (!count?.waves.length) {
    return [];
  }
  return count.waves.map((w) => {
    const change = w.endPrice - w.startPrice;
    const pct = w.startPrice !== 0 ? change / w.startPrice * 100 : null;
    return {
      wave: waveShortLabel(w.label),
      waveType: w.waveType,
      scenario,
      timeframeId,
      startBarIndex: w.startBarIndex,
      endBarIndex: w.endBarIndex,
      startTimeUtc: formatEducationalUtcBarTime(barTime2(candles, w.startBarIndex)),
      endTimeUtc: formatEducationalUtcBarTime(barTime2(candles, w.endBarIndex)),
      startPrice: w.startPrice,
      endPrice: w.endPrice,
      priceChange: change,
      priceChangePct: pct,
      status: w.status,
      confidenceStatus: w.confidenceStatus
    };
  });
}
function classifyFibAnchorProvenance(source) {
  const s = source.toUpperCase();
  if (s === "MAJOR_OVERLAY_REFERENCE" || source.toLowerCase().includes("major") && source.toLowerCase().includes("overlay")) {
    return "MAJOR_OVERLAY";
  }
  if (s === "STRUCTURE_SPINE" || source.toLowerCase().includes("spine")) {
    return "CHART_OVERLAY_SPINE";
  }
  if (s === "CONFIRMED_SWING") {
    return "CHART_OVERLAY_SPINE";
  }
  return "OTHER";
}
function buildFibAnchorProvenance(fib) {
  const a = fib.anchor;
  if (!a) {
    return null;
  }
  return {
    source: a.source,
    direction: a.direction,
    startBarIndex: a.startBarIndex,
    endBarIndex: a.endBarIndex,
    startPrice: a.startPrice,
    endPrice: a.endPrice,
    provenanceCategory: classifyFibAnchorProvenance(a.source)
  };
}
function validateFibRetracementDirection(fib) {
  const a = fib.anchor;
  if (!a || fib.retracementLevels.length < 2) {
    return null;
  }
  const sorted = [...fib.retracementLevels].sort((x, y) => x.ratio - y.ratio);
  const prices = sorted.map((l) => l.price);
  const increasing = prices.every((p, i) => i === 0 || p >= prices[i - 1]);
  const decreasing = prices.every((p, i) => i === 0 || p <= prices[i - 1]);
  if (a.direction === "UP") {
    return decreasing;
  }
  if (a.direction === "DOWN") {
    return increasing;
  }
  return null;
}
function buildElliottDetailTimeframeSlice(input) {
  if (!input.tfContext) {
    return {
      chartTimeframeId: input.timeframeId,
      availability: "NOT_AVAILABLE",
      primarySegments: [],
      alternativeSegments: [],
      alternativeEstablished: false,
      fibAnchor: null,
      fibRetracementRatios: [],
      fibExtensionRatios: [],
      fibDirectionValid: null
    };
  }
  const primary = input.tfContext.elliott.counts.find((c) => c.countKind === "PRIMARY_POSSIBLE");
  const alt = input.tfContext.elliott.counts.find((c) => c.countKind === "ALTERNATIVE_POSSIBLE");
  const altRows = buildSegmentRows(alt, "ALTERNATIVE", input.timeframeId, input.candles);
  return {
    chartTimeframeId: input.timeframeId,
    availability: "ANSWERABLE",
    primarySegments: buildSegmentRows(primary, "PRIMARY", input.timeframeId, input.candles),
    alternativeSegments: altRows,
    alternativeEstablished: altRows.length > 0,
    fibAnchor: buildFibAnchorProvenance(input.tfContext.fibonacci),
    fibRetracementRatios: input.tfContext.fibonacci.retracementLevels.map((l) => l.ratio),
    fibExtensionRatios: input.tfContext.fibonacci.extensionLevels.map((l) => l.ratio),
    fibDirectionValid: validateFibRetracementDirection(input.tfContext.fibonacci)
  };
}
function escapeHtml2(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function renderSegmentTable(rows) {
  if (!rows.length) {
    return `<p class="muted">\u2014</p>`;
  }
  const head = `<tr><th>Wave</th><th>Type</th><th>Start</th><th>Start Price</th><th>End</th><th>End Price</th><th>Change</th><th>Status</th></tr>`;
  const body = rows.map((r) => {
    const pct = r.priceChangePct != null ? `${r.priceChange >= 0 ? "+" : ""}${r.priceChangePct.toFixed(2)}%` : "\u2014";
    return `<tr>
        <td>${escapeHtml2(r.wave)}</td>
        <td>${escapeHtml2(r.waveType)}</td>
        <td>Bar ${r.startBarIndex}<br/><span class="muted">${escapeHtml2(r.startTimeUtc ?? "\u2014")}</span></td>
        <td>${escapeHtml2(formatEducationalPrice(r.startPrice))}</td>
        <td>Bar ${r.endBarIndex}<br/><span class="muted">${escapeHtml2(r.endTimeUtc ?? "\u2014")}</span></td>
        <td>${escapeHtml2(formatEducationalPrice(r.endPrice))}</td>
        <td>${escapeHtml2(pct)}</td>
        <td>${escapeHtml2(r.confidenceStatus)}</td>
      </tr>`;
  }).join("");
  return `<table class="edu-elliott-table"><thead>${head}</thead><tbody>${body}</tbody></table>`;
}
function renderWaveTrackingBlock(rows) {
  return rows.map((r) => {
    return `<div class="edu-elliott-wave-block">
        <div class="edu-struct-title">Wave ${escapeHtml2(r.wave)} \xB7 ${escapeHtml2(r.scenario)} \xB7 ${escapeHtml2(r.confidenceStatus)}</div>
        <div><strong>Start</strong><br/>Bar ${r.startBarIndex}<br/>${escapeHtml2(r.startTimeUtc ?? "\u2014")}<br/>${escapeHtml2(formatEducationalPrice(r.startPrice))}</div>
        <div><strong>End</strong><br/>Bar ${r.endBarIndex}<br/>${escapeHtml2(r.endTimeUtc ?? "\u2014")}<br/>${escapeHtml2(formatEducationalPrice(r.endPrice))}</div>
      </div>`;
  }).join("");
}
function renderEducationalElliottDetailPanelHtml(input) {
  if (!input.visibility.enabled || !input.visibility.elliott) {
    return "";
  }
  const ltfSlice = buildElliottDetailTimeframeSlice({
    timeframeId: input.ctx.timeframe.ltfTimeframe,
    tfContext: input.ctx.ltf,
    candles: input.candles
  });
  const htfSlice = buildElliottDetailTimeframeSlice({
    timeframeId: input.ctx.timeframe.htfTimeframe,
    tfContext: input.ctx.htf,
    candles: input.candles
  });
  const altLine = ltfSlice.alternativeEstablished ? "ALTERNATIVE (read-model)" : EDUCATIONAL_SCENARIO_NOT_ESTABLISHED_ALTERNATIVE;
  const parts = [
    `<div class="edu-elliott-detail" data-msl="edu-elliott-detail">`,
    `<div class="edu-struct-title">ELLIOTT \u2014 EDUCATIONAL \xB7 POSSIBLE</div>`,
    `<p class="muted">Descriptive only \u2014 not a prediction, signal, or trade instruction.</p>`,
    `<div class="edu-struct-title">### ${escapeHtml2(ltfSlice.chartTimeframeId)} ELLIOTT</div>`,
    `<div><strong>PRIMARY</strong></div>`,
    renderSegmentTable(ltfSlice.primarySegments),
    renderWaveTrackingBlock(ltfSlice.primarySegments),
    `<div><strong>ALTERNATIVE</strong><br/>${escapeHtml2(altLine)}</div>`,
    ltfSlice.alternativeEstablished ? renderSegmentTable(ltfSlice.alternativeSegments) : "",
    `<div class="edu-struct-title">### ${escapeHtml2(htfSlice.chartTimeframeId)} ELLIOTT</div>`,
    htfSlice.availability === "NOT_AVAILABLE" ? `<p>NOT AVAILABLE</p>` : [
      `<div><strong>PRIMARY</strong></div>`,
      renderSegmentTable(htfSlice.primarySegments),
      htfSlice.alternativeEstablished ? `<div><strong>ALTERNATIVE</strong></div>${renderSegmentTable(htfSlice.alternativeSegments)}` : `<div><strong>ALTERNATIVE</strong><br/>${escapeHtml2(EDUCATIONAL_SCENARIO_NOT_ESTABLISHED_ALTERNATIVE)}</div>`
    ].join(""),
    `<div class="edu-struct-title">Fibonacci anchor (read-model)</div>`,
    ltfSlice.fibAnchor ? `<div>Source: ${escapeHtml2(ltfSlice.fibAnchor.source)} (${escapeHtml2(ltfSlice.fibAnchor.provenanceCategory)})<br/>
Direction: ${escapeHtml2(ltfSlice.fibAnchor.direction)} \xB7 Bars ${ltfSlice.fibAnchor.startBarIndex}\u2192${ltfSlice.fibAnchor.endBarIndex}<br/>
${escapeHtml2(formatEducationalPrice(ltfSlice.fibAnchor.startPrice))} \u2192 ${escapeHtml2(formatEducationalPrice(ltfSlice.fibAnchor.endPrice))}</div>` : `<div>\u2014</div>`,
    `</div>`
  ];
  return parts.join("");
}

// src/browser/market-structure-ui-educational-elliott-fibonacci-context.ts
var EDUCATIONAL_ELLIOTT_CANVAS_ENABLED2 = false;
function readEducationalElliottFibonacciVisibilityFromDom() {
  if (typeof document === "undefined") {
    return {
      enabled: false,
      fibonacci: true,
      elliott: true,
      elliottLabels: true,
      fibonacciLevels: true,
      anchor: true,
      educationalNotes: true
    };
  }
  const chk = (id, fallback) => {
    const el = document.getElementById(id);
    return el ? el.checked : fallback;
  };
  const enabled = chk("msl-edu-elliott-fib", false);
  return {
    enabled,
    fibonacci: chk("msl-edu-ef-fib", true),
    elliott: chk("msl-edu-ef-elliott", true),
    elliottLabels: chk("msl-edu-ef-elliott-labels", true),
    fibonacciLevels: chk("msl-edu-ef-fib-levels", true),
    anchor: chk("msl-edu-ef-anchor", true),
    educationalNotes: chk("msl-edu-ef-notes", true)
  };
}
var EDUCATIONAL_FIB_LINE_COLOR = "#b388ff";
function renderFibonacciAnchorPanelBlock(fib, candles = []) {
  const a = fib.anchor;
  if (!fib.fibonacciEstablished || !a) {
    return `<div class="edu-struct-title">FIBONACCI ANCHOR</div>
<div class="edu-ann-line">NOT ESTABLISHED</div>
<div class="muted">${escapeHtml3(fib.fibonacciStatusNote ?? "Meaningful completed swing not available.")}</div>`;
  }
  const startUtc = formatEducationalUtcBarTime(a.startTimeMs ?? candles[a.startBarIndex]?.time ?? null) ?? "\u2014";
  const endUtc = formatEducationalUtcBarTime(a.endTimeMs ?? candles[a.endBarIndex]?.time ?? null) ?? "\u2014";
  const range = a.priceRange != null && a.priceRangePercent != null ? `${a.priceRange.toFixed(4)} / ${a.priceRangePercent.toFixed(1)}%` : "\u2014";
  const note = a.educationalNote ?? fib.fibonacciStatusNote;
  return `<div class="edu-struct-title">FIBONACCI ANCHOR</div>
<div><strong>Direction:</strong> ${escapeHtml3(a.direction)}</div>
<div><strong>Start</strong> ${escapeHtml3(a.startStructureLabel ?? "\u2014")} \xB7 bar ${a.startBarIndex}<br/>${escapeHtml3(startUtc)}<br/>${escapeHtml3(String(a.startPrice))}</div>
<div><strong>End</strong> ${escapeHtml3(a.endStructureLabel ?? "\u2014")} \xB7 bar ${a.endBarIndex}<br/>${escapeHtml3(endUtc)}<br/>${escapeHtml3(String(a.endPrice))}</div>
<div><strong>Range</strong> ${escapeHtml3(range)}</div>
<div><strong>Source</strong> ${escapeHtml3(a.source)}</div>
<div><strong>Status</strong> ${escapeHtml3(a.status)}</div>
${note ? `<div class="muted">${escapeHtml3(note)}</div>` : ""}`;
}
function fibLevelsForChart(ctx, visibility, options) {
  if (!visibility.enabled || !visibility.fibonacci || !visibility.fibonacciLevels) {
    return [];
  }
  const tf = options?.chartTimeframeId ?? ctx.timeframe.chartTimeframe;
  const fib = tf === ctx.timeframe.htfTimeframe && ctx.htf ? ctx.htf.fibonacci : ctx.ltf.fibonacci;
  if (!fib.fibonacciEstablished || !fib.anchor) {
    return [];
  }
  let levels = [...fib.retracementLevels, ...fib.extensionLevels];
  const max = options?.maxLevels ?? 12;
  levels = capFibLevelsLegacyPriority(levels, max);
  return filterEducationalFibLevelsForChartPresentation(levels, {
    chartTimeframeId: tf,
    optional: options?.optionalFibLevels,
    useLegacyPresentation: options?.useLegacyFibPresentation
  });
}
function escapeHtml3(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function renderEducationalElliottFibonacciPanelHtml(ctx, visibility, candles = []) {
  if (!visibility.enabled) {
    return "";
  }
  const fib = ctx.ltf.fibonacci;
  const anchorBlock = renderFibonacciAnchorPanelBlock(fib, candles);
  const levels = fib.fibonacciEstablished ? fib.retracementLevels.map((l) => `<div>${l.ratio} \xB7 ${l.price.toFixed(2)} \xB7 ${l.status}</div>`).join("") : `<div class="edu-ann-line">NOT ESTABLISHED</div><div class="muted">${escapeHtml3(fib.fibonacciStatusNote ?? "Meaningful completed swing not available.")}</div>`;
  const primary = ctx.ltf.elliott.counts.find((c) => c.countKind === "PRIMARY_POSSIBLE");
  const alt = ctx.ltf.elliott.counts.find((c) => c.countKind === "ALTERNATIVE_POSSIBLE");
  const primaryLine = primary?.waves.map((w) => w.label.replace("Possible Wave ", "")).join(" \u2192 ") ?? "\u2014";
  const altLine = alt?.waves.map((w) => w.label.replace("Possible ", "")).join(" \u2192 ") ?? "\u2014";
  const overlaps = fib.structureOverlaps.map((o) => `<li>${escapeHtml3(o.note)}</li>`).join("");
  const whatIf = ctx.summaryPanel.whatIfNotes.map((n) => `<li>${escapeHtml3(n)}</li>`).join("");
  const summary = `
<div><strong>CURRENT STRUCTURE</strong> ${ctx.summaryPanel.currentStructureLines.map(escapeHtml3).join(" \xB7 ")}</div>
<div><strong>MARKET LOCATION</strong> ${escapeHtml3(ctx.summaryPanel.marketLocationLine ?? "\u2014")}</div>
<div><strong>FIBONACCI</strong> ${escapeHtml3(ctx.summaryPanel.fibonacciSummary ?? "\u2014")}</div>
<div><strong>POSSIBLE ELLIOTT</strong> Primary: ${escapeHtml3(primaryLine)} \xB7 Alt: ${escapeHtml3(altLine)}</div>
`;
  return `
<div class="edu-struct-panel">
  <div class="edu-struct-title">EDUCATIONAL ELLIOTT / FIBONACCI</div>
  <div class="edu-struct-body">${summary}</div>
  <div class="edu-struct-title">Fibonacci</div>
  ${anchorBlock}
  <div class="edu-fib-levels">${levels || "\u2014"}</div>
  <div class="edu-struct-title">Elliott</div>
  <div><strong>PRIMARY POSSIBLE COUNT</strong><br/>${escapeHtml3(primaryLine)}</div>
  <div><strong>ALTERNATIVE COUNT</strong><br/>${escapeHtml3(altLine)}</div>
  ${overlaps ? `<div class="edu-struct-title">Structure overlap</div><ul>${overlaps}</ul>` : ""}
  <div class="edu-struct-title">What this means</div>
  <ul><li>Descriptive only</li><li>Possible count \u2014 not a prediction</li><li>Not a trade signal</li></ul>
  ${visibility.educationalNotes && whatIf ? `<div class="edu-struct-title">HANG\u0130 DURUMDA NE OLUR?</div><ol>${whatIf}</ol>` : ""}
  ${renderEducationalElliottDetailPanelHtml({ ctx, candles, visibility })}
  <p class="muted edu-disclaimer">${escapeHtml3(ctx.summaryPanel.disclaimer)}</p>
</div>`;
}

// src/browser/market-structure-ui-educational-mode-consolidation-types.ts
var UI_MASTER_MODE_STRUCTURE_LEGACY_IDS = [
  "msl-vis-structure",
  "msl-vis-break",
  "msl-vis-htf",
  "msl-edu-structure-overlay",
  "msl-edu-major-structure",
  "msl-edu-mtf-master",
  "msl-edu-mtf-htf",
  "msl-edu-mtf-ltf",
  "msl-edu-mtf-labels",
  "msl-edu-mtf-protected",
  "msl-edu-mtf-major",
  "msl-edu-mtf-bos-choch",
  "msl-edu-mtf-location"
];
var UI_MASTER_MODE_READING_LEGACY_IDS = [
  "msl-edu-reading-mode",
  "msl-edu-annotations",
  "msl-edu-ann-structure",
  "msl-edu-ann-htf-ltf",
  "msl-edu-ann-location",
  "msl-edu-ann-timeline"
];
var UI_MASTER_MODE_EFI_LEGACY_IDS = [
  "msl-edu-elliott-fib",
  "msl-edu-ef-fib",
  "msl-edu-ef-elliott",
  "msl-edu-ef-elliott-labels",
  "msl-edu-ef-fib-levels",
  "msl-edu-ef-anchor",
  "msl-edu-ef-notes"
];

// src/browser/market-structure-ui-final-educational-ux-types.ts
var DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES = {
  structure: true,
  educationalReading: false,
  elliottFibonacci: false,
  advancedResearch: false
};

// src/browser/market-structure-ui-educational-mode-consolidation.ts
var UI_MASTER_TOGGLE_IDS = {
  structure: "msl-ui-mode-structure",
  educationalReading: "msl-ui-mode-reading",
  elliottFibonacci: "msl-ui-mode-efi",
  advancedResearch: "msl-ui-mode-advanced"
};
var UI_ADVANCED_TOGGLES_DETAILS_ID = "msl-ui-advanced-research";
function resolveLegacyCheckboxPresetFromMasterModes(modes) {
  const preset = {};
  if (modes.structure) {
    preset["msl-vis-structure"] = true;
    preset["msl-vis-break"] = true;
    preset["msl-vis-htf"] = true;
    preset["msl-edu-structure-overlay"] = true;
    preset["msl-edu-major-structure"] = true;
    preset["msl-edu-mtf-master"] = true;
    preset["msl-edu-mtf-htf"] = true;
    preset["msl-edu-mtf-ltf"] = true;
    preset["msl-edu-mtf-labels"] = true;
    preset["msl-edu-mtf-protected"] = true;
    preset["msl-edu-mtf-major"] = true;
    preset["msl-edu-mtf-bos-choch"] = true;
    preset["msl-edu-mtf-location"] = true;
    preset["msl-edu-mtf-scenario"] = false;
    preset["msl-edu-mtf-transition"] = false;
    preset["msl-edu-mtf-review"] = false;
    preset["msl-edu-mtf-planning"] = false;
    preset["msl-edu-mtf-fib"] = false;
    preset["msl-edu-mtf-elliott"] = false;
  } else {
    for (const id of UI_MASTER_MODE_STRUCTURE_LEGACY_IDS) {
      preset[id] = false;
    }
  }
  preset["msl-edu-reading-mode"] = modes.educationalReading;
  if (modes.educationalReading) {
    preset["msl-edu-annotations"] = true;
    preset["msl-edu-ann-structure"] = true;
    preset["msl-edu-ann-htf-ltf"] = true;
    preset["msl-edu-ann-location"] = true;
    preset["msl-edu-ann-timeline"] = true;
  } else {
    for (const id of UI_MASTER_MODE_READING_LEGACY_IDS) {
      if (id !== "msl-edu-reading-mode") {
        preset[id] = false;
      }
    }
    if (!modes.advancedResearch) {
      preset["msl-edu-annotations"] = false;
    }
  }
  if (modes.elliottFibonacci) {
    for (const id of UI_MASTER_MODE_EFI_LEGACY_IDS) {
      preset[id] = true;
    }
  } else {
    for (const id of UI_MASTER_MODE_EFI_LEGACY_IDS) {
      preset[id] = false;
    }
  }
  if (modes.advancedResearch) {
    preset["msl-education-mode"] = true;
  }
  return preset;
}
function readEducationalMasterModesFromDom() {
  if (typeof document === "undefined") {
    return { ...DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES };
  }
  const chk = (id) => document.getElementById(id)?.checked === true;
  return {
    structure: chk(UI_MASTER_TOGGLE_IDS.structure),
    educationalReading: chk(UI_MASTER_TOGGLE_IDS.educationalReading),
    elliottFibonacci: chk(UI_MASTER_TOGGLE_IDS.elliottFibonacci),
    advancedResearch: chk(UI_MASTER_TOGGLE_IDS.advancedResearch)
  };
}
function applyMasterModesToLegacyCheckboxes(modes) {
  if (typeof document === "undefined") {
    return;
  }
  const preset = resolveLegacyCheckboxPresetFromMasterModes(modes);
  for (const [id, checked] of Object.entries(preset)) {
    const el = document.getElementById(id);
    if (el) {
      el.checked = checked;
    }
  }
  const details = document.getElementById(UI_ADVANCED_TOGGLES_DETAILS_ID);
  if (details) {
    details.open = modes.advancedResearch;
    details.style.display = modes.advancedResearch ? "" : "none";
  }
  const debugSection = document.getElementById("debug-section");
  if (debugSection) {
    debugSection.style.display = modes.advancedResearch ? "" : "none";
  }
  const replay = document.getElementById("replay-relations-toggle")?.closest("label");
  if (replay instanceof HTMLElement) {
    replay.style.display = modes.advancedResearch ? "" : "none";
  }
  const mtfDetails = document.getElementById("msl-edu-mtf-details");
  if (mtfDetails) {
    mtfDetails.style.display = modes.advancedResearch ? "" : "none";
  }
}
function applyDailyEducationalUxDefaultMasterModes() {
  if (typeof document === "undefined") {
    return;
  }
  const modes = DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES;
  for (const [key, id] of Object.entries(UI_MASTER_TOGGLE_IDS)) {
    const el = document.getElementById(id);
    if (el) {
      el.checked = modes[key];
    }
  }
  applyMasterModesToLegacyCheckboxes(modes);
}
function bindEducationalUiMasterModes(onChange) {
  if (typeof document === "undefined") {
    return;
  }
  const handler = () => {
    const modes = readEducationalMasterModesFromDom();
    applyMasterModesToLegacyCheckboxes(modes);
    onChange();
  };
  for (const id of Object.values(UI_MASTER_TOGGLE_IDS)) {
    document.getElementById(id)?.addEventListener("change", handler);
  }
  applyDailyEducationalUxDefaultMasterModes();
}

// src/browser/market-structure-ui-chart-visual-hierarchy.ts
var CHART_DISPLAY_PRIORITY_ORDER = [
  "P0",
  "P1",
  "P2",
  "P3",
  "P4",
  "P5",
  "P6"
];
function displayPriorityForOverlayKind(kind) {
  switch (kind) {
    case "CURRENT":
      return "P0";
    case "HTF_HIGH":
    case "HTF_LOW":
      return "P1";
    case "MAJOR_SUPPORT":
    case "MAJOR_RESISTANCE":
      return "P2";
    case "SH":
    case "SL":
      return "P3";
    case "BOS_UP":
    case "BOS_DOWN":
    case "CHOCH":
      return "P4";
    case "BSL":
    case "SSL":
      return "P6";
    case "PROTECTED_HIGH":
    case "PROTECTED_LOW":
      return "P6";
    default:
      return "P6";
  }
}
function priorityRank(p) {
  return CHART_DISPLAY_PRIORITY_ORDER.indexOf(p);
}
function priorityAllowed(levelPriority, max) {
  return priorityRank(levelPriority) <= priorityRank(max);
}
function mapOverlayLevelsForChartTimeframe(levels, chartTimeframeId) {
  if (chartTimeframeId !== "4H") {
    return [...levels];
  }
  return levels.filter((level) => {
    if (level.kind === "BSL" || level.kind === "SSL") {
      return false;
    }
    if (level.kind === "PROTECTED_HIGH" || level.kind === "PROTECTED_LOW") {
      return false;
    }
    if ((level.kind === "SH" || level.kind === "SL") && level.timeframeId !== "4H") {
      return false;
    }
    return true;
  });
}
function filterOverlayLevelsForStructurePresentation(levels, policy, options) {
  const liquidityOn = options?.liquidityOverlayEnabled === true;
  const protectedOn = options?.protectedOverlayEnabled === true;
  const mapped = mapOverlayLevelsForChartTimeframe(levels, policy.chartTimeframeId);
  const decisions = [];
  const candidates = [];
  for (const level of mapped) {
    const priority = displayPriorityForOverlayKind(level.kind);
    let visible = true;
    let reason = "VISIBLE";
    if (!policy.minimalStructureView) {
      decisions.push({ id: level.id, kind: level.kind, priority, visible: true, reason });
      candidates.push(level);
      continue;
    }
    if (!priorityAllowed(priority, policy.overlayPriorityMax)) {
      visible = false;
      reason = "PRIORITY_CAP";
    } else if ((level.kind === "BSL" || level.kind === "SSL") && !liquidityOn) {
      visible = false;
      reason = "LIQUIDITY_HIDDEN_MINIMAL";
    } else if ((level.kind === "PROTECTED_HIGH" || level.kind === "PROTECTED_LOW") && !protectedOn) {
      visible = false;
      reason = "PROTECTED_HIDDEN_MINIMAL";
    }
    decisions.push({ id: level.id, kind: level.kind, priority, visible, reason });
    if (visible) {
      candidates.push(level);
    }
  }
  const deduped = dedupeOverlayLevelsByPrice(
    candidates,
    policy.dedupePriceToleranceRatio
  );
  const capped = deduped.slice(0, policy.maxOverlayPriceLines);
  const visibleIds = new Set(capped.map((l) => l.id));
  for (const d of decisions) {
    if (d.visible && !visibleIds.has(d.id)) {
      d.visible = false;
      d.reason = d.reason === "VISIBLE" ? visibleIds.size >= policy.maxOverlayPriceLines ? "MAX_LINES" : "DEDUPED_OR_FILTERED" : d.reason;
    }
  }
  return { visible: capped, decisions };
}
function dedupeOverlayLevelsByPrice(levels, toleranceRatio) {
  const sorted = [...levels].sort(
    (a, b) => priorityRank(displayPriorityForOverlayKind(a.kind)) - priorityRank(displayPriorityForOverlayKind(b.kind)) || a.priority - b.priority
  );
  const kept = [];
  for (const level of sorted) {
    if (level.price == null || !Number.isFinite(level.price)) {
      continue;
    }
    const dup = kept.some((k) => {
      if (k.price == null || k.kind !== level.kind) {
        return false;
      }
      const tol = Math.max(Math.abs(k.price), Math.abs(level.price)) * toleranceRatio;
      return Math.abs(k.price - level.price) <= tol;
    });
    if (!dup) {
      kept.push(level);
    }
  }
  return kept;
}
var STRUCTURE_LABEL_KINDS = /* @__PURE__ */ new Set(["HH", "HL", "LH", "LL"]);
function isStructureLabelMarkerKind(kind) {
  return STRUCTURE_LABEL_KINDS.has(kind);
}
function defaultLwcPositionForStructureMarker(m) {
  if (m.kind === "SH" || m.metadata.direction === "DOWN") {
    return "aboveBar";
  }
  if (m.kind === "SL" || m.metadata.direction === "UP") {
    return "belowBar";
  }
  return "inBar";
}
function lwcMarkerPositionForStructureMarker(marker, peersAtBar) {
  if (marker.category !== "STRUCTURE") {
    return "inBar";
  }
  const kinds = new Set(peersAtBar.filter((p) => p.category === "STRUCTURE").map((p) => p.kind));
  if (kinds.has("SH") && kinds.has("HH")) {
    if (marker.kind === "HH") {
      return "aboveBar";
    }
    if (marker.kind === "SH") {
      return "inBar";
    }
  }
  if (kinds.has("SL") && kinds.has("HL")) {
    if (marker.kind === "SL") {
      return "belowBar";
    }
    if (marker.kind === "HL") {
      return "inBar";
    }
  }
  return defaultLwcPositionForStructureMarker(marker);
}
function displayPriorityForStructureMarker(m) {
  if (m.category === "BREAK") {
    return "P4";
  }
  if (m.kind === "SH" || m.kind === "SL") {
    return "P3";
  }
  if (isStructureLabelMarkerKind(m.kind)) {
    return "P5";
  }
  if (m.category === "LIQUIDITY_EVENT") {
    return "P6";
  }
  return "P6";
}
function structureMarkerDisplayShape(m) {
  if (m.category === "BREAK") {
    return m.metadata.direction === "UP" ? "arrowUp" : "arrowDown";
  }
  if (m.category === "LIQUIDITY_EVENT") {
    if (m.kind === "Sweep" || m.kind === "Taken") {
      return m.kind === "Taken" ? "arrowDown" : "arrowUp";
    }
    return "circle";
  }
  return "circle";
}
function limitLatestMarkersByKind(markers, kind, max) {
  if (max >= 999) {
    return [...markers];
  }
  const matching = markers.filter((m) => m.category === "STRUCTURE" && m.kind === kind);
  const other = markers.filter((m) => !(m.category === "STRUCTURE" && m.kind === kind));
  if (matching.length <= max) {
    return [...markers];
  }
  const kept = [...matching].sort((a, b) => a.time - b.time).slice(-max);
  return [...other, ...kept].sort((a, b) => a.time - b.time);
}
function keepLatestShSlStructureMarkers(markers) {
  const nonStructure = markers.filter((m) => m.category !== "STRUCTURE");
  const structure = markers.filter((m) => m.category === "STRUCTURE");
  let latestSh = null;
  let latestSl = null;
  const rest = [];
  for (const m of structure) {
    if (m.kind === "SH") {
      if (!latestSh || m.time >= latestSh.time) {
        latestSh = m;
      }
    } else if (m.kind === "SL") {
      if (!latestSl || m.time >= latestSl.time) {
        latestSl = m;
      }
    } else {
      rest.push(m);
    }
  }
  return [
    ...nonStructure,
    ...latestSh ? [latestSh] : [],
    ...latestSl ? [latestSl] : [],
    ...rest
  ].sort((a, b) => a.time - b.time);
}
function thinRepresentativeStructureLabelMarkers(markers, maxPerKind) {
  if (maxPerKind <= 0) {
    return markers.filter(
      (m) => !(m.category === "STRUCTURE" && isStructureLabelMarkerKind(m.kind))
    );
  }
  const labels = markers.filter(
    (m) => m.category === "STRUCTURE" && isStructureLabelMarkerKind(m.kind)
  );
  const other = markers.filter(
    (m) => !(m.category === "STRUCTURE" && isStructureLabelMarkerKind(m.kind))
  );
  const byKind = /* @__PURE__ */ new Map();
  for (const m of labels) {
    const list = byKind.get(m.kind) ?? [];
    list.push(m);
    byKind.set(m.kind, list);
  }
  const kept = [];
  for (const list of byKind.values()) {
    const sorted = [...list].sort((a, b) => a.time - b.time);
    if (sorted.length <= maxPerKind) {
      kept.push(...sorted);
      continue;
    }
    if (maxPerKind === 1) {
      kept.push(sorted[sorted.length - 1]);
      continue;
    }
    if (maxPerKind === 2) {
      kept.push(sorted[0], sorted[sorted.length - 1]);
      continue;
    }
    const step = (sorted.length - 1) / (maxPerKind - 1);
    for (let i = 0; i < maxPerKind; i++) {
      kept.push(sorted[Math.min(sorted.length - 1, Math.round(i * step))]);
    }
  }
  return [...other, ...kept].sort((a, b) => a.time - b.time);
}
function thinStructureLabelMarkersByTimeGap(markers, minGapMs) {
  if (minGapMs <= 0) {
    return [...markers];
  }
  const isLabel = (m) => m.category === "STRUCTURE" && isStructureLabelMarkerKind(m.kind);
  const labels = markers.filter(isLabel);
  const other = markers.filter((m) => !isLabel(m));
  const byKind = /* @__PURE__ */ new Map();
  for (const m of labels) {
    const list = byKind.get(m.kind) ?? [];
    list.push(m);
    byKind.set(m.kind, list);
  }
  const kept = [];
  for (const list of byKind.values()) {
    const sorted = [...list].sort((a, b) => a.time - b.time);
    let lastKeptTime = -Infinity;
    for (const m of sorted) {
      if (m.time - lastKeptTime >= minGapMs || lastKeptTime < 0) {
        kept.push(m);
        lastKeptTime = m.time;
      }
    }
  }
  return [...other, ...kept].sort((a, b) => a.time - b.time);
}
function capStructureMarkersByPriority(markers, policy) {
  const maxTotal = policy.maxTotalStructureMarkers;
  if (!policy.minimalStructureView || maxTotal >= 999) {
    return [...markers];
  }
  const breaks = markers.filter((m) => m.category === "BREAK").sort((a, b) => a.time - b.time).slice(-policy.maxBreakMarkers);
  let structure = markers.filter((m) => m.category === "STRUCTURE");
  const other = markers.filter((m) => m.category !== "STRUCTURE" && m.category !== "BREAK");
  structure = limitLatestMarkersByKind(structure, "SH", policy.maxShMarkers);
  structure = limitLatestMarkersByKind(structure, "SL", policy.maxSlMarkers);
  const labels = structure.filter((m) => isStructureLabelMarkerKind(m.kind));
  const spine = structure.filter((m) => !isStructureLabelMarkerKind(m.kind));
  const labelCap = policy.maxStructureLabelMarkers;
  let keptLabels = labels;
  if (labels.length > labelCap) {
    keptLabels = thinRepresentativeStructureLabelMarkers(labels, Math.max(1, Math.floor(labelCap / 4)));
    keptLabels = keptLabels.filter((m) => isStructureLabelMarkerKind(m.kind)).slice(-labelCap);
  }
  structure = [...spine, ...keptLabels];
  let combined = [...other, ...breaks, ...structure].sort((a, b) => a.time - b.time);
  if (combined.length > maxTotal) {
    const scored = combined.map((m) => ({
      m,
      rank: priorityRank(displayPriorityForStructureMarker(m)),
      time: m.time
    }));
    scored.sort((a, b) => a.rank - b.rank || b.time - a.time);
    const keepIds = new Set(scored.slice(0, maxTotal).map((x) => x.m.id));
    combined = combined.filter((m) => keepIds.has(m.id));
  }
  return combined;
}
function dedupeStructureMarkersAtBar(markers) {
  const nonStructure = markers.filter((m) => m.category !== "STRUCTURE");
  const structure = markers.filter((m) => m.category === "STRUCTURE");
  const byTimeKind = /* @__PURE__ */ new Map();
  for (const m of structure) {
    byTimeKind.set(`${m.time}:${m.kind}`, m);
  }
  return [...nonStructure, ...byTimeKind.values()].sort((a, b) => a.time - b.time);
}
function suppressStructureLabelsWhenShSlPresentAtBar(markers) {
  const structure = markers.filter((m) => m.category === "STRUCTURE");
  const other = markers.filter((m) => m.category !== "STRUCTURE");
  const shSlTimes = new Set(
    structure.filter((m) => m.kind === "SH" || m.kind === "SL").map((m) => m.time)
  );
  const kept = structure.filter((m) => {
    if (!isStructureLabelMarkerKind(m.kind)) {
      return true;
    }
    return !shSlTimes.has(m.time);
  });
  return [...other, ...kept].sort((a, b) => a.time - b.time);
}
function filterProjectionMarkersForStructurePresentation(markers, policy) {
  if (!policy.minimalStructureView) {
    return [...markers];
  }
  let result = markers.filter((m) => {
    if (m.category === "LIQUIDITY_EVENT") {
      return false;
    }
    if (m.category === "MSS") {
      return false;
    }
    return true;
  });
  const breaks = result.filter((m) => m.category === "BREAK");
  const other = result.filter((m) => m.category !== "BREAK");
  if (breaks.length > policy.maxBreakMarkers) {
    const trimmed = breaks.slice(-policy.maxBreakMarkers);
    result = [...other, ...trimmed];
  }
  const is4h = policy.chartTimeframeId === "4H";
  if (is4h) {
    result = keepLatestShSlStructureMarkers(result);
    result = thinRepresentativeStructureLabelMarkers(
      result,
      policy.maxRepresentativeLabelsPerKind
    );
  } else {
    result = thinRepresentativeStructureLabelMarkers(
      result,
      policy.maxRepresentativeLabelsPerKind
    );
    result = thinStructureLabelMarkersByTimeGap(result, policy.structureLabelMinTimeGapMs);
  }
  result = dedupeStructureMarkersAtBar(result);
  if (is4h) {
    result = suppressStructureLabelsWhenShSlPresentAtBar(result);
  }
  result = capStructureMarkersByPriority(result, policy);
  return result;
}
function filterProjectionPriceLinesForStructurePresentation(priceLines, policy, options) {
  if (!policy.minimalStructureView) {
    return [...priceLines];
  }
  return priceLines.filter((pl) => {
    if (pl.category === "LIQUIDITY" && !options?.liquidityEnabled) {
      return false;
    }
    if (pl.category === "PROTECTED" && !options?.protectedEnabled) {
      return false;
    }
    if (pl.category === "HTF_CONTEXT" && !options?.htfContextEnabled) {
      return false;
    }
    return true;
  });
}

// src/browser/market-structure-ui-educational-1h-structure-focus.ts
function structureLabels(markers) {
  return markers.filter((m) => m.category === "STRUCTURE" && isStructureLabelMarkerKind(m.kind)).sort((a, b) => a.time - b.time);
}
function selectStructureSequenceRepresentativeLabels(labels) {
  if (!labels.length) {
    return [];
  }
  const sorted = [...labels].sort((a, b) => a.time - b.time);
  const latestByKind = /* @__PURE__ */ new Map();
  for (const m of sorted) {
    latestByKind.set(m.kind, m);
  }
  const chain = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const m = sorted[i];
    if (!chain.length) {
      chain.unshift(m);
      continue;
    }
    if (m.kind !== chain[0].kind) {
      chain.unshift(m);
    }
  }
  const byId = /* @__PURE__ */ new Map();
  for (const m of latestByKind.values()) {
    byId.set(m.id, m);
  }
  for (const m of chain) {
    byId.set(m.id, m);
  }
  let kept = [...byId.values()].sort((a, b) => a.time - b.time);
  const softCap = 24;
  if (kept.length > softCap) {
    const protectedIds = new Set(latestByKind.values().map((m) => m.id));
    const trimmable = kept.filter((m) => !protectedIds.has(m.id));
    const need = kept.length - softCap;
    const remove = new Set(trimmable.slice(0, need).map((m) => m.id));
    kept = kept.filter((m) => !remove.has(m.id));
  }
  return kept;
}
function applyEducational1hStructureMarkerFocus(markers, options) {
  if (options?.useLegacyPresentation === true || options?.enabled === false) {
    return [...markers];
  }
  let result = keepLatestShSlStructureMarkers(markers);
  const nonStructure = result.filter((m) => m.category !== "STRUCTURE");
  const structure = result.filter((m) => m.category === "STRUCTURE");
  const labels = structureLabels(structure);
  const spine = structure.filter((m) => !isStructureLabelMarkerKind(m.kind));
  const keptLabels = selectStructureSequenceRepresentativeLabels(labels);
  return [...nonStructure, ...spine, ...keptLabels].sort((a, b) => a.time - b.time);
}
function representativeSequenceKinds(markers) {
  return structureLabels(markers).map((m) => m.kind);
}

// src/browser/market-structure-ui-chart-visual-hierarchy-types.ts
function resolveStructureChartPresentationPolicy(input) {
  const chartTimeframeId = input.chartTimeframeId;
  const minimal = input.masterModes.structure;
  const is4h = chartTimeframeId === "4H";
  return {
    minimalStructureView: minimal,
    chartTimeframeId,
    maxOverlayPriceLines: minimal ? is4h ? 8 : 14 : 256,
    overlayPriorityMax: minimal ? is4h ? "P3" : "P4" : "P6",
    maxBreakMarkers: minimal ? is4h ? 2 : 3 : 256,
    maxStructureLabelMarkers: minimal ? is4h ? 8 : 36 : 80,
    maxTotalStructureMarkers: minimal ? is4h ? 22 : 55 : 999,
    maxRepresentativeLabelsPerKind: minimal ? is4h ? 2 : 8 : 999,
    maxShMarkers: minimal ? is4h ? 1 : 14 : 999,
    maxSlMarkers: minimal ? is4h ? 1 : 14 : 999,
    structureLabelMinTimeGapMs: minimal ? is4h ? 4 * 4 * 3600 * 1e3 : 3 * 3600 * 1e3 : 0,
    dedupePriceToleranceRatio: 15e-5
  };
}

// src/browser/market-structure-ui-chart.ts
var COLORS = {
  structure: "#8b98a8",
  protected: "#5b9cf5",
  breakUp: "#26a69a",
  breakDown: "#ef5350",
  liquidity: "#c9a227",
  htfLiquidity: "#9b87f5",
  mss: "#7c8699",
  touch: "#8b98a8",
  sweep: "#e8b84a",
  taken: "#ef5350",
  reclaim: "#5b9cf5",
  evalLine: "#9b87f5"
};
var chart = null;
var candleSeries = null;
var evalCanvas = null;
var priceLineHandles = [];
var eduPriceLineHandles = [];
var eduFibPriceLineHandles = [];
var lastEducationalOverlay = null;
var lastEducationalAnnotation = null;
var lastEducationalElliottFibonacci = null;
var lastEfiVisibility = null;
var lastEduOverlayVisibility = null;
var lastEduChartLevels = [];
var lastMtfModel = null;
var lastMtfVisibility = {
  masterEnabled: false,
  htfLevels: false,
  ltfStructure: false,
  structureLabels: false,
  bosChoch: false,
  protectedLevels: false,
  majorLevels: false,
  location: false,
  scenario: false,
  transition: false,
  review: false,
  planning: false,
  fibonacci: false,
  elliott: false
};
var lastProjection = null;
var lastVisibility = null;
var lastCandles = [];
var lastStructurePoints = [];
var lastChartTimeframeId = "1H";
var lastPresentationPolicy = null;
var selectedPivotIndex = null;
var crosshairBound = false;
var clickBound = false;
var selectionListeners = /* @__PURE__ */ new Set();
function subscribeStructurePointSelection(listener) {
  selectionListeners.add(listener);
  return () => selectionListeners.delete(listener);
}
function notifySelection(pivotIndex) {
  selectedPivotIndex = pivotIndex;
  for (const fn of selectionListeners) {
    fn(pivotIndex);
  }
  highlightSelectedStructureRow();
}
function pivotIndexForTimeSec(tSec) {
  for (let i = 0; i < lastCandles.length; i++) {
    if (lwcTimeMsToSec(lastCandles[i].time) === tSec) {
      return i;
    }
  }
  return null;
}
function structurePivotAtTimeSec(tSec) {
  const direct = lastStructurePoints.find((r) => lwcTimeMsToSec(r.timeMs) === tSec);
  if (direct) {
    return direct.pivotIndex;
  }
  return pivotIndexForTimeSec(tSec);
}
function focusStructurePoint(pivotIndex) {
  const candle = lastCandles[pivotIndex];
  if (!candle || !chart) {
    return;
  }
  notifySelection(pivotIndex);
  const t = lwcTimeMsToSec(candle.time);
  const windowSec = 3600 * 48;
  chart.timeScale().setVisibleRange({ from: t - windowSec, to: t + windowSec });
  updateInspectorForPivot(pivotIndex);
  rerenderMarkersWithSelection();
}
function updateInspectorForPivot(pivotIndex, tooltipEl) {
  const el = tooltipEl ?? document.getElementById("msl-candle-inspector");
  if (!el) {
    return;
  }
  const model = buildCandleInspectorModel({
    candles: lastCandles,
    pivotIndex,
    timeframeId: lastChartTimeframeId,
    structurePoints: lastStructurePoints,
    projection: lastProjection
  });
  el.textContent = model ? formatCandleInspectorHtml(model) : "";
}
function highlightSelectedStructureRow() {
  const rows = document.querySelectorAll("[data-structure-pivot]");
  for (const row of rows) {
    const el = row;
    const pi = Number(el.dataset.structurePivot);
    el.classList.toggle("structure-row-selected", selectedPivotIndex === pi);
  }
}
function currentPresentationPolicy() {
  const policy = resolveStructureChartPresentationPolicy({
    masterModes: readEducationalMasterModesFromDom(),
    chartTimeframeId: lastChartTimeframeId
  });
  lastPresentationPolicy = policy;
  return policy;
}
function rerenderMarkersWithSelection() {
  if (!candleSeries || !lastProjection || !lastVisibility) {
    return;
  }
  const policy = currentPresentationPolicy();
  const { markers, priceLines } = applyVisibilityFilter(
    lastProjection,
    lastVisibility,
    policy
  );
  const structurePeersByTime = /* @__PURE__ */ new Map();
  for (const m of markers) {
    if (m.category !== "STRUCTURE") {
      continue;
    }
    const list = structurePeersByTime.get(m.time) ?? [];
    list.push(m);
    structurePeersByTime.set(m.time, list);
  }
  const lwcMarkers = markers.map((m) => ({
    time: lwcTimeMsToSec(m.time),
    position: lwcMarkerPositionForStructureMarker(m, structurePeersByTime.get(m.time) ?? []),
    color: markerColor(m),
    shape: markerShape(m),
    text: m.label.length <= 6 ? m.label : void 0
  }));
  if (selectedPivotIndex != null) {
    const c = lastCandles[selectedPivotIndex];
    if (c) {
      lwcMarkers.push({
        time: lwcTimeMsToSec(c.time),
        position: "inBar",
        color: "#ffffff",
        shape: "square",
        text: "\u2022"
      });
    }
  }
  candleSeries.setMarkers(lwcMarkers);
  clearPriceLines();
  for (const pl of priceLines) {
    const color = pl.category === "PROTECTED" ? COLORS.protected : pl.category === "HTF_CONTEXT" ? COLORS.htfLiquidity : pl.category === "BREAK" ? COLORS.structure : COLORS.liquidity;
    const handle = candleSeries.createPriceLine({
      price: pl.price,
      color,
      lineWidth: pl.kind === "BREAK_REFERENCE" ? 1 : 2,
      lineStyle: pl.kind === "BREAK_REFERENCE" ? 2 : 0,
      axisLabelVisible: pl.kind !== "BREAK_REFERENCE",
      title: pl.label
    });
    priceLineHandles.push(handle);
  }
}
function lwcTimeMsToSec(timeMs) {
  return Math.floor(timeMs / 1e3);
}
function candleToLwc(c) {
  return {
    time: lwcTimeMsToSec(c.time),
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close
  };
}
function ensureChart(container, overlayCanvasHost) {
  if (chart && candleSeries) {
    return;
  }
  const LWC = window.LightweightCharts;
  if (!LWC) {
    throw new Error("LightweightCharts not loaded");
  }
  chart = LWC.createChart(container, {
    layout: {
      background: { color: "#1a222d" },
      textColor: "#8b98a8"
    },
    grid: {
      vertLines: { color: "#2a3544" },
      horzLines: { color: "#2a3544" }
    },
    crosshair: { mode: LWC.CrosshairMode.Normal },
    rightPriceScale: { borderColor: "#2a3544" },
    timeScale: {
      borderColor: "#2a3544",
      timeVisible: true,
      secondsVisible: false
    }
  });
  candleSeries = chart.addCandlestickSeries({
    upColor: "#26a69a",
    downColor: "#ef5350",
    borderVisible: false,
    wickUpColor: "#26a69a",
    wickDownColor: "#ef5350"
  });
  evalCanvas = document.createElement("canvas");
  evalCanvas.style.position = "absolute";
  evalCanvas.style.left = "0";
  evalCanvas.style.top = "0";
  evalCanvas.style.pointerEvents = "none";
  evalCanvas.style.width = "100%";
  evalCanvas.style.height = "100%";
  overlayCanvasHost.style.position = "relative";
  overlayCanvasHost.appendChild(evalCanvas);
  chart.timeScale().subscribeVisibleTimeRangeChange(() => {
    drawEvalVerticalLine();
  });
}
function clearPriceLines() {
  for (const h of priceLineHandles) {
    h.applyOptions({ lineVisible: false, axisLabelVisible: false });
  }
  priceLineHandles = [];
}
function clearEducationalPriceLines() {
  for (const h of eduPriceLineHandles) {
    h.applyOptions({ lineVisible: false, axisLabelVisible: false });
  }
  eduPriceLineHandles = [];
}
function clearEducationalFibPriceLines() {
  for (const h of eduFibPriceLineHandles) {
    h.applyOptions({ lineVisible: false, axisLabelVisible: false });
  }
  eduFibPriceLineHandles = [];
}
function applyEducationalStructuralOverlay() {
  clearEducationalPriceLines();
  lastEduChartLevels = [];
  const legacyVis = lastEduOverlayVisibility ?? {
    overlayEnabled: false,
    majorStructureLevels: true
  };
  const resolvedVis = resolveOverlayEnabledForMtf(legacyVis, lastMtfVisibility);
  if (!candleSeries || !lastEducationalOverlay || !resolvedVis.overlayEnabled) {
    drawOverlayCanvas();
    return;
  }
  const policy = currentPresentationPolicy();
  const wrap = evalCanvas?.parentElement;
  const narrow = (wrap?.clientWidth ?? 800) < 640;
  const baseLevels = lastMtfVisibility.masterEnabled ? filterOverlayLevelsForEducationalMtf(
    lastEducationalOverlay,
    lastMtfVisibility,
    legacyVis,
    { narrowLabels: narrow }
  ) : filterOverlayLevelsForChart(lastEducationalOverlay, resolvedVis, {
    narrowLabels: narrow
  });
  const augmented = augmentSwingLevelsForChartDisplay(
    baseLevels,
    lastEducationalAnnotation,
    legacyVis,
    lastChartTimeframeId,
    { narrowLabels: narrow, overlay: lastEducationalOverlay }
  );
  const { visible: hierarchyLevels } = filterOverlayLevelsForStructurePresentation(
    augmented,
    policy,
    {
      liquidityOverlayEnabled: lastVisibility?.liquidity === true,
      protectedOverlayEnabled: lastVisibility?.protected === true
    }
  );
  lastEduChartLevels = hierarchyLevels;
  for (const level of lastEduChartLevels) {
    const handle = candleSeries.createPriceLine({
      price: level.price,
      color: colorRoleToCss(level.colorRole),
      lineWidth: level.kind === "CURRENT" ? 2 : 1,
      lineStyle: level.kind === "CURRENT" ? 0 : 2,
      axisLabelVisible: true,
      title: level.shortLabel
    });
    eduPriceLineHandles.push(handle);
  }
  drawOverlayCanvas();
}
function applyEducationalElliottFibonacciOverlay() {
  clearEducationalFibPriceLines();
  if (!candleSeries || !lastEducationalElliottFibonacci || !lastEfiVisibility?.enabled) {
    drawOverlayCanvas();
    return;
  }
  const policy = lastPresentationPolicy ?? currentPresentationPolicy();
  const maxFib = policy.minimalStructureView ? 8 : 12;
  const levels = fibLevelsForChart(lastEducationalElliottFibonacci, lastEfiVisibility, {
    maxLevels: maxFib,
    chartTimeframeId: lastChartTimeframeId
  });
  for (const level of levels) {
    const handle = candleSeries.createPriceLine({
      price: level.price,
      color: EDUCATIONAL_FIB_LINE_COLOR,
      lineWidth: 1,
      lineStyle: 2,
      axisLabelVisible: true,
      title: `Fib ${level.ratio}`
    });
    eduFibPriceLineHandles.push(handle);
  }
  drawOverlayCanvas();
}
function markerColor(m) {
  if (m.category === "BREAK") {
    return m.metadata.direction === "UP" ? COLORS.breakUp : COLORS.breakDown;
  }
  if (m.category === "MSS") {
    return COLORS.mss;
  }
  if (m.category === "LIQUIDITY_EVENT") {
    if (m.kind === "Sweep") return COLORS.sweep;
    if (m.kind === "Taken") return COLORS.taken;
    if (m.kind === "Reclaim") return COLORS.reclaim;
    return COLORS.touch;
  }
  return COLORS.structure;
}
function markerShape(m) {
  return structureMarkerDisplayShape(m);
}
function applyVisibilityFilter(projection, visibility, policy = resolveStructureChartPresentationPolicy({
  masterModes: readEducationalMasterModesFromDom(),
  chartTimeframeId: lastChartTimeframeId
})) {
  let markers = [...projection.markers];
  let priceLines = [...projection.priceLines];
  if (!visibility.structure) {
    markers = markers.filter((m) => m.category !== "STRUCTURE");
  }
  if (!visibility.protected) {
    priceLines = priceLines.filter((p) => p.category !== "PROTECTED");
  }
  if (!visibility.breakEvents) {
    markers = markers.filter((m) => m.category !== "BREAK");
    priceLines = priceLines.filter(
      (p) => p.category !== "BREAK" && p.kind !== "BREAK_REFERENCE"
    );
  }
  if (!visibility.liquidity) {
    priceLines = priceLines.filter((p) => p.category !== "LIQUIDITY");
  }
  if (!visibility.liquidityEvents) {
    markers = markers.filter((m) => m.category !== "LIQUIDITY_EVENT");
  }
  if (!visibility.mss) {
    markers = markers.filter((m) => m.category !== "MSS");
  }
  if (!visibility.htfContext) {
    priceLines = priceLines.filter((p) => p.category !== "HTF_CONTEXT");
  }
  markers = filterProjectionMarkersForStructurePresentation(markers, policy);
  if (policy.minimalStructureView && policy.chartTimeframeId === "1H") {
    markers = applyEducational1hStructureMarkerFocus(markers);
  }
  priceLines = filterProjectionPriceLinesForStructurePresentation(priceLines, policy, {
    liquidityEnabled: visibility.liquidity,
    protectedEnabled: visibility.protected,
    htfContextEnabled: visibility.htfContext
  });
  const last = lastCandles[lastCandles.length - 1];
  const mid = last !== void 0 ? (last.high + last.low) / 2 : markers[0]?.price ?? 0;
  priceLines = prioritizePriceLinesNearPrice(priceLines, mid, 120);
  const from = lastCandles[0]?.time ?? 0;
  const to = last?.time ?? from;
  const labelCap = policy.minimalStructureView ? policy.maxStructureLabelMarkers : 80;
  markers = cullStructureLabelMarkersForViewport(markers, from, to, labelCap);
  return { markers, priceLines };
}
function drawOverlayCanvas() {
  if (!chart || !evalCanvas) {
    return;
  }
  const wrap = evalCanvas.parentElement;
  if (!wrap) {
    return;
  }
  const rect = wrap.getBoundingClientRect();
  evalCanvas.width = rect.width * devicePixelRatio;
  evalCanvas.height = rect.height * devicePixelRatio;
  const ctx = evalCanvas.getContext("2d");
  if (!ctx) {
    return;
  }
  ctx.clearRect(0, 0, evalCanvas.width, evalCanvas.height);
  const line = lastProjection?.verticalLines[0];
  if (line) {
    const x = chart.timeScale().timeToCoordinate(lwcTimeMsToSec(line.time));
    if (x !== null) {
      ctx.strokeStyle = COLORS.evalLine;
      ctx.setLineDash([4 * devicePixelRatio, 4 * devicePixelRatio]);
      ctx.lineWidth = 1 * devicePixelRatio;
      ctx.beginPath();
      ctx.moveTo(x * devicePixelRatio, 0);
      ctx.lineTo(x * devicePixelRatio, evalCanvas.height);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  const legacyVis = lastEduOverlayVisibility ?? {
    overlayEnabled: false,
    majorStructureLevels: true
  };
  const eduOverlayActive = resolveOverlayEnabledForMtf(legacyVis, lastMtfVisibility).overlayEnabled;
  if (candleSeries && lastEducationalOverlay && eduOverlayActive) {
    for (const zone of lastEducationalOverlay.zones) {
      const yTop = candleSeries.priceToCoordinate(zone.topPrice);
      const yBottom = candleSeries.priceToCoordinate(zone.bottomPrice);
      if (yTop === null || yBottom === null) {
        continue;
      }
      const top = Math.min(yTop, yBottom) * devicePixelRatio;
      const height = Math.abs(yBottom - yTop) * devicePixelRatio;
      ctx.fillStyle = "rgba(91, 156, 245, 0.08)";
      ctx.fillRect(0, top, evalCanvas.width, height);
      ctx.font = `${11 * devicePixelRatio}px sans-serif`;
      ctx.fillStyle = "rgba(91, 156, 245, 0.75)";
      ctx.fillText(zone.shortLabel, 8 * devicePixelRatio, top + 14 * devicePixelRatio);
    }
    if (lastMtfVisibility.masterEnabled && lastMtfModel?.chartBadges.length) {
      drawEducationalMtfBadges(ctx, lastMtfModel);
      if (lastMtfModel.structureLabelMarkers.length) {
        const policy = lastPresentationPolicy ?? currentPresentationPolicy();
        const mtfLabels = policy.minimalStructureView ? lastMtfModel.structureLabelMarkers.slice(-policy.maxStructureLabelMarkers) : lastMtfModel.structureLabelMarkers;
        drawEducationalMtfStructureLabels(ctx, mtfLabels);
      }
    } else {
      const pad = 8 * devicePixelRatio;
      const lineH = 14 * devicePixelRatio;
      const htf = formatHtfTrendBadgeText(lastEducationalOverlay);
      const ltf = formatLtfTrendBadgeText(lastEducationalOverlay);
      ctx.font = `${11 * devicePixelRatio}px sans-serif`;
      ctx.fillStyle = "rgba(200, 210, 220, 0.9)";
      for (const [i, line2] of [htf, ltf].entries()) {
        const tw = ctx.measureText(line2).width;
        ctx.fillText(line2, evalCanvas.width - tw - pad, pad + lineH * (i + 1));
      }
      ctx.font = `${10 * devicePixelRatio}px sans-serif`;
      ctx.fillStyle = "rgba(155, 135, 245, 0.85)";
      const disc = lastEducationalOverlay.contextBadge.disclaimer;
      const dw = ctx.measureText(disc).width;
      ctx.fillText(disc, evalCanvas.width - dw - pad, pad + lineH * 3);
    }
  }
  if (candleSeries && chart && lastEducationalElliottFibonacci && lastEfiVisibility?.enabled) {
    const fib = lastEducationalElliottFibonacci.ltf.fibonacci;
    if (lastEfiVisibility.anchor && fib.anchor) {
      const a = fib.anchor;
      const t0 = lastCandles[a.startBarIndex]?.time;
      const t1 = lastCandles[a.endBarIndex]?.time;
      const x0 = t0 != null ? chart.timeScale().timeToCoordinate(lwcTimeMsToSec(t0)) : null;
      const x1 = t1 != null ? chart.timeScale().timeToCoordinate(lwcTimeMsToSec(t1)) : null;
      const y0 = candleSeries.priceToCoordinate(a.startPrice);
      const y1 = candleSeries.priceToCoordinate(a.endPrice);
      if (x0 != null && x1 != null && y0 != null && y1 != null) {
        ctx.strokeStyle = "rgba(179, 136, 255, 0.55)";
        ctx.lineWidth = 1.5 * devicePixelRatio;
        ctx.beginPath();
        ctx.moveTo(x0 * devicePixelRatio, y0 * devicePixelRatio);
        ctx.lineTo(x1 * devicePixelRatio, y1 * devicePixelRatio);
        ctx.stroke();
      }
    }
  }
}
function drawEducationalMtfBadges(ctx, model) {
  const pad = 8 * devicePixelRatio;
  const lineH = 14 * devicePixelRatio;
  const byAnchor = /* @__PURE__ */ new Map();
  for (const b of model.chartBadges) {
    const list = byAnchor.get(b.anchor) ?? [];
    list.push(b);
    byAnchor.set(b.anchor, list);
  }
  for (const [anchor, badges] of byAnchor) {
    const sorted = [...badges].sort((a, b) => a.lineIndex - b.lineIndex);
    for (let i = 0; i < sorted.length; i++) {
      const text = sorted[i].text;
      ctx.font = `${10 * devicePixelRatio}px sans-serif`;
      ctx.fillStyle = sorted[i].id === "review" ? "rgba(232, 184, 74, 0.95)" : "rgba(200, 210, 220, 0.92)";
      const tw = ctx.measureText(text).width;
      let x = pad;
      let y = pad + lineH * (i + 1);
      if (anchor === "top-right") {
        x = evalCanvas.width - tw - pad;
        y = pad + lineH * (i + 1);
      } else if (anchor === "bottom-left") {
        y = evalCanvas.height - pad - lineH * (sorted.length - i);
      }
      ctx.fillText(text, x, y);
    }
  }
  if (lastEducationalOverlay?.contextBadge.disclaimer) {
    ctx.font = `${9 * devicePixelRatio}px sans-serif`;
    ctx.fillStyle = "rgba(155, 135, 245, 0.8)";
    const disc = lastEducationalOverlay.contextBadge.disclaimer;
    const dw = ctx.measureText(disc).width;
    ctx.fillText(disc, evalCanvas.width - dw - pad, evalCanvas.height - pad);
  }
}
function drawEducationalMtfStructureLabels(ctx, markers) {
  if (!candleSeries || !chart) {
    return;
  }
  const placedY = [];
  for (const m of markers) {
    const t = lastCandles[m.barIndex]?.time;
    if (t == null) {
      continue;
    }
    const x = chart.timeScale().timeToCoordinate(lwcTimeMsToSec(t));
    const y = candleSeries.priceToCoordinate(m.price);
    if (x == null || y == null) {
      continue;
    }
    const yPx = y * devicePixelRatio;
    if (placedY.some((py) => Math.abs(py - yPx) < 12 * devicePixelRatio)) {
      continue;
    }
    placedY.push(yPx);
    ctx.font = `${9 * devicePixelRatio}px sans-serif`;
    ctx.fillStyle = "rgba(200, 210, 220, 0.85)";
    ctx.fillText(m.label, x * devicePixelRatio + 4, yPx - 4);
  }
}
function drawEvalVerticalLine() {
  drawOverlayCanvas();
}
function clearChartOverlay() {
  clearPriceLines();
  clearEducationalPriceLines();
  clearEducationalFibPriceLines();
  candleSeries?.setMarkers([]);
  lastProjection = null;
  lastEducationalOverlay = null;
  lastEducationalAnnotation = null;
  lastEducationalElliottFibonacci = null;
  lastEduChartLevels = [];
  lastMtfModel = null;
  if (evalCanvas) {
    const ctx = evalCanvas.getContext("2d");
    ctx?.clearRect(0, 0, evalCanvas.width, evalCanvas.height);
  }
}
function renderChartOverlay(options) {
  const {
    container,
    overlayCanvasHost,
    statusEl,
    tooltipEl,
    inspectorEl,
    candles,
    projection,
    visibility,
    structurePoints = [],
    chartTimeframeId = "1H",
    educationalStructuralLevelOverlay = null,
    educationalStructuralChartAnnotation = null,
    educationalOverlayVisibility = readEducationalStructureOverlayVisibilityFromDom(),
    educationalElliottFibonacciContext = null,
    educationalElliottFibonacciVisibility = readEducationalElliottFibonacciVisibilityFromDom(),
    educationalMtfVisualizationModel = null,
    educationalMtfVisibility = lastMtfVisibility
  } = options;
  lastCandles = candles;
  lastProjection = projection;
  lastVisibility = visibility;
  lastStructurePoints = structurePoints;
  lastChartTimeframeId = chartTimeframeId;
  lastPresentationPolicy = resolveStructureChartPresentationPolicy({
    masterModes: readEducationalMasterModesFromDom(),
    chartTimeframeId
  });
  lastEducationalOverlay = educationalStructuralLevelOverlay;
  lastEducationalAnnotation = educationalStructuralChartAnnotation;
  lastEduOverlayVisibility = educationalOverlayVisibility;
  lastEducationalElliottFibonacci = educationalElliottFibonacciContext;
  lastEfiVisibility = educationalElliottFibonacciVisibility;
  lastMtfModel = educationalMtfVisualizationModel;
  lastMtfVisibility = educationalMtfVisibility;
  if (projection.availability !== "ACTIVE") {
    clearChartOverlay();
    ensureChart(container, overlayCanvasHost);
    candleSeries?.setData(candles.map(candleToLwc));
    chart?.timeScale().fitContent();
    statusEl.textContent = projection.statusMessage ?? projection.availability;
    tooltipEl.textContent = "";
    drawEvalVerticalLine();
    applyEducationalStructuralOverlay();
    applyEducationalElliottFibonacciOverlay();
    return;
  }
  ensureChart(container, overlayCanvasHost);
  candleSeries.setData(candles.map(candleToLwc));
  clearPriceLines();
  statusEl.textContent = projection.verticalLines[0]?.label ?? "";
  chart.timeScale().fitContent();
  drawEvalVerticalLine();
  rerenderMarkersWithSelection();
  applyEducationalStructuralOverlay();
  applyEducationalElliottFibonacciOverlay();
  if (!crosshairBound) {
    crosshairBound = true;
    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        if (selectedPivotIndex == null) {
          tooltipEl.textContent = "";
          if (inspectorEl) {
            inspectorEl.textContent = "";
          }
        }
        return;
      }
      const tSec = param.time;
      const pivotIndex = pivotIndexForTimeSec(tSec);
      if (pivotIndex != null) {
        const model = buildCandleInspectorModel({
          candles: lastCandles,
          pivotIndex,
          timeframeId: lastChartTimeframeId,
          structurePoints: lastStructurePoints,
          projection: lastProjection
        });
        const text = model ? formatCandleInspectorHtml(model) : "";
        tooltipEl.textContent = text;
        if (inspectorEl && selectedPivotIndex == null) {
          inspectorEl.textContent = text;
        }
        return;
      }
      const match = projection.tooltipItems.find(
        (item) => lwcTimeMsToSec(item.time) === tSec
      );
      if (match) {
        tooltipEl.textContent = `${match.label} \xB7 ${match.sourceTimeframe} \xB7 ${match.price ?? ""}`;
        return;
      }
      const legacyVis = lastEduOverlayVisibility ?? {
        overlayEnabled: false,
        majorStructureLevels: true
      };
      const eduActive = resolveOverlayEnabledForMtf(legacyVis, lastMtfVisibility).overlayEnabled;
      if (eduActive && lastEduChartLevels.length && param.point && candleSeries) {
        let best = null;
        let bestDist = Infinity;
        for (const level of lastEduChartLevels) {
          if (level.price == null) {
            continue;
          }
          const y = candleSeries.priceToCoordinate(level.price);
          if (y === null) {
            continue;
          }
          const dist = Math.abs(y - param.point.y);
          if (dist < bestDist && dist < 14) {
            bestDist = dist;
            best = level;
          }
        }
        if (best) {
          tooltipEl.textContent = formatEducationalOverlayLevelTooltip(best);
          return;
        }
      }
      tooltipEl.textContent = "";
    });
  }
  if (!clickBound) {
    clickBound = true;
    chart.subscribeClick((param) => {
      if (!param.time) {
        return;
      }
      const sp = structurePivotAtTimeSec(param.time);
      if (sp != null) {
        focusStructurePoint(sp);
      }
    });
  }
  if (selectedPivotIndex != null) {
    updateInspectorForPivot(selectedPivotIndex, inspectorEl ?? tooltipEl);
    highlightSelectedStructureRow();
  }
}
function readChartVisibilityFromDom() {
  const chk = (id, fallback) => {
    const el = document.getElementById(id);
    return el ? el.checked : fallback;
  };
  const educationMode = chk("msl-education-mode", true);
  if (educationMode) {
    return {
      structure: true,
      internalStructureLabels: false,
      protected: chk("msl-vis-protected", false),
      breakEvents: true,
      liquidity: chk("msl-vis-liquidity", false),
      liquidityEvents: chk("msl-vis-events", false),
      mss: chk("msl-vis-mss", false),
      htfContext: chk("msl-vis-htf", false)
    };
  }
  return {
    structure: chk("msl-vis-structure", true),
    internalStructureLabels: chk("msl-vis-internal", false),
    protected: chk("msl-vis-protected", true),
    breakEvents: chk("msl-vis-break", true),
    liquidity: chk("msl-vis-liquidity", false),
    liquidityEvents: chk("msl-vis-events", false),
    mss: chk("msl-vis-mss", false),
    htfContext: chk("msl-vis-htf", false)
  };
}
function getChartTimeframeFromDom() {
  const sel = document.getElementById("chart-timeframe");
  return sel?.value ?? "1H";
}

// src/browser/default-watchlist.ts
var DEFAULT_WATCHLIST_SYMBOLS = [
  "BTCUSDT",
  "ETHUSDT",
  "BNBUSDT",
  "SOLUSDT",
  "XRPUSDT",
  "ADAUSDT"
];
function normalizeWatchlistSymbol(symbol) {
  return String(symbol ?? "").trim().toUpperCase();
}

// src/browser/market-structure-ui-educational-structural-chart-annotation.ts
function readEducationalAnnotationVisibilityFromDom() {
  const chk = (id, fallback) => {
    const el = document.getElementById(id);
    return el ? el.checked : fallback;
  };
  const enabled = chk("msl-edu-annotations", true);
  return {
    enabled,
    structure: chk("msl-edu-ann-structure", true),
    scenarios: chk("msl-edu-ann-scenarios", true),
    watch: chk("msl-edu-ann-watch", true),
    htfLtf: chk("msl-edu-ann-htf-ltf", true),
    location: chk("msl-edu-ann-location", true),
    review: chk("msl-edu-ann-review", true),
    timeline: chk("msl-edu-ann-timeline", true)
  };
}
var CATEGORY_MAP = {
  STRUCTURE: "structure",
  SCENARIOS: "scenarios",
  WATCH: "watch",
  HTF_LTF: "htfLtf",
  LOCATION: "location",
  REVIEW: "review",
  TIMELINE: "timeline",
  META: "structure"
};
function filterEducationalAnnotations(annotation, visibility) {
  if (!visibility.enabled) {
    return [];
  }
  return annotation.educationalAnnotations.filter((a) => {
    if (!a.visible) {
      return false;
    }
    const key = CATEGORY_MAP[a.category];
    return visibility[key];
  });
}
function semanticColorToCss(color) {
  switch (color) {
    case "BULLISH_CONTEXT":
      return "#26a69a";
    case "BEARISH_CONTEXT":
      return "#ef5350";
    case "WATCH":
      return "#e8b84a";
    case "STRUCTURAL_REFERENCE":
      return "#5b9cf5";
    case "EDUCATIONAL_META":
      return "#9b87f5";
    default:
      return "#8b98a8";
  }
}
function escapeHtml4(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function renderEducationalStructuralChartAnnotationPanelHtml(annotation, visibility) {
  const filtered = filterEducationalAnnotations(annotation, visibility);
  const lines = annotation.scenarioSummaryLines.map((l) => `<div>${escapeHtml4(l)}</div>`).join("");
  const whatIf = annotation.whatIfNotesTr.map((l, i) => `<li>${i + 1}. ${escapeHtml4(l)}</li>`).join("");
  const annList = filtered.filter((a) => a.type !== "EDUCATIONAL_NOTE").slice(0, 20).map(
    (a) => `<div class="edu-ann-line" style="border-left:3px solid ${semanticColorToCss(a.semanticColor)}"><strong>${escapeHtml4(a.title)}</strong>${a.barIndex != null ? ` \xB7 E=${a.barIndex}` : ""}<br/>${escapeHtml4(a.text || a.shortText)}</div>`
  ).join("");
  return `
<div class="edu-struct-panel">
  <div class="edu-struct-title">CURRENT STRUCTURE</div>
  <div class="edu-struct-body">${lines || "\u2014"}</div>
  <div class="edu-struct-title">HANG\u0130 DURUMDA NE OLUR?</div>
  <ol class="edu-what-if">${whatIf}</ol>
  <div class="edu-struct-title">ANNOTATIONS</div>
  <div class="edu-ann-list">${annList || "\u2014"}</div>
  <p class="muted edu-disclaimer">E\u011Fitim ama\xE7l\u0131 \xB7 RESEARCH ONLY \xB7 NO TRADING SIGNAL</p>
</div>`;
}

// src/browser/market-structure-ui-final-educational-ux.ts
var EDUCATIONAL_READING_DISPLAY_GUIDE = [
  { displayStep: 1, label: "HTF STRUCTURE", stepId: "HTF" },
  { displayStep: 2, label: "LTF STRUCTURE", stepId: "LTF" },
  { displayStep: 3, label: "SH / SL", stepId: "STRUCTURE" },
  { displayStep: 4, label: "HH / HL / LH / LL", stepId: "SEQUENCE" },
  { displayStep: 5, label: "BOS / CHoCH", stepId: "BOS_CHOCH" },
  { displayStep: 6, label: "PROTECTED HIGH / LOW", stepId: "PROTECTED" },
  { displayStep: 7, label: "LOCATION", stepId: "LOCATION" },
  { displayStep: 8, label: "PRIMARY / ALTERNATIVE", stepId: "SCENARIO" },
  { displayStep: 9, label: "TRANSITION", stepId: "TRANSITION" },
  { displayStep: 10, label: "REVIEW", stepId: "REVIEW" },
  { displayStep: 11, label: "WHAT WOULD CHANGE", stepId: "WHAT_IF" }
];
var RECOMMENDED_DAILY_READING_ORDER_LINES = [
  "1. 4H yap\u0131",
  "2. 1H yap\u0131",
  "3. SH/SL",
  "4. Sequence",
  "5. BOS/CHoCH",
  "6. Protected",
  "7. Location",
  "8. Scenario",
  "9. Fib/Elliott (iste\u011Fe ba\u011Fl\u0131 \u2014 e\u011Fitimsel)"
];
function renderRecommendedDailyReadingOrderHtml() {
  const items = RECOMMENDED_DAILY_READING_ORDER_LINES.map(
    (l) => `<li>${l.replace(/</g, "&lt;")}</li>`
  ).join("");
  return `<div class="edu-ux-guide" data-msl="edu-daily-reading-order">
<div class="edu-struct-title">\xD6nerilen okuma s\u0131ras\u0131 (e\u011Fitimsel \u2014 i\u015Flem talimat\u0131 de\u011Fil)</div>
<ol class="edu-what-if">${items}</ol>
</div>`;
}
function renderEducationalReadingUxGuideHtml(model) {
  const parts = [renderRecommendedDailyReadingOrderHtml(), `<div class="edu-struct-title">Reading steps (MSL-36)</div>`];
  for (const g of EDUCATIONAL_READING_DISPLAY_GUIDE) {
    const st = model.steps.find((s) => s.stepId === g.stepId);
    const mark = st?.status === "COMPLETE" ? "\u2713" : st?.status === "CURRENT" ? "\u2192" : "\xB7";
    parts.push(
      `<div class="edu-ann-line">STEP ${g.displayStep} ${g.label} ${mark}</div>`
    );
  }
  return parts.join("");
}

// src/browser/market-structure-ui-educational-reading-workflow.ts
var EDUCATIONAL_READING_DISCLAIMER = "Educational structural reading only. Not a trading signal, entry, exit, or position recommendation.";
function readEducationalReadingModeFromDom() {
  if (typeof document === "undefined") {
    return false;
  }
  const el = document.getElementById("msl-edu-reading-mode");
  return el?.checked === true;
}
function escapeHtml5(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function levelPrice(vm, kind) {
  const l = vm.educationalStructuralLevelOverlay?.levels.find((x) => x.kind === kind);
  return l?.price != null ? String(l.price) : "\u2014";
}
function stepComplete(lines) {
  return lines.some((l) => l.trim().length > 0 && l !== "\u2014");
}
function assignStepStatuses(steps) {
  let currentAssigned = false;
  return steps.map((s) => {
    const complete = stepComplete(s.lines);
    if (complete) {
      return { ...s, status: "COMPLETE" };
    }
    if (!currentAssigned) {
      currentAssigned = true;
      return { ...s, status: "CURRENT" };
    }
    return { ...s, status: "PENDING" };
  });
}
function buildEducationalReadingWorkflowModel(input) {
  const { viewModel: vm, education } = input;
  if (vm.loadStatus !== "ready") {
    return null;
  }
  const ann = vm.educationalStructuralChartAnnotation;
  const overlay = vm.educationalStructuralLevelOverlay;
  const efi = vm.educationalElliottFibonacciContext;
  const fourH = vm.timeframeCards.fourH;
  const oneH = vm.timeframeCards.oneH;
  const mtf = vm.mtfSummary;
  const points = education?.structurePoints ?? [];
  const htfLines = [];
  if (overlay) {
    htfLines.push(formatHtfTrendBadgeText(overlay));
  }
  if (fourH) {
    htfLines.push(`HTF structure events: BOS ${fourH.structureEvents.bosCount}, CHoCH ${fourH.structureEvents.chochCount}`);
  }
  htfLines.push(`HTF HIGH: ${levelPrice(vm, "HTF_HIGH")}`);
  htfLines.push(`HTF LOW: ${levelPrice(vm, "HTF_LOW")}`);
  if (ann?.importantLevels.protectedHigh) {
    htfLines.push(`Protected High: ${ann.importantLevels.protectedHigh.price} (${ann.importantLevels.protectedHigh.status})`);
  }
  if (ann?.importantLevels.protectedLow) {
    htfLines.push(`Protected Low: ${ann.importantLevels.protectedLow.price} (${ann.importantLevels.protectedLow.status})`);
  }
  htfLines.push("Trend describes structure bias \u2014 not trade direction.");
  const ltfLines = [];
  if (overlay) {
    ltfLines.push(formatLtfTrendBadgeText(overlay));
  }
  ltfLines.push(`SH: ${levelPrice(vm, "SH")} \xB7 SL: ${levelPrice(vm, "SL")}`);
  if (oneH) {
    ltfLines.push(`BOS: ${oneH.structureEvents.bosCount} \xB7 CHoCH: ${oneH.structureEvents.chochCount}`);
  }
  const align = mtf?.structureAlignment ?? vm.structureDecisionContext?.structureAlignment ?? "UNRESOLVED";
  ltfLines.push(`LTF vs HTF (read-model): ${align}`);
  ltfLines.push("Does LTF support HTF? Use alignment field above \u2014 not a trade signal.");
  const alignmentLines = [
    `Structure alignment: ${align}`,
    mtf?.liquiditySideAlignment ? `Liquidity side alignment: ${mtf.liquiditySideAlignment}` : "",
    vm.marketLocation?.locationComparison ?? "",
    vm.marketLocation?.locationComparisonNote ?? ""
  ].filter(Boolean);
  const structureLines = [];
  const lastSh = points.filter((p) => p.type === "SH").slice(-1)[0];
  const lastSl = points.filter((p) => p.type === "SL").slice(-1)[0];
  if (lastSh) {
    structureLines.push(
      `SH bar ${lastSh.pivotIndex}: wick ${lastSh.wickPrice}, close ${lastSh.close} (WICK \u2260 CLOSE)`
    );
  }
  if (lastSl) {
    structureLines.push(
      `SL bar ${lastSl.pivotIndex}: wick ${lastSl.wickPrice}, close ${lastSl.close} (WICK \u2260 CLOSE)`
    );
  }
  const sequenceLines = points.filter((p) => p.relationLabel).slice(-6).map((p) => `${p.type} \u2192 ${p.relationLabel} @ ${p.wickPrice}`);
  const protectedLines = [];
  if (ann) {
    protectedLines.push(`Protected High status: ${ann.importantLevels.protectedHighStatus ?? "NOT_ESTABLISHED"}`);
    protectedLines.push(`Protected Low status: ${ann.importantLevels.protectedLowStatus ?? "NOT_ESTABLISHED"}`);
    if (ann.importantLevels.protectedHighStatus === "AMBIGUOUS") {
      protectedLines.push(
        `PH candidates: ${ann.importantLevels.protectedHighCandidates.length} (no forced pick)`
      );
    }
    if (ann.importantLevels.protectedLowStatus === "AMBIGUOUS") {
      protectedLines.push(
        `PL candidates: ${ann.importantLevels.protectedLowCandidates.length} (no forced pick)`
      );
    }
  }
  const eventLines = [];
  if (ann) {
    for (const e of ann.structureEvents.recentBos.slice(-2)) {
      eventLines.push(`BOS ${e.direction} bar ${e.barIndex} @ ${e.price}`);
    }
    for (const e of ann.structureEvents.recentChoch.slice(-2)) {
      eventLines.push(`CHoCH ${e.direction} bar ${e.barIndex} @ ${e.price}`);
    }
  }
  if (!eventLines.length) {
    eventLines.push("No recent BOS/CHoCH at evaluation (descriptive only \u2014 not entry).");
  }
  const locationLines = [];
  if (overlay) {
    locationLines.push(formatHtfTrendBadgeText(overlay));
    locationLines.push(formatLtfTrendBadgeText(overlay));
  }
  if (vm.marketLocation?.ltf) {
    locationLines.push(formatLocationBadgeText(vm.marketLocation.ltf.classification));
    locationLines.push(vm.marketLocation.ltf.classificationNote);
  }
  locationLines.push(vm.marketLocation?.descriptiveNote ?? "");
  const transitionLines = [];
  if (vm.contextTransition) {
    transitionLines.push(`State: ${vm.contextTransition.state}`);
    transitionLines.push(`Category: ${vm.contextTransition.transitionCategory}`);
    transitionLines.push(
      `Previous HTF \u2192 Current HTF: ${vm.contextTransition.previousHtfTrend} \u2192 ${vm.contextTransition.currentHtfTrend}`
    );
    transitionLines.push(...vm.contextTransition.whatChanged);
    transitionLines.push(...vm.contextTransition.whyChanged);
  }
  const reviewLines = [];
  if (vm.structuralReviewContext) {
    reviewLines.push(
      vm.structuralReviewContext.reviewRequired ? "REVIEW REQUIRED (not a trade signal)" : "No review flag"
    );
    reviewLines.push(...vm.structuralReviewContext.whyReview);
  }
  const planningLines = [];
  if (vm.tradePlanningContext) {
    planningLines.push(vm.tradePlanningContext.importantNote);
    planningLines.push(vm.tradePlanningContext.disclaimer);
    planningLines.push(`Structural condition: ${vm.tradePlanningContext.structuralCondition}`);
    planningLines.push(`Planning side (semantic): ${vm.tradePlanningContext.planningSide}`);
    planningLines.push(`Invalidation reference: ${vm.tradePlanningContext.invalidationSummary}`);
    planningLines.push(...vm.tradePlanningContext.potentialReactions.slice(0, 3));
    planningLines.push(`Risk distance: ${vm.tradePlanningContext.riskDistance}`);
    planningLines.push(...vm.tradePlanningContext.riskRewardRows.slice(0, 2));
  }
  const liquidityLines = [];
  if (oneH) {
    liquidityLines.push(`BSL pools: ${oneH.bslCount} \xB7 SSL pools: ${oneH.sslCount}`);
  }
  liquidityLines.push(`BSL overlay ref: ${levelPrice(vm, "BSL")}`);
  liquidityLines.push(`SSL overlay ref: ${levelPrice(vm, "SSL")}`);
  if (ann) {
    liquidityLines.push(`BSL candidates: ${ann.importantLevels.candidateCounts.bsl}`);
    liquidityLines.push(`SSL candidates: ${ann.importantLevels.candidateCounts.ssl}`);
  }
  const fibLines = [];
  if (efi?.ltf.fibonacci.anchor) {
    const a = efi.ltf.fibonacci.anchor;
    fibLines.push(`Fib anchor bars ${a.startBarIndex}\u2192${a.endBarIndex}`);
    fibLines.push(`Retracements: ${efi.ltf.fibonacci.retracementLevels.length}`);
    fibLines.push(`Extensions: ${efi.ltf.fibonacci.extensionLevels.length}`);
    fibLines.push("Fibonacci supplements structure \u2014 does not replace it.");
  } else {
    fibLines.push("Fibonacci context not established at E.");
  }
  const elliottLines = [];
  if (efi?.ltf.elliott.counts.length) {
    for (const c of efi.ltf.elliott.counts.slice(0, 2)) {
      elliottLines.push(`${c.label}: ${c.waves.map((w) => w.label).join(", ")}`);
    }
    elliottLines.push("Supplementary educational context \u2014 possible counts only.");
  } else {
    elliottLines.push("Elliott possible counts not established at E.");
  }
  const whatWouldChangeLines = [
    ...ann?.whatIfNotesTr ?? [],
    ...ann?.timeline.whatChanged ?? [],
    ...vm.contextTransition?.whatChanged ?? [],
    resolveScenarioInterpretationPanelFromViewModel(vm)?.primary?.structuralInvalidationNote ?? ""
  ].filter(Boolean);
  const scenarioPanel = resolveScenarioInterpretationPanelFromViewModel(vm);
  const scenarioLines = buildEducationalScenarioReadingStepLines({
    panel: scenarioPanel,
    whatWouldChangeLines
  });
  if (scenarioPanel?.globalDisclaimer) {
    scenarioLines.push(scenarioPanel.globalDisclaimer);
  }
  const rawSteps = [
    { stepNumber: 1, stepId: "HTF", title: "HTF", status: "PENDING", prompt: "HTF'nin mevcut yap\u0131s\u0131 nedir?", lines: htfLines },
    { stepNumber: 2, stepId: "LTF", title: "LTF", status: "PENDING", prompt: "LTF, HTF yap\u0131s\u0131n\u0131 destekliyor mu?", lines: ltfLines },
    { stepNumber: 3, stepId: "ALIGNMENT", title: "HTF/LTF alignment", status: "PENDING", prompt: "HTF ve LTF uyumu nedir?", lines: alignmentLines },
    { stepNumber: 4, stepId: "STRUCTURE", title: "Structure Points", status: "PENDING", prompt: "Son SH/SL pivotlar\u0131 nerede?", lines: structureLines },
    { stepNumber: 5, stepId: "SEQUENCE", title: "HH / HL / LH / LL", status: "PENDING", prompt: "Son yap\u0131sal sequence nedir?", lines: sequenceLines },
    { stepNumber: 6, stepId: "PROTECTED", title: "Protected High/Low", status: "PENDING", prompt: "Protected seviyeler nedir?", lines: protectedLines },
    { stepNumber: 7, stepId: "BOS_CHOCH", title: "BOS / CHoCH", status: "PENDING", prompt: "Son structural events neler?", lines: eventLines },
    { stepNumber: 8, stepId: "LOCATION", title: "Market Location", status: "PENDING", prompt: "Fiyat yap\u0131n\u0131n neresinde?", lines: locationLines.filter(Boolean) },
    {
      stepNumber: 9,
      stepId: "SCENARIO",
      title: "Primary / Alternative",
      status: "PENDING",
      prompt: "Ana yap\u0131sal yorum nedir? Alternatif hangi ko\u015Fulda devreye girer? Mevcut yorum neyi de\u011Fi\u015Ftirir?",
      lines: scenarioLines.filter(Boolean)
    },
    { stepNumber: 10, stepId: "TRANSITION", title: "Context Transition", status: "PENDING", prompt: "Previous \u2192 current ne de\u011Fi\u015Fti?", lines: transitionLines },
    { stepNumber: 11, stepId: "REVIEW", title: "Structural Review", status: "PENDING", prompt: "Review gerekli mi, neden?", lines: reviewLines },
    { stepNumber: 12, stepId: "PLANNING", title: "Planning Context", status: "PENDING", prompt: "E\u011Fitimsel planning references?", lines: planningLines },
    { stepNumber: 13, stepId: "LIQUIDITY", title: "Liquidity", status: "PENDING", prompt: "Hangi liquidity reference'lar\u0131 var?", lines: liquidityLines },
    { stepNumber: 14, stepId: "FIB", title: "Fibonacci", status: "PENDING", prompt: "Fib anchor ve seviyeler?", lines: fibLines },
    { stepNumber: 15, stepId: "ELLIOTT", title: "Elliott", status: "PENDING", prompt: "Olas\u0131 wave say\u0131m\u0131?", lines: elliottLines },
    { stepNumber: 16, stepId: "WHAT_IF", title: "What Would Change?", status: "PENDING", prompt: "Bu yorumu de\u011Fi\u015Ftirecek ne olur?", lines: whatWouldChangeLines.slice(0, 8) }
  ];
  const steps = assignStepStatuses(rawSteps);
  const current = steps.find((s) => s.status === "CURRENT") ?? steps[steps.length - 1];
  const next = steps.find((s) => s.status === "PENDING");
  const checklist = [
    { id: "htf", label: "HTF understood", understood: stepComplete(htfLines) },
    { id: "ltf", label: "LTF understood", understood: stepComplete(ltfLines) },
    { id: "alignment", label: "Alignment understood", understood: stepComplete(alignmentLines) },
    { id: "structure", label: "Structure understood", understood: stepComplete(structureLines) },
    { id: "protected", label: "Protected levels understood", understood: stepComplete(protectedLines) },
    { id: "bos", label: "BOS/CHoCH understood", understood: stepComplete(eventLines) },
    { id: "location", label: "Location understood", understood: stepComplete(locationLines.filter(Boolean)) },
    { id: "scenario", label: "Scenario understood", understood: stepComplete(scenarioLines.filter(Boolean)) },
    { id: "transition", label: "Transition understood", understood: stepComplete(transitionLines) },
    { id: "review", label: "Review understood", understood: stepComplete(reviewLines) }
  ];
  return {
    schemaVersion: "1.0",
    title: "EDUCATIONAL MARKET STRUCTURE READING",
    disclaimer: EDUCATIONAL_READING_DISCLAIMER,
    currentStepNumber: current.stepNumber,
    nextStepNumber: next?.stepNumber ?? null,
    steps,
    checklist,
    whatWouldChangeLines
  };
}
function renderEducationalReadingWorkflowPanelHtml(model) {
  if (!model) {
    return "";
  }
  const parts = [
    `<div class="edu-struct-panel edu-reading-workflow" data-msl="edu-reading-workflow">`,
    `<div class="edu-struct-title">${escapeHtml5(model.title)}</div>`,
    `<div class="edu-ann-line">${escapeHtml5(model.disclaimer)}</div>`,
    renderEducationalReadingUxGuideHtml(model),
    `<div class="edu-struct-title">Progress</div>`
  ];
  for (const s of model.steps) {
    const mark = s.status === "COMPLETE" ? "\u2713" : s.status === "CURRENT" ? "\u2192" : "\xB7";
    parts.push(
      `<div class="edu-ann-line">${s.stepNumber}. ${escapeHtml5(s.title)} ${mark}</div>`
    );
  }
  const cur = model.steps.find((s) => s.stepNumber === model.currentStepNumber);
  if (cur) {
    parts.push(`<div class="edu-struct-title">CURRENT: ${escapeHtml5(cur.title.toUpperCase())}</div>`);
    parts.push(`<div class="edu-ann-line">${escapeHtml5(cur.prompt)}</div>`);
    for (const line of cur.lines) {
      parts.push(`<div class="edu-ann-line">${escapeHtml5(line)}</div>`);
    }
  }
  if (model.nextStepNumber != null) {
    const next = model.steps.find((s) => s.stepNumber === model.nextStepNumber);
    if (next) {
      parts.push(`<div class="edu-ann-line">Next step: ${escapeHtml5(next.title)}</div>`);
    }
  }
  parts.push(`<div class="edu-struct-title">MARKET STRUCTURE CHECKLIST</div>`);
  parts.push(`<ul class="edu-what-if">`);
  for (const c of model.checklist) {
    parts.push(`<li>${c.understood ? "\u2713" : "\u25CB"} ${escapeHtml5(c.label)}</li>`);
  }
  parts.push(`</ul>`);
  if (model.whatWouldChangeLines.length) {
    parts.push(`<div class="edu-struct-title">BU YAPIYI YORUMLARKEN NE DE\u011E\u0130\u015EEB\u0130L\u0130R?</div>`);
    parts.push(`<ul class="edu-what-if">`);
    for (const line of model.whatWouldChangeLines.slice(0, 6)) {
      parts.push(`<li>${escapeHtml5(line)}</li>`);
    }
    parts.push(`</ul>`);
  }
  parts.push(`</div>`);
  return parts.join("");
}

// src/browser/market-structure-ui-educational-readiness-audit.ts
var DAILY_PRESET = {
  structure: true,
  educationalReading: false,
  elliottFibonacci: false,
  advancedResearch: false
};
var WORKFLOW_LINKS = [
  { stepNumber: 1, stepId: "HTF", checklistIds: ["htf_structure", "htf_trend", "htf_high", "htf_low"] },
  { stepNumber: 2, stepId: "LTF", checklistIds: ["ltf_structure", "ltf_trend"] },
  { stepNumber: 4, stepId: "STRUCTURE", checklistIds: ["latest_sh", "latest_sl"] },
  { stepNumber: 5, stepId: "SEQUENCE", checklistIds: ["sequence"] },
  { stepNumber: 6, stepId: "PROTECTED", checklistIds: ["protected"] },
  { stepNumber: 7, stepId: "BOS_CHOCH", checklistIds: ["bos_choch"] },
  { stepNumber: 8, stepId: "LOCATION", checklistIds: ["location"] },
  { stepNumber: 9, stepId: "SCENARIO", checklistIds: ["primary", "alternative", "what_would_change"] },
  { stepNumber: 3, stepId: "ALIGNMENT", checklistIds: ["htf_ltf_relationship"] },
  { stepNumber: 11, stepId: "REVIEW", checklistIds: ["unresolved_review"] },
  { stepNumber: 13, stepId: "LIQUIDITY", checklistIds: ["liquidity"] },
  { stepNumber: 16, stepId: "WHAT_IF", checklistIds: ["what_would_change"] }
];
function overlayKinds(vm, chartTf) {
  const policy = resolveStructureChartPresentationPolicy({
    masterModes: DAILY_PRESET,
    chartTimeframeId: chartTf
  });
  const overlayVis = { overlayEnabled: true, majorStructureLevels: true };
  const { visible } = filterOverlayLevelsForStructurePresentation(
    augmentSwingLevelsForChartDisplay(
      filterOverlayLevelsForChart(vm.educationalStructuralLevelOverlay, overlayVis),
      vm.educationalStructuralChartAnnotation,
      overlayVis,
      chartTf,
      { overlay: vm.educationalStructuralLevelOverlay }
    ),
    policy
  );
  return new Set(visible.map((l) => l.kind));
}
function buildChecklist(vm, wf, chartTf) {
  const overlay = vm.educationalStructuralLevelOverlay;
  const ann = vm.educationalStructuralChartAnnotation;
  const kinds = overlayKinds(vm, chartTf);
  const htfBadge = overlay ? formatHtfTrendBadgeText(overlay) : "";
  const ltfBadge = overlay ? formatLtfTrendBadgeText(overlay) : "";
  const align = vm.mtfSummary?.structureAlignment ?? vm.structureDecisionContext?.structureAlignment ?? "UNRESOLVED";
  const annPh = ann?.importantLevels.protectedHighStatus;
  const annPl = ann?.importantLevels.protectedLowStatus;
  const protectedUnresolved = annPh === "AMBIGUOUS" || annPl === "AMBIGUOUS" || annPh === "UNRESOLVED" || annPl === "UNRESOLVED";
  const clarity = buildEducationalScenarioClarityModel({
    panel: resolveScenarioInterpretationPanelFromViewModel(vm),
    whatWouldChangeLines: wf.whatWouldChangeLines
  });
  const step = (id) => wf.steps.find((s) => s.stepId === id);
  const item = (id, section, label9, availability, evidence, workflowStepId) => ({
    id,
    section,
    label: label9,
    availability,
    reviewReady: availability === "ANSWERABLE" || availability === "UNRESOLVED",
    evidence,
    workflowStepId
  });
  return [
    item("htf_structure", "HTF", "4H structure understood", vm.timeframeCards.fourH ? "ANSWERABLE" : "NOT_AVAILABLE", htfBadge, "HTF"),
    item("htf_trend", "HTF", "4H trend identified", htfBadge.startsWith("HTF") ? "ANSWERABLE" : "NOT_AVAILABLE", htfBadge, "HTF"),
    item("htf_high", "HTF", "HTF HIGH identified", kinds.has("HTF_HIGH") ? "ANSWERABLE" : "NOT_AVAILABLE", kinds.has("HTF_HIGH") ? "overlay HTF_HIGH" : "NOT AVAILABLE \u2014 read-model does not provide HTF HIGH on chart overlay", "HTF"),
    item("htf_low", "HTF", "HTF LOW identified", kinds.has("HTF_LOW") ? "ANSWERABLE" : "NOT_AVAILABLE", kinds.has("HTF_LOW") ? "overlay HTF_LOW" : "NOT AVAILABLE \u2014 read-model does not provide HTF LOW on chart overlay", "HTF"),
    item("ltf_structure", "LTF", "1H structure understood", vm.timeframeCards.oneH ? "ANSWERABLE" : "NOT_AVAILABLE", ltfBadge, "LTF"),
    item("latest_sh", "LTF", "Latest SH identified", ann?.importantLevels.confirmedSH ? "ANSWERABLE" : "NOT_AVAILABLE", `SH bar ${ann?.importantLevels.confirmedSH?.barIndex ?? "\u2014"}`, "STRUCTURE"),
    item("latest_sl", "LTF", "Latest SL identified", ann?.importantLevels.confirmedSL ? "ANSWERABLE" : "NOT_AVAILABLE", `SL bar ${ann?.importantLevels.confirmedSL?.barIndex ?? "\u2014"}`, "STRUCTURE"),
    item("sequence", "LTF", "HH/HL/LH/LL sequence understood", (step("SEQUENCE")?.lines.length ?? 0) > 0 ? "ANSWERABLE" : "NOT_AVAILABLE", `sequence lines=${step("SEQUENCE")?.lines.length ?? 0}`, "SEQUENCE"),
    item("protected", "STRUCTURE", "Protected High/Low reviewed", protectedUnresolved ? "UNRESOLVED" : ann ? "ANSWERABLE" : "NOT_AVAILABLE", `PH=${annPh ?? "\u2014"} PL=${annPl ?? "\u2014"}`, "PROTECTED"),
    item("bos_choch", "STRUCTURE", "BOS/CHoCH reviewed", (step("BOS_CHOCH")?.lines.length ?? 0) > 0 ? "ANSWERABLE" : "NOT_AVAILABLE", step("BOS_CHOCH")?.lines[0] ?? "\u2014", "BOS_CHOCH"),
    item("liquidity", "STRUCTURE", "Liquidity context reviewed", (step("LIQUIDITY")?.lines.length ?? 0) > 0 ? "ANSWERABLE" : "NOT_AVAILABLE", `liquidity lines=${step("LIQUIDITY")?.lines.length ?? 0}`, "LIQUIDITY"),
    item(
      "location",
      "STRUCTURE",
      "Location reviewed",
      vm.marketLocation?.ltf ? "ANSWERABLE" : "NOT_AVAILABLE",
      vm.marketLocation?.ltf ? formatLocationBadgeText(vm.marketLocation.ltf.classification) : "NOT AVAILABLE",
      "LOCATION"
    ),
    item("primary", "SCENARIO", "Primary reviewed", clarity.primaryStatus === "AVAILABLE" ? "ANSWERABLE" : "NOT_AVAILABLE", clarity.primaryTypeLabel ?? "NOT AVAILABLE \u2014 read-model has no primary scenario", "SCENARIO"),
    item("alternative", "SCENARIO", "Alternative reviewed", clarity.alternativeStatus === "AVAILABLE" ? "ANSWERABLE" : clarity.alternativeStatus === "NOT_AVAILABLE" ? "ANSWERABLE" : "UNRESOLVED", clarity.alternativeStatus === "NOT_AVAILABLE" ? "NOT ESTABLISHED \u2014 read-model has no alternative scenario" : clarity.alternativeTypeLabel ?? "\u2014", "SCENARIO"),
    item("what_would_change", "SCENARIO", "What would change reviewed", wf.whatWouldChangeLines.length > 0 ? "ANSWERABLE" : "NOT_AVAILABLE", `lines=${wf.whatWouldChangeLines.length}`, "WHAT_IF"),
    item("htf_ltf_relationship", "FINAL", "HTF/LTF relationship understood", align !== "UNRESOLVED" ? "ANSWERABLE" : "UNRESOLVED", `RELATIONSHIP \xB7 ${align}`, "ALIGNMENT"),
    item("unresolved_review", "FINAL", "Unresolved items reviewed", vm.unresolved.length ? "UNRESOLVED" : "ANSWERABLE", vm.unresolved.length ? `${vm.unresolved.length} unresolved row(s)` : "none", "REVIEW")
  ];
}
function buildContradictions(vm) {
  const out = [];
  const panel = vm.tradeDecisionReadinessContext;
  if (panel?.warnings.length) {
    for (const w of panel.warnings) {
      out.push({
        code: w.slice(0, 32),
        severity: w.includes("CONFLICT") ? "WARNING" : "UNRESOLVED",
        message: w
      });
    }
  }
  const align = vm.mtfSummary?.structureAlignment ?? "UNRESOLVED";
  if (align === "MISALIGNED" || align === "CONFLICTING" || align === "DIVERGENT") {
    out.push({
      code: "HTF_LTF_ALIGNMENT",
      severity: "WARNING",
      message: `HTF/LTF structure alignment: ${align} (descriptive \u2014 not a trade signal)`
    });
  }
  const ann = vm.educationalStructuralChartAnnotation;
  if (ann?.importantLevels.protectedHighStatus === "AMBIGUOUS") {
    out.push({
      code: "PROTECTED_HIGH_AMBIGUOUS",
      severity: "UNRESOLVED",
      message: "Protected High AMBIGUOUS \u2014 no single candidate forced"
    });
  }
  if (ann?.importantLevels.protectedLowStatus === "AMBIGUOUS") {
    out.push({
      code: "PROTECTED_LOW_AMBIGUOUS",
      severity: "UNRESOLVED",
      message: "Protected Low AMBIGUOUS \u2014 no single candidate forced"
    });
  }
  return out;
}
function outcomeFromChecklist(checklist, contradictions) {
  const blockers = checklist.filter(
    (c) => c.availability === "NOT_AVAILABLE" && ["htf_high", "htf_low", "latest_sh", "latest_sl", "ltf_structure", "htf_structure"].includes(c.id)
  );
  if (blockers.length > 0) {
    return "STRUCTURE REVIEW INCOMPLETE";
  }
  if (contradictions.some((c) => c.severity === "WARNING")) {
    return "STRUCTURE REVIEW INCOMPLETE";
  }
  const required = checklist.filter((c) => c.section !== "FINAL" || c.id === "htf_ltf_relationship");
  const ready = required.every((c) => c.reviewReady);
  return ready ? "STRUCTURE REVIEW COMPLETE" : "STRUCTURE REVIEW INCOMPLETE";
}
function buildGuidedQuestions(vm, wf, chartTf) {
  const overlay = vm.educationalStructuralLevelOverlay;
  const htfBadge = overlay ? formatHtfTrendBadgeText(overlay) : "";
  const ltfBadge = overlay ? formatLtfTrendBadgeText(overlay) : "";
  const kinds = overlayKinds(vm, chartTf);
  const clarity = buildEducationalScenarioClarityModel({
    panel: resolveScenarioInterpretationPanelFromViewModel(vm),
    whatWouldChangeLines: wf.whatWouldChangeLines
  });
  const ann = vm.educationalStructuralChartAnnotation;
  const q = (id, prompt, availability, answerSummary) => ({ questionId: id, prompt, availability, answerSummary });
  return [
    q("1", "4H structure ne?", vm.timeframeCards.fourH ? "ANSWERABLE" : "NOT_AVAILABLE", htfBadge),
    q("2", "4H trend ne?", htfBadge.startsWith("HTF") ? "ANSWERABLE" : "NOT_AVAILABLE", htfBadge),
    q("3", "Fiyat HTF yap\u0131n\u0131n neresinde?", vm.marketLocation ? "ANSWERABLE" : "NOT_AVAILABLE", vm.marketLocation?.ltf?.classificationNote ?? "\u2014"),
    q("4", "1H structure ne?", vm.timeframeCards.oneH ? "ANSWERABLE" : "NOT_AVAILABLE", ltfBadge),
    q("5", "Son SH nerede?", ann?.importantLevels.confirmedSH ? "ANSWERABLE" : "NOT_AVAILABLE", `bar ${ann?.importantLevels.confirmedSH?.barIndex ?? "\u2014"}`),
    q("6", "Son SL nerede?", ann?.importantLevels.confirmedSL ? "ANSWERABLE" : "NOT_AVAILABLE", `bar ${ann?.importantLevels.confirmedSL?.barIndex ?? "\u2014"}`),
    q("7", "HH/HL mi, LH/LL mi?", (wf.steps.find((s) => s.stepId === "SEQUENCE")?.lines.length ?? 0) > 0 ? "ANSWERABLE" : "NOT_AVAILABLE", wf.steps.find((s) => s.stepId === "SEQUENCE")?.lines.slice(-1)[0] ?? "\u2014"),
    q("8", "Protected High/Low nedir?", ann ? "ANSWERABLE" : "NOT_AVAILABLE", `PH ${ann?.importantLevels.protectedHighStatus ?? "\u2014"} PL ${ann?.importantLevels.protectedLowStatus ?? "\u2014"}`),
    q("9", "Son BOS/CHoCH nedir?", "ANSWERABLE", wf.steps.find((s) => s.stepId === "BOS_CHOCH")?.lines[0] ?? "\u2014"),
    q(
      "10",
      "Location nedir?",
      vm.marketLocation?.ltf ? "ANSWERABLE" : "NOT_AVAILABLE",
      vm.marketLocation?.ltf ? formatLocationBadgeText(vm.marketLocation.ltf.classification) : "NOT AVAILABLE"
    ),
    q("11", "Primary nedir?", clarity.primaryStatus === "AVAILABLE" ? "ANSWERABLE" : "NOT_AVAILABLE", clarity.primaryTypeLabel ?? "NOT AVAILABLE"),
    q("12", "Alternative var m\u0131?", "ANSWERABLE", clarity.alternativeTypeLabel ?? "NOT ESTABLISHED \u2014 read-model has no alternative scenario"),
    q("13", "Ne olursa mevcut yorum de\u011Fi\u015Fir?", wf.whatWouldChangeLines.length ? "ANSWERABLE" : "NOT_AVAILABLE", wf.whatWouldChangeLines[0] ?? "\u2014"),
    q("D_major", "Ana destek/diren\xE7", kinds.has("MAJOR_SUPPORT") || kinds.has("MAJOR_RESISTANCE") ? "ANSWERABLE" : "NOT_AVAILABLE", [...kinds].filter((k) => k.startsWith("MAJOR")).join(", ") || "NOT AVAILABLE \u2014 read-model does not provide MAJOR_SUPPORT")
  ];
}
function buildEducationalReadinessAuditFromViewModel(input) {
  const wf = buildEducationalReadingWorkflowModel({
    viewModel: input.vm,
    education: input.education
  });
  if (!wf) {
    return { checklist: [], outcome: "STRUCTURE REVIEW INCOMPLETE", guidedQuestions: [], html: "" };
  }
  const chartTf = input.chartTimeframeId ?? "1H";
  const checklist = buildChecklist(input.vm, wf, chartTf);
  const contradictions = buildContradictions(input.vm);
  const outcome = outcomeFromChecklist(checklist, contradictions);
  const guidedQuestions = buildGuidedQuestions(input.vm, wf, chartTf);
  return {
    checklist,
    outcome,
    guidedQuestions,
    html: renderEducationalStructureReviewPanelHtml({
      outcome,
      checklist,
      guidedQuestions,
      contradictions,
      htfLtfRelationship: input.vm.mtfSummary?.structureAlignment ?? input.vm.structureDecisionContext?.structureAlignment ?? "UNRESOLVED",
      workflow: wf
    })
  };
}
function escapeHtml6(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function renderEducationalStructureReviewPanelHtml(input) {
  const parts = [
    `<div class="edu-struct-panel edu-structure-review" data-msl="edu-structure-review">`,
    `<div class="edu-struct-title">EDUCATIONAL STRUCTURE REVIEW</div>`,
    `<div class="edu-ann-line">Pre-trade analysis checklist only \u2014 not a trading signal or entry/exit instruction.</div>`,
    `<div class="edu-struct-title">${escapeHtml6(input.outcome)}</div>`,
    `<div class="edu-ann-line">HTF \u2192 LTF \xB7 RELATIONSHIP \xB7 ${escapeHtml6(input.htfLtfRelationship)}</div>`,
    `<div class="edu-struct-title">Checklist</div>`,
    `<ul class="edu-what-if">`
  ];
  for (const c of input.checklist) {
    const mark = c.reviewReady ? "\u25CB" : "\u2014";
    parts.push(
      `<li>${mark} ${escapeHtml6(c.label)} \xB7 ${escapeHtml6(c.availability)} \xB7 ${escapeHtml6(c.evidence.slice(0, 120))}</li>`
    );
  }
  parts.push(`</ul>`);
  parts.push(`<div class="edu-struct-title">Reading workflow link</div><ul class="edu-what-if">`);
  for (const link of WORKFLOW_LINKS) {
    const st = input.workflow.steps.find((s) => s.stepId === link.stepId);
    const status = st?.status ?? "PENDING";
    parts.push(`<li>${link.stepNumber}. ${escapeHtml6(link.stepId)} (${status})</li>`);
  }
  parts.push(`</ul>`);
  if (input.contradictions.length) {
    parts.push(`<div class="edu-struct-title">Warnings / Unresolved</div><ul class="edu-what-if">`);
    for (const c of input.contradictions) {
      parts.push(`<li>${escapeHtml6(c.severity)}: ${escapeHtml6(c.message)}</li>`);
    }
    parts.push(`</ul>`);
  }
  parts.push(`<div class="edu-struct-title">Guided questions</div><ul class="edu-what-if">`);
  for (const g of input.guidedQuestions.slice(0, 13)) {
    parts.push(
      `<li>${escapeHtml6(g.questionId)}. ${escapeHtml6(g.prompt)} \xB7 ${escapeHtml6(g.availability)} \xB7 ${escapeHtml6(g.answerSummary.slice(0, 100))}</li>`
    );
  }
  parts.push(`</ul></div>`);
  return parts.join("");
}

// src/browser/market-structure-ui-final-reading-flow-types.ts
var MSL55_FINAL_READING_FLOW_SCHEMA = "MSL-55_FINAL_READING_FLOW_V1";
var FINAL_READING_FLOW_STEP_COUNT = 14;

// src/browser/market-structure-ui-final-reading-flow.ts
var FINAL_READING_FLOW_TOGGLE_ID = "msl-ui-mode-final-reading";
var FINAL_READING_FLOW_DISCLAIMER = "Final educational market structure reading only \u2014 not a trading signal, entry, exit, or position recommendation.";
var uiState = { currentStepNumber: 1, showAllSteps: false };
function setFinalReadingFlowUiState(partial) {
  uiState = {
    currentStepNumber: Math.min(
      FINAL_READING_FLOW_STEP_COUNT,
      Math.max(1, partial.currentStepNumber ?? uiState.currentStepNumber)
    ),
    showAllSteps: partial.showAllSteps ?? uiState.showAllSteps
  };
}
function navigateFinalReadingFlow(delta) {
  setFinalReadingFlowUiState({ currentStepNumber: uiState.currentStepNumber + delta });
}
function readFinalReadingFlowFromDom() {
  if (typeof document === "undefined") {
    return false;
  }
  return document.getElementById(FINAL_READING_FLOW_TOGGLE_ID)?.checked === true;
}
function escapeHtml7(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function levelPrice2(vm, kind) {
  const l = vm.educationalStructuralLevelOverlay?.levels.find((x) => x.kind === kind);
  return l?.price != null ? String(l.price) : "\u2014";
}
function availFromLines(lines) {
  if (!lines.length || lines.every((l) => l === "\u2014" || !l.trim())) {
    return "NOT_AVAILABLE";
  }
  if (lines.some((l) => /UNRESOLVED|AMBIGUOUS|NOT ESTABLISHED/i.test(l))) {
    return lines.some((l) => l.length > 20 && !/NOT ESTABLISHED/i.test(l)) ? "UNRESOLVED" : "NOT ESTABLISHED";
  }
  return "ANSWERABLE";
}
function whatIfStepAvailability(lines) {
  if (!lines.length || lines.every((l) => !l.trim() || l === "\u2014") || lines.length === 1 && lines[0].includes("NOT ESTABLISHED \u2014 no what-would-change")) {
    return "NOT ESTABLISHED";
  }
  return "ANSWERABLE";
}
function sequenceLinesFromMarkers(markers) {
  const kinds = representativeSequenceKinds(markers);
  if (!kinds.length) {
    return ["NOT AVAILABLE \u2014 no structure sequence markers in current projection."];
  }
  const visual = kinds.join("\n\u2193\n");
  return [`RECENT STRUCTURE SEQUENCE`, visual, `Sequence labels from chart projection (MSL-54 focus).`];
}
function buildFinalReadingFlowModel(input) {
  if (input.vm.loadStatus !== "ready") {
    return null;
  }
  const ui = input.ui ? {
    currentStepNumber: input.ui.currentStepNumber ?? 1,
    showAllSteps: input.ui.showAllSteps ?? false
  } : { ...uiState, ...input.ui };
  if (input.ui == null) {
    setFinalReadingFlowUiState(ui);
  }
  const vm = input.vm;
  const ann = vm.educationalStructuralChartAnnotation;
  const overlay = vm.educationalStructuralLevelOverlay;
  const efi = vm.educationalElliottFibonacciContext;
  const points = input.education?.structurePoints ?? [];
  const scenarioPanel = resolveScenarioInterpretationPanelFromViewModel(vm);
  const whatWouldChangeLines = [
    ...ann?.whatIfNotesTr ?? [],
    ...ann?.timeline.whatChanged ?? [],
    ...vm.contextTransition?.whatChanged ?? [],
    scenarioPanel?.primary?.structuralInvalidationNote ?? ""
  ].filter(Boolean);
  const htfStructure = [
    "HTF 4H",
    overlay ? formatHtfTrendBadgeText(overlay) : "HTF trend: NOT AVAILABLE",
    `HTF HIGH: ${levelPrice2(vm, "HTF_HIGH")}`,
    `HTF LOW: ${levelPrice2(vm, "HTF_LOW")}`,
    "These levels are educational structural references \u2014 not trade targets."
  ];
  const htfLocation = [];
  if (vm.marketLocation?.htf) {
    htfLocation.push(formatLocationBadgeText(vm.marketLocation.htf.classification));
    htfLocation.push(vm.marketLocation.htf.classificationNote);
  } else {
    htfLocation.push("LOCATION \xB7 NOT AVAILABLE at evaluation");
  }
  const ltfStructure = [
    "LTF 1H",
    overlay ? formatLtfTrendBadgeText(overlay) : "LTF trend: NOT AVAILABLE",
    `SH ref: ${levelPrice2(vm, "SH")} \xB7 SL ref: ${levelPrice2(vm, "SL")}`
  ];
  const shSl = [];
  const lastSh = points.filter((p) => p.type === "SH").slice(-1)[0];
  const lastSl = points.filter((p) => p.type === "SL").slice(-1)[0];
  if (lastSh) {
    shSl.push(
      `LAST SH \xB7 bar ${lastSh.pivotIndex} \xB7 ${lastSh.timeUtc} \xB7 wick ${lastSh.wickPrice}`
    );
  } else {
    shSl.push("LAST SH \xB7 NOT AVAILABLE");
  }
  if (lastSl) {
    shSl.push(
      `LAST SL \xB7 bar ${lastSl.pivotIndex} \xB7 ${lastSl.timeUtc} \xB7 wick ${lastSl.wickPrice}`
    );
  } else {
    shSl.push("LAST SL \xB7 NOT AVAILABLE");
  }
  const sequence = input.structureMarkers && input.structureMarkers.length ? sequenceLinesFromMarkers(input.structureMarkers) : points.filter((p) => p.relationLabel).slice(-6).map((p) => `${p.type} \u2192 ${p.relationLabel} @ ${p.wickPrice}`);
  const protectedLines = [];
  if (ann) {
    protectedLines.push(`Protected High: ${ann.importantLevels.protectedHighStatus ?? "NOT_ESTABLISHED"}`);
    protectedLines.push(`Protected Low: ${ann.importantLevels.protectedLowStatus ?? "NOT_ESTABLISHED"}`);
    if (ann.importantLevels.protectedHighStatus === "AMBIGUOUS") {
      protectedLines.push(
        `AMBIGUOUS \u2014 ${ann.importantLevels.protectedHighCandidates.length} Protected High candidate(s); no forced pick.`
      );
    }
    if (ann.importantLevels.protectedLowStatus === "AMBIGUOUS") {
      protectedLines.push(
        `AMBIGUOUS \u2014 ${ann.importantLevels.protectedLowCandidates.length} Protected Low candidate(s); no forced pick.`
      );
    }
  } else {
    protectedLines.push("NOT AVAILABLE \u2014 annotation read-model missing.");
  }
  const eventLines = [];
  if (ann) {
    const bos = ann.structureEvents.recentBos.slice(-1)[0];
    const choch = ann.structureEvents.recentChoch.slice(-1)[0];
    if (bos) {
      eventLines.push(`LAST BOS \xB7 ${bos.direction} \xB7 bar ${bos.barIndex} \xB7 ${bos.price}`);
    }
    if (choch) {
      eventLines.push(`LAST CHoCH \xB7 ${choch.direction} \xB7 bar ${choch.barIndex} \xB7 ${choch.price}`);
    }
  }
  if (!eventLines.length) {
    eventLines.push("NO RECENT BOS / CHoCH AVAILABLE (descriptive only).");
  }
  const locationLines = [];
  if (vm.marketLocation?.ltf) {
    locationLines.push(formatLocationBadgeText(vm.marketLocation.ltf.classification));
    locationLines.push(vm.marketLocation.ltf.classificationNote);
    locationLines.push(`Evaluation price: ${vm.evaluationPrice ?? "\u2014"}`);
  } else {
    locationLines.push("LOCATION \xB7 NOT AVAILABLE");
  }
  const scenarioLines = buildEducationalScenarioReadingStepLines({
    panel: scenarioPanel,
    whatWouldChangeLines
  });
  const clarity = buildEducationalScenarioClarityModel({
    panel: scenarioPanel,
    whatWouldChangeLines
  });
  const fibLines = [];
  const fibSection = efi?.ltf.fibonacci;
  if (fibSection?.fibonacciEstablished && fibSection.anchor) {
    fibLines.push(...renderFibonacciAnchorPanelBlock(fibSection, input.candles ?? []).replace(/<[^>]+>/g, "\n").split("\n").map((l) => l.trim()).filter(Boolean));
    fibLines.push(`Status: ${fibSection.anchor.status ?? "ESTABLISHED"}`);
  } else {
    fibLines.push("FIBONACCI \xB7 NOT ESTABLISHED");
  }
  const elliottDetail = efi ? renderEducationalElliottDetailPanelHtml({
    ctx: efi,
    candles: input.candles ?? [],
    visibility: {
      enabled: true,
      fibonacci: false,
      elliott: true,
      elliottLabels: true,
      fibonacciLevels: false,
      anchor: false,
      educationalNotes: false
    }
  }).replace(/<[^>]+>/g, "\n").split("\n").map((l) => l.trim()).filter((l) => l.length > 0).slice(0, 24) : ["ELLIOTT \xB7 NOT AVAILABLE"];
  elliottDetail.unshift("ELLIOTT \u2014 EDUCATIONAL (POSSIBLE counts only)");
  if (efi?.htf?.elliott.counts.length === 0) {
    elliottDetail.push("4H ELLIOTT \xB7 NOT AVAILABLE");
  }
  const transitionLines = [];
  if (vm.contextTransition) {
    transitionLines.push(
      `PREVIOUS HTF \u2192 CURRENT HTF: ${vm.contextTransition.previousHtfTrend} \u2192 ${vm.contextTransition.currentHtfTrend}`
    );
    transitionLines.push(`Transition: ${vm.contextTransition.transitionCategory}`);
    transitionLines.push(...vm.contextTransition.whatChanged.slice(0, 4));
  } else {
    transitionLines.push("NO CONFIRMED TRANSITION in read-model.");
  }
  const whatIfLines = whatWouldChangeLines.length ? whatWouldChangeLines.slice(0, 8) : ["NOT ESTABLISHED \u2014 no what-would-change notes at evaluation."];
  const review = buildEducationalReadinessAuditFromViewModel({
    vm,
    education: input.education,
    chartTimeframeId: input.chartTimeframeId
  });
  const reviewLines = [
    review.outcome,
    ...review.checklist.map(
      (c) => `${c.label} \xB7 ${c.availability}${c.reviewReady ? "" : " \xB7 needs review"}`
    ),
    "Educational market structure reading complete \u2014 not a trade decision."
  ];
  const rawSteps = [
    { stepNumber: 1, stepId: "HTF_STRUCTURE", title: "4H \u2014 HTF Structure", availability: availFromLines(htfStructure), lines: htfStructure },
    { stepNumber: 2, stepId: "HTF_LOCATION", title: "4H \u2014 HTF Location", availability: availFromLines(htfLocation), lines: htfLocation },
    { stepNumber: 3, stepId: "LTF_STRUCTURE", title: "1H \u2014 LTF Structure", availability: availFromLines(ltfStructure), lines: ltfStructure },
    { stepNumber: 4, stepId: "SH_SL", title: "SH / SL", availability: availFromLines(shSl), lines: shSl },
    { stepNumber: 5, stepId: "SEQUENCE", title: "HH / HL / LH / LL Sequence", availability: availFromLines(sequence), lines: sequence },
    { stepNumber: 6, stepId: "PROTECTED", title: "Protected High / Low", availability: availFromLines(protectedLines), lines: protectedLines },
    { stepNumber: 7, stepId: "BOS_CHOCH", title: "BOS / CHoCH", availability: availFromLines(eventLines), lines: eventLines },
    { stepNumber: 8, stepId: "LOCATION", title: "Market Location (LTF)", availability: availFromLines(locationLines), lines: locationLines },
    {
      stepNumber: 9,
      stepId: "SCENARIO",
      title: "Primary / Alternative",
      availability: clarity.primaryStatus === "AVAILABLE" ? "ANSWERABLE" : clarity.primaryStatus === "NOT_AVAILABLE" ? "NOT ESTABLISHED" : "NOT AVAILABLE",
      lines: scenarioLines
    },
    {
      stepNumber: 10,
      stepId: "FIBONACCI",
      title: "Fibonacci",
      availability: fibSection?.fibonacciEstablished ? "ANSWERABLE" : "NOT ESTABLISHED",
      lines: fibLines,
      hint: "Fibonacci chart levels: enable ELLIOTT / FIBONACCI master (1H shows core ratios per MSL-53)."
    },
    {
      stepNumber: 11,
      stepId: "ELLIOTT",
      title: "Elliott (panel)",
      availability: efi?.ltf.elliott.counts.length ? "ANSWERABLE" : "NOT AVAILABLE",
      lines: elliottDetail,
      hint: "Elliott is panel-only \u2014 canvas lines stay off (MSL-47)."
    },
    { stepNumber: 12, stepId: "TRANSITION", title: "Structure Transition", availability: availFromLines(transitionLines), lines: transitionLines },
    {
      stepNumber: 13,
      stepId: "WHAT_IF",
      title: "What Would Change?",
      availability: whatIfStepAvailability(whatIfLines),
      lines: whatIfLines
    },
    { stepNumber: 14, stepId: "REVIEW", title: "Final Structure Review", availability: "ANSWERABLE", lines: reviewLines }
  ];
  const nextRecommended = rawSteps.find((s) => s.stepNumber > ui.currentStepNumber && s.availability !== "NOT AVAILABLE")?.stepNumber ?? null;
  return {
    schemaVersion: MSL55_FINAL_READING_FLOW_SCHEMA,
    symbol: vm.symbol,
    chartTimeframeId: input.chartTimeframeId,
    disclaimer: FINAL_READING_FLOW_DISCLAIMER,
    currentStepNumber: ui.currentStepNumber,
    showAllSteps: ui.showAllSteps,
    steps: rawSteps,
    nextRecommendedStep: nextRecommended,
    elliottCanvasVisible: EDUCATIONAL_ELLIOTT_CANVAS_ENABLED2,
    fibHint: "Enable ELLIOTT / FIBONACCI to see core Fib levels on chart (optional).",
    elliottHint: "Elliott detail stays in this panel; not drawn on canvas."
  };
}
function renderFinalReadingFlowPanelHtml(model) {
  if (!model) {
    return "";
  }
  const parts = [
    `<div class="edu-struct-panel edu-final-reading-flow" data-msl="final-reading-flow">`,
    `<div class="edu-struct-title">FINAL MARKET STRUCTURE READING</div>`,
    `<div class="muted">${escapeHtml7(model.disclaimer)}</div>`,
    `<div class="edu-ann-line">STEP ${model.currentStepNumber} / ${FINAL_READING_FLOW_STEP_COUNT}</div>`,
    `<div class="edu-final-reading-progress">`
  ];
  for (const s of model.steps) {
    const mark = s.stepNumber < model.currentStepNumber ? "\u2713" : s.stepNumber === model.currentStepNumber ? "\u25CF" : "\u25CB";
    parts.push(`<span class="edu-step-dot" title="${escapeHtml7(s.title)}">${mark}</span>`);
  }
  parts.push(`</div>`);
  parts.push(
    `<div class="edu-final-reading-nav"><button type="button" id="msl-final-reading-prev">\u2190 Previous</button> <button type="button" id="msl-final-reading-next">Next \u2192</button> <button type="button" id="msl-final-reading-show-all">${model.showAllSteps ? "CURRENT STEP ONLY" : "SHOW ALL"}</button></div>`
  );
  const renderStep = (s) => {
    parts.push(`<div class="edu-struct-title">STEP ${s.stepNumber} \u2014 ${escapeHtml7(s.title)}</div>`);
    parts.push(`<div class="edu-ann-line">Status: ${escapeHtml7(s.availability)}</div>`);
    for (const line of s.lines) {
      parts.push(`<div class="edu-ann-line">${escapeHtml7(line)}</div>`);
    }
    if (s.hint) {
      parts.push(`<div class="muted">${escapeHtml7(s.hint)}</div>`);
    }
    parts.push(`<div class="edu-ann-line">\u2193</div>`);
  };
  if (model.showAllSteps) {
    for (const s of model.steps) {
      renderStep(s);
    }
  } else {
    const cur = model.steps.find((s) => s.stepNumber === model.currentStepNumber) ?? model.steps[0];
    renderStep(cur);
    if (model.nextRecommendedStep != null) {
      parts.push(
        `<div class="muted">Next recommended step: ${model.nextRecommendedStep}</div>`
      );
    }
  }
  parts.push(`</div>`);
  return parts.join("");
}
var finalReadingActionsBound = false;
function bindFinalReadingFlowPanelActions(onChange) {
  if (typeof document === "undefined" || finalReadingActionsBound) {
    return;
  }
  finalReadingActionsBound = true;
  document.body.addEventListener("click", (ev) => {
    const id = ev.target?.id;
    if (id === "msl-final-reading-prev") {
      navigateFinalReadingFlow(-1);
      onChange();
    } else if (id === "msl-final-reading-next") {
      navigateFinalReadingFlow(1);
      onChange();
    } else if (id === "msl-final-reading-show-all") {
      setFinalReadingFlowUiState({ showAllSteps: !uiState.showAllSteps });
      onChange();
    }
  });
}

// src/browser/market-structure-ui-page.ts
function escapeHtml8(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function badge(text, className = "badge") {
  return `<span class="${className}">${escapeHtml8(text)}</span>`;
}
function renderList(items, empty = "\u2014") {
  if (!items.length) {
    return `<p class="muted">${empty}</p>`;
  }
  return `<ul>${items.map((i) => `<li>${escapeHtml8(i)}</li>`).join("")}</ul>`;
}
function renderCompactRows(rows, limit = 8) {
  if (!rows.length) {
    return `<p class="muted">\u2014</p>`;
  }
  const shown = rows.slice(0, limit);
  const rest = rows.length - shown.length;
  let html = `<ul class="compact-list">${shown.map((r) => `<li><code>${escapeHtml8(r.id)}</code> ${escapeHtml8(r.summary)}</li>`).join("")}</ul>`;
  if (rest > 0) {
    html += `<p class="muted">+ ${rest} more</p>`;
  }
  return html;
}
function renderProtectedCandidates(label9, rows, multiple) {
  const multiTag = multiple ? ` ${badge("MULTIPLE CANDIDATES", "badge-warn")}` : "";
  if (!rows.length) {
    return `<h4>${escapeHtml8(label9)}${multiTag}</h4><p class="muted">\u2014</p>`;
  }
  const items = rows.map(
    (r) => `#${r.index} price ${escapeHtml8(r.price)} \xB7 pivot ${r.pivotIndex} \xB7 ${escapeHtml8(r.type)} \xB7 ${escapeHtml8(r.statusAtE)}`
  ).join("</li><li>");
  return `<h4>${escapeHtml8(label9)}${multiTag}</h4><ul><li>${items}</li></ul>`;
}
function renderNativeHtfResearchBlock(native) {
  return `
<section class="panel native-htf-research">
  <h3>Native HTF \xB7 research status</h3>
  <p class="muted">${escapeHtml8(native.researchDisclaimer)}</p>
  <ul>
    <li>Field parity: <code>${escapeHtml8(native.fieldParityStatus)}</code></li>
    <li>Decimal normalized volume (research tier): <code>${escapeHtml8(native.decimalNormalizedVolumeParityStatus)}</code></li>
    <li>Semantic parity (sampled): <code>${escapeHtml8(native.semanticParityStatus)}</code></li>
    <li>Native HTF production: <code>${escapeHtml8(native.nativeHtfProductionStatus)}</code></li>
    <li>Canonical HTF path: <code>${escapeHtml8(native.canonicalHtfSourceTrack)}</code></li>
  </ul>
</section>`;
}
function renderTier1TimeframeCard(card) {
  return `
<section class="tf-card panel tier1" data-tf="${escapeHtml8(card.timeframeId)}">
  <h3>${escapeHtml8(card.timeframeId)} \xB7 structure</h3>
  <p>Trend context: <strong>${escapeHtml8(card.trendContext)}</strong></p>
  <p>HH sequence: ${escapeHtml8(card.highStructure.join(", ") || "\u2014")}</p>
  <p>HL/LH/LL (low side): ${escapeHtml8(card.lowStructure.join(", ") || "\u2014")}</p>
  <p>Structure pairs: ${card.structurePairCount}</p>
  <p>BOS: ${card.bosCount} \xB7 CHoCH: ${card.chochCount} <span class="muted">(counts only \u2014 detail in research tier)</span></p>
  <h4>Protected</h4>
  ${renderProtectedCandidates("Protected High", card.protectedHighs, card.multipleProtectedHighs)}
  ${renderProtectedCandidates("Protected Low", card.protectedLows, card.multipleProtectedLows)}
  <h4>Liquidity foundation</h4>
  <p>BSL: ${card.bslCount} \xB7 SSL: ${card.sslCount} \xB7 EQH: ${card.eqhCount} \xB7 EQL: ${card.eqlCount} \xB7 Pools: ${card.poolCount}</p>
</section>`;
}
function renderTier2TimeframeCard(card) {
  const se = card.structureEvents;
  return `
<section class="tf-card panel tier2" data-tf="${escapeHtml8(card.timeframeId)}">
  <h4>${escapeHtml8(card.timeframeId)} \xB7 structure detail</h4>
  <p>Zigzag spine: ${card.zigzagSpineCount} \xB7 Internal: ${card.internalStructureCount} \xB7 External: ${card.externalStructureCount}</p>
  <h4>BOS / CHoCH rows</h4>
  ${renderCompactRows(se.bosRows, 12)}
  ${renderCompactRows(se.chochRows, 12)}
  <h4>Liquidity events</h4>
  <p>Touch: ${card.wickTouchCount} \xB7 Sweep: ${card.sweepCount} \xB7 Taken: ${card.takenCount} \xB7 Reclaim: ${card.reclaimCount}</p>
  <h4>Lifecycle</h4>
  ${renderList(
    Object.entries(card.lifecycleCounts).map(([k, v]) => `${k}: ${v}`),
    "No lifecycle projections"
  )}
  <h4>MSS ${badge("RESEARCH ONLY", "badge-research")}</h4>
  <p class="muted">Not a signal, entry, or direction. ${escapeHtml8(card.mssPresentationNote)}</p>
  <p>Events: ${card.mssCount}</p>
  ${renderCompactRows(card.mssEventRows, 12)}
  <h4>Liquidity \u2192 Structure (7D) \xB7 descriptive only</h4>
  <p class="muted">Not setup sequence or trade confirmation.</p>
  ${renderCompactRows(card.sameTfAssociationRows, 12)}
  <p class="muted eval-line">Eval bar ${card.evaluationBarIndex} \xB7 ${escapeHtml8(card.evaluationTimestampUtc)}</p>
</section>`;
}
function renderScenarioTimeline(panel) {
  if (panel.availability === "EMPTY") {
    return `
<details class="panel scenario-timeline tier2" id="msl-scenario-timeline-details">
  <summary>Scenario timeline</summary>
  <p class="disclaimer">${escapeHtml8(panel.disclaimer)}</p>
  <p class="muted">${escapeHtml8(panel.descriptiveObservationNote)}</p>
</details>`;
  }
  const renderSnap = (title, snap) => `
  <div class="timeline-snapshot">
    <h4>${escapeHtml8(title)}</h4>
    <p><strong>${escapeHtml8(snap.evaluationHeader)}</strong></p>
    <p>HTF: ${escapeHtml8(snap.htfTrend)} \xB7 LTF: ${escapeHtml8(snap.ltfTrend)}</p>
    <p>PRIMARY: ${escapeHtml8(snap.primaryLine)}</p>
    <p>ALTERNATIVE: ${escapeHtml8(snap.alternativeLine)}</p>
    <p>Required transition: ${escapeHtml8(snap.requiredTransitions.join(", ") || "\u2014")}</p>
    <p>Structural invalidation: ${escapeHtml8(snap.invalidationSummary)} \u2014 ${escapeHtml8(snap.invalidationNote)}</p>
    <p>Liquidity: ${escapeHtml8(snap.liquiditySummary)}</p>
    <p>MTF alignment: ${escapeHtml8(snap.mtfAlignmentSummary)}</p>
    ${snap.unresolvedItems.length ? `<p>Unresolved: ${escapeHtml8(snap.unresolvedItems.join(" \xB7 "))}</p>` : ""}
  </div>`;
  const changesBlock = panel.whatChanged.length || panel.changeCodes.length ? `<h4>What changed?</h4>${renderList([...panel.whatChanged])}
         <h4>Why did it change?</h4>${renderList([...panel.whyChanged])}
         ${panel.evidenceAdded.length ? `<h4>Evidence added</h4>${renderList([...panel.evidenceAdded])}` : ""}
         ${panel.evidenceRemoved.length ? `<h4>Evidence removed</h4>${renderList([...panel.evidenceRemoved])}` : ""}` : `<p class="muted">No changes from previous snapshot in session timeline.</p>`;
  const history = panel.recentEntries.length ? `<h4>Recent evaluations</h4><ul>${panel.recentEntries.map(
    (e) => `<li><code>${escapeHtml8(e.evaluationHeader)}</code> \u2014 ${escapeHtml8(e.changeSummary)}</li>`
  ).join("")}</ul>` : "";
  return `
<details class="panel scenario-timeline tier2" id="msl-scenario-timeline-details" open>
  <summary>Scenario timeline</summary>
  <p class="disclaimer">${escapeHtml8(panel.disclaimer)}</p>
  <p class="badge-row">${badge(panel.researchBanner, "badge-research")}</p>
  ${panel.current ? renderSnap("Current snapshot", panel.current) : ""}
  ${panel.previous ? renderSnap("Previous snapshot", panel.previous) : ""}
  ${changesBlock}
  ${history}
  <p class="muted">${escapeHtml8(panel.descriptiveObservationNote)}</p>
</details>`;
}
function renderMarketLocation(panel) {
  const renderLeg = (title, leg) => `
  <div class="location-leg">
    <h4>${escapeHtml8(title)} \xB7 ${escapeHtml8(leg.timeframeLabel)}</h4>
    <p>Trend: ${escapeHtml8(leg.trend)}</p>
    <p>Location: <strong>${escapeHtml8(leg.classification)}</strong></p>
    <p class="muted">${escapeHtml8(leg.classificationNote)}</p>
    <p>Protected High: ${escapeHtml8(leg.protectedHighSummary)} \xB7 Protected Low: ${escapeHtml8(leg.protectedLowSummary)}</p>
    ${leg.referenceRows.length ? `<ul>${leg.referenceRows.map(
    (r) => `<li>${escapeHtml8(r.label)}: ${escapeHtml8(r.price)} \xB7 ${escapeHtml8(r.status)}</li>`
  ).join("")}</ul>` : ""}
  </div>`;
  return `
<details class="panel market-location tier2" id="msl-market-location-details" open>
  <summary>Market location</summary>
  <p class="disclaimer">${escapeHtml8(panel.disclaimer)}</p>
  <p class="badge-row">${badge(panel.researchBanner, "badge-research")}</p>
  <p><strong>Evaluation price</strong> ${escapeHtml8(panel.evaluationPrice)} \xB7 ${escapeHtml8(panel.evaluationHeader)}</p>
  <h4>Scenario (MSL-16 passthrough)</h4>
  <p>PRIMARY: ${escapeHtml8(panel.scenarioPrimary)}</p>
  <p>ALTERNATIVE: ${escapeHtml8(panel.scenarioAlternative)}</p>
  ${panel.htf ? renderLeg("HTF", panel.htf) : ""}
  ${panel.ltf ? renderLeg("LTF", panel.ltf) : ""}
  <h4>Location comparison</h4>
  <p>${escapeHtml8(panel.locationComparison)} \u2014 ${escapeHtml8(panel.locationComparisonNote)}</p>
  <h4>Liquidity context</h4>
  <p>${escapeHtml8(panel.liquiditySummary)}</p>
  <p class="muted">${escapeHtml8(panel.liquidityInteractions)}</p>
  <p class="muted">${escapeHtml8(panel.descriptiveNote)}</p>
</details>`;
}
function renderScenarioInterpretation(panel) {
  const notEstablishedPrimary = "PRIMARY: NOT ESTABLISHED \u2014 scenario read-model has no primary interpretation at this evaluation.";
  const notEstablishedAlternative = "ALTERNATIVE: NOT ESTABLISHED \u2014 read-model has no alternative scenario at this evaluation (descriptive only, not a prediction).";
  const renderCard = (card) => {
    const roleLabel = card.role === "PRIMARY" ? "PRIMARY SCENARIO" : "ALTERNATIVE SCENARIO";
    return `
<section class="panel scenario-card tier1" data-scenario-role="${escapeHtml8(card.role)}">
  <h3>${escapeHtml8(roleLabel)}</h3>
  <p class="scenario-type"><strong>${escapeHtml8(card.scenarioTypeLabel)}</strong></p>
  <p class="scenario-status">${escapeHtml8(card.statusLabel)}</p>
  <p>HTF: ${escapeHtml8(card.htfTrend ?? "\u2014")} \xB7 LTF: ${escapeHtml8(card.ltfTrend ?? "\u2014")}</p>
  <h4>Observed evidence</h4>
  ${renderList([...card.observedEvidence])}
  <h4>Required transition</h4>
  ${renderList([...card.requiredTransitions])}
  <h4>Structural invalidation</h4>
  <p><strong>${escapeHtml8(card.structuralInvalidationLabel)}</strong></p>
  <p class="muted">${escapeHtml8(card.structuralInvalidationNote)}</p>
  ${card.structuralReferencePivotIndex != null && card.structuralReferenceLabel ? `<p><button type="button" class="goto-structure-ref" data-goto-pivot="${card.structuralReferencePivotIndex}">Structural reference: ${escapeHtml8(card.structuralReferenceLabel)}</button></p>` : ""}
  <h4>Liquidity context</h4>
  <p>${escapeHtml8(card.liquiditySummary)}</p>
  ${card.liquidityInteractionFamilies.length ? `<p>Observed interaction: ${escapeHtml8(card.liquidityInteractionFamilies.join(", "))}</p>` : ""}
</section>`;
  };
  const parts = [
    `<section class="panel scenario-interpretation tier1"><h2>Scenario interpretation</h2>`,
    `<p class="disclaimer">${escapeHtml8(panel.globalDisclaimer)}</p>`,
    `<p class="badge-row">${badge(panel.researchOnlyBanner, "badge-research")}</p>`
  ];
  if (panel.primary) {
    parts.push(renderCard(panel.primary));
  } else {
    parts.push(`<p class="scenario-not-established muted">${escapeHtml8(notEstablishedPrimary)}</p>`);
  }
  parts.push("<hr />");
  if (panel.alternative) {
    parts.push(renderCard(panel.alternative));
  } else {
    parts.push(
      `<p class="scenario-not-established muted">${escapeHtml8(notEstablishedAlternative)}</p>`
    );
  }
  parts.push(`<h3>What would change?</h3>`);
  if (panel.primary?.structuralInvalidationNote?.trim()) {
    parts.push(
      `<p class="muted">${escapeHtml8(panel.primary.structuralInvalidationNote.trim())}</p>`
    );
  } else {
    parts.push(
      `<p class="muted">NOT ESTABLISHED \u2014 no structural invalidation note in read-model at this evaluation.</p>`
    );
  }
  parts.push(
    `<h3>Interpretation</h3><p>${escapeHtml8(panel.globalInterpretation)}</p>`,
    `</section>`
  );
  return parts.join("\n");
}
function renderEducationalOhlcvWindowPanel(education) {
  const w = education.educationalOhlcvWindow;
  if (!w) {
    return "";
  }
  const head = `<tr><th>Idx</th><th>Time (UTC)</th><th>Open</th><th>High</th><th>Low</th><th>Close</th><th>Vol</th><th>Wick H</th><th>Wick L</th><th>SP</th></tr>`;
  const body = w.candles.map((c) => {
    const evalMark = c.candleIndex === w.evaluationBarIndex ? " \xB7 eval" : "";
    return `<tr class="edu-ohlcv-row" data-candle-index="${c.candleIndex}"><td>${c.candleIndex}${evalMark}</td><td>${escapeHtml8(c.timeUtc.replace(" UTC", ""))}</td><td>${escapeHtml8(c.open)}</td><td>${escapeHtml8(c.high)}</td><td>${escapeHtml8(c.low)}</td><td>${escapeHtml8(c.close)}</td><td>${escapeHtml8(c.volume)}</td><td>${escapeHtml8(c.wickHigh)}</td><td>${escapeHtml8(c.wickLow)}</td><td>${c.structurePointType ?? "\u2014"}</td></tr>`;
  }).join("");
  return `
<details class="panel educational-ohlcv-window">
  <summary>1H Educational Candle Data (${w.windowSizeReturned})</summary>
  <p class="disclaimer">${escapeHtml8(w.disclaimer)}</p>
  <p class="muted">Educational data only \xB7 Sort: ${w.sortOrder.replace(/_/g, " ").toLowerCase()}</p>
  <dl class="kv">
    <dt>Symbol</dt><dd>${escapeHtml8(w.symbol ?? "\u2014")}</dd>
    <dt>Timeframe</dt><dd>${escapeHtml8(w.timeframeId)}</dd>
    <dt>Evaluation</dt><dd>E=${w.evaluationBarIndex} \xB7 ${escapeHtml8(w.evaluationTimeUtc)}</dd>
    <dt>Candles</dt><dd>${w.windowSizeReturned} / ${w.windowSizeRequested} requested</dd>
    <dt>Range</dt><dd>${escapeHtml8(w.firstCandleTimeUtc)} \u2192 ${escapeHtml8(w.lastCandleTimeUtc)}</dd>
  </dl>
  <div class="structure-table-wrap">
    <table class="structure-table"><thead>${head}</thead><tbody>${body}</tbody></table>
  </div>
</details>`;
}
function renderStructurePointsPanel(education, filter, open) {
  const openAttr = open ? " open" : "";
  if (education.availability !== "ACTIVE") {
    return `<details class="panel structure-points" id="msl-structure-points-details"${openAttr}><summary>Structure Points</summary><p class="muted">${escapeHtml8(education.statusMessage ?? "NOT ESTABLISHED")}</p></details>`;
  }
  const rows = education.structurePoints.filter((r) => {
    if (filter === "ALL") {
      return true;
    }
    return r.type === filter;
  });
  const head = `<tr><th>Time</th><th>Type</th><th>Wick</th><th>Open</th><th>High</th><th>Low</th><th>Close</th><th>Vol</th><th>Relation</th></tr>`;
  const body = rows.map((r) => {
    const rel = r.relationLabel && r.deltaFromPreviousSameSide != null ? `${r.relationLabel} (${r.deltaFromPreviousSameSide >= 0 ? "+" : ""}${formatEducationPrice(r.deltaFromPreviousSameSide)})` : r.relationLabel ?? "\u2014";
    return `<tr class="structure-point-row" data-structure-pivot="${r.pivotIndex}" tabindex="0"><td>${escapeHtml8(r.timeUtc.replace(" UTC", ""))}</td><td>${r.type}</td><td>${formatEducationPrice(r.wickPrice)}</td><td>${formatEducationPrice(r.open)}</td><td>${formatEducationPrice(r.high)}</td><td>${formatEducationPrice(r.low)}</td><td>${formatEducationPrice(r.close)}</td><td>${formatEducationPrice(r.volume)}</td><td>${escapeHtml8(rel)}</td></tr>`;
  }).join("");
  return `
<details class="panel structure-points" id="msl-structure-points-details"${openAttr}>
  <summary>Structure Points (${rows.length})</summary>
  <p class="muted">Wick = SH High / SL Low \xB7 Close = candle close at pivot bar (educational read-only).</p>
  <div class="structure-filter-bar">
    <button type="button" class="structure-filter${filter === "ALL" ? " active" : ""}" data-structure-filter="ALL">All</button>
    <button type="button" class="structure-filter${filter === "SH" ? " active" : ""}" data-structure-filter="SH">SH</button>
    <button type="button" class="structure-filter${filter === "SL" ? " active" : ""}" data-structure-filter="SL">SL</button>
    <span class="muted">TF ${escapeHtml8(education.chartTimeframeId)} \xB7 15M NOT ESTABLISHED</span>
  </div>
  <div class="structure-table-wrap">
    <table class="structure-table"><thead>${head}</thead><tbody>${body || `<tr><td colspan="9">\u2014</td></tr>`}</tbody></table>
  </div>
</details>`;
}
function renderStructureDecisionContext(panel) {
  return `
<details class="panel structure-decision-context tier1" open>
  <summary>${escapeHtml8(panel.researchBanner)}</summary>
  <p class="disclaimer">${escapeHtml8(panel.disclaimer)}</p>
  <div class="decision-grid">
    <div><strong>HTF ${escapeHtml8(panel.htfTimeframeLabel)}</strong><br/>${escapeHtml8(panel.htfTrend)}</div>
    <div><strong>LTF ${escapeHtml8(panel.ltfTimeframeLabel)}</strong><br/>${escapeHtml8(panel.ltfTrend)}</div>
    <div><strong>STRUCTURE</strong><br/>${escapeHtml8(panel.structureAlignment)}</div>
  </div>
  <h4>PRIMARY</h4>
  <p><strong>${escapeHtml8(panel.primaryFamily)}</strong> \xB7 ${escapeHtml8(panel.primaryStatus)}</p>
  <h4>ALTERNATIVE</h4>
  <p><strong>${escapeHtml8(panel.alternativeFamily)}</strong>${panel.alternativePresent ? ` \xB7 ${escapeHtml8(panel.alternativeStatus)}` : ""}</p>
  <h4>MARKET LOCATION</h4>
  <p>HTF: ${escapeHtml8(panel.marketLocationHtf)} \xB7 LTF: ${escapeHtml8(panel.marketLocationLtf)}</p>
  <p>Comparison: ${escapeHtml8(panel.locationComparison)} \u2014 ${escapeHtml8(panel.locationComparisonNote)}</p>
  <h4>CURRENT STRUCTURAL CONTEXT</h4>
  ${renderList([...panel.currentStructuralContext])}
  <h4>WATCH / CONTEXT CHANGE</h4>
  ${renderList([...panel.watchLines, ...panel.contextChangeLines, ...panel.primaryRequiredLines, ...panel.alternativeRequiredLines])}
  <p class="muted">Invalidation: ${escapeHtml8(panel.invalidationSummary)}</p>
  <h4>LATEST CHANGE</h4>
  ${renderList([...panel.latestChangeSummary], panel.timelineAvailability === "NOT AVAILABLE" ? "NOT AVAILABLE" : "\u2014")}
  <h4>LIQUIDITY CONTEXT</h4>
  <p>${escapeHtml8(panel.liquiditySummary)}</p>
  <p class="muted">${escapeHtml8(panel.liquidityNote)}</p>
  <h4>Structure snapshot (counts)</h4>
  <p class="muted">${escapeHtml8(panel.structureCountsSummary)}</p>
  ${renderList([...panel.headlineLines], "\u2014")}
</details>`;
}
function renderContextTransition(panel) {
  return `
<details class="panel context-transition tier1">
  <summary>${escapeHtml8(panel.researchBanner)}</summary>
  <p class="disclaimer">${escapeHtml8(panel.disclaimer)}</p>
  <p><strong>CURRENT STATE</strong><br/>${escapeHtml8(panel.state)}</p>
  <h4>PREVIOUS STATE</h4>
  <p>Primary: ${escapeHtml8(panel.previousPrimary)} \xB7 HTF ${escapeHtml8(panel.previousHtfTrend)} \xB7 LTF ${escapeHtml8(panel.previousLtfTrend)}</p>
  <h4>CURRENT</h4>
  <p>Primary: ${escapeHtml8(panel.currentPrimary)} \xB7 HTF ${escapeHtml8(panel.currentHtfTrend)} \xB7 LTF ${escapeHtml8(panel.currentLtfTrend)}</p>
  <h4>TRANSITION</h4>
  <p>Detected: ${panel.transitionDetected ? "yes" : "no"} \xB7 ${escapeHtml8(panel.transitionCategory)}</p>
  <h4>WHAT CHANGED</h4>
  ${renderList([...panel.whatChanged])}
  <h4>WHY</h4>
  ${renderList([...panel.whyChanged])}
  <h4>PRIMARY CONTEXT</h4>
  <p>${escapeHtml8(panel.primaryFamily)} \xB7 ${escapeHtml8(panel.primaryStatus)}</p>
  <h4>ALTERNATIVE CONTEXT</h4>
  <p>${escapeHtml8(panel.alternativeFamily)} \xB7 ${escapeHtml8(panel.alternativeStatus)}${panel.alternativeObserved ? " \xB7 observed" : ""}</p>
  <h4>STRUCTURAL OBSERVATION</h4>
  ${renderList([...panel.observations])}
  <h4>REASSESSMENT</h4>
  <p>${panel.reassessmentRequired ? "Required" : "Not required"} \u2014 ${escapeHtml8(panel.reassessmentReason)}</p>
  <h4>MARKET LOCATION CHANGE</h4>
  <p>${escapeHtml8(panel.marketLocationPrevious)} \u2192 ${escapeHtml8(panel.marketLocationCurrent)}${panel.locationChanged ? " (changed)" : ""}</p>
  <h4>TIMELINE</h4>
  <p>${panel.timelineAvailable ? "Available" : "NOT AVAILABLE"}</p>
  ${renderList(panel.timelineChangeCodes.map((c) => c), "\u2014")}
</details>`;
}
function renderStructuralReviewContext(panel) {
  const comparison = panel.comparisonRows.length > 0 ? `<h4>PREVIOUS vs CURRENT</h4><ul>${panel.comparisonRows.map(
    (r) => `<li><strong>${escapeHtml8(r.field)}</strong>: ${escapeHtml8(r.previous)} \u2192 ${escapeHtml8(r.current)}</li>`
  ).join("")}</ul>` : `<h4>PREVIOUS vs CURRENT</h4><p>HTF: ${escapeHtml8(panel.previousHtf)} \u2192 ${escapeHtml8(panel.currentHtf)}</p>
  <p>LTF: ${escapeHtml8(panel.previousLtf)} \u2192 ${escapeHtml8(panel.currentLtf)}</p>
  <p>Primary: ${escapeHtml8(panel.previousPrimary)} \u2192 ${escapeHtml8(panel.currentPrimary)}</p>
  <p>Location: ${escapeHtml8(panel.previousLocation)} \u2192 ${escapeHtml8(panel.currentLocation)}</p>
  <p>Structural condition: ${escapeHtml8(panel.previousCondition)} \u2192 ${escapeHtml8(panel.currentCondition)}</p>`;
  return `
<details class="panel structural-review-context tier1">
  <summary>${escapeHtml8(panel.researchBanner)}</summary>
  <p class="disclaimer">${escapeHtml8(panel.disclaimer)}</p>
  <p class="muted">${escapeHtml8(panel.importantNote)}</p>
  <h4>STATE</h4>
  <p><strong>${escapeHtml8(panel.state)}</strong> \xB7 Review required: ${panel.reviewRequired ? "yes" : "no"} \xB7 Priority: ${escapeHtml8(panel.reviewPriority)}</p>
  <h4>CURRENT CONTEXT</h4>
  <p>HTF ${escapeHtml8(panel.htfTrend)} \xB7 LTF ${escapeHtml8(panel.ltfTrend)}</p>
  <p>Primary: ${escapeHtml8(panel.primaryScenario)} (${escapeHtml8(panel.primaryStatus)})</p>
  <p>Alternative: ${escapeHtml8(panel.alternativeScenario)} (${escapeHtml8(panel.alternativeStatus)})</p>
  <h4>WHY REVIEW?</h4>
  ${renderList([...panel.whyReview])}
  <h4>WHAT CHANGED?</h4>
  ${renderList([...panel.whatChanged])}
  <h4>REVIEW TARGETS</h4>
  ${renderList([...panel.reviewTargets])}
  ${comparison}
  <h4>REASONS</h4>
  ${renderList(panel.reasons.map((r) => `${r.label}: ${r.description}`))}
  <h4>REASSESSMENT</h4>
  <p>${panel.reassessmentRequired ? "Required" : "Not required"} \u2014 ${escapeHtml8(panel.reassessmentReason)}</p>
  <h4>TIMELINE</h4>
  <p>${panel.timelineAvailable ? "Available" : "NOT AVAILABLE"}</p>
</details>`;
}
function renderStructuralAlertCandidate(panel) {
  const what = panel.whatChanged.length > 0 ? `<ul>${panel.whatChanged.map(
    (r) => `<li><strong>${escapeHtml8(r.field)}</strong>: ${escapeHtml8(r.previous)} \u2192 ${escapeHtml8(r.current)}</li>`
  ).join("")}</ul>` : renderList([]);
  return `
<details class="panel structural-alert-candidate tier1">
  <summary>${escapeHtml8(panel.researchBanner)}</summary>
  <p class="disclaimer">${escapeHtml8(panel.disclaimer)}</p>
  <p class="muted">${escapeHtml8(panel.importantNote)}</p>
  <h4>STATE</h4>
  <p><strong>${escapeHtml8(panel.state)}</strong> \xB7 Candidate: ${panel.isCandidate ? "yes" : "no"} \xB7 Priority: ${escapeHtml8(panel.priority)}</p>
  <h4>TYPE</h4>
  <p>${escapeHtml8(panel.alertType)}</p>
  <h4>WHY</h4>
  ${renderList([...panel.whyLines])}
  <h4>WHAT CHANGED</h4>
  ${what}
  <h4>REVIEW</h4>
  ${renderList([...panel.reviewTargets])}
  <h4>CURRENT CONTEXT</h4>
  <p>${escapeHtml8(panel.currentHtf)} \xB7 ${escapeHtml8(panel.currentLtf)}</p>
  <p>Primary ${escapeHtml8(panel.currentPrimary)} \xB7 Alternative ${escapeHtml8(panel.currentAlternative)}</p>
  <h4>PLANNING CONTEXT</h4>
  <p>${escapeHtml8(panel.planningSide)} \xB7 ${escapeHtml8(panel.structuralCondition)} \xB7 ${escapeHtml8(panel.planningStatus)}</p>
  <h4>SUMMARY</h4>
  <p>${escapeHtml8(panel.summary)}</p>
  <h4>DEDUPLICATION</h4>
  <p>Fingerprint: <code>${escapeHtml8(panel.fingerprint)}</code></p>
  <p>${panel.suppressed ? "Suppressed" : "Not suppressed"} \u2014 ${escapeHtml8(panel.suppressionReason)}</p>
</details>`;
}
function renderStructuralNotification(panel) {
  return `
<details class="panel structural-notification tier1">
  <summary>${escapeHtml8(panel.researchBanner)}</summary>
  <p class="disclaimer">${escapeHtml8(panel.disclaimer)}</p>
  <p class="muted">${escapeHtml8(panel.importantNote)}</p>
  <h4>STATE</h4>
  <p><strong>${escapeHtml8(panel.state)}</strong></p>
  <h4>CHANNEL</h4>
  <p>${escapeHtml8(panel.channel)} \xB7 Telegram: ${escapeHtml8(panel.telegramConfigured)}</p>
  <h4>TYPE</h4>
  <p>${escapeHtml8(panel.notificationType)}</p>
  <h4>PRIORITY</h4>
  <p>${escapeHtml8(panel.priority)}</p>
  <h4>SUMMARY</h4>
  <p>${escapeHtml8(panel.summary)}</p>
  <h4>REASON</h4>
  <p>${escapeHtml8(panel.primaryReason)}</p>
  <h4>MESSAGE PREVIEW</h4>
  <pre class="muted">${escapeHtml8(panel.messagePreview)}</pre>
  <h4>FINGERPRINT</h4>
  <p><code>${escapeHtml8(panel.fingerprint)}</code></p>
  <h4>DELIVERY</h4>
  <p>${escapeHtml8(panel.deliveryStatus)}${panel.suppressed ? " \xB7 Suppressed" : ""}</p>
  <p class="muted">${escapeHtml8(panel.suppressionReason)}</p>
</details>`;
}
function renderTradePlanningContext(panel) {
  return `
<details class="panel trade-planning-context tier1">
  <summary>${escapeHtml8(panel.researchBanner)}</summary>
  <p class="disclaimer">${escapeHtml8(panel.disclaimer)}</p>
  <p class="muted">${escapeHtml8(panel.importantNote)}</p>
  <h4>CURRENT MARKET CONTEXT</h4>
  <p>HTF ${escapeHtml8(panel.htfTrend)} \xB7 LTF ${escapeHtml8(panel.ltfTrend)}</p>
  <p>PRIMARY \xB7 ${escapeHtml8(panel.primaryScenario)} \xB7 ALTERNATIVE \xB7 ${escapeHtml8(panel.alternativeScenario)}</p>
  <h4>PLANNING CONTEXT</h4>
  <p><strong>${escapeHtml8(panel.planningSide)}</strong></p>
  <h4>STRUCTURAL CONDITION</h4>
  <p>${escapeHtml8(panel.structuralCondition)} \xB7 Status: ${escapeHtml8(panel.structuralConditionStatus)}</p>
  <h4>STRUCTURAL INVALIDATION REFERENCE</h4>
  <p>${escapeHtml8(panel.invalidationStatus)} \xB7 ${escapeHtml8(panel.invalidationSummary)}</p>
  ${renderList([...panel.invalidationCandidates])}
  <h4>CURRENT PRICE</h4>
  <p>${escapeHtml8(panel.currentPrice)} \xB7 ${escapeHtml8(panel.planningReferenceKind)}</p>
  <h4>STRUCTURAL PRICE REFERENCES</h4>
  ${renderList([...panel.structuralReferences])}
  <h4>POTENTIAL REACTION REFERENCES</h4>
  ${renderList([...panel.potentialReactions])}
  <h4>RISK / REWARD</h4>
  <p>Risk distance: ${escapeHtml8(panel.riskDistance)}</p>
  ${renderList([...panel.riskRewardRows])}
  <h4>PLANNING STATUS</h4>
  <p>${escapeHtml8(panel.planningStatus)}</p>
  <h4>REASSESSMENT</h4>
  <p>${panel.reassessmentRequired ? "Required" : "Not required"} \u2014 ${escapeHtml8(panel.reassessmentReason)}</p>
  <h4>ALTERNATIVE PLANNING CONTEXT</h4>
  <p>${escapeHtml8(panel.alternativePlanningSide)} \xB7 ${escapeHtml8(panel.alternativeCondition)}</p>
</details>`;
}
function renderMtfTier1(t1) {
  const m = t1.mtfSummary;
  if (!m) {
    return `<section class="panel"><h3>MTF summary</h3><p class="muted">Unavailable.</p></section>`;
  }
  return `
<section class="panel mtf-summary tier1">
  <h3>MTF summary</h3>
  <p>HTF <strong>${escapeHtml8(m.htfTimeframeId)}</strong> \xB7 LTF <strong>${escapeHtml8(m.ltfTimeframeId)}</strong></p>
  <p>Source <code>${escapeHtml8(m.htfSourceTrack)}</code> <span class="muted">(canonical research path)</span></p>
  <p>Structure ${m.structureAlignment ? badge(m.structureAlignment) : "\u2014"}</p>
  <p>Liquidity side ${m.liquiditySideAlignment ? badge(m.liquiditySideAlignment) : "\u2014"} \xB7 lifecycle ${m.liquidityLifecycleAlignment ? badge(m.liquidityLifecycleAlignment) : "\u2014"}</p>
</section>`;
}
function renderMtfTier2(t2) {
  const m = t2.mtfSummary;
  if (!m) {
    return "";
  }
  const replay = m.replayRelationRows && m.replayRelationRows.length ? `<details><summary>Replay relations (${m.replayRelationRows.length})</summary>${renderCompactRows(m.replayRelationRows, 32)}</details>` : "";
  return `
<section class="panel mtf-summary tier2">
  <h4>9C event ordering \xB7 temporal only</h4>
  <p class="muted">${escapeHtml8(m.orderingPresentationNote)} \u2014 before/after/same-time are not causality or trade confirmation.</p>
  <p>${m.evaluationRelationCount} evaluation / ${m.relationCount} total relations</p>
  ${renderCompactRows(m.representativeRelationRows, 16)}
  ${replay}
  <h4>9D HTF Liquidity \u2192 LTF Structure \xB7 ${m.liquidityToStructureCount}</h4>
  <p class="muted">${escapeHtml8(m.associationPresentationNote)}</p>
  ${renderCompactRows(m.liquidityToStructureRows, 12)}
  <h4>9E Structure \u2192 LTF MSS \xB7 ${m.structureToMssCount}</h4>
  <p class="muted">${escapeHtml8(m.associationPresentationNote)}</p>
  ${renderCompactRows(m.structureToMssRows, 12)}
</section>`;
}
function renderTier2ResearchPanel(vm) {
  const t2 = vm.tier2;
  if (!t2) {
    return "";
  }
  const tf2Parts = [];
  if (t2.timeframeCards.fourH) {
    tf2Parts.push(renderTier2TimeframeCard(t2.timeframeCards.fourH));
  }
  if (t2.timeframeCards.oneH) {
    tf2Parts.push(renderTier2TimeframeCard(t2.timeframeCards.oneH));
  }
  return `
<details class="panel" id="research-tier2-panel">
  <summary>Research / debug detail (tier 2)</summary>
  <div class="subsection">
    <h4>Research presentation flags</h4>
    ${renderList([...t2.researchPresentationFlags])}
    <h4>Technical limitations</h4>
    ${renderList([...t2.technicalLimitations])}
    <details>
      <summary>Full flat limitations (${t2.limitations.length})</summary>
      ${renderList([...t2.limitations])}
    </details>
    ${renderMtfTier2(t2)}
    ${tf2Parts.join("")}
    <h4>Known-at / diagnostics</h4>
    <div id="debug-detail">${t2.debugDetailLines.length ? `<ul>${t2.debugDetailLines.map((l) => `<li>${escapeHtml8(l)}</li>`).join("")}</ul>` : '<p class="muted">No debug lines.</p>'}</div>
  </div>
</details>`;
}
function renderMarketStructureUiPage(vm) {
  const banner = document.getElementById("research-banner");
  const status = document.getElementById("load-status");
  const evalEl = document.getElementById("evaluation-line");
  const left = document.getElementById("msl-left-column");
  const right = document.getElementById("msl-right-column");
  const debugSection = document.getElementById("debug-section");
  if (!banner || !status || !evalEl || !left || !right) {
    throw new Error("market-structure-ui.html: missing layout elements");
  }
  if (vm.loadStatus === "loading") {
    status.textContent = "Loading\u2026";
    return;
  }
  if (vm.loadStatus === "demo_unavailable") {
    status.textContent = vm.demoUnavailableMessage ?? "DEMO unavailable";
    banner.innerHTML = vm.researchFlags.length ? vm.researchFlags.map((f) => badge(f.toUpperCase().replace(/_/g, " "), "badge-research")).join(" ") : badge("RESEARCH ONLY", "badge-research");
    left.innerHTML = `<section class="panel"><p>${escapeHtml8(vm.demoUnavailableMessage ?? "")}</p></section>`;
    right.innerHTML = `
<section class="panel fifteen-m">
  <h3>15M</h3>
  ${badge("NOT ESTABLISHED")}
  <p class="muted">MSL data is not validated for this timeframe yet.</p>
</section>`;
    evalEl.textContent = "Evaluation: \u2014";
    if (debugSection) {
      debugSection.innerHTML = "";
    }
    return;
  }
  if (vm.loadStatus === "error") {
    status.textContent = vm.errorMessage ?? "Error loading data";
    return;
  }
  const t1 = vm.tier1;
  if (!t1) {
    status.textContent = "Missing tier-1 presentation";
    return;
  }
  status.textContent = `${vm.symbol} \xB7 ${vm.dataMode} \xB7 schema ready`;
  const flagBadges = vm.researchFlags.map(
    (f) => badge(f.toUpperCase().replace(/_/g, " "), "badge-research")
  );
  banner.innerHTML = flagBadges.join(" ");
  const evalParts = [];
  if (vm.evaluationLtfUtc) {
    evalParts.push(`LTF ${vm.evaluationLtfUtc}`);
  }
  if (vm.evaluationHtfUtc) {
    evalParts.push(`HTF ${vm.evaluationHtfUtc}`);
  }
  evalEl.textContent = evalParts.length ? `Evaluation: ${evalParts.join(" \xB7 ")}` : "Evaluation: \u2014";
  const unresolvedHtml = t1.unresolved.length ? `<section class="panel"><h3>Unresolved</h3><ul>${t1.unresolved.map(
    (u) => `<li><code>${escapeHtml8(u.sourceContext)}</code> ${escapeHtml8(u.code)}: ${escapeHtml8(u.message)}</li>`
  ).join("")}</ul></section>` : "";
  const coreLimitationsHtml = t1.coreLimitations.length ? `<section class="panel"><h3>Core limitations</h3>${renderList([...t1.coreLimitations])}</section>` : "";
  const scenarioHtml = t1.scenarioInterpretation ? renderScenarioInterpretation(t1.scenarioInterpretation) : "";
  const timelineHtml = t1.scenarioTimeline ? renderScenarioTimeline(t1.scenarioTimeline) : "";
  const locationHtml = t1.marketLocation ? renderMarketLocation(t1.marketLocation) : "";
  const decisionHtml = t1.structureDecisionContext ? renderStructureDecisionContext(t1.structureDecisionContext) : "";
  const transitionHtml = t1.contextTransition ? renderContextTransition(t1.contextTransition) : "";
  const planningHtml = t1.tradePlanningContext ? renderTradePlanningContext(t1.tradePlanningContext) : "";
  const reviewHtml = t1.structuralReviewContext ? renderStructuralReviewContext(t1.structuralReviewContext) : "";
  const alertHtml = t1.structuralAlertCandidateContext ? renderStructuralAlertCandidate(t1.structuralAlertCandidateContext) : "";
  const notificationHtml = t1.structuralNotificationContext ? renderStructuralNotification(t1.structuralNotificationContext) : "";
  const readinessHtml = t1.tradeDecisionReadinessContext ? renderTradeDecisionReadinessContextPanelHtml(t1.tradeDecisionReadinessContext) : "";
  left.innerHTML = `<p class="disclaimer">${escapeHtml8(t1.coreResearchDisclaimer)}</p>` + scenarioHtml + timelineHtml + locationHtml + decisionHtml + transitionHtml + planningHtml + reviewHtml + alertHtml + notificationHtml + readinessHtml + renderMtfTier1(t1) + renderNativeHtfResearchBlock(t1.nativeHtfResearchPresentation) + coreLimitationsHtml + unresolvedHtml;
  const cards = [];
  if (t1.timeframeCards.fourH) {
    cards.push(renderTier1TimeframeCard(t1.timeframeCards.fourH));
  }
  if (t1.timeframeCards.oneH) {
    cards.push(renderTier1TimeframeCard(t1.timeframeCards.oneH));
  }
  cards.push(`
<section class="panel fifteen-m">
  <h3>15M</h3>
  ${badge("NOT ESTABLISHED")}
  <p class="muted">MSL data is not validated for this timeframe yet.</p>
</section>`);
  right.innerHTML = cards.join("");
  const tier2Html = renderTier2ResearchPanel(vm);
  if (debugSection) {
    debugSection.outerHTML = tier2Html || "";
  } else {
    right.innerHTML += tier2Html;
  }
  renderStructurePointsHost(vm);
}
var structurePointsFilter = "ALL";
var structurePointsOpen = true;
function setStructurePointsFilter(filter) {
  structurePointsFilter = filter;
}
function renderStructurePointsHost(vm) {
  const host = document.getElementById("msl-structure-points-host");
  if (!host) {
    return;
  }
  if (!vm.education) {
    host.innerHTML = "";
    return;
  }
  const existing = document.getElementById("msl-structure-points-details");
  if (existing instanceof HTMLDetailsElement) {
    structurePointsOpen = existing.open;
  }
  host.innerHTML = renderStructurePointsPanel(vm.education, structurePointsFilter, structurePointsOpen) + renderEducationalOhlcvWindowPanel(vm.education);
}
function setMarketStructureUiLoading(message) {
  const status = document.getElementById("load-status");
  if (status) {
    status.textContent = message;
  }
}

// src/browser/market-structure-ui-data.ts
function closedEvaluationBarIndex(candleCount) {
  if (!Number.isInteger(candleCount) || candleCount <= 0) {
    throw new Error("candleCount must be a positive integer");
  }
  return candleCount - 1;
}
function buildMarketStructureUiCacheKey(input) {
  return [
    input.symbol,
    input.schemaVersion,
    input.ruleId,
    String(input.ltfEvalTs),
    String(input.ltfLen),
    input.htfSourceTrack,
    input.includeReplay ? "replay1" : "replay0"
  ].join("|");
}

// src/browser/market-structure-ui-app.ts
var BINANCE_INTERVAL = "1h";
var BINANCE_LIMIT = 500;
var SWING_CONFIG = {
  leftBars: 2,
  rightBars: 2,
  atrPeriod: 14,
  minAtrMultiplier: 0.3
};
var provider = new BinanceFuturesOhlcvProvider();
var surfaceCache = /* @__PURE__ */ new Map();
var lastLoadedBundle = null;
var SCENARIO_TIMELINE_MAX_SNAPSHOTS = 16;
var scenarioTimelineBySymbol = /* @__PURE__ */ new Map();
function ltfEvaluationBarIndex(surface) {
  const oneH = surface.timeframeSurfaces.find((s) => s.timeframeId === "1H");
  return oneH?.researchMetadata.evaluationBarIndex ?? 0;
}
function appendScenarioTimelineSnapshot(symbol, surface) {
  const interpretation = buildMarketStructureScenarioInterpretationContext({ surface });
  const evaluationBarIndex = ltfEvaluationBarIndex(surface);
  const snapshot = projectScenarioTimelineSnapshot({ interpretation, evaluationBarIndex });
  const key = JSON.stringify(snapshot);
  const list = scenarioTimelineBySymbol.get(symbol) ?? [];
  const last = list[list.length - 1];
  if (last && JSON.stringify(last) === key) {
    return list;
  }
  const next = [...list, snapshot];
  while (next.length > SCENARIO_TIMELINE_MAX_SNAPSHOTS) {
    next.shift();
  }
  scenarioTimelineBySymbol.set(symbol, next);
  return next;
}
function getDataSource() {
  const select = document.getElementById("data-source");
  return select?.value === "DEMO" ? "DEMO" : "LIVE";
}
function getSymbol() {
  const select = document.getElementById("symbol-select");
  const raw = select?.value ?? DEFAULT_WATCHLIST_SYMBOLS[0];
  return normalizeWatchlistSymbol(raw);
}
function presentReadyViewModelFromBundle(bundle) {
  const symbol = getSymbol();
  const evalIdx = closedEvaluationBarIndex(bundle.ltfCandles.length);
  const timelineSnapshots = scenarioTimelineBySymbol.get(symbol) ?? [];
  return presentMarketStructureUiViewModel({
    surface: bundle.surface,
    symbol,
    dataMode: "LIVE",
    loadStatus: "ready",
    includeReplayRelations: isReplayRelationsEnabled(),
    scenarioTimelineSnapshots: timelineSnapshots,
    evaluationPrice: bundle.ltfCandles[evalIdx]?.close ?? null,
    chartOverlaySource: bundle.chartSource,
    ltfCandles: bundle.ltfCandles,
    evaluationBarIndex: evalIdx
  });
}
function isReplayRelationsEnabled() {
  const el = document.getElementById("replay-relations-toggle");
  return el?.checked === true;
}
async function fetchAndBuildSurface(symbol, includeReplay, skipCache) {
  const candles = await provider.getCandles(symbol, BINANCE_INTERVAL, BINANCE_LIMIT);
  if (!candles.length) {
    throw new Error("no closed 1H candles returned");
  }
  const evaluationBarIndex = closedEvaluationBarIndex(candles.length);
  const ltfEvalTs = candles[evaluationBarIndex]?.time ?? 0;
  const provisionalKey = buildMarketStructureUiCacheKey({
    symbol,
    schemaVersion: MARKET_STRUCTURE_DESCRIPTIVE_CONFLUENCE_SURFACE_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_DESCRIPTIVE_CONFLUENCE_SURFACE_RESEARCH_RULE_ID,
    ltfEvalTs,
    ltfLen: candles.length,
    htfSourceTrack: "DERIVED_1H_4H",
    includeReplay
  });
  if (!skipCache && surfaceCache.has(provisionalKey)) {
    return surfaceCache.get(provisionalKey);
  }
  const bundle = buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource({
    timeframeInputs: [
      {
        timeframeId: "1H",
        candles,
        evaluationBarIndex
      }
    ],
    ltfTimeframeId: "1H",
    htfTimeframeId: "4H",
    htfSourceTrack: "DERIVED_1H_4H",
    horizonBars: 24,
    swingConfig: SWING_CONFIG,
    includeReplayRelations: includeReplay
  });
  const packed = {
    surface: bundle.surface,
    chartSource: bundle.chartSource,
    ltfCandles: candles
  };
  surfaceCache.set(provisionalKey, packed);
  return packed;
}
function buildEducationForBundle(bundle, chartTf) {
  const visibility = readChartVisibilityFromDom();
  const projection = buildMarketStructureChartOverlayProjection({
    surface: bundle.surface,
    chartSource: bundle.chartSource,
    chartTimeframeId: chartTf,
    visibility
  });
  const scenarioContext = buildMarketStructureScenarioInterpretationContext({
    surface: bundle.surface
  });
  const education = presentMarketStructureEducationPanel({
    chartSource: bundle.chartSource,
    chartTimeframeId: chartTf,
    projection,
    scenarioContext,
    symbol: getSymbol()
  });
  return { projection, education, visibility };
}
function renderResearchChart(bundle, vm) {
  const container = document.getElementById("msl-chart");
  const overlayHost = document.getElementById("msl-chart-overlay");
  const statusEl = document.getElementById("msl-chart-status");
  const tooltipEl = document.getElementById("msl-chart-tooltip");
  const inspectorEl = document.getElementById("msl-candle-inspector");
  if (!container || !overlayHost || !statusEl || !tooltipEl) {
    return;
  }
  const chartTf = getChartTimeframeFromDom();
  const { projection, education, visibility } = buildEducationForBundle(bundle, chartTf);
  if (vm) {
    const withEd = attachEducationPanelToViewModel(vm, education);
    renderStructurePointsHost(withEd);
  }
  const slice = bundle.chartSource.timeframes[normalizeTimeframeId(chartTf)];
  const candles = slice?.candles ?? bundle.ltfCandles;
  const legacyOverlayVisibility = readEducationalStructureOverlayVisibilityFromDom();
  const mtfVisibility = readEducationalMtfVisualizationVisibilityFromDom();
  const efiVisibility = mergeElliottFibVisibilityForMtf(
    readEducationalElliottFibonacciVisibilityFromDom(),
    mtfVisibility
  );
  const mtfModel = vm != null ? buildEducationalMtfVisualizationModel({
    viewModel: vm,
    overlay: vm.educationalStructuralLevelOverlay ?? null,
    annotation: vm.educationalStructuralChartAnnotation ?? null,
    visibility: mtfVisibility,
    legacyOverlayVisibility
  }) : null;
  renderChartOverlay({
    container,
    overlayCanvasHost: overlayHost,
    statusEl,
    tooltipEl,
    inspectorEl: inspectorEl ?? void 0,
    candles,
    projection,
    visibility,
    structurePoints: education.structurePoints,
    chartTimeframeId: chartTf,
    educationalStructuralLevelOverlay: vm?.educationalStructuralLevelOverlay ?? null,
    educationalStructuralChartAnnotation: vm?.educationalStructuralChartAnnotation ?? null,
    educationalOverlayVisibility: legacyOverlayVisibility,
    educationalElliottFibonacciContext: vm?.educationalElliottFibonacciContext ?? null,
    educationalElliottFibonacciVisibility: efiVisibility,
    educationalMtfVisualizationModel: mtfModel,
    educationalMtfVisibility: mtfVisibility
  });
  const mtfPanelHost = document.getElementById("msl-edu-mtf-panel");
  if (mtfPanelHost) {
    mtfPanelHost.innerHTML = renderEducationalMtfPanelHtml(mtfModel);
  }
  const readingPanelHost = document.getElementById("msl-edu-reading-panel");
  if (readingPanelHost) {
    const readingMode = readEducationalReadingModeFromDom();
    if (readingMode && vm) {
      const readingModel = buildEducationalReadingWorkflowModel({
        viewModel: vm,
        education
      });
      const review = buildEducationalReadinessAuditFromViewModel({
        vm,
        education,
        chartTimeframeId: chartTf === "4H" ? "4H" : "1H"
      });
      readingPanelHost.innerHTML = renderEducationalReadingWorkflowPanelHtml(readingModel) + review.html;
    } else {
      readingPanelHost.innerHTML = "";
    }
  }
  const eduPanelHost = document.getElementById("msl-edu-annotation-panel");
  if (eduPanelHost && vm?.educationalStructuralChartAnnotation) {
    eduPanelHost.innerHTML = renderEducationalStructuralChartAnnotationPanelHtml(
      vm.educationalStructuralChartAnnotation,
      readEducationalAnnotationVisibilityFromDom()
    );
  } else if (eduPanelHost) {
    eduPanelHost.innerHTML = "";
  }
  const efiPanelHost = document.getElementById("msl-edu-elliott-fib-panel");
  if (efiPanelHost && vm?.educationalElliottFibonacciContext) {
    efiPanelHost.innerHTML = renderEducationalElliottFibonacciPanelHtml(
      vm.educationalElliottFibonacciContext,
      efiVisibility,
      bundle.ltfCandles
    );
  } else if (efiPanelHost) {
    efiPanelHost.innerHTML = "";
  }
  const finalPanelHost = document.getElementById("msl-final-reading-panel");
  if (finalPanelHost && vm) {
    if (readFinalReadingFlowFromDom()) {
      const masterModes = readEducationalMasterModesFromDom();
      const policy = resolveStructureChartPresentationPolicy({
        masterModes,
        chartTimeframeId: chartTf
      });
      let structureMarkers = filterProjectionMarkersForStructurePresentation(
        projection.markers,
        policy
      );
      if (policy.minimalStructureView && chartTf === "1H") {
        structureMarkers = applyEducational1hStructureMarkerFocus(structureMarkers);
      }
      const finalModel = buildFinalReadingFlowModel({
        vm,
        education,
        chartTimeframeId: chartTf === "4H" ? "4H" : "1H",
        structureMarkers,
        candles
      });
      finalPanelHost.innerHTML = renderFinalReadingFlowPanelHtml(finalModel);
    } else {
      finalPanelHost.innerHTML = "";
    }
  } else if (finalPanelHost) {
    finalPanelHost.innerHTML = "";
  }
}
async function loadAndRenderMarketStructureUi(options) {
  const symbol = getSymbol();
  const dataSource = getDataSource();
  const includeReplay = isReplayRelationsEnabled();
  setMarketStructureUiLoading("Loading\u2026");
  if (dataSource === "DEMO") {
    const vm = presentMarketStructureUiViewModel({
      surface: null,
      symbol,
      dataMode: "DEMO",
      loadStatus: "demo_unavailable"
    });
    renderMarketStructureUiPage(vm);
    return;
  }
  try {
    const bundle = await fetchAndBuildSurface(symbol, includeReplay, options?.forceRefresh === true);
    const timelineSnapshots = appendScenarioTimelineSnapshot(symbol, bundle.surface);
    const evalIdx = closedEvaluationBarIndex(bundle.ltfCandles.length);
    const evaluationPrice = bundle.ltfCandles[evalIdx]?.close ?? null;
    const vm = presentReadyViewModelFromBundle(bundle);
    const chartTf = getChartTimeframeFromDom();
    const { education } = buildEducationForBundle(bundle, chartTf);
    const vmWithEd = attachEducationPanelToViewModel(vm, education);
    renderMarketStructureUiPage(vmWithEd);
    lastLoadedBundle = bundle;
    renderResearchChart(bundle, vmWithEd);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const vm = presentMarketStructureUiViewModel({
      surface: null,
      symbol,
      dataMode: "LIVE",
      loadStatus: "error",
      errorMessage: message
    });
    renderMarketStructureUiPage(vm);
  }
}
function populateSymbolSelect() {
  const select = document.getElementById("symbol-select");
  if (!select || select.options.length > 0) {
    return;
  }
  for (const sym of DEFAULT_WATCHLIST_SYMBOLS) {
    const opt = document.createElement("option");
    opt.value = sym;
    opt.textContent = sym;
    select.appendChild(opt);
  }
}
var uiBound = false;
function bindUi() {
  if (uiBound) {
    return;
  }
  uiBound = true;
  populateSymbolSelect();
  document.getElementById("msl-refresh")?.addEventListener("click", () => {
    void loadAndRenderMarketStructureUi({ forceRefresh: true });
  });
  document.getElementById("data-source")?.addEventListener("change", () => {
    surfaceCache.clear();
    void loadAndRenderMarketStructureUi({ forceRefresh: true });
  });
  document.getElementById("symbol-select")?.addEventListener("change", () => {
    void loadAndRenderMarketStructureUi({ forceRefresh: true });
  });
  document.getElementById("replay-relations-toggle")?.addEventListener("change", () => {
    void loadAndRenderMarketStructureUi({ forceRefresh: true });
  });
  for (const id of [
    "chart-timeframe",
    "msl-education-mode",
    "msl-vis-structure",
    "msl-vis-internal",
    "msl-vis-protected",
    "msl-vis-break",
    "msl-vis-liquidity",
    "msl-vis-events",
    "msl-vis-mss",
    "msl-vis-htf",
    "msl-edu-annotations",
    "msl-edu-ann-structure",
    "msl-edu-ann-scenarios",
    "msl-edu-ann-watch",
    "msl-edu-ann-htf-ltf",
    "msl-edu-ann-location",
    "msl-edu-ann-review",
    "msl-edu-ann-timeline",
    "msl-edu-structure-overlay",
    "msl-edu-major-structure",
    "msl-edu-elliott-fib",
    "msl-edu-ef-fib",
    "msl-edu-ef-elliott",
    "msl-edu-ef-elliott-labels",
    "msl-edu-ef-fib-levels",
    "msl-edu-ef-fib-0236",
    "msl-edu-ef-fib-0786",
    "msl-edu-ef-fib-1272",
    "msl-edu-ef-fib-1618",
    "msl-edu-ef-anchor",
    "msl-edu-ef-notes",
    "msl-edu-mtf-master",
    "msl-edu-mtf-htf",
    "msl-edu-mtf-ltf",
    "msl-edu-mtf-labels",
    "msl-edu-mtf-bos-choch",
    "msl-edu-mtf-protected",
    "msl-edu-mtf-major",
    "msl-edu-mtf-location",
    "msl-edu-mtf-scenario",
    "msl-edu-mtf-transition",
    "msl-edu-mtf-review",
    "msl-edu-mtf-planning",
    "msl-edu-mtf-fib",
    "msl-edu-mtf-elliott",
    "msl-edu-reading-mode",
    "msl-ui-mode-final-reading"
  ]) {
    document.getElementById(id)?.addEventListener("change", () => {
      if (lastLoadedBundle) {
        const vm = presentReadyViewModelFromBundle(lastLoadedBundle);
        const chartTf = getChartTimeframeFromDom();
        const { education } = buildEducationForBundle(lastLoadedBundle, chartTf);
        renderResearchChart(lastLoadedBundle, attachEducationPanelToViewModel(vm, education));
      }
    });
  }
  document.body.addEventListener("click", (ev) => {
    const target = ev.target;
    if (!target) {
      return;
    }
    const pivotAttr = target.closest("[data-goto-pivot]")?.getAttribute("data-goto-pivot") ?? target.closest("[data-structure-pivot]")?.getAttribute("data-structure-pivot");
    if (pivotAttr) {
      const pivot = Number(pivotAttr);
      if (Number.isFinite(pivot)) {
        focusStructurePoint(pivot);
      }
      return;
    }
    const filterBtn = target.closest("[data-structure-filter]");
    if (filterBtn?.dataset.structureFilter) {
      const f = filterBtn.dataset.structureFilter;
      setStructurePointsFilter(f);
      if (lastLoadedBundle) {
        const vm = presentMarketStructureUiViewModel({
          surface: lastLoadedBundle.surface,
          symbol: getSymbol(),
          dataMode: "LIVE",
          loadStatus: "ready",
          includeReplayRelations: isReplayRelationsEnabled()
        });
        const chartTf = getChartTimeframeFromDom();
        const { education } = buildEducationForBundle(lastLoadedBundle, chartTf);
        renderStructurePointsHost(attachEducationPanelToViewModel(vm, education));
      }
    }
  });
  subscribeStructurePointSelection(() => {
  });
  bindEducationalUiMasterModes(() => {
    if (lastLoadedBundle) {
      const vm = presentReadyViewModelFromBundle(lastLoadedBundle);
      const chartTf = getChartTimeframeFromDom();
      const { education } = buildEducationForBundle(lastLoadedBundle, chartTf);
      renderResearchChart(lastLoadedBundle, attachEducationPanelToViewModel(vm, education));
    }
  });
  bindFinalReadingFlowPanelActions(() => {
    if (lastLoadedBundle) {
      const vm = presentReadyViewModelFromBundle(lastLoadedBundle);
      const chartTf = getChartTimeframeFromDom();
      const { education } = buildEducationForBundle(lastLoadedBundle, chartTf);
      renderResearchChart(lastLoadedBundle, attachEducationPanelToViewModel(vm, education));
    }
  });
}
if (typeof document !== "undefined") {
  bindUi();
  void loadAndRenderMarketStructureUi();
}
export {
  buildMarketStructureUiCacheKey,
  closedEvaluationBarIndex,
  isReplayRelationsEnabled,
  loadAndRenderMarketStructureUi
};
