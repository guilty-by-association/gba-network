alter table public.gba_profiles add column if not exists banned boolean not null default false;
create table public.gba_folders (
 id uuid primary key default gen_random_uuid(),
 name text not null unique check (length(name) between 1 and 100),
 description text not null default '',
 created_at timestamptz not null default now()
);
create table public.gba_networks (
 id uuid primary key default gen_random_uuid(),
 name text not null unique check(length(name) between 1 and 100),
 description text not null default '',
 source_url text not null,
 created_at timestamptz not null default now()
);
alter table public.gba_reports add column if not exists folder_id uuid references public.gba_folders(id) on delete set null,
 add column if not exists network_id uuid references public.gba_networks(id) on delete set null,
 add column if not exists tags text[] not null default '{}',
 add column if not exists region text not null default '' check(region in ('','North America','South America','Europe','Africa','Asia','Oceania')),
 add column if not exists references_extra jsonb not null default '[]'::jsonb;
create index if not exists gba_reports_folder_idx on public.gba_reports(folder_id);
create index if not exists gba_reports_network_idx on public.gba_reports(network_id);
create table public.gba_announcements (
 id uuid primary key default gen_random_uuid(),
 title text not null check(length(title) between 1 and 160),
 body text not null,
 published boolean not null default false,
 updated_at timestamptz not null default now()
);
create table public.gba_redactions (
 id uuid primary key default gen_random_uuid(),
 report_id uuid references public.gba_reports(id) on delete cascade not null,
 reason text not null check(reason in ('Privacy','Safety','Minor','Correction','Other')),
 detail text not null,
 status text not null default 'pending' check(status in ('pending','reviewed','resolved')),
 created_at timestamptz not null default now()
);
create index gba_redactions_report_idx on public.gba_redactions(report_id);
alter table public.gba_folders enable row level security;
alter table public.gba_networks enable row level security;
alter table public.gba_announcements enable row level security;
alter table public.gba_redactions enable row level security;
revoke all on public.gba_folders,public.gba_networks,public.gba_announcements,public.gba_redactions from anon,authenticated;
grant select,insert,update,delete on public.gba_folders,public.gba_networks,public.gba_announcements,public.gba_redactions to service_role;
