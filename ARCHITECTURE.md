# Architecture

## Report capture

`POST /api/v1/reports/email` validates email, explicit consent, and workload fields with Zod. It recalculates the report on the backend and stores only a SHA-256 fingerprint of canonical workload input plus an aggregate summary in `tokenwise_public_reports`. The private `tokenwise_report_leads` table stores contact details and email state. The public `GET /api/v1/reports/:reportId` handler selects only public report columns and never reads or returns lead data.

The create RPC serializes report creation by the unique fingerprint and lead creation by `(report_id,email)`. The email claim RPC atomically moves one pending row to sending. A stable Resend idempotency key (`tokenwise-report/<lead UUID>`) is used for provider retries. The provider request is considered sent only when Resend returns an email ID and the database accepts the final state. If the provider succeeds but the final database write fails, status remains `sending`; the API does not claim success or automatically send again.

The public summary deliberately excludes individual workloads, model names, task descriptions, email, name, and company. It records only aggregate counts and estimated costs, with savings fields null when any workload has unavailable pricing.

## Public report page, metadata, and sharing

The frontend `/report/:reportId` route fetches the existing JSON report API and renders the aggregate cost, savings, pricing coverage, assumptions, disclaimer, and creation date. No per-workload optimization details are shown because they are not saved in the approved public report record. The page handles invalid IDs, missing reports, loading, service errors, and network failures separately.

Email links point to backend `GET /public/reports/:reportId`. This endpoint renders a complete safe HTML report and its canonical, Open Graph, and Twitter metadata before any client JavaScript runs. The same response contains only public aggregate fields. The generic reusable image at `/public/reports/report-preview.svg` carries TokenWise branding without report values or private details. LinkedIn and X URLs include only the public report URL. The React page uses Web Share where supported, then falls back to clipboard writing and a selection-based copy fallback.

The HTML route is the crawler-facing URL. The React route uses dynamic metadata for browsers, but static Vite hosting alone does not guarantee report-specific metadata to crawlers. Production must configure HTTPS `PUBLIC_API_URL` and `CLIENT_URL`, expose the backend public routes to crawlers, and keep the SVG URL reachable. No external crawler preview service was used to validate third-party cache behavior.

## Supabase migration

Apply `supabase/migrations/202612200003_report_leads.sql` after the existing AI budget migrations. It creates two RLS-enabled tables and three `SECURITY DEFINER` functions restricted to `service_role`. The backend service-role key is only loaded by `server/src/services/supabase-admin.ts`; it is never sent to the client. Review the migration in a staging Supabase project before production use.

## Configuration and failure behavior

- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`: configure together for private backend persistence.
- `RESEND_API_KEY` and `RESEND_FROM_EMAIL`: configure to send reports. The sender domain/address must be verified with Resend.
- `PUBLIC_API_URL`: public API base ending in `/api/v1`; production email links require HTTPS.
- `CLIENT_URL`: allowed frontend origin.

Database errors prevent report capture and return a safe service error. Email provider/configuration errors do not erase a successfully stored public report; the response reports `failed` or `sending` and keeps the report link available. Report submissions have a per-process IP limiter and database uniqueness protection. Multi-instance rate limiting requires a shared limiter store and is not implemented here.
