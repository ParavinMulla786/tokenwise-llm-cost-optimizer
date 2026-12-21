# Model tiers and capabilities

TokenWise does not currently publish model capability tiers or recommend alternative models. `server/src/data/model-capabilities.ts` is intentionally empty because this repository has no source-backed, comparable evidence assigning supported task categories and quality tiers to candidates.

## Pricing availability

Pricing is separate from capability evidence. The current priced catalog is GPT-4o (deprecated), Claude Sonnet 5.5, and Mistral Small 4. See [PRICING_SOURCES.md](PRICING_SOURCES.md) for values, source links, and the verification date. A priced model is not automatically a recommendation.

## Recommendation rules

The model selector requires an exact, non-deprecated pricing match, a capability record marked for selection, a matching supported task, a sufficient quality tier, and a source URL. With the capability registry empty, it returns no verified candidates. No model benchmark, comparative quality, or suitability claim is made here.

## Limitations

The workload form's task and quality fields are user requirements, not verified provider capability claims. Add a model tier only when official documentation gives evidence for the specific supported capability; comparative quality tiers require a defensible evaluation methodology and evidence and are not inferred from marketing descriptions.
