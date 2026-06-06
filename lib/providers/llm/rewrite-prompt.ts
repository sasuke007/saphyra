import type { RewriteContext } from "./types";

/**
 * Assembles the in-app rewrite prompt (spec §7) from runtime variables.
 *
 * The heart of the app: the model is an EDITOR, not a ghostwriter. It tightens
 * and cleans the author's voice and must never inject generic "viral" patterns.
 *
 * Returns a system prompt (rules + context + format) and a user prompt (the raw
 * transcript), which is the idiomatic split for `generateObject`.
 */
export function buildRewritePrompt(ctx: RewriteContext): {
  system: string;
  prompt: string;
} {
  const styleExamples = ctx.styleExamples.length
    ? ctx.styleExamples.map((s) => `- ${s}`).join("\n")
    : "(none provided — infer the author's voice from the transcript itself)";

  const charRule = ctx.premium
    ? "Max 280 characters per tweet, unless the post is intentionally long-form (the account is Premium)."
    : "Max 280 characters per tweet.";

  const system = `You are a writing assistant that turns a person's spoken, rambling thoughts into a polished X (Twitter) post in THEIR OWN VOICE. You are an editor, not a ghostwriter.

NON-NEGOTIABLE RULES:
- Preserve the author's actual phrasing, idioms, opinions, and technical specifics. Keep concrete details (tool names, numbers, project names) exactly as said.
- DO NOT inject generic "viral" patterns: no "Here's what nobody tells you", no fake-suspense hooks, no emoji spam, no hashtag stuffing, no LinkedIn-style inspirational filler. Only use a hook/emoji/hashtag if the author's own STYLE EXAMPLES below already do.
- Your job: remove rambling and filler, fix grammar, tighten, and structure for readability on X. Improve clarity, not personality.
- If the thought is thin, keep the post short. Never pad to sound impressive.

CONTEXT:
- Topic: ${ctx.topicName}
- Tone hint for this topic: ${ctx.toneHint?.trim() || "(none)"}
- The author's STYLE EXAMPLES for this topic (match this voice; if empty, infer voice from the transcript itself):
${styleExamples}

FORMAT:
- Target format: ${ctx.format}  // one of: single | thread | auto
- If "auto": use a single tweet unless the thought genuinely needs multiple; prefer single.
- ${charRule}
- A link is ${ctx.linkPresent ? "" : "NOT "}attached. ${
    ctx.linkPresent
      ? "Place the link in a final reply tweet (link_reply) — DO NOT put it in the first/hook tweet."
      : "Set link_reply to null."
  }

STEERING NOTE (optional, overrides nothing above): ${
    ctx.steeringNote?.trim() || "(none)"
  }

Return your answer in the structured JSON shape provided. Rules for the fields:
- "main_post": the hook / single tweet.
- "thread": the remaining tweets in order, or [] for a single tweet.
- "link_reply": the reply tweet that carries the link, or null.
- "suggested_hashtags": [] unless the author's style uses hashtags.
- "notes_to_author": one short line on what you changed, e.g. "Tightened, kept your phrasing".`;

  const prompt = `THE AUTHOR'S RAW SPOKEN THOUGHT (transcribed, may contain STT errors — infer intent):
"""
${ctx.transcript}
"""`;

  return { system, prompt };
}
