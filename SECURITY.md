# TokenWise security notes

## Secret handling

- `OPENAI_API_KEY` is backend-only.
- `SUPABASE_SERVICE_ROLE_KEY` is backend-only.
- `RESEND_API_KEY` is backend-only.
- `VITE_*` variables are exposed to the browser and must never contain secrets.
- `server/.env` and `client/.env` are ignored by Git.
- `server/.env.example` and `client/.env.example` contain placeholders only.

The previously exposed frontend `OPENAI_API_KEY` was removed from `client/.env`. That key must be rotated in the provider account because it was present in an ignored local file.

## Runtime protections

- Helmet security headers are enabled.
- CORS uses the configured `CLIENT_URL`.
- JSON request bodies are limited to 100 KB.
- API-wide and endpoint-specific rate limits are enabled.
- Workloads and report inputs use Zod validation.
- AI intake has daily budget reservation and settlement logic.
- Public report responses contain aggregate data only.
- Supabase service-role access is server-only.

## External configuration blockers

Supabase and Resend are optional at runtime, but report persistence and email delivery remain unavailable until their variables and migrations are configured.

Do not apply database migrations or send real email without explicit approval.
