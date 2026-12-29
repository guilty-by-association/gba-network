alter table public.gba_announcements add column if not exists ticker_duration_minutes integer not null default 60 check (ticker_duration_minutes between 0 and 10080);
alter table public.gba_announcements add column if not exists ticker_until timestamptz;
update public.gba_announcements set ticker_until=updated_at+interval '60 minutes' where published and ticker_until is null and ticker_duration_minutes>0;
