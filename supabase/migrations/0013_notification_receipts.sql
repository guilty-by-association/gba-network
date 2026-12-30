create table if not exists public.gba_notification_receipts (
 user_id uuid not null references public.gba_profiles(id) on delete cascade,
 event_id text not null check (length(event_id) between 1 and 150),
 action text not null check (action in ('read','dismissed')),
 primary key (user_id,event_id,action)
);
alter table public.gba_notification_receipts enable row level security;
revoke all on public.gba_notification_receipts from public,anon,authenticated;
grant select,insert on public.gba_notification_receipts to service_role;
