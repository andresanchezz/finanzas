-- Esquema completo para Control Financiero en Supabase (PostgreSQL + RLS)
-- Ejecuta este archivo una vez en el SQL Editor de tu proyecto Supabase.

create extension if not exists pgcrypto;

-- 1. Configuración por usuario
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  default_usd_rate numeric(14, 4) not null default 4200 check (default_usd_rate > 0),
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  updated_at timestamptz not null default now()
);

-- 2. Cuentas (Bancos y Tarjetas de crédito)
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('bank', 'credit_card')),
  currency text not null default 'COP' check (currency in ('COP', 'USD')),
  color text not null default '#2E5E4E',
  initial_balance numeric(18, 2) not null default 0,
  initial_exchange_rate numeric(14, 4),
  sort_order integer not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

-- 3. Categorías
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('expense', 'income')),
  color text not null default '#5E6B73',
  sort_order integer not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

-- 4. Subcategorías
create table if not exists public.subcategories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  name text not null,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

-- 5. Reglas de movimientos automáticos
create table if not exists public.recurring_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('expense', 'income', 'transfer')),
  account_id uuid not null references public.accounts(id) on delete cascade,
  destination_account_id uuid references public.accounts(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  subcategory_id uuid references public.subcategories(id) on delete set null,
  description text not null,
  currency text not null default 'COP' check (currency in ('COP', 'USD')),
  amount numeric(18, 2) not null check (amount > 0),
  exchange_rate numeric(14, 4),
  original_usd_amount numeric(18, 2),
  amount_cop numeric(18, 2) not null check (amount_cop >= 0),
  destination_amount numeric(18, 2),
  frequency text not null check (frequency in ('weekly', 'biweekly', 'monthly')),
  day_of_month integer check (day_of_month between 1 and 31),
  day_of_week integer check (day_of_week between 0 and 6),
  next_run_date date not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 6. Movimientos (gastos, ingresos, transferencias)
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('expense', 'income', 'transfer')),
  account_id uuid not null references public.accounts(id) on delete cascade,
  destination_account_id uuid references public.accounts(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  subcategory_id uuid references public.subcategories(id) on delete set null,
  description text not null default '',
  date date not null,
  currency text not null default 'COP' check (currency in ('COP', 'USD')),
  amount numeric(18, 2) not null check (amount > 0),
  exchange_rate numeric(14, 4),
  original_usd_amount numeric(18, 2),
  amount_cop numeric(18, 2) not null check (amount_cop >= 0),
  destination_amount numeric(18, 2),
  recurring_rule_id uuid references public.recurring_rules(id) on delete set null,
  scheduled_date date,
  is_automatic boolean not null default false,
  created_at timestamptz not null default now()
);

-- 7. Deudas (recordatorios breves de "Me deben" / "Debo", aparte de saldos bancarios)
create table if not exists public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  direction text not null check (direction in ('owed_to_me', 'i_owe')),
  person text not null,
  note text not null default '',
  currency text not null default 'COP' check (currency in ('COP', 'USD')),
  amount numeric(18, 2) not null check (amount > 0),
  paid_amount numeric(18, 2) not null default 0 check (paid_amount >= 0),
  payment_history jsonb not null default '[]'::jsonb,
  date date not null default current_date,
  settled boolean not null default false,
  settled_at timestamptz,
  created_at timestamptz not null default now()
);

-- Índices para consultas rápidas
create index if not exists idx_accounts_user on public.accounts (user_id, archived, sort_order);
create index if not exists idx_categories_user on public.categories (user_id, type, archived, sort_order);
create index if not exists idx_subcategories_category on public.subcategories (category_id, archived);
create index if not exists idx_recurring_user_next on public.recurring_rules (user_id, active, next_run_date);
create index if not exists idx_transactions_user_date on public.transactions (user_id, date desc, created_at desc);
create index if not exists idx_transactions_account on public.transactions (user_id, account_id, date desc);
create index if not exists idx_transactions_dest_account on public.transactions (user_id, destination_account_id, date desc);
create index if not exists idx_debts_user on public.debts (user_id, settled, created_at desc);

-- Evita duplicación de movimientos automáticos si la app se abre en 2 dispositivos a la vez
create unique index if not exists idx_transactions_recurring_unique
  on public.transactions (recurring_rule_id, scheduled_date)
  where recurring_rule_id is not null and scheduled_date is not null;

-- Row Level Security (RLS)
alter table public.user_settings enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.subcategories enable row level security;
alter table public.recurring_rules enable row level security;
alter table public.transactions enable row level security;
alter table public.debts enable row level security;

-- Políticas de acceso: cada usuario solo lee y escribe sus propios registros
drop policy if exists "user_settings_own" on public.user_settings;
create policy "user_settings_own" on public.user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "accounts_own" on public.accounts;
create policy "accounts_own" on public.accounts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "categories_own" on public.categories;
create policy "categories_own" on public.categories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "subcategories_own" on public.subcategories;
create policy "subcategories_own" on public.subcategories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "recurring_rules_own" on public.recurring_rules;
create policy "recurring_rules_own" on public.recurring_rules
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "transactions_own" on public.transactions;
create policy "transactions_own" on public.transactions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "debts_own" on public.debts;
create policy "debts_own" on public.debts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

notify pgrst, 'reload schema';
