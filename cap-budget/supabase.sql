create table public.etat(
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  data jsonb not null
);
alter table public.etat enable row level security;
create policy "proprietaire" on public.etat for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update on public.etat to authenticated;
