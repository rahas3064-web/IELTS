-- 023_xp_badges: append-only XP ledger and badge definitions/unlocks.
-- Award amounts and unlock rules are not seeded. The app writes a row only
-- after a configured policy accepts a real completion.

create table xp_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  activity_type text not null,
  source_id uuid not null,
  base_xp integer not null,
  bonus_xp integer not null default 0,
  total_xp integer not null,
  created_at timestamptz not null default now(),
  constraint xp_ledger_type_valid check (activity_type in ('lesson', 'practice', 'placement_skill', 'mock_section')),
  constraint xp_ledger_base_positive check (base_xp > 0),
  constraint xp_ledger_bonus_nonneg check (bonus_xp >= 0),
  constraint xp_ledger_total_sum check (total_xp = base_xp + bonus_xp),
  constraint xp_ledger_source_unique unique (activity_type, source_id)
);
create index xp_ledger_user_idx on xp_ledger (user_id, created_at desc);

alter table xp_ledger enable row level security;

create table badge_definitions (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  category text not null,
  title_fa text not null,
  title_en text not null,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  constraint badge_definitions_category_valid check (category in ('skill', 'consistency', 'chapter', 'special')),
  constraint badge_definitions_titles_present check (btrim(title_fa) <> '' and btrim(title_en) <> '')
);

alter table badge_definitions enable row level security;

create table badge_unlocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  badge_id uuid not null references badge_definitions (id) on delete restrict,
  source_type text not null,
  source_id uuid not null,
  unlocked_at timestamptz not null default now(),
  constraint badge_unlocks_source_valid check (source_type in ('lesson', 'practice', 'placement_skill', 'mock_section')),
  constraint badge_unlocks_once unique (user_id, badge_id)
);
create index badge_unlocks_user_idx on badge_unlocks (user_id, unlocked_at desc);
create index badge_unlocks_badge_idx on badge_unlocks (badge_id);

alter table badge_unlocks enable row level security;
