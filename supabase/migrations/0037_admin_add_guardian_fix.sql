-- ============================================================================
-- 0037: admin_add_guardian used ON CONFLICT (school_id, phone_e164) but
-- guardians has no such unique constraint (only a non-unique index) -> 42P10.
-- Rewrite with explicit lookup; reuse an existing guardian row for the same
-- phone, otherwise insert. Also avoid duplicate student_guardians links.
-- ============================================================================

create or replace function public.admin_add_guardian(
  p_school uuid,
  p_student_id uuid,
  p_full_name text,
  p_relationship text,
  p_phone_e164 text default null,
  p_email text default null,
  p_is_primary boolean default false,
  p_is_fee_payer boolean default false,
  p_can_pickup boolean default true
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_guardian_id uuid;
  v_link_id uuid;
  v_rel text;
  v_phone text := nullif(p_phone_e164, '');
begin
  if not app.has_permission(p_school, 'guardians.link') then
    raise exception 'missing permission: guardians.link' using errcode = '42501';
  end if;

  v_rel := case lower(coalesce(p_relationship, 'guardian'))
    when 'mother' then 'mother'
    when 'father' then 'father'
    when 'sibling' then 'sibling'
    when 'grandparent' then 'grandparent'
    when 'guardian' then 'guardian'
    else 'other' end;

  if v_phone is not null then
    select g.id into v_guardian_id
    from public.guardians g
    where g.school_id = p_school and g.phone_e164 = v_phone
    limit 1;
  end if;

  if v_guardian_id is null then
    insert into public.guardians (school_id, full_name, phone_e164, email)
    values (p_school, p_full_name, v_phone, p_email)
    returning id into v_guardian_id;
  else
    update public.guardians
    set full_name = p_full_name,
        email = coalesce(p_email, email),
        updated_at = now()
    where id = v_guardian_id and school_id = p_school;
  end if;

  select sg.id into v_link_id
  from public.student_guardians sg
  where sg.school_id = p_school
    and sg.student_id = p_student_id
    and sg.guardian_id = v_guardian_id;

  if v_link_id is null then
    insert into public.student_guardians (
      school_id, student_id, guardian_id, relationship, is_primary,
      is_fee_payer, can_pickup, verification_status
    ) values (
      p_school, p_student_id, v_guardian_id, v_rel, p_is_primary,
      p_is_fee_payer, p_can_pickup, 'pending'
    ) returning id into v_link_id;
  else
    update public.student_guardians
    set relationship = v_rel,
        is_primary = p_is_primary,
        is_fee_payer = p_is_fee_payer,
        can_pickup = p_can_pickup,
        updated_at = now()
    where id = v_link_id;
  end if;

  return v_link_id;
end;
$$;

grant execute on function public.admin_add_guardian(uuid, uuid, text, text, text, text, boolean, boolean, boolean) to authenticated;
