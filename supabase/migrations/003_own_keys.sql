-- ============================================================================
--  003_own_keys.sql
--
--  Users' own keys for every paid service (Martin, 12 Dec 2026: the app relies
--  on users' own keys as much as possible). Extends public.user_keys from 001
--  (which already holds the DeepL key) with:
--    openai_key              OpenAI API key (all smart features)
--    youtube_key             YouTube Data API key (optional; stage C)
--    spotify_client_id       Spotify app client id (optional; stage C)
--    spotify_client_secret   Spotify app client secret (optional; stage C)
--
--  Same rules as the DeepL key: the owner may write, there is NO select
--  policy, so a key is never loaded back into the browser. The API reads it
--  with public.get_user_key() using the user's own JWT.
--
--  HOW TO APPLY
--  ------------
--  Paste this whole file into the Supabase dashboard -> SQL editor -> Run.
--  Idempotent: running it again changes nothing. Needs 001 applied first.
--
--  FUNCTIONS
--  ---------
--  public.user_key_status()            -> jsonb {deepl, openai, youtube, spotify}
--                                         booleans: which keys the caller has saved
--  public.get_user_key(p_kind)         -> text or null   (kind: deepl | openai |
--                                         youtube | spotify_id | spotify_secret)
--  public.set_user_key(p_kind, p_key)  -> boolean (true = saved, false = removed)
--                                         an empty or null key removes it
-- ============================================================================

begin;

alter table public.user_keys
  add column if not exists openai_key            text,
  add column if not exists youtube_key           text,
  add column if not exists spotify_client_id     text,
  add column if not exists spotify_client_secret text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'user_keys_own_keys_len') then
    alter table public.user_keys add constraint user_keys_own_keys_len check (
      (openai_key            is null or char_length(openai_key)            <= 300) and
      (youtube_key           is null or char_length(youtube_key)           <= 200) and
      (spotify_client_id     is null or char_length(spotify_client_id)     <= 200) and
      (spotify_client_secret is null or char_length(spotify_client_secret) <= 200)
    );
  end if;
end $$;

comment on table public.user_keys is
  'Each user''s own service keys (DeepL, OpenAI, YouTube, Spotify). Owner may insert/update/delete but there is NO select policy, '
  'so keys are never loaded back into the client. Use public.set_user_key() / public.set_deepl_key().';

-- Which keys has the caller saved? Safe for the client to call (booleans only).
create or replace function public.user_key_status()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'deepl',   coalesce(btrim(k.deepl_key), '')  <> '',
    'openai',  coalesce(btrim(k.openai_key), '') <> '',
    'youtube', coalesce(btrim(k.youtube_key), '') <> '',
    'spotify', coalesce(btrim(k.spotify_client_id), '') <> '' and coalesce(btrim(k.spotify_client_secret), '') <> ''
  )
  from (select auth.uid() as uid) me
  left join public.user_keys k on k.user_id = me.uid;
$$;

-- The caller's own key of one kind, for the API only (called with the user's JWT).
create or replace function public.get_user_key(p_kind text)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_key text;
begin
  if auth.uid() is null then
    raise exception 'get_user_key: not authenticated' using errcode = '42501';
  end if;
  select case p_kind
           when 'deepl'          then k.deepl_key
           when 'openai'         then k.openai_key
           when 'youtube'        then k.youtube_key
           when 'spotify_id'     then k.spotify_client_id
           when 'spotify_secret' then k.spotify_client_secret
         end
    into v_key
    from public.user_keys k
   where k.user_id = auth.uid();
  if p_kind not in ('deepl', 'openai', 'youtube', 'spotify_id', 'spotify_secret') then
    raise exception 'get_user_key: unknown kind' using errcode = '22023';
  end if;
  return nullif(btrim(v_key), '');
end;
$$;

-- Save (or, with an empty key, remove) one of the caller's own keys.
create or replace function public.set_user_key(p_kind text, p_key text)
returns boolean
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_key text := nullif(btrim(coalesce(p_key, '')), '');
begin
  if v_uid is null then
    raise exception 'set_user_key: not authenticated' using errcode = '42501';
  end if;
  if p_kind not in ('deepl', 'openai', 'youtube', 'spotify_id', 'spotify_secret') then
    raise exception 'set_user_key: unknown kind' using errcode = '22023';
  end if;
  if v_key is not null and char_length(v_key) > 300 then
    raise exception 'set_user_key: key too long' using errcode = '22023';
  end if;

  insert into public.user_keys as k (user_id, updated_at)
  values (v_uid, now())
  on conflict (user_id) do update set updated_at = now();

  update public.user_keys k set
    deepl_key             = case when p_kind = 'deepl'          then v_key else k.deepl_key end,
    openai_key            = case when p_kind = 'openai'         then v_key else k.openai_key end,
    youtube_key           = case when p_kind = 'youtube'        then v_key else k.youtube_key end,
    spotify_client_id     = case when p_kind = 'spotify_id'     then v_key else k.spotify_client_id end,
    spotify_client_secret = case when p_kind = 'spotify_secret' then v_key else k.spotify_client_secret end
  where k.user_id = v_uid;

  return v_key is not null;
end;
$$;

-- 001's set_deepl_key('') deleted the whole row, which would now also wipe the
-- other keys. Redefine it on top of set_user_key (same signature and result).
create or replace function public.set_deepl_key(p_key text)
returns boolean
language sql
volatile
security definer
set search_path = public
as $$
  select public.set_user_key('deepl', p_key);
$$;

revoke all on function public.user_key_status()        from public, anon;
revoke all on function public.get_user_key(text)       from public, anon;
revoke all on function public.set_user_key(text, text) from public, anon;
grant execute on function public.user_key_status()        to authenticated;
grant execute on function public.get_user_key(text)       to authenticated;
grant execute on function public.set_user_key(text, text) to authenticated;

commit;
