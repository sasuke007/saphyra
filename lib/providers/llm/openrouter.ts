import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateText, Output } from "ai";
import { buildRewritePrompt } from "./rewrite-prompt";
import { rewriteSchema, type RewriteOutput } from "./rewrite-schema";
import type { LLMProvider, RewriteContext } from "./types";

/** Best-effort parse of a JSON object out of a raw model response. */
function parseJsonLoose(text: string): unknown {
  let t = text.trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  if (!t.startsWith("{")) {
    const start = t.indexOf("{");
    const end = t.lastIndexOf("}");
    if (start !== -1 && end !== -1 && end > start) t = t.slice(start, end + 1);
  }
  return JSON.parse(t);
}

export class OpenRouterLLMProvider implements LLMProvider {
  readonly name = "openrouter";
  private provider: ReturnType<typeof createOpenRouter>;

  constructor(
    apiKey: string,
    readonly model: string,
  ) {
    this.provider = createOpenRouter({ apiKey, appName: "Speak-to-Post" });
  }

  async rewrite(ctx: RewriteContext): Promise<RewriteOutput> {
    const { system, prompt } = buildRewritePrompt(ctx);

    // Primary path: structured output via generateText + Output.object (AI SDK
    // v6). Claude satisfies this via tool mode; the response-healing plugin
    // repairs near-valid JSON on non-streaming calls.
    try {
      const { output } = await generateText({
        model: this.provider.chat(this.model, {
          plugins: [{ id: "response-healing" }],
        }),
        output: Output.object({ schema: rewriteSchema }),
        system,
        prompt,
        temperature: 0.4,
      });
      return output;
    } catch {
      // Defensive fallback (spec §7): raw text -> strip fences -> JSON.parse.
      const { text } = await generateText({
        model: this.provider.chat(this.model),
        system,
        prompt: `${prompt}\n\nReturn ONLY the JSON object described above. No markdown, no code fences, no preamble.`,
        temperature: 0.4,
      });
      return rewriteSchema.parse(parseJsonLoose(text));
    }
  }
}
