-- Mealwise: konta, gospodarstwa, zaproszenia, katalog składników, przepisy.
-- Wszystkie dane gospodarstwa są izolowane przez RLS (is_household_member).

-- ---------------------------------------------------------------------------
-- Profile użytkowników
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      split_part(new.email, '@', 1)
    ),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Gospodarstwa i członkowie
-- ---------------------------------------------------------------------------
create type public.member_role as enum ('owner', 'member');

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  cook_every_days int not null default 3 check (cook_every_days between 1 and 7),
  max_prep_minutes int not null default 30 check (max_prep_minutes between 5 and 240),
  department_order text[] not null default array[
    'warzywa_owoce', 'pieczywo', 'mieso_ryby', 'nabial', 'suche',
    'przyprawy', 'mrozonki', 'napoje', 'chemia', 'inne'
  ],
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  -- user_id puste = domownik bez konta (np. dziecko), ma tylko profil żywieniowy
  user_id uuid references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  role public.member_role not null default 'member',
  created_at timestamptz not null default now()
);

-- MVP: jedno gospodarstwo na konto
create unique index household_members_user_unique on public.household_members (user_id)
  where user_id is not null;
create index household_members_household_idx on public.household_members (household_id);

alter table public.households enable row level security;
alter table public.household_members enable row level security;

create or replace function public.is_household_member(hid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = hid and m.user_id = auth.uid()
  );
$$;

create or replace function public.is_household_owner(hid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = hid and m.user_id = auth.uid() and m.role = 'owner'
  );
$$;

create or replace function public.my_household_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.household_id from public.household_members m
  where m.user_id = auth.uid()
  limit 1;
$$;

-- Profile: każdy widzi swój profil i profile osób ze swojego gospodarstwa
create policy "profiles_select" on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1 from public.household_members m
      where m.user_id = profiles.id and public.is_household_member(m.household_id)
    )
  );
create policy "profiles_update_own" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "households_select" on public.households for select to authenticated
  using (public.is_household_member(id));
create policy "households_update" on public.households for update to authenticated
  using (public.is_household_member(id)) with check (public.is_household_member(id));
create policy "households_delete" on public.households for delete to authenticated
  using (public.is_household_owner(id));

create policy "members_select" on public.household_members for select to authenticated
  using (public.is_household_member(household_id));
-- członkowie mogą dodawać domowników bez konta; konta dołączają tylko przez RPC
create policy "members_insert_no_account" on public.household_members for insert to authenticated
  with check (user_id is null and role = 'member' and public.is_household_member(household_id));
create policy "members_update" on public.household_members for update to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));
create policy "members_delete" on public.household_members for delete to authenticated
  using (
    public.is_household_member(household_id)
    and (user_id = auth.uid() or user_id is null or public.is_household_owner(household_id))
  );

-- Nie pozwól zmienić roli ani przypisanego konta przez zwykły update
create or replace function public.guard_member_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.household_id <> old.household_id
     or new.user_id is distinct from old.user_id then
    raise exception 'Nie można przenieść domownika';
  end if;
  if new.role <> old.role and not public.is_household_owner(old.household_id) then
    raise exception 'Tylko właściciel może zmieniać role';
  end if;
  return new;
end;
$$;

create trigger household_members_guard
  before update on public.household_members
  for each row execute function public.guard_member_update();

