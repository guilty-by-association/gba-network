create table public.gba_profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 username text not null unique check (username ~ '^[a-z0-9_]{3,30}$'),
 created_at timestamptz not null default now()
);
create table public.gba_admin (
 slot integer primary key check(slot=1),
 user_id uuid not null unique references public.gba_profiles(id) on delete restrict
);
create table public.gba_sessions (
 token_hash text primary key,
 user_id uuid not null references public.gba_profiles(id) on delete cascade,
 expires_at timestamptz not null
);
create table public.gba_reports (
 id uuid primary key default gen_random_uuid(),
 title text not null, summary text not null, body text not null,
 source_url text not null,
 status text not null check(status in ('Verified','Under review','Unverified')),
 published boolean not null default false,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.gba_submissions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.gba_profiles(id) on delete cascade,
 subject text not null, source_url text not null, context text not null,
 created_at timestamptz not null default now(),
 status text not null default 'pending' check(status in ('pending','reviewed','rejected'))
);
create table public.gba_auth_limits (
 bucket text primary key,
 attempts integer not null, window_start timestamptz not null
);
create or replace function public.gba_rate_limit(p_bucket text, p_max integer) returns boolean
language plpgsql security invoker set search_path=public as $$
declare n integer;
begin
 insert into public.gba_auth_limits(bucket,attempts,window_start) values(p_bucket,1,now())
 on conflict(bucket) do update set
 attempts=case when gba_auth_limits.window_start < now()-interval '15 minutes' then 1 else gba_auth_limits.attempts+1 end,
 window_start=case when gba_auth_limits.window_start < now()-interval '15 minutes' then now() else gba_auth_limits.window_start end
 returning attempts into n;
 return n<=p_max;
end $$;
revoke execute on function public.gba_rate_limit(text,integer) from public,anon,authenticated;
grant execute on function public.gba_rate_limit(text,integer) to service_role;
alter table public.gba_profiles enable row level security;
alter table public.gba_admin enable row level security;
alter table public.gba_sessions enable row level security;
alter table public.gba_reports enable row level security;
alter table public.gba_submissions enable row level security;
alter table public.gba_auth_limits enable row level security;
-- No anonymous or authenticated browser policies: all application writes pass the server.
revoke all on public.gba_profiles,public.gba_admin,public.gba_sessions,public.gba_reports,public.gba_submissions,public.gba_auth_limits from anon,authenticated;
grant select,insert,update,delete on public.gba_profiles,public.gba_admin,public.gba_sessions,public.gba_reports,public.gba_submissions,public.gba_auth_limits to service_role;
