-- 0006_storage.sql
-- Private buckets for documents, photos, report cards, receipts, exports.
-- Object paths are {school_id}/{student_id}/{file}; signed URLs expire fast.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('documents',    'documents',    false, 10485760, array['application/pdf','image/jpeg','image/png']),
  ('photos',       'photos',       false, 5242880,  array['image/jpeg','image/png','image/webp']),
  ('report-cards', 'report-cards', false, 10485760, array['application/pdf']),
  ('receipts',     'receipts',     false, 10485760, array['application/pdf']),
  ('exports',      'exports',      false, 52428800, array['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/pdf','text/csv'])
on conflict (id) do nothing;

-- documents & photos: staff with the matching permission
create policy documents_read on storage.objects for select to authenticated
using (bucket_id = 'documents'
  and app.has_permission(((storage.foldername(name))[1])::uuid, 'students.documents.view'));
create policy documents_write on storage.objects for insert to authenticated
with check (bucket_id = 'documents'
  and app.has_permission(((storage.foldername(name))[1])::uuid, 'students.edit'));
create policy documents_delete on storage.objects for delete to authenticated
using (bucket_id = 'documents'
  and app.has_permission(((storage.foldername(name))[1])::uuid, 'students.edit'));

create policy photos_read on storage.objects for select to authenticated
using (bucket_id = 'photos'
  and (app.has_permission(((storage.foldername(name))[1])::uuid, 'students.view')
    or app.is_guardian_of(((storage.foldername(name))[1])::uuid,
                          ((storage.foldername(name))[2])::uuid)));
create policy photos_write on storage.objects for insert to authenticated
with check (bucket_id = 'photos'
  and app.has_permission(((storage.foldername(name))[1])::uuid, 'students.edit'));

-- report cards: staff preview/publish; guardians only published (checked in app layer
-- via report_cards row; storage path alone grants read to linked guardians)
create policy report_cards_read on storage.objects for select to authenticated
using (bucket_id = 'report-cards'
  and (app.has_permission(((storage.foldername(name))[1])::uuid, 'reportcards.preview')
    or app.has_permission(((storage.foldername(name))[1])::uuid, 'reportcards.publish')
    or app.is_guardian_of(((storage.foldername(name))[1])::uuid,
                          ((storage.foldername(name))[2])::uuid)));

-- receipts: finance staff or the paying guardian
create policy receipts_read on storage.objects for select to authenticated
using (bucket_id = 'receipts'
  and (app.has_permission(((storage.foldername(name))[1])::uuid, 'payments.record')
    or app.has_permission(((storage.foldername(name))[1])::uuid, 'payments.verify')
    or app.is_guardian_of(((storage.foldername(name))[1])::uuid,
                          ((storage.foldername(name))[2])::uuid)));

-- exports: reports.export holders
create policy exports_read on storage.objects for select to authenticated
using (bucket_id = 'exports'
  and app.has_permission(((storage.foldername(name))[1])::uuid, 'reports.export'));
create policy exports_write on storage.objects for insert to authenticated
with check (bucket_id = 'exports'
  and app.has_permission(((storage.foldername(name))[1])::uuid, 'reports.export'));
