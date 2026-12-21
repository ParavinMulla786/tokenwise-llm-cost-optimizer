# Build log

## Phase 5 — Report capture and email

- Added server-side report recalculation, aggregate-only public report storage, private lead storage, consent validation, and public report retrieval.
- Added a Supabase migration with RLS and service-role-only RPCs.
- Added Resend integration with a stable idempotency key and provider-confirmed status handling.
- Added an email capture form to the optimization results screen.
- Verification results are recorded in the Phase 5 completion response; no live Supabase or Resend credentials were used for automated tests.

## Phase 6 — Public reports and sharing

- Added a responsive React public report route with aggregate-only data, unavailable-pricing states, annual savings where available, assumptions, date, and share controls.
- Added a backend-rendered HTML report route with crawler-visible metadata and a reusable generic SVG preview image.
- Kept the public JSON API intact and changed report links to the HTML page.
- Verification is recorded in the Phase 6 completion response. Actual third-party crawler preview caches and production routing were not available for verification.
