-- PixelUni — NIE North · Supabase schema
-- Run once: Supabase dashboard → SQL Editor → New query → paste everything → Run.
-- It is safe to run again; nothing is dropped.

-- ---------------------------------------------------------------------------
-- 1. profiles: one row per student, created by the signup trigger only
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text not null,
  username text not null,
  usn text not null default '',
  section text not null default '',
  about text not null default '',
  instagram text not null default '',
  look jsonb,
  created_at timestamptz not null default now()
);

-- usernames are unique across the whole college, case-insensitively
create unique index if not exists profiles_username_lower on public.profiles (lower(username));

alter table public.profiles enable row level security;

drop policy if exists "profiles are readable by signed-in students" on public.profiles;
create policy "profiles are readable by signed-in students"
  on public.profiles for select to authenticated using (true);

drop policy if exists "students edit their own profile" on public.profiles;
create policy "students edit their own profile"
  on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- No insert policy on purpose: rows come from the trigger below, so a client
-- can never invent an account, pick another id, or skip the email check.

-- Column grants: students may read the public profile columns, and may edit
-- exactly four fields. Emails, ids and usernames stay out of reach, so the
-- anon key cannot harvest addresses or rename anyone.
revoke select on public.profiles from anon, authenticated;
grant select (id, username, usn, section, about, instagram, look, created_at)
  on public.profiles to authenticated;
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (section, about, instagram, look) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- 2. follows
-- ---------------------------------------------------------------------------
create table if not exists public.follows (
  follower uuid not null references public.profiles(id) on delete cascade,
  following uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower, following)
);

alter table public.follows enable row level security;

drop policy if exists "follows are readable" on public.follows;
create policy "follows are readable"
  on public.follows for select to authenticated using (true);

drop policy if exists "follow as yourself" on public.follows;
create policy "follow as yourself"
  on public.follows for insert to authenticated with check (follower = auth.uid());

drop policy if exists "unfollow as yourself" on public.follows;
create policy "unfollow as yourself"
  on public.follows for delete to authenticated using (follower = auth.uid());

-- ---------------------------------------------------------------------------
-- 3. friendships
-- ---------------------------------------------------------------------------
create table if not exists public.friendships (
  requester uuid not null references public.profiles(id) on delete cascade,
  addressee uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee)
);

alter table public.friendships enable row level security;

drop policy if exists "see your own friend requests" on public.friendships;
create policy "see your own friend requests"
  on public.friendships for select to authenticated
  using (requester = auth.uid() or addressee = auth.uid());

drop policy if exists "send your own requests" on public.friendships;
create policy "send your own requests"
  on public.friendships for insert to authenticated
  with check (requester = auth.uid() and status = 'pending');

drop policy if exists "accept requests addressed to you" on public.friendships;
create policy "accept requests addressed to you"
  on public.friendships for update to authenticated
  using (addressee = auth.uid())
  with check (addressee = auth.uid() and status = 'accepted');

drop policy if exists "remove your own friendships" on public.friendships;
create policy "remove your own friendships"
  on public.friendships for delete to authenticated
  using (requester = auth.uid() or addressee = auth.uid());

-- Friendship is symmetric; this helper lets the message policy ask "are these
-- two students actually friends?" without recursing through RLS.
create or replace function public.are_friends(a uuid, b uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester = a and f.addressee = b) or (f.requester = b and f.addressee = a))
  );
$$;

-- ---------------------------------------------------------------------------
-- 4. messages
-- ---------------------------------------------------------------------------
create table if not exists public.messages (
  id bigint generated always as identity primary key,
  sender uuid not null references public.profiles(id) on delete cascade,
  recipient uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 200),
  created_at timestamptz not null default now()
);

create index if not exists messages_pair on public.messages (sender, recipient, created_at);

alter table public.messages enable row level security;

drop policy if exists "read your own chats" on public.messages;
create policy "read your own chats"
  on public.messages for select to authenticated
  using (sender = auth.uid() or recipient = auth.uid());

drop policy if exists "message friends only" on public.messages;
create policy "message friends only"
  on public.messages for insert to authenticated
  with check (sender = auth.uid() and public.are_friends(sender, recipient));

