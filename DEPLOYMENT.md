# TokenWise deployment checklist

This document describes deployment preparation only. It does not deploy or apply live database migrations.

## Frontend — Vercel

1. Set the root directory to `client`.
2. Build command: `npm run build`.
3. Output directory: `dist`.
4. Set `VITE_API_URL` to the production backend API base, including `/api/v1`.
5. Configure the SPA rewrite so every route serves `index.html`.
6. Verify `/`, `/optimizer`, and `/report/<uuid>` after deployment.

Example Vercel rewrite:

```json
{
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

No backend-only secret belongs in `VITE_*` variables.

## Backend — Render

1. Set the root directory to `server`.
2. Build command: `npm run build`.
3. Start command: `npm start`.
4. Set `NODE_ENV=production`, `PORT` from the platform, and `CLIENT_URL` to the exact HTTPS frontend origin.
5. Set `PUBLIC_API_URL` to the HTTPS API base, including `/api/v1`.
6. Configure `OPENAI_API_KEY` only in the backend environment.
7. Confirm `/api/v1/health` returns HTTP 200.

The backend rejects production report/API URLs that are not HTTPS.

## Supabase

Required backend variables:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

Migration order:

1. `supabase/migrations/202612200001_ai_intake_budget.sql`
2. `supabase/migrations/202612200002_bounded_ai_budget_reservations.sql`
3. `supabase/migrations/202612200003_report_leads.sql`
4. `supabase/migrations/202612210001_report_lead_context.sql`

Review each migration in staging before production. Do not apply migrations automatically.

The report migration creates RLS-enabled tables and service-role-only RPC functions. The service-role key must never reach the browser.

### Staging SQL procedure

1. Create a staging Supabase project and confirm the database is separate from production.
2. Open the Supabase SQL editor.
3. Apply migrations in the order listed above, one file at a time.
4. After each migration, confirm it returned no SQL error.
5. Run these read-only verification queries:

```sql
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in (
    'ai_intake_daily_budget',
    'ai_intake_usage_reservations',
    'tokenwise_public_reports',
    'tokenwise_report_leads'
  )
order by table_name;

select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename in (
    'ai_intake_daily_budget',
    'ai_intake_usage_reservations',
    'tokenwise_public_reports',
    'tokenwise_report_leads'
  );

select column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name = 'tokenwise_report_leads'
  and column_name in ('role', 'monthly_spend_range')
order by column_name;

select routine_name, routine_type
from information_schema.routines
where specific_schema = 'public'
  and routine_name in (
    'reserve_ai_intake_budget',
    'settle_ai_intake_budget',
    'release_ai_intake_budget',
    'hold_unknown_ai_intake_budget',
    'create_tokenwise_report_and_lead',
    'create_tokenwise_report_and_lead_v2',
    'claim_tokenwise_report_email',
    'finish_tokenwise_report_email'
  )
order by routine_name;
```

Expected:

- All four tables exist.
- `rowsecurity` is `true` for all four tables.
- `role` and `monthly_spend_range` exist as nullable text columns.
- All eight RPC functions exist.
- `anon` and `authenticated` have no table or function grants.
- Only `service_role` has the required table/function grants.

Use a synthetic staging lead only:

```sql
select *
from public.create_tokenwise_report_and_lead_v2(
  repeat('0', 64),
  'staging@example.test',
  null,
  null,
  'Engineering',
  '$10k-$50k',
  true,
  '{"currency":"USD","totalWorkloads":1,"pricedWorkloads":1,"unpricedWorkloads":0,"pricingAvailableForAll":true,"pricedWorkloadCurrentMonthlyCostUsd":10,"estimatedOptimizedMonthlyCostUsd":8,"estimatedMonthlySavingsUsd":2,"estimatedSavingsPercent":20}'::jsonb,
  '2026-12-20',
  '["Staging verification"]'::jsonb
);
```

Expected:

- One report ID and lead ID are returned.
- `delivery_status` is `pending`.
- `existing` is `false`.
- Re-running the same call returns `existing = true`.
- The public report query returns aggregate summary fields only.
- The lead table stores the synthetic email, role, and monthly-spend range privately.

Do not run this SQL against production.

## Resend

Required backend variables:

- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`

`RESEND_FROM_EMAIL` must be a verified sender address. Production email delivery requires explicit approval and a verified domain.

Email verification procedure:

1. Add and verify the sender domain in Resend.
2. Set `RESEND_FROM_EMAIL` to a verified address in that domain.
3. Configure `RESEND_API_KEY` only on the backend.
4. With explicit approval, send one test email to a controlled inbox.
5. Confirm the Resend provider ID is returned and stored by the backend.
6. Confirm duplicate submission does not send a second email.
7. Confirm the public report URL opens and contains aggregate data only.

The backend uses `tokenwise-report/<lead_id>` as the Resend idempotency key. The database unique key `(report_id,email)` and delivery-status claim prevent duplicate sends.

## Local verification

```powershell
npm run test --prefix server
npm run test --prefix client
npm run lint --prefix client
npm run typecheck --prefix server
npm run build --prefix server
npm run build --prefix client
```

Do not run live AI calls or send live email as part of automated tests.

## Safe live AI test

A live AI test requires explicit approval and:

- A valid backend-only `OPENAI_API_KEY`.
- `AI_INTAKE_MOCK_MODE=false`.
- `NODE_ENV=development` or `test` for a local test.
- Supabase variables and the AI-budget migrations applied to a staging project.
- A low `DAILY_AI_BUDGET_USD` such as `0.01`.
- A single synthetic description containing explicit counts.

The current configured intake model is `gpt-6-luna`. The code uses `reasoning_effort="none"`, JSON-object response format, a 20-second timeout, zero retries, and the existing daily budget reservation.

After approval, send one request to `POST /api/v1/costs/ai-intake`. Expected:

- HTTP 200.
- `simulated=false`.
- `requiresConfirmation=true`.
- A Zod-valid draft.
- Missing facts remain `unknown` with null values.
- No workload is added until the frontend confirmation step.

Do not run a live AI test without explicit approval.
