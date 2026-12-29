-- Standalone, unlabelled map pins. No personal, address, article or account association.
create table public.gba_map_pins (
 id uuid primary key default gen_random_uuid(),
 latitude double precision not null check(latitude between -85 and 85),
 longitude double precision not null check(longitude between -180 and 180),
 updated_at timestamptz not null default now()
);
alter table public.gba_map_pins enable row level security;
revoke all on public.gba_map_pins from anon,authenticated;
grant select,insert,update,delete on public.gba_map_pins to service_role;
