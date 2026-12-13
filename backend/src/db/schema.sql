-- JobSafe off-chain data (Supabase / Postgres).
-- Run once in Supabase: SQL Editor → paste → Run.
-- RLS is ON with no policies: only the backend (service_role key) can read/write.
-- The chain is the source of truth for statuses; these tables are details + cache.

create table if not exists agencies (
  licence_no text primary key,
  name text not null,
  pkh text,
  address text,
  status text default 'Pending',        -- Pending until the mint tx is submitted
  expires_at bigint,                     -- POSIX ms
  details_json jsonb,
  details_hash text,
  token_unit text,
  tx_hash text
);

create table if not exists job_orders (
  id text primary key,
  licence_no text references agencies,
  employer text, country text, job_title text,
  salary numeric, currency text,
  fee_cap numeric,                       -- LKR, as advertised
  fee_lovelace bigint,                   -- demo escrow amount in test ADA (lovelace)
  details_json jsonb, details_hash text,
  status text default 'Pending',
  expires_at bigint,
  token_unit text, tx_hash text,
  review_note text                       -- why SLBFE rejected it (shown to the agency only)
);

create table if not exists escrows (
  id text primary key,
  job_order_id text references job_orders,
  worker_pkh text, worker_address text,
  agency_pkh text,
  fee bigint, visa_share_bps int, deadline bigint,
  stage text default 'Pending',          -- Pending → Funded → VisaIssued → Departed | Refunded | Resolved
  commitment text,                       -- Midnight `inner` = H(secret, escrowId); never the secret itself
  midnight_tx text,                      -- SLBFE register(inner, agencyId) tx on Midnight
  utxo_ref text,
  tx_hashes jsonb default '[]'
);

create table if not exists complaints (
  id uuid primary key default gen_random_uuid(),
  licence_no text references agencies,
  category text, body text, midnight_tx text,
  created_at timestamptz default now()
);

create table if not exists bot_checks (
  id uuid primary key default gen_random_uuid(),
  verdict text, extracted jsonb,
  created_at timestamptz default now()
);

-- Who did what, and when. Rows are only added; each carries the hash of the row before it.
create table if not exists activity (
  n bigint primary key,
  at bigint not null,                    -- POSIX ms
  actor_role text not null, actor_pkh text,
  action text not null, subject text not null,
  licence_no text, note text, tx_hash text,
  prev_hash text not null, hash text not null
);

-- The Data API does not expose new tables automatically: grant the backend's
-- service_role only. anon/authenticated get nothing; RLS stays on.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;

-- The log can be read and added to, not changed, even by the backend.
revoke update, delete, truncate on activity from service_role;

alter table agencies enable row level security;
alter table job_orders enable row level security;
alter table escrows enable row level security;
alter table complaints enable row level security;
alter table bot_checks enable row level security;
alter table activity enable row level security;
