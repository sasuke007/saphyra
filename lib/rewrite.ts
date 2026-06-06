import { getLLMProvider } from "@/lib/providers/llm";
import type { RewriteContext, RewriteOutput } from "@/lib/providers/llm";
import {
  computeCharCounts,
  limitFor,
  overLimitTweets,
} from "@/lib/tweets/validate";

export interface RewriteResult {
  draft: RewriteOutput;
  /** Labels of tweets still over the limit after the auto-tighten retry. */
  overLimit: string[];
}

/**
 * Run the rewrite engine with the spec's server-side guardrails:
 *  - recompute char counts authoritatively (never trust the model's),
 *  - if any tweet exceeds the limit, auto-request ONE tightened version.
 */
export async function runRewrite(ctx: RewriteContext): Promise<RewriteResult> {
  const llm = getLLMProvider();

  let draft = await llm.rewrite(ctx);
  let offenders = overLimitTweets(draft, ctx.premium);

  if (offenders.length) {
    const limit = limitFor(ctx.premium);
    const tighten =
      `These tweets exceed ${limit} characters: ${offenders.join(", ")}. ` +
      `Rewrite ONLY to fit the limit; preserve voice and meaning; do not add filler.`;
    draft = await llm.rewrite({
      ...ctx,
      steeringNote: [ctx.steeringNote, tighten].filter(Boolean).join("\n"),
    });
    offenders = overLimitTweets(draft, ctx.premium);
  }

  draft.char_counts = computeCharCounts(draft);
  return { draft, overLimit: offenders };
}
