create table public.gba_incident_locations (
 report_id uuid primary key references public.gba_reports(id) on delete cascade,
 osm_ref text not null check(osm_ref ~ '^[NWR][0-9]+$'),
 location_label text not null check(length(location_label) between 1 and 180),
 location_kind text not null check(location_kind in ('public_road','public_venue')),
 latitude double precision not null check(latitude between -85 and 85),
 longitude double precision not null check(longitude between -180 and 180),
 incident_source_url text not null,
 incident_date date not null,
 updated_at timestamptz not null default now()
);
alter table public.gba_incident_locations enable row level security;
revoke all on public.gba_incident_locations from anon,authenticated;
grant select,insert,update,delete on public.gba_incident_locations to service_role;
