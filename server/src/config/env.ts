
import dotenv from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const serverEnvPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../.env"
);
dotenv.config({ path: serverEnvPath });

const envSchema = z.object({
  PORT: z.coerce.number().default(5000),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  CLIENT_URL: z.string().url().default("http://localhost:5173"),
  OPENAI_API_KEY: z.string().optional(),
  SUPABASE_URL: z.string().url().optional().or(z.literal("")),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  RESEND_FROM_EMAIL: z.preprocess((value) => value === "" ? undefined : value, z.string().optional()),
  PUBLIC_API_URL: z.string().url().optional().or(z.literal("")),
  DAILY_AI_BUDGET_USD: z.coerce.number().positive().default(5),
  AI_INTAKE_MOCK_MODE: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
}).refine(
  (value) => Boolean(value.SUPABASE_URL) === Boolean(value.SUPABASE_SERVICE_ROLE_KEY),
  { message: "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured together.", path: ["SUPABASE_URL"] }
).refine(
  (value) => value.NODE_ENV !== "production" || (value.PUBLIC_API_URL?.startsWith("https://") && value.CLIENT_URL.startsWith("https://")),
  { message: "Production report and optimizer URLs must use HTTPS.", path: ["PUBLIC_API_URL"] }
);

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error("Invalid environment configuration:", result.error.flatten());
  process.exit(1);
}

export const env = result.data;
