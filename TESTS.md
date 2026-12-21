# TESTS

## Current automated suite

Run from repository root with `npm.cmd test` (PowerShell may block the `npm.ps1` shim). The last recorded execution passed 12 backend test files / 89 tests and 4 frontend test files / 29 tests, 118 total. These are unit/component tests with mocked integrations, not proof of live OpenAI, Supabase, Resend, browser, or deployment behavior.

Frontend: `npm.cmd run lint` and `npm.cmd run build` from `client`. Backend: `npm.cmd run typecheck`, `npm.cmd test`, and `npm.cmd run build` from `server`.

Coverage includes pricing, cost, model selection, caching, batch, optimization, AI extraction/controller/budget, report service/controller/public report, API client, workload validation, App and public report page. Browser acceptance, responsive viewports, console/network inspection, live persistence, provider calls, email delivery, and deployment are not covered by this suite.

## Evidence policy

Record exact command output and date for each run. Never count mocked provider tests as integration tests. Do not run billable AI or send email without permission. Use synthetic data only in an approved staging database.
