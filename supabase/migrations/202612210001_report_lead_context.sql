alter table public.tokenwise_report_leads
  add column if not exists role text,
  add column if not exists monthly_spend_range text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'tokenwise_report_leads_role_check'
      and conrelid = 'public.tokenwise_report_leads'::regclass
  ) then
    alter table public.tokenwise_report_leads
      add constraint tokenwise_report_leads_role_check
      check (role is null or role in (
        'Founder / Executive',
        'Engineering',
        'Finance',
        'Operations',
        'Product',
        'Other'
      ));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'tokenwise_report_leads_monthly_spend_range_check'
      and conrelid = 'public.tokenwise_report_leads'::regclass
  ) then
    alter table public.tokenwise_report_leads
      add constraint tokenwise_report_leads_monthly_spend_range_check
      check (monthly_spend_range is null or monthly_spend_range in (
        'Under $1k',
        '$1k-$10k',
        '$10k-$50k',
        '$50k-$250k',
        '$250k+'
      ));
  end if;
end $$;

create or replace function public.create_tokenwise_report_and_lead_v2(
  p_fingerprint text,
  p_email text,
  p_name text,
  p_company text,
  p_role text,
  p_monthly_spend_range text,
  p_consent boolean,
  p_summary jsonb,
  p_pricing_version text,
  p_assumptions jsonb
) returns table(report_id uuid, lead_id uuid, created_at timestamptz, delivery_status text, existing boolean)
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_report public.tokenwise_public_reports%rowtype;
  v_lead public.tokenwise_report_leads%rowtype;
  v_inserted integer;
begin
  if p_consent is distinct from true or p_email <> lower(p_email) then
    raise exception 'invalid lead submission';
  end if;

  insert into public.tokenwise_public_reports(workload_fingerprint, summary, pricing_version, assumptions)
  values (p_fingerprint, p_summary, p_pricing_version, p_assumptions)
  on conflict (workload_fingerprint) do nothing;

  select * into v_report
  from public.tokenwise_public_reports
  where workload_fingerprint = p_fingerprint
  for update;

  insert into public.tokenwise_report_leads(
    report_id, email, name, company, role, monthly_spend_range, consent
  )
  values (
    v_report.id, p_email, p_name, p_company, p_role, p_monthly_spend_range, true
  )
  on conflict (report_id,email) do nothing;

  get diagnostics v_inserted = row_count;
  select * into v_lead
  from public.tokenwise_report_leads
  where report_id = v_report.id and email = p_email
  for update;

  return query select
    v_report.id,
    v_lead.id,
    v_lead.created_at,
    v_lead.email_status,
    (v_inserted = 0);
end $$;

revoke all on function public.create_tokenwise_report_and_lead_v2(
  text,text,text,text,text,text,boolean,jsonb,text,jsonb
) from public, anon, authenticated;

grant execute on function public.create_tokenwise_report_and_lead_v2(
  text,text,text,text,text,text,boolean,jsonb,text,jsonb
) to service_role;
