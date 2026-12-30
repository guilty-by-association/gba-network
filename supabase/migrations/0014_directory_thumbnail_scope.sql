alter table public.gba_media drop constraint gba_media_scope_check;
alter table public.gba_media add constraint gba_media_scope_check check (scope in ('library','gallery','report','thumbnail'));
