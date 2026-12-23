-- Versioned pilot catalogue. Legacy path, progress and XP tables are untouched.
create table curriculum_path_versions (
  id uuid primary key default gen_random_uuid(),
  curriculum_key text not null,
  version integer not null constraint curriculum_path_version_positive check (version > 0),
  skill_order text[] not null default array['speaking','listening','reading','writing']
    constraint curriculum_skill_order_valid check (skill_order = array['speaking','listening','reading','writing']),
  released boolean not null default false,
  unique (curriculum_key, version)
);
create unique index curriculum_one_released_path on curriculum_path_versions (curriculum_key) where released;

create table curriculum_lessons (
  key text primary key,
  skill text not null constraint curriculum_lesson_skill_valid check (skill in ('speaking','listening','reading','writing','grammar','vocabulary')),
  module_key text not null,
  unit_key text not null,
  integrated_topics text[] not null default '{}' constraint curriculum_integrated_topics_valid check (integrated_topics <@ array['grammar','vocabulary'])
);
create table curriculum_lesson_versions (
  id uuid primary key default gen_random_uuid(),
  lesson_key text not null references curriculum_lessons (key) on delete restrict,
  version integer not null constraint curriculum_lesson_version_positive check (version > 0),
  content jsonb not null constraint curriculum_content_object check (jsonb_typeof(content) = 'object'),
  content_hash text not null constraint curriculum_content_hash_valid check (content_hash ~ '^[0-9a-f]{64}$'),
  published_at timestamptz,
  unique (lesson_key, version)
);
create table curriculum_lesson_assets (
  lesson_version_id uuid not null references curriculum_lesson_versions (id) on delete cascade,
  asset_key text not null,
  media_id uuid not null references media_assets (id) on delete restrict,
  checksum text not null constraint curriculum_asset_checksum_valid check (checksum ~ '^[0-9a-f]{64}$'),
  approved_at timestamptz not null,
  primary key (lesson_version_id, asset_key)
);

create function guard_curriculum_lesson_version() returns trigger language plpgsql as $$
begin
  if tg_op <> 'INSERT' and old.published_at is not null then
    raise exception 'published curriculum version is immutable';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if new.published_at is not null then
    if tg_op = 'INSERT' then
      raise exception 'publish an existing curriculum draft with its approved assets';
    end if;
    if new.content is distinct from old.content or new.content_hash is distinct from old.content_hash then
      raise exception 'stage curriculum content changes before publication';
    end if;
    if new.lesson_key = 'lesson.speaking.part1.fluency-foundations' and exists (
      select 1 from unnest(array['a01_question','a02_restarts','a03_pause','a04_repair','a05_paraphrase']) required(id)
      where not exists (select 1 from jsonb_array_elements(new.content->'assets') a
        where a->>'id' = required.id and a->>'kind' = 'audio')
    ) then raise exception 'required Speaking pilot audio is missing'; end if;
    if jsonb_typeof(new.content->'assets') is distinct from 'array' or exists (
      select 1 from jsonb_array_elements(new.content->'assets') a
      where a->>'kind' = 'audio' and not exists (
        select 1 from curriculum_lesson_assets ca join media_assets m on m.id = ca.media_id
        where ca.lesson_version_id = new.id and ca.asset_key = a->>'id'
          and ca.checksum = a->>'checksum' and a->>'mime' = m.mime and m.kind = 'audio'
      )
    ) then raise exception 'required curriculum audio is missing or unapproved'; end if;
  end if;
  return new;
end $$;
create trigger curriculum_lesson_version_guard before insert or update or delete on curriculum_lesson_versions
  for each row execute function guard_curriculum_lesson_version();

