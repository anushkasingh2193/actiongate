-- ActionGate multi-workspace control plane.
-- Connector secrets are stored as encrypted ciphertext only; plaintext never
-- belongs in Postgres or client responses.

create type public.workspace_role as enum ('admin', 'reviewer', 'developer', 'auditor');
create type public.workspace_mode as enum ('enforce', 'shadow');
create type public.connector_status as enum ('needs_configuration', 'connected', 'error', 'disabled');

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  mode public.workspace_mode not null default 'shadow',
  created_by uuid not null references public.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role public.workspace_role not null default 'developer',
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table public.api_keys (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  key_prefix text not null,
  key_hash text not null unique check (key_hash ~ '^[a-f0-9]{64}$'),
  scopes text[] not null default array['actions:intercept'],
  expires_at timestamptz not null,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_by uuid not null references public.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table public.integrations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  provider text not null,
  name text not null,
  status public.connector_status not null default 'needs_configuration',
  permissions text[] not null default '{}',
  encrypted_config text,
  connected_by uuid references public.users(id) on delete set null,
  last_tested_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, provider, name)
);

create table public.notification_channels (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  channel_type text not null,
  name text not null,
  status public.connector_status not null default 'needs_configuration',
  encrypted_config text,
  allow_interactive_approval boolean not null default false,
  last_tested_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.policy_templates (
  key text primary key,
  name text not null,
  description text not null,
  document jsonb not null,
  is_system boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.policy_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  policy_id uuid references public.policies(id) on delete set null,
  version integer not null check (version > 0),
  document jsonb not null,
  created_by uuid not null references public.users(id) on delete restrict,
  rollback_of uuid references public.policy_versions(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (workspace_id, version)
);

create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null,
  severity text not null check (severity in ('low','medium','high','critical')),
  status text not null default 'open' check (status in ('open','investigating','resolved')),
  session_id uuid references public.agent_sessions(id) on delete set null,
  summary text not null default '',
  assigned_to uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index workspace_members_user_idx on public.workspace_members(user_id, workspace_id);
create index api_keys_workspace_active_idx on public.api_keys(workspace_id, revoked_at, expires_at);
create index integrations_workspace_provider_idx on public.integrations(workspace_id, provider);
create index policy_versions_workspace_created_idx on public.policy_versions(workspace_id, created_at desc);
create index incidents_workspace_status_idx on public.incidents(workspace_id, status, created_at desc);

create trigger workspaces_updated_at before update on public.workspaces
for each row execute function private.set_updated_at();
create trigger integrations_updated_at before update on public.integrations
for each row execute function private.set_updated_at();
create trigger notification_channels_updated_at before update on public.notification_channels
for each row execute function private.set_updated_at();

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.api_keys enable row level security;
alter table public.integrations enable row level security;
alter table public.notification_channels enable row level security;
alter table public.policy_templates enable row level security;
alter table public.policy_versions enable row level security;
alter table public.incidents enable row level security;

-- Security-definer membership lookup avoids recursive RLS evaluation on
-- workspace_members while keeping every policy tenant-scoped.
create or replace function private.has_workspace_role(target_workspace uuid, allowed_roles public.workspace_role[] default null)
returns boolean
language sql
stable
security definer
set search_path = ''
set row_security = off
as $$
  select exists (
    select 1 from public.workspace_members membership
    where membership.workspace_id = target_workspace
      and membership.user_id = (select auth.uid())
      and (allowed_roles is null or membership.role = any(allowed_roles))
  );
$$;

revoke all on function private.has_workspace_role(uuid, public.workspace_role[]) from public;
grant usage on schema private to authenticated;
grant execute on function private.has_workspace_role(uuid, public.workspace_role[]) to authenticated;

create policy workspaces_member_select on public.workspaces for select to authenticated
using (private.has_workspace_role(workspaces.id));
create policy workspaces_admin_update on public.workspaces for update to authenticated
using (private.has_workspace_role(workspaces.id, array['admin']::public.workspace_role[]))
with check (private.has_workspace_role(workspaces.id, array['admin']::public.workspace_role[]));
create policy workspaces_create on public.workspaces for insert to authenticated
with check (created_by = (select auth.uid()));

create policy members_workspace_select on public.workspace_members for select to authenticated
using (private.has_workspace_role(workspace_members.workspace_id));
create policy members_admin_manage on public.workspace_members for all to authenticated
using (private.has_workspace_role(workspace_members.workspace_id, array['admin']::public.workspace_role[]))
with check (private.has_workspace_role(workspace_members.workspace_id, array['admin']::public.workspace_role[]));
create policy members_creator_bootstrap on public.workspace_members for insert to authenticated
with check (
  user_id = (select auth.uid()) and role = 'admin' and
  exists (select 1 from public.workspaces w where w.id = workspace_id and w.created_by = (select auth.uid()))
);

create policy api_keys_admin_manage on public.api_keys for all to authenticated
using (private.has_workspace_role(api_keys.workspace_id, array['admin']::public.workspace_role[]))
with check (private.has_workspace_role(api_keys.workspace_id, array['admin']::public.workspace_role[]));
create policy integrations_member_select on public.integrations for select to authenticated
using (private.has_workspace_role(integrations.workspace_id));
create policy integrations_admin_manage on public.integrations for all to authenticated
using (private.has_workspace_role(integrations.workspace_id, array['admin','developer']::public.workspace_role[]))
with check (private.has_workspace_role(integrations.workspace_id, array['admin','developer']::public.workspace_role[]));
create policy channels_member_select on public.notification_channels for select to authenticated
using (private.has_workspace_role(notification_channels.workspace_id));
create policy channels_admin_manage on public.notification_channels for all to authenticated
using (private.has_workspace_role(notification_channels.workspace_id, array['admin']::public.workspace_role[]))
with check (private.has_workspace_role(notification_channels.workspace_id, array['admin']::public.workspace_role[]));
create policy templates_read on public.policy_templates for select to authenticated using (true);
create policy versions_member_select on public.policy_versions for select to authenticated
using (private.has_workspace_role(policy_versions.workspace_id));
create policy versions_reviewer_insert on public.policy_versions for insert to authenticated
with check (created_by = (select auth.uid()) and private.has_workspace_role(policy_versions.workspace_id, array['admin','reviewer']::public.workspace_role[]));
create policy incidents_member_select on public.incidents for select to authenticated
using (private.has_workspace_role(incidents.workspace_id));
create policy incidents_reviewer_manage on public.incidents for all to authenticated
using (private.has_workspace_role(incidents.workspace_id, array['admin','reviewer']::public.workspace_role[]))
with check (private.has_workspace_role(incidents.workspace_id, array['admin','reviewer']::public.workspace_role[]));

grant select, insert, update, delete on public.workspaces, public.workspace_members, public.api_keys, public.integrations, public.notification_channels, public.policy_versions, public.incidents to authenticated;
grant select on public.policy_templates to authenticated;
grant all on public.workspaces, public.workspace_members, public.api_keys, public.integrations, public.notification_channels, public.policy_templates, public.policy_versions, public.incidents to service_role;

insert into public.policy_templates (key, name, description, document) values
('finance-safe', 'Safe Finance Agent', 'Strict payment limits and approved recipients.', '{"maxSingleSpend":2000,"maxSessionSpend":5000,"maxEmailsPerMin":2,"shadowMode":false}'::jsonb),
('support', 'Customer Support Agent', 'Fast replies with protected attachments and domains.', '{"maxSingleSpend":1,"maxSessionSpend":1,"maxEmailsPerMin":10,"shadowMode":false}'::jsonb),
('research-readonly', 'Read-only Research Agent', 'Blocks all external writes and payments.', '{"maxSingleSpend":1,"maxSessionSpend":1,"maxEmailsPerMin":1,"readOnly":true,"shadowMode":false}'::jsonb),
('email-assistant', 'Email Assistant', 'Conservative outbound email controls.', '{"maxSingleSpend":1,"maxSessionSpend":1,"maxEmailsPerMin":3,"shadowMode":false}'::jsonb),
('developer', 'Developer Agent', 'Allows development tools but protects secrets and production writes.', '{"maxSingleSpend":1,"maxSessionSpend":1,"maxEmailsPerMin":2,"shadowMode":true}'::jsonb),
('maximum', 'Maximum Security', 'Every external action requires review.', '{"maxSingleSpend":1,"maxSessionSpend":1,"maxEmailsPerMin":1,"requireAllApprovals":true,"shadowMode":false}'::jsonb)
on conflict (key) do update set name = excluded.name, description = excluded.description, document = excluded.document;
