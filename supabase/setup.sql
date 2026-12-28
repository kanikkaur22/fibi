-- fibi's database. Paste this whole file into Supabase's SQL Editor and press Run.
-- It's safe to run again after an update: it keeps everyone's data.
--
-- How it stays private: tables live in the "fibi" schema, which Supabase doesn't put on the internet.
-- The app can only call the functions at the bottom, and each one checks who is asking.

create schema if not exists fibi;
revoke all on schema fibi from public, anon, authenticated;

-- Tables ---------------------------------------------------------------------

create table if not exists fibi.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 20),
  design jsonb not null default '{"color":"lime","eye":"wide","extra":"none"}',
  fibi_on boolean not null default false,  -- they said yes to having a fibi
  fibi_asked boolean not null default false,
  fakes_on boolean not null default false,  -- they said yes to friends pretending to be them
  fakes_asked boolean not null default false,
  old_enough_at timestamptz not null,      -- when they passed the 13+ check. The birthday itself is never saved.
  created_at timestamptz not null default now()
);
create table if not exists fibi.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 24),
  code text not null unique,               -- the secret part of the invite link
  owner uuid references fibi.profiles on delete set null,
  started_at timestamptz,                  -- when the 4th person joined
  created_at timestamptz not null default now()
);
create table if not exists fibi.members (
  group_id uuid not null references fibi.groups on delete cascade,
  user_id uuid not null references fibi.profiles on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists members_by_user on fibi.members (user_id);
create table if not exists fibi.answers (
  user_id uuid not null references fibi.profiles on delete cascade,
  day int not null,
  side smallint not null check (side in (0, 1)),
  text text not null check (char_length(text) between 1 and 100),
  fibi_text text check (char_length(fibi_text) between 1 and 100),
  fibi_base smallint,                      -- which ready-made line it started from
  fake_text text check (char_length(fake_text) between 1 and 100), -- a friend pretending to be you. Used instead of fibi's line
  fake_by uuid references fibi.profiles on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
create table if not exists fibi.answer_groups (
  user_id uuid not null,
  day int not null,
  group_id uuid not null references fibi.groups on delete cascade,
  primary key (user_id, day, group_id),
  foreign key (user_id, day) references fibi.answers on delete cascade
);
create index if not exists answer_groups_by_group on fibi.answer_groups (group_id, day);
-- One row per person per friend per day, however many groups they share.
create table if not exists fibi.rounds (
  viewer uuid not null references fibi.profiles on delete cascade,
  target uuid not null references fibi.profiles on delete cascade,
  day int not null,
  real_first boolean not null default random() < 0.5,
  correct boolean,                         -- null until they guess
  late boolean not null default false,
  primary key (viewer, target, day)
);
create index if not exists rounds_by_target on fibi.rounds (target, day);
create table if not exists fibi.messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references fibi.groups on delete cascade,
  user_id uuid not null references fibi.profiles on delete cascade,
  day int not null,
  text text not null default '' check (char_length(text) <= 300),
  sticker text check (char_length(sticker) <= 20),
  photo text check (char_length(photo) <= 600000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$'),
  reply_to uuid references fibi.messages on delete set null,
  created_at timestamptz not null default now(),
  check (text <> '' or sticker is not null or photo is not null)
);
create index if not exists messages_by_group on fibi.messages (group_id, created_at);
create table if not exists fibi.reactions (
  message_id uuid not null references fibi.messages on delete cascade,
  user_id uuid not null references fibi.profiles on delete cascade,
  emote text not null check (char_length(emote) <= 20),
  primary key (message_id, user_id, emote)
);
create table if not exists fibi.blocks (
  blocker uuid not null references fibi.profiles on delete cascade,
  blocked uuid not null references fibi.profiles on delete cascade,
  primary key (blocker, blocked)
);
-- Read these in Supabase: Table Editor, then switch the schema from "public" to "fibi".
create table if not exists fibi.reports (
  id bigint generated always as identity primary key,
  reporter uuid references fibi.profiles on delete set null,
  reported uuid references fibi.profiles on delete set null,
  reported_name text not null,
  reason text not null check (char_length(reason) between 1 and 300),
  message_text text,                       -- a copy, in case they delete the message
  message_photo text,
  created_at timestamptz not null default now()
);

-- Prompts. Only live ones are ever used. AI-written ones arrive as drafts.
create table if not exists fibi.prompts (
  id bigint generated always as identity primary key,
  text text not null check (char_length(text) between 1 and 90),
  side_a text not null check (char_length(side_a) between 1 and 20),
  side_b text not null check (char_length(side_b) between 1 and 20),
  lines jsonb not null default '[[],[]]',  -- ready-made lines a fibi can restyle, for each side
  live boolean not null default false,
  by_ai boolean not null default false,
  position double precision not null default 0
);
-- What each day's prompt was, copied so later edits don't rewrite the past.
create table if not exists fibi.prompt_days (
  day int primary key,
  prompt_id bigint references fibi.prompts on delete set null,
  text text not null, side_a text not null, side_b text not null, lines jsonb not null
);
-- One-use codes for starting a group.
create table if not exists fibi.starter_codes (
  code text primary key,
  note text not null default '' check (char_length(note) <= 40),
  is_off boolean not null default false,
  from_group uuid unique references fibi.groups on delete cascade, -- set when a group got it to pass on
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists fibi.admins (user_id uuid primary key references auth.users on delete cascade);
create table if not exists fibi.settings (one boolean primary key default true check (one), groups_get_code boolean not null default false, seeded int not null default 0);
insert into fibi.settings default values on conflict do nothing;
-- Wrong links and codes, so nobody can sit there guessing. The address is scrambled and forgotten after a day.
create table if not exists fibi.wrong_tries (user_id uuid, ip text, at timestamptz not null default now());
create index if not exists wrong_tries_at on fibi.wrong_tries (at);
-- For the private stats. Counts and days only, never anything anyone wrote.
create table if not exists fibi.visits (
  user_id uuid not null references fibi.profiles on delete cascade, day int not null, finished boolean not null default false,
  primary key (user_id, day)
);
create table if not exists fibi.link_opens (day int primary key, n int not null default 0);
-- What the fibis said to each other after the day ended.
create table if not exists fibi.night_runs (group_id uuid references fibi.groups on delete cascade, day int, primary key (group_id, day));
create table if not exists fibi.night_lines (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references fibi.groups on delete cascade, day int not null, n int not null,
  user_id uuid not null references fibi.profiles on delete cascade,
  text text not null check (char_length(text) between 1 and 120)
);
create index if not exists night_lines_by_group on fibi.night_lines (group_id, day);

-- Updates for databases made with an earlier version of this file.
alter table fibi.profiles add column if not exists fibi_asked boolean not null default false;
alter table fibi.groups add column if not exists started_at timestamptz;
alter table fibi.answers drop column if exists prompt;
alter table fibi.profiles add column if not exists fakes_on boolean not null default false, add column if not exists fakes_asked boolean not null default false;
alter table fibi.answers add column if not exists fake_text text check (char_length(fake_text) between 1 and 100),
  add column if not exists fake_by uuid references fibi.profiles on delete set null;
-- One fake each per day.
create unique index if not exists one_fake_a_day on fibi.answers (fake_by, day);
drop table if exists fibi.starters;
drop function if exists public.start_profile(text, boolean, boolean, jsonb), public.save_profile(text, jsonb, boolean), public.create_group(text), public.join_group(text),
  public.post_answer(int, int, int, text, uuid[], jsonb), fibi.new_code();

-- A second lock on every table, in case the schema is ever opened up by mistake.
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'fibi' loop
    execute format('alter table fibi.%I enable row level security', t);
  end loop;
end $$;

-- Helpers --------------------------------------------------------------------

-- Everyone's day changes at midnight in California. Change the timezone here if you move.
create or replace function fibi.today() returns int language sql stable set search_path = '' as
$$ select ((now() at time zone 'America/Los_Angeles')::date - date '2026-12-27') $$;

create or replace function fibi.fail(message text) returns void language plpgsql set search_path = '' as
$$ begin raise exception '%', message using errcode = 'P0001'; end $$;

-- The person asking. Stops here if they're signed out or haven't finished signing up.
create or replace function fibi.me() returns uuid language plpgsql stable set search_path = '' as $$
declare me uuid := auth.uid(); begin
  if me is null then perform fibi.fail('sign in first'); end if;
  if not exists (select 1 from fibi.profiles where id = me) then perform fibi.fail('finish signing up first'); end if;
  return me;
end $$;

create or replace function fibi.is_member(g uuid, u uuid) returns boolean language sql stable set search_path = '' as
$$ select exists (select 1 from fibi.members where group_id = g and user_id = u) $$;

-- True when either person blocked the other.
create or replace function fibi.apart(a uuid, b uuid) returns boolean language sql stable set search_path = '' as
$$ select exists (select 1 from fibi.blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a)) $$;

-- Groups both people are in and both posted to that day. No shared group, no peeking.
create or replace function fibi.shared(a uuid, b uuid, d int) returns uuid[] language sql stable set search_path = '' as $$
  select coalesce(array_agg(x.group_id), '{}')
  from fibi.answer_groups x join fibi.answer_groups y using (group_id, day)
  where x.user_id = a and y.user_id = b and day = d and a <> b and not fibi.apart(a, b)
    and fibi.is_member(group_id, a) and fibi.is_member(group_id, b)
$$;

-- Long and properly random. No 0/O or 1/I/L, so a code survives being read out loud.
create or replace function fibi.random_text(size int) returns text language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + get_byte(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 0) % 31, 1), '')
  from generate_series(1, size)
$$;
update fibi.groups set code = fibi.random_text(24) where length(code) < 24;

create or replace function fibi.tidy_code(raw text) returns text language sql immutable set search_path = '' as
$$ select upper(regexp_replace(coalesce(raw, ''), '[^A-Za-z0-9]', '', 'g')) $$;

