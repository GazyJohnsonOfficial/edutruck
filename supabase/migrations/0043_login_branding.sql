-- Public school branding for the pre-auth login screen.
-- Returns the primary (first-created active) school's display name,
-- monogram initials, and optional logo URL from settings->>'logo_url'.

create or replace function public.school_login_branding()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'name', s.name,
    'initials', upper(
      left(regexp_replace(s.name, '[^A-Za-z ]', '', 'g'), 1) ||
      coalesce(
        left(
          trim(regexp_replace(s.name, '^[^ ]+ ', '', 'g')),
          1
        ),
        ''
      )
    ),
    'logo_url', s.settings->>'logo_url'
  )
  from public.schools s
  where s.status = 'active'
  order by s.created_at asc
  limit 1;
$$;

revoke all on function public.school_login_branding() from public;
grant execute on function public.school_login_branding() to anon, authenticated;
