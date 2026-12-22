-- 0067_parent_dev_account.sql
-- Provisions one clean guardian phone (+233240000100) for testing Parent App SMS OTP sign-in
-- while maintaining zero fake students, marks, or bills in the database.

begin;

do $$
declare
  v_school uuid;
  v_guardian_id uuid;
begin
  select id into v_school from public.schools order by created_at asc limit 1;
  if v_school is not null then
    select id into v_guardian_id from public.guardians where school_id = v_school and phone_e164 = '+233240000100' limit 1;
    if v_guardian_id is null then
      insert into public.guardians (school_id, full_name, phone_e164)
      values (v_school, 'Adwoa Mensah', '+233240000100');
    end if;
  end if;
end $$;

commit;
