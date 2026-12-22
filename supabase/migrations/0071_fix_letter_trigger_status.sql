-- 0071_fix_letter_trigger_status.sql
-- Fix fulfill_letter_request_on_issue to match letter_requests.status = 'requested'

begin;

create or replace function app.fulfill_letter_request_on_issue()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.letter_requests
  set status = 'ready', generated_letter_id = new.id
  where school_id = new.school_id
    and student_id = new.student_id
    and status = 'requested'
    and (letter_type = new.letter_type or generated_letter_id is null);
  return new;
end $$;

commit;
