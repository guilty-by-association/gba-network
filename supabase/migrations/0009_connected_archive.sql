-- Additive updates; existing content remains intact.
alter table public.gba_reports add column if not exists pinned boolean not null default false;
alter table public.gba_media add column if not exists scope text not null default 'library' check(scope in ('library','gallery','report'));
alter table public.gba_media add column if not exists published_at timestamptz;
alter table public.gba_media drop constraint if exists gba_media_mime_check;
alter table public.gba_media add constraint gba_media_mime_check check(mime in ('image/jpeg','image/png','image/webp','video/mp4','video/webm','audio/mpeg','audio/wav','audio/x-wav','audio/ogg','audio/mp4','audio/webm'));
update storage.buckets set allowed_mime_types=array['image/jpeg','image/png','image/webp','video/mp4','video/webm','audio/mpeg','audio/wav','audio/x-wav','audio/ogg','audio/mp4','audio/webm'] where id='gba-library';
alter table public.gba_folders add column if not exists parent_id uuid references public.gba_folders(id) on delete restrict;
alter table public.gba_folders add column if not exists kind text not null default 'organization' check(kind in ('organization','public-role','topic'));
alter table public.gba_folders add column if not exists source_url text;
alter table public.gba_folders add column if not exists published boolean not null default true;
alter table public.gba_folders add column if not exists updated_at timestamptz not null default now();
alter table public.gba_folders drop constraint if exists gba_folders_name_key;
alter table public.gba_folders add constraint gba_folders_parent_name_unique unique nulls not distinct(parent_id,name);
alter table public.gba_networks add column if not exists updated_at timestamptz not null default now();
create index if not exists gba_folders_parent_idx on public.gba_folders(parent_id);
create table if not exists public.gba_folder_links (
 id uuid primary key default gen_random_uuid(),
 folder_id uuid not null references public.gba_folders(id) on delete cascade,
 target_kind text not null check(target_kind in ('report','media','pin')),
 target_id uuid not null,
 label text not null default '' check(length(label)<=180),
 created_at timestamptz not null default now(),
 unique(folder_id,target_kind,target_id)
);
create table if not exists public.gba_network_links (
 id uuid primary key default gen_random_uuid(),
 network_id uuid not null references public.gba_networks(id) on delete cascade,
 source_kind text not null check(source_kind in ('network','folder','report','media')),
 source_id uuid not null,
 target_kind text not null check(target_kind in ('folder','report','media')),
 target_id uuid not null,
 relationship text not null check(length(relationship) between 1 and 180),
 source_url text not null,
 created_at timestamptz not null default now(),
 unique(network_id,source_kind,source_id,target_kind,target_id)
);
alter table public.gba_folder_links enable row level security;
alter table public.gba_network_links enable row level security;
revoke all on public.gba_folder_links,public.gba_network_links from anon,authenticated;
grant select,insert,update,delete on public.gba_folder_links,public.gba_network_links to service_role;
create index if not exists gba_network_links_network_idx on public.gba_network_links(network_id);
