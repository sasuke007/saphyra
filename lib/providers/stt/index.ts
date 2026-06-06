import { env, requireEnv } from "@/lib/env";
import { DeepgramSTTProvider } from "./deepgram";
import type { STTProvider } from "./types";

export type { STTProvider, TranscribeInput, TranscribeResult } from "./types";

/** Resolve the configured STT provider. Throws if required keys are missing. */
export function getSTTProvider(): STTProvider {
  switch (env.STT_PROVIDER) {
    case "deepgram":
      return new DeepgramSTTProvider(
        requireEnv("DEEPGRAM_API_KEY"),
        env.DEEPGRAM_MODEL,
      );
    default:
      throw new Error(`Unknown STT_PROVIDER: ${env.STT_PROVIDER}`);
  }
}
