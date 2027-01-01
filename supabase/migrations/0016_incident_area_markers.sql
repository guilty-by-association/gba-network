-- Existing markers remain precise; area mode is explicit and opt-in.
alter table public.gba_map_pins add column if not exists area_marker boolean not null default false;
alter table public.gba_map_pins add constraint gba_map_pins_area_precision_check
 check (not area_marker or (latitude=round(latitude::numeric,1)::double precision and longitude=round(longitude::numeric,1)::double precision));
