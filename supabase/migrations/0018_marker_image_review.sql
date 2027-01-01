-- Marker image screening is independent from Gallery and Directory media.
alter table public.gba_media add column if not exists marker_image_review text not null default 'unreviewed'
 check (marker_image_review in ('unreviewed','approved','withheld','unavailable'));
