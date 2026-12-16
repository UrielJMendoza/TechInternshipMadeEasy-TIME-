-- Reuse the private passkey sessions and daily preferences. Password identities
-- use ':' in their internal IDs, outside the WebAuthn base64url alphabet.
alter table public.match_accounts
  add column account_id uuid not null default gen_random_uuid() unique,
  add column library jsonb check (jsonb_typeof(library) = 'object' and octet_length(library::text) <= 64000),
  add column library_version integer not null default 0;

create table public.timley_credentials (
  username text primary key check (username ~ '^[a-z][a-z0-9_]{2,29}$'),
  credential_id text not null unique references public.match_accounts on delete cascade,
  salt text not null check(length(salt) = 32),
  verifier text not null check(length(verifier) = 64),
  recovery_hash text not null check(length(recovery_hash) = 64)
);
create table public.timley_attempts (
  bucket text primary key,
  started timestamptz not null,
  attempts integer not null
);
alter table public.timley_credentials enable row level security;
alter table public.timley_attempts enable row level security;
revoke all on public.timley_credentials, public.timley_attempts from public, anon, authenticated;
grant select, insert, update, delete on public.timley_credentials, public.timley_attempts to service_role;

-- Atomic limits on the normalized handle and total attempts. No IP logs.
create function public.timley_allow(p_bucket text, p_limit integer)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare hits integer;
begin
  insert into public.timley_attempts as a values(p_bucket, now(), 1)
    on conflict (bucket) do update set
      attempts = case when a.started < now() - interval '10 minutes' then 1 else a.attempts + 1 end,
      started = case when a.started < now() - interval '10 minutes' then now() else a.started end
    returning attempts into hits;
  return hits <= p_limit;
end $$;

create function public.timley_throttle(p_name text, p_action text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if not public.timley_allow('total', 1500) then return false; end if;
  delete from public.timley_attempts where started < now() - interval '15 minutes';
  delete from public.match_sessions where expires_at <= now();
  if p_action = 'register' and not public.timley_allow('create', 150) then return false; end if;
  return public.timley_allow(p_action || ':' || p_name, 10);
end $$;

-- Login and recovery serialize on the credential row. A password verified
-- before a concurrent recovery cannot grant a session afterwards.
create function public.timley_issue(p_name text, p_action text, p_verified text, p_token text,
  p_salt text, p_verifier text, p_recovery text, p_prefs jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare rowdata public.timley_credentials; identity_key text;
begin
  if p_action = 'register' then
    identity_key := 'native:' || gen_random_uuid()::text;
    insert into public.match_accounts(credential_id,credential_key,sign_count,preferences)
      values(identity_key,'native',0,p_prefs);
    insert into public.timley_credentials values(p_name,identity_key,p_salt,p_verifier,p_recovery);
  else
    select * into rowdata from public.timley_credentials where username=p_name for update;
    if not found then return false; end if;
    identity_key := rowdata.credential_id;
    if p_action = 'recover' and p_verified = rowdata.recovery_hash then
      update public.timley_credentials set salt=p_salt, verifier=p_verifier, recovery_hash=p_recovery where username=p_name;
      delete from public.match_sessions where credential_id=identity_key;
    elsif p_action is distinct from 'login' or p_verified is distinct from rowdata.verifier then
      return false;
    end if;
  end if;
  insert into public.match_sessions(token_hash,credential_id) values(p_token,identity_key);
  return true;
exception when unique_violation then return false;
end $$;

revoke all on function public.timley_allow(text,integer), public.timley_throttle(text,text),
  public.timley_issue(text,text,text,text,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.timley_allow(text,integer), public.timley_throttle(text,text),
  public.timley_issue(text,text,text,text,text,text,text,jsonb) to service_role;
