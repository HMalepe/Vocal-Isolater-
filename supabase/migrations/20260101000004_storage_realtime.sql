-- Private buckets. Paths are {user_id}/... ; worker and signed URLs use the service role.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('uploads', 'uploads', false, 104857600,
    array['audio/mpeg','audio/wav','audio/x-wav','audio/flac','audio/x-flac','audio/mp4','audio/x-m4a','audio/ogg','application/octet-stream']),
  ('stems', 'stems', false, null, null)
on conflict (id) do update set public = false;

create policy uploads_owner_select on storage.objects for select to authenticated
  using (bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy uploads_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy uploads_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Stems are read-only for owners (served via signed URLs); only the service role writes.
create policy stems_owner_select on storage.objects for select to authenticated
  using (bucket_id = 'stems' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Realtime: job progress. RLS applies, so users only receive their own rows.
alter publication supabase_realtime add table public.jobs;
alter table public.jobs replica identity full;
