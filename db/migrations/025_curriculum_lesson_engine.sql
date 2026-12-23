-- Isolated Speaking pilot. No legacy progress, assessment or media changes.
create table curriculum_activity_progress (
  execution_id uuid not null references curriculum_executions (id) on delete cascade,
  activity_key text not null,
  response jsonb not null constraint curriculum_progress_response_object check (jsonb_typeof(response) = 'object'),
  primary key (execution_id, activity_key)
);

create table curriculum_recordings (
  id uuid primary key default gen_random_uuid(),
  execution_id uuid not null references curriculum_executions (id) on delete cascade,
  slot text not null constraint curriculum_recording_slot_valid check (slot in ('r01_first','r02_repeat')),
  request_key text not null,
  digest text not null constraint curriculum_recording_digest_valid check (digest ~ '^[0-9a-f]{64}$'),
  mime text not null constraint curriculum_recording_mime_valid check (mime in ('audio/webm','audio/mp4')),
  duration_ms integer not null constraint curriculum_recording_duration_valid check (duration_ms between 1 and 61000),
  first_recording_id uuid references curriculum_recordings (id) on delete cascade,
  audio bytea,
  expires_at timestamptz not null,
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint curriculum_recording_dependency_valid check ((slot = 'r02_repeat') = (first_recording_id is not null)),
  constraint curriculum_recording_body_valid check (
    (removed_at is not null and audio is null) or
    (removed_at is null and audio is not null and octet_length(audio) between 1 and 3145728)
  ),
  unique (execution_id, request_key)
);
create unique index curriculum_active_recording_slot on curriculum_recordings (execution_id, slot) where removed_at is null;
create index curriculum_recording_first_fk on curriculum_recordings (first_recording_id);
create index curriculum_recording_expiry on curriculum_recordings (expires_at) where removed_at is null;

create table curriculum_completion_receipts (
  execution_id uuid primary key references curriculum_executions (id) on delete cascade,
  next_station_key text,
  next_reason text,
  created_at timestamptz not null default now()
);

alter table curriculum_activity_progress enable row level security;
alter table curriculum_recordings enable row level security;
alter table curriculum_completion_receipts enable row level security;
