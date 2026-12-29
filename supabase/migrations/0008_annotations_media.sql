-- Additive migration: preserves existing pins and all report data.
alter table public.gba_map_pins
 add column if not exists name text not null default '' check (length(name)<=180),
 add column if not exists description text not null default '' check (length(description)<=1000),
 add column if not exists report_id uuid references public.gba_reports(id) on delete set null;
create index if not exists gba_map_pins_report_id_idx on public.gba_map_pins(report_id);
create table if not exists public.gba_media (
 id uuid primary key default gen_random_uuid(),
 object_path text not null unique,
 title text not null check(length(title) between 1 and 180),
 caption text not null default '' check(length(caption)<=1000),
 mime text not null check(mime in ('image/jpeg','image/png','image/webp','video/mp4','video/webm')),
 ready boolean not null default false,
 published boolean not null default false,
 created_at timestamptz not null default now()
);
alter table public.gba_media enable row level security;
revoke all on public.gba_media from anon,authenticated;
grant select,insert,update,delete on public.gba_media to service_role;
create table if not exists public.gba_report_media (
 report_id uuid not null references public.gba_reports(id) on delete cascade,
 media_id uuid not null references public.gba_media(id) on delete cascade,
 primary key(report_id,media_id)
);
create index if not exists gba_report_media_media_id_idx on public.gba_report_media(media_id);
alter table public.gba_report_media enable row level security;
revoke all on public.gba_report_media from anon,authenticated;
grant select,insert,update,delete on public.gba_report_media to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('gba-library','gba-library',false,52428800,array['image/jpeg','image/png','image/webp','video/mp4','video/webm'])
on conflict(id) do nothing;
