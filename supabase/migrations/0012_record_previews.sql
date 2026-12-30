alter table public.gba_folders add column if not exists preview_media_id uuid references public.gba_media(id) on delete set null;
alter table public.gba_networks add column if not exists preview_media_id uuid references public.gba_media(id) on delete set null;
alter table public.gba_map_pins add column if not exists preview_media_id uuid references public.gba_media(id) on delete set null;
alter table public.gba_announcements add column if not exists preview_media_id uuid references public.gba_media(id) on delete set null;
create index if not exists gba_folders_preview_idx on public.gba_folders(preview_media_id);
create index if not exists gba_networks_preview_idx on public.gba_networks(preview_media_id);
create index if not exists gba_map_pins_preview_idx on public.gba_map_pins(preview_media_id);
create index if not exists gba_announcements_preview_idx on public.gba_announcements(preview_media_id);
