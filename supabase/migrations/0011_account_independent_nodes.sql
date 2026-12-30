-- Additive account controls and independent relationships.
alter table public.gba_profiles add column if not exists username_changed_at timestamptz;
alter table public.gba_network_links alter column network_id drop not null;
create unique index if not exists gba_network_links_unique_all on public.gba_network_links(network_id,source_kind,source_id,target_kind,target_id) nulls not distinct;
create table if not exists public.gba_pin_labels (
 id uuid primary key default gen_random_uuid(),
 name text not null unique check(length(name) between 1 and 100)
);
alter table public.gba_pin_labels enable row level security;
revoke all on public.gba_pin_labels from public,anon,authenticated;
grant select,insert,update,delete on public.gba_pin_labels to service_role;
alter table public.gba_map_pins add column if not exists label_id uuid references public.gba_pin_labels(id) on delete set null;
alter table public.gba_map_pins drop constraint if exists gba_map_pins_description_check;
alter table public.gba_map_pins add constraint gba_map_pins_description_check check(length(description)<=3000);
alter table public.gba_profiles add column if not exists password_reset_requested_at timestamptz;
alter table public.gba_profiles add column if not exists password_reset_required boolean not null default false;
