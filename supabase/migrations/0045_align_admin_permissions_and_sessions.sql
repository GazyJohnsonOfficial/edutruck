-- 0045: Align Administrator DB permissions with separation-of-duties guardrails
--       and expose student_documents.storagePath in admin_students_feed.

-- 1. Ensure RPC-checked view permissions exist
insert into public.permissions (key, module, description, is_sensitive) values
  ('calendar.view', 'calendar', 'View academic calendar', false),
  ('classes.view', 'classes', 'View classes and capacity', false),
  ('attendance.record', 'attendance', 'Record daily attendance', false)
on conflict (key) do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, p.key
from public.roles r
join public.permissions p on p.key in ('calendar.view', 'classes.view', 'attendance.record')
where r.key = 'administrator' or r.name = 'Administrator'
on conflict do nothing;

-- 2. Remove finance-execution, marks-entry, and HR-write keys from Administrator
--    so DB grants match the portal's separation-of-duties guardrails.
delete from public.role_permissions rp
using public.roles r
where rp.role_id = r.id
  and (r.key = 'administrator' or r.name = 'Administrator')
  and rp.permission_key in (
    'payments.record',
    'payments.verify',
    'receipts.issue',
    'discounts.request',
    'discounts.approve',
    'refunds.request',
    'refunds.approve',
    'bills.generate',
    'statements.view',
    'finance.reports',
    'marks.enter',
    'marks.correction.request',
    'marks.correction.approve',
    'admissions.decide',
    'staff.manage'
  );

-- 3. Expose storagePath on student_documents in admin_students_feed
alter function public.admin_students_feed(uuid, text) rename to admin_students_feed_0034;
revoke execute on function public.admin_students_feed_0034(uuid, text) from public, anon;

create or replace function public.admin_students_feed(
  p_school uuid,
  p_search text default null
)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_base jsonb;
begin
  v_base := public.admin_students_feed_0034(p_school, p_search);

  return v_base || jsonb_build_object(
    'students', coalesce((
      select jsonb_agg(
        elem || jsonb_build_object(
          'documents', coalesce((
            select jsonb_agg(jsonb_build_object(
              'id', d.id,
              'title', coalesce(d.title, d.doc_type),
              'type', d.doc_type,
              'uploadedAt', d.created_at,
              'expiryDate', d.expires_on,
              'visibility', d.visibility,
              'storagePath', nullif(d.storage_path, '')
            ) order by d.created_at desc)
            from public.student_documents d
            where d.student_id = (elem ->> 'id')::uuid and d.school_id = p_school
          ), '[]'::jsonb)
        )
      )
      from jsonb_array_elements(coalesce(v_base -> 'students', '[]'::jsonb)) elem
    ), '[]'::jsonb)
  );
end $$;

revoke execute on function public.admin_students_feed(uuid, text) from public, anon;
grant execute on function public.admin_students_feed(uuid, text) to authenticated;
