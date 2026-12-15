-- Only the matches Edge Function can access these rows. No job applications,
-- autofill details, notes, names or email addresses belong here.
create table public.match_accounts (
  credential_id text primary key check (length(credential_id) between 1 and 1400),
  credential_key text not null check(length(credential_key) between 1 and 8192),
  sign_count bigint not null check(sign_count >= 0),
  preferences jsonb not null check (jsonb_typeof(preferences) = 'object' and octet_length(preferences::text) <= 1200),
  created_at timestamptz not null default now()
);
create table public.match_sessions (
  token_hash text primary key check (length(token_hash) = 64),
  credential_id text not null references public.match_accounts on delete cascade,
  expires_at timestamptz not null default now() + interval '30 days'
);
create index match_sessions_by_account on public.match_sessions(credential_id);
create index match_sessions_by_expiry on public.match_sessions(expires_at);
create table public.match_challenges (
  challenge text primary key check (length(challenge) between 32 and 128),
  purpose text not null check (purpose in ('register', 'login')),
  expires_at timestamptz not null default now() + interval '3 minutes'
);
alter table public.match_accounts enable row level security;
alter table public.match_sessions enable row level security;
alter table public.match_challenges enable row level security;
revoke all on public.match_accounts, public.match_sessions, public.match_challenges from public, anon, authenticated;
grant select, insert, update, delete on public.match_accounts to service_role;
grant select, insert, delete on public.match_sessions, public.match_challenges to service_role;

-- Bound outstanding ceremonies even if clients abandon the passkey prompt.
create function public.start_match_challenge(p_challenge text, p_purpose text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(178130527);
  delete from public.match_challenges where expires_at <= now();
  delete from public.match_sessions where expires_at <= now();
  if (select count(*) from public.match_challenges) >= 600 then return false; end if;
  insert into public.match_challenges(challenge,purpose) values(p_challenge,p_purpose);
  return true;
end
$$;
revoke all on function public.start_match_challenge(text, text) from public, anon, authenticated;
grant execute on function public.start_match_challenge(text, text) to service_role;