create function guard_curriculum_lesson_asset() returns trigger language plpgsql as $$
declare parent_id uuid;
begin
  if tg_op = 'UPDATE' then
    if new.lesson_version_id <> old.lesson_version_id then
      raise exception 'curriculum asset belongs to a single version';
    end if;
  end if;
  if tg_op = 'DELETE' then parent_id := old.lesson_version_id; else parent_id := new.lesson_version_id; end if;
  perform 1 from curriculum_lesson_versions where id = parent_id for update;
  if exists (select 1 from curriculum_lesson_versions where id = parent_id and published_at is not null) then
    raise exception 'published curriculum assets are immutable';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger curriculum_lesson_asset_guard before insert or update or delete on curriculum_lesson_assets
  for each row execute function guard_curriculum_lesson_asset();

create table curriculum_stations (
  key text primary key,
  skill text not null constraint curriculum_station_skill_valid check (skill in ('speaking','listening','reading','writing','grammar','vocabulary')),
  title_fa text not null,
  title_en text not null
);
create table curriculum_path_stations (
  path_version_id uuid not null references curriculum_path_versions (id) on delete restrict,
  station_key text not null references curriculum_stations (key) on delete restrict,
  position integer not null constraint curriculum_position_positive check (position > 0),
  entitlement_tier text not null default 'free' constraint curriculum_entitlement_valid check (entitlement_tier in ('free','premium')),
  primary key (path_version_id, station_key),
  unique (path_version_id, position)
);
create table curriculum_station_mappings (
  path_version_id uuid not null,
  station_key text not null,
  exam_type text not null constraint curriculum_mapping_exam_type_valid check (exam_type in ('academic','general')),
  entry_variant text not null constraint curriculum_mapping_entry_valid check (entry_variant in ('recommended','revision','unassessed')),
  lesson_version_id uuid not null references curriculum_lesson_versions (id) on delete restrict,
  primary key (path_version_id, station_key, exam_type, entry_variant),
  foreign key (path_version_id, station_key) references curriculum_path_stations (path_version_id, station_key) on delete restrict
);
create table curriculum_prerequisites (
  path_version_id uuid not null,
  station_key text not null,
  requires_station_key text not null,
  constraint curriculum_prerequisite_distinct check (station_key <> requires_station_key),
  primary key (path_version_id, station_key, requires_station_key),
  foreign key (path_version_id, station_key) references curriculum_path_stations (path_version_id, station_key) on delete restrict,
  foreign key (path_version_id, requires_station_key) references curriculum_path_stations (path_version_id, station_key) on delete restrict
);

-- A prerequisite must point backwards in the path. This also excludes cycles
-- under concurrent writes. Edits to ordering require a new path version.
create function guard_curriculum_prerequisite() returns trigger language plpgsql as $$
begin
  if not exists (
    select 1 from curriculum_path_stations target join curriculum_path_stations required
      on required.path_version_id = target.path_version_id
    where target.path_version_id = new.path_version_id and target.station_key = new.station_key
      and required.station_key = new.requires_station_key and required.position < target.position
  ) then raise exception 'curriculum prerequisite must precede its dependent station'; end if;
  return new;
end $$;
create trigger curriculum_prerequisite_guard before insert or update on curriculum_prerequisites
  for each row execute function guard_curriculum_prerequisite();

create function guard_curriculum_station_order() returns trigger language plpgsql as $$
begin
  if new.position <> old.position then raise exception 'create a new curriculum path version to reorder stations'; end if;
  return new;
end $$;
create trigger curriculum_station_order_guard before update on curriculum_path_stations
  for each row execute function guard_curriculum_station_order();

