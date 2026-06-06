import { z } from "zod";

/** Structured output of the rewrite engine (mirrors spec §7 JSON shape). */
export const rewriteSchema = z.object({
  /** The hook / single tweet. */
  main_post: z.string(),
  /** Additional thread tweets after the main post. Empty for a single tweet. */
  thread: z.array(z.string()).default([]),
  /** The reply tweet carrying the link, or null when no link is attached. */
  link_reply: z.string().nullable().default(null),
  /** Hashtags — empty unless the author's own style uses them. */
  suggested_hashtags: z.array(z.string()).default([]),
  /** Model's own char counts (advisory — we recompute server-side). */
  char_counts: z
    .object({
      main_post: z.number(),
      thread: z.array(z.number()).default([]),
    })
    .default({ main_post: 0, thread: [] }),
  /** One short line on what was changed. */
  notes_to_author: z.string().default(""),
});

export type RewriteOutput = z.infer<typeof rewriteSchema>;
