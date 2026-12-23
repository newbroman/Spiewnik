-- ============================================================================
--  004_audd_key.sql
--
--  UNUSED SINCE 23 Dec 2026: Martin dropped AudD the same day (song ID uses the
--  Shazam app instead), so nothing reads or writes user_keys.audd_key any more.
--  Already applied; harmless, left as it is.
--
--  The user's own AudD API token, for "Identify a song" (Martin, 23 Dec 2026:
--  it runs only on the user's own token). Adds user_keys.audd_key and the kind
--  'audd' to get_user_key / set_user_key / user_key_status. The function bodies
--  are 003's, extended; the other kinds behave as before.
--
--  HOW TO APPLY (Martin, by hand)
--  ------------------------------
--  Paste this whole file into the Supabase dashboard -> SQL editor -> Run.
--  Idempotent: running it again changes nothing. Needs 001 and 003 applied
--  first. If 003 is ever run again, run this file again after it (003 would
--  put back its functions without 'audd').
-- ============================================================================

begin;

alter table public.user_keys
  add column if not exists audd_key text;

alter table public.user_keys drop constraint if exists user_keys_own_keys_len;
alter table public.user_keys add constraint user_keys_own_keys_len check (
  (openai_key            is null or char_length(openai_key)            <= 300) and
  (youtube_key           is null or char_length(youtube_key)           <= 200) and
  (spotify_client_id     is null or char_length(spotify_client_id)     <= 200) and
  (spotify_client_secret is null or char_length(spotify_client_secret) <= 200) and
  (audd_key              is null or char_length(audd_key)              <= 200)
);

comment on table public.user_keys is
  'Each user''s own service keys (DeepL, OpenAI, YouTube, Spotify, AudD). Owner may insert/update/delete but there is NO select policy, '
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
    'spotify', coalesce(btrim(k.spotify_client_id), '') <> '' and coalesce(btrim(k.spotify_client_secret), '') <> '',
    'audd',    coalesce(btrim(k.audd_key), '') <> ''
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
           when 'audd'           then k.audd_key
         end
    into v_key
    from public.user_keys k
   where k.user_id = auth.uid();
  if p_kind not in ('deepl', 'openai', 'youtube', 'spotify_id', 'spotify_secret', 'audd') then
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
  if p_kind not in ('deepl', 'openai', 'youtube', 'spotify_id', 'spotify_secret', 'audd') then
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
    spotify_client_secret = case when p_kind = 'spotify_secret' then v_key else k.spotify_client_secret end,
    audd_key              = case when p_kind = 'audd'           then v_key else k.audd_key end
  where k.user_id = v_uid;

  return v_key is not null;
end;
$$;

revoke all on function public.user_key_status()        from public, anon;
revoke all on function public.get_user_key(text)       from public, anon;
revoke all on function public.set_user_key(text, text) from public, anon;
grant execute on function public.user_key_status()        to authenticated;
grant execute on function public.get_user_key(text)       to authenticated;
grant execute on function public.set_user_key(text, text) to authenticated;

commit;
