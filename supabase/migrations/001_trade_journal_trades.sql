-- Trade Journal — trades table with RLS (run in Supabase SQL editor or CLI)

create extension if not exists "pgcrypto";

create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  symbol text not null check (symbol ~ '^[A-Z0-9]{2,20}$'),
  side text not null check (side in ('LONG', 'SHORT')),
  entry_datetime timestamptz not null,
  entry_price numeric(20, 8) not null check (entry_price > 0),
  take_profit numeric(20, 8) check (take_profit is null or take_profit > 0),
  stop_loss numeric(20, 8) check (stop_loss is null or stop_loss > 0),
  position_value numeric(20, 8) not null check (position_value > 0),
  leverage numeric(10, 4) check (leverage is null or leverage > 0),
  exit_datetime timestamptz,
  exit_price numeric(20, 8) check (exit_price is null or exit_price > 0),
  fees numeric(20, 8) not null default 0,
  funding numeric(20, 8) not null default 0,
  status text not null default 'DRAFT'
    check (status in ('DRAFT', 'OPEN', 'CLOSED', 'ANALYZED')),
  result_type text check (
    result_type is null
    or result_type in ('WIN', 'LOSS', 'BREAK_EVEN', 'UNKNOWN', 'AMBIGUOUS', 'UNRESOLVED')
  ),
  realized_pnl numeric(20, 8),
  simulated_pnl numeric(20, 8),
  simulated_result_type text check (
    simulated_result_type is null
    or simulated_result_type in ('WIN', 'LOSS', 'BREAK_EVEN', 'UNKNOWN', 'AMBIGUOUS', 'UNRESOLVED')
  ),
  simulated_exit_at timestamptz,
  simulated_exit_price numeric(20, 8),
  analysis_status text check (
    analysis_status is null
    or analysis_status in (
      'OK',
      'ENTRY_VALIDATION_REQUIRED',
      'AMBIGUOUS',
      'UNKNOWN',
      'UNRESOLVED',
      'DATA_ERROR'
    )
  ),
  risk_reward numeric(12, 6),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists trades_user_id_idx on public.trades (user_id);
create index if not exists trades_user_entry_idx on public.trades (user_id, entry_datetime desc);
create index if not exists trades_user_symbol_idx on public.trades (user_id, symbol);

create or replace function public.set_trades_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trades_updated_at on public.trades;
create trigger trades_updated_at
  before update on public.trades
  for each row execute function public.set_trades_updated_at();

alter table public.trades enable row level security;

create policy "trades_select_own"
  on public.trades for select
  using (auth.uid() = user_id);

create policy "trades_insert_own"
  on public.trades for insert
  with check (auth.uid() = user_id);

create policy "trades_update_own"
  on public.trades for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "trades_delete_own"
  on public.trades for delete
  using (auth.uid() = user_id);
