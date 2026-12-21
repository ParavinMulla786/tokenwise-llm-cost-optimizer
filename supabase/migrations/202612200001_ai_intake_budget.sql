create table if not exists public.ai_intake_daily_budget (
  usage_date date primary key,
  budget_limit_usd numeric(14, 8) not null check (budget_limit_usd > 0),
  reserved_usd numeric(14, 8) not null default 0 check (reserved_usd >= 0),
  accounted_usd numeric(14, 8) not null default 0 check (accounted_usd >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_intake_usage_reservations (
  reservation_id uuid primary key,
  usage_date date not null references public.ai_intake_daily_budget(usage_date),
  reserved_usd numeric(14, 8) not null check (reserved_usd > 0),
  actual_cost_usd numeric(14, 8),
  accounted_usd numeric(14, 8) not null default 0 check (accounted_usd >= 0),
  input_tokens bigint,
  output_tokens bigint,
  status text not null check (status in ('reserved', 'completed', 'usage_unavailable', 'unknown', 'released')),
  created_at timestamptz not null default now(),
  finalized_at timestamptz,
  check (input_tokens is null or input_tokens >= 0),
  check (output_tokens is null or output_tokens >= 0),
  check (actual_cost_usd is null or actual_cost_usd >= 0)
);

alter table public.ai_intake_daily_budget enable row level security;
alter table public.ai_intake_usage_reservations enable row level security;
revoke all on public.ai_intake_daily_budget from anon, authenticated;
revoke all on public.ai_intake_usage_reservations from anon, authenticated;
grant select, insert, update on public.ai_intake_daily_budget to service_role;
grant select, insert, update on public.ai_intake_usage_reservations to service_role;

create or replace function public.reserve_ai_intake_budget(
  p_reservation_id uuid,
  p_daily_limit_usd numeric,
  p_max_request_cost_usd numeric
) returns table (
  allowed boolean,
  reservation_id uuid,
  reserved_usd numeric,
  limit_usd numeric,
  used_usd numeric,
  remaining_usd numeric,
  reset_at date
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_day date := (now() at time zone 'UTC')::date;
  v_limit numeric(14, 8);
  v_reserved numeric(14, 8);
  v_accounted numeric(14, 8);
  v_amount numeric(14, 8);
  v_available numeric(14, 8);
  v_request_cap numeric(14, 8);
begin
  if p_daily_limit_usd <= 0 or p_max_request_cost_usd <= 0 or p_reservation_id is null then
    raise exception 'invalid budget reservation arguments';
  end if;
  v_request_cap := ceil(p_max_request_cost_usd * 100000000) / 100000000;
  insert into public.ai_intake_daily_budget(usage_date, budget_limit_usd)
  values (v_day, p_daily_limit_usd)
  on conflict (usage_date) do update
    set budget_limit_usd = excluded.budget_limit_usd, updated_at = now();
  select b.budget_limit_usd, b.reserved_usd, b.accounted_usd
    into v_limit, v_reserved, v_accounted
    from public.ai_intake_daily_budget b
    where b.usage_date = v_day for update;

  if exists (select 1 from public.ai_intake_usage_reservations r where r.reservation_id = p_reservation_id) then
    return query select false, p_reservation_id, 0::numeric, v_limit,
      v_accounted, greatest(v_limit - v_accounted - v_reserved, 0), v_day + 1;
    return;
  end if;
  v_available := greatest(v_limit - v_accounted - v_reserved, 0);
  if v_available < v_request_cap then
    return query select false, p_reservation_id, 0::numeric, v_limit,
      v_accounted, v_available, v_day + 1;
    return;
  end if;
  v_amount := v_request_cap;
  insert into public.ai_intake_usage_reservations(reservation_id, usage_date, reserved_usd, status)
    values (p_reservation_id, v_day, v_amount, 'reserved');
  update public.ai_intake_daily_budget
    set reserved_usd = reserved_usd + v_amount, updated_at = now()
    where usage_date = v_day;
  return query select true, p_reservation_id, v_amount, v_limit,
    v_accounted, 0::numeric, v_day + 1;
end;
$$;

create or replace function public.settle_ai_intake_budget(
  p_reservation_id uuid,
  p_input_tokens bigint,
  p_output_tokens bigint,
  p_input_price_per_million numeric,
  p_output_price_per_million numeric,
  p_usage_available boolean
) returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reservation public.ai_intake_usage_reservations%rowtype;
  v_actual numeric(14, 8);
  v_accounted numeric(14, 8);
begin
  select * into v_reservation from public.ai_intake_usage_reservations
    where reservation_id = p_reservation_id for update;
  if not found then raise exception 'reservation not found'; end if;
  if v_reservation.status <> 'reserved' then return; end if;
  if p_usage_available then
    if p_input_tokens < 0 or p_output_tokens < 0 then raise exception 'invalid usage'; end if;
    v_actual := round((p_input_tokens * p_input_price_per_million + p_output_tokens * p_output_price_per_million) / 1000000, 8);
    v_accounted := v_actual;
  else
    v_actual := null;
    v_accounted := v_reservation.reserved_usd;
  end if;
  update public.ai_intake_usage_reservations
    set actual_cost_usd = v_actual,
        accounted_usd = v_accounted,
        input_tokens = case when p_usage_available then p_input_tokens else null end,
        output_tokens = case when p_usage_available then p_output_tokens else null end,
        status = case when p_usage_available then 'completed' else 'usage_unavailable' end,
        finalized_at = now()
    where reservation_id = p_reservation_id;
  update public.ai_intake_daily_budget
    set reserved_usd = greatest(0, reserved_usd - v_reservation.reserved_usd),
        accounted_usd = accounted_usd + v_accounted, updated_at = now()
    where usage_date = v_reservation.usage_date;
end;
$$;

create or replace function public.release_ai_intake_budget(p_reservation_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_reservation public.ai_intake_usage_reservations%rowtype;
begin
  select * into v_reservation from public.ai_intake_usage_reservations
    where reservation_id = p_reservation_id for update;
  if not found or v_reservation.status <> 'reserved' then return; end if;
  update public.ai_intake_usage_reservations set status = 'released', finalized_at = now()
    where reservation_id = p_reservation_id;
  update public.ai_intake_daily_budget
    set reserved_usd = greatest(0, reserved_usd - v_reservation.reserved_usd), updated_at = now()
    where usage_date = v_reservation.usage_date;
end;
$$;

create or replace function public.hold_unknown_ai_intake_budget(p_reservation_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_reservation public.ai_intake_usage_reservations%rowtype;
begin
  select * into v_reservation from public.ai_intake_usage_reservations
    where reservation_id = p_reservation_id for update;
  if not found or v_reservation.status <> 'reserved' then return; end if;
  update public.ai_intake_usage_reservations
    set status = 'unknown', actual_cost_usd = null,
        accounted_usd = reserved_usd, finalized_at = now()
    where reservation_id = p_reservation_id;
  update public.ai_intake_daily_budget
    set reserved_usd = greatest(0, reserved_usd - v_reservation.reserved_usd),
        accounted_usd = accounted_usd + v_reservation.reserved_usd, updated_at = now()
    where usage_date = v_reservation.usage_date;
end;
$$;

revoke all on function public.reserve_ai_intake_budget(uuid, numeric, numeric) from public, anon, authenticated;
revoke all on function public.settle_ai_intake_budget(uuid, bigint, bigint, numeric, numeric, boolean) from public, anon, authenticated;
revoke all on function public.release_ai_intake_budget(uuid) from public, anon, authenticated;
revoke all on function public.hold_unknown_ai_intake_budget(uuid) from public, anon, authenticated;
grant execute on function public.reserve_ai_intake_budget(uuid, numeric, numeric) to service_role;
grant execute on function public.settle_ai_intake_budget(uuid, bigint, bigint, numeric, numeric, boolean) to service_role;
grant execute on function public.release_ai_intake_budget(uuid) to service_role;
grant execute on function public.hold_unknown_ai_intake_budget(uuid) to service_role;
