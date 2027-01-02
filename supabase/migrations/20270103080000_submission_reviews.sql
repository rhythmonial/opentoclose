-- Forms > Submitted: a submission checked as reviewed (by its list key, e.g.
-- r<intake response id>), which takes it off the dashboard's Needs you.
create table public.submission_reviews (
  key text primary key,
  reviewed_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id) on delete set null
);
alter table public.submission_reviews enable row level security;
create policy submission_reviews_staff on public.submission_reviews for all using (public.is_staff()) with check (public.is_staff());
insert into public.submission_reviews (key) select 'r' || id from public.intake_responses where submitted_at < now() - interval '7 days' on conflict do nothing;
