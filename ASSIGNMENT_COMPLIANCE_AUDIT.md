# Assignment Compliance Audit (updated)

Date: 2026-12-21. Repository-only assessment; no external credentials or approvals used. The complete assignment source text was supplied as a pasted prompt. No claims of deployment, live AI, email, or Supabase execution are made.

## Overall assessment

**NOT READY — CODE GAPS and REQUIRED REAL-WORLD DELIVERABLES.** Existing deterministic cost/report services and 118 automated tests are a sound base, but model capability records remain empty, six-provider model tiers and top-three comparisons are not implemented, assignment documentation was missing, and browser acceptance remains blocked by host-loopback isolation. Real interviews cannot be fabricated.

## Core requirement matrix

| Requirement | Implementation | Tests | Evidence | Status | Remaining work |
|---|---|---|---|---|---|
| Multi-workload fields, validation, 20 cap, localStorage | `client/src/App.tsx`, `workload-validation.ts`, server workload schema | Client App and validation tests | Prior run: 29 client tests pass; browser not run successfully | PARTIAL | Browser acceptance and exact required task/quality options verification |
| Six providers, flagship/mid/small tiers | App model lists; `server/src/data/pricing.ts` | pricing tests | Catalog contains a limited set; capability registry is empty | FAIL | Source-verify exact models/prices and add only defensible metadata |
| AI structured extraction/provenance/manual fallback | AI service, controller, Zod schema, AI budget | AI service/controller/budget tests | Mocked tests; no billable call; OpenAI config not present in example | PARTIAL | Browser review workflow and authorized integration verification |
| Deterministic baseline cost | cost service/controller, pricing data | cost/pricing tests | Previous direct POST returned HTTP 200 and $7.50 for sample | PASS | None for tested case; broader cases remain covered by unit tests |
| Model downgrade/top-three alternatives | model selection and capability registry | model selection tests | Registry empty, no top-three comparison evidenced | FAIL | Verified capability source and top-three UI/API |
| Caching and batch | corresponding services and optimizer | service tests | Sequential residual-spend computation exists | PARTIAL | Provider application remains estimate only; browser result evidence |
| Routing | routing service / optimizer | optimization tests | Controller/service reports not applied without candidates | PARTIAL | Verified candidates and genuinely applied traffic required |
| Meterline capacity | capacity service / optimizer | optimization tests | Hypothetical, opt-in false by default | PARTIAL | Real defined offer and eligibility evidence; otherwise clearly unavailable |
| Savings contribution chart / threshold | `client/src/App.tsx` result summary | App tests | Threshold message exists; no contribution chart found | PARTIAL | Add chart and verify accessible output |
| Lead storage and consent | report service/controller, Supabase repository/migration | report tests | No live persistence; migration not verified remotely | BLOCKED | Authorized staging migration and synthetic test data |
| Resend delivery | report service | report tests | No sender configured; no email sent | BLOCKED | Configure verified sender and obtain explicit send permission |
| Public report privacy/URL | public report controller/service/page | public report tests | Public query intentionally aggregate-only; no live report fixture | PARTIAL | Live synthetic report and browser verification |
| Dynamic OG/Twitter image | public report HTML and generic preview SVG | controller tests | Generic `report-preview.svg`, not report-specific dynamic image | PARTIAL | Add safe report-specific image endpoint if assignment requires it |
| Rate limits/request size/budget | Express middleware, schemas, AI budget service/migrations | controller/budget tests | Code and mocked tests; no live 429 or DB budget test | PARTIAL | Shared multi-instance limiter and staging DB verification |
| Security/privacy | Helmet/CORS, Zod, Supabase repository, public projection | relevant tests | Source and automated tests; no external security scan | PARTIAL | Dependency audit and runtime integration checks |
| Responsive/accessibility/browser console | client markup/CSS | no browser run | Previous automation failed `ERR_CONNECTION_REFUSED` against host loopback | NOT VERIFIED | Run browser from host-accessible environment |

## Required deliverables

| File | Status | Evidence / remaining work |
|---|---|---|
| `README.md` | PARTIAL | Present; expand to assignment checklist and accurate demo limits |
| `ARCHITECTURE.md` | PARTIAL | Present; report-focused; document all core flows |
| `BUILD_LOG.md` | PARTIAL | Present but phase claims need clear evidence/chronology qualification |
| `RETRO.md` | FAIL | Missing; write retrospective only from real experience |
| `TESTS.md` | FAIL | Missing; document actual commands and evidence |
| `PRICING_SOURCES.md` | PARTIAL | Present; limited entries; validate date/source before claiming all provider tiers |
| `MODEL_TIERS.md` | FAIL | Present but states registry empty; required tiers absent |
| `PROMPTS.md` | FAIL | Missing; document actual prompt/schema/fallback |
| `GTM.md` | FAIL | Missing |
| `UNIT_ECONOMICS.md` | FAIL | Missing; assumptions must be explicitly hypothetical |
| `CUSTOMER_CONVERSATIONS.md` | BLOCKED | Missing; real interviews required; never fabricate |
| `LANDING_COPY.md` | FAIL | Missing |
| `METRICS.md` | FAIL | Missing |
| `.github/workflows/ci.yml` | FAIL | Missing |

## Verification evidence and boundaries

Historical local run: backend 12 files/89 tests and client 4 files/29 tests passed (118 total); client lint, backend typecheck/build and client production build passed. Safe registered API evidence: health endpoint HTTP 200; one-workload cost calculation HTTP 200, USD 7.50. Browser acceptance did not occur because browser automation could not reach host loopback. Supabase status, Resend delivery, live OpenAI, and deployment are unverified. No external calls were made in this audit.

Git inspection: working tree files are untracked; `git log` reports no commits on the current master branch. The five-distinct-days history criterion cannot be met honestly from this repository state without real dated work/history; do not manufacture commits.

## Priority order

1. Confirm any assignment ambiguity against the original assignment artifact; use the pasted prompt as the current requirement source.
2. Implement source-backed model tiers and top-three comparison; do not infer capability from price or marketing.
3. Add savings contribution chart and reconcile its values to backend contribution fields.
4. Add and validate all missing factual deliverables and CI; leave interviews explicitly pending.
5. Run browser acceptance in a host-accessible browser for workload, AI mocked workflow, report errors, public report, viewports, console and network.
6. Verify Supabase only in approved staging; configure Resend and OpenAI only with explicit permissions.
7. Rerun full checks and replace historical evidence with current outputs.

## Submission readiness

**NOT READY — CODE GAPS.** Missing top-three model comparison, source-backed tiers, savings contribution chart, several required documents and CI are material. **NOT READY — REQUIRED REAL-WORLD DELIVERABLES** also applies to customer interviews and genuine Git history requirements.
