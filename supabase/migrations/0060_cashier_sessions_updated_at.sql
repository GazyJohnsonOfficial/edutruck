-- 0060_cashier_sessions_updated_at.sql
-- cashier_sessions has trigger cashier_sessions_touch (app.touch_updated_at) from 0005_finance.sql
-- but omitted the updated_at column. Add it so closing/updating cashier sessions succeeds.

begin;

alter table public.cashier_sessions
  add column if not exists updated_at timestamptz not null default now();

commit;
