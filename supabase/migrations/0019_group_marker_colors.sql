alter table public.gba_folders
 add column if not exists marker_color text not null default '#ffffff'
 check (marker_color ~ '^#[0-9a-fA-F]{6}$');
alter table public.gba_networks
 add column if not exists marker_color text not null default '#ffffff'
 check (marker_color ~ '^#[0-9a-fA-F]{6}$');