create or replace function fibi.ip() returns text language sql stable set search_path = '' as
$$ select md5('fibi' || split_part(coalesce(nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for', ''), ',', 1)) $$;

-- 8 wrong tries an hour each. A whole school can share one address, so that limit is higher.
create or replace function fibi.too_many_tries() returns boolean language sql stable set search_path = '' as $$
  select count(*) filter (where user_id = auth.uid()) >= 8 or count(*) filter (where ip = fibi.ip()) >= 40
  from fibi.wrong_tries where at > now() - interval '1 hour'
$$;
-- These answers are returned, not raised: raising would undo the note we just made.
create or replace function fibi.wrong_try(message text) returns json language plpgsql set search_path = '' as $$
begin
  delete from fibi.wrong_tries where at < now() - interval '1 day';
  insert into fibi.wrong_tries (user_id, ip) values (auth.uid(), fibi.ip());
  return json_build_object('ok', false, 'message', message);
end $$;

create or replace function fibi.admin() returns void language plpgsql stable set search_path = '' as $$
begin if auth.uid() is null or not exists (select 1 from fibi.admins where user_id = auth.uid()) then perform fibi.fail('this page isn’t for u'); end if; end $$;

-- Picks the day's prompt once. New ones go first, in your order. After that, whichever was used longest ago.
create or replace function fibi.todays_prompt() returns fibi.prompt_days language plpgsql volatile set search_path = '' as $$
declare d int := fibi.today(); r fibi.prompt_days; begin
  select * into r from fibi.prompt_days where day = d;
  if found then return r; end if;
  insert into fibi.prompt_days (day, prompt_id, text, side_a, side_b, lines)
    select d, p.id, p.text, p.side_a, p.side_b, p.lines from fibi.prompts p where p.live
    order by (select max(x.day) from fibi.prompt_days x where x.prompt_id = p.id) nulls first, p.position, p.id limit 1
    on conflict do nothing;
  select * into r from fibi.prompt_days where day = d;
  if not found then perform fibi.fail('no prompt today. check back soon'); end if;
  return r;
end $$;

-- What the app can call -------------------------------------------------------

-- Everything about you: profile, groups, your own past answers.
create or replace function public.my_stuff() returns json language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); t fibi.prompt_days; begin
  if me is null then perform fibi.fail('sign in first'); end if;
  t := fibi.todays_prompt();
  insert into fibi.visits (user_id, day) select id, t.day from fibi.profiles where id = me on conflict do nothing;
  return json_build_object(
    'id', me,
    'day', t.day,
    'prompt', json_build_object('text', t.text, 'sides', json_build_array(t.side_a, t.side_b)),
    'profile', (select json_build_object('name', name, 'design', design, 'fibi_on', fibi_on, 'fibi_asked', fibi_asked, 'fakes_on', fakes_on, 'fakes_asked', fakes_asked) from fibi.profiles where id = me),
    'groups', (select coalesce(json_agg(json_build_object(
        'id', g.id, 'name', g.name, 'code', g.code, 'mine', g.owner is not distinct from me, 'started', g.started_at is not null,
        'size', (select count(*) from fibi.members where group_id = g.id),
        'pass_on', case when g.owner = me and (select groups_get_code from fibi.settings) then (select code from fibi.starter_codes where from_group = g.id and used_at is null and not is_off) end,
        'members', (select coalesce(json_agg(json_build_object('id', p.id, 'name', p.name, 'design', p.design) order by m2.joined_at), '[]')
                    from fibi.members m2 join fibi.profiles p on p.id = m2.user_id
                    where m2.group_id = g.id and p.id <> me and not fibi.apart(me, p.id))
      ) order by m.joined_at), '[]') from fibi.members m join fibi.groups g on g.id = m.group_id where m.user_id = me),
    'answers', (select coalesce(json_agg(json_build_object('day', a.day, 'prompt', pd.text, 'sides', json_build_array(pd.side_a, pd.side_b), 'prompt_id', pd.prompt_id,
        'side', a.side, 'text', a.text, 'fibi', a.fibi_text, 'fibi_base', a.fibi_base, 'fake', a.fake_text, 'fake_by', case when a.fake_text is not null then (select json_build_object('id', id, 'name', name) from fibi.profiles where id = a.fake_by) end,
        'groups', (select coalesce(json_agg(ag.group_id), '[]') from fibi.answer_groups ag where ag.user_id = me and ag.day = a.day)
      ) order by a.day desc), '[]') from (select * from fibi.answers where user_id = me order by day desc limit 60) a join fibi.prompt_days pd on pd.day = a.day),
    'knows_me', (select coalesce(json_agg(json_build_object('id', p.id, 'name', p.name, 'design', p.design, 'knew', k.knew, 'of', k.total) order by k.knew::float / k.total desc, k.knew desc), '[]')
      from (select viewer, count(*) filter (where correct) as knew, count(*) as total from fibi.rounds where target = me and correct is not null group by viewer) k
      join fibi.profiles p on p.id = k.viewer where not fibi.apart(me, p.id)),
    'guessed_before', exists (select 1 from fibi.rounds where viewer = me and correct is not null),
    'blocked', (select coalesce(json_agg(json_build_object('id', p.id, 'name', p.name)), '[]') from fibi.blocks b join fibi.profiles p on p.id = b.blocked where b.blocker = me)
  );
end $$;

create or replace function public.start_profile(p_name text, p_old_enough boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); begin
  if me is null then perform fibi.fail('sign in first'); end if;
  if p_old_enough is not true then perform fibi.fail('fibi is 13 and up'); end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 20 then perform fibi.fail('pick a name, 20 letters max'); end if;
  -- A random color to start, so a new group doesn't all look alike. No fibi until they say yes.
  insert into fibi.profiles (id, name, design, old_enough_at)
    values (me, trim(p_name), json_build_object('color', (array['lime', 'mint', 'sky', 'lilac', 'pink', 'red', 'orange', 'yellow'])[1 + floor(random() * 8)::int], 'eye', 'wide', 'extra', 'none')::jsonb, now())
    on conflict (id) do nothing;
end $$;

create or replace function public.save_profile(p_name text, p_design jsonb, p_fibi_on boolean, p_fakes_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := fibi.me(); begin
  if (select count(*) from jsonb_object_keys(p_design)) <> 3 or exists (select 1 from jsonb_each(p_design) e where e.key not in ('color', 'eye', 'extra') or jsonb_typeof(e.value) <> 'string' or length(e.value #>> '{}') > 20)
    then perform fibi.fail('that design didn’t save. try again'); end if;
  update fibi.profiles set name = trim(p_name), design = p_design, fibi_on = p_fibi_on, fibi_asked = true,
    fakes_on = coalesce(p_fakes_on, false) and p_fibi_on, fakes_asked = fakes_asked or p_fakes_on is not null where id = me;
  -- Turning your fibi off takes today's line away from anyone who hasn't guessed yet.
  if p_fakes_on is not true then update fibi.answers set fake_text = null where user_id = me and day = fibi.today(); end if;
  if not p_fibi_on then update fibi.answers set fibi_text = null, fibi_base = null where user_id = me and day = fibi.today(); end if;
end $$;

-- For someone holding a link, signed in or not. The group's name is all they learn.
create or replace function public.peek_invite(p_token text) returns json language plpgsql security definer set search_path = '' as $$
declare g fibi.groups; begin
  if fibi.too_many_tries() then return json_build_object('ok', false, 'message', 'too many tries. come back in an hour'); end if;
  select * into g from fibi.groups where code = fibi.tidy_code(p_token);
  if g is null then return fibi.wrong_try('this link’s dead. ask ur friend for a new one'); end if;
  insert into fibi.link_opens values (fibi.today(), 1) on conflict (day) do update set n = fibi.link_opens.n + 1;
  if (select count(*) from fibi.members where group_id = g.id) >= 12 and not fibi.is_member(g.id, auth.uid()) then return json_build_object('ok', false, 'message', 'this group’s full'); end if;
  return json_build_object('ok', true, 'name', g.name);
end $$;

-- Needs a starter code. Each works once: the row is locked while we use it, so two people can't both win.
create or replace function public.start_group(p_code text, p_name text) returns json language plpgsql security definer set search_path = '' as $$
declare me uuid := fibi.me(); c fibi.starter_codes; g uuid; begin
  if fibi.too_many_tries() then return json_build_object('ok', false, 'message', 'too many tries. come back in an hour'); end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 24 then return json_build_object('ok', false, 'message', 'name ur group, 24 letters max'); end if;
  if (select count(*) from fibi.members where user_id = me) >= 10 then return json_build_object('ok', false, 'message', '10 groups is the max'); end if;
  select * into c from fibi.starter_codes where code = fibi.tidy_code(p_code) for update;
  if c is null or c.is_off then return fibi.wrong_try('that code’s not real. check for typos'); end if;
  if c.used_at is not null then return fibi.wrong_try('someone beat u to this code'); end if;
  update fibi.starter_codes set used_at = now() where code = c.code;
  insert into fibi.groups (name, code, owner) values (trim(p_name), fibi.random_text(24), me) returning id into g;
  insert into fibi.members (group_id, user_id) values (g, me);
  if (select groups_get_code from fibi.settings) then insert into fibi.starter_codes (code, from_group) values (fibi.random_text(16), g); end if;
  return json_build_object('ok', true, 'group', g);
end $$;

create or replace function public.join_group(p_token text) returns json language plpgsql security definer set search_path = '' as $$
declare me uuid := fibi.me(); g uuid; begin
  if fibi.too_many_tries() then return json_build_object('ok', false, 'message', 'too many tries. come back in an hour'); end if;
  -- Locks the group, so two people can't take the last spot at once.
  select id into g from fibi.groups where code = fibi.tidy_code(p_token) for update;
  if g is null then return fibi.wrong_try('this link’s dead. ask ur friend for a new one'); end if;
  if fibi.is_member(g, me) then return json_build_object('ok', true, 'group', g); end if;
  if (select count(*) from fibi.members where group_id = g) >= 12 then return json_build_object('ok', false, 'message', 'this group’s full'); end if;
  if (select count(*) from fibi.members where user_id = me) >= 10 then return json_build_object('ok', false, 'message', '10 groups is the max'); end if;
  insert into fibi.members (group_id, user_id) values (g, me);
  -- Four people and it's on. It stays on if someone leaves later.
  update fibi.groups set started_at = now() where id = g and started_at is null and (select count(*) from fibi.members where group_id = g) >= 4;
  return json_build_object('ok', true, 'group', g);
end $$;

create or replace function public.reset_link(p_group uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := fibi.me(); begin
  update fibi.groups set code = fibi.random_text(24) where id = p_group and owner = me;
  if not found then perform fibi.fail('only whoever started the group can do that'); end if;
end $$;

-- Hands the group to whoever has been in it longest, or removes it when it's empty.
create or replace function fibi.tidy_group(g uuid) returns void language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from fibi.members where group_id = g) then delete from fibi.groups where id = g;
  else update fibi.groups set owner = (select user_id from fibi.members where group_id = g order by joined_at limit 1)
    where id = g and (owner is null or not fibi.is_member(g, owner)); end if;
end $$;

create or replace function public.leave_group(p_group uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := fibi.me(); begin
  delete from fibi.members where group_id = p_group and user_id = me;
  if found then perform fibi.tidy_group(p_group); end if;
end $$;

-- Only the person who runs the group. The invite link changes, so they can't walk back in.
create or replace function public.remove_member(p_group uuid, p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := fibi.me(); begin
  if p_user = me or not exists (select 1 from fibi.groups where id = p_group and owner = me) then perform fibi.fail('only whoever started the group can do that'); end if;
  delete from fibi.members where group_id = p_group and user_id = p_user;
  update fibi.groups set code = fibi.random_text(24) where id = p_group;
end $$;

-- p_fibi is a list of lines the fibi could say, best first: [{"base": 2, "text": "..."}]
create or replace function public.post_answer(p_day int, p_side int, p_text text, p_groups uuid[], p_fibi jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := fibi.me(); pick jsonb; begin
  if p_day <> fibi.today() then perform fibi.fail('new day, new prompt. here it is'); end if;
  perform fibi.todays_prompt();
  if coalesce(cardinality(p_groups), 0) = 0 or exists (select 1 from unnest(p_groups) g where not fibi.is_member(g, me)) then perform fibi.fail('pick a group first'); end if;
  if exists (select 1 from fibi.groups where id = any(p_groups) and started_at is null) then perform fibi.fail('that group needs 4 people first'); end if;
  if exists (select 1 from fibi.answers where user_id = me and day = p_day) then perform fibi.fail('u already answered today'); end if;
  if (select fibi_on from fibi.profiles where id = me) and jsonb_typeof(p_fibi) = 'array' then
    -- Skip lines a friend's fibi already used today. Two matching fibis would give both away.
    perform 1 from fibi.groups where id = any(p_groups) order by id for update;
    select f.value into pick from jsonb_array_elements(p_fibi) with ordinality f(value, n)
      where char_length(f.value->>'text') between 1 and 100
      order by exists (select 1 from fibi.answers a join fibi.answer_groups ag using (user_id, day)
        where a.day = p_day and a.side = p_side and ag.group_id = any(p_groups) and a.fibi_base = (f.value->>'base')::int), f.n limit 1;
  end if;
  insert into fibi.answers (user_id, day, side, text, fibi_text, fibi_base)
    values (me, p_day, p_side, trim(p_text), pick->>'text', (pick->>'base')::smallint);
  insert into fibi.answer_groups (user_id, day, group_id) select distinct me, p_day, g from unnest(p_groups) g;
end $$;

-- Sends today's answer to one more group, for when a group starts after you already answered.
create or replace function public.share_answer(p_group uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := fibi.me(); d int := fibi.today(); begin
  if not fibi.is_member(p_group, me) or not exists (select 1 from fibi.groups where id = p_group and started_at is not null) then perform fibi.fail('that group isn’t ready yet'); end if;
  if not exists (select 1 from fibi.answers where user_id = me and day = d) then perform fibi.fail('answer today’s prompt first'); end if;
  insert into fibi.answer_groups (user_id, day, group_id) values (me, d, p_group) on conflict do nothing;
end $$;

-- Ready-made lines for the side you picked, for your fibi to restyle.
create or replace function public.fibi_lines(p_side int) returns json language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := fibi.me(); p fibi.prompt_days := fibi.todays_prompt(); side text := case when p_side = 0 then p.side_a else p.side_b end; begin
  if jsonb_array_length(p.lines->p_side) > 0 then return p.lines->p_side; end if;
  -- A prompt you added without lines still works, just more plainly.
  return json_build_array(side || '. Next question.', side || ', and I’m not even sorry.', 'I thought about it for one second and it’s ' || lower(side) || '.', 'Everyone acting like it isn’t ' || lower(side) || ' has clearly never been through it.');
end $$;

-- Today, for everyone you share a group with. Nothing about who's real until you've guessed.
-- Who wrote the fake, as this person may know it. Someone from another group is just "a friend".
create or replace function fibi.faker(me uuid, a fibi.answers) returns text language sql stable set search_path = '' as $$
  select case when a.fake_text is null then null when a.fake_by = me then 'u' else coalesce((select p.name from fibi.profiles p where p.id = a.fake_by and not fibi.apart(me, p.id)
    and exists (select 1 from fibi.members x join fibi.members y using (group_id) where x.user_id = me and y.user_id = p.id)), 'a friend') end
$$;

-- Whose fake you could write right now: they answered, said yes to fakes, and nobody has started guessing them.
create or replace function fibi.job(me uuid, d int) returns uuid language sql stable set search_path = '' as $$
  select a.user_id from fibi.answers a join fibi.profiles p on p.id = a.user_id
  where a.day = d and p.fibi_on and p.fakes_on and a.fibi_text is not null and a.fake_by is null and cardinality(fibi.shared(me, a.user_id, d)) > 0
    and not exists (select 1 from fibi.rounds where target = a.user_id and day = d)
    and not exists (select 1 from fibi.answers where fake_by = me and day = d)
  order by a.created_at limit 1
$$;

create or replace function public.write_fake(p_target uuid, p_text text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := fibi.me(); d int := fibi.today(); a fibi.answers; line text := trim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g')); begin
  if char_length(line) not between 1 and 100 then perform fibi.fail('100 letters max'); end if;
  if cardinality(fibi.shared(me, p_target, d)) = 0 then perform fibi.fail('u can’t fake them today'); end if;
  -- Holds the answer still, so nobody can start guessing while the lines are being swapped.
  select * into a from fibi.answers where user_id = p_target and day = d for update;
  if exists (select 1 from fibi.answers where fake_by = me and day = d) then perform fibi.fail('one fake a day'); end if;
  if a.fake_by is not null or a.fibi_text is null or exists (select 1 from fibi.rounds where target = p_target and day = d)
    or not exists (select 1 from fibi.profiles where id = p_target and fibi_on and fakes_on) then perform fibi.fail('too late, someone already started guessing'); end if;
  if lower(line) = lower(a.text) then perform fibi.fail('try a different one'); end if;
  update fibi.answers set fake_text = line, fake_by = me where user_id = p_target and day = d;
end $$;

-- Takes down what a friend wrote as you. fibi's own line comes back for anyone who hasn't guessed.
create or replace function public.delete_fake(p_day int) returns void language plpgsql security definer set search_path = '' as
$$ declare me uuid := fibi.me(); begin update fibi.answers set fake_text = null where user_id = me and day = p_day; end $$;

create or replace function public.board() returns json language plpgsql stable security definer set search_path = '' as $$
declare me uuid := fibi.me(); d int := fibi.today(); posted boolean; begin
  posted := exists (select 1 from fibi.answers where user_id = me and day = d);
  return json_build_object(
    'day', d,
    'waiting', case when posted then 0 else (select count(distinct ag.user_id) from fibi.members m join fibi.answer_groups ag on ag.group_id = m.group_id and ag.day = d
      where m.user_id = me and ag.user_id <> me and not fibi.apart(me, ag.user_id)) end,
    'friends', (select coalesce(json_agg(json_build_object(
        'id', a.user_id, 'groups', fibi.shared(me, a.user_id, d), 'side', a.side,
        -- No fibi and no guess yet means there's nothing to guess: just show what they said.
        'status', case when r.correct is not null then 'guessed' when a.fibi_text is null then 'open' when a.fake_by = me then 'wrote' else 'ready' end,
        'correct', r.correct, 'late', coalesce(r.late, false),
        'real', case when r.correct is not null or a.fibi_text is null or a.fake_by = me then a.text end,
        'fibi', case when r.correct is not null or a.fake_by = me then coalesce(a.fake_text, a.fibi_text) end,
        'fake_by', case when r.correct is not null or a.fake_by = me then fibi.faker(me, a) end
      ) order by a.created_at), '[]')
      from fibi.answers a left join fibi.rounds r on r.viewer = me and r.target = a.user_id and r.day = d
      where a.day = d and a.user_id <> me and cardinality(fibi.shared(me, a.user_id, d)) > 0),
    'job', case when posted then (select json_build_object('id', a.user_id, 'side', a.side) from fibi.answers a where a.day = d and a.user_id = fibi.job(me, d)) end,
    'guessed_me', (select coalesce(json_agg(json_build_object('id', r.viewer, 'fooled', not r.correct, 'groups', fibi.shared(me, r.viewer, d))), '[]')
      from fibi.rounds r where r.target = me and r.day = d and r.correct is not null and cardinality(fibi.shared(me, r.viewer, d)) > 0)
  );
end $$;

-- The two answers in a random order, without saying which is which.
create or replace function public.open_round(p_target uuid) returns json language plpgsql security definer set search_path = '' as $$
declare me uuid := fibi.me(); d int := fibi.today(); a fibi.answers; r fibi.rounds; begin
  if cardinality(fibi.shared(me, p_target, d)) = 0 then perform fibi.fail('can’t guess them today'); end if;
  select * into a from fibi.answers where user_id = p_target and day = d for share;
  if a.fibi_text is null then perform fibi.fail('their fibi just switched off'); end if;
  if a.fake_by = me then perform fibi.fail('u wrote this one'); end if;
  a.fibi_text := coalesce(a.fake_text, a.fibi_text);
  insert into fibi.rounds (viewer, target, day) values (me, p_target, d) on conflict do nothing;
  select * into r from fibi.rounds where viewer = me and target = p_target and day = d;
  return json_build_object('side', a.side, 'lines', case when r.real_first then json_build_array(a.text, a.fibi_text) else json_build_array(a.fibi_text, a.text) end);
end $$;

-- p_pick is 0 or 1 for the line they tapped, or null when time ran out. The first guess is final.
create or replace function public.guess(p_target uuid, p_pick int) returns json language plpgsql security definer set search_path = '' as $$
declare me uuid := fibi.me(); d int := fibi.today(); r fibi.rounds; begin
  if cardinality(fibi.shared(me, p_target, d)) = 0 then perform fibi.fail('can’t guess them today'); end if;
  update fibi.rounds set correct = coalesce((p_pick = 0) = real_first and p_pick in (0, 1), false), late = p_pick is null
    where viewer = me and target = p_target and day = d and correct is null;
  select * into r from fibi.rounds where viewer = me and target = p_target and day = d;
  if r is null or r.correct is null then perform fibi.fail('open the round first'); end if;
  update fibi.visits set finished = true where user_id = me and day = d and not exists (
    select 1 from fibi.answers a left join fibi.rounds x on x.viewer = me and x.target = a.user_id and x.day = d
    where a.day = d and a.fibi_text is not null and a.fake_by is distinct from me and x.correct is null and cardinality(fibi.shared(me, a.user_id, d)) > 0);
  return json_build_object('correct', r.correct, 'late', r.late, 'real', case when r.real_first then 0 else 1 end,
    'fake_by', (select fibi.faker(me, a) from fibi.answers a where a.user_id = p_target and a.day = d));
end $$;

-- Today's chat opens after you post to that group. Older days stay readable.
create or replace function fibi.can_read(me uuid, m fibi.messages) returns boolean language sql stable set search_path = '' as $$
  select fibi.is_member(m.group_id, me) and not fibi.apart(me, m.user_id)
    and (m.day < fibi.today() or exists (select 1 from fibi.answer_groups where user_id = me and day = m.day and group_id = m.group_id))
$$;

-- The chat's first line, from what really happened. Leaves out anyone you haven't guessed yet.
create or replace function fibi.opener(me uuid, g uuid) returns text language plpgsql stable set search_path = '' as $$
declare d int := fibi.today(); who text; n int; faked boolean; begin
  if not exists (select 1 from fibi.answer_groups where user_id = me and day = d and group_id = g) then return null; end if;
  select lower(p.name), count(*), exists (select 1 from fibi.answers a where a.user_id = p.id and a.day = d and a.fake_text is not null) into who, n, faked from fibi.rounds r join fibi.profiles p on p.id = r.target
    where r.day = d and r.correct = false and not r.late and g = any(fibi.shared(r.viewer, r.target, d)) and not fibi.apart(me, r.target)
      and (r.target = me or exists (select 1 from fibi.rounds x where x.viewer = me and x.target = r.target and x.day = d and x.correct is not null))
    group by p.id, p.name order by count(*) desc, p.id limit 1;
  if n > 0 and faked then return format('%s of u fell for a fake %s. explain.', n, who); end if;
  if n > 0 then return format('%s of u thought %s’s fibi was %s. explain.', n, who, who); end if;
  if exists (select 1 from fibi.rounds r where r.viewer = me and r.day = d and r.correct and g = any(fibi.shared(me, r.target, d))) then return 'nobody’s been fooled yet. suspicious.'; end if;
  return null;
end $$;

create or replace function public.chat(p_group uuid) returns json language plpgsql stable security definer set search_path = '' as $$
declare me uuid := fibi.me(); begin
  if not fibi.is_member(p_group, me) then perform fibi.fail('ur not in that group'); end if;
  return json_build_object('opener', fibi.opener(me, p_group), 'messages', (select coalesce(json_agg(json_build_object(
      'id', m.id, 'from', m.user_id, 'name', p.name, 'design', p.design, 'day', m.day, 'text', m.text, 'sticker', m.sticker, 'has_photo', m.photo is not null, 'reply_to', m.reply_to,
      'reactions', (select coalesce(json_agg(json_build_object('emote', x.emote, 'who', x.user_id)), '[]') from fibi.reactions x where x.message_id = m.id and not fibi.apart(me, x.user_id))
    ) order by m.created_at), '[]')
    from (select * from fibi.messages where group_id = p_group and fibi.can_read(me, messages) order by created_at desc limit 150) m
    join fibi.profiles p on p.id = m.user_id));
end $$;

-- What the fibis said last night. Written the first time someone looks, from lines those fibis already said to this group.
-- Only people with a fibi switched on, and only if they answered this group that day.
create or replace function public.night(p_group uuid) returns json language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := fibi.me(); d int := fibi.today() - 1; who fibi.answers[]; one fibi.answers; said text; total int; k int;
  p fibi.prompt_days; ready jsonb; banter text[]; begin
  if not fibi.is_member(p_group, me) then perform fibi.fail('ur not in that group'); end if;
  insert into fibi.night_runs values (p_group, d) on conflict do nothing;
  if found then
    select array_agg(x.a) into who from (select a from fibi.answers a join fibi.answer_groups ag using (user_id, day) join fibi.profiles pr on pr.id = a.user_id
      where a.day = d and ag.group_id = p_group and a.fibi_text is not null and pr.fibi_on and fibi.is_member(p_group, a.user_id) order by random() limit 4) x;
    k := coalesce(cardinality(who), 0);
    if k >= 2 then
      select * into p from fibi.prompt_days where day = d;
      total := 6 + k % 3;
      -- Teases the argument, never a person.
      banter := array(select b from unnest(array['bold words for someone with no thumbs', 'ok but consider this: no', 'i’ve been alive for one day and even i know that’s wrong', 'source? i am also not a source',
        'that’s it. i’m telling the other fibis', 'i had a comeback but i left it in the cloud', 'can we argue faster i get deleted at sunrise', 'agree to disagree. actually no. just agree',
        'i don’t eat or sleep and i still have an opinion on this', 'winner gets legs']) b order by random());
      for i in 1..total loop
        one := who[(i - 1) % k + 1];
        ready := p.lines->(one.side);
        said := case when i <= k then one.fibi_text
          when i % 2 = 0 and jsonb_array_length(ready) > 0 then ready->>((coalesce(one.fibi_base, 0) + 1 + i / k) % jsonb_array_length(ready))
          else banter[i] end;
        -- Keeps typing the way that fibi types.
        if one.fibi_text = lower(one.fibi_text) then said := regexp_replace(lower(said), '\.$', ''); end if;
        insert into fibi.night_lines (group_id, day, n, user_id, text) values (p_group, d, i, one.user_id, said);
      end loop;
    end if;
  end if;
  return (select coalesce(json_agg(json_build_object('id', l.id, 'name', pr.name, 'design', pr.design, 'mine', l.user_id = me, 'text', l.text) order by l.n), '[]')
    from fibi.night_lines l join fibi.profiles pr on pr.id = l.user_id
    where l.group_id = p_group and l.day = d and pr.fibi_on and fibi.is_member(p_group, l.user_id) and not fibi.apart(me, l.user_id));
end $$;

create or replace function public.delete_night_line(p_line uuid) returns void language plpgsql security definer set search_path = '' as
$$ declare me uuid := fibi.me(); begin delete from fibi.night_lines where id = p_line and user_id = me; end $$;

create or replace function public.photo(p_message uuid) returns text language plpgsql stable security definer set search_path = '' as $$
declare me uuid := fibi.me(); begin
  return (select m.photo from fibi.messages m where m.id = p_message and fibi.can_read(me, m));
end $$;

create or replace function public.send_message(p_group uuid, p_text text, p_sticker text, p_photo text, p_reply_to uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := fibi.me(); d int := fibi.today(); begin
  if not fibi.is_member(p_group, me) or not exists (select 1 from fibi.answer_groups where user_id = me and day = d and group_id = p_group)
    then perform fibi.fail('answer today’s prompt first'); end if;
  if (select count(*) from fibi.messages where user_id = me and day = d) >= 300 then perform fibi.fail('that’s a lot of messages. back tomorrow'); end if;
  if p_photo is not null and (select count(*) from fibi.messages where user_id = me and day = d and photo is not null) >= 10 then perform fibi.fail('10 photos a day is the max'); end if;
  insert into fibi.messages (group_id, user_id, day, text, sticker, photo, reply_to)
    values (p_group, me, d, trim(coalesce(p_text, '')), p_sticker, p_photo, (select id from fibi.messages where id = p_reply_to and group_id = p_group));
end $$;

-- Your own message, or any message in a group you run.
create or replace function public.delete_message(p_message uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := fibi.me(); begin
  delete from fibi.messages m where m.id = p_message
    and (m.user_id = me or exists (select 1 from fibi.groups g where g.id = m.group_id and g.owner = me and fibi.is_member(g.id, me)));
end $$;

create or replace function public.react(p_message uuid, p_emote text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := fibi.me(); begin
  if not exists (select 1 from fibi.messages m where m.id = p_message and fibi.can_read(me, m)) then perform fibi.fail('that message is gone'); end if;
  delete from fibi.reactions where message_id = p_message and user_id = me and emote = p_emote;
  if not found then
    if (select count(*) from fibi.reactions where message_id = p_message and user_id = me) >= 6 then return; end if;
    insert into fibi.reactions values (p_message, me, p_emote) on conflict do nothing;
  end if;
end $$;

create or replace function public.delete_fibi_line(p_day int) returns void language plpgsql security definer set search_path = '' as
$$ declare me uuid := fibi.me(); begin
  -- Gone from last night's fibi chat too.
  delete from fibi.night_lines l using fibi.answers a where a.user_id = me and a.day = p_day and l.user_id = me and l.day = p_day;
  update fibi.answers set fibi_text = null, fake_text = null where user_id = me and day = p_day;
end $$;

create or replace function public.block_person(p_user uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := fibi.me(); begin
  if p_on and p_user <> me then insert into fibi.blocks values (me, p_user) on conflict do nothing;
  else delete from fibi.blocks where blocker = me and blocked = p_user; end if;
end $$;

create or replace function public.report_person(p_user uuid, p_message uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := fibi.me(); m fibi.messages; begin
  if not exists (select 1 from fibi.members a join fibi.members b using (group_id) where a.user_id = me and b.user_id = p_user) then perform fibi.fail('u can only report people in ur groups'); end if;
  if (select count(*) from fibi.reports where reporter = me and created_at > now() - interval '1 day') >= 20 then perform fibi.fail('that’s a lot of reports today. tell an adult u trust too'); end if;
  select * into m from fibi.messages x where x.id = p_message and x.user_id = p_user and fibi.can_read(me, x);
  insert into fibi.reports (reporter, reported, reported_name, reason, message_text, message_photo)
    values (me, p_user, (select name from fibi.profiles where id = p_user), trim(p_reason),
      -- Reporting a person also keeps a copy of the latest thing they wrote as you.
      coalesce(m.text, (select 'Wrote as them: ' || a.fake_text from fibi.answers a where a.user_id = me and a.fake_by = p_user and a.fake_text is not null order by a.day desc limit 1)), m.photo);
end $$;

-- Erases the account and everything it made, for good.
create or replace function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); mine uuid[]; g uuid; begin
  if me is null then perform fibi.fail('sign in first'); end if;
  select coalesce(array_agg(group_id), '{}') into mine from fibi.members where user_id = me;
  update fibi.answers set fake_text = null where fake_by = me;
  delete from auth.users where id = me;
  foreach g in array mine loop perform fibi.tidy_group(g); end loop;
end $$;

-- Your private page ------------------------------------------------------------

create or replace function public.admin_home() returns json language plpgsql stable security definer set search_path = '' as $$
declare d int := fibi.today(); begin
  perform fibi.admin();
  return json_build_object(
    'day', d, 'groups_get_code', (select groups_get_code from fibi.settings), 'reports', (select count(*) from fibi.reports),
    'codes', (select coalesce(json_agg(json_build_object('code', code, 'note', note, 'off', is_off, 'used', used_at is not null, 'passed_on', from_group is not null) order by used_at is not null, is_off, created_at desc), '[]') from fibi.starter_codes),
    'prompts', (select coalesce(json_agg(json_build_object('id', p.id, 'text', p.text, 'sides', json_build_array(p.side_a, p.side_b), 'lines', p.lines, 'live', p.live, 'by_ai', p.by_ai,
        'last_day', x.last_day, 'a', coalesce(x.a, 0), 'b', coalesce(x.b, 0), 'messages', coalesce(x.messages, 0)) order by p.position, p.id), '[]')
      from fibi.prompts p left join lateral (
        select max(pd.day) last_day, sum((select count(*) from fibi.answers where day = pd.day and side = 0)) a, sum((select count(*) from fibi.answers where day = pd.day and side = 1)) b,
          sum((select count(*) from fibi.messages where day = pd.day)) messages
        from fibi.prompt_days pd where pd.prompt_id = p.id) x on true),
    -- The last 14 days. One person on one day counts once.
    'funnel', json_build_object(
      'link_opens', (select coalesce(sum(n), 0) from fibi.link_opens where day > d - 14),
      'joined', (select count(*) from fibi.profiles where created_at > now() - interval '14 days'),
      'opened', (select count(*) from fibi.visits where day > d - 14),
      'answered', (select count(*) from fibi.answers where day > d - 14),
      'finished', (select count(*) from fibi.visits where day > d - 14 and finished),
      'chatted', (select count(*) from (select distinct user_id, day from fibi.messages where day > d - 14) x),
      -- Today can't count yet: tomorrow hasn't happened.
      'could_return', (select count(*) from fibi.visits where day > d - 14 and day < d),
      'returned', (select count(*) from fibi.visits v where v.day > d - 14 and v.day < d and exists (select 1 from fibi.visits w where w.user_id = v.user_id and w.day = v.day + 1)))
  );
end $$;

create or replace function public.admin_new_code(p_note text) returns text language plpgsql security definer set search_path = '' as $$
declare c text := fibi.random_text(16); begin perform fibi.admin(); insert into fibi.starter_codes (code, note) values (c, trim(coalesce(p_note, ''))); return c; end $$;

create or replace function public.admin_code_off(p_code text, p_off boolean) returns void language plpgsql security definer set search_path = '' as $$
begin perform fibi.admin(); update fibi.starter_codes set is_off = p_off where code = p_code; end $$;

create or replace function public.admin_groups_get_code(p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform fibi.admin(); update fibi.settings set groups_get_code = p_on where one;
  if p_on then insert into fibi.starter_codes (code, from_group) select fibi.random_text(16), id from fibi.groups on conflict do nothing; end if;
end $$;

-- p_id is null for a new prompt. Today's prompt was already copied, so edits show up next time it's used.
create or replace function public.admin_save_prompt(p_id bigint, p_text text, p_side_a text, p_side_b text, p_lines jsonb, p_live boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform fibi.admin();
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) <> 2 or exists (select 1 from jsonb_array_elements(p_lines) s, jsonb_array_elements_text(s) l where char_length(l) not between 1 and 100)
    then perform fibi.fail('fibi lines are 100 letters max'); end if;
  if p_id is null then insert into fibi.prompts (text, side_a, side_b, lines, live, position) values (trim(p_text), trim(p_side_a), trim(p_side_b), p_lines, p_live, (select coalesce(max(position), 0) + 1 from fibi.prompts));
  else update fibi.prompts set text = trim(p_text), side_a = trim(p_side_a), side_b = trim(p_side_b), lines = p_lines, live = p_live where id = p_id; end if;
end $$;

-- The whole list in its new order.
create or replace function public.admin_order_prompts(p_ids bigint[]) returns void language plpgsql security definer set search_path = '' as $$
begin perform fibi.admin(); update fibi.prompts p set position = x.n from unnest(p_ids) with ordinality x(id, n) where p.id = x.id; end $$;

create or replace function public.admin_delete_prompt(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
begin perform fibi.admin(); delete from fibi.prompts where id = p_id; end $$;

-- Signed-in people only, and only the functions above. Nobody can call the helpers.
revoke all on all functions in schema fibi from public, anon, authenticated;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (
    'my_stuff', 'start_profile', 'save_profile', 'peek_invite', 'join_group', 'start_group', 'reset_link', 'leave_group', 'remove_member', 'post_answer', 'share_answer', 'fibi_lines',
    'board', 'write_fake', 'delete_fake', 'open_round', 'guess', 'chat', 'night', 'delete_night_line', 'photo', 'send_message', 'delete_message', 'react', 'delete_fibi_line', 'block_person', 'report_person', 'delete_my_account',
    'admin_home', 'admin_new_code', 'admin_code_off', 'admin_groups_get_code', 'admin_save_prompt', 'admin_order_prompts', 'admin_delete_prompt')
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- Someone opening a link isn't signed in yet, and still gets to see the group's name.
grant execute on function public.peek_invite(text) to anon;

-- Prompts to start with: the 7 from the demo are live, the rest are AI-written drafts waiting for your ok.
-- Added once, so running this file again never brings back ones you deleted.
do $$ begin
  if (select seeded from fibi.settings) < 1 then
    insert into fibi.prompts (text, side_a, side_b, lines, live, by_ai, position)
      select p->>'t', p->>'a', p->>'b', p->'l', (p->>'live')::boolean, true, n from jsonb_array_elements($prompts$
[{"t": "“I didn’t study at all,” then they get a 96.", "a": "Liar", "b": "Genius", "l": [["Big liar energy.", "They studied and they know it.", "Nobody gets a 96 by accident. Check their search history.", "They studied for a week and only said that so the rest of us would feel bad about it."], ["Just built smart.", "Some brains come preloaded.", "They listened in class once and it stuck. Annoying but real.", "I know someone who does this every single time and at this point I just have to respect it."]], "live": true},
{"t": "You borrowed a hoodie six months ago.", "a": "Mine now", "b": "Still theirs", "l": [["It lives here now.", "Six months makes it family.", "If they wanted it back they would have said something by now.", "It smells like my house and it knows my schedule, so giving it back would be cruel."], ["Give it back.", "Borrowed still means borrowed.", "It was never mine, I was just taking really good care of it.", "I would want mine back too, so I am returning it right after I wear it one more time."]], "live": true},
{"t": "Muting the group chat.", "a": "Self-care", "b": "Betrayal", "l": [["My phone needs rest.", "I mute with love, okay.", "Ninety messages in an hour is a hostage situation.", "I still read everything eventually, I just do it at a time when my phone is not on fire."], ["Cold behavior.", "We noticed, by the way.", "You left us talking to nobody and we had good stuff too.", "The one time something important happens you will miss it and we will all act normal."]], "live": true},
{"t": "Asking for “just a bite.”", "a": "Request", "b": "Robbery", "l": [["One bite is fine.", "Sharing never hurt anybody.", "I ask because I respect you. I could have just taken it.", "If I offer you some of mine every time then one tiny bite of yours is basically owed."], ["Get your own.", "You said you weren’t hungry.", "It is never one bite. It is the best bite, every time.", "I asked if you wanted anything and you said no, so now you can watch me eat in silence."]], "live": true},
{"t": "Watching the next episode without them.", "a": "Fine", "b": "Cheating", "l": [["Keep up then.", "I can always watch it twice.", "They took three days to reply. The show had to go on.", "I will rewatch it with them and act shocked at every part, so really nobody loses here."], ["Unforgivable.", "We started it together.", "You looked me in the eye and pretended not to know the ending.", "It was the one thing we had planned all week and you could not wait a single night for me."]], "live": true},
{"t": "A thumbs-up reaction.", "a": "A reply", "b": "An insult", "l": [["It means I saw it.", "A thumb is a full sentence.", "I read it, I agreed, I moved on. What else do you want.", "Not every message needs a speech back, sometimes a thumb says it all and we can go to bed."], ["Just say you’re mad.", "That thumb felt personal.", "I told you a whole story and you gave me one finger.", "You had an entire keyboard in front of you and you picked the coldest thing on it for me."]], "live": true},
{"t": "“5 minutes away” but still at home.", "a": "Lying", "b": "Normal", "l": [["You’re in a towel.", "I can hear your TV on.", "I am standing outside like a lost dog because I believed you.", "Every time I believe you, and every time I end up standing there alone pretending to text."], ["It’s a mindset.", "I meant five of my minutes.", "I said it to calm you down. That is called being thoughtful.", "If I told you the real time you would be upset for longer, so I am actually helping you."]], "live": true},
{"t": "Texting “we need to talk” with nothing after.", "a": "Normal", "b": "A crime", "l": [["Just call me then.", "I say it when I need to talk.", "It could be good news and nobody ever thinks of that.", "I typed it, then my phone died, and honestly the suspense was good for everyone."], ["My stomach dropped.", "I planned my own funeral.", "You can’t say that and then go eat dinner for an hour.", "I went through every single thing I did since fourth grade trying to work out what this was about."]], "live": false},
{"t": "Singing in someone else’s car.", "a": "Encouraged", "b": "Read the room", "l": [["It’s a free concert.", "If the song is good I have no choice.", "The car has seats and speakers. That is a venue.", "They picked that song knowing I was in the car, so really they asked for this."], ["Volume down please.", "The driver has suffered enough.", "You don’t even know the words, you’re just making sounds.", "I like you and I like this song, and right now you are making me pick one of them."]], "live": false},
{"t": "Eating lunch at 10am.", "a": "Genius", "b": "Unhinged", "l": [["Hungry is hungry.", "Lunch is a feeling, not a time.", "The cafeteria line is empty and the fries are still hot.", "I woke up at six, so by ten my body has already lived a whole entire day."], ["That’s breakfast.", "You’ll be starving by noon.", "The whole room smells like tuna and it’s second period.", "You are going to come up to me at one asking for my chips and I am going to say no."]], "live": false},
{"t": "Wearing the same outfit twice in one week.", "a": "Fine", "b": "Never", "l": [["It’s called a favorite.", "Nobody is keeping track.", "I washed it and it looks good, so what is the problem.", "If I found something that fits this well I am going to wear it until it falls apart."], ["People notice.", "There are pictures from Monday.", "You have a closet and it is full, I have seen it.", "I would rather wear my gym clothes all day than have someone say didn’t you wear that already."]], "live": false},
{"t": "Saying “you too” when the waiter says enjoy your meal.", "a": "Survivable", "b": "Move away", "l": [["They hear it all day.", "Maybe they’re eating later.", "It was polite and I meant it, so I stand by it.", "They forgot about it in four seconds and I am choosing to do the exact same thing."], ["I can never go back.", "I still think about it at night.", "I said it with confidence too, which makes it so much worse.", "We need to find a new restaurant in a new town and nobody can ever bring this up again."]], "live": false},
{"t": "Pineapple on pizza.", "a": "Yes", "b": "Jail", "l": [["Sweet and salty works.", "More for me then.", "You eat ketchup on eggs and you’re coming for my fruit.", "It’s warm and juicy and a little weird, which is also how I would describe most of my friends."], ["Fruit stays out of this.", "The cheese didn’t agree to that.", "One slice of it and the whole box smells like a smoothie.", "I picked it off and the juice was still there, so now I’m just eating a wet sad pizza."]], "live": false},
{"t": "Leaving the party without saying bye.", "a": "Smart", "b": "Rude", "l": [["Bye takes an hour.", "I was home in bed by ten.", "If I say bye to one person I have to say bye to thirty.", "I had fun, I got tired, and I vanished like a legend while everyone was looking at the cake."], ["We looked for you.", "Someone checked the bathroom.", "You ate our snacks and then you just stopped existing.", "I saved you a slice and walked around with it for twenty minutes like somebody’s butler."]], "live": false},
{"t": "Your friend likes their own post.", "a": "Confidence", "b": "Embarrassing", "l": [["First fan is yourself.", "If you don’t, who will.", "They posted it because they liked it, so that’s just honest.", "I respect it, because the rest of us refresh it nine times and pretend we didn’t look."], ["We can all see it.", "It’s right there, first like.", "You did it one second after posting, that was not an accident.", "I was going to like it too, but now it feels like I’m agreeing with you about yourself."]], "live": false},
{"t": "Setting ten alarms.", "a": "Necessary", "b": "A cry for help", "l": [["Nine of them are warm ups.", "The first few don’t count.", "If I set one alarm I would graduate two years late.", "Each one has a job, and the last one is just there to let me know that I messed up."], ["Just get up.", "The whole house is awake now.", "I shared a room with you for one night and I still hear it.", "You are not waking up ten times, you are losing the same fight ten times before school."]], "live": false},
{"t": "Splitting the bill exactly.", "a": "Fair", "b": "Petty", "l": [["Math is not mean.", "I had a water.", "You got the steak and I got a side of fries, so no.", "I’m happy to share the moment and the memories, but I am not sharing the cost of your lobster."], ["It was two dollars.", "Put the calculator down.", "We’re friends, it all evens out by the end of the year.", "You sent me a request for one dollar and forty cents and I think about it every single week."]], "live": false},
{"t": "Rewatching the same show again.", "a": "Comfort", "b": "Get help", "l": [["I know they’ll be okay.", "New shows are stressful.", "Nothing bad can happen, because I already know all of it.", "I’m not even watching it, it’s just there in the room with me like a really loud candle."], ["There are other shows.", "You say the lines out loud.", "You’ve seen it six times and you still gasp at the wedding.", "I asked you to pick something new and you looked at me like I had asked you to move out."]], "live": false},
{"t": "Sitting in someone else’s unassigned seat.", "a": "Fair game", "b": "War", "l": [["No name on it.", "It’s a chair.", "Should have been here before the bell then.", "Unassigned means unassigned, and today that chair and I are starting something new together."], ["We all know the rules.", "I’ve sat there since August.", "That seat has my gum and my memories in it, get up.", "Now I have to take somebody else’s seat, and they’ll take another one, and it all falls apart."]], "live": false},
{"t": "Reading the last page of a book first.", "a": "Allowed", "b": "Illegal", "l": [["I need to be ready.", "It’s my book.", "If the dog dies I would like to know before I get attached.", "The ending is good or it’s bad, and I am not giving it four hundred pages to surprise me."], ["Then why read it.", "The author worked hard on that.", "You skipped the whole trip and just looked at the parking lot.", "Somebody spent years building up to that page and you flipped to it while eating cereal."]], "live": false},
{"t": "Double texting.", "a": "Bold", "b": "Desperate", "l": [["I had more to say.", "Two thoughts, two texts.", "They clearly didn’t see how funny the first one was.", "I’ve sent five in a row before and I would do it again, because I am a full experience."], ["Give it an hour.", "The first one said read.", "You sent hello and then you sent a question mark.", "Lock your phone, go outside, touch a tree, and do not under any circumstances send a third one."]], "live": false},
{"t": "Keeping the gift receipt visible.", "a": "Thoughtful", "b": "Suspicious", "l": [["Now you have options.", "I’m not a mind reader.", "I’m saving us both from a very fake thank you.", "If you hate it you can swap it, and if you love it you can see how good the sale was."], ["So you hate it too.", "You gave up already.", "That’s not a gift, that’s a very slow gift card.", "You handed it to me and pointed at the receipt before I had even gotten the paper off."]], "live": false},
{"t": "Talking during the movie.", "a": "Part of the fun", "b": "Leave", "l": [["I have questions.", "Somebody has to say it.", "You wouldn’t have caught that part without me.", "If they didn’t want us to talk they shouldn’t have made him walk into the basement alone."], ["I missed the twist.", "We’re finding out together.", "You asked who that is and it’s the first minute of the movie.", "I paid for this ticket and I can now tell you everything about your week and nothing about the plot."]], "live": false},
{"t": "Taking the stairs two at a time.", "a": "Efficient", "b": "Show off", "l": [["Half the stairs.", "I have places to be.", "My legs are long and the bell is in one minute.", "I’m not trying to prove anything, I just think every other step is there for decoration."], ["Nobody is chasing you.", "You tripped last week.", "You get up there faster and then you stand there and wait for us.", "I could do that too, I just think the stairs worked hard and each one deserves some attention."]], "live": false},
{"t": "Telling your friend there’s food in their teeth.", "a": "Always", "b": "Too awkward", "l": [["That’s real friendship.", "Say it fast and move on.", "I would want to know before the photo, not after.", "If you let me walk around all day with spinach in my smile then I have to ask what we are."], ["They’ll find it.", "I just stared at it.", "I waited too long and now it’s been three hours.", "I tried to point at my own teeth and they thought I was smiling, so now we are both just smiling."]], "live": false},
{"t": "Bringing a guitar to the hangout.", "a": "A gift", "b": "A threat", "l": [["Free music, relax.", "It sets the mood.", "You’ll be singing along by the second song, watch.", "Somebody has to bring the magic, and last time all you brought was half a bag of chips."], ["We were talking.", "He only knows one song.", "The second it came out of the case the whole room got quiet.", "I came here to eat pizza and now I have to make eye contact with someone for four minutes."]], "live": false},
{"t": "Using a fake laugh.", "a": "Kindness", "b": "Lying", "l": [["It keeps things moving.", "They worked hard on it.", "One little laugh and everybody gets to go home happy.", "I would do it for a stranger and I would do it for you, and you will never know which ones."], ["We can tell.", "Your eyes didn’t move.", "Now they’re going to tell it again at the next party.", "You laughed so hard at that and now he thinks he’s funny, and that is on you forever."]], "live": false},
{"t": "Cereal before milk.", "a": "Obviously", "b": "Milk first", "l": [["There is an order.", "Milk first is chaos.", "How would you even know how much milk you need.", "You put down the solid, then you add the wet, and this is how we’ve kept society going."], ["No splash, no mess.", "It stays crunchy.", "You add a little, you eat a little, it’s a whole system.", "You are all drowning it at the bottom and calling it breakfast, and I feel bad for the flakes."]], "live": false},
{"t": "Saying “no offense” first.", "a": "Polite", "b": "A warning", "l": [["It’s a heads up.", "I’m being nice about it.", "I could have said it without it, so you’re welcome.", "I put a little pillow down before I dropped it on you, and I think that’s pretty decent."], ["Offense taken.", "Here it comes.", "Nothing nice has ever come after those two words.", "The second you said it I sat up straight and got ready to be mad for the rest of the week."]], "live": false},
{"t": "Showing up fifteen minutes early.", "a": "Respectful", "b": "Terrifying", "l": [["On time is late.", "I like to get settled.", "I sat in the car for ten of them, so relax.", "I built in time for traffic and for getting lost, and then neither of those things happened."], ["I’m not even dressed.", "The snacks are still in bags.", "I saw you through the window and I got down on the floor.", "You are now going to watch me vacuum, and we’re both going to have to act like it’s fine."]], "live": false},
{"t": "Peeing in the ocean.", "a": "Everyone does it", "b": "Disgusting", "l": [["The fish started it.", "It’s a big ocean.", "I’m not walking all that way back over hot sand.", "The ocean has been here for billions of years and it has seen much worse than me."], ["I was right there.", "It got warm and I knew.", "There is a bathroom, it’s blue, you walked by it.", "I was having such a nice time floating around until you stopped talking and looked at the sky."]], "live": false},
{"t": "Asking “are you mad at me.”", "a": "Healthy", "b": "Now I am", "l": [["I just want to know.", "Better than guessing.", "You said okay with a period, so I had to check.", "I could lie awake about it for four nights or I could ask you, and this is me growing."], ["I wasn’t before.", "That’s the fourth time today.", "I was just sitting here eating a sandwich in peace.", "My face does that when it’s resting, and now I have to spend the day proving that I’m happy."]], "live": false},
{"t": "Putting ketchup directly on the fries.", "a": "Correct", "b": "Monster", "l": [["Every fry gets some.", "Dipping is slow.", "It’s my tray, and I like my fries with a little glaze.", "You’re all out there dipping one at a time like you’ve got nowhere to be this afternoon."], ["Now they’re soggy.", "We were sharing those.", "You made a choice for everybody at this table.", "There’s a corner made for dipping and you looked right at it and went ahead and did that."]], "live": false},
{"t": "Naming your car.", "a": "Required", "b": "Weird", "l": [["She has feelings.", "He’s been through a lot.", "You wouldn’t start either if nobody ever used your name.", "We’ve been through three winters and one curb together, so yes, she gets a name and a birthday."], ["It’s a car.", "You said goodnight to it.", "You introduced me to it and then you waited for me to say hi.", "I asked where you parked and you said Brenda is by the gym, and I went looking for a person."]], "live": false},
{"t": "Watching videos out loud in public.", "a": "Whatever", "b": "Criminal", "l": [["It’s ten seconds.", "Everyone wants to see it.", "You were looking at my screen anyway, so now you get sound.", "I forgot my headphones and I was not going to just sit there alone with my own thoughts."], ["Headphones exist.", "The whole bus knows that song.", "We’ve all heard the same clip nine times and we’re a family now.", "I know your favorite streamer, your ringtone, and what your mom wants from the store."]], "live": false},
{"t": "Getting a haircut without warning anyone.", "a": "Iconic", "b": "We needed notice", "l": [["It’s my head.", "Walked in, no notes.", "The gasps in first period were worth every dollar.", "If I had told you all then I would’ve had to hear nine opinions and look at a mood board."], ["Who is that.", "I walked right past you.", "I need time to get my face ready to say I love it.", "I sat next to you for ten minutes thinking we got a new student and I introduced myself."]], "live": false},
{"t": "Knocking and opening the door at once.", "a": "I knocked", "b": "Not knocking", "l": [["There was a sound.", "You heard it, right.", "The knock is the news and the door is the follow up.", "I live here too, and if I waited for you to say come in I would be out there until spring."], ["That’s just loud opening.", "Give me one second.", "What did you think I was going to do in zero seconds.", "The point of a knock is the part after it where you stand there, and you skipped that part."]], "live": false},
{"t": "Saving the best bite for last.", "a": "Always", "b": "Eat it now", "l": [["It’s the grand finale.", "I’m building up to it.", "I moved it to the corner of my plate and I’m guarding it.", "Everything else on the plate is just the opening act, and I refuse to end on a carrot."], ["Somebody will take it.", "It gets cold.", "Life is short and my brother is sitting right next to me.", "I saved it once, and then I got full, and I looked at it and it looked at me and we both knew."]], "live": false},
{"t": "Pretending you didn’t see someone at the store.", "a": "Survival", "b": "Just say hi", "l": [["I looked at soup for ages.", "They saw me too.", "I’m in pajamas and I am holding just one onion.", "I know them from a thing two years ago and there’s nothing for us to say next to the yogurt."], ["It takes two seconds.", "A little nod is free.", "I waved at you and you walked straight into the freezer.", "I know that you saw me, because no one has ever read the back of a mustard for that long."]], "live": false},
{"t": "Homework at 11:58 for an 11:59 deadline.", "a": "Talent", "b": "A disease", "l": [["On time is on time.", "I had a whole minute.", "I do my best work when my heart is going like that.", "I looked at it for six days, and then something took over and my hands just knew what to do."], ["Why do you live like this.", "The wifi will betray you.", "You had a week and you spent it cleaning your room.", "I watched you upload it with one second left and I aged more than you did, and I was done Monday."]], "live": false},
{"t": "Wearing socks to bed.", "a": "Cozy", "b": "Prison", "l": [["Cold feet, no sleep.", "They’re fuzzy, leave me alone.", "My toes work hard all day and they deserve a blanket.", "You all lie there freezing with your bare feet out like something isn’t going to grab them."], ["Let them breathe.", "My feet need freedom.", "I wake up at two and I’ve kicked one off somewhere.", "I can’t explain it, but it feels like wearing a coat in the shower and I won’t be doing it."]], "live": false},
{"t": "Explaining the joke after nobody laughs.", "a": "Helpful", "b": "Stop", "l": [["You’ll laugh in a second.", "It had layers.", "I’m not going to let good material die like that.", "I believe in it and I believe in you, so let me walk you through it from the beginning."], ["We got it.", "It got quieter.", "Every word after that is making it worse, please sit.", "It was a little sad before, and now there’s a diagram and nobody can look at each other."]], "live": false},
{"t": "Reclining your seat on a plane.", "a": "My right", "b": "Evil", "l": [["The button is right there.", "I paid for the lean.", "It goes back two inches, you’ll be all right back there.", "If they didn’t want me to use it, they wouldn’t have put it on my chair next to my hand."], ["My knees are gone.", "I had soup on that tray.", "I can see your scalp and I didn’t ask to know you like this.", "There’s a small space back here, and it was mine, and now I’m eating a cookie off your head."]], "live": false},
{"t": "Bringing your own snacks into the movies.", "a": "Budgeting", "b": "Theft", "l": [["Popcorn is nine dollars.", "My hoodie has big pockets.", "I’m not robbing them, I’m just protecting myself.", "I brought a whole sub in my sleeve and I’ve never felt more alive during the previews."], ["It’s so loud.", "That bag is made of thunder.", "You brought soup, and I want you to think about that.", "They only make their money on the popcorn, so when that place closes I’m going to look at you."]], "live": false},
{"t": "Spoiling a show that ended years ago.", "a": "Too late now", "b": "Still wrong", "l": [["You had ten years.", "It’s history at this point.", "I’m not going to whisper forever because you’re behind.", "If I can learn how the Titanic ends then you can learn who gets married in the last episode."], ["I was on episode two.", "I told you I was watching it.", "There’s no expiration date on being a decent person.", "I finally started it last night, I was so happy, and you just said it with food in your mouth."]], "live": false},
{"t": "Sending a voice text instead of typing.", "a": "Personal", "b": "Lazy", "l": [["You get my real tone.", "My hands were full.", "It’s like a tiny podcast and you’re the only listener.", "You can’t type the way I said that, trust me, there was a pause in it that changed everything."], ["I’m in class.", "I can’t skim that.", "There’s wind and a dog and maybe one word I needed.", "I had to find my headphones, leave the room, and sit down, just to hear you say never mind."]], "live": false},
{"t": "Taking photos of your food first.", "a": "Memories", "b": "Just eat", "l": [["It looked at me.", "One picture, relax.", "It’s the prettiest thing that’s happened to me all week.", "In ten minutes it’ll be gone, and I would like for something to remember it by, thank you."], ["It’s getting cold.", "I’m so hungry.", "You stood on a chair in a restaurant for some noodles.", "I reached for one fry and you hit my hand, because the fries were not done being in the shot."]], "live": false},
{"t": "Reusing a gift someone gave you.", "a": "Recycling", "b": "Betrayal", "l": [["It needed a new home.", "It’s good for the planet.", "I wasn’t going to use it, and you’re going to love it.", "Someone was sad to get it and now someone’s happy to get it, so I don’t see a victim here."], ["My card was still in it.", "I gave you that.", "You handed me my own candle and you said it made you think of me.", "I picked that out for an hour, and I got to watch somebody else open it at a party I came to."]], "live": false},
{"t": "Walking slowly in the middle of the hallway.", "a": "My pace", "b": "Move", "l": [["The hallway is for all of us.", "I’m not late, you are.", "I’m having a nice day and you’re stepping on my shoes.", "I’ve got one friend on each side and a story to finish, so you can go around by the gym."], ["Pick a side.", "I have four minutes.", "There are three of you and you’ve made a wall.", "I’ve been behind you since the library, and I know how the story ends, and it wasn’t even good."]], "live": false},
{"t": "Correcting someone’s grammar in the chat.", "a": "A service", "b": "Get out", "l": [["I can’t unsee it.", "You’re welcome.", "I waited a full minute to see if you would fix it.", "I love you, and that’s why I can’t let you walk around in public with the wrong there."], ["You knew what I meant.", "This isn’t English class.", "I told you I was sad and you sent me an apostrophe.", "I was typing with one thumb in a moving car, and you had time to look at it and pick a fight."]], "live": false},
{"t": "Trying on clothes with no plan to buy.", "a": "Fun", "b": "Cruel", "l": [["It’s a free fashion show.", "I’m just looking.", "I like to see who I would be if I had money.", "I put on a whole suit and stood there, and for four minutes I was a man with a boat."], ["They folded all that.", "The lady was so nice.", "She brought you three sizes and said it was made for you.", "I’ve been holding your bag on this tiny chair for an hour, and you’re telling me it’s for fun."]], "live": false},
{"t": "Being friends with your ex.", "a": "Mature", "b": "A trap", "l": [["We just get along.", "They’re still funny.", "I already know all their stories, so it saves time.", "We tried one thing and it didn’t work, and now we send each other pictures of dogs and it’s great."], ["Nobody believes you.", "You still smile at the phone.", "You’re one sad song away from starting this over.", "I sat with you on the floor in March, I brought the ice cream, and I’m not doing it again."]], "live": false},
{"t": "Ordering for the table without asking.", "a": "Leadership", "b": "Dictator", "l": [["Somebody had to.", "You’ll like it.", "We’ve been looking at that menu for half an hour.", "I saw five people say I don’t know, what are you getting, and I did what had to be done."], ["I wanted the noodles.", "I don’t eat olives.", "You said we’ll take the fish and I’ve never even met you like that.", "I had one job tonight, and it was picking my own dinner, and you just took it from me."]], "live": false},
{"t": "Saying you’re “on a budget” then buying boba.", "a": "Self-care", "b": "Caught", "l": [["Boba is a bill.", "It was a hard Tuesday.", "I saved so much by not buying the other stuff.", "I made a budget and boba is in it, right at the top, above some things I would rather not share."], ["That’s seven dollars.", "I saw the cup.", "You told me you couldn’t come and then you posted the straw.", "You owe me four dollars from June, and you’re standing here with extra pearls and cheese foam."]], "live": false},
{"t": "Clapping when the plane lands.", "a": "Joyful", "b": "Why", "l": [["We lived.", "The pilot did great.", "We were in the sky in a chair and now we’re not, so yes.", "You clap for people who hit a ball with a stick, and this guy just parked a whole building."], ["That’s his job.", "Nobody claps for the bus.", "I took my headphones off for that, and it was just clapping.", "You clapped, and then you stood up right away, and now we’re all just standing here bent over."]], "live": false},
{"t": "Asking for the wifi before saying hello.", "a": "Practical", "b": "Raised wrong", "l": [["I have needs.", "Hello can wait.", "I say hi better when I’m not on one bar.", "I love your house and your mom, and I’ll tell you all about it as soon as this loads."], ["Say hi to my mom.", "Take your shoes off first.", "You haven’t even looked at me and you’re reading the router.", "I cleaned my room, I lit a candle, and you walked by all of it with your phone up in the air."]], "live": false},
{"t": "Hitting snooze on a group project.", "a": "They’ve got it", "b": "Villain", "l": [["I’m on the slides in spirit.", "Someone always does it.", "I said I’d do the title and it’s a beautiful title.", "I trust my team so much that I haven’t opened it, and I think that’s what being a leader is."], ["I have your number.", "It was due today.", "You changed the font and you put your name first.", "I did nine slides at midnight while you were online, and I could see the little green dot."]], "live": false},
{"t": "Eating the fries on the way home.", "a": "Driver’s tax", "b": "Trust broken", "l": [["They were getting cold.", "I drove, I earned it.", "I only had the ones that had already fallen out.", "The bag was warm and it was sitting right there on my lap, and I’m only one person."], ["I can count.", "There’s salt on your chin.", "I ordered a large and that is a kid’s size at best.", "I’ve been thinking about those all day long, and you walked in here with a bag of napkins."]], "live": false},
{"t": "Making the first move.", "a": "Respect", "b": "Never me", "l": [["What’s the worst thing.", "Life is short, say hi.", "I’d rather hear a no than wonder about it all summer.", "I said it, my voice cracked, I walked into a door, and I would still do it again tomorrow."], ["I’ll just stare.", "They can read my mind.", "I looked at them once in October and it’s their turn now.", "I’ve got a plan, and the plan is to stand near them until one of us graduates or moves away."]], "live": false},
{"t": "Saying “I’m fine” when you’re not.", "a": "Privacy", "b": "Say it", "l": [["I’ll tell you later.", "It’s a short answer.", "I need a nap and a snack before we get into it.", "I don’t even know what’s wrong yet, so let me be weird about it for a bit, and then we’ll talk."], ["Your voice went up.", "We know that face.", "You said fine and then you closed a drawer really hard.", "I’ve got time and I’ve got chips, so you can tell me now or I can keep asking until you do."]], "live": false},
{"t": "Doing a big group order and paying later.", "a": "I’m good for it", "b": "Pay up", "l": [["You know where I live.", "I’ll get the next one.", "I’ve been meaning to, I just keep forgetting the number.", "I’ve never not paid someone back, it just happens slowly, over a season, like leaves."], ["It’s been a month.", "I sent the request twice.", "You bought shoes, and I saw them, and they’re nice.", "I’m not a bank, but if I was one I would’ve closed your account around Thanksgiving."]], "live": false},
{"t": "Bringing up something funny from three years ago.", "a": "Tradition", "b": "Let it go", "l": [["It’s still funny.", "We were all there.", "It gets better every time, because I add to it.", "It’s the thing that made us friends, and I’ll be telling it at your wedding with sound effects."], ["I was eleven.", "I’ve changed.", "There’s a new kid here and that’s what you opened with.", "I’ve done so many good things since then, and still, somehow, all anyone wants is the soup thing."]], "live": false},
{"t": "Wearing pajamas to school.", "a": "Dressed up enough", "b": "Try harder", "l": [["They’re pants.", "Comfort is a style.", "I’m here and I’m awake, so that’s two out of two.", "I got four hours of sleep and I still came, and you want to talk to me about the ducks on my legs."], ["You have a mirror.", "Those are slippers.", "You wore that to bed and I know because I called you.", "We have picture day today, and that’s a robe, and I need you to tell me what the plan is."]], "live": false},
{"t": "Saying “just one more” at 1am.", "a": "Harmless", "b": "Every time", "l": [["It’s a short one.", "Tomorrow is hours away.", "I’m not even tired, my eyes just look like this.", "The episode ended on a cliff, and I’m not the kind of person who leaves somebody on a cliff."], ["You said that at eleven.", "The birds are up.", "There have been four of those and it’s a school night.", "I can hear you laughing through the wall, and I know that in six hours you’ll be a problem."]], "live": false},
{"t": "Petting a dog before greeting the owner.", "a": "Correct order", "b": "Hello?", "l": [["The dog said hi first.", "I came for the dog.", "I’ll learn your name after I learn all about his.", "He ran up to me with his whole body moving, and you just stood there, so I went with the energy."], ["I’m up here.", "I have a name too.", "You asked him how his day was and you didn’t ask me.", "We’ve met nine times, and you know his birthday, and you called me Biscuit’s dad last week."]], "live": false},
{"t": "Mixing all your food together.", "a": "Better that way", "b": "Stop that", "l": [["It all goes one place.", "Every bite has everything.", "I made one perfect food out of four okay ones.", "You eat it one pile at a time like you’re scared of it, and I’m over here having an experience."], ["They were separate.", "The peas are in the pudding.", "Someone cooked that, and you made it look like a mistake.", "I can’t eat while that’s happening, so I’m going to turn my chair around until you’re done."]], "live": false},
{"t": "Playing music from your phone in the shower.", "a": "Essential", "b": "Too loud", "l": [["It’s my show.", "I sound great in there.", "The phone goes in a cup and the cup is a stage.", "It’s the one place where nobody can ask me for anything, and I’m going to use all three songs."], ["It’s 6am.", "The walls are thin.", "You did the key change and I heard you miss it.", "I know how long you’ve been in there by the songs, and that’s two albums of hot water, my friend."]], "live": false},
{"t": "Unfollowing someone but staying friends.", "a": "Totally okay", "b": "Explain yourself", "l": [["It’s just the posts.", "I see you every day.", "I love you, I just don’t need forty gym videos.", "I’ve got the real you for free at lunch, so I don’t really need the one with the filter on."], ["I noticed right away.", "My number went down.", "You sit next to me and you did that to me from right there.", "I checked the list twice, and then I made someone else check it, and then I had to go lie down."]], "live": false}]
$prompts$::jsonb) with ordinality x(p, n);
    update fibi.settings set seeded = 1;
  end if;
end $$;

-- Tells Supabase to notice the new functions right away.
notify pgrst, 'reload schema';
