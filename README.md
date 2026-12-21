# TokenWise

TokenWise estimates monthly LLM costs from user-entered workload data and presents optimization projections. Estimates depend on the pricing catalog and are not guarantees of provider billing outcomes.

## Run locally

1. Copy `server/.env.example` to `server/.env` and fill only server-side credentials as needed.
2. Install dependencies in `server` and `client` with `npm install`.
3. Start the API with `npm run dev` from `server` and the Vite app with `npm run dev` from `client`.
4. Apply Supabase migrations in order from `supabase/migrations` when persistence is configured.

The frontend exposes a public landing page at `/`, the optimizer workspace at `/optimizer`, and interactive reports at `/report/:reportId`.

For frontend environment configuration, copy `client/.env.example` to `client/.env` and set `VITE_API_URL` if the backend is not at the local default.

AI intake mock mode is development/test only. Supabase persistence is required for the persistent AI budget and for report email capture. Resend is optional; if unconfigured, report persistence can succeed while email status is reported as failed.

## Report email capture

The user enters an email and explicitly consents. The backend validates the workload data and recomputes the summary; it does not trust a client-provided cost result. Public reports contain aggregate totals, pricing version, assumptions, and timestamps. Workload rows, email, name, company, consent record, and provider message ID remain private. Configure `PUBLIC_API_URL` to the public API base URL ending in `/api/v1` and configure `RESEND_API_KEY` plus a verified `RESEND_FROM_EMAIL` to enable sending.

See [ARCHITECTURE.md](ARCHITECTURE.md) for data flow and migration details.

See [DEPLOYMENT.md](DEPLOYMENT.md) for production deployment steps and [SECURITY.md](SECURITY.md) for secret-handling notes.

## Public reports and sharing

The interactive report page is `/report/:reportId` on the frontend and reads aggregate data from `GET /api/v1/reports/:reportId`. Email links use the backend HTML page at `/public/reports/:reportId`; it includes report metadata in the initial HTML for crawlers and links to the interactive page. A generic reusable SVG is served from `/public/reports/report-preview.svg`. Set `PUBLIC_API_URL` to the HTTPS API base ending in `/api/v1` and `CLIENT_URL` to the HTTPS frontend origin in production. React metadata updates support browsers, while crawler metadata is supplied by the backend HTML page.
