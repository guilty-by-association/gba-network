create index if not exists gba_sessions_user_id_idx on public.gba_sessions(user_id);
create index if not exists gba_sessions_expires_at_idx on public.gba_sessions(expires_at);
create index if not exists gba_submissions_user_id_idx on public.gba_submissions(user_id);
create index if not exists gba_reports_published_updated_idx on public.gba_reports(updated_at desc) where published=true;