create or replace function public.create_household(p_name text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_household uuid;
begin
  if v_uid is null then
    raise exception 'Wymagane logowanie';
  end if;
  if exists (select 1 from public.household_members where user_id = v_uid) then
    raise exception 'Należysz już do gospodarstwa';
  end if;

  insert into public.households (name, created_by)
  values (btrim(p_name), v_uid)
  returning id into v_household;

  insert into public.household_members (household_id, user_id, display_name, role)
  values (v_household, v_uid, btrim(p_display_name), 'owner');

  return v_household;
end;
$$;

-- ---------------------------------------------------------------------------
-- Zaproszenia
-- ---------------------------------------------------------------------------
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  email text,
  token text not null unique
    default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  expires_at timestamptz not null default now() + interval '7 days',
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create index invites_household_idx on public.invites (household_id);
alter table public.invites enable row level security;

create policy "invites_select" on public.invites for select to authenticated
  using (public.is_household_member(household_id));
create policy "invites_insert" on public.invites for insert to authenticated
  with check (public.is_household_member(household_id) and accepted_at is null);
create policy "invites_delete" on public.invites for delete to authenticated
  using (public.is_household_member(household_id));

-- Podgląd zaproszenia bez członkostwa (tylko nazwa gospodarstwa i stan)
create or replace function public.invite_preview(p_token text)
returns table (household_name text, inviter_name text, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select
    h.name,
    p.display_name,
    case
      when i.accepted_at is not null then 'used'
      when i.expires_at < now() then 'expired'
      else 'valid'
    end
  from public.invites i
  join public.households h on h.id = i.household_id
  left join public.profiles p on p.id = i.created_by
  where i.token = p_token;
$$;

create or replace function public.accept_invite(p_token text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_invite public.invites%rowtype;
begin
  if v_uid is null then
    raise exception 'Wymagane logowanie';
  end if;

  select * into v_invite from public.invites where token = p_token for update;
  if not found then
    raise exception 'Zaproszenie nie istnieje';
  end if;
  if v_invite.accepted_at is not null then
    raise exception 'Zaproszenie zostało już użyte';
  end if;
  if v_invite.expires_at < now() then
    raise exception 'Zaproszenie wygasło';
  end if;
  if exists (select 1 from public.household_members where user_id = v_uid) then
    raise exception 'Należysz już do gospodarstwa';
  end if;

  insert into public.household_members (household_id, user_id, display_name, role)
  values (v_invite.household_id, v_uid, btrim(p_display_name), 'member');

  update public.invites
  set accepted_by = v_uid, accepted_at = now()
  where id = v_invite.id;

  return v_invite.household_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Katalog składników
-- ---------------------------------------------------------------------------
create table public.ingredients (
  id uuid primary key default gen_random_uuid(),
  -- household_id puste = katalog globalny (tylko do odczytu dla użytkowników)
  household_id uuid references public.households (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  department text not null default 'inne' check (department in (
    'warzywa_owoce', 'pieczywo', 'mieso_ryby', 'nabial', 'suche',
    'przyprawy', 'mrozonki', 'napoje', 'chemia', 'inne'
  )),
  default_unit text not null default 'g',
  kcal numeric(7, 2) not null default 0 check (kcal >= 0),
  protein numeric(6, 2) not null default 0 check (protein >= 0),
  fat numeric(6, 2) not null default 0 check (fat >= 0),
  carbs numeric(6, 2) not null default 0 check (carbs >= 0),
  nutrition_source text not null default 'recznie'
    check (nutrition_source in ('katalog', 'recznie', 'ai')),
  created_at timestamptz not null default now()
);

create unique index ingredients_name_unique on public.ingredients (
  coalesce(household_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name)
);
create index ingredients_household_idx on public.ingredients (household_id);

create table public.unit_conversions (
  ingredient_id uuid not null references public.ingredients (id) on delete cascade,
  unit text not null,
  grams numeric(8, 2) not null check (grams > 0),
  primary key (ingredient_id, unit)
);

alter table public.ingredients enable row level security;
alter table public.unit_conversions enable row level security;

create policy "ingredients_select" on public.ingredients for select to authenticated
  using (household_id is null or public.is_household_member(household_id));
create policy "ingredients_insert" on public.ingredients for insert to authenticated
  with check (household_id is not null and public.is_household_member(household_id));
create policy "ingredients_update" on public.ingredients for update to authenticated
  using (household_id is not null and public.is_household_member(household_id))
  with check (household_id is not null and public.is_household_member(household_id));
create policy "ingredients_delete" on public.ingredients for delete to authenticated
  using (household_id is not null and public.is_household_member(household_id));

create policy "unit_conversions_select" on public.unit_conversions for select to authenticated
  using (exists (
    select 1 from public.ingredients i
    where i.id = ingredient_id
      and (i.household_id is null or public.is_household_member(i.household_id))
  ));
create policy "unit_conversions_write" on public.unit_conversions for all to authenticated
  using (exists (
    select 1 from public.ingredients i
    where i.id = ingredient_id and i.household_id is not null
      and public.is_household_member(i.household_id)
  ))
  with check (exists (
    select 1 from public.ingredients i
    where i.id = ingredient_id and i.household_id is not null
      and public.is_household_member(i.household_id)
  ));

-- ---------------------------------------------------------------------------
-- Przepisy
-- ---------------------------------------------------------------------------
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  servings int not null default 4 check (servings between 1 and 50),
  prep_minutes int not null check (prep_minutes between 1 and 600),
  steps text[] not null default '{}',
  notes text,
  photo_path text,
  tags text[] not null default '{}',
  source_url text,
  fits_container boolean not null default false,
  shelf_life_days int not null default 3 check (shelf_life_days between 1 and 3),
  meal_types text[] not null default '{obiad}'
    check (meal_types <@ array['sniadanie', 'obiad', 'kolacja', 'przekaska']),
  -- wartości na porcję, przeliczane przy zapisie przepisu
  kcal_per_serving numeric(7, 1) not null default 0,
  protein_per_serving numeric(6, 1) not null default 0,
  fat_per_serving numeric(6, 1) not null default 0,
  carbs_per_serving numeric(6, 1) not null default 0,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index recipes_household_idx on public.recipes (household_id);

create table public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id) on delete restrict,
  amount numeric(9, 2) not null check (amount > 0),
  unit text not null,
  note text,
  position int not null default 0
);

create index recipe_ingredients_recipe_idx on public.recipe_ingredients (recipe_id);
create index recipe_ingredients_ingredient_idx on public.recipe_ingredients (ingredient_id);

create table public.recipe_ratings (
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  member_id uuid not null references public.household_members (id) on delete cascade,
  rating smallint not null check (rating in (-1, 0, 1)),
  rated_at timestamptz not null default now(),
  primary key (recipe_id, member_id)
);

alter table public.recipes enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.recipe_ratings enable row level security;

create policy "recipes_all" on public.recipes for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "recipe_ingredients_all" on public.recipe_ingredients for all to authenticated
  using (exists (
    select 1 from public.recipes r
    where r.id = recipe_id and public.is_household_member(r.household_id)
  ))
  with check (exists (
    select 1 from public.recipes r
    where r.id = recipe_id and public.is_household_member(r.household_id)
  ));

-- składnik w przepisie musi być z katalogu globalnego albo z tego samego gospodarstwa
create or replace function public.guard_recipe_ingredient()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.ingredients i
    join public.recipes r on r.id = new.recipe_id
    where i.id = new.ingredient_id
      and (i.household_id is null or i.household_id = r.household_id)
  ) then
    raise exception 'Składnik spoza gospodarstwa';
  end if;
  return new;
end;
$$;

create trigger recipe_ingredients_guard
  before insert or update on public.recipe_ingredients
  for each row execute function public.guard_recipe_ingredient();

create policy "recipe_ratings_all" on public.recipe_ratings for all to authenticated
  using (exists (
    select 1 from public.household_members m
    where m.id = member_id and public.is_household_member(m.household_id)
  ))
  with check (exists (
    select 1 from public.household_members m
    join public.recipes r on r.household_id = m.household_id
    where m.id = member_id and r.id = recipe_id and public.is_household_member(m.household_id)
  ));

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger recipes_touch before update on public.recipes
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Zdjęcia przepisów (prywatny bucket, ścieżka: <household_id>/<plik>)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-photos', 'recipe-photos', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

create policy "recipe_photos_select" on storage.objects for select to authenticated
  using (bucket_id = 'recipe-photos'
         and public.is_household_member(((storage.foldername(name))[1])::uuid));
create policy "recipe_photos_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'recipe-photos'
              and public.is_household_member(((storage.foldername(name))[1])::uuid));
create policy "recipe_photos_update" on storage.objects for update to authenticated
  using (bucket_id = 'recipe-photos'
         and public.is_household_member(((storage.foldername(name))[1])::uuid));
create policy "recipe_photos_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'recipe-photos'
         and public.is_household_member(((storage.foldername(name))[1])::uuid));

-- ---------------------------------------------------------------------------
-- Uprawnienia
-- ---------------------------------------------------------------------------
revoke execute on function public.create_household(text, text) from public, anon;
revoke execute on function public.accept_invite(text, text) from public, anon;
grant execute on function public.create_household(text, text) to authenticated;
grant execute on function public.accept_invite(text, text) to authenticated;
grant execute on function public.invite_preview(text) to anon, authenticated;
