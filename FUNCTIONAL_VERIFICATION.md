# TokenWise Functional Verification

Date: 2026-12-21

## Evidence and results

| Feature | Test performed | Result | Actual evidence | Remaining issue |
|---|---|---|---|---|
| Frontend reachability | Browser navigation to Vite | BLOCKED — NOT VERIFIED | Prior host check recorded HTTP 200 at port 5173; current real-browser automation reports `ERR_CONNECTION_REFUSED` for both localhost and 127.0.0.1, indicating browser isolation. | Browser session cannot access host loopback. |
| Backend health | GET `/api/v1/health` | PASS | HTTP 200; JSON `success:true`, message `TokenWise API is running`. Default configured port 5000. | None. |
| Workload UI controls | Add/edit/remove, fields, dropdowns, validation, save/reload | BLOCKED — NOT VERIFIED | Real browser automation could not connect to the frontend. Existing regression tests passed separately (client 29/29), which is not live UI evidence. | Requires browser with host loopback access. |
| Provider/model catalog UI | Select providers/models and compare catalog | BLOCKED — NOT VERIFIED | Browser unavailable; backend source catalog exists but UI selections were not exercised. | Live selection not verified. |
| AI intake and fallback | Submit, provenance, edit, add draft | BLOCKED — NOT VERIFIED | No billable OpenAI call permitted; env example has empty OPENAI_API_KEY and mock mode false. | Live AI requires configured key and explicit authorization for billable calls. |
| Cost API | POST `/api/v1/costs/calculate`, one workload OpenAI GPT-4o, 1,000 requests, 1,000 input/500 output tokens | PASS | HTTP 200 response: USD 7.50, pricing coverage 1 priced/0 unpriced; input $2.50, output $5.00; source URL returned. | Multiple workload and zero/unpriced cases not exercised directly. |
| Optimization/result UI | Savings, zero savings, unpriced and explanations | NOT TESTED | No browser access; no UI response verified. | Browser required. |
| Report validation/submission | Form validation, API storage/rate limit/email states | BLOCKED — NOT VERIFIED | No real personal data submitted. Supabase and Resend environment examples are blank. | Report persistence blocked pending Supabase config/migration; email delivery blocked pending sender config and permission. |
| Public report | Valid/invalid, share/copy, privacy | BLOCKED — NOT VERIFIED | No browser session. No real report created. | Requires browser access and valid persisted fixture. |
| Responsive layout | 1440, 1280, 768, 375px; overflow/navigation | BLOCKED — NOT VERIFIED | Browser tool reported loopback connection refused before rendering. | Requires browser access. |
| Console/network | Browser console and network failures | BLOCKED — NOT VERIFIED | Browser failed at navigation; no app console/network available. | Requires browser access. |
| Supabase migration | Verify remotely applied status | BLOCKED — NOT VERIFIED | Migration file `supabase/migrations/202612200003_report_leads.sql` exists locally; credentials/config are absent, so remote application status cannot be checked safely. | Apply migration in target Supabase project and verify with authorized credentials. |
| Resend | Delivery | BLOCKED — NOT VERIFIED | `RESEND_API_KEY` and `RESEND_FROM_EMAIL` blank in `server/.env.example`; no test email sent. | Configure sender; explicit permission required for real test email. |
| Automated tests | Existing frontend/backend suite | PASS | `npm.cmd test`: server 12 files/89 tests passed; client 4 files/29 tests passed; total 118. | Automated tests do not establish browser behavior. |
| Lint | Client ESLint | PASS | `npm.cmd run lint` completed with no errors. | None. |
| Typecheck/build | Server typecheck and build; client production build | PASS | Server `tsc --noEmit` and `tsc` succeeded. Client `tsc -b && vite build` succeeded (2,299 modules). | None. |

## Bugs and fixes

No genuine frontend bug could be confirmed because the browser could not reach the host application. No code changes were made.

## Remaining blockers

- Browser automation environment cannot connect to local host ports (`ERR_CONNECTION_REFUSED`).
- Supabase credentials are absent; remote migration status and persistence remain unverified.
- Resend sender configuration is absent; delivery remains blocked. No email was sent.
- Live OpenAI intake was not called because billable calls were not authorized and no key is configured.
