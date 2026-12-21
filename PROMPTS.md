# PROMPTS

## Production system prompt

The implementation prompt is embedded in `server/src/services/ai-intake.service.ts`. Treat that source as canonical. It instructs the model to extract only workload facts, use null/unknown for unstated fields, distinguish provided from inferred values, and return the schema shape. The language model is not used for pricing or optimization.

## User prompt template

The service passes the user's plain-English description as the extraction input. Input length and response shape are constrained by the API schema/controller. Do not include secrets or personal data in workload descriptions.

## Output schema and validation

Canonical Zod schema: `server/src/schemas/ai-intake.schema.ts`. Each extracted field carries `value`, provenance (`provided`, `inferred`, or `unknown`), and explanation. Unknown values remain null. The controller validates the request; the service parses and validates provider output before returning it.

## Failure and fallback

Invalid JSON/schema, empty output, timeout, provider/auth/rate errors, unavailable budget storage, and exhausted budget map to safe typed failures. The frontend retains manual workload entry. No automatic calculation should happen before user review. Automated provider tests use mocks; no live call is asserted here.

## Prompt history

No independently verifiable prompt iteration history was found in Git (repository has no commits). Do not infer or invent earlier versions.
