-- An opt-in, single-question price survey. No individual response records.
create table public.prep_price_feedback (
  hour_bucket timestamptz primary key,
  interested integer not null default 0,
  unsure integer not null default 0,
  free_only integer not null default 0
);
alter table public.prep_price_feedback enable row level security;
revoke all on public.prep_price_feedback from public, anon, authenticated;
grant select on public.prep_price_feedback to service_role;

create schema if not exists prep_private;
revoke all on schema prep_private from public;
grant usage on schema prep_private to anon, authenticated;

create function prep_private.record_answer(answer text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if answer is null or answer not in ('yes', 'maybe', 'no') then
    raise exception 'Invalid response' using errcode = '22023';
  end if;
  insert into public.prep_price_feedback as counters (hour_bucket, interested, unsure, free_only)
  values (date_trunc('hour', now()), (answer = 'yes')::int, (answer = 'maybe')::int, (answer = 'no')::int)
  on conflict (hour_bucket) do update set
    interested = counters.interested + excluded.interested,
    unsure = counters.unsure + excluded.unsure,
    free_only = counters.free_only + excluded.free_only
  where counters.interested + counters.unsure + counters.free_only < 300;
  if not found then raise exception 'Hourly limit' using errcode = 'P0001'; end if;
end
$$;
revoke all on function prep_private.record_answer(text) from public;
grant execute on function prep_private.record_answer(text) to anon, authenticated;

create function public.prep_price_vote(answer text) returns void
language sql security invoker set search_path = '' as $$
  select prep_private.record_answer(answer)
$$;
revoke all on function public.prep_price_vote(text) from public;
grant execute on function public.prep_price_vote(text) to anon, authenticated;
