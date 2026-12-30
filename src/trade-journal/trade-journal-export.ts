import type { TradeRecord } from "./trade-journal-types";
import { tradeFromDbRow, type TradeRowDb } from "./trade-journal-db-mapper";

export const TRADE_JOURNAL_EXPORT_VERSION = 1;

export interface TradeJournalExportFile {
  version: number;
  exportedAt: string;
  trades: TradeRecord[];
}

const FORBIDDEN_KEYS = /token|secret|password|service.?role|authorization/i;

export function tradesToExportJson(trades: TradeRecord[]): string {
  const payload: TradeJournalExportFile = {
    version: TRADE_JOURNAL_EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    trades: trades.map(stripUserForExport),
  };
  return JSON.stringify(payload, null, 2);
}

function stripUserForExport(t: TradeRecord): TradeRecord {
  return { ...t, userId: "" };
}

export function tradesToCsv(trades: TradeRecord[]): string {
  const headers = [
    "id",
    "symbol",
    "side",
    "entry_datetime",
    "entry_price",
    "take_profit",
    "stop_loss",
    "position_value",
    "leverage",
    "exit_datetime",
    "exit_price",
    "fees",
    "funding",
    "status",
    "result_type",
    "realized_pnl",
    "simulated_pnl",
    "simulated_result_type",
    "notes",
  ];
  const rows = trades.map((t) =>
    [
      t.id,
      t.symbol,
      t.side,
      t.entryDatetime,
      t.entryPrice,
      t.takeProfit ?? "",
      t.stopLoss ?? "",
      t.positionValue,
      t.leverage ?? "",
      t.exitDatetime ?? "",
      t.exitPrice ?? "",
      t.fees,
      t.funding,
      t.status,
      t.resultType ?? "",
      t.realizedPnl ?? "",
      t.simulatedPnl ?? "",
      t.simulatedResultType ?? "",
      (t.notes ?? "").replace(/"/g, '""'),
    ]
      .map((v) => `"${String(v)}"`)
      .join(",")
  );
  return [headers.join(","), ...rows].join("\n");
}

export interface ImportResult {
  trades: TradeRecord[];
  duplicates: string[];
  errors: string[];
}

export function parseImportJson(
  text: string,
  options?: { existingIds?: Set<string> }
): ImportResult {
  const errors: string[] = [];
  const duplicates: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { trades: [], duplicates: [], errors: ["Geçersiz JSON"] };
  }
  if (parsed && typeof parsed === "object") {
    for (const key of Object.keys(parsed)) {
      if (FORBIDDEN_KEYS.test(key)) {
        return {
          trades: [],
          duplicates: [],
          errors: ["Dosyada yasak alan adı tespit edildi"],
        };
      }
    }
  }
  const existing = options?.existingIds ?? new Set<string>();
  let list: unknown[] = [];
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (
    parsed &&
    typeof parsed === "object" &&
    Array.isArray((parsed as TradeJournalExportFile).trades)
  ) {
    list = (parsed as TradeJournalExportFile).trades;
  } else {
    return { trades: [], duplicates: [], errors: ["Beklenen trades dizisi yok"] };
  }

  const trades: TradeRecord[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") {
      errors.push("Geçersiz kayıt atlandı");
      continue;
    }
    const raw = item as Record<string, unknown>;
    const id = String(raw.id ?? "");
    if (id && existing.has(id)) {
      duplicates.push(id);
      continue;
    }
    try {
      const row = camelToSnakeRow(raw);
      trades.push(tradeFromDbRow(row as TradeRowDb));
    } catch {
      errors.push(`Kayıt okunamadı: ${id || "?"}`);
    }
  }
  return { trades, duplicates, errors };
}

function camelToSnakeRow(raw: Record<string, unknown>): TradeRowDb {
  const g = (a: string, b: string) => raw[a] ?? raw[b];
  return {
    id: String(g("id", "id")),
    user_id: String(g("userId", "user_id") ?? ""),
    symbol: String(g("symbol", "symbol")),
    side: String(g("side", "side")),
    entry_datetime: String(g("entryDatetime", "entry_datetime")),
    entry_price: g("entryPrice", "entry_price") as string | number,
    take_profit: (g("takeProfit", "take_profit") as string | number | null) ?? null,
    stop_loss: (g("stopLoss", "stop_loss") as string | number | null) ?? null,
    position_value: g("positionValue", "position_value") as string | number,
    leverage: (g("leverage", "leverage") as string | number | null) ?? null,
    exit_datetime: (g("exitDatetime", "exit_datetime") as string | null) ?? null,
    exit_price: (g("exitPrice", "exit_price") as string | number | null) ?? null,
    fees: (g("fees", "fees") as string | number) ?? 0,
    funding: (g("funding", "funding") as string | number) ?? 0,
    status: String(g("status", "status") ?? "DRAFT"),
    result_type: (g("resultType", "result_type") as string | null) ?? null,
    realized_pnl: (g("realizedPnl", "realized_pnl") as string | number | null) ?? null,
    simulated_pnl: (g("simulatedPnl", "simulated_pnl") as string | number | null) ?? null,
    simulated_result_type:
      (g("simulatedResultType", "simulated_result_type") as string | null) ?? null,
    simulated_exit_at:
      (g("simulatedExitAt", "simulated_exit_at") as string | null) ?? null,
    simulated_exit_price:
      (g("simulatedExitPrice", "simulated_exit_price") as string | number | null) ??
      null,
    analysis_status:
      (g("analysisStatus", "analysis_status") as string | null) ?? null,
    risk_reward: (g("riskReward", "risk_reward") as string | number | null) ?? null,
    notes: (g("notes", "notes") as string | null) ?? null,
    created_at: String(g("createdAt", "created_at") ?? new Date().toISOString()),
    updated_at: String(g("updatedAt", "updated_at") ?? new Date().toISOString()),
  };
}
