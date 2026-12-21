create extension if not exists pgcrypto;

create table if not exists public.tokenwise_public_reports (
  id uuid primary key default gen_random_uuid(),
  workload_fingerprint text not null unique check (workload_fingerprint ~ '^[0-9a-f]{64}$'),
  summary jsonb not null,
  pricing_version text not null,
  assumptions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.tokenwise_report_leads (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.tokenwise_public_reports(id) on delete cascade,
  email text not null check (email = lower(email)),
  name text,
  company text,
  consent boolean not null check (consent = true),
  email_status text not null default 'pending' check (email_status in ('pending','sending','sent','failed')),
  provider_email_id text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (report_id, email)
);

create index if not exists tokenwise_public_reports_created_at_idx
  on public.tokenwise_public_reports (created_at desc);
create index if not exists tokenwise_report_leads_email_status_idx
  on public.tokenwise_report_leads (email_status, created_at desc);

alter table public.tokenwise_public_reports enable row level security;
alter table public.tokenwise_report_leads enable row level security;
revoke all on public.tokenwise_public_reports, public.tokenwise_report_leads from anon, authenticated;
grant select on public.tokenwise_public_reports to service_role;
grant select, insert, update on public.tokenwise_report_leads to service_role;

create or replace function public.create_tokenwise_report_and_lead(
  p_fingerprint text, p_email text, p_name text, p_company text, p_consent boolean,
  p_summary jsonb, p_pricing_version text, p_assumptions jsonb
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
  select * into v_report from public.tokenwise_public_reports where workload_fingerprint = p_fingerprint for update;
  insert into public.tokenwise_report_leads(report_id,email,name,company,consent)
  values (v_report.id,p_email,p_name,p_company,true)
  on conflict (report_id,email) do nothing;
  get diagnostics v_inserted = row_count;
  select * into v_lead from public.tokenwise_report_leads where report_id = v_report.id and email = p_email for update;
  return query select v_report.id, v_lead.id, v_lead.created_at, v_lead.email_status, (v_inserted = 0);
end $$;

create or replace function public.claim_tokenwise_report_email(p_lead_id uuid) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_count integer;
begin
  update public.tokenwise_report_leads set email_status = 'sending'
  where id = p_lead_id and email_status = 'pending';
  get diagnostics v_count = row_count;
  return v_count = 1;
end $$;

create or replace function public.finish_tokenwise_report_email(
  p_lead_id uuid, p_status text, p_provider_email_id text
) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_status not in ('sent','failed') then raise exception 'invalid email status'; end if;
  update public.tokenwise_report_leads
  set email_status = p_status,
      provider_email_id = case when p_status = 'sent' then p_provider_email_id else null end,
      sent_at = case when p_status = 'sent' then now() else null end
  where id = p_lead_id and email_status = 'sending';
end $$;

revoke all on function public.create_tokenwise_report_and_lead(text,text,text,text,boolean,jsonb,text,jsonb) from public, anon, authenticated;
revoke all on function public.claim_tokenwise_report_email(uuid) from public, anon, authenticated;
revoke all on function public.finish_tokenwise_report_email(uuid,text,text) from public, anon, authenticated;
grant execute on function public.create_tokenwise_report_and_lead(text,text,text,text,boolean,jsonb,text,jsonb) to service_role;
grant execute on function public.claim_tokenwise_report_email(uuid) to service_role;
grant execute on function public.finish_tokenwise_report_email(uuid,text,text) to service_role;
