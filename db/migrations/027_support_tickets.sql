create table support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  subject text not null check (char_length(btrim(subject)) between 3 and 120),
  category text not null check (category in ('account', 'learning', 'subscription', 'other')),
  status text not null default 'waiting' check (status in ('waiting', 'answered', 'closed')),
  created_at timestamptz not null default now()
);

create index support_tickets_user_idx on support_tickets (user_id, created_at desc, id desc);
create index support_tickets_inbox_idx on support_tickets (status, created_at desc, id desc);

create table support_ticket_messages (
  id bigint generated always as identity primary key,
  ticket_id uuid not null references support_tickets (id) on delete cascade,
  author text not null check (author in ('learner', 'support')),
  message text not null check (char_length(btrim(message)) between 3 and 3000),
  created_at timestamptz not null default now()
);

create index support_ticket_messages_thread_idx on support_ticket_messages (ticket_id, id);

alter table support_tickets enable row level security;
alter table support_ticket_messages enable row level security;
