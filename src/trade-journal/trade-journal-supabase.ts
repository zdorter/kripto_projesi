import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import type { TradeRecord } from "./trade-journal-types";
import {
  tradeFromDbRow,
  tradeToDbInsert,
  tradeToDbUpdate,
  type TradeRowDb,
} from "./trade-journal-db-mapper";

export interface TradeJournalConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export function readConfigFromWindow(): TradeJournalConfig | null {
  const w = globalThis as typeof globalThis & {
    TRADE_JOURNAL_CONFIG?: TradeJournalConfig;
  };
  const c = w.TRADE_JOURNAL_CONFIG;
  if (!c?.supabaseUrl?.trim() || !c?.supabaseAnonKey?.trim()) {
    return null;
  }
  return {
    supabaseUrl: c.supabaseUrl.trim(),
    supabaseAnonKey: c.supabaseAnonKey.trim(),
  };
}

export function createTradeJournalClient(
  config: TradeJournalConfig
): SupabaseClient {
  return createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

export async function fetchAllTrades(
  client: SupabaseClient
): Promise<TradeRecord[]> {
  const { data, error } = await client
    .from("trades")
    .select("*")
    .order("entry_datetime", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }
  return (data as TradeRowDb[]).map(tradeFromDbRow);
}

export async function insertTrade(
  client: SupabaseClient,
  userId: string,
  trade: Omit<TradeRecord, "createdAt" | "updatedAt">
): Promise<TradeRecord> {
  const row = tradeToDbInsert(trade, userId);
  const { data, error } = await client
    .from("trades")
    .insert(row)
    .select("*")
    .single();
  if (error) {
    throw new Error(error.message);
  }
  return tradeFromDbRow(data as TradeRowDb);
}

export async function updateTrade(
  client: SupabaseClient,
  id: string,
  patch: Partial<TradeRecord>
): Promise<TradeRecord> {
  const row = tradeToDbUpdate(patch);
  const { data, error } = await client
    .from("trades")
    .update(row)
    .eq("id", id)
    .select("*")
    .single();
  if (error) {
    throw new Error(error.message);
  }
  return tradeFromDbRow(data as TradeRowDb);
}

export async function deleteTrade(
  client: SupabaseClient,
  id: string
): Promise<void> {
  const { error } = await client.from("trades").delete().eq("id", id);
  if (error) {
    throw new Error(error.message);
  }
}

export type AuthState =
  | { status: "loading" }
  | { status: "signed_out" }
  | { status: "signed_in"; user: User };

export function subscribeAuth(
  client: SupabaseClient,
  onChange: (state: AuthState) => void
): () => void {
  onChange({ status: "loading" });
  const { data: sub } = client.auth.onAuthStateChange((_event, session) => {
    if (session?.user) {
      onChange({ status: "signed_in", user: session.user });
    } else {
      onChange({ status: "signed_out" });
    }
  });
  return () => sub.subscription.unsubscribe();
}
