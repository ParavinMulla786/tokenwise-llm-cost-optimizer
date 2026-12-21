# Pricing sources

Pricing entries in `server/src/data/pricing.ts` are USD list prices per million text tokens. They were checked against the official provider pages on 2026-12-20, matching the project environment date. This is a dated snapshot, not an automatic feed; recheck before using estimates for purchasing or production decisions.

| Provider / model | Input | Output | Cached input / write | Batch | Verification and source |
| --- | ---: | ---: | --- | --- | --- |
| OpenAI GPT-4o (deprecated) | $2.50 | $10.00 | $1.25 cached input; no separate write price listed | 50% | [GPT-4o model pricing](https://developers.openai.com/api/docs/models/gpt-4o); [Batch API](https://developers.openai.com/api/docs/guides/batch) — checked 2026-12-20 |
| Anthropic Claude Sonnet 5.5 | $2.00 | $10.00 | $0.10 cached input; $2.50 cache write (5-minute tier) | 50% | [Sonnet 5.5 pricing](https://www.anthropic.com/claude-sonnet-5-5); [Sonnet model and batch overview](https://www.anthropic.com/claude/sonnet) — checked 2026-12-20 |
| Mistral Small 4 | $0.15 | $0.60 | Not listed in the current standard pricing table | 50% | [Mistral API pricing](https://docs.mistral.ai/inference/pricing); [Mistral FAQ on Batch](https://docs.mistral.ai/resources/faq) — checked 2026-12-20 |

## Unavailable pricing

Gemini, DeepSeek, Groq, Together, other Anthropic and Mistral model IDs, and any user-entered model without an exact catalog match are unpriced. Their costs are returned as `null` and excluded from totals and optimization savings. Do not interpret this as zero-cost usage.

## Calculation assumptions and limitations

- Input and output cost each use `monthly requests × tokens per request × price per million ÷ 1,000,000`.
- Values are rounded to eight decimal places in USD. Monthly total sums only workloads with known catalog pricing.
- Cache estimates require both cached-input and cache-write prices. They assume the repeated prefix is written once, then hits on all subsequent requests within the provider TTL. Real hit rates, request spacing, minimum cacheable prefix lengths, and provider eligibility are not measured by this app.
- Batch estimates apply the documented 50% discount to the user-declared eligible fraction of the remaining spend. The app does not submit batch jobs or verify per-request eligibility.
- Optimization applies cache estimates before batch estimates. Batch is calculated against the residual amount, preventing the same estimated spend reduction from being applied twice. This still assumes both discounts can be used on disjoint remaining spend; provider billing should be checked for a real workload.
- GPT-4o remains priced for estimating existing workloads but is marked deprecated and is excluded from alternative recommendations, cache savings, and batch savings.
- Capacity pricing is a hypothetical illustration, disabled by the API controller, and is not a provider integration.
