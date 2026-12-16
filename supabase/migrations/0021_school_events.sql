-- 0021: School events table for calendar/events feature

create table if not exists public.school_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  title text not null,
  description text,
  event_date date not null,
  event_type text not null default 'event' check (event_type in ('event', 'holiday', 'meeting')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Index for date queries
create index if not exists idx_school_events_date on public.school_events(school_id, event_date);

-- RLS
alter table public.school_events enable row level security;

create policy "School members can view events"
  on public.school_events for select
  using (app.is_member(school_id));

create policy "Admins can manage events"
  on public.school_events for all
  using (app.has_permission(school_id, 'calendar.manage'));
