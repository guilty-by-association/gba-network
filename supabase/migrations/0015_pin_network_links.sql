alter table public.gba_network_links drop constraint if exists gba_network_links_source_kind_check;
alter table public.gba_network_links drop constraint if exists gba_network_links_target_kind_check;
alter table public.gba_network_links add constraint gba_network_links_source_kind_check check(source_kind in ('network','folder','report','media','pin'));
alter table public.gba_network_links add constraint gba_network_links_target_kind_check check(target_kind in ('folder','report','media','pin'));
