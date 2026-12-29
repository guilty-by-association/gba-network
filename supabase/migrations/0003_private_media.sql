-- Private, server-reviewed media only; no public access or direct browser upload policies.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('gba-reviewed-media','gba-reviewed-media',false,4194304,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public=false,file_size_limit=4194304,allowed_mime_types=excluded.allowed_mime_types;
