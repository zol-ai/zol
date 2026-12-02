-- Texts on the support line, one row per message in either direction.
-- A thread is every row for one peer_number; there is no thread table.

create table if not exists text_messages (
  id           bigserial primary key,
  -- Twilio's MessageSid for an inbound text. Null for our replies, which go
  -- back in the webhook response and never get a SID of their own here.
  message_sid  text unique,
  peer_number  text not null,                  -- the other person, E.164
  direction    text not null check (direction in ('inbound', 'outbound')),
  body         text not null,
  -- 'keyword' is STOP/START/HELP and the fixed reply to it.
  kind         text not null default 'message' check (kind in ('message', 'keyword')),
  -- Set on an inbound text the agent could not fully handle: someone asked
  -- for a person, or asked about an account. Cleared from the dashboard.
  needs_human  boolean not null default false,
  at           timestamptz not null default now()
);

create index if not exists text_messages_peer_at_idx on text_messages (peer_number, at);
create index if not exists text_messages_needs_human_idx on text_messages (at) where needs_human;

-- STOP and START received by text. Append-only: the latest row for a number
-- is its state, and the rows are the evidence of when it changed. Opt-ins
-- given on the web form or on a call are logged by the web app
-- (sms_consent_events in its own database); this is only the keyword trail.
create table if not exists text_consent_events (
  id      bigserial primary key,
  phone   text not null,
  event   text not null check (event in ('opt_in', 'opt_out')),
  at      timestamptz not null default now()
);

create index if not exists text_consent_events_phone_at_idx on text_consent_events (phone, at);
