import type { RewriteOutput } from "./rewrite-schema";

export interface RewriteContext {
  transcript: string;
  topicName: string;
  toneHint: string | null;
  /** 0–5 StyleSample texts that anchor the author's voice for this topic. */
  styleExamples: string[];
  format: "single" | "thread" | "auto";
  /** Whether a link is attached (drives link-in-reply behavior). */
  linkPresent: boolean;
  /** Whether the account is X Premium (enables long-form). */
  premium: boolean;
  /** Optional steering note, e.g. "shorter", "less hype", "make it a thread". */
  steeringNote?: string | null;
}

export interface LLMProvider {
  readonly name: string;
  readonly model: string;
  rewrite(ctx: RewriteContext): Promise<RewriteOutput>;
}