-- live chat: the browser subscribes to new rows it is allowed to read
do $$
begin
  alter publication supabase_realtime add table public.messages;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

-- ---------------------------------------------------------------------------
-- 5. sign up: only @nie.ac.in addresses, one username per student
--
-- The app verifies a 6-digit code, so the "Confirm signup" email template in
-- Supabase → Authentication → Email Templates must contain the token. Replace
-- its body with something like:
--
--   <h2>Your PixelUni code is {{ .Token }}</h2>
--   <p>Enter it in the game to finish signing up.</p>
--
-- Keeping {{ .Token }} is what makes the code flow work; the default template
-- only carries {{ .ConfirmationURL }}.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_student()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  uname text := lower(coalesce(new.raw_user_meta_data->>'username', ''));
  student_usn text := upper(coalesce(new.raw_user_meta_data->>'usn', ''));
begin
  if new.email is null or lower(new.email) !~ '^[^@[:space:]]+@nie\.ac\.in$' then
    raise exception 'Only @nie.ac.in college emails can sign up.';
  end if;
  if uname !~ '^[a-z0-9_]{3,16}$' then
    raise exception 'Pick a username with 3-16 letters, numbers or underscores.';
  end if;
  if exists (select 1 from public.profiles p where lower(p.username) = uname) then
    raise exception 'That username is already taken.';
  end if;
  if student_usn !~ '^[A-Z0-9]{5,15}$' then
    raise exception 'Enter a valid USN.';
  end if;

  insert into public.profiles (id, email, username, usn, look)
  values (new.id, lower(new.email), uname, student_usn, null);

  return new;
end;
$$;

drop trigger if exists on_auth_student_created on auth.users;
create trigger on_auth_student_created
  after insert on auth.users
  for each row execute function public.handle_new_student();

-- ---------------------------------------------------------------------------
-- 6. blog site: any signed-in student posts, any signed-in student comments
-- ---------------------------------------------------------------------------
create table if not exists public.posts (
  id bigint generated always as identity primary key,
  author uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 400),
  created_at timestamptz not null default now()
);

create index if not exists posts_recent on public.posts (created_at desc);

alter table public.posts enable row level security;

drop policy if exists "posts are readable by signed-in students" on public.posts;
create policy "posts are readable by signed-in students"
  on public.posts for select to authenticated using (true);

drop policy if exists "post as yourself" on public.posts;
create policy "post as yourself"
  on public.posts for insert to authenticated with check (author = auth.uid());

drop policy if exists "delete your own posts" on public.posts;
create policy "delete your own posts"
  on public.posts for delete to authenticated using (author = auth.uid());

create table if not exists public.post_comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts(id) on delete cascade,
  author uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 280),
  created_at timestamptz not null default now()
);

create index if not exists post_comments_thread on public.post_comments (post_id, created_at);

alter table public.post_comments enable row level security;

drop policy if exists "comments are readable by signed-in students" on public.post_comments;
create policy "comments are readable by signed-in students"
  on public.post_comments for select to authenticated using (true);

drop policy if exists "comment as yourself" on public.post_comments;
create policy "comment as yourself"
  on public.post_comments for insert to authenticated with check (author = auth.uid());

drop policy if exists "delete your own comments" on public.post_comments;
create policy "delete your own comments"
  on public.post_comments for delete to authenticated using (author = auth.uid());

-- live blog: the browser subscribes to new posts and comments as they happen
do $$
begin
  alter publication supabase_realtime add table public.posts;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.post_comments;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

-- ---------------------------------------------------------------------------
-- 7. friend count: a public number without exposing who is friends with whom
--
-- The friendships policy only lets a student read their own rows, so a profile
-- page cannot count somebody else's friends directly. This runs as the owner
-- and returns nothing but the total.
-- ---------------------------------------------------------------------------
create or replace function public.friend_count(who uuid)
returns integer
language sql
security definer
stable
set search_path = public
as $$
  select count(*)::int
  from public.friendships f
  where f.status = 'accepted'
    and (f.requester = who or f.addressee = who);
$$;

grant execute on function public.friend_count(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. blog upvotes: one upvote per student per post, click again to take it back
-- ---------------------------------------------------------------------------
create table if not exists public.post_votes (
  post_id bigint not null references public.posts(id) on delete cascade,
  voter uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, voter)
);

