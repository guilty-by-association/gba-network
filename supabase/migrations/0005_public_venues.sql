create table public.gba_public_venues (
 osm_ref text primary key check(osm_ref ~ '^[NWR][0-9]+$'),
 name text not null check(length(name) between 1 and 180),
 kind text not null check(kind in ('library','museum','park','townhall','theatre','university','stadium','arts_centre','public_transport')),
 latitude double precision not null check(latitude between -85 and 85),
 longitude double precision not null check(longitude between -180 and 180),
 created_at timestamptz not null default now()
);
alter table public.gba_public_venues enable row level security;
revoke all on public.gba_public_venues from anon,authenticated;
grant select,insert,update,delete on public.gba_public_venues to service_role;
