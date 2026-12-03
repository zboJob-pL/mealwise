-- Bezpieczeństwo: dołączenie po e-mailu tylko dla potwierdzonego adresu (Google zawsze potwierdza).
-- Bez tego ktoś mógłby założyć konto na cudzy, niepotwierdzony adres i wejść do domu z zaproszenia.
create or replace function public.join_invited_household()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_invite public.invites%rowtype;
  v_name text;
begin
  if v_uid is null then
    raise exception 'Wymagane logowanie';
  end if;
  if exists (select 1 from public.household_members where user_id = v_uid) then
    return null;
  end if;

  select lower(btrim(email)) into v_email
  from auth.users
  where id = v_uid and email_confirmed_at is not null;
  if v_email is null or v_email = '' then
    return null;
  end if;

  select * into v_invite
  from public.invites
  where lower(btrim(email)) = v_email
    and accepted_at is null
    and expires_at >= now()
  order by created_at desc
  limit 1
  for update;
  if not found then
    return null;
  end if;

  select coalesce(nullif(btrim(display_name), ''), split_part(v_email, '@', 1)) into v_name
  from public.profiles where id = v_uid;

  insert into public.household_members (household_id, user_id, display_name, role)
  values (v_invite.household_id, v_uid, coalesce(v_name, split_part(v_email, '@', 1)), 'member');

  update public.invites
  set accepted_by = v_uid, accepted_at = now()
  where id = v_invite.id;

  return v_invite.household_id;
end;
$$;
revoke execute on function public.join_invited_household() from public, anon;
grant execute on function public.join_invited_household() to authenticated;
