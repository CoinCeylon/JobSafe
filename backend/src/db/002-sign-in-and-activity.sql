-- For a database made before 14 Dec 2026. Run once in Supabase: SQL Editor -> paste -> Run.
-- (schema.sql already has all of this for a new database.)
alter table job_orders add column if not exists review_note text;

create table if not exists activity (
  n bigint primary key,
  at bigint not null,
  actor_role text not null, actor_pkh text,
  action text not null, subject text not null,
  licence_no text, note text, tx_hash text,
  prev_hash text not null, hash text not null
);
alter table activity enable row level security;
grant select, insert on activity to service_role;
revoke update, delete, truncate on activity from service_role;
