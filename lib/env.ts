import { z } from "zod";

/**
 * Environment configuration.
 *
 * Provider-specific keys are OPTIONAL at boot so the app runs with whatever is
 * configured (e.g. Phase 0 only needs Deepgram + OpenRouter). Use `requireEnv`
 * at the point of use to fail loudly with a clear message when a key is missing.
 */
const boolish = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((v) => v === true || v === "true" || v === "1");

const schema = z.object({
  NODE_ENV: z.string().default("development"),
  // Public base URL of the deployed app (used to build QStash callback URLs).
  APP_URL: z.string().optional(),
  // Single-operator gate.
  SESSION_SECRET: z.string().optional(),
  APP_TIMEZONE: z.string().default("America/New_York"),
  OPERATOR_EMAIL: z.string().default("operator@speak-to-post.local"),

  // Speech-to-text
  STT_PROVIDER: z.string().default("deepgram"),
  DEEPGRAM_API_KEY: z.string().optional(),
  DEEPGRAM_MODEL: z.string().default("nova-3"),

  // LLM rewrite engine
  LLM_PROVIDER: z.string().default("openrouter"),
  OPENROUTER_API_KEY: z.string().optional(),
  // OpenRouter model slug. Override per-deploy; default is Claude Sonnet 4.5.
  OPENROUTER_MODEL: z.string().default("anthropic/claude-sonnet-4.5"),

  // Publishing
  PUBLISH_PROVIDER: z.string().default("blotato"),
  BLOTATO_API_KEY: z.string().optional(),
  // Optional pinned X account id (skips a lookup). If unset we resolve it once.
  BLOTATO_TWITTER_ACCOUNT_ID: z.string().optional(),

  // Database (Neon via Vercel Marketplace)
  DATABASE_URL: z.string().optional(),
  DIRECT_URL: z.string().optional(),

  // Scheduler (Upstash QStash)
  QSTASH_TOKEN: z.string().optional(),
  QSTASH_CURRENT_SIGNING_KEY: z.string().optional(),
  QSTASH_NEXT_SIGNING_KEY: z.string().optional(),
  // QStash local dev server URL override (npx @upstash/qstash-cli dev). Optional.
  QSTASH_URL: z.string().optional(),

  // Whether the operator's X account is Premium (enables long-form posts).
  X_PREMIUM: boolish,
});

/** Empty strings -> undefined so zod defaults apply and requireEnv works. */
function clean(source: NodeJS.ProcessEnv): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(source)) out[k] = v === "" ? undefined : v;
  return out;
}

export const env = schema.parse(clean(process.env));
export type Env = typeof env;

/** Read a required env var, throwing a clear error if missing/empty. */
export function requireEnv<K extends keyof Env>(key: K): NonNullable<Env[K]> {
  const v = env[key];
  if (v === undefined || v === null || v === "") {
    throw new Error(
      `Missing required environment variable: ${String(
        key,
      )}. Add it to .env.local (see .env.example).`,
    );
  }
  return v as NonNullable<Env[K]>;
}