-- Only an explicitly trusted audio assessment can establish an entry Band.
-- No migration backfills this table from the existing typed score pipeline.
create table curriculum_speaking_evidence (
  skill_attempt_id uuid primary key references placement_skill_attempts (id) on delete cascade,
  source text not null constraint curriculum_evidence_source_valid check (source in ('reviewed_audio','validated_audio_assessment')),
  band numeric(2,1) not null constraint curriculum_evidence_band_valid check (band between 0 and 9 and band * 2 = floor(band * 2)),
  assessment_version text not null constraint curriculum_assessment_version_present check (btrim(assessment_version) <> ''),
  verified_at timestamptz not null
);
create table curriculum_executions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  path_version_id uuid not null,
  station_key text not null,
  lesson_version_id uuid not null references curriculum_lesson_versions (id) on delete restrict,
  exam_type text not null constraint curriculum_execution_exam_type_valid check (exam_type in ('academic','general')),
  entry_status text not null constraint curriculum_execution_entry_valid check (entry_status in (
    'assessed_in_range','assessed_revision','unassessed_missing_speaking','unassessed_skipped'
  )),
  entry_policy_version integer not null constraint curriculum_entry_policy_positive check (entry_policy_version > 0),
  assessment_id uuid references placement_attempts (id) on delete set null,
  completion_policy_version integer not null constraint curriculum_completion_policy_positive check (completion_policy_version > 0),
  question_id text not null constraint curriculum_question_id_present check (btrim(question_id) <> ''),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  foreign key (path_version_id, station_key) references curriculum_path_stations (path_version_id, station_key) on delete restrict
);
create unique index curriculum_one_open_execution on curriculum_executions
  (user_id, path_version_id, station_key) where completed_at is null;
create index curriculum_execution_progress on curriculum_executions
  (user_id, path_version_id, station_key) where completed_at is not null;
create table curriculum_start_requests (
  user_id uuid not null references users (id) on delete cascade,
  request_key text not null constraint curriculum_request_key_length_valid check (char_length(request_key) between 1 and 128),
  station_key text not null,
  entry_mode text not null,
  execution_id uuid not null references curriculum_executions (id) on delete cascade,
  primary key (user_id, request_key)
);
create index curriculum_asset_media_idx on curriculum_lesson_assets (media_id);
create index curriculum_path_station_key_idx on curriculum_path_stations (station_key);
create index curriculum_mapping_lesson_idx on curriculum_station_mappings (lesson_version_id);
create index curriculum_required_station_idx on curriculum_prerequisites (path_version_id, requires_station_key);
create index curriculum_execution_user_idx on curriculum_executions (user_id);
create index curriculum_execution_station_idx on curriculum_executions (path_version_id, station_key);
create index curriculum_execution_lesson_idx on curriculum_executions (lesson_version_id);
create index curriculum_execution_assessment_idx on curriculum_executions (assessment_id);
create index curriculum_start_execution_idx on curriculum_start_requests (execution_id);

create function guard_curriculum_execution_identity() returns trigger language plpgsql as $$
begin
  if row(new.id, new.user_id, new.path_version_id, new.station_key, new.lesson_version_id, new.exam_type,
         new.entry_status, new.entry_policy_version, new.completion_policy_version, new.question_id, new.created_at)
     is distinct from
     row(old.id, old.user_id, old.path_version_id, old.station_key, old.lesson_version_id, old.exam_type,
         old.entry_status, old.entry_policy_version, old.completion_policy_version, old.question_id, old.created_at)
     or (new.assessment_id is not null and new.assessment_id is distinct from old.assessment_id) then
    raise exception 'curriculum execution identity is immutable';
  end if;
  return new;
end $$;
create trigger curriculum_execution_identity_guard before update on curriculum_executions
  for each row execute function guard_curriculum_execution_identity();

alter table curriculum_path_versions enable row level security;
alter table curriculum_lessons enable row level security;
alter table curriculum_lesson_versions enable row level security;
alter table curriculum_lesson_assets enable row level security;
alter table curriculum_stations enable row level security;
alter table curriculum_path_stations enable row level security;
alter table curriculum_station_mappings enable row level security;
alter table curriculum_prerequisites enable row level security;
alter table curriculum_speaking_evidence enable row level security;
alter table curriculum_executions enable row level security;
alter table curriculum_start_requests enable row level security;
