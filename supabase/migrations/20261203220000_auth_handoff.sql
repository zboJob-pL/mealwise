-- Przekazanie sesji do aplikacji dodanej do ekranu iPhone'a.
-- Logowanie Google z takiej aplikacji kończy się w osobnym okienku Safari, które nie dzieli
-- ciasteczek z aplikacją. Okienko zapisuje tu refresh token pod losowym, jednorazowym
-- identyfikatorem wygenerowanym przez aplikację, a aplikacja odbiera go i loguje się sama.
create table public.auth_handoffs (
  id text primary key check (length(id) >= 32),
  user_id uuid not null references auth.users (id) on delete cascade,
  refresh_token text not null,
  created_at timestamptz not null default now()
);
alter table public.auth_handoffs enable row level security;
-- Brak polityk i uprawnień: dostęp tylko przez funkcje poniżej.
revoke all on public.auth_handoffs from anon, authenticated;

create function public.put_auth_handoff(p_id text, p_refresh_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Brak sesji';
  end if;
  delete from public.auth_handoffs where created_at < now() - interval '10 minutes';
  insert into public.auth_handoffs (id, user_id, refresh_token)
  values (p_id, auth.uid(), p_refresh_token)
  on conflict (id) do nothing;
end;
$$;

-- Jednorazowe odebranie tokenu (ważne 10 minut). Zna go tylko urządzenie, które wylosowało identyfikator.
create function public.claim_auth_handoff(p_id text)
returns text
language sql
security definer
set search_path = ''
as $$
  delete from public.auth_handoffs
  where id = p_id and created_at > now() - interval '10 minutes'
  returning refresh_token;
$$;

revoke all on function public.put_auth_handoff(text, text) from public;
revoke all on function public.claim_auth_handoff(text) from public;
grant execute on function public.put_auth_handoff(text, text) to authenticated;
grant execute on function public.claim_auth_handoff(text) to anon, authenticated;
