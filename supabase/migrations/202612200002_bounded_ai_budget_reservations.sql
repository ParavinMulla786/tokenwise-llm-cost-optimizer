-- Upgrade installations that already applied the original two-argument RPC.
drop function if exists public.reserve_ai_intake_budget(uuid, numeric);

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

  if exists (
    select 1 from public.ai_intake_usage_reservations r
    where r.reservation_id = p_reservation_id
  ) then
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

  insert into public.ai_intake_usage_reservations(
    reservation_id, usage_date, reserved_usd, status
  ) values (p_reservation_id, v_day, v_request_cap, 'reserved');
  update public.ai_intake_daily_budget
    set reserved_usd = reserved_usd + v_request_cap, updated_at = now()
    where usage_date = v_day;

  return query select true, p_reservation_id, v_request_cap,
    v_limit, v_accounted,
    v_available - v_request_cap, v_day + 1;
end;
$$;

revoke all on function public.reserve_ai_intake_budget(uuid, numeric, numeric)
  from public, anon, authenticated;
grant execute on function public.reserve_ai_intake_budget(uuid, numeric, numeric)
  to service_role;