create index if not exists post_votes_post on public.post_votes (post_id);

alter table public.post_votes enable row level security;

drop policy if exists "votes are readable by signed-in students" on public.post_votes;
create policy "votes are readable by signed-in students"
  on public.post_votes for select to authenticated using (true);

drop policy if exists "vote as yourself" on public.post_votes;
create policy "vote as yourself"
  on public.post_votes for insert to authenticated with check (voter = auth.uid());

drop policy if exists "remove your own vote" on public.post_votes;
create policy "remove your own vote"
  on public.post_votes for delete to authenticated using (voter = auth.uid());

-- live upvote counts: new votes arrive in the blog feed as they happen
do $$
begin
  alter publication supabase_realtime add table public.post_votes;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

-- ---------------------------------------------------------------------------
-- 9. notifications: upvotes, comments, follows, and new posts from follows
--
-- Rows are written by triggers, never by the browser, so a student can never
-- forge an inbox row for somebody else. Each student reads and marks read only
-- their own rows.
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('upvote', 'comment', 'follow', 'post')),
  post_id bigint references public.posts(id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_inbox on public.notifications (user_id, created_at desc);
create index if not exists notifications_unread on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;

drop policy if exists "read your own notifications" on public.notifications;
create policy "read your own notifications"
  on public.notifications for select to authenticated using (user_id = auth.uid());

drop policy if exists "mark your own notifications read" on public.notifications;
create policy "mark your own notifications read"
  on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "clear your own notifications" on public.notifications;
create policy "clear your own notifications"
  on public.notifications for delete to authenticated using (user_id = auth.uid());

-- Students may read the inbox fields and flip read_at. They may not insert:
-- every row comes from a trigger below.
revoke select, insert, update, delete on public.notifications from anon, authenticated;
grant select (id, actor, kind, post_id, read_at, created_at) on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant delete on public.notifications to authenticated;

-- One shared "add to an inbox" helper. Not callable by students.
create or replace function public.push_notification(target uuid, actor_id uuid, kind text, post bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if target is null or actor_id is null or target = actor_id then
    return;
  end if;
  insert into public.notifications (user_id, actor, kind, post_id)
  values (target, actor_id, kind, post);
end;
$$;

revoke execute on function public.push_notification(uuid, uuid, text, bigint) from public, anon, authenticated;

-- follow / unfollow
create or replace function public.notify_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.push_notification(new.following, new.follower, 'follow', null);
    return new;
  end if;
  delete from public.notifications
   where user_id = old.following and actor = old.follower and kind = 'follow';
  return old;
end;
$$;

drop trigger if exists follows_notify on public.follows;
create trigger follows_notify
  after insert or delete on public.follows
  for each row execute function public.notify_follow();

-- upvote / take it back
create or replace function public.notify_vote()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid;
begin
  if tg_op = 'INSERT' then
    select author into owner from public.posts where id = new.post_id;
    perform public.push_notification(owner, new.voter, 'upvote', new.post_id);
    return new;
  end if;
  select author into owner from public.posts where id = old.post_id;
  delete from public.notifications
   where user_id = owner and actor = old.voter and kind = 'upvote' and post_id = old.post_id;
  return old;
end;
$$;

drop trigger if exists post_votes_notify on public.post_votes;
create trigger post_votes_notify
  after insert or delete on public.post_votes
  for each row execute function public.notify_vote();

-- comment
create or replace function public.notify_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid;
begin
  select author into owner from public.posts where id = new.post_id;
  perform public.push_notification(owner, new.author, 'comment', new.post_id);
  return new;
end;
$$;

drop trigger if exists post_comments_notify on public.post_comments;
create trigger post_comments_notify
  after insert on public.post_comments
  for each row execute function public.notify_comment();

-- new post: everybody who follows the author
create or replace function public.notify_post()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications (user_id, actor, kind, post_id)
  select f.follower, new.author, 'post', new.id
  from public.follows f
  where f.following = new.author and f.follower <> new.author;
  return new;
end;
$$;

drop trigger if exists posts_notify on public.posts;
create trigger posts_notify
  after insert on public.posts
  for each row execute function public.notify_post();

-- live bell: new rows arrive in the browser as they happen
do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;
