-- ActionGate production schema for Supabase Postgres.
-- Public tables are RLS-protected; privileged mutations run through the API.

create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create type public.app_role as enum ('admin', 'reviewer', 'agent');
create type public.session_status as enum ('active', 'frozen');
create type public.action_status as enum ('allowed', 'pending', 'approved', 'denied', 'blocked', 'executed');
create type public.audit_event as enum ('INTERCEPTED', 'ALLOWED', 'BLOCKED', 'APPROVED', 'DENIED', 'EXECUTED', 'TAMPER_DETECTED', 'SESSION_KILLED');

create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  email text not null,
  password_hash text,
  role public.app_role not null default 'reviewer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.policies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.users(id) on delete cascade,
  max_single_spend integer not null default 450 check (max_single_spend > 0),
  max_session_spend integer not null default 500 check (max_session_spend > 0),
  max_emails_per_min integer not null default 3 check (max_emails_per_min > 0),
  blocked_domains text[] not null default array['xyz.com', 'evil.example'],
  sensitive_files text[] not null default array['PAN.pdf', '.env'],
  require_approval_for text[] not null default array['wallet.transfer', 'email.send'],
  policy_document jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.agent_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  status public.session_status not null default 'active',
  spent_so_far integer not null default 0 check (spent_so_far >= 0),
  actions_count integer not null default 0 check (actions_count >= 0),
  source_text text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.action_requests (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.agent_sessions(id) on delete cascade,
  tool_name text not null,
  args_json jsonb not null,
  args_hash text not null check (args_hash ~ '^[a-f0-9]{64}$'),
  risk_score integer not null check (risk_score between 0 and 100),
  preview_text text not null,
  reasons text[] not null default '{}',
  status public.action_status not null,
  approval_nonce text unique,
  nonce_used_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint approved_request_has_receipt check (
    status not in ('approved', 'executed') or
    (approval_nonce is not null and expires_at is not null)
  )
);

create table public.audit_ledger (
  id bigint generated always as identity primary key,
  action_request_id uuid references public.action_requests(id) on delete restrict,
  event_type public.audit_event not null,
  payload_json jsonb not null,
  prev_hash text not null,
  current_hash text not null unique,
  created_at timestamptz not null default clock_timestamp()
);

create index agent_sessions_user_created_idx on public.agent_sessions(user_id, created_at desc);
create index action_requests_session_created_idx on public.action_requests(session_id, created_at desc);
create index action_requests_status_expiry_idx on public.action_requests(status, expires_at);
create index audit_ledger_request_created_idx on public.audit_ledger(action_request_id, created_at desc);

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger users_updated_at before update on public.users
for each row execute function private.set_updated_at();
create trigger policies_updated_at before update on public.policies
for each row execute function private.set_updated_at();
create trigger sessions_updated_at before update on public.agent_sessions
for each row execute function private.set_updated_at();
create trigger requests_updated_at before update on public.action_requests
for each row execute function private.set_updated_at();

create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', ''), coalesce(new.email, ''));
  insert into public.policies (user_id) values (new.id);
  return new;
end;
$$;
revoke all on function private.handle_new_auth_user() from public, anon, authenticated;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_auth_user();

create or replace function private.hash_audit_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  prior text;
begin
  perform pg_advisory_xact_lock(hashtext('actiongate_audit_ledger'));
  select current_hash into prior from public.audit_ledger order by id desc limit 1;
  new.prev_hash := coalesce(prior, 'GENESIS');
  new.current_hash := encode(extensions.digest(
    concat_ws('|', new.action_request_id::text, new.event_type::text,
      new.payload_json::text, new.prev_hash, new.created_at::text), 'sha256'), 'hex');
  return new;
end;
$$;
revoke all on function private.hash_audit_entry() from public, anon, authenticated;

create trigger hash_audit_entry
before insert on public.audit_ledger
for each row execute function private.hash_audit_entry();

create or replace function private.prevent_audit_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_ledger is append-only';
end;
$$;
create trigger audit_ledger_append_only
before update or delete on public.audit_ledger
for each row execute function private.prevent_audit_mutation();

create or replace function public.consume_approval_nonce(
  p_request_id uuid,
  p_nonce text,
  p_args_hash text
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  changed integer;
begin
  update public.action_requests ar
  set nonce_used_at = clock_timestamp(), status = 'executed'
  where ar.id = p_request_id
    and ar.approval_nonce = p_nonce
    and ar.args_hash = p_args_hash
    and ar.status = 'approved'
    and ar.nonce_used_at is null
    and ar.expires_at > clock_timestamp()
    and exists (
      select 1 from public.agent_sessions s
      where s.id = ar.session_id and s.status = 'active'
        and s.user_id = (select auth.uid())
    );
  get diagnostics changed = row_count;
  return changed = 1;
end;
$$;
revoke all on function public.consume_approval_nonce(uuid, text, text) from public, anon;
grant execute on function public.consume_approval_nonce(uuid, text, text) to authenticated, service_role;

alter table public.users enable row level security;
alter table public.policies enable row level security;
alter table public.agent_sessions enable row level security;
alter table public.action_requests enable row level security;
alter table public.audit_ledger enable row level security;

create policy users_select_self on public.users for select to authenticated
using ((select auth.uid()) = id);
create policy users_update_self on public.users for update to authenticated
using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy policies_select_self on public.policies for select to authenticated
using ((select auth.uid()) = user_id);
create policy policies_update_self on public.policies for update to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy sessions_select_self on public.agent_sessions for select to authenticated
using ((select auth.uid()) = user_id);
create policy sessions_insert_self on public.agent_sessions for insert to authenticated
with check ((select auth.uid()) = user_id);
create policy sessions_update_self on public.agent_sessions for update to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy requests_select_self on public.action_requests for select to authenticated
using (exists (select 1 from public.agent_sessions s where s.id = session_id and s.user_id = (select auth.uid())));
create policy requests_insert_self on public.action_requests for insert to authenticated
with check (exists (select 1 from public.agent_sessions s where s.id = session_id and s.user_id = (select auth.uid())));
create policy requests_update_reviewer on public.action_requests for update to authenticated
using (
  exists (select 1 from public.agent_sessions s where s.id = session_id and s.user_id = (select auth.uid()))
  and exists (select 1 from public.users u where u.id = (select auth.uid()) and u.role in ('admin', 'reviewer'))
)
with check (exists (select 1 from public.agent_sessions s where s.id = session_id and s.user_id = (select auth.uid())));

create policy ledger_select_self on public.audit_ledger for select to authenticated
using (
  action_request_id is not null and exists (
    select 1 from public.action_requests ar
    join public.agent_sessions s on s.id = ar.session_id
    where ar.id = action_request_id and s.user_id = (select auth.uid())
  )
);

grant usage on schema public to authenticated, service_role;
grant select on public.users, public.policies, public.agent_sessions, public.action_requests, public.audit_ledger to authenticated;
grant update (name) on public.users to authenticated;
grant update on public.policies to authenticated;
grant insert, update on public.agent_sessions, public.action_requests to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'action_requests'
  ) then
    alter publication supabase_realtime add table public.action_requests;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'audit_ledger'
  ) then
    alter publication supabase_realtime add table public.audit_ledger;
  end if;
end $$;
