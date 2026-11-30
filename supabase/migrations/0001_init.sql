-- Smart Pantry: initial schema (Supabase Postgres, EU region).
-- Every household-owned table carries household_id with ON DELETE CASCADE, so deleting
-- a household removes all of its data (FR8.2). Row-level security is enabled on every
-- table with no policies (NFR6): the public REST API and the anon key read nothing; only
-- the API's own database connection (DATABASE_URL) reaches the data.

create extension if not exists pgcrypto;

-- FR1.3
create table households (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

-- FR1.2, FR1.3: one account = one household in this version.
create table household_members (
  user_id uuid primary key,
  household_id uuid not null references households (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index household_members_household_idx on household_members (household_id);

-- FR2.1-FR2.5, FR4.1
create table food_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  name_normalized text not null,
  category text not null check (category in (
    'dairy', 'meat_fish', 'fruit_vegetables', 'bakery', 'dry_goods',
    'canned', 'frozen', 'drinks', 'sauces_spices', 'other'
  )),
  quantity numeric not null check (quantity > 0),
  unit text not null check (unit in ('pcs', 'g', 'kg', 'ml', 'l', 'pack')),
  expiry_date date,
  location text check (location in ('fridge', 'freezer', 'pantry', 'other')),
  status text not null default 'active' check (status in ('active', 'consumed', 'discarded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index food_items_household_status_idx on food_items (household_id, status);
create index food_items_household_name_idx on food_items (household_id, name_normalized);

-- FR3.1, FR3.2, FR3.5, FR3.6
create table receipts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  status text not null default 'uploaded' check (status in (
    'uploaded', 'processing', 'ready', 'failed', 'confirmed', 'discarded'
  )),
  storage_path text,
  failure_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index receipts_household_idx on receipts (household_id);

-- FR3.3, FR3.4, NFR9
create table receipt_lines (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references receipts (id) on delete cascade,
  household_id uuid not null references households (id) on delete cascade,
  position int not null,
  name text not null,
  quantity numeric,
  unit text,
  price numeric,
  confidence numeric,
  suggested_category text
);
create index receipt_lines_receipt_idx on receipt_lines (receipt_id);

-- FR5.1, FR5.2, FR5.6
create table meal_suggestions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  servings int not null check (servings between 1 and 8),
  time_minutes int not null check (time_minutes in (15, 30, 60)),
  status text not null default 'pending' check (status in ('pending', 'ready', 'failed')),
  ideas jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index meal_suggestions_household_idx on meal_suggestions (household_id);

-- FR6.1
create table shopping_lists (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);
create index shopping_lists_household_idx on shopping_lists (household_id);

-- FR6.1-FR6.4
create table shopping_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references shopping_lists (id) on delete cascade,
  household_id uuid not null references households (id) on delete cascade,
  name text not null,
  name_normalized text not null,
  quantity numeric,
  unit text,
  checked boolean not null default false,
  stock_check_resolved boolean not null default false,
  created_at timestamptz not null default now()
);
create index shopping_items_list_idx on shopping_items (list_id);

-- FR7.2: counted once per user per plan.
create table subscription_intents (
  user_id uuid not null,
  household_id uuid not null references households (id) on delete cascade,
  plan text not null check (plan in ('premium', 'family')),
  created_at timestamptz not null default now(),
  primary key (user_id, plan)
);

-- FR9.1
create table events (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  user_id uuid not null,
  type text not null check (type in (
    'first_login', 'food_item_added', 'food_item_updated', 'food_item_consumed',
    'receipt_uploaded', 'receipt_confirmed', 'recipe_suggestion_generated',
    'recipe_suggestion_used', 'shopping_list_created', 'shopping_item_checked',
    'subscription_intent_clicked'
  )),
  created_at timestamptz not null default now()
);
create index events_user_type_created_idx on events (user_id, type, created_at);

-- NFR11
create table ai_usage (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  purpose text not null check (purpose in ('receipt', 'meal_ideas')),
  model text not null,
  input_tokens int not null,
  output_tokens int not null,
  created_at timestamptz not null default now()
);

-- NFR6: row-level security on, no policies.
alter table households enable row level security;
alter table household_members enable row level security;
alter table food_items enable row level security;
alter table receipts enable row level security;
alter table receipt_lines enable row level security;
alter table meal_suggestions enable row level security;
alter table shopping_lists enable row level security;
alter table shopping_items enable row level security;
alter table subscription_intents enable row level security;
alter table events enable row level security;
alter table ai_usage enable row level security;

-- NFR5: private bucket for receipt photos (Supabase Storage).
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;
