# AI Intake budget and Supabase persistence

## Configuration

The backend reads `DAILY_AI_BUDGET_USD` (default `$5`), `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`. The two Supabase variables must be present together. They are used only in the server process; do not add them to client environment variables. Keep real values in the server's untracked `.env`, never in `.env.example`.

Apply `supabase/migrations/202612200001_ai_intake_budget.sql` to the Supabase project before enabling real AI Intake. The migration creates a UTC daily aggregate and unique request reservations. Tables have RLS enabled and no privileges for `anon` or `authenticated`; RPC execution is granted to `service_role` only. The application creates its Supabase client with session persistence and token refresh disabled.

## Atomic reservation lifecycle

`reserve_ai_intake_budget` inserts/locks the row for the current UTC date, updates the configured limit, and reserves one request's calculated maximum cost in the same Postgres transaction. It reserves only when the entire request cap fits: `v_available = max(limit - accounted - reserved, 0)` and the call is allowed only if `v_available >= p_max_request_cost_usd`. Row locking serializes updates while still allowing multiple requests in flight if their combined caps fit. Duplicate reservation UUIDs are rejected by the primary key and RPC guard.

The AI Intake model is `gpt-6-luna`, accessed with Chat Completions, `response_format: { type: "json_object" }`, `reasoning_effort: "none"`, and `max_completion_tokens`. The application caps completion output at 16,384 tokens for compact structured extraction, far below the model's 128,000-token maximum. For each request, the service estimates an input token upper bound from UTF-8 bytes of the system prompt and description, plus 128 tokens for framing. Input is budgeted at $0.10 and output at $0.50 per million tokens. The reservation ceiling is `ceil_to_1e-8((input_bound × $0.10 + 16,384 × $0.50) / 1,000,000)`. For a 5,000-byte ASCII description, the 5,904-byte system prompt and framing yield a 6,032-token bound and a **$0.0087824** maximum request reservation. UTF-8 descriptions with multibyte characters produce a higher bound. The service derives `max_completion_tokens` from the actual reservation after reserving; if even one output token cannot fit after the input bound, it releases the reservation and does not call OpenAI. The byte-based input bound is conservative but is not a provider tokenizer and should be validated against real usage before production claims.

On successful responses with usage metadata, prompt and completion token counts are recorded and cost is calculated as:

`(input_tokens × $0.10 + output_tokens × $0.50) / 1,000,000`

Rates and endpoint support are from the [official GPT-6 Luna model page](https://developers.openai.com/api/docs/models/gpt-6-luna), checked 2026-12-20. OpenAI lists GPT-6 Luna as the replacement for deprecated GPT-4o mini in its [deprecation schedule](https://developers.openai.com/api/docs/deprecations). Automated tests mock the SDK and do not make provider calls.

Settlement locks the reservation and proceeds only while its status is `reserved`. It subtracts the full reservation and adds actual cost, releasing the difference. If actual cost exceeds its reservation, the full actual amount is recorded; the daily total can exceed the configured cap, and subsequent reservations are denied. This overage is never clamped or hidden. Repeated settlement, release, or hold calls see a terminal state and do nothing. If settlement fails, its transaction rolls back and the reservation remains held; a retry can safely finalize it once. When a successful response has no usage metadata, actual cost is stored as unknown and the full reservation is recorded as conservative accounted usage. On ambiguous timeout/network errors, the full reservation is similarly held as `unknown`; this avoids falsely releasing potentially billable work. Definite provider errors release the reservation. There is no in-memory fallback.

## Reset and failure policy

Budget rows use the Postgres UTC date (`now() at time zone 'UTC'`). The next daily reset begins at `00:00 UTC`. UTC is independent of the server's local timezone.

Missing Supabase configuration, RPC errors, invalid RPC data, or settlement errors prevent real AI calls or return a safe service-unavailable response. Budget exhaustion returns HTTP 429 with the configured limit, zero remaining budget, and the next UTC reset time. Manual workload entry remains available. Development mock mode exits before budget reservation and does not call OpenAI or consume provider credits.

## Verification boundary

Automated tests use deterministic RPC mocks and inspect key SQL invariants. They cover multiple bounded concurrent reservations, rejection when the next full cap does not fit, usage settlement and overage, idempotent finalization, release, unknown usage, daily buckets, and unavailable storage. They do not execute the migration against a live PostgreSQL/Supabase instance. Apply and validate the migrations in a non-production Supabase project before claiming database integration is production-ready.
