-- Keep onboarding requirements scoped to registrations made by the new flow.
create table pending_account_completions (
  user_id uuid primary key references users (id) on delete cascade
);
alter table pending_account_completions enable row level security;

create table auth_flow_grants (
  token_hash text primary key,
  purpose text not null,
  phone text not null,
  user_id uuid references users (id) on delete cascade,
  expires_at timestamptz not null,
  constraint auth_flow_grants_purpose_valid check (purpose in ('signup', 'recovery')),
  constraint auth_flow_grants_recovery_user_required check ((purpose = 'recovery') = (user_id is not null))
);
create index auth_flow_grants_expiry_idx on auth_flow_grants (expires_at);
create index auth_flow_grants_user_idx on auth_flow_grants (user_id);
alter table auth_flow_grants enable row level security;

alter table otp_codes drop constraint otp_codes_purpose_valid;
alter table otp_codes add constraint otp_codes_purpose_valid
  check (purpose in ('login', 'signup', 'recovery', 'verify_phone', 'credentials', 'change_phone', 'delete_account', 'admin_login'));
alter table otp_locks drop constraint otp_locks_purpose_valid;
alter table otp_locks add constraint otp_locks_purpose_valid
  check (purpose in ('login', 'signup', 'recovery', 'verify_phone', 'credentials', 'change_phone', 'delete_account', 'admin_login'));
