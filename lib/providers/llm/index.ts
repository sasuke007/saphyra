import { env, requireEnv } from "@/lib/env";
import { OpenRouterLLMProvider } from "./openrouter";
import type { LLMProvider } from "./types";

export type { LLMProvider, RewriteContext } from "./types";
export { rewriteSchema, type RewriteOutput } from "./rewrite-schema";

/** Resolve the configured LLM provider. Throws if required keys are missing. */
export function getLLMProvider(): LLMProvider {
  switch (env.LLM_PROVIDER) {
    case "openrouter":
      return new OpenRouterLLMProvider(
        requireEnv("OPENROUTER_API_KEY"),
        env.OPENROUTER_MODEL,
      );
    default:
      throw new Error(`Unknown LLM_PROVIDER: ${env.LLM_PROVIDER}`);
  }
}
